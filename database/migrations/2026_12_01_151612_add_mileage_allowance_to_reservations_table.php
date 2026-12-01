<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A zero allowance means unlimited kilometres: existing reservations keep
     * their current total until a limit and a per-kilometre price are set.
     */
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->unsignedInteger('max_mileage')->nullable()->default(0)->after('return_mileage');
            $table->decimal('price_per_additional_km', 10, 2)->nullable()->default(0)->after('max_mileage');
        });
    }

    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->dropColumn(['max_mileage', 'price_per_additional_km']);
        });
    }
};
