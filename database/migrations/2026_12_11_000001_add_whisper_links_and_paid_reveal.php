<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('whisper_prompt', 120)->nullable();
            $table->boolean('whisper_link_on')->default(true);
        });
        Schema::table('gifts', function (Blueprint $table) {
            // The prompt on the receiver's personal whisper link (/w/{username}); null for ordinary whispers.
            $table->string('link_prompt', 120)->nullable();
            // Receiver paid to see who sent an anonymous whisper.
            $table->timestamp('reveal_paid_at')->nullable();
        });
        Schema::table('payments', function (Blueprint $table) {
            $table->string('purpose', 16)->default('gift'); // gift | reveal
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['whisper_prompt', 'whisper_link_on']));
        Schema::table('gifts', fn (Blueprint $t) => $t->dropColumn(['link_prompt', 'reveal_paid_at']));
        Schema::table('payments', fn (Blueprint $t) => $t->dropColumn('purpose'));
    }
};
