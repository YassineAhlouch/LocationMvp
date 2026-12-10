<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Optional agency stamp (cachet) printed next to the agency signature on
     * contracts and invoices. Like the signature, each reservation freezes the
     * stamp it was issued with so later artwork changes never rewrite it.
     */
    public function up(): void
    {
        Schema::table('agencies', function (Blueprint $table) {
            $table->string('stamp_path')->nullable()->after('signature_path');
        });

        Schema::table('reservations', function (Blueprint $table) {
            $table->string('agency_stamp_path')
                ->nullable()
                ->after('agency_signature_path');
        });

        // Existing reservations keep printing the stamp they show today.
        DB::statement(
            'UPDATE reservations
             INNER JOIN agencies ON agencies.id = reservations.agency_id
             SET reservations.agency_stamp_path = agencies.stamp_path',
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->dropColumn('agency_stamp_path');
        });

        Schema::table('agencies', function (Blueprint $table) {
            $table->dropColumn('stamp_path');
        });
    }
};
