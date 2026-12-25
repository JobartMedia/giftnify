<?php

namespace Tests\Feature;

use App\Jobs\DeliverGift;
use App\Models\CmsSetting;
use App\Models\Gift;
use App\Models\User;
use App\Services\DeliveryService;
use App\Services\WhatsAppCloud;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class WhatsAppTest extends TestCase
{
    use RefreshDatabase;

    private string $secret = '0123456789abcdef0123456789abcdef';

    private function admin(): User
    {
        return User::create(['name' => 'Admin Boss', 'email' => 'admin@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'admin']);
    }

    private function connect(array $templates = ['giftnify_gift_arrived' => 'APPROVED', 'giftnify_whisper' => 'APPROVED', 'giftnify_order_update' => 'APPROVED']): void
    {
        WhatsAppCloud::save(['access_token' => 'EAAG' . str_repeat('x', 60), 'app_secret' => $this->secret, 'phone_number_id' => '1234567890', 'waba_id' => '9876543210', 'enabled' => true]);
        $s = WhatsAppCloud::raw();
        $s['templates'] = $templates;
        CmsSetting::updateOrCreate(['key' => WhatsAppCloud::SETTING], ['value' => $s]);
    }

    public function test_admin_connects_and_submits_templates(): void
    {
        Http::fake([
            'graph.facebook.com/*/1234567890?*' => Http::response(['display_phone_number' => '+234 800 000 0000', 'verified_name' => 'Giftnify', 'quality_rating' => 'GREEN']),
            'graph.facebook.com/*/9876543210/message_templates?*' => Http::response(['data' => []]),
            'graph.facebook.com/*/9876543210/message_templates' => Http::response(['id' => '1', 'status' => 'PENDING']),
        ]);
        $admin = $this->admin();
        $this->actingAs($admin)->post('/admin/settings/whatsapp', [
            'access_token' => 'EAAG' . str_repeat('y', 60), 'phone_number_id' => '1234567890', 'waba_id' => '9876543210', 'enabled' => true,
        ])->assertSessionHasNoErrors();
        $this->assertSame('Giftnify', WhatsAppCloud::status()['verified_name']);
        $this->assertStringNotContainsString(str_repeat('y', 60), json_encode(CmsSetting::get(WhatsAppCloud::SETTING)));

        $this->actingAs($admin)->postJson('/admin/settings/whatsapp/templates')->assertJsonPath('ok', true);
        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/message_templates') && $r->method() === 'POST' && $r['name'] === 'giftnify_code' && $r['category'] === 'AUTHENTICATION');
        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/message_templates') && $r->method() === 'POST' && $r['name'] === 'giftnify_gift_arrived'
            && str_ends_with($r['components'][1]['buttons'][0]['url'], '/{{1}}'));
    }

    public function test_whatsapp_channel_only_after_template_is_approved(): void
    {
        $this->connect([]);
        $this->assertNotContains('WhatsApp', DeliveryService::availableChannels());
        $this->connect();
        $this->assertContains('WhatsApp', DeliveryService::availableChannels());
        $this->assertSame('+2348035550142', DeliveryService::normalizeContact('WhatsApp', '0803 555 0142'));
    }

    public function test_gift_is_delivered_with_the_template_and_failures_come_back_by_webhook(): void
    {
        $this->connect();
        Http::fake(['graph.facebook.com/*/1234567890/messages' => Http::response(['messages' => [['id' => 'wamid.ABC']]])]);
        $gift = Gift::create([
            'token' => Str::random(24), 'sender_name' => 'Seun', 'recipient_name' => 'Ada Obi', 'recipient_contact' => '+2348035550142',
            'delivery' => 'WhatsApp', 'occasion' => 'Birthday', 'message_type' => 'text', 'message_text' => 'Happy birthday', 'currency' => 'NGN',
            'amount' => 5000, 'status' => 'Sent',
        ]);
        (new DeliverGift($gift->token))->handle();
        Http::assertSent(fn ($r) => str_ends_with($r->url(), '/messages') && $r['to'] === '2348035550142' && $r['template']['name'] === 'giftnify_gift_arrived'
            && $r['template']['components'][0]['parameters'][0]['text'] === 'Ada'
            && $r['template']['components'][1]['parameters'][0]['text'] === 'gift/' . $gift->token);
        $this->assertSame('sent', $gift->fresh()->delivery_status);

        $payload = json_encode(['entry' => [['changes' => [['field' => 'messages', 'value' => ['statuses' => [['id' => 'wamid.ABC', 'status' => 'failed', 'errors' => [['title' => 'Not on WhatsApp']]]]]]]]]]);
        $this->call('POST', '/webhook/whatsapp', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => 'sha256=bad'], $payload)->assertStatus(401);
        $this->call('POST', '/webhook/whatsapp', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => 'sha256=' . hash_hmac('sha256', $payload, $this->secret)], $payload)->assertOk();
        $this->assertSame('failed', $gift->fresh()->delivery_status);
        $this->assertStringContainsString('Not on WhatsApp', $gift->fresh()->delivery_error);
    }

    public function test_webhook_verification_and_template_approval(): void
    {
        $this->connect([]);
        $token = WhatsAppCloud::verifyToken();
        $this->get('/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=42')->assertForbidden();
        $this->get("/webhook/whatsapp?hub.mode=subscribe&hub.verify_token={$token}&hub.challenge=42")->assertOk()->assertSee('42');

        $payload = json_encode(['entry' => [['changes' => [['field' => 'message_template_status_update', 'value' => ['event' => 'APPROVED', 'message_template_name' => 'giftnify_gift_arrived']]]]]]);
        $this->call('POST', '/webhook/whatsapp', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => 'sha256=' . hash_hmac('sha256', $payload, $this->secret)], $payload)->assertOk();
        $this->assertTrue(WhatsAppCloud::approved('giftnify_gift_arrived'));
    }
}
