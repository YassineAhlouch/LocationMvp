<?php

namespace App\Http\Requests\Settings;

use Illuminate\Foundation\Http\FormRequest;

class UpdateAgencyRentalSettingsRequest extends FormRequest
{
    /**
     * Route-level authorization is handled by the 'permission:settings.manage'
     * middleware; this request only shapes/validates the payload.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * A blank value clears the default, so future bookings fall back to the
     * global pricing config or the car's own values.
     *
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'default_tax_rate' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'default_deposit_amount' => ['nullable', 'numeric', 'min:0', 'max:999999.99'],
            'default_franchise_amount' => ['nullable', 'numeric', 'min:0', 'max:999999.99'],
            'default_max_mileage' => ['nullable', 'integer', 'min:0', 'max:2000000'],
            'default_price_per_additional_km' => ['nullable', 'numeric', 'min:0', 'max:99999.99'],
            'show_tax_rate' => ['sometimes', 'boolean'],
            'show_deposit_amount' => ['sometimes', 'boolean'],
            'show_franchise_amount' => ['sometimes', 'boolean'],
            'show_max_mileage' => ['sometimes', 'boolean'],
            'show_price_per_additional_km' => ['sometimes', 'boolean'],
            'color_reservation_rows' => ['sometimes', 'boolean'],
            'digital_signature_enabled' => ['sometimes', 'boolean'],
        ];
    }
}
