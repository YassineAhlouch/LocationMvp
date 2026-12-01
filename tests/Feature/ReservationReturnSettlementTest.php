<?php

namespace Tests\Feature;

use App\Enums\CarStatus;
use App\Models\Agency;
use App\Models\Car;
use App\Models\Client;
use App\Models\Reservation;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReservationReturnSettlementTest extends TestCase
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

    private function activeReservation(User $actor, array $attributes = []): Reservation
    {
        $car = Car::factory()->create([
            'agency_id' => $this->agency->id,
            'daily_price' => 300,
            'status' => CarStatus::Rented,
        ]);

        return Reservation::factory()->active()->create(array_merge([
            'agency_id' => $this->agency->id,
            'car_id' => $car->id,
            'primary_client_id' => Client::factory()->create(['agency_id' => $this->agency->id])->id,
            'created_by' => $actor->id,
            'deposit_amount' => 1000,
            'franchise_amount' => 750,
        ], $attributes));
    }

    public function test_good_condition_return_returns_full_caution_and_completes_reservation(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor);

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/complete", [
                'return_mileage' => 51200,
                'accident_reported' => false,
            ]);

        $response->assertOk()
            ->assertJsonPath('status', 'completed')
            ->assertJsonPath('accident_reported', false)
            ->assertJsonPath('caution_exists', true)
            ->assertJsonPath('franchise_exists', false);

        $this->assertEqualsWithDelta(1000.0, $response->json('caution_returned_amount'), 0.001);
        $this->assertEqualsWithDelta(0.0, $response->json('caution_deducted_amount'), 0.001);
        $this->assertEqualsWithDelta(0.0, $response->json('franchise_applied_amount'), 0.001);

        $this->assertDatabaseHas('reservations', [
            'id' => $reservation->id,
            'status' => 'completed',
            'accident_reported' => 0,
            'caution_exists' => 1,
            'caution_returned_amount' => '1000.00',
            'caution_deducted_amount' => '0.00',
            'franchise_exists' => 0,
            'franchise_applied_amount' => '0.00',
        ]);

        $this->assertDatabaseHas('reservation_changes', [
            'reservation_id' => $reservation->id,
            'field_name' => 'caution_returned_amount',
            'change_type' => 'return_settlement',
            'new_value' => '1000.00',
        ]);

        $this->assertDatabaseHas('activity_logs', [
            'entity_type' => $reservation->getMorphClass(),
            'entity_id' => $reservation->id,
            'action' => 'return_settled',
        ]);
    }

    public function test_accepts_string_boolean_flags_from_form_submissions(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor);

        $response = $this->actingAs($actor, 'sanctum')
            ->post("/api/v1/reservations/{$reservation->id}/complete", [
                'return_mileage' => 51200,
                'accident_reported' => 'true',
                'caution_exists' => 'true',
                'caution_deducted_amount' => '250',
                'franchise_exists' => 'false',
                'franchise_applied_amount' => '0',
                'reason' => 'Scratch on door',
            ]);

        $response->assertOk()
            ->assertJsonPath('status', 'completed')
            ->assertJsonPath('accident_reported', true)
            ->assertJsonPath('caution_exists', true)
            ->assertJsonPath('franchise_exists', false);

        $this->assertEqualsWithDelta(750.0, $response->json('caution_returned_amount'), 0.001);
    }

    public function test_accident_return_records_confirmed_caution_deduction_and_franchise(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor);

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/complete", [
                'return_mileage' => 51200,
                'accident_reported' => true,
                'caution_exists' => true,
                'caution_deducted_amount' => 250,
                'franchise_exists' => true,
                'franchise_applied_amount' => 750,
                'reason' => 'Rear bumper damage',
            ]);

        $response->assertOk()
            ->assertJsonPath('status', 'completed')
            ->assertJsonPath('return_settlement_notes', 'Rear bumper damage');

        $this->assertEqualsWithDelta(750.0, $response->json('caution_returned_amount'), 0.001);
        $this->assertEqualsWithDelta(250.0, $response->json('caution_deducted_amount'), 0.001);
        $this->assertEqualsWithDelta(750.0, $response->json('franchise_applied_amount'), 0.001);

        $this->assertDatabaseHas('reservations', [
            'id' => $reservation->id,
            'return_settlement_notes' => 'Rear bumper damage',
        ]);

        $this->assertDatabaseHas('reservation_changes', [
            'reservation_id' => $reservation->id,
            'field_name' => 'return_settlement_notes',
            'change_type' => 'return_settlement',
            'new_value' => 'Rear bumper damage',
        ]);

        $this->assertDatabaseHas('reservation_changes', [
            'reservation_id' => $reservation->id,
            'field_name' => 'caution_deducted_amount',
            'change_type' => 'return_settlement',
            'new_value' => '250.00',
            'reason' => 'Rear bumper damage',
        ]);

        $this->assertDatabaseHas('reservation_changes', [
            'reservation_id' => $reservation->id,
            'field_name' => 'franchise_applied_amount',
            'change_type' => 'return_settlement',
            'new_value' => '750.00',
            'reason' => 'Rear bumper damage',
        ]);
    }

    public function test_accident_return_rejects_missing_confirmations_and_reason(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor);

        $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/complete", [
                'return_mileage' => 51200,
                'accident_reported' => true,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['caution_exists', 'franchise_exists', 'reason']);

        $this->assertDatabaseHas('reservations', [
            'id' => $reservation->id,
            'status' => 'active',
            'accident_reported' => 0,
        ]);
    }

    public function test_accident_return_rejects_deduction_exceeding_caution(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor);

        $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/complete", [
                'return_mileage' => 51200,
                'accident_reported' => true,
                'caution_exists' => true,
                'caution_deducted_amount' => 1200,
                'franchise_exists' => false,
                'reason' => 'Damage',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['caution_deducted_amount']);

        $this->assertDatabaseHas('reservations', [
            'id' => $reservation->id,
            'status' => 'active',
        ]);
    }

    public function test_accident_return_rejects_deduction_when_no_caution_exists(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor);

        $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/complete", [
                'return_mileage' => 51200,
                'accident_reported' => true,
                'caution_exists' => false,
                'caution_deducted_amount' => 100,
                'franchise_exists' => false,
                'reason' => 'Damage',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['caution_deducted_amount']);
    }

    public function test_accident_return_accepts_franchise_amount_above_snapshot(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor, ['franchise_amount' => 0]);

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/complete", [
                'return_mileage' => 51200,
                'accident_reported' => true,
                'caution_exists' => true,
                'caution_deducted_amount' => 0,
                'franchise_exists' => true,
                'franchise_applied_amount' => 800,
                'reason' => 'Damage',
            ]);

        $response->assertOk()->assertJsonPath('status', 'completed');

        $this->assertEqualsWithDelta(800.0, $response->json('franchise_applied_amount'), 0.001);
    }
}
