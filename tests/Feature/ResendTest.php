<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\DeliveryService;
use App\Services\EmailSuppression;
use App\Services\ResendSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ResendTest extends TestCase
{
    use RefreshDatabase;

    private function connect(): void
    {
        $this->assertSame([], ResendSettings::save(['api_key' => 're_test_1234567890abcdefghij', 'sender_email' => 'hello@giftnify.app', 'sender_name' => 'Giftnify', 'enabled' => true]));
        app()->forgetInstance('mail.manager');
        app()->forgetInstance('mailer');
        ResendSettings::apply();
    }

    public function test_once_saved_every_email_goes_through_resend(): void
    {
        Http::fake(['api.resend.com/emails' => Http::response(['id' => 'em_123'])]);
        $this->connect();
        $this->assertSame('resend_api', config('mail.default'));
        $this->assertTrue((bool)config('services.email_delivery'));

        DeliveryService::sendEmail('ada@example.com', 'A gift for you', 'emails.notice', ['line' => 'Hello', 'link' => url('/'), 'cta' => 'Open']);

        Http::assertSent(function ($req) {
            $b = $req->data();
            return $req->url() === 'https://api.resend.com/emails'
                && $req->hasHeader('Authorization', 'Bearer re_test_1234567890abcdefghij')
                && $b['from'] === 'Giftnify <hello@giftnify.app>'
                && $b['to'] === ['ada@example.com']
                && $b['subject'] === 'A gift for you'
                && str_contains($b['html'], '/email/unsubscribe/')
                && str_contains((string)($b['headers']['List-Unsubscribe-Post'] ?? ''), 'One-Click');
        });
    }

    public function test_wrong_keys_are_caught_and_switching_off_falls_back(): void
    {
        $this->assertArrayHasKey('api_key', ResendSettings::save(['api_key' => 'xkeysib-not-a-resend-key-0000000']));
        ResendSettings::save(['api_key' => 're_test_1234567890abcdefghij', 'sender_email' => 'hello@giftnify.app', 'enabled' => false]);
        config(['mail.default' => 'sendmail']);
        ResendSettings::apply();
        $this->assertSame('sendmail', config('mail.default'));
    }

    public function test_signed_webhook_puts_bounces_on_the_do_not_email_list(): void
    {
        $secret = 'whsec_' . base64_encode(random_bytes(24));
        ResendSettings::save(['webhook_secret' => $secret, 'sender_email' => 'hello@giftnify.app']);
        $body = json_encode(['type' => 'email.bounced', 'data' => ['to' => ['gone@example.com'], 'bounce' => ['type' => 'Permanent']]]);
        $id = 'msg_1'; $ts = (string)time();
        $sig = base64_encode(hash_hmac('sha256', "{$id}.{$ts}.{$body}", base64_decode(substr($secret, 6)), true));

        $this->call('POST', '/webhook/resend', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_SVIX_ID' => $id, 'HTTP_SVIX_TIMESTAMP' => $ts, 'HTTP_SVIX_SIGNATURE' => 'v1,bad'], $body)->assertStatus(401);
        $this->assertFalse(EmailSuppression::isSuppressed('gone@example.com'));

        $this->call('POST', '/webhook/resend', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_SVIX_ID' => $id, 'HTTP_SVIX_TIMESTAMP' => $ts, 'HTTP_SVIX_SIGNATURE' => "v1,{$sig}"], $body)
            ->assertOk()->assertJson(['suppressed' => 1]);
        $this->assertTrue(EmailSuppression::isSuppressed('gone@example.com'));
    }

    public function test_admin_can_set_up_the_domain_and_see_its_dns_records(): void
    {
        Http::fake([
            'api.resend.com/domains/d1/verify' => Http::response(['object' => 'domain', 'id' => 'd1']),
            'api.resend.com/domains/d1' => Http::response(['id' => 'd1', 'name' => 'giftnify.app', 'status' => 'pending', 'records' => [
                ['record' => 'DKIM', 'name' => 'resend._domainkey', 'type' => 'TXT', 'value' => 'p=MIGf', 'status' => 'not_started'],
            ]]),
            'api.resend.com/domains' => fn ($req) => $req->method() === 'POST'
                ? Http::response(['id' => 'd1', 'name' => 'giftnify.app'])
                : Http::response(['data' => []]),
        ]);
        $admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'admin']);
        $this->actingAs($admin)->get('/admin/settings/resend')->assertOk();
        $this->actingAs($admin)->post('/admin/settings/resend', ['api_key' => 're_test_1234567890abcdefghij', 'sender_email' => 'hello@giftnify.app', 'enabled' => true])->assertSessionHasNoErrors();
        $d = $this->actingAs($admin)->postJson('/admin/settings/resend/domain')->assertOk()->json();
        $this->assertTrue($d['ok']);
        $this->assertSame('resend._domainkey', $d['domain']['records'][0]['name']);
    }
}
