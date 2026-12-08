<?php

namespace Tests\Feature;

use App\Models\CmsSetting;
use App\Models\Gift;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AccountGateTest extends TestCase
{
    use RefreshDatabase;

    private function gift(): Gift
    {
        return Gift::create(['token' => Gift::generateSecureToken(12), 'sender_name' => 'Seun Balogun', 'recipient_name' => 'Tolu', 'occasion' => 'Birthday',
            'message_type' => 'text', 'message_text' => 'Happy birthday', 'currency' => 'NGN', 'amount' => 25000, 'delivery' => 'Link', 'status' => 'Sent', 'expires_at' => now()->addDays(90)]);
    }

    public function test_guests_can_view_but_not_open_send_or_use_ai(): void
    {
        $gift = $this->gift();
        // Viewing is open.
        $this->get('/')->assertOk();
        $this->get('/whisper')->assertOk();
        $this->get('/giftsense')->assertOk();
        $this->get("/gift/{$gift->token}")->assertOk();
        $this->getJson("/api/v1/gifts/{$gift->token}/sealed")->assertOk();

        // Acting needs an account.
        $this->postJson("/gift/{$gift->token}/reveal")->assertStatus(401)->assertJsonPath('needs_account', true)
            ->assertJsonPath('message', 'Create a free Giftnify account to open your gift.');
        $this->postJson("/api/v1/gifts/{$gift->token}/reveal")->assertStatus(401);
        $this->postJson('/genie/chat', ['messages' => [['role' => 'user', 'content' => 'hi']]])->assertStatus(401);
        $this->postJson('/api/v1/ai/genie', ['messages' => [['role' => 'user', 'content' => 'hi']]])->assertStatus(401);
        $this->postJson('/create', [])->assertStatus(401)->assertJsonPath('message', 'Create a free Giftnify account to send a gift.');
        $this->post('/create', [], ['referer' => url('/create')])->assertRedirect('/register?redirect=' . urlencode('/create'));
        $this->assertSame('Sent', $gift->fresh()->status);

        // Demo gifts stay open to everyone.
        $this->postJson('/gift/demo-whisper/status', ['status' => 'Opened'])->assertStatus(200);
    }

    public function test_signed_in_people_and_app_tokens_can_open(): void
    {
        $gift = $this->gift();
        $u = User::create(['name' => 'Tolu', 'email' => 'tolu@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'user']);
        $this->actingAs($u)->postJson("/gift/{$gift->token}/status", ['status' => 'Opened'])->assertOk();

        $this->app['auth']->forgetGuards();
        $token = $u->createToken('app')->plainTextToken;
        $this->withToken($token)->postJson("/api/v1/gifts/{$gift->token}/status", ['status' => 'Opened'])->assertOk();
    }

    public function test_admin_can_switch_the_rule_off(): void
    {
        CmsSetting::updateOrCreate(['key' => 'features'], ['value' => ['require_account' => false]]);
        $gift = $this->gift();
        $this->postJson("/gift/{$gift->token}/status", ['status' => 'Opened'])->assertOk();
    }
}
