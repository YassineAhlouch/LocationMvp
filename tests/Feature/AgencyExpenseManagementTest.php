<?php

namespace Tests\Feature;

use App\Enums\AgencyExpenseRecurrence;
use App\Enums\AgencyExpenseType;
use App\Enums\ExpenseStatus;
use App\Models\Agency;
use App\Models\AgencyExpense;
use App\Models\Car;
use App\Models\CarExpense;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AgencyExpenseManagementTest extends TestCase
{
    use RefreshDatabase;

    private Agency $agency;

    protected function setUp(): void
    {
        parent::setUp();

        $this->agency = Agency::factory()->create();
    }

    private function actor(array $permissions): User
    {
        $role = Role::factory()->create(['permissions' => $permissions]);

        return User::factory()->create([
            'agency_id' => $this->agency->id,
            'role_id' => $role->id,
        ]);
    }

    private function expense(array $attributes = [], ?User $creator = null): AgencyExpense
    {
        return AgencyExpense::factory()->create(array_merge([
            'agency_id' => $this->agency->id,
            'created_by' => ($creator ?? $this->actor([]))->id,
        ], $attributes));
    }

    public function test_index_requires_permission_and_shapes_the_resource(): void
    {
        $outsider = $this->actor(['clients.view']);

        $this->actingAs($outsider, 'sanctum')
            ->getJson('/api/v1/agency-expenses')
            ->assertStatus(403)
            ->assertJsonPath('permission', 'expenses.view');

        $actor = $this->actor(['expenses.view']);
        $this->expense([
            'type' => AgencyExpenseType::Rent,
            'title' => 'Office rent',
            'amount' => 2500,
            'recurrence' => AgencyExpenseRecurrence::Monthly,
            'next_due_date' => now()->addMonth()->toDateString(),
            'status' => ExpenseStatus::Pending,
        ], $actor);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/agency-expenses')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.type', 'rent')
            ->assertJsonPath('data.0.title', 'Office rent')
            ->assertJsonPath('data.0.amount', 2500)
            ->assertJsonPath('data.0.recurrence', 'monthly')
            ->assertJsonPath('data.0.status', 'pending')
            ->assertJsonPath('data.0.is_overdue', false)
            ->assertJsonPath('data.0.created_by.id', $actor->id);
    }

    public function test_index_filters_status_overdue_and_recurrence(): void
    {
        $actor = $this->actor(['expenses.view']);

        $this->expense(['title' => 'Paid internet', 'status' => ExpenseStatus::Paid, 'paid_date' => today()->toDateString(), 'recurrence' => AgencyExpenseRecurrence::Monthly, 'next_due_date' => now()->addMonth()->toDateString()], $actor);
        $this->expense(['title' => 'Upcoming phone bill', 'status' => ExpenseStatus::Pending, 'due_date' => now()->addWeek()->toDateString(), 'recurrence' => AgencyExpenseRecurrence::None, 'next_due_date' => null], $actor);
        $this->expense(['title' => 'Late subscription', 'status' => ExpenseStatus::Pending, 'due_date' => now()->subWeek()->toDateString(), 'recurrence' => AgencyExpenseRecurrence::Yearly, 'next_due_date' => now()->addYear()->toDateString()], $actor);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/agency-expenses?status=paid')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Paid internet');

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/agency-expenses?status=overdue')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Late subscription');

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/agency-expenses?recurrence=monthly')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Paid internet');
    }

    public function test_store_creates_overhead_with_defaults_and_logs(): void
    {
        $actor = $this->actor(['expenses.*']);

        $created = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/agency-expenses', [
                'type' => AgencyExpenseType::Internet->value,
                'title' => 'Office fibre',
                'amount' => 399.00,
                'vendor' => 'Telecom',
                'recurrence' => AgencyExpenseRecurrence::Monthly->value,
                'next_due_date' => now()->addMonth()->toDateString(),
            ])
            ->assertCreated()
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('recurrence', 'monthly')
            ->assertJsonPath('type', 'internet')
            ->assertJsonPath('amount', 399)
            ->assertJsonPath('created_by.id', $actor->id);

        $this->assertDatabaseHas('agency_expenses', [
            'id' => $created->json('id'),
            'agency_id' => $this->agency->id,
            'type' => 'internet',
            'status' => 'pending',
        ]);

        $this->assertDatabaseHas('activity_logs', [
            'module' => 'expenses',
            'action' => 'created',
            'entity_type' => AgencyExpense::class,
            'entity_id' => $created->json('id'),
            'agency_id' => $this->agency->id,
            'user_id' => $actor->id,
        ]);

        // Overdue is derived, never storable.
        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/agency-expenses', [
                'type' => AgencyExpenseType::Rent->value,
                'title' => 'Bad status',
                'amount' => 100,
                'status' => ExpenseStatus::Overdue->value,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);

        // Recurring bills need a next due date; one-off bills do not.
        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/agency-expenses', [
                'type' => AgencyExpenseType::Rent->value,
                'title' => 'Missing reminder',
                'amount' => 100,
                'recurrence' => AgencyExpenseRecurrence::Yearly->value,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['next_due_date']);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/agency-expenses', [
                'type' => AgencyExpenseType::Rent->value,
                'title' => 'Zero amount',
                'amount' => 0,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['amount']);
    }

    public function test_update_is_audited_and_foreign_ledger_rows_are_invisible(): void
    {
        $actor = $this->actor(['expenses.*']);
        $expense = $this->expense([
            'title' => 'Old title',
            'status' => ExpenseStatus::Pending,
        ], $actor);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/agency-expenses/'.$expense->id, [
                'title' => 'New title',
                'status' => ExpenseStatus::Paid->value,
                'paid_date' => today()->toDateString(),
            ])
            ->assertOk()
            ->assertJsonPath('title', 'New title')
            ->assertJsonPath('status', 'paid')
            ->assertJsonPath('paid_date', today()->toDateString());

        $this->assertDatabaseHas('activity_logs', [
            'module' => 'expenses',
            'action' => 'updated',
            'entity_type' => AgencyExpense::class,
            'entity_id' => $expense->id,
            'agency_id' => $this->agency->id,
            'user_id' => $actor->id,
        ]);

        $foreignAgency = Agency::factory()->create();
        $foreign = AgencyExpense::factory()->create([
            'agency_id' => $foreignAgency->id,
            'created_by' => User::factory()->create(['agency_id' => $foreignAgency->id])->id,
        ]);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/agency-expenses')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/agency-expenses/'.$foreign->id)
            ->assertNotFound();

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/agency-expenses/'.$foreign->id, ['title' => 'Hacked'])
            ->assertNotFound();
    }

    public function test_reporting_includes_overhead_but_keeps_it_out_of_car_profitability(): void
    {
        $actor = $this->actor(['dashboard.view', 'reports.view', 'expenses.*']);
        $from = today()->startOfMonth()->toDateString();
        $to = today()->toDateString();

        $car = Car::factory()->create(['agency_id' => $this->agency->id]);
        CarExpense::factory()->create([
            'agency_id' => $this->agency->id,
            'car_id' => $car->id,
            'created_by' => $actor->id,
            'status' => ExpenseStatus::Paid,
            'amount' => 200,
            'paid_date' => today()->toDateString(),
        ]);

        $this->expense(['title' => 'Office rent', 'type' => AgencyExpenseType::Rent, 'amount' => 300, 'status' => ExpenseStatus::Paid, 'paid_date' => today()->toDateString()], $actor);
        $this->expense(['title' => 'Phone bill', 'type' => AgencyExpenseType::Phones, 'amount' => 100, 'status' => ExpenseStatus::Pending], $actor);
        $this->expense(['title' => 'Late subscription', 'type' => AgencyExpenseType::Subscriptions, 'amount' => 50, 'status' => ExpenseStatus::Pending, 'due_date' => today()->subDay()->toDateString()], $actor);

        $summary = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/dashboard/summary?from='.$from.'&to='.$to)
            ->assertOk()
            ->json();

        $this->assertEqualsWithDelta(500, $summary['expenses']['paid'], 0.01);
        $this->assertEqualsWithDelta(150, $summary['expenses']['pending'], 0.01);
        $this->assertEqualsWithDelta(650, $summary['expenses']['total'], 0.01);
        $this->assertSame(1, $summary['expenses']['overdue_count']);
        $this->assertEqualsWithDelta(-650, $summary['net'], 0.01);

        $detail = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/dashboard/kpi/expenses?from='.$from.'&to='.$to)
            ->assertOk()
            ->json();

        $this->assertEqualsWithDelta(650, $detail['headline']['value'], 0.01);
        $this->assertEqualsWithDelta(500, $detail['headline']['paid'], 0.01);
        $this->assertEqualsWithDelta(150, $detail['headline']['pending'], 0.01);
        $this->assertSame(1, $detail['headline']['overdue_count']);
        $this->assertSame(4, $detail['rows_total']);
        $this->assertContains(
            'rent',
            array_column($detail['breakdown'], 'key'),
        );
        $this->assertTrue(
            collect($detail['rows'])->contains(fn (array $row): bool => $row['title'] === 'Office rent' && $row['car'] === null),
        );

        $timeline = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/reports/timeline?months=1')
            ->assertOk()
            ->json();

        $this->assertEqualsWithDelta(500, $timeline['expenses'][0], 0.01);

        $cars = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/reports/cars?from='.$from.'&to='.$to)
            ->assertOk()
            ->json();

        $this->assertEqualsWithDelta(200, $cars[0]['expenses'], 0.01);
    }
}
