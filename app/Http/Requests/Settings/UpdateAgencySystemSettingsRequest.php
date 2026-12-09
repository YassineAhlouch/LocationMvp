<?php

namespace App\Http\Requests\Settings;

use App\Enums\PeriodPreset;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateAgencySystemSettingsRequest extends FormRequest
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
     * Workspace-wide display preferences. The default period only seeds the
     * date filter; staff can still change it per screen.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'default_period' => ['required', Rule::enum(PeriodPreset::class)],
        ];
    }
}
