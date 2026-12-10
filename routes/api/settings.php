<?php

use App\Http\Controllers\Api\V1\SettingsController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Settings — /api/v1/invoice-templates + /api/v1/agencies
|--------------------------------------------------------------------------
| Administrative catalog and assignment endpoints. Gated behind
| settings.manage (admin only): which invoice layout each agency prints is a
| decision made for the agency, not by the agency. Agencies are the tenant
| root, so listing them here legitimately spans every agency.
*/

Route::middleware('permission:settings.manage')->group(function () {
    Route::get('invoice-templates', [SettingsController::class, 'invoiceTemplates'])
        ->name('invoice-templates.index');

    Route::get('agencies', [SettingsController::class, 'agencies'])
        ->name('agencies.index');

    Route::patch('agencies/{agency}', [SettingsController::class, 'updateAgencyTemplate'])
        ->name('agencies.update-template');

    Route::get('currencies', [SettingsController::class, 'currencies'])
        ->name('settings.currencies');

    Route::patch('settings/currency', [SettingsController::class, 'updateCurrency'])
        ->name('settings.currency.update');

    Route::patch('settings/rental', [SettingsController::class, 'updateRentalSettings'])
        ->name('settings.rental.update');

    Route::patch('settings/system', [SettingsController::class, 'updateSystemSettings'])
        ->name('settings.system.update');

    Route::patch('settings/artwork', [SettingsController::class, 'updateArtworkSettings'])
        ->name('settings.artwork.update');

    Route::post('settings/signature', [SettingsController::class, 'updateSignature'])
        ->name('settings.signature.update');

    Route::delete('settings/signature', [SettingsController::class, 'destroySignature'])
        ->name('settings.signature.destroy');

    Route::post('settings/stamp', [SettingsController::class, 'updateStamp'])
        ->name('settings.stamp.update');

    Route::delete('settings/stamp', [SettingsController::class, 'destroyStamp'])
        ->name('settings.stamp.destroy');
});
