<?php

namespace Tests\Feature;

use App\Enums\CarStatus;
use App\Enums\PeriodPreset;
use App\Models\Agency;
use App\Models\Car;
use App\Models\Client;
use App\Models\Reservation;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class RentalSettingsTest extends TestCase
{
    use RefreshDatabase;

    private function actor(Agency $agency, array $permissions): User
    {
        $role = Role::factory()->create(['permissions' => $permissions]);

        return User::factory()->create([
            'agency_id' => $agency->id,
            'role_id' => $role->id,
        ]);
    }

    private function car(Agency $agency, array $attributes = []): Car
    {
        return Car::factory()->create(array_merge([
            'agency_id' => $agency->id,
            'daily_price' => 300,
            'franchise_amount' => 750,
            'status' => CarStatus::Available,
        ], $attributes));
    }

    private function client(Agency $agency): Client
    {
        return Client::factory()->create(['agency_id' => $agency->id]);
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
        ], $overrides);
    }

    public function test_rental_defaults_can_be_updated_by_a_settings_manager(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $response = $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/rental', [
                'default_tax_rate' => 0.1,
                'default_deposit_amount' => 1500,
                'default_franchise_amount' => 800,
                'default_max_mileage' => 900,
                'default_price_per_additional_km' => 2.5,
            ]);

        $response->assertOk()
            ->assertJsonPath('default_tax_rate', 0.1)
            ->assertJsonPath('default_deposit_amount', 1500)
            ->assertJsonPath('default_franchise_amount', 800)
            ->assertJsonPath('default_max_mileage', 900)
            ->assertJsonPath('default_price_per_additional_km', 2.5);

        $agency->refresh();

        $this->assertSame(0.1, (float) $agency->default_tax_rate);
        $this->assertSame(1500.0, (float) $agency->default_deposit_amount);
        $this->assertSame(800.0, (float) $agency->default_franchise_amount);
        $this->assertSame(900, $agency->default_max_mileage);
        $this->assertSame(2.5, (float) $agency->default_price_per_additional_km);
    }

    public function test_rental_field_visibility_defaults_to_visible_and_can_be_toggled(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $agency->refresh();

        $this->assertTrue($agency->show_tax_rate);
        $this->assertTrue($agency->show_deposit_amount);
        $this->assertTrue($agency->show_franchise_amount);
        $this->assertTrue($agency->show_max_mileage);
        $this->assertTrue($agency->show_price_per_additional_km);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/rental', [
                'show_tax_rate' => false,
                'show_franchise_amount' => false,
            ])
            ->assertOk()
            ->assertJsonPath('show_tax_rate', false)
            ->assertJsonPath('show_deposit_amount', true)
            ->assertJsonPath('show_franchise_amount', false)
            ->assertJsonPath('show_max_mileage', true)
            ->assertJsonPath('show_price_per_additional_km', true);

        $agency->refresh();

        $this->assertFalse($agency->show_tax_rate);
        $this->assertTrue($agency->show_deposit_amount);
        $this->assertFalse($agency->show_franchise_amount);
        $this->assertTrue($agency->show_max_mileage);
        $this->assertTrue($agency->show_price_per_additional_km);
    }

    public function test_rental_field_visibility_rejects_non_boolean_values(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/rental', [
                'show_tax_rate' => 'maybe',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('show_tax_rate');
    }

    public function test_reservation_row_coloring_defaults_to_off_and_can_be_enabled(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $this->assertFalse($agency->refresh()->color_reservation_rows);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/rental', [
                'color_reservation_rows' => true,
            ])
            ->assertOk()
            ->assertJsonPath('color_reservation_rows', true);

        $this->assertTrue($agency->refresh()->color_reservation_rows);
    }

    public function test_reservation_row_coloring_rejects_non_boolean_values(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/rental', [
                'color_reservation_rows' => 'yes please',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('color_reservation_rows');
    }

    public function test_rental_defaults_update_requires_the_settings_permission(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['reservations.*']);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/rental', [
                'default_tax_rate' => 0.1,
            ])
            ->assertForbidden();

        $this->assertNull($agency->refresh()->default_tax_rate);
    }

    public function test_default_filter_period_defaults_to_the_current_month_and_can_be_changed(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $this->assertSame(PeriodPreset::Month, $agency->refresh()->default_period);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/system', [
                'default_period' => 'today',
            ])
            ->assertOk()
            ->assertJsonPath('default_period', 'today');

        $this->assertSame(PeriodPreset::Today, $agency->refresh()->default_period);
    }

    public function test_default_filter_period_rejects_an_unknown_value(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/system', [
                'default_period' => 'fortnight',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('default_period');

        $this->assertSame(PeriodPreset::Month, $agency->refresh()->default_period);
    }

    public function test_default_filter_period_requires_the_settings_permission(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['reservations.*']);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/system', [
                'default_period' => 'today',
            ])
            ->assertForbidden();

        $this->assertSame(PeriodPreset::Month, $agency->refresh()->default_period);
    }

    public function test_rental_defaults_reject_a_tax_rate_above_one_hundred_percent(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/rental', [
                'default_tax_rate' => 1.5,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('default_tax_rate');

        $this->assertNull($agency->refresh()->default_tax_rate);
    }

    public function test_create_reservation_copies_agency_rental_defaults(): void
    {
        $agency = Agency::factory()->create([
            'default_tax_rate' => 0.1,
            'default_deposit_amount' => 1500,
            'default_franchise_amount' => 800,
            'default_max_mileage' => 900,
            'default_price_per_additional_km' => 2.5,
        ]);
        $actor = $this->actor($agency, ['reservations.*']);
        $car = $this->car($agency);
        $client = $this->client($agency);

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/reservations', $this->storePayload($car, $client));

        $response->assertCreated()
            ->assertJsonPath('tax_rate', 0.1)
            ->assertJsonPath('deposit_amount', 1500)
            ->assertJsonPath('franchise_amount', 800)
            ->assertJsonPath('max_mileage', 900)
            ->assertJsonPath('price_per_additional_km', 2.5)
            ->assertJsonPath('tax_amount', 120)
            ->assertJsonPath('total_amount', 1320);

        $reservation = Reservation::query()->latest('id')->firstOrFail();

        $this->assertSame(0.1, (float) $reservation->tax_rate);
        $this->assertSame(1500.0, (float) $reservation->deposit_amount);
        $this->assertSame(800.0, (float) $reservation->franchise_amount);
        $this->assertSame(900, $reservation->max_mileage);
        $this->assertSame(2.5, (float) $reservation->price_per_additional_km);
        $this->assertSame(120.0, (float) $reservation->tax_amount);
        $this->assertSame(1320.0, (float) $reservation->total_amount);
    }

    public function test_create_reservation_accepts_manual_overrides_of_rental_defaults(): void
    {
        $agency = Agency::factory()->create([
            'default_tax_rate' => 0.1,
            'default_deposit_amount' => 1500,
            'default_franchise_amount' => 800,
            'default_max_mileage' => 900,
            'default_price_per_additional_km' => 2.5,
        ]);
        $actor = $this->actor($agency, ['reservations.*']);
        $car = $this->car($agency);
        $client = $this->client($agency);

        $response = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/reservations', $this->storePayload($car, $client, [
                'tax_rate' => 0.2,
                'deposit_amount' => 100,
                'franchise_amount' => 50,
                'max_mileage' => 100,
                'price_per_additional_km' => 3,
            ]));

        $response->assertCreated()
            ->assertJsonPath('tax_rate', 0.2)
            ->assertJsonPath('deposit_amount', 100)
            ->assertJsonPath('franchise_amount', 50)
            ->assertJsonPath('max_mileage', 100)
            ->assertJsonPath('price_per_additional_km', 3)
            ->assertJsonPath('tax_amount', 240)
            ->assertJsonPath('total_amount', 1440);

        $reservation = Reservation::query()->latest('id')->firstOrFail();

        $this->assertSame(0.2, (float) $reservation->tax_rate);
        $this->assertSame(100.0, (float) $reservation->deposit_amount);
        $this->assertSame(50.0, (float) $reservation->franchise_amount);
        $this->assertSame(100, $reservation->max_mileage);
        $this->assertSame(3.0, (float) $reservation->price_per_additional_km);
    }

    public function test_create_reservation_falls_back_to_the_car_franchise_when_no_default_is_configured(): void
    {
        $agency = Agency::factory()->create(['default_franchise_amount' => null]);
        $actor = $this->actor($agency, ['reservations.*']);
        $car = $this->car($agency, ['franchise_amount' => 750]);
        $client = $this->client($agency);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/reservations', $this->storePayload($car, $client))
            ->assertCreated()
            ->assertJsonPath('franchise_amount', 750);
    }

    public function test_changing_rental_defaults_does_not_reprice_existing_reservations(): void
    {
        $agency = Agency::factory()->create([
            'default_tax_rate' => 0.1,
            'default_deposit_amount' => 1500,
            'default_franchise_amount' => 800,
            'default_max_mileage' => 900,
            'default_price_per_additional_km' => 2.5,
        ]);
        $actor = $this->actor($agency, ['reservations.*']);
        $car = $this->car($agency);
        $client = $this->client($agency);

        $reservation = $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/reservations', $this->storePayload($car, $client))
            ->assertCreated()
            ->json();

        $agency->update([
            'default_tax_rate' => 0.2,
            'default_deposit_amount' => 10,
            'default_franchise_amount' => 20,
            'default_max_mileage' => 100,
            'default_price_per_additional_km' => 9,
        ]);

        $this->actingAs($actor, 'sanctum')
            ->patchJson("/api/v1/reservations/{$reservation['id']}", [
                'discount_amount' => 100,
            ])
            ->assertOk()
            ->assertJsonPath('tax_rate', 0.1)
            ->assertJsonPath('deposit_amount', 1500)
            ->assertJsonPath('franchise_amount', 800)
            ->assertJsonPath('max_mileage', 900)
            ->assertJsonPath('price_per_additional_km', 2.5)
            ->assertJsonPath('tax_amount', 110)
            ->assertJsonPath('total_amount', 1210);
    }

    public function test_quote_uses_the_agency_tax_default_when_no_rate_is_sent(): void
    {
        $agency = Agency::factory()->create(['default_tax_rate' => 0.1]);
        $actor = $this->actor($agency, ['reservations.*']);
        $car = $this->car($agency);

        $pickup = now()->addDay()->setTime(9, 0);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/pricing/quote', [
                'car_id' => $car->id,
                'pickup_datetime' => $pickup->toDateTimeString(),
                'expected_return_datetime' => $pickup->copy()->addDays(4)->toDateTimeString(),
            ])
            ->assertOk()
            ->assertJsonPath('tax_rate', 0.1)
            ->assertJsonPath('subtotal', 1200)
            ->assertJsonPath('tax_amount', 120)
            ->assertJsonPath('total_amount', 1320);
    }

    public function test_agency_signature_can_be_uploaded_and_is_returned(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $response = $this->actingAs($actor, 'sanctum')
            ->post(
                '/api/v1/settings/signature',
                ['file' => UploadedFile::fake()->image('signature.png', 600, 200)],
                ['Accept' => 'application/json'],
            );

        $response->assertOk();

        $path = $agency->refresh()->signature_path;

        $this->assertNotNull($path);
        $this->assertStringStartsWith('/storage/agencies/signatures/', $path);
        Storage::disk('public')->assertExists(str_replace('/storage/', '', $path));

        $response->assertJsonPath('signature', $path);
    }

    public function test_replacing_the_agency_signature_deletes_the_previous_file(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        Storage::disk('public')->put('agencies/signatures/old.png', 'old signature');
        $agency->update(['signature_path' => '/storage/agencies/signatures/old.png']);

        $this->actingAs($actor, 'sanctum')
            ->post(
                '/api/v1/settings/signature',
                ['file' => UploadedFile::fake()->image('new.png', 600, 200)],
                ['Accept' => 'application/json'],
            )
            ->assertOk();

        $newPath = $agency->refresh()->signature_path;

        $this->assertNotSame('/storage/agencies/signatures/old.png', $newPath);
        Storage::disk('public')->assertMissing('agencies/signatures/old.png');
        Storage::disk('public')->assertExists(str_replace('/storage/', '', $newPath));
    }

    public function test_replacing_the_agency_signature_keeps_the_file_an_issued_reservation_references(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        Storage::disk('public')->put('agencies/signatures/old.png', 'old signature');
        $agency->update(['signature_path' => '/storage/agencies/signatures/old.png']);

        Reservation::factory()->create([
            'agency_id' => $agency->id,
            'car_id' => $this->car($agency)->id,
            'primary_client_id' => $this->client($agency)->id,
            'agency_signature_path' => '/storage/agencies/signatures/old.png',
        ]);

        $this->actingAs($actor, 'sanctum')
            ->post(
                '/api/v1/settings/signature',
                ['file' => UploadedFile::fake()->image('new.png', 600, 200)],
                ['Accept' => 'application/json'],
            )
            ->assertOk();

        $this->assertNotSame('/storage/agencies/signatures/old.png', $agency->refresh()->signature_path);
        Storage::disk('public')->assertExists('agencies/signatures/old.png');
    }

    public function test_removing_the_agency_signature_keeps_the_file_an_issued_reservation_references(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        Storage::disk('public')->put('agencies/signatures/old.png', 'old signature');
        $agency->update(['signature_path' => '/storage/agencies/signatures/old.png']);

        Reservation::factory()->create([
            'agency_id' => $agency->id,
            'car_id' => $this->car($agency)->id,
            'primary_client_id' => $this->client($agency)->id,
            'agency_signature_path' => '/storage/agencies/signatures/old.png',
        ]);

        $this->actingAs($actor, 'sanctum')
            ->deleteJson('/api/v1/settings/signature')
            ->assertOk()
            ->assertJsonPath('signature', null);

        Storage::disk('public')->assertExists('agencies/signatures/old.png');
    }

    public function test_creating_a_reservation_freezes_the_agency_signature(): void
    {
        $agency = Agency::factory()->create([
            'signature_path' => '/storage/agencies/signatures/signature.png',
        ]);
        $actor = $this->actor($agency, ['reservations.*']);
        $car = $this->car($agency);
        $client = $this->client($agency);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/reservations', $this->storePayload($car, $client))
            ->assertCreated();

        $reservation = Reservation::query()->latest('id')->firstOrFail();

        $this->assertSame(
            '/storage/agencies/signatures/signature.png',
            $reservation->agency_signature_path,
        );
    }

    public function test_agency_signature_upload_rejects_non_images(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $this->actingAs($actor, 'sanctum')
            ->post(
                '/api/v1/settings/signature',
                ['file' => UploadedFile::fake()->create('contract.pdf', 100, 'application/pdf')],
                ['Accept' => 'application/json'],
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file');

        $this->assertNull($agency->refresh()->signature_path);
    }

    public function test_agency_signature_can_be_removed(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        Storage::disk('public')->put('agencies/signatures/signature.png', 'signature');
        $agency->update(['signature_path' => '/storage/agencies/signatures/signature.png']);

        $this->actingAs($actor, 'sanctum')
            ->deleteJson('/api/v1/settings/signature')
            ->assertOk()
            ->assertJsonPath('signature', null);

        $this->assertNull($agency->refresh()->signature_path);
        Storage::disk('public')->assertMissing('agencies/signatures/signature.png');
    }

    public function test_agency_signature_requires_the_settings_manage_permission(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['reservations.view']);

        $this->actingAs($actor, 'sanctum')
            ->post(
                '/api/v1/settings/signature',
                ['file' => UploadedFile::fake()->image('signature.png')],
                ['Accept' => 'application/json'],
            )
            ->assertForbidden();
    }

    public function test_agency_stamp_can_be_uploaded_and_is_returned(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $response = $this->actingAs($actor, 'sanctum')
            ->post(
                '/api/v1/settings/stamp',
                ['file' => UploadedFile::fake()->image('stamp.png', 400, 400)],
                ['Accept' => 'application/json'],
            );

        $response->assertOk();

        $path = $agency->refresh()->stamp_path;

        $this->assertNotNull($path);
        $this->assertStringStartsWith('/storage/agencies/stamps/', $path);
        Storage::disk('public')->assertExists(str_replace('/storage/', '', $path));

        $response->assertJsonPath('stamp', $path);
    }

    public function test_agency_stamp_can_be_removed(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        Storage::disk('public')->put('agencies/stamps/stamp.png', 'stamp');
        $agency->update(['stamp_path' => '/storage/agencies/stamps/stamp.png']);

        $this->actingAs($actor, 'sanctum')
            ->deleteJson('/api/v1/settings/stamp')
            ->assertOk()
            ->assertJsonPath('stamp', null);

        $this->assertNull($agency->refresh()->stamp_path);
        Storage::disk('public')->assertMissing('agencies/stamps/stamp.png');
    }

    public function test_removing_the_agency_stamp_keeps_the_file_an_issued_reservation_references(): void
    {
        Storage::fake('public');
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        Storage::disk('public')->put('agencies/stamps/old.png', 'old stamp');
        $agency->update(['stamp_path' => '/storage/agencies/stamps/old.png']);

        Reservation::factory()->create([
            'agency_id' => $agency->id,
            'car_id' => $this->car($agency)->id,
            'primary_client_id' => $this->client($agency)->id,
            'agency_stamp_path' => '/storage/agencies/stamps/old.png',
        ]);

        $this->actingAs($actor, 'sanctum')
            ->deleteJson('/api/v1/settings/stamp')
            ->assertOk()
            ->assertJsonPath('stamp', null);

        Storage::disk('public')->assertExists('agencies/stamps/old.png');
    }

    public function test_creating_a_reservation_freezes_the_agency_stamp(): void
    {
        $agency = Agency::factory()->create([
            'stamp_path' => '/storage/agencies/stamps/stamp.png',
        ]);
        $actor = $this->actor($agency, ['reservations.*']);
        $car = $this->car($agency);
        $client = $this->client($agency);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/reservations', $this->storePayload($car, $client))
            ->assertCreated();

        $reservation = Reservation::query()->latest('id')->firstOrFail();

        $this->assertSame(
            '/storage/agencies/stamps/stamp.png',
            $reservation->agency_stamp_path,
        );
    }

    public function test_artwork_apply_flags_can_be_toggled(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor($agency, ['settings.manage']);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/artwork', [
                'apply_signature' => false,
                'apply_stamp' => false,
            ])
            ->assertOk()
            ->assertJsonPath('apply_signature', false)
            ->assertJsonPath('apply_stamp', false);

        $agency->refresh();

        $this->assertFalse($agency->apply_signature);
        $this->assertFalse($agency->apply_stamp);
    }

    public function test_new_reservations_are_issued_without_artwork_when_the_apply_flags_are_off(): void
    {
        $agency = Agency::factory()->create([
            'signature_path' => '/storage/agencies/signatures/signature.png',
            'stamp_path' => '/storage/agencies/stamps/stamp.png',
            'apply_signature' => false,
            'apply_stamp' => false,
        ]);
        $actor = $this->actor($agency, ['reservations.*']);
        $car = $this->car($agency);
        $client = $this->client($agency);

        $this->actingAs($actor, 'sanctum')
            ->postJson('/api/v1/reservations', $this->storePayload($car, $client))
            ->assertCreated();

        $reservation = Reservation::query()->latest('id')->firstOrFail();

        $this->assertNull($reservation->agency_signature_path);
        $this->assertNull($reservation->agency_stamp_path);
    }
}
