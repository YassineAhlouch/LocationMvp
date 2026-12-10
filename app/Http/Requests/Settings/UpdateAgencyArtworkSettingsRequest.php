<?php

namespace App\Http\Requests\Settings;

use Illuminate\Foundation\Http\FormRequest;

class UpdateAgencyArtworkSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * The switches that decide whether the uploaded signature and stamp are
     * applied to reservations. Each one can be updated independently.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'apply_signature' => ['sometimes', 'boolean'],
            'apply_stamp' => ['sometimes', 'boolean'],
        ];
    }
}
