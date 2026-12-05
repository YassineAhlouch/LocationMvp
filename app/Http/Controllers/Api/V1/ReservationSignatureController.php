<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Reservations\StoreSignatureLinkRequest;
use App\Models\Reservation;
use App\Services\Activity\LogsActivity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

/**
 * Issues and revokes the one-time link an agency sends to have a contract
 * signed online. Only available when the agency opted into digital signatures.
 */
class ReservationSignatureController extends Controller
{
    use LogsActivity;

    /**
     * Create (or rotate) the signing link. Rotating invalidates any link that
     * was previously sent but not used yet.
     */
    public function store(
        StoreSignatureLinkRequest $request,
        Reservation $reservation,
    ): JsonResponse {
        $agency = $request->user()->agency;

        abort_if($agency === null, 404, 'No agency is associated with this account.');

        abort_unless(
            (bool) $agency->digital_signature_enabled,
            422,
            'Online contract signing is disabled for this agency.',
        );

        abort_if(
            $reservation->isSignedOnline(),
            409,
            'This contract has already been signed online.',
        );

        $expiresAt = now()->addDays((int) $request->input('expires_in_days', 7));
        $token = Str::random(64);

        $reservation->update([
            'signature_token' => $token,
            'signature_token_expires_at' => $expiresAt,
        ]);

        $this->logActivity(
            'reservations',
            'updated',
            $reservation,
            $request->user(),
            'Online signing link generated',
            null,
            ['expires_at' => $expiresAt->toIso8601String()],
        );

        return response()->json([
            'token' => $token,
            'path' => '/signature/'.$token,
            'expires_at' => $expiresAt->toIso8601String(),
        ], 201);
    }

    /**
     * Revoke the current link. An already captured signature is never erased
     * here — only the ability to open the link.
     */
    public function destroy(Request $request, Reservation $reservation): Response
    {
        $reservation->update([
            'signature_token' => null,
            'signature_token_expires_at' => null,
        ]);

        $this->logActivity(
            'reservations',
            'updated',
            $reservation,
            $request->user(),
            'Online signing link revoked',
        );

        return response()->noContent();
    }
}
