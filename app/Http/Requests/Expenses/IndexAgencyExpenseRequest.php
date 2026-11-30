<?php

namespace App\Http\Requests\Expenses;

use App\Enums\AgencyExpenseRecurrence;
use App\Enums\AgencyExpenseType;
use App\Enums\ExpenseStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IndexAgencyExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'q' => ['sometimes', 'string', 'max:100'],
            // 'overdue' is a derived view over pending expenses whose due
            // date has passed — accepted here even though CRUD cannot store it.
            'status' => ['sometimes', Rule::in([
                ExpenseStatus::Pending->value,
                ExpenseStatus::Paid->value,
                ExpenseStatus::Overdue->value,
            ])],
            'type' => ['sometimes', Rule::enum(AgencyExpenseType::class)],
            'recurrence' => ['sometimes', Rule::enum(AgencyExpenseRecurrence::class)],
            'due_from' => ['sometimes', 'date'],
            'due_to' => ['sometimes', 'date'],
            'date_from' => ['sometimes', 'date'],
            'date_to' => ['sometimes', 'date', 'after_or_equal:date_from'],
            'sort_by' => ['sometimes', 'string', Rule::in([
                'due_date', 'next_due_date', 'amount', 'created_at', 'title',
            ])],
            'sort_dir' => ['sometimes', 'string', Rule::in(['asc', 'desc'])],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
