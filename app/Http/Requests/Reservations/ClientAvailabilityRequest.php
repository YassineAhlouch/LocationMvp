<?php

namespace App\Http\Requests\Reservations;

use App\Support\Tenancy\AgencyContext;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ClientAvailabilityRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Advisory check: does either selected client already hold a booking in
     * the requested window? It never blocks the reservation, so both client
     * fields are validated only against this agency's roster.
     *
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $agencyId = app(AgencyContext::class)->id();
        $agencyClient = Rule::exists('clients', 'id')->where('agency_id', $agencyId);

        return [
            'client_id' => ['required', 'integer', $agencyClient],
            'secondary_client_id' => ['sometimes', 'nullable', 'integer', $agencyClient],
            'pickup_datetime' => ['required', 'date'],
            'expected_return_datetime' => ['required', 'date', 'after:pickup_datetime'],
            // Edit mode: the reservation being edited never warns about itself.
            'except_reservation_id' => ['sometimes', 'nullable', 'integer'],
        ];
    }
}
