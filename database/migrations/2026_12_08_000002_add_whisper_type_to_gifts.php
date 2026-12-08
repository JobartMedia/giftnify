<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Whisper is its own feature: an anonymous message (sorry, crush, birthday…),
 * with an optional gift. `forgiveness` now holds the receiver's answer for
 * any whisper type, and `reveal_on_forgive` means "show my name on a yes".
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('gifts', function (Blueprint $table) {
            $table->string('whisper_type', 20)->nullable()->index();
        });
        DB::table('gifts')->where('occasion', 'Sorry')->update(['whisper_type' => 'sorry']);
    }

    public function down(): void
    {
        Schema::table('gifts', function (Blueprint $table) {
            $table->dropIndex(['whisper_type']);
            $table->dropColumn('whisper_type');
        });
    }
};
