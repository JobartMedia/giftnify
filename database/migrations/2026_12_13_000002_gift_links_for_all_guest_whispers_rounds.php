<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Everyone gets a gift link (/@username) unless they switch it off.
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('creator_enabled')->default(true)->change();
        });
        DB::table('users')->update(['creator_enabled' => true]);

        Schema::table('gifts', function (Blueprint $table) {
            // Whispers sent through a link by someone not signed in yet: they claim it after signing up.
            $table->string('claim_token', 64)->nullable()->unique();
            $table->string('sender_ip_hash', 64)->nullable()->index();
            // Guess rounds: after 2 wrong guesses, 2 new guesses unlock 7 days later.
            $table->unsignedTinyInteger('guess_round')->default(0);
            $table->timestamp('guess_round_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('gifts', fn (Blueprint $t) => $t->dropColumn(['claim_token', 'sender_ip_hash', 'guess_round', 'guess_round_at']));
    }
};
