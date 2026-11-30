<?php

namespace Database\Factories;

use App\Enums\AgencyExpenseRecurrence;
use App\Enums\AgencyExpenseType;
use App\Enums\ExpenseStatus;
use App\Models\Agency;
use App\Models\AgencyExpense;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AgencyExpense>
 */
class AgencyExpenseFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'agency_id' => Agency::factory(),
            'type' => AgencyExpenseType::Rent,
            'title' => fake()->words(3, true),
            'description' => fake()->sentence(),
            'amount' => fake()->randomFloat(2, 200, 5000),
            'vendor' => fake()->company(),
            'recurrence' => AgencyExpenseRecurrence::Monthly,
            'start_date' => now()->toDateString(),
            'due_date' => now()->addWeek()->toDateString(),
            'next_due_date' => now()->addMonth()->toDateString(),
            'paid_date' => null,
            'status' => ExpenseStatus::Pending,
            'created_by' => User::factory(),
        ];
    }
}
