<?php

namespace App\Http\Requests\Settings;

use Illuminate\Foundation\Http\FormRequest;

class StoreAgencyArtworkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Agency artwork (signature or stamp) is a single web image printed at a
     * small size on the contract, so a modest cap keeps uploads responsive.
     * SVG is excluded on purpose — it can carry script and the public disk
     * serves it verbatim.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'file' => ['required', 'image', 'mimes:jpeg,jpg,png,webp', 'max:2048'],
        ];
    }
}
