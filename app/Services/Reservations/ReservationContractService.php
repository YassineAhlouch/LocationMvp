<?php

namespace App\Services\Reservations;

use App\Http\Resources\AgencyResource;
use App\Http\Resources\ClientResource;
use App\Http\Resources\PaymentResource;
use App\Http\Resources\ReservationResource;
use App\Models\Agency;
use App\Models\Reservation;

/**
 * Builds the printable rental contract/invoice payload shared by the
 * authenticated invoice page and the public online-signing page, and derives
 * the mileage arithmetic printed on it.
 */
class ReservationContractService
{
    /**
     * Full document payload: the reservation, agency letterhead, renter
     * identities, payment ledger, mileage arithmetic and the captured online
     * signature (if any).
     *
     * @return array<string, mixed>
     */
    public function document(Reservation $reservation, ?Agency $agency): array
    {
        $reservation->load([
            'car.brand',
            'car.model',
            'car.category',
            'primaryClient',
            'secondaryClient',
            'extras',
            'createdBy',
            'approvedBy',
        ]);

        $agency?->loadMissing(['invoiceTemplate', 'currency']);

        $payments = $reservation->payments()
            ->with('createdBy')
            ->orderBy('payment_date')
            ->get();

        return [
            'reservation' => (new ReservationResource($reservation))->resolve(),
            'agency' => $agency !== null ? $this->agencyLetterhead($agency, $reservation) : null,
            'car' => $this->carSummary($reservation),
            'primary_client' => $reservation->primaryClient !== null
                ? (new ClientResource($reservation->primaryClient))->resolve()
                : null,
            'secondary_client' => $reservation->secondaryClient !== null
                ? (new ClientResource($reservation->secondaryClient))->resolve()
                : null,
            'payments' => PaymentResource::collection($payments)->resolve(),
            'mileage' => $this->mileageSummary($reservation, $agency),
            'signature' => [
                'signed' => $reservation->signature_signed_at !== null,
                'signer_name' => $reservation->signature_signer_name,
                'signed_at' => $reservation->signature_signed_at?->toIso8601String(),
                // Rendered as an <img src> by both invoice templates.
                'image' => $reservation->client_signature,
            ],
        ];
    }

    /**
     * The agency letterhead printed on one reservation. The signature and
     * stamp are the snapshots taken when the booking was created/signed, so
     * replacing the agency artwork never rewrites a contract that was already
     * issued. A null snapshot means the contract was issued without that
     * artwork, so it keeps printing the blank line for a handwritten signature
     * instead of picking up artwork added by the agency later.
     *
     * @return array<string, mixed>
     */
    private function agencyLetterhead(Agency $agency, Reservation $reservation): array
    {
        $letterhead = (new AgencyResource($agency))->resolve();

        $letterhead['signature'] = $reservation->agency_signature_path;
        $letterhead['stamp'] = $reservation->agency_stamp_path;

        return $letterhead;
    }

    /**
     * Vehicle identity + specifications for the contract's "Informations du
     * véhicule" block. Null only in the degenerate case of a reservation whose
     * car has been hard-deleted.
     *
     * @return array<string, mixed>|null
     */
    public function carSummary(Reservation $reservation): ?array
    {
        $car = $reservation->car;

        if ($car === null) {
            return null;
        }

        return [
            'id' => $car->id,
            'registration_number' => $car->registration_number,
            'brand' => $car->brand?->name,
            'model' => $car->model?->name,
            'category' => $car->category?->name,
            'year' => $car->year,
            'color' => $car->color,
            'transmission_type' => $car->transmission_type?->value,
            'fuel_type' => $car->fuel_type?->value,
        ];
    }

    /**
     * Fallbacks mirror the agencies table defaults so a contract still renders
     * for agencies created before the mileage policy columns existed.
     */
    private const DEFAULT_DAILY_ALLOWANCE_KM = 250;

    private const DEFAULT_FEE_PER_KM = 1.0;

    /**
     * @return array{
     *     distance: int|null,
     *     allowance: int,
     *     excess: int,
     *     extra_fee: float,
     *     daily_allowance: int,
     *     fee_per_km: float,
     * }
     */
    public function mileageSummary(Reservation $reservation, ?Agency $agency): array
    {
        $rentalDays = max(1, (int) $reservation->rental_days);

        // A booking with a frozen mileage allowance uses its own snapshot;
        // the agency policy is only a fallback for older rows that predate
        // the allowance columns.
        if ((int) $reservation->max_mileage > 0) {
            $allowance = (int) $reservation->max_mileage;
            $feePerKm = (float) $reservation->price_per_additional_km;
            $dailyAllowance = (int) ceil($allowance / $rentalDays);
        } else {
            $dailyAllowance = (int) ($agency?->daily_mileage_allowance ?? self::DEFAULT_DAILY_ALLOWANCE_KM);
            $feePerKm = (float) ($agency?->extra_mileage_fee_per_km ?? self::DEFAULT_FEE_PER_KM);
            $allowance = $rentalDays * $dailyAllowance;
        }

        $distance = $this->distance($reservation);
        $excess = $distance !== null ? max(0, $distance - $allowance) : 0;

        return [
            'distance' => $distance,
            'allowance' => $allowance,
            'excess' => $excess,
            'extra_fee' => round($excess * $feePerKm, 2),
            'daily_allowance' => $dailyAllowance,
            'fee_per_km' => $feePerKm,
        ];
    }

    /**
     * Distance actually driven, or null while the car is still out (no
     * return odometer yet) — a contract must never invent that figure.
     */
    private function distance(Reservation $reservation): ?int
    {
        if ($reservation->pickup_mileage === null || $reservation->return_mileage === null) {
            return null;
        }

        return max(0, $reservation->return_mileage - $reservation->pickup_mileage);
    }
}
