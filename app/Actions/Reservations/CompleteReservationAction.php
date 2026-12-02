<?php

namespace App\Actions\Reservations;

use App\Actions\Reservations\Concerns\InteractsWithReservationLifecycle;
use App\Enums\PricingType;
use App\Enums\ReservationChangeType;
use App\Enums\ReservationInspectionType;
use App\Enums\ReservationStatus;
use App\Models\Car;
use App\Models\Reservation;
use App\Models\ReservationExtra;
use App\Models\User;
use App\Services\Pricing\PricingService;
use App\Services\Reservations\CarLifecycleService;
use App\Services\Reservations\ReservationInspectionService;
use Illuminate\Support\Carbon;

class CompleteReservationAction
{
    use InteractsWithReservationLifecycle;

    private const LATE_RETURN_REASON = 'Returned after the grace period — extra calendar days charged.';

    private const SETTLEMENT_REASON = 'Return settled at drop-off.';

    private const EXCESS_MILEAGE_REASON = 'Returned above the included mileage allowance — extra kilometres charged.';

    public function __construct(
        private readonly CarLifecycleService $lifecycle,
        private readonly PricingService $pricing,
        private readonly ReservationInspectionService $inspections,
    ) {}

    /**
     * active → completed; the car becomes available, or maintenance when the
     * return mileage reaches its next-service threshold. A return later than
     * expected + pricing.late_grace_minutes is recharged for every extra
     * calendar day held, through the same engine as extend/update. Kilometres
     * beyond the reservation allowance are billed at its per-km rate.
     *
     * @param  array{return_mileage?: int, return_fuel_level?: int, actual_return_datetime?: string, reported_issues?: string, reason?: string, accident_reported?: bool, caution_exists?: bool, caution_deducted_amount?: float, franchise_exists?: bool, franchise_applied_amount?: float, inspection?: array<string, mixed>}  $data
     */
    public function handle(Reservation $reservation, User $actor, array $data = []): Reservation
    {
        return $this->performTransition(
            $reservation,
            ReservationStatus::Completed,
            $actor,
            $data['reason'] ?? null,
            function (Car $car, Reservation $fresh) use ($data, $actor) {
                if (isset($data['return_mileage'])) {
                    $fresh->return_mileage = (int) $data['return_mileage'];
                }

                if (isset($data['return_fuel_level'])) {
                    $fresh->return_fuel_level = (int) $data['return_fuel_level'];
                }

                $fresh->actual_return_datetime = isset($data['actual_return_datetime'])
                    ? Carbon::parse($data['actual_return_datetime'])
                    : ($fresh->actual_return_datetime ?? now());

                if (! empty($data['reported_issues'])) {
                    $fresh->reported_issues = $data['reported_issues'];
                }

                $this->settleReturn($fresh, $actor, $data);

                $this->repriceLateReturn($fresh, $actor);

                $this->chargeExcessMileage($fresh, $actor);

                $this->lifecycle->onCompleted($car, $fresh, $actor);

                $this->inspections->record($fresh, ReservationInspectionType::Return, $data['inspection'] ?? [], $actor);
            },
        );
    }

    /**
     * Caution and franchise stay outside revenue: a clean return gives the
     * full caution back, an accident records the confirmed deduction and the
     * excess applied before the status change is finalized.
     *
     * @param  array<string, mixed>  $data
     */
    private function settleReturn(Reservation $reservation, User $actor, array $data): void
    {
        $accidentReported = (bool) ($data['accident_reported'] ?? false);
        $cautionExists = $accidentReported
            ? (bool) ($data['caution_exists'] ?? false)
            : (float) $reservation->deposit_amount > 0;
        $cautionDeducted = $accidentReported && $cautionExists
            ? round((float) ($data['caution_deducted_amount'] ?? 0), 2)
            : 0.0;
        $cautionReturned = $cautionExists
            ? round(max(0, (float) $reservation->deposit_amount - $cautionDeducted), 2)
            : 0.0;
        $franchiseExists = $accidentReported && (bool) ($data['franchise_exists'] ?? false);
        $franchiseApplied = $franchiseExists
            ? round((float) ($data['franchise_applied_amount'] ?? 0), 2)
            : 0.0;
        $settlementNotes = $accidentReported && ! empty($data['reason'])
            ? trim((string) $data['reason'])
            : null;

        $oldValues = [
            'accident_reported' => (bool) $reservation->getOriginal('accident_reported'),
            'caution_exists' => (bool) $reservation->getOriginal('caution_exists'),
            'caution_returned_amount' => number_format((float) $reservation->getOriginal('caution_returned_amount'), 2, '.', ''),
            'caution_deducted_amount' => number_format((float) $reservation->getOriginal('caution_deducted_amount'), 2, '.', ''),
            'franchise_exists' => (bool) $reservation->getOriginal('franchise_exists'),
            'franchise_applied_amount' => number_format((float) $reservation->getOriginal('franchise_applied_amount'), 2, '.', ''),
            'return_settlement_notes' => $reservation->getOriginal('return_settlement_notes'),
        ];

        $reservation->accident_reported = $accidentReported;
        $reservation->caution_exists = $cautionExists;
        $reservation->caution_returned_amount = $cautionReturned;
        $reservation->caution_deducted_amount = $cautionDeducted;
        $reservation->franchise_exists = $franchiseExists;
        $reservation->franchise_applied_amount = $franchiseApplied;
        $reservation->return_settlement_notes = $settlementNotes;

        $newValues = [
            'accident_reported' => $accidentReported,
            'caution_exists' => $cautionExists,
            'caution_returned_amount' => number_format($cautionReturned, 2, '.', ''),
            'caution_deducted_amount' => number_format($cautionDeducted, 2, '.', ''),
            'franchise_exists' => $franchiseExists,
            'franchise_applied_amount' => number_format($franchiseApplied, 2, '.', ''),
            'return_settlement_notes' => $settlementNotes,
        ];

        $reason = $settlementNotes ?? self::SETTLEMENT_REASON;

        foreach ($newValues as $field => $newValue) {
            if ($oldValues[$field] === $newValue) {
                continue;
            }

            $this->recordChange(
                $reservation,
                $field,
                ReservationChangeType::ReturnSettlement,
                $oldValues[$field],
                $newValue,
                $reason,
                $actor,
            );
        }

        $this->logActivity(
            module: 'reservations',
            action: 'return_settled',
            entity: $reservation,
            actor: $actor,
            description: $accidentReported
                ? sprintf(
                    'Return settled after accident — caution %s returned, %s deducted; franchise %s applied.',
                    $newValues['caution_returned_amount'],
                    $newValues['caution_deducted_amount'],
                    $newValues['franchise_applied_amount'],
                )
                : sprintf('Return settled — caution %s returned in full.', $newValues['caution_returned_amount']),
            oldValues: $oldValues,
            newValues: $newValues,
        );
    }

