<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Reservations\StoreOnlineSignatureRequest;
use App\Models\Reservation;
use App\Services\Reservations\ReservationContractService;
use Illuminate\Http\JsonResponse;

/**
 * Public online-signing endpoints — no authentication. The random token in
 * the URL is the credential: it can only read and sign the one reservation it
 * was issued for, and only until it expires or is revoked.
 */
class PublicSignatureController extends Controller
{
    public function __construct(
        private readonly ReservationContractService $contracts,
    ) {}

    /**
     * The invoice/contract the client is about to sign, plus the signing
     * state. A signed link keeps working until it expires so the client can
     * reopen the document and see their signature.
     */
    public function show(string $token): JsonResponse
    {
        $reservation = $this->reservationFor($token);

        if (! $reservation->hasValidSignatureToken()) {
            return response()->json([
                'message' => 'This signing link has expired. Please ask the agency for a new one.',
            ], 410);
        }

        return response()->json(
            $this->document($reservation),
        );
    }

    /**
     * Capture the client's signature and stamp the reservation. Signing is
     * idempotency-safe: a second submit is rejected rather than overwriting
     * the first signature.
     */
    public function store(StoreOnlineSignatureRequest $request, string $token): JsonResponse
    {
        $reservation = $this->reservationFor($token);

        if ($reservation->isSignedOnline()) {
            return response()->json([
                'message' => 'This contract has already been signed.',
            ], 409);
        }

        if (! $reservation->hasValidSignatureToken()) {
            return response()->json([
                'message' => 'This signing link has expired. Please ask the agency for a new one.',
            ], 410);
        }

        // Atomic guard: two simultaneous submits must not overwrite each
        // other; the first one to flip signed_at wins.
        $signed = Reservation::query()
            ->whereKey($reservation->id)
            ->whereNull('signature_signed_at')
            ->update([
                'client_signature' => $request->validated('signature'),
                'signature_signer_name' => $request->validated('signer_name'),
                'signature_signed_at' => now(),
                'signature_signed_ip' => $request->ip(),
                // Freeze the agency artwork current at the actual signing
                // moment, so a later signature change cannot alter it.
                'agency_signature_path' => $reservation->agency?->signature_path,
                'agency_stamp_path' => $reservation->agency?->stamp_path,
            ]);

        if ($signed === 0) {
            return response()->json([
                'message' => 'This contract has already been signed.',
            ], 409);
        }

        return response()->json([
            'message' => 'Signature recorded.',
            ...$this->document($reservation->refresh()),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function document(Reservation $reservation): array
    {
        return [
            'can_sign' => ! $reservation->isSignedOnline()
                && $reservation->hasValidSignatureToken(),
            'expires_at' => $reservation->signature_token_expires_at?->toIso8601String(),
            ...$this->contracts->document($reservation, $reservation->agency),
        ];
    }

    private function reservationFor(string $token): Reservation
    {
        $reservation = Reservation::query()
            ->where('signature_token', $token)
            ->first();

        // Turning the feature off is a kill switch: links already sent stop
        // working instead of signing a contract the agency no longer accepts
        // online.
        abort_if(
            $reservation === null || ! (bool) $reservation->agency?->digital_signature_enabled,
            404,
            'This signing link is not valid.',
        );

        return $reservation;
    }
}
