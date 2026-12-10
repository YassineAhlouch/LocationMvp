<?php

namespace App\Models;

use App\Enums\PaymentStatus;
use App\Enums\ReservationStatus;
use App\Models\Concerns\BelongsToAgency;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'agency_id',
    'car_id',
    'primary_client_id',
    'secondary_client_id',
    'primary_driver_name',
    'primary_driver_phone',
    'primary_driver_cin',
    'primary_driver_passport',
    'primary_driver_license',
    'secondary_driver_name',
    'secondary_driver_phone',
    'secondary_driver_cin',
    'secondary_driver_passport',
    'secondary_driver_license',
    'pickup_location',
    'return_location',
    'pickup_datetime',
    'expected_return_datetime',
    'actual_return_datetime',
    'pickup_mileage',
    'return_mileage',
    'max_mileage',
    'price_per_additional_km',
    'pickup_fuel_level',
    'return_fuel_level',
    'daily_rate',
    'discount_amount',
    'discount_reason',
    'tax_rate',
    'deposit_amount',
    'franchise_amount',
    'remarks',
    'reported_issues',
    'created_by',
    'signature_token',
    'signature_token_expires_at',
    'client_signature',
    'signature_signer_name',
    'signature_signed_at',
    'signature_signed_ip',
    'agency_signature_path',
    'agency_stamp_path',
])]
class Reservation extends Model
{
    use BelongsToAgency, HasFactory;

    /**
     * Computed by the pricing engine and the state machine — never mass assigned.
     * Deliberately absent from $fillable: reservation_number, rental_days,
     * subtotal, tax_amount, total_amount, status, payment_status, approved_by.
     */
    protected function casts(): array
    {
        return [
            'status' => ReservationStatus::class,
            'payment_status' => PaymentStatus::class,
            'pickup_datetime' => 'datetime',
            'expected_return_datetime' => 'datetime',
            'actual_return_datetime' => 'datetime',
            'pickup_mileage' => 'integer',
            'return_mileage' => 'integer',
            'max_mileage' => 'integer',
            'price_per_additional_km' => 'decimal:2',
            'pickup_fuel_level' => 'integer',
            'return_fuel_level' => 'integer',
            'rental_days' => 'integer',
            'daily_rate' => 'decimal:2',
            'subtotal' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'tax_rate' => 'decimal:4',
            'tax_amount' => 'decimal:2',
            'deposit_amount' => 'decimal:2',
            'franchise_amount' => 'decimal:2',
            'accident_reported' => 'boolean',
            'caution_exists' => 'boolean',
            'caution_returned_amount' => 'decimal:2',
            'caution_deducted_amount' => 'decimal:2',
            'franchise_exists' => 'boolean',
            'franchise_applied_amount' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'signature_token_expires_at' => 'datetime',
            'signature_signed_at' => 'datetime',
        ];
    }

    /**
     * Kilometres driven beyond the agreed allowance. Zero when the allowance
     * is not configured, the rate is disabled, or an odometer reading is
     * missing — older reservations therefore keep their original total.
     */
    public function excessMileage(): int
    {
        if ((int) $this->max_mileage <= 0
            || (float) $this->price_per_additional_km <= 0
            || $this->pickup_mileage === null
            || $this->return_mileage === null) {
            return 0;
        }

        return max(0, (int) $this->return_mileage - (int) $this->pickup_mileage - (int) $this->max_mileage);
    }

    public function excessMileageCharge(): float
    {
        return round($this->excessMileage() * (float) $this->price_per_additional_km, 2);
    }

    /**
     * Whether the client already signed the contract online.
     */
    public function isSignedOnline(): bool
    {
        return $this->signature_signed_at !== null;
    }

    /**
     * A signing link is still usable only while its token exists and has not
     * expired. Signed reservations keep their token so the link can report the
     * signed state instead of becoming a 404.
     */
    public function hasValidSignatureToken(): bool
    {
        return $this->signature_token !== null
            && $this->signature_token_expires_at !== null
            && $this->signature_token_expires_at->isFuture();
    }

    public function car(): BelongsTo
    {
        return $this->belongsTo(Car::class);
    }

    public function primaryClient(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'primary_client_id');
    }

    public function secondaryClient(): BelongsTo
    {
        return $this->belongsTo(Client::class, 'secondary_client_id');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function extras(): HasMany
    {
        return $this->hasMany(ReservationExtra::class);
    }

    public function changes(): HasMany
    {
        return $this->hasMany(ReservationChange::class)
            ->orderByDesc('created_at')
            ->orderByDesc('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function inspections(): HasMany
    {
        return $this->hasMany(ReservationInspection::class);
    }

    /**
     * Reservations that block $carId for the given time window.
     *
     * Used by the availability engine inside a locked transaction — see
     * AvailabilityService in the reservation engine step.
     *
     * @param  CarbonInterface  $pickup  requested pickup datetime
     * @param  CarbonInterface  $return  requested return datetime
     */
    public function scopeOverlapping(
        Builder $query,
        int $carId,
        CarbonInterface $pickup,
        CarbonInterface $return,
        ?int $exceptReservationId = null,
    ): Builder {
        return $query
            ->where('car_id', $carId)
            ->blockingBetween($pickup, $return, $exceptReservationId);
    }

    /**
     * Reservations where any of the given clients is the primary or secondary
     * renter. Used by the booking form's "does this client already have a
     * booking?" warning, which never blocks creation.
     *
     * @param  array<int, int>  $clientIds
     */
    public function scopeInvolvingClients(Builder $query, array $clientIds): Builder
    {
        return $query->where(function (Builder $builder) use ($clientIds) {
            $builder->whereIn('primary_client_id', $clientIds)
                ->orWhereIn('secondary_client_id', $clientIds);
        });
    }

    /**
     * Same holding rule as scopeOverlapping but across every car, so the
     * booking form can ask "which cars are already held for this window?" in
     * one query instead of one per car.
     *
     * @param  CarbonInterface  $pickup  requested pickup datetime
     * @param  CarbonInterface  $return  requested return datetime
     */
    public function scopeBlockingBetween(
        Builder $query,
        CarbonInterface $pickup,
        CarbonInterface $return,
        ?int $exceptReservationId = null,
    ): Builder {
        return $query
            ->whereIn('status', ReservationStatus::blocking())
            ->where('pickup_datetime', '<', $return)
            ->where('expected_return_datetime', '>', $pickup)
            ->when($exceptReservationId !== null, function (Builder $builder) use ($exceptReservationId) {
                $builder->whereKeyNot($exceptReservationId);
            });
    }

    public function scopeStatus(Builder $query, ReservationStatus $status): Builder
    {
        return $query->where('status', $status);
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', ReservationStatus::Active);
    }

    public function isTerminal(): bool
    {
        return $this->status->isTerminal();
    }
}
