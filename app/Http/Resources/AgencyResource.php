<?php

namespace App\Http\Resources;

use App\Enums\PeriodPreset;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AgencyResource extends JsonResource
{
    /**
     * Full agency profile, including the legal/document fields printed on
     * rental contracts (ICE, registre de commerce, logo, signature), the
     * mileage policy used to quote excess distance, and the single invoice
     * layout the agency prints.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'address' => $this->address,
            'city' => $this->city,
            'country' => $this->country,
            'ice' => $this->ice,
            'rc' => $this->rc,
            'logo' => $this->logo_path,
            // Signature artwork printed where the agency (loueur) signs the
            // contract. Null means staff sign the printed copy by hand.
            'signature' => $this->signature_path,
            // Official stamp printed next to the agency signature.
            'stamp' => $this->stamp_path,
            // Whether the uploaded artwork is applied to reservations.
            'apply_signature' => (bool) ($this->apply_signature ?? true),
            'apply_stamp' => (bool) ($this->apply_stamp ?? true),
            'daily_mileage_allowance' => (int) $this->daily_mileage_allowance,
            'extra_mileage_fee_per_km' => (float) $this->extra_mileage_fee_per_km,
            // Null means "not configured": the booking engine falls back to
            // the global pricing config or the car's own defaults.
            'default_tax_rate' => $this->default_tax_rate === null ? null : (float) $this->default_tax_rate,
            'default_deposit_amount' => $this->default_deposit_amount === null ? null : (float) $this->default_deposit_amount,
            'default_franchise_amount' => $this->default_franchise_amount === null ? null : (float) $this->default_franchise_amount,
            'default_max_mileage' => $this->default_max_mileage === null ? null : (int) $this->default_max_mileage,
            'default_price_per_additional_km' => $this->default_price_per_additional_km === null ? null : (float) $this->default_price_per_additional_km,
            // Whether each rental field is exposed on the booking form. The
            // default is still applied even when the field is hidden.
            'show_tax_rate' => (bool) $this->show_tax_rate,
            'show_deposit_amount' => (bool) $this->show_deposit_amount,
            'show_franchise_amount' => (bool) $this->show_franchise_amount,
            'show_max_mileage' => (bool) $this->show_max_mileage,
            'show_price_per_additional_km' => (bool) $this->show_price_per_additional_km,
            // Display preference for the reservations table: tint each row by
            // status so a long list stays easy to scan.
            'color_reservation_rows' => (bool) $this->color_reservation_rows,
            // Opt-in: the agency lets clients sign the contract online through
            // a one-time link instead of printing and signing by hand.
            'digital_signature_enabled' => (bool) $this->digital_signature_enabled,
            // Period pre-selected on every date-range filter. Staff can still
            // change it from the filter; this is only the starting window.
            'default_period' => ($this->default_period ?? PeriodPreset::Month)->value,
            'invoice_template' => $this->invoiceTemplate
                ? new InvoiceTemplateResource($this->invoiceTemplate)
                : null,
            // The unit every amount is displayed in. Null until the platform
            // assigns one; the app then falls back to its default.
            'currency' => $this->currency === null ? null : [
                'id' => $this->currency->id,
                'code' => $this->currency->code,
                'name' => $this->currency->name,
                'symbol' => $this->currency->symbol,
                'decimals' => $this->currency->decimals,
            ],
        ];
    }
}
