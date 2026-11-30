<?php

namespace App\Services\Expenses;

use App\Enums\ExpenseStatus;
use App\Models\AgencyExpense;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * Read side of the agency overhead ledger. The agency global scope applies
 * automatically (BelongsToAgency). Unlike car expenses there is no vehicle
 * join and no document sync — this ledger exists for the business itself.
 */
class AgencyExpenseQueryService
{
    /**
     * Whitelisted sort columns — mirrored in IndexAgencyExpenseRequest.
     */
    private const SORTABLE = [
        'due_date',
        'next_due_date',
        'amount',
        'created_at',
        'title',
    ];

    /**
     * @param  array{
     *     q?: string,
     *     status?: string,
     *     type?: string,
     *     recurrence?: string,
     *     due_from?: string,
     *     due_to?: string,
     *     date_from?: string,
     *     date_to?: string,
     *     sort_by?: string,
     *     sort_dir?: string,
     *     per_page?: int,
     * }  $filters
     */
    public function paginate(array $filters): LengthAwarePaginator
    {
        return $this->baseQuery($filters)
            ->orderBy(self::sortBy($filters['sort_by'] ?? null), self::sortDir($filters['sort_dir'] ?? null))
            ->orderByDesc('id')
            ->paginate(min((int) ($filters['per_page'] ?? 15), 100));
    }

    /**
     * @param  array<string, mixed>  $filters
     */
    public function baseQuery(array $filters): Builder
    {
        return AgencyExpense::query()
            ->with('createdBy:id,first_name,last_name')
            ->when($filters['status'] ?? null, function ($query, string $status): void {
                if ($status === ExpenseStatus::Overdue->value) {
                    $query->overdue();

                    return;
                }

                $query->where('status', ExpenseStatus::from($status));
            })
            ->when($filters['type'] ?? null, fn ($query, $type) => $query->where('type', $type))
            ->when($filters['recurrence'] ?? null, fn ($query, $recurrence) => $query->where('recurrence', $recurrence))
            ->when($filters['due_from'] ?? null, fn ($query, $date) => $query->whereDate('due_date', '>=', $date))
            ->when($filters['due_to'] ?? null, fn ($query, $date) => $query->whereDate('due_date', '<=', $date))
            // Cash-basis date window (paid date, then due date, then creation)
            // matching the car expense list and the dashboard period.
            ->when($filters['date_from'] ?? null, fn ($query, $date) => $query->whereRaw(
                'COALESCE(paid_date, due_date, created_at) >= ?',
                [$date.' 00:00:00'],
            ))
            ->when($filters['date_to'] ?? null, fn ($query, $date) => $query->whereRaw(
                'COALESCE(paid_date, due_date, created_at) <= ?',
                [$date.' 23:59:59'],
            ))
            ->when($filters['q'] ?? null, fn ($query, $term) => $query->where(function ($builder) use ($term) {
                $like = '%'.trim($term).'%';

                $builder->where('title', 'like', $like)
                    ->orWhere('description', 'like', $like)
                    ->orWhere('vendor', 'like', $like);
            }));
    }

    private static function sortBy(?string $value): string
    {
        return in_array($value, self::SORTABLE, true) ? $value : 'created_at';
    }

    private static function sortDir(?string $value): string
    {
        return $value === 'asc' ? 'asc' : 'desc';
    }
}
