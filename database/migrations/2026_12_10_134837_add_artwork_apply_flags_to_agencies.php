<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Per-agency switches that decide whether the uploaded signature and stamp
     * are applied to reservations. They default to on so existing agencies keep
     * printing the artwork they already uploaded.
     */
    public function up(): void
    {
        Schema::table('agencies', function (Blueprint $table) {
            $table->boolean('apply_signature')->default(true)->after('stamp_path');
            $table->boolean('apply_stamp')->default(true)->after('apply_signature');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('agencies', function (Blueprint $table) {
            $table->dropColumn(['apply_signature', 'apply_stamp']);
        });
    }
};
