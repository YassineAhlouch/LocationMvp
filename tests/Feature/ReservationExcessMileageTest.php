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

class ReservationExcessMileageTest extends TestCase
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

    /**
     * @return array<string, mixed>
     */
    private function storePayload(Car $car, Client $client, array $overrides = []): array
    {
        $pickup = now()->addDay()->setTime(9, 0);

        return array_merge([
            'car_id' => $car->id,
            'primary_client_id' => $client->id,
            'pickup_datetime' => $pickup->toDateTimeString(),
            'expected_return_datetime' => $pickup->copy()->addDays(4)->toDateTimeString(),
            'deposit_amount' => 1000,
        ], $overrides);
    }

    private function activeReservation(User $actor, array $attributes = []): Reservation
    {
        $car = Car::factory()->create([
            'agency_id' => $this->agency->id,
            'daily_price' => 300,
            'current_mileage' => 50000,
            'status' => CarStatus::Rented,
        ]);

        return Reservation::factory()->active()->create(array_merge([
            'agency_id' => $this->agency->id,
            'car_id' => $car->id,
            'primary_client_id' => Client::factory()->create(['agency_id' => $this->agency->id])->id,
            'created_by' => $actor->id,
            'total_amount' => 900,
        ], $attributes));
    }

    public function test_creation_persists_mileage_allowance_and_rate(): void
    {
        $actor = $this->actor(['reservations.*']);
        $car = Car::factory()->create([
            'agency_id' => $this->agency->id,
            'daily_price' => 300,
            'status' => CarStatus::Available,
        ]);
        $client = Client::factory()->create(['agency_id' => $this->agency->id]);

        $response = $this->actingAs($actor, 'sanctum')->postJson(
            '/api/v1/reservations',
            $this->storePayload($car, $client, [
                'max_mileage' => 800,
                'price_per_additional_km' => 1.75,
            ]),
        );

        $response->assertCreated()
            ->assertJsonPath('max_mileage', 800)
            ->assertJsonPath('price_per_additional_km', 1.75);

        $this->assertDatabaseHas('reservations', [
            'id' => $response->json('id'),
            'max_mileage' => 800,
            'price_per_additional_km' => '1.75',
        ]);
    }

    public function test_update_persists_and_audits_mileage_allowance_and_rate(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor);

        $response = $this->actingAs($actor, 'sanctum')->patchJson("/api/v1/reservations/{$reservation->id}", [
            'max_mileage' => 1500,
            'price_per_additional_km' => 3.25,
        ]);

        $response->assertOk()
            ->assertJsonPath('max_mileage', 1500)
            ->assertJsonPath('price_per_additional_km', 3.25);

        $this->assertDatabaseHas('reservations', [
            'id' => $reservation->id,
            'max_mileage' => 1500,
            'price_per_additional_km' => '3.25',
        ]);

        foreach (['max_mileage' => '1500', 'price_per_additional_km' => '3.25'] as $field => $newValue) {
            $this->assertDatabaseHas('reservation_changes', [
                'reservation_id' => $reservation->id,
                'field_name' => $field,
                'change_type' => 'manual_edit',
                'new_value' => $newValue,
            ]);
        }
    }

    public function test_reservation_list_exposes_car_current_mileage_for_activate_dialog(): void
    {
        $actor = $this->actor(['reservations.*']);
        $this->activeReservation($actor);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/reservations')
            ->assertOk()
            ->assertJsonPath('data.0.car.current_mileage', 50000);
    }

    public function test_return_above_allowance_adds_the_extra_kilometre_charge_to_the_total(): void
    {
        $actor = $this->actor(['reservations.*']);
        // 51,200 − 50,000 pickup − 1,000 allowance = 200 extra km × 2.50 = 500.
        $reservation = $this->activeReservation($actor, [
            'max_mileage' => 1000,
            'price_per_additional_km' => 2.5,
        ]);

        $response = $this->actingAs($actor, 'sanctum')->postJson(
            "/api/v1/reservations/{$reservation->id}/complete",
            ['return_mileage' => 51200, 'accident_reported' => false],
        );

        $response->assertOk()
            ->assertJsonPath('status', 'completed')
            ->assertJsonPath('excess_mileage', 200);
        $this->assertEqualsWithDelta(500.0, $response->json('excess_mileage_charge'), 0.001);
        $this->assertEqualsWithDelta(1400.0, $response->json('total_amount'), 0.001);

        $this->assertDatabaseHas('reservations', [
            'id' => $reservation->id,
            'total_amount' => '1400.00',
        ]);

        $this->assertDatabaseHas('reservation_changes', [
            'reservation_id' => $reservation->id,
            'field_name' => 'total_amount',
            'change_type' => 'pricing_update',
            'old_value' => '900.00',
            'new_value' => '1400.00',
        ]);

        $this->assertDatabaseHas('activity_logs', [
            'entity_type' => $reservation->getMorphClass(),
            'entity_id' => $reservation->id,
            'action' => 'excess_mileage_charged',
        ]);
    }

    public function test_return_within_allowance_does_not_change_the_total(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor, [
            'max_mileage' => 1200,
            'price_per_additional_km' => 2.5,
        ]);

        $response = $this->actingAs($actor, 'sanctum')->postJson(
            "/api/v1/reservations/{$reservation->id}/complete",
            ['return_mileage' => 51200, 'accident_reported' => false],
        );

        $response->assertOk()
            ->assertJsonPath('status', 'completed')
            ->assertJsonPath('excess_mileage', 0);
        $this->assertEqualsWithDelta(0.0, $response->json('excess_mileage_charge'), 0.001);
        $this->assertEqualsWithDelta(900.0, $response->json('total_amount'), 0.001);

        $this->assertDatabaseMissing('activity_logs', [
            'entity_type' => $reservation->getMorphClass(),
            'entity_id' => $reservation->id,
            'action' => 'excess_mileage_charged',
        ]);
    }

    public function test_zero_allowance_keeps_older_reservations_unchanged(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor, [
            'max_mileage' => 0,
            'price_per_additional_km' => 2.5,
        ]);

        $response = $this->actingAs($actor, 'sanctum')->postJson(
            "/api/v1/reservations/{$reservation->id}/complete",
            ['return_mileage' => 51200, 'accident_reported' => false],
        );

        $response->assertOk()->assertJsonPath('status', 'completed');
        $this->assertEqualsWithDelta(900.0, $response->json('total_amount'), 0.001);
    }

    public function test_missing_return_mileage_does_not_trigger_a_charge(): void
    {
        $actor = $this->actor(['reservations.*']);
        $reservation = $this->activeReservation($actor, [
            'max_mileage' => 1000,
            'price_per_additional_km' => 2.5,
        ]);

        $response = $this->actingAs($actor, 'sanctum')->postJson(
            "/api/v1/reservations/{$reservation->id}/complete",
            ['accident_reported' => false],
        );

        $response->assertOk()->assertJsonPath('status', 'completed');
        $this->assertEqualsWithDelta(900.0, $response->json('total_amount'), 0.001);
    }
}
