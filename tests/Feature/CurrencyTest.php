<?php

namespace Tests\Feature;

use App\Models\CmsCurrency;
use App\Models\Gift;
use App\Models\Payment;
use App\Models\User;
use App\Services\PaymentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CurrencyTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_currency_is_available(): void
    {
        $this->assertGreaterThanOrEqual(150, CmsCurrency::where('active', true)->count());
        $codes = collect($this->getJson('/api/v1/content')->json('currencies'))->pluck('code');
        foreach (['NGN', 'USD', 'GHS', 'KES', 'ZAR', 'XOF', 'JPY', 'INR', 'AED', 'BRL'] as $c) $this->assertContains($c, $codes);
    }

    public function test_currency_is_detected_from_cloudflare_country_ip_lookup_or_language(): void
    {
        $this->getJson('/api/v1/content', ['CF-IPCountry' => 'GH'])->assertJsonPath('detected_currency', 'GHS');

        Http::fake(['ipwho.is/*' => Http::response(['success' => true, 'country_code' => 'KE'])]);
        $this->withServerVariables(['REMOTE_ADDR' => '102.89.10.20'])->getJson('/api/v1/content')->assertJsonPath('detected_currency', 'KES');
        Http::assertSentCount(1);
        // Cached per IP: no second lookup.
        $this->withServerVariables(['REMOTE_ADDR' => '102.89.10.20'])->getJson('/api/v1/content')->assertJsonPath('detected_currency', 'KES');
        Http::assertSentCount(1);

        $this->withServerVariables(['REMOTE_ADDR' => '127.0.0.1']);
        // Unknown location (and never guessed from the browser language): Naira.
        $this->getJson('/api/v1/content', ['Accept-Language' => 'en-US,en;q=0.9'])->assertJsonPath('detected_currency', 'NGN');

        // New accounts start in their local currency.
        $this->withHeaders(['CF-IPCountry' => 'ZA'])->post('/register', ['name' => 'Zola Test', 'email' => 'zola@example.com', 'password' => 'a-long-password', 'password_confirmation' => 'a-long-password', 'birth_day' => 3, 'birth_month' => 5]);
        $this->assertSame('ZAR', User::where('email', 'zola@example.com')->value('preferred_currency'));
    }

    public function test_choosing_a_currency_is_remembered(): void
    {
        $u = User::create(['name' => 'Ada', 'email' => 'ada@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'user']);
        $this->actingAs($u)->postJson('/account/currency', ['currency' => 'EUR'])->assertOk();
        $this->assertSame('EUR', $u->fresh()->preferred_currency);
        $this->assertTrue((bool)$u->fresh()->currency_chosen);
        $this->actingAs($u)->postJson('/account/currency', ['currency' => 'XYZ'])->assertStatus(422);
    }

    public function test_a_currency_no_provider_takes_is_charged_in_usd_at_todays_rate(): void
    {
        config(['services.payments.allow_demo' => false, 'services.payments.paystack_secret_key' => 'sk_test_x', 'services.payments.flutterwave_secret_key' => null, 'services.payments.stripe_secret_key' => null]);
        CmsCurrency::where('code', 'JPY')->update(['per_usd' => 150]);
        $this->assertNull(PaymentService::providerFor('JPY'));
        $this->assertContains('JPY', PaymentService::sendableCurrencies());
        $this->assertSame(['currency' => 'USD', 'rate' => 1 / 150], PaymentService::chargePlan('JPY'));

        Http::fake(['api.paystack.co/transaction/initialize' => Http::response(['data' => ['authorization_url' => 'https://checkout.paystack.com/x']])]);
        $me = User::create(['name' => 'Kenji', 'email' => 'kenji@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'user']);
        $gift = Gift::create(['token' => Gift::generateSecureToken(12), 'sender_id' => $me->id, 'sender_name' => 'Kenji', 'recipient_name' => 'Ada', 'occasion' => 'Birthday',
            'message_type' => 'text', 'message_text' => 'Hi', 'currency' => 'JPY', 'amount' => 15000, 'delivery' => 'Link', 'status' => 'Awaiting Payment', 'expires_at' => now()->addDays(90)]);

        $this->actingAs($me)->postJson("/checkout/{$gift->token}/quote")->assertOk()->assertJsonPath('charged_as.currency', 'USD')->assertJsonPath('charged_as.total', 102);
        $this->actingAs($me)->post('/payment/start', ['token' => $gift->token])->assertRedirect('https://checkout.paystack.com/x');
        $p = Payment::first();
        $this->assertSame('USD', $p->currency);
        $this->assertEquals(100.0, (float)$p->amount);
        Http::assertSent(fn (HttpRequest $r) => $r->data()['currency'] === 'USD' && $r->data()['amount'] === 10200);
        $this->assertSame('JPY', $gift->fresh()->currency);
    }
}
