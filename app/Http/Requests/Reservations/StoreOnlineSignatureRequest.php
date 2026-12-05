<?php

namespace App\Http\Requests\Reservations;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * Payload submitted by the client on the public signing page. No
 * authentication: possession of the token is the credential, so the request
 * only has to prove the client actually drew/typed a signature and consented.
 */
class StoreOnlineSignatureRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * A canvas signature is exported as a PNG data URL; cap it well under the
     * PHP post-size limit so a malicious payload cannot exhaust memory.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'signer_name' => ['required', 'string', 'max:120'],
            'signature' => ['required', 'string', 'max:1500000'],
            'consent' => ['required', 'accepted'],
        ];
    }

    /**
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $signature = $this->input('signature');

                if (! is_string($signature) || ! str_starts_with($signature, 'data:image/png;base64,')) {
                    $validator->errors()->add(
                        'signature',
                        'The signature must be a PNG image captured by the signing pad.',
                    );
                }
            },
        ];
    }
}
