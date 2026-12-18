<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Partner vendors who make and deliver physical gifts (cakes, perfume, hampers…).
        Schema::create('vendors', function (Blueprint $table) {
            $table->id();
            $table->uuid('user_id')->unique();
            $table->string('business_name', 120);
            $table->string('slug', 140)->unique();
            $table->string('contact_name', 120)->nullable();
            $table->string('phone', 30);
            $table->string('email', 160)->nullable();
            $table->string('state', 40);
            $table->string('city', 80)->nullable();
            $table->string('address', 255)->nullable();
            $table->json('categories')->nullable();
            $table->json('states_served')->nullable();
            $table->string('about', 600)->nullable();
            $table->string('instagram', 120)->nullable();
            $table->string('status', 20)->default('pending'); // pending | approved | suspended | rejected
            $table->string('admin_note', 300)->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();
        });

        Schema::create('vendor_products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vendor_id')->constrained('vendors')->cascadeOnDelete();
            $table->string('category', 20);
            $table->string('name', 120);
            $table->string('description', 1000)->nullable();
            $table->decimal('price', 12, 2);          // NGN
            $table->decimal('delivery_fee', 12, 2)->default(0);
            $table->json('images')->nullable();
            $table->json('states')->nullable();       // null = every state the vendor serves
            $table->unsignedTinyInteger('lead_days')->default(1);
            $table->boolean('active')->default(true);
            $table->string('status', 20)->default('pending'); // pending | approved | rejected
            $table->timestamps();
            $table->index(['status', 'active', 'category']);
        });

        // One physical order per gift.
        Schema::create('gift_orders', function (Blueprint $table) {
            $table->id();
            $table->string('gift_token', 64)->unique();
            $table->foreignId('vendor_id')->constrained('vendors');
            $table->foreignId('product_id')->nullable()->constrained('vendor_products')->nullOnDelete();
            $table->string('product_name', 120);
            $table->string('product_image', 300)->nullable();
            $table->string('category', 20);
            $table->decimal('price', 12, 2);
            $table->decimal('delivery_fee', 12, 2)->default(0);
            $table->decimal('commission', 12, 2)->default(0);
            $table->decimal('vendor_payout', 12, 2)->default(0);
            $table->string('address_by', 10)->default('recipient'); // sender | recipient
            $table->string('state', 40);
            $table->string('city', 80)->nullable();
            $table->text('address')->nullable();       // encrypted
            $table->text('phone')->nullable();         // encrypted
            $table->string('deliver_to', 120)->nullable();
            $table->string('notes', 300)->nullable();
            $table->date('deliver_on')->nullable();
            // unpaid → awaiting_address → awaiting_vendor → accepted → out_for_delivery → delivered → completed | cancelled
            $table->string('status', 24)->default('unpaid');
            $table->string('cancel_reason', 300)->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->timestamp('dispatched_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();
            $table->index(['vendor_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('gift_orders');
        Schema::dropIfExists('vendor_products');
        Schema::dropIfExists('vendors');
    }
};
