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
            $table->decimal('default_tax_rate', 6, 4)->nullable()->after('extra_mileage_fee_per_km');
            $table->decimal('default_deposit_amount', 10, 2)->nullable()->after('default_tax_rate');
            $table->decimal('default_franchise_amount', 10, 2)->nullable()->after('default_deposit_amount');
            $table->unsignedInteger('default_max_mileage')->nullable()->after('default_franchise_amount');
            $table->decimal('default_price_per_additional_km', 10, 2)->nullable()->after('default_max_mileage');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('agencies', function (Blueprint $table) {
            $table->dropColumn([
                'default_tax_rate',
                'default_deposit_amount',
                'default_franchise_amount',
                'default_max_mileage',
                'default_price_per_additional_km',
            ]);
        });
    }
};
