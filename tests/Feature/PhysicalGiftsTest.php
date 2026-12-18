<?php

namespace Tests\Feature;

use App\Models\Gift;
use App\Models\GiftOrder;
use App\Models\Payment;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorProduct;
use App\Models\Wallet;
use App\Services\PaymentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PhysicalGiftsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        \App\Models\CmsSetting::updateOrCreate(['key' => 'features'], ['value' => ['require_account' => false]]);
        Storage::fake('public');
    }

    private function user(string $email, string $role = 'user'): User
    {
        $u = User::create(['name' => ucfirst(explode('@', $email)[0]) . ' Test', 'email' => $email, 'password' => Hash::make('secret-password'), 'role' => $role]);
        $u->forceFill(['email_verified_at' => now()])->save();
        return $u;
    }

    /** A vendor applies, is approved, lists a cake that admin approves. */
    private function cakeVendor(): array
    {
        $admin = $this->user('admin@example.com', 'admin');
        $owner = $this->user('bakery@example.com');
        $this->actingAs($owner)->post('/vendor', [
            'business_name' => 'Sweet Crumbs', 'phone' => '08012345678', 'state' => 'Lagos', 'city' => 'Ikeja',
            'categories' => ['cake'], 'states_served' => ['Lagos', 'Ogun'],
        ])->assertSessionHasNoErrors();
        $vendor = Vendor::firstOrFail();
        $this->assertSame('pending', $vendor->status);
        // Not approved yet: can't list products.
        $this->actingAs($owner)->post('/vendor/products', [])->assertForbidden();

        $this->actingAs($admin)->post("/admin/vendors/{$vendor->id}", ['status' => 'approved'])->assertSessionHasNoErrors();
        $this->actingAs($owner)->post('/vendor/products', [
            'category' => 'cake', 'name' => 'Red velvet cake', 'price' => 25000, 'delivery_fee' => 3000, 'lead_days' => 1,
            'images' => [UploadedFile::fake()->image('cake.jpg', 600, 600)],
        ])->assertSessionHasNoErrors();
        $product = VendorProduct::firstOrFail();
        $this->assertSame('pending', $product->status);
        $this->getJson('/gifts/catalog?state=Lagos')->assertJsonCount(0, 'products');

        $this->actingAs($admin)->post("/admin/vendors/products/{$product->id}", ['status' => 'approved']);
        return [$admin, $owner, $vendor, $product->fresh()];
    }

    private function sendCake(User $sender, VendorProduct $product, array $extra = []): Gift
    {
        $res = $this->actingAs($sender)->postJson('/create', array_merge([
            'recipient_name' => 'Ada Obi', 'delivery' => 'Link', 'occasion' => 'Birthday', 'message_type' => 'text',
            'message_text' => 'Happy birthday Ada', 'currency' => 'USD', 'amount' => 1,
            'product_id' => $product->id, 'ship_state' => 'Lagos', 'address_by' => 'recipient',
        ], $extra))->assertOk();
        return Gift::where('token', $res->json('token'))->firstOrFail();
    }

    private function pay(Gift $gift): void
    {
        config(['services.payments.paystack_secret_key' => 'sk_test_secret']);
        \Illuminate\Support\Facades\Http::fake([
            'api.paystack.co/transaction/verify/*' => \Illuminate\Support\Facades\Http::response(['data' => ['status' => 'success', 'amount' => 2900000, 'currency' => 'NGN', 'id' => 7]]),
        ]);
        Payment::create(['reference' => 'ref_' . $gift->token, 'gift_token' => $gift->token, 'user_id' => $gift->sender_id, 'provider' => 'paystack',
            'amount' => $gift->amount, 'fee' => 500, 'discount' => 0, 'currency' => 'NGN', 'status' => 'pending']);
        $this->assertSame('paid', PaymentService::finalizePayment('ref_' . $gift->token)['status']);
    }

    public function test_catalog_filters_by_state(): void
    {
        $this->cakeVendor();
        $this->getJson('/gifts/catalog?state=Lagos')->assertOk()->assertJsonPath('products.0.name', 'Red velvet cake')->assertJsonPath('products.0.total', 28000);
        $this->getJson('/gifts/catalog?state=Ogun')->assertJsonCount(1, 'products');
        $this->getJson('/gifts/catalog?state=Kano')->assertJsonCount(0, 'products');
        $this->getJson('/api/v1/gifts/catalog?state=Lagos&category=perfume')->assertJsonCount(0, 'products');
    }

    public function test_full_surprise_delivery_pays_the_vendor(): void
    {
        [$admin, $owner, $vendor, $product] = $this->cakeVendor();
        $sender = $this->user('seun@example.com');

        // Price is set by the server, in naira, whatever the browser sent.
        $gift = $this->sendCake($sender, $product);
        $this->assertSame('NGN', $gift->currency);
        $this->assertEquals(28000, (float)$gift->amount);
        $this->assertSame('Red velvet cake', $gift->item);
        $order = GiftOrder::firstOrFail();
        $this->assertSame('unpaid', $order->status);
        $this->assertEquals(2800, (float)$order->commission);
        $this->assertEquals(25200, (float)$order->vendor_payout);

        $this->pay($gift);
        $this->assertSame('awaiting_address', $order->fresh()->status);

        // The receiver can't give an address before opening the gift.
        $addr = ['state' => 'Lagos', 'city' => 'Yaba', 'address' => '12 Herbert Macaulay Way', 'phone' => '08098765432', 'name' => 'Ada'];
        $this->postJson("/gift/{$gift->token}/delivery", $addr)->assertStatus(409);

        $this->postJson("/gift/{$gift->token}/status", ['status' => 'Opened']);
        $reveal = $this->postJson("/gift/{$gift->token}/reveal")->assertOk();
        $reveal->assertJsonPath('physical.needs_address', true)->assertJsonPath('physical.name', 'Red velvet cake');
        $this->assertNull($reveal->json('wallet'));

        // Cash-out is blocked for physical gifts.
        $this->postJson('/gift/redeem', ['token' => $gift->token, 'method' => 'Airtime Top-up', 'details' => ['phone' => '08011111111']])->assertJsonPath('result', 'physical');

        $this->postJson("/gift/{$gift->token}/delivery", ['state' => 'Kano'] + $addr)->assertStatus(422);
        $this->postJson("/gift/{$gift->token}/delivery", $addr)->assertOk()->assertJsonPath('physical.status', 'awaiting_vendor');

        // Vendor sees the address now, and moves the order along.
        $this->actingAs($owner)->get('/vendor')->assertOk();
        $this->assertSame('12 Herbert Macaulay Way', \App\Services\PhysicalGifts::forVendor($order->fresh())['address']);
        $this->actingAs($owner)->post("/vendor/orders/{$order->id}", ['action' => 'deliver'])->assertSessionHasErrors('order');
        foreach (['accept', 'dispatch', 'deliver'] as $a) {
            $this->actingAs($owner)->post("/vendor/orders/{$order->id}", ['action' => $a])->assertSessionHasNoErrors();
        }
        $this->assertSame('delivered', $order->fresh()->status);
        // Another vendor's account can't touch it.
        $this->actingAs($sender)->post("/vendor/orders/{$order->id}", ['action' => 'accept'])->assertForbidden();

        $this->postJson("/gift/{$gift->token}/received")->assertOk()->assertJsonPath('physical.status', 'completed');
        $this->postJson("/gift/{$gift->token}/received")->assertOk(); // twice: paid once
        $this->assertEquals(25200, (float)Wallet::where('user_id', $owner->id)->value('balance'));
        $this->assertSame('Redeemed', $gift->fresh()->status);
    }

    public function test_sender_address_goes_straight_to_vendor_and_decline_refunds(): void
    {
        [, $owner, , $product] = $this->cakeVendor();
        $sender = $this->user('seun@example.com');

        $this->actingAs($sender)->postJson('/create', [
            'recipient_name' => 'Ada Obi', 'delivery' => 'Link', 'occasion' => 'Birthday', 'message_type' => 'text', 'message_text' => 'Hi Ada',
            'currency' => 'NGN', 'amount' => 1, 'product_id' => $product->id, 'ship_state' => 'Lagos', 'address_by' => 'sender', 'ship_address' => 'short',
        ])->assertStatus(422);

        $gift = $this->sendCake($sender, $product, ['address_by' => 'sender', 'ship_address' => '4 Allen Avenue, Ikeja', 'ship_phone' => '08022223333']);
        $this->pay($gift);
        $order = GiftOrder::firstOrFail();
        $this->assertSame('awaiting_vendor', $order->status);

        $this->actingAs($owner)->post("/vendor/orders/{$order->id}", ['action' => 'decline', 'reason' => 'Fully booked that day.'])->assertSessionHasNoErrors();
        $this->assertSame('cancelled', $order->fresh()->status);
        $this->assertSame('Refunded', $gift->fresh()->status);
        $this->assertEquals(28000, (float)Wallet::where('user_id', $sender->id)->where('currency', 'NGN')->value('balance'));
    }

    public function test_auto_complete_after_waiting_time(): void
    {
        [, $owner, $vendor, $product] = $this->cakeVendor();
        $gift = $this->sendCake($this->user('seun@example.com'), $product, ['address_by' => 'sender', 'ship_address' => '4 Allen Avenue, Ikeja', 'ship_phone' => '08022223333']);
        $this->pay($gift);
        $order = GiftOrder::firstOrFail();
        $order->update(['status' => 'delivered', 'delivered_at' => now()->subDays(4)]);
        $this->artisan('giftnify:complete-deliveries')->assertSuccessful();
        $this->assertSame('completed', $order->fresh()->status);
        $this->assertEquals(25200, (float)Wallet::where('user_id', $owner->id)->value('balance'));
    }
}
