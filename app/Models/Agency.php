<?php

namespace App\Models;

use App\Enums\PeriodPreset;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'name',
    'email',
    'phone',
    'address',
    'city',
    'country',
    'ice',
    'rc',
    'logo_path',
    'signature_path',
    'stamp_path',
    'apply_signature',
    'apply_stamp',
    'daily_mileage_allowance',
    'extra_mileage_fee_per_km',
    'default_tax_rate',
    'default_deposit_amount',
    'default_franchise_amount',
    'default_max_mileage',
    'default_price_per_additional_km',
    'show_tax_rate',
    'show_deposit_amount',
    'show_franchise_amount',
    'show_max_mileage',
    'show_price_per_additional_km',
    'color_reservation_rows',
    'digital_signature_enabled',
    'default_period',
    'invoice_template_id',
    'currency_id',
    'is_active',
])]
class Agency extends Model
{
    use HasFactory;

    protected function casts(): array
    {
        return [
            'daily_mileage_allowance' => 'integer',
            'extra_mileage_fee_per_km' => 'decimal:2',
            'default_tax_rate' => 'decimal:4',
            'default_deposit_amount' => 'decimal:2',
            'default_franchise_amount' => 'decimal:2',
            'default_max_mileage' => 'integer',
            'default_price_per_additional_km' => 'decimal:2',
            'show_tax_rate' => 'boolean',
            'show_deposit_amount' => 'boolean',
            'show_franchise_amount' => 'boolean',
            'show_max_mileage' => 'boolean',
            'show_price_per_additional_km' => 'boolean',
            'color_reservation_rows' => 'boolean',
            'digital_signature_enabled' => 'boolean',
            'apply_signature' => 'boolean',
            'apply_stamp' => 'boolean',
            'default_period' => PeriodPreset::class,
            'is_active' => 'boolean',
        ];
    }

    /**
     * The single contract/invoice layout this agency prints. Assigned by an
     * administrator; agencies cannot switch it themselves.
     */
    public function invoiceTemplate(): BelongsTo
    {
        return $this->belongsTo(InvoiceTemplate::class);
    }

    /**
     * The currency this agency prices and invoices in. Assigned by the
     * platform; an agency without one falls back to the platform default.
     */
    public function currency(): BelongsTo
    {
        return $this->belongsTo(Currency::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function clients(): HasMany
    {
        return $this->hasMany(Client::class);
    }

    public function cars(): HasMany
    {
        return $this->hasMany(Car::class);
    }

    public function reservations(): HasMany
    {
        return $this->hasMany(Reservation::class);
    }

    public function extras(): HasMany
    {
        return $this->hasMany(Extra::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    /**
     * Subscription invoices the platform issues this agency (money the agency
     * owes the platform — not the customer payments above).
     */
    public function agencyPayments(): HasMany
    {
        return $this->hasMany(AgencyPayment::class);
    }

    /**
     * Whether the agency owes money past its due date. This is the trigger for
     * the read-only lock enforced by EnsureAgencyCanWrite.
     */
    public function hasOverduePayment(): bool
    {
        return $this->agencyPayments()->overdue()->exists();
    }

    /**
     * Total of every unpaid invoice (overdue or not), in the agency's currency.
     */
    public function outstandingAmount(): float
    {
        return (float) $this->agencyPayments()->unpaid()->sum('amount');
    }

    /**
     * The soonest unpaid due date, or null when nothing is outstanding.
     */
    public function nextDueDate(): ?string
    {
        return $this->agencyPayments()
            ->unpaid()
            ->orderBy('due_date')
            ->first()
            ?->due_date
            ?->toDateString();
    }

    /**
     * Billing snapshot for the platform agency list/detail. Prefers aggregate
     * attributes loaded on the query (withSum/withExists/withMin) so listing
     * pages stay a single query, and falls back to direct queries otherwise.
     *
     * @return array{outstanding_amount: float, has_overdue_payment: bool, next_due_date: string|null}
     */
    public function billingSummary(): array
    {
        return [
            'outstanding_amount' => (float) ($this->outstanding_amount ?? $this->outstandingAmount()),
            'has_overdue_payment' => (bool) ($this->has_overdue_payment ?? $this->hasOverduePayment()),
            'next_due_date' => $this->next_due_date ?? $this->nextDueDate(),
        ];
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(CarExpense::class);
    }

    public function agencyExpenses(): HasMany
    {
        return $this->hasMany(AgencyExpense::class);
    }

    public function activityLogs(): HasMany
    {
        return $this->hasMany(ActivityLog::class);
    }
}
