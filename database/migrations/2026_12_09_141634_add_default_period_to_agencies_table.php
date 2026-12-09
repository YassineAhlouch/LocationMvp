<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The period pre-selected on every date-range filter. Existing agencies
     * keep the current behaviour (the current calendar month).
     */
    public function up(): void
    {
        Schema::table('agencies', function (Blueprint $table) {
            $table->string('default_period', 20)->default('month')->after('digital_signature_enabled');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('agencies', function (Blueprint $table) {
            $table->dropColumn('default_period');
        });
    }
};
