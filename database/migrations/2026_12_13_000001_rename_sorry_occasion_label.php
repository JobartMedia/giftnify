<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** "Sorry" is shown as "Apology" (the id stays Sorry). */
    public function up(): void
    {
        if (Schema::hasTable('cms_occasions')) DB::table('cms_occasions')->where('id', 'Sorry')->where('label', 'Sorry')->update(['label' => 'Apology']);
    }

    public function down(): void
    {
        if (Schema::hasTable('cms_occasions')) DB::table('cms_occasions')->where('id', 'Sorry')->update(['label' => 'Sorry']);
    }
};
