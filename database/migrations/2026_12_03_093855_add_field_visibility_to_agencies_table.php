<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('agencies', function (Blueprint $table) {
            // Existing agencies keep today's booking form: every field visible.
            $table->boolean('show_tax_rate')->default(true)->after('default_price_per_additional_km');
            $table->boolean('show_deposit_amount')->default(true)->after('show_tax_rate');
            $table->boolean('show_franchise_amount')->default(true)->after('show_deposit_amount');
            $table->boolean('show_max_mileage')->default(true)->after('show_franchise_amount');
            $table->boolean('show_price_per_additional_km')->default(true)->after('show_max_mileage');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('agencies', function (Blueprint $table) {
            $table->dropColumn([
                'show_tax_rate',
                'show_deposit_amount',
                'show_franchise_amount',
                'show_max_mileage',
                'show_price_per_additional_km',
            ]);
        });
    }
};
