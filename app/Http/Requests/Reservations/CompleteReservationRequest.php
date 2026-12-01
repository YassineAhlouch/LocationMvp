<?php

namespace App\Http\Requests\Reservations;

use App\Http\Requests\Reservations\Concerns\ValidatesReservationInspection;
use App\Models\Reservation;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CompleteReservationRequest extends FormRequest
{
    use ValidatesReservationInspection;

    public function authorize(): bool
    {
        return true;
    }

    /**
     * FormData sends booleans as strings; Laravel's boolean rule accepts
     * "1"/"0" but not "true"/"false", so normalise both spellings here.
     */
    protected function prepareForValidation(): void
    {
        foreach (['accident_reported', 'caution_exists', 'franchise_exists'] as $field) {
            if (! $this->exists($field)) {
                continue;
            }

            $value = $this->input($field);

            if (is_string($value)) {
                $boolean = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);

                if ($boolean !== null) {
                    $this->merge([$field => $boolean]);
                }
            }
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $accidentReported = $this->boolean('accident_reported');

        return array_merge([
            'return_mileage' => ['nullable', 'integer', 'min:0', 'max:2000000'],
            'return_fuel_level' => ['nullable', 'integer', 'min:0', 'max:100'],
            'actual_return_datetime' => ['nullable', 'date'],
            'reported_issues' => ['nullable', 'string', 'max:5000'],

            // Absent means a clean return, so older clients keep working.
            'accident_reported' => ['sometimes', 'boolean'],
            'caution_exists' => Rule::when(
                $accidentReported,
                ['required', 'boolean'],
                ['sometimes', 'boolean'],
            ),
            'caution_deducted_amount' => array_merge(
                ['sometimes', 'numeric', 'min:0', 'max:99999.99'],
                $accidentReported ? [Rule::requiredIf($this->boolean('caution_exists'))] : [],
            ),
            'franchise_exists' => Rule::when(
                $accidentReported,
                ['required', 'boolean'],
                ['sometimes', 'boolean'],
            ),
            'franchise_applied_amount' => array_merge(
                ['sometimes', 'numeric', 'min:0', 'max:99999.99'],
                $accidentReported ? [Rule::requiredIf($this->boolean('franchise_exists'))] : [],
            ),
            'reason' => Rule::when(
                $accidentReported,
                ['required', 'string', 'max:500'],
                ['nullable', 'string', 'max:500'],
            ),
        ], $this->inspectionRules());
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $reservation = $this->route('reservation');
            $mileage = $this->input('return_mileage');

            if ($reservation instanceof Reservation
                && $mileage !== null
                && $reservation->pickup_mileage !== null
                && (int) $mileage < $reservation->pickup_mileage) {
                $validator->errors()->add(
                    'return_mileage',
                    'The return mileage cannot be lower than the pickup mileage.',
                );
            }

            $accidentReported = $this->boolean('accident_reported');

            if ($validator->errors()->isNotEmpty()
                || ! $accidentReported
                || ! $reservation instanceof Reservation) {
                return;
            }

            $cautionExists = $this->boolean('caution_exists');
            $cautionDeducted = (float) $this->input('caution_deducted_amount', 0);

            if ($cautionExists && $cautionDeducted > (float) $reservation->deposit_amount) {
                $validator->errors()->add(
                    'caution_deducted_amount',
                    'The amount deducted from the caution cannot exceed the caution held on the reservation.',
                );
            }

            if (! $cautionExists && $cautionDeducted > 0) {
                $validator->errors()->add(
                    'caution_deducted_amount',
                    'No amount can be deducted when no caution exists.',
                );
            }

            $franchiseExists = $this->boolean('franchise_exists');
            $franchiseApplied = (float) $this->input('franchise_applied_amount', 0);

            if (! $franchiseExists && $franchiseApplied > 0) {
                $validator->errors()->add(
                    'franchise_applied_amount',
                    'No franchise can be applied when no insurance excess exists.',
                );
            }
        });
    }
}
