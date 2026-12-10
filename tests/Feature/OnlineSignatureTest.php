<?php

namespace Tests\Feature;

use App\Models\Agency;
use App\Models\Car;
use App\Models\Client;
use App\Models\Reservation;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OnlineSignatureTest extends TestCase
{
    use RefreshDatabase;

    private const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    private Agency $agency;

    protected function setUp(): void
    {
        parent::setUp();

        $this->agency = Agency::factory()->create([
            'digital_signature_enabled' => true,
        ]);
    }

    private function actor(array $permissions, ?Agency $agency = null): User
    {
        $role = Role::factory()->create(['permissions' => $permissions]);

        return User::factory()->create([
            'agency_id' => ($agency ?? $this->agency)->id,
            'role_id' => $role->id,
        ]);
    }

    private function reservation(array $attributes = []): Reservation
    {
        return Reservation::factory()->create(array_merge([
            'agency_id' => $this->agency->id,
            'car_id' => Car::factory()->create(['agency_id' => $this->agency->id])->id,
            'primary_client_id' => Client::factory()->create([
                'agency_id' => $this->agency->id,
            ])->id,
        ], $attributes));
    }

    private function issuedLink(Reservation $reservation): array
    {
        return $this->actingAs($this->actor(['reservations.update']), 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/signature-link")
            ->assertCreated()
            ->json();
    }

    // ------------------------------------------------------------- settings

    public function test_online_signing_is_disabled_by_default_and_can_be_enabled(): void
    {
        $agency = Agency::factory()->create();
        $actor = $this->actor(['settings.manage'], $agency);

        $this->assertFalse($agency->refresh()->digital_signature_enabled);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/rental', [
                'digital_signature_enabled' => true,
            ])
            ->assertOk()
            ->assertJsonPath('digital_signature_enabled', true);

        $this->assertTrue($agency->refresh()->digital_signature_enabled);
    }

    public function test_online_signing_setting_rejects_non_boolean_values(): void
    {
        $actor = $this->actor(['settings.manage']);

        $this->actingAs($actor, 'sanctum')
            ->patchJson('/api/v1/settings/rental', [
                'digital_signature_enabled' => 'sometimes',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('digital_signature_enabled');
    }

    // --------------------------------------------------------- link issuing

    public function test_generating_a_signing_link_requires_the_update_permission(): void
    {
        $reservation = $this->reservation();
        $outsider = $this->actor(['reservations.view']);

        $this->actingAs($outsider, 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/signature-link")
            ->assertForbidden();

        $this->assertNull($reservation->refresh()->signature_token);
    }

    public function test_generating_a_signing_link_is_refused_when_the_agency_did_not_opt_in(): void
    {
        $this->agency->update(['digital_signature_enabled' => false]);
        $reservation = $this->reservation();

        $this->actingAs($this->actor(['reservations.update']), 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/signature-link")
            ->assertStatus(422);

        $this->assertNull($reservation->refresh()->signature_token);
    }

    public function test_generating_a_signing_link_returns_a_token_and_expiry(): void
    {
        $reservation = $this->reservation();
        $response = $this->issuedLink($reservation);

        $this->assertSame(64, strlen($response['token']));
        $this->assertSame('/signature/'.$response['token'], $response['path']);
        $this->assertNotNull($response['expires_at']);

        $reservation->refresh();

        $this->assertSame($response['token'], $reservation->signature_token);
        $this->assertTrue($reservation->hasValidSignatureToken());
    }

    public function test_rotating_the_link_invalidates_the_previous_one(): void
    {
        $reservation = $this->reservation();
        $first = $this->issuedLink($reservation);
        $second = $this->issuedLink($reservation);

        $this->assertNotSame($first['token'], $second['token']);

        $this->getJson('/api/v1/signature/'.$first['token'])->assertNotFound();
        $this->getJson('/api/v1/signature/'.$second['token'])->assertOk();
    }

    public function test_a_signed_reservation_cannot_issue_a_new_link(): void
    {
        $reservation = $this->reservation([
            'client_signature' => self::PNG,
            'signature_signer_name' => 'Jane Doe',
            'signature_signed_at' => now(),
        ]);

        $this->actingAs($this->actor(['reservations.update']), 'sanctum')
            ->postJson("/api/v1/reservations/{$reservation->id}/signature-link")
            ->assertStatus(409);
    }

    public function test_revoking_a_link_clears_the_token(): void
    {
        $reservation = $this->reservation();
        $link = $this->issuedLink($reservation);

        $this->actingAs($this->actor(['reservations.update']), 'sanctum')
            ->deleteJson("/api/v1/reservations/{$reservation->id}/signature-link")
            ->assertNoContent();

        $this->assertNull($reservation->refresh()->signature_token);
        $this->getJson('/api/v1/signature/'.$link['token'])->assertNotFound();
    }

    // ---------------------------------------------------------- public flow

    public function test_an_unknown_token_returns_not_found(): void
    {
        $this->getJson('/api/v1/signature/not-a-real-token')->assertNotFound();
    }

    public function test_an_expired_link_cannot_be_opened_or_signed(): void
    {
        $reservation = $this->reservation([
            'signature_token' => str_repeat('a', 64),
            'signature_token_expires_at' => now()->subMinute(),
        ]);

        $this->getJson("/api/v1/signature/{$reservation->signature_token}")
            ->assertStatus(410);

        $this->postJson("/api/v1/signature/{$reservation->signature_token}", [
            'signer_name' => 'Jane Doe',
            'signature' => self::PNG,
            'consent' => true,
        ])->assertStatus(410);
    }

    public function test_disabling_online_signing_invalidates_existing_links(): void
    {
        $reservation = $this->reservation();
        $link = $this->issuedLink($reservation);

        $this->agency->update(['digital_signature_enabled' => false]);

        $this->getJson('/api/v1/signature/'.$link['token'])->assertNotFound();

        $this->postJson('/api/v1/signature/'.$link['token'], [
            'signer_name' => 'Jane Doe',
            'signature' => self::PNG,
            'consent' => true,
        ])->assertNotFound();

        $this->assertNull($reservation->refresh()->signature_signed_at);
    }

    public function test_the_public_page_receives_the_contract_and_signing_state(): void
    {
        $reservation = $this->reservation();
        $link = $this->issuedLink($reservation);

        $this->getJson('/api/v1/signature/'.$link['token'])
            ->assertOk()
            ->assertJsonPath('can_sign', true)
            ->assertJsonPath('signature.signed', false)
            ->assertJsonPath('reservation.id', $reservation->id)
            ->assertJsonPath('agency.id', $this->agency->id)
            ->assertJsonPath('agency.digital_signature_enabled', true);
    }

    public function test_the_client_can_sign_and_the_signature_is_stored(): void
    {
        $reservation = $this->reservation();
        $link = $this->issuedLink($reservation);

        $this->postJson('/api/v1/signature/'.$link['token'], [
            'signer_name' => 'Jane Doe',
            'signature' => self::PNG,
            'consent' => true,
        ])
            ->assertOk()
            ->assertJsonPath('can_sign', false)
            ->assertJsonPath('signature.signed', true)
            ->assertJsonPath('signature.signer_name', 'Jane Doe')
            ->assertJsonPath('signature.image', self::PNG);

        $reservation->refresh();

        $this->assertSame(self::PNG, $reservation->client_signature);
        $this->assertSame('Jane Doe', $reservation->signature_signer_name);
        $this->assertNotNull($reservation->signature_signed_at);
        $this->assertNotNull($reservation->signature_signed_ip);
    }

    public function test_signing_freezes_the_agency_signature_current_at_that_moment(): void
    {
        $reservation = $this->reservation([
            'agency_signature_path' => '/storage/agencies/signatures/old.png',
        ]);
        $link = $this->issuedLink($reservation);

        // The agency replaced its artwork between booking and signing.
        $this->agency->update([
            'signature_path' => '/storage/agencies/signatures/new.png',
        ]);

        $this->postJson('/api/v1/signature/'.$link['token'], [
            'signer_name' => 'Jane Doe',
            'signature' => self::PNG,
            'consent' => true,
        ])
            ->assertOk()
            ->assertJsonPath('agency.signature', '/storage/agencies/signatures/new.png');

        $this->assertSame(
            '/storage/agencies/signatures/new.png',
            $reservation->refresh()->agency_signature_path,
        );
    }

    public function test_signing_freezes_the_agency_stamp_current_at_that_moment(): void
    {
        $reservation = $this->reservation([
            'agency_stamp_path' => '/storage/agencies/stamps/old.png',
        ]);
        $link = $this->issuedLink($reservation);

        // The agency replaced its stamp between booking and signing.
        $this->agency->update([
            'stamp_path' => '/storage/agencies/stamps/new.png',
        ]);

        $this->postJson('/api/v1/signature/'.$link['token'], [
            'signer_name' => 'Jane Doe',
            'signature' => self::PNG,
            'consent' => true,
        ])
            ->assertOk()
            ->assertJsonPath('agency.stamp', '/storage/agencies/stamps/new.png');

        $this->assertSame(
            '/storage/agencies/stamps/new.png',
            $reservation->refresh()->agency_stamp_path,
        );
    }

    public function test_signing_with_artwork_disabled_freezes_no_artwork(): void
    {
        $reservation = $this->reservation([
            'agency_signature_path' => '/storage/agencies/signatures/old.png',
            'agency_stamp_path' => '/storage/agencies/stamps/old.png',
        ]);
        $link = $this->issuedLink($reservation);

        // The agency stops applying its artwork before the client signs.
        $this->agency->update([
            'apply_signature' => false,
            'apply_stamp' => false,
        ]);

        $this->postJson('/api/v1/signature/'.$link['token'], [
            'signer_name' => 'Jane Doe',
            'signature' => self::PNG,
            'consent' => true,
        ])
            ->assertOk()
            ->assertJsonPath('agency.signature', null)
            ->assertJsonPath('agency.stamp', null);

        $reservation->refresh();

        $this->assertNull($reservation->agency_signature_path);
        $this->assertNull($reservation->agency_stamp_path);
    }

    public function test_a_second_signature_is_rejected_without_overwriting_the_first(): void
    {
        $reservation = $this->reservation();
        $link = $this->issuedLink($reservation);

        $this->postJson('/api/v1/signature/'.$link['token'], [
            'signer_name' => 'Jane Doe',
            'signature' => self::PNG,
            'consent' => true,
        ])->assertOk();

        $this->postJson('/api/v1/signature/'.$link['token'], [
            'signer_name' => 'Someone Else',
            'signature' => self::PNG,
            'consent' => true,
        ])->assertStatus(409);

        $this->assertSame('Jane Doe', $reservation->refresh()->signature_signer_name);
    }

    public function test_the_signature_payload_is_validated(): void
    {
        $reservation = $this->reservation();
        $link = $this->issuedLink($reservation);

        $this->postJson('/api/v1/signature/'.$link['token'], [
            'signer_name' => '',
            'signature' => 'not-an-image',
            'consent' => false,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['signer_name', 'signature', 'consent']);
    }

    public function test_the_authenticated_invoice_exposes_the_captured_signature(): void
    {
        $actor = $this->actor(['reservations.view']);
        $reservation = $this->reservation([
            'client_signature' => self::PNG,
            'signature_signer_name' => 'Jane Doe',
            'signature_signed_at' => now(),
        ]);

        $this->actingAs($actor, 'sanctum')
            ->getJson("/api/v1/reservations/{$reservation->id}/contract")
            ->assertOk()
            ->assertJsonPath('signature.signed', true)
            ->assertJsonPath('signature.signer_name', 'Jane Doe')
            ->assertJsonPath('signature.image', self::PNG)
            ->assertJsonPath('reservation.signature.signed', true);
    }
}
