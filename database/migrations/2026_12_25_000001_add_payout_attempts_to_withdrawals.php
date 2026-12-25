<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('withdrawals', function (Blueprint $table) {
            if (!Schema::hasColumn('withdrawals', 'payout_attempts')) $table->unsignedSmallInteger('payout_attempts')->default(0);
            if (!Schema::hasColumn('withdrawals', 'last_attempt_at')) $table->timestamp('last_attempt_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('withdrawals', function (Blueprint $table) {
            $table->dropColumn(['payout_attempts', 'last_attempt_at']);
        });
    }
};
