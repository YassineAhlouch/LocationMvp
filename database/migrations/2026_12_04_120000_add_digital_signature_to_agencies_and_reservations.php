<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Optional online signature of the rental contract/invoice.
     *
     * Agencies that print the document and have it signed by hand keep the
     * feature disabled. Agencies that opt in can send the client a one-time
     * link; the captured signature is stored on the reservation and printed
     * on the invoice/contract like a handwritten one.
     */
    public function up(): void
    {
        Schema::table('agencies', function (Blueprint $table) {
            $table->boolean('digital_signature_enabled')->default(false)->after('color_reservation_rows');
        });

        Schema::table('reservations', function (Blueprint $table) {
            $table->string('signature_token', 64)->nullable()->unique()->after('approved_by');
            $table->timestamp('signature_token_expires_at')->nullable()->after('signature_token');
            $table->longText('client_signature')->nullable()->after('signature_token_expires_at');
            $table->string('signature_signer_name', 120)->nullable()->after('client_signature');
            $table->timestamp('signature_signed_at')->nullable()->after('signature_signer_name');
            $table->string('signature_signed_ip', 45)->nullable()->after('signature_signed_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->dropColumn([
                'signature_token',
                'signature_token_expires_at',
                'client_signature',
                'signature_signer_name',
                'signature_signed_at',
                'signature_signed_ip',
            ]);
        });

        Schema::table('agencies', function (Blueprint $table) {
            $table->dropColumn('digital_signature_enabled');
        });
    }
};
