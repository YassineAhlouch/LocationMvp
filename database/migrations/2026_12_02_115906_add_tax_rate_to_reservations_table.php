<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->decimal('tax_rate', 6, 4)->default(0.2000)->after('discount_reason');
        });

        // Existing bookings were priced with the global rate. Freeze that
        // value so a later agency setting can never reprice them.
        DB::table('reservations')->update([
            'tax_rate' => (float) config('pricing.tax_rate', 0.20),
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->dropColumn('tax_rate');
        });
    }
};
