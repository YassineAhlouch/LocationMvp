<?php

use App\Http\Controllers\Api\V1\PublicSignatureController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public online-signing routes — /api/v1/signature
|--------------------------------------------------------------------------
| The client opens the link the agency sent, reads the contract and signs.
| No authentication: the token in the URL is the credential. Reads are
| generous (the page may refetch); submissions are tight.
*/

Route::prefix('v1')->group(function () {
    Route::get('signature/{token}', [PublicSignatureController::class, 'show'])
        ->middleware('throttle:30,1')
        ->name('signature.show');

    Route::post('signature/{token}', [PublicSignatureController::class, 'store'])
        ->middleware('throttle:10,1')
        ->name('signature.store');
});
