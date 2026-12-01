<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Caution and franchise remain held/contingent amounts: the settlement
     * records what was returned or applied at drop-off and never changes
     * total_amount revenue.
     */
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->boolean('accident_reported')->default(false)->after('reported_issues');
            $table->boolean('caution_exists')->default(false)->after('accident_reported');
            $table->decimal('caution_returned_amount', 10, 2)->default(0)->after('caution_exists');
            $table->decimal('caution_deducted_amount', 10, 2)->default(0)->after('caution_returned_amount');
            $table->boolean('franchise_exists')->default(false)->after('caution_deducted_amount');
            $table->decimal('franchise_applied_amount', 10, 2)->default(0)->after('franchise_exists');
        });
    }

    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->dropColumn([
                'accident_reported',
                'caution_exists',
                'caution_returned_amount',
                'caution_deducted_amount',
                'franchise_exists',
                'franchise_applied_amount',
            ]);
        });
    }
};
