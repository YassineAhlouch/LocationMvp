<?php

namespace App\Http\Requests\Expenses;

use App\Enums\AgencyExpenseRecurrence;
use App\Enums\AgencyExpenseType;
use App\Enums\ExpenseStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreAgencyExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Only pending/paid are storable ledger states; overdue is derived and
     * must never be written, or the ledger would go stale.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'type' => ['required', Rule::enum(AgencyExpenseType::class)],
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'vendor' => ['nullable', 'string', 'max:255'],
            'recurrence' => ['sometimes', Rule::enum(AgencyExpenseRecurrence::class)],
            'start_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'next_due_date' => [
                Rule::when($this->requiresNextDueDate(), ['required', 'date'], ['nullable', 'date']),
            ],
            'paid_date' => ['nullable', 'date'],
            'status' => ['sometimes', Rule::in([
                ExpenseStatus::Pending->value,
                ExpenseStatus::Paid->value,
            ])],
        ];
    }

    private function requiresNextDueDate(): bool
    {
        $recurrence = $this->input('recurrence');

        return is_string($recurrence)
            && AgencyExpenseRecurrence::tryFrom($recurrence)?->requiresNextDueDate() === true;
    }
}