    /**
     * The allowance and rate are agreed when the reservation is booked. Once
     * the odometer is read at drop-off, every kilometre beyond the allowance
     * is billed at that rate and folded into the final total. A zero allowance
     * or rate leaves older bookings untouched.
     */
    private function chargeExcessMileage(Reservation $reservation, User $actor): void
    {
        $allowance = (int) $reservation->max_mileage;
        $rate = (float) $reservation->price_per_additional_km;
        $excessKm = $reservation->excessMileage();

        if ($excessKm === 0) {
            return;
        }

        $charge = $reservation->excessMileageCharge();
        $oldTotal = (float) $reservation->total_amount;
        $newTotal = round($oldTotal + $charge, 2);

        $reservation->total_amount = $newTotal;

        $this->recordChange(
            $reservation,
            'total_amount',
            ReservationChangeType::PricingUpdate,
            number_format($oldTotal, 2, '.', ''),
            number_format($newTotal, 2, '.', ''),
            self::EXCESS_MILEAGE_REASON,
            $actor,
        );

        $this->logActivity(
            module: 'reservations',
            action: 'excess_mileage_charged',
            entity: $reservation,
            actor: $actor,
            description: sprintf(
                'Excess mileage charged — %d km beyond the %d km allowance at %s MAD/km; total +%s.',
                $excessKm,
                $allowance,
                number_format($rate, 2, '.', ''),
                number_format($charge, 2, '.', ''),
            ),
            oldValues: ['total_amount' => number_format($oldTotal, 2, '.', '')],
            newValues: ['total_amount' => number_format($newTotal, 2, '.', '')],
        );
    }

    /**
     * Calendar-day model with a configurable grace window: past
     * expected + grace every extra day held is charged at the current
     * rules. Early returns are never re-priced here — no automatic
     * refunds; adjustments go through Update before completion.
     */
    private function repriceLateReturn(Reservation $fresh, User $actor): void
    {
        $deadline = $fresh->expected_return_datetime->copy()
            ->addMinutes((int) config('pricing.late_grace_minutes', 0));

        if (! $fresh->actual_return_datetime->greaterThan($deadline)) {
            return;
        }

        $chargedDays = max(
            (int) $fresh->rental_days,
            $this->pricing->rentalDays($fresh->pickup_datetime, $fresh->actual_return_datetime),
        );

        if ($chargedDays <= (int) $fresh->rental_days) {
            return;
        }

        /** @var array<int, array{pricing_type: PricingType, unit_price: string, quantity: int}> $extras */
        $extras = $fresh->extras->map(fn (ReservationExtra $extra) => [
            'pricing_type' => $extra->pricing_type,
            'unit_price' => $extra->unit_price,
            'quantity' => $extra->quantity,
        ])->all();

        $oldDays = (int) $fresh->rental_days;
        $oldTotal = (float) $fresh->total_amount;

        $quote = $this->pricing->quote(
            $fresh->pickup_datetime,
            $fresh->actual_return_datetime,
            $fresh->daily_rate,
            $extras,
            $fresh->discount_amount,
            (int) $fresh->agency_id,
            (float) $fresh->tax_rate,
        );

        $fresh->rental_days = $quote['rental_days'];
        $fresh->subtotal = $quote['subtotal'];
        $fresh->discount_amount = $quote['discount_amount'];
        $fresh->tax_amount = $quote['tax_amount'];
        $fresh->total_amount = $quote['total_amount'];

        $this->recordChange(
            $fresh,
            'rental_days',
            ReservationChangeType::PricingUpdate,
            $oldDays,
            $quote['rental_days'],
            self::LATE_RETURN_REASON,
            $actor,
        );

        $this->recordChange(
            $fresh,
            'total_amount',
            ReservationChangeType::PricingUpdate,
            number_format($oldTotal, 2, '.', ''),
            number_format($quote['total_amount'], 2, '.', ''),
            self::LATE_RETURN_REASON,
            $actor,
        );

        $this->refreshDailyExtras($fresh, $this->pricing, $quote['rental_days']);
    }
}
