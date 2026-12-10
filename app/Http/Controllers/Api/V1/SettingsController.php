<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\StoreAgencySignatureRequest;
use App\Http\Requests\Settings\UpdateAgencyCurrencyRequest;
use App\Http\Requests\Settings\UpdateAgencyRentalSettingsRequest;
use App\Http\Requests\Settings\UpdateAgencySystemSettingsRequest;
use App\Http\Requests\Settings\UpdateAgencyTemplateRequest;
use App\Http\Resources\AgencyResource;
use App\Http\Resources\CurrencyResource;
use App\Http\Resources\InvoiceTemplateResource;
use App\Models\Agency;
use App\Models\Currency;
use App\Models\InvoiceTemplate;
use App\Models\Reservation;
use App\Services\Activity\LogsActivity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class SettingsController extends Controller
{
    use LogsActivity;

    /**
     * The catalog the assignment screen renders. Only active layouts are
     * offered so a retired design is never handed out again. Ordered by id so
     * the built-in classic design stays first.
     */
    public function invoiceTemplates(): JsonResponse
    {
        $templates = InvoiceTemplate::query()
            ->where('is_active', true)
            ->orderBy('id')
            ->get();

        return response()->json(InvoiceTemplateResource::collection($templates)->resolve());
    }

    /**
     * Every agency with its assigned layout. Agencies are the tenant root and
     * carry no agency scope, so this legitimately spans all of them.
     */
    public function agencies(): JsonResponse
    {
        $agencies = Agency::query()
            ->with(['invoiceTemplate', 'currency'])
            ->orderBy('name')
            ->get();

        return response()->json(AgencyResource::collection($agencies)->resolve());
    }

    /**
     * The currency catalog an agency can choose from. Only active units are
     * offered, mirroring the platform-side catalog: a retired currency is
     * never handed out again.
     */
    public function currencies(): JsonResponse
    {
        $currencies = Currency::query()
            ->where('is_active', true)
            ->orderBy('code')
            ->get();

        return response()->json(CurrencyResource::collection($currencies)->resolve());
    }

    /**
     * Set the authenticated user's own agency currency. Amounts across the
     * workspace are displayed in this unit, so it is an administrative
     * decision shared by every member of the agency.
     */
    public function updateCurrency(UpdateAgencyCurrencyRequest $request): JsonResponse
    {
        $agency = $request->user()->agency;

        abort_if($agency === null, 404, 'No agency is associated with this account.');

        $newCurrencyId = (int) $request->validated('currency_id');

        if ($agency->currency_id !== $newCurrencyId) {
            $previousCode = $agency->currency?->code;

            $agency->update(['currency_id' => $newCurrencyId]);

            $this->logActivity(
                'settings',
                'updated',
                $agency,
                $request->user(),
                'Agency currency updated',
                ['currency' => $previousCode],
                ['currency' => Currency::find($newCurrencyId)?->code],
            );
        }

        return response()->json(
            (new AgencyResource($agency->fresh()->load(['invoiceTemplate', 'currency'])))->resolve(),
        );
    }

    /**
     * Rental defaults copied into every new booking. They are snapshots, so
     * changing them here never reprices reservations that already exist.
     */
    public function updateRentalSettings(UpdateAgencyRentalSettingsRequest $request): JsonResponse
    {
        $agency = $request->user()->agency;

        abort_if($agency === null, 404, 'No agency is associated with this account.');

        $fields = [
            'default_tax_rate',
            'default_deposit_amount',
            'default_franchise_amount',
            'default_max_mileage',
            'default_price_per_additional_km',
            'show_tax_rate',
            'show_deposit_amount',
            'show_franchise_amount',
            'show_max_mileage',
            'show_price_per_additional_km',
            'color_reservation_rows',
            'digital_signature_enabled',
        ];

        $old = $agency->only($fields);

        $agency->update($request->validated());

        $this->logActivity(
            'settings',
            'updated',
            $agency,
            $request->user(),
            'Rental settings updated',
            $old,
            $agency->only($fields),
        );

        return response()->json(
            (new AgencyResource($agency->fresh()->load(['invoiceTemplate', 'currency'])))->resolve(),
        );
    }

    /**
     * Store the agency's signature artwork. It is printed automatically where
     * the agency (loueur) signs the contract, so staff never have to paste it
     * by hand. Replacing it deletes the previous file.
     */
    public function updateSignature(StoreAgencySignatureRequest $request): JsonResponse
    {
        $agency = $request->user()->agency;

        abort_if($agency === null, 404, 'No agency is associated with this account.');

        $previous = $agency->signature_path;

        $path = $request->file('file')->store('agencies/signatures', 'public');

        $agency->update(['signature_path' => '/storage/'.$path]);

        $this->deleteSignatureFile($previous);

        $this->logActivity(
            'settings',
            'updated',
            $agency,
            $request->user(),
            'Agency signature updated',
            ['signature_path' => $previous],
            ['signature_path' => $agency->signature_path],
        );

        return response()->json(
            (new AgencyResource($agency->fresh()->load(['invoiceTemplate', 'currency'])))->resolve(),
        );
    }

    /**
     * Remove the uploaded signature and fall back to the printed blank line
     * so staff can sign the contract by hand.
     */
    public function destroySignature(Request $request): JsonResponse
    {
        $agency = $request->user()->agency;

        abort_if($agency === null, 404, 'No agency is associated with this account.');

        $previous = $agency->signature_path;

        if ($previous !== null) {
            $agency->update(['signature_path' => null]);

            $this->deleteSignatureFile($previous);

            $this->logActivity(
                'settings',
                'updated',
                $agency,
                $request->user(),
                'Agency signature removed',
                ['signature_path' => $previous],
                ['signature_path' => null],
            );
        }

        return response()->json(
            (new AgencyResource($agency->fresh()->load(['invoiceTemplate', 'currency'])))->resolve(),
        );
    }

    /**
     * Public URLs are stored as /storage/... so they resolve through the app;
     * the disk path is the same value without that prefix. A file still
     * referenced by an issued reservation is kept, because that contract must
     * keep the signature it was printed with.
     */
    private function deleteSignatureFile(?string $url): void
    {
        if ($url === null) {
            return;
        }

        if (Reservation::query()->where('agency_signature_path', $url)->exists()) {
            return;
        }

        Storage::disk('public')->delete(ltrim(str_replace('/storage/', '', $url), '/'));
    }

    /**
     * Workspace-wide preferences that are not attached to a single module.
     * The default period only seeds the date filters; changing it never
     * rewrites a range a staff member has already picked.
     */
    public function updateSystemSettings(UpdateAgencySystemSettingsRequest $request): JsonResponse
    {
        $agency = $request->user()->agency;

        abort_if($agency === null, 404, 'No agency is associated with this account.');

        $old = $agency->only(['default_period']);

        $agency->update($request->validated());

        $this->logActivity(
            'settings',
            'updated',
            $agency,
            $request->user(),
            'System settings updated',
            $old,
            $agency->only(['default_period']),
        );

        return response()->json(
            (new AgencyResource($agency->fresh()->load(['invoiceTemplate', 'currency'])))->resolve(),
        );
    }

    /**
     * Assign one invoice layout to an agency. Administrative decision: an
     * agency user can never switch layouts themselves.
     */
    public function updateAgencyTemplate(UpdateAgencyTemplateRequest $request, Agency $agency): JsonResponse
    {
        $old = ['invoice_template_id' => $agency->invoice_template_id];

        $agency->update([
            'invoice_template_id' => $request->integer('invoice_template_id'),
        ]);

        $this->logActivity(
            'settings',
            'updated',
            $agency,
            $request->user(),
            'Invoice template changed',
            $old,
            ['invoice_template_id' => $agency->invoice_template_id],
        );

        return response()->json((new AgencyResource($agency->load(['invoiceTemplate', 'currency'])))->resolve());
    }
}
