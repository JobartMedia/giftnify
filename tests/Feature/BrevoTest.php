<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\BrevoSettings;
use App\Services\DeliveryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class BrevoTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::create(['name' => 'Ada Admin', 'email' => 'admin@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'admin']);
    }

    private function fakeBrevo(): void
    {
        Http::fake([
            'api.brevo.com/v3/account' => Http::response(['email' => 'owner@giftnify.app', 'companyName' => 'Giftnify', 'plan' => [['type' => 'sms', 'credits' => 120]]]),
            'api.brevo.com/v3/smtp/email' => Http::response(['messageId' => '<abc@smtp-relay.mailin.fr>'], 201),
            'api.brevo.com/v3/transactionalSMS/send' => Http::response(['messageId' => 1511882900176220], 201),
        ]);
    }

    public function test_admin_connects_brevo_and_gifts_can_be_delivered_by_email_and_sms(): void
    {
        config(['services.email_delivery' => false, 'services.termii.key' => null]);
        $this->assertNotContains('Email', DeliveryService::availableChannels());
        $this->fakeBrevo();
        $admin = $this->admin();

        $this->actingAs($admin)->post('/admin/settings/brevo', ['api_key' => 'xsmtpsib-abcdefghijklmnopqrstuvwxyz', 'sender_email' => 'hello@giftnify.app'])->assertSessionHasErrors('api_key');
        $this->actingAs($admin)->post('/admin/settings/brevo', [
            'api_key' => ' xkeysib-0123456789abcdef0123456789abcdef-AbCdEfGh ', 'sender_email' => 'Hello@Giftnify.app', 'sender_name' => 'Giftnify',
            'enabled' => true, 'sms_enabled' => true, 'sms_sender' => 'Giftnify',
        ])->assertSessionHasNoErrors();
        $this->assertStringNotContainsString('0123456789abcdef', json_encode(\App\Models\CmsSetting::get(BrevoSettings::SETTING)));
        $this->assertTrue(BrevoSettings::emailReady());
        $this->assertSame(120, BrevoSettings::status()['account']['sms_credits']);

        BrevoSettings::apply();
        app('mail.manager')->forgetMailers();
        $this->assertContains('Email', DeliveryService::availableChannels());
        $this->assertContains('SMS', DeliveryService::availableChannels());

        DeliveryService::sendEmail('ada@example.com', 'A gift for you', 'emails.test-brevo', ['name' => 'Ada']);
        Http::assertSent(fn (HttpRequest $r) => $r->url() === 'https://api.brevo.com/v3/smtp/email'
            && $r->hasHeader('api-key', 'xkeysib-0123456789abcdef0123456789abcdef-AbCdEfGh')
            && $r->data()['to'][0]['email'] === 'ada@example.com' && $r->data()['sender']['email'] === 'hello@giftnify.app'
            && str_contains($r->data()['htmlContent'], 'Ada'));

        DeliveryService::sendText('SMS', '+234 803 555 0142', 'Someone sent you a gift');
        Http::assertSent(fn (HttpRequest $r) => $r->url() === 'https://api.brevo.com/v3/transactionalSMS/send' && $r->data()['recipient'] === '2348035550142' && $r->data()['sender'] === 'Giftnify');

        $this->actingAs($admin)->postJson('/admin/settings/brevo/test', ['to' => 'me@example.com'])->assertJsonPath('ok', true);
        $this->actingAs($admin)->get('/admin/settings/brevo')->assertOk();
    }

    public function test_bad_key_is_reported(): void
    {
        Http::fake(['api.brevo.com/*' => Http::response(['code' => 'unauthorized', 'message' => 'Key not found'], 401)]);
        $this->actingAs($this->admin())->post('/admin/settings/brevo', ['api_key' => 'xkeysib-wrongwrongwrongwrongwrong', 'sender_email' => 'hello@giftnify.app'])
            ->assertSessionHasErrors(['api_key' => 'Brevo refused this API key. Create a new one in Brevo → SMTP & API → API keys.']);
    }
}
