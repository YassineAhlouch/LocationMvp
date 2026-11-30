<?php

use App\Http\Controllers\Api\V1\AgencyExpenseController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Agency expenses — /api/v1/agency-expenses
|--------------------------------------------------------------------------
| Overhead ledger for the business itself (rent, internet, subscriptions…).
| Same view/create/update permissions as car expenses, but deliberately no
| car_id and no delete endpoint: corrections are audited updates.
| 'overdue' is derived (pending + due date passed), never stored.
*/

Route::get('agency-expenses', [AgencyExpenseController::class, 'index'])
    ->middleware('permission:expenses.view')
    ->name('agency-expenses.index');

Route::post('agency-expenses', [AgencyExpenseController::class, 'store'])
    ->middleware('permission:expenses.create')
    ->name('agency-expenses.store');

Route::get('agency-expenses/{agencyExpense}', [AgencyExpenseController::class, 'show'])
    ->middleware('permission:expenses.view')
    ->name('agency-expenses.show');

Route::patch('agency-expenses/{agencyExpense}', [AgencyExpenseController::class, 'update'])
    ->middleware('permission:expenses.update')
    ->name('agency-expenses.update');
