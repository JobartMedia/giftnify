<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** "send me anonymous confessions" became "send me anonymous whispers". */
    public function up(): void
    {
        $map = ['send me anonymous confessions' => 'send me anonymous whispers', 'confess your crush on me' => 'tell me your secret crush'];
        foreach ($map as $old => $new) {
            DB::table('users')->where('whisper_prompt', $old)->update(['whisper_prompt' => $new]);
            DB::table('gifts')->where('link_prompt', $old)->update(['link_prompt' => $new]);
        }
    }

    public function down(): void {}
};
