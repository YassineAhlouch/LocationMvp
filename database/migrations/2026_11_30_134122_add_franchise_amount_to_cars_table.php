<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Insurance excess is a per-vehicle policy fact. New reservations copy it
     * into their own snapshot so old contracts keep the terms that applied at
     * booking time, even when the car policy changes later.
     */
    public function up(): void
    {
        Schema::table('cars', function (Blueprint $table) {
            $table->decimal('franchise_amount', 10, 2)->default(0)->after('insurance_policy_number');
        });
    }

    public function down(): void
    {
        Schema::table('cars', function (Blueprint $table) {
            $table->dropColumn('franchise_amount');
        });
    }
};
