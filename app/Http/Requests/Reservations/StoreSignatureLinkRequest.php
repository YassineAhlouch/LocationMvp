<?php

namespace App\Http\Requests\Reservations;

use Illuminate\Foundation\Http\FormRequest;

class StoreSignatureLinkRequest extends FormRequest
{
    /**
     * Route-level authorization is handled by the 'permission:reservations.update'
     * middleware; this request only shapes/validates the payload.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * The link is a bearer credential, so it should not live longer than the
     * agency needs. Seven days covers a typical booking lead time.
     *
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'expires_in_days' => ['sometimes', 'integer', 'min:1', 'max:30'],
        ];
    }
}
