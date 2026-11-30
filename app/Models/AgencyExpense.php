<?php

namespace App\Models;

use App\Enums\AgencyExpenseRecurrence;
use App\Enums\AgencyExpenseType;
use App\Enums\ExpenseStatus;
use App\Models\Concerns\BelongsToAgency;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Agency-wide money-out ledger (rent, internet, subscriptions…). Deliberately
 * has no car_id: per-car profitability and document sync stay car-ledger only.
 */
#[Fillable([
    'agency_id',
    'type',
    'title',
    'description',
    'amount',
    'vendor',
    'recurrence',
    'start_date',
    'due_date',
    'next_due_date',
    'paid_date',
    'status',
    'created_by',
])]
class AgencyExpense extends Model
{
    use BelongsToAgency, HasFactory;

    protected function casts(): array
    {
        return [
            'type' => AgencyExpenseType::class,
            'recurrence' => AgencyExpenseRecurrence::class,
            'status' => ExpenseStatus::class,
            'amount' => 'decimal:2',
            'start_date' => 'date',
            'due_date' => 'date',
            'next_due_date' => 'date',
            'paid_date' => 'date',
        ];
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scopeOverdue(Builder $query): Builder
    {
        return $query->where('status', ExpenseStatus::Pending)
            ->whereDate('due_date', '<', today());
    }
}
