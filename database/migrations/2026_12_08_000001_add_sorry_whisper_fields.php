<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Sorry Whisper: an apology with a gift. The recipient answers with
 * Forgive / Need some time / Please stop, and the sender is told.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('gifts', function (Blueprint $table) {
            $table->string('sorry_level', 10)->nullable();          // small | serious | big
            $table->string('forgiveness', 10)->nullable();          // forgiven | time | stop
            $table->timestamp('forgiveness_at')->nullable();
            $table->boolean('reveal_on_forgive')->default(false);   // anonymous sender shows their name if forgiven
        });

        if (Schema::hasTable('cms_occasions')) {
            DB::table('cms_occasions')->updateOrInsert(['id' => 'Sorry'], [
                'label' => 'Sorry', 'icon' => 'heart', 'sort_order' => 9, 'active' => true,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('gifts', fn (Blueprint $t) => $t->dropColumn(['sorry_level', 'forgiveness', 'forgiveness_at', 'reveal_on_forgive']));
        if (Schema::hasTable('cms_occasions')) DB::table('cms_occasions')->where('id', 'Sorry')->delete();
    }
};
