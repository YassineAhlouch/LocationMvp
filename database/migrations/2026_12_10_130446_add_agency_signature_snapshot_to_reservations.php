<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The agency can replace its signature artwork at any time. A contract
     * must keep the signature it was issued with, so each reservation freezes
     * the agency signature path current when the booking was created (or last
     * signed online). The file itself is retained while any reservation
     * references it.
     */
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->string('agency_signature_path')
                ->nullable()
                ->after('signature_signed_ip');
        });

        // Existing reservations keep printing the signature they show today.
        DB::statement(
            'UPDATE reservations
             INNER JOIN agencies ON agencies.id = reservations.agency_id
             SET reservations.agency_signature_path = agencies.signature_path',
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->dropColumn('agency_signature_path');
        });
    }
};
