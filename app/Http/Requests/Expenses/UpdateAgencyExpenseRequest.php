<?php

namespace App\Http\Requests\Expenses;

use App\Enums\AgencyExpenseRecurrence;
use App\Enums\AgencyExpenseType;
use App\Enums\ExpenseStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateAgencyExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Same shape as creation; only pending/paid are writable states. A partial
     * patch may omit next_due_date when the stored recurrence already has one;
     * it is only required when the caller changes the recurrence itself.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'type' => ['sometimes', Rule::enum(AgencyExpenseType::class)],
            'title' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'amount' => ['sometimes', 'numeric', 'min:0.01'],
            'vendor' => ['nullable', 'string', 'max:255'],
            'recurrence' => [
                'sometimes',
                Rule::enum(AgencyExpenseRecurrence::class),
                function ($attribute, $value, $fail): void {
                    $recurrence = AgencyExpenseRecurrence::tryFrom($value);

                    if ($recurrence?->requiresNextDueDate() === true && ! $this->filled('next_due_date')) {
                        $fail('The next due date field is required for recurring expenses.');
                    }
                },
            ],
            'start_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'next_due_date' => ['sometimes', 'nullable', 'date'],
            'paid_date' => ['nullable', 'date'],
            'status' => ['sometimes', Rule::in([
                ExpenseStatus::Pending->value,
                ExpenseStatus::Paid->value,
            ])],
        ];
    }
}
