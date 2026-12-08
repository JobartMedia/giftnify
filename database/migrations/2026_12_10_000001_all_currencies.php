<?php

use App\Services\Fx;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('users', 'currency_chosen')) {
            Schema::table('users', fn (Blueprint $t) => $t->boolean('currency_chosen')->default(false));
        }
        Fx::seed();
        if (!app()->runningUnitTests()) Fx::refresh(); // live rates now when online; the daily job keeps them fresh
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('currency_chosen'));
    }
};
