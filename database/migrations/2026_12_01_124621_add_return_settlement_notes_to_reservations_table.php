<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The accident settlement reason typed on drop-off belongs with the
     * reservation so the inspection sheet can show it alongside the amounts.
     */
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->text('return_settlement_notes')->nullable()->after('franchise_applied_amount');
        });
    }

    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->dropColumn('return_settlement_notes');
        });
    }
};
