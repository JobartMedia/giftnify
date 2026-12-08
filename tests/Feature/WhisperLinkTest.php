<?php

namespace Tests\Feature;

use App\Models\Gift;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class WhisperLinkTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.email_delivery' => true, 'services.payments.allow_demo' => true]);
        Mail::fake();
        \App\Services\Fx::seed();
    }

    private function user(string $email, string $name, ?string $username = null): User
    {
        return User::create(['name' => $name, 'email' => $email, 'username' => $username, 'password' => Hash::make('a-long-password'), 'role' => 'user']);
    }

    public function test_link_is_public_but_sending_needs_an_account(): void
    {
        $ada = $this->user('ada@example.com', 'Ada Obi', 'adaobi');
        $this->get('/w/adaobi')->assertOk();
        $p = $this->getJson('/api/v1/w/adaobi')->assertOk()->json('profile');
        $this->assertSame(['adaobi', 'Ada', 'send me anonymous confessions', 0], [$p['username'], $p['first_name'], $p['prompt'], $p['count']]);
        $this->assertStringNotContainsString('ada@example.com', json_encode($p));

        $this->postJson('/w/adaobi', ['message' => 'Hi there'])->assertStatus(401)->assertJson(['needs_account' => true]);
        $this->actingAs($ada)->postJson('/w/adaobi', ['message' => 'Hi me'])->assertStatus(422);
    }

    public function test_whisper_through_a_link_lands_in_the_inbox_with_two_hints(): void
    {
        $ada = $this->user('ada@example.com', 'Ada Obi', 'adaobi');
        $tobi = $this->user('tobi@example.com', 'Tobi Adeyemi');

        $this->actingAs($tobi)->postJson('/w/adaobi', ['message' => 'I have liked you since SS2.', 'hints' => ['We met in school.']])->assertOk()->assertJson(['count' => 1]);
        $g = Gift::where('recipient_user_id', $ada->id)->first();
        $this->assertSame(['confess', 'send me anonymous confessions', 'Sent', 0.0], [$g->whisper_type, $g->link_prompt, $g->status, (float)$g->amount]);
        $this->assertSame(['We met in school.', 'Their name starts with "T".'], $g->guess_hints);

        $items = $this->actingAs($ada)->getJson('/api/v1/me/inbox')->assertOk()->json('items');
        $this->assertCount(1, $items);
        $this->assertSame([true, null], [$items[0]['new'], $items[0]['from']]);

        $this->actingAs($ada)->postJson('/inbox/link', ['prompt' => 'ask me anything', 'open' => false])->assertOk();
        $this->assertSame('ask me anything', $ada->fresh()->whisper_prompt);
        $this->actingAs($tobi)->postJson('/w/adaobi', ['message' => 'Another one'])->assertStatus(422);
    }

    public function test_two_wrong_guesses_then_pay_to_reveal(): void
    {
        $ada = $this->user('ada@example.com', 'Ada Obi', 'adaobi');
        $tobi = $this->user('tobi@example.com', 'Tobi Adeyemi');
        $this->actingAs($tobi)->postJson('/w/adaobi', ['message' => 'Secret admirer here.'])->assertOk();
        $g = Gift::where('recipient_user_id', $ada->id)->first();
        $this->assertSame(['Their name starts with "T".', 'Their first name has 4 letters.'], $g->guess_hints);

        $this->actingAs($ada);
        $this->postJson("/gift/{$g->token}/status", ['status' => 'Opened'])->assertOk();
        $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Tunde'])->assertJson(['result' => 'wrong', 'tries_left' => 1]);
        $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Tayo'])->assertJson(['result' => 'out', 'tries_left' => 0]);

        $r = $this->postJson("/gift/{$g->token}/reveal")->assertOk()->json();
        $this->assertSame([true, 'Anonymous', '₦100'], [$r['anonymous'], $r['sender_name'], $r['paid_reveal']]);

        // Someone else can't pay to unmask a whisper sent to Ada's link.
        $this->actingAs($tobi)->postJson("/gift/{$g->token}/reveal-sender")->assertStatus(422);

        $this->actingAs($ada)->postJson("/gift/{$g->token}/reveal-sender")->assertOk()->assertJson(['status' => 'paid', 'sender_first' => 'Tobi']);
        $pay = Payment::where('gift_token', $g->token)->first();
        $this->assertSame(['reveal', 'paid', 'NGN', 100.0], [$pay->purpose, $pay->status, $pay->currency, (float)$pay->amount]);
        $this->assertSame('Unlocked', $g->fresh()->status); // unchanged by the reveal payment

        $this->postJson("/gift/{$g->token}/reveal")->assertJson(['anonymous' => false, 'sender_name' => 'Tobi Adeyemi', 'paid_reveal' => null]);
        $this->postJson("/gift/{$g->token}/reveal-sender")->assertJson(['status' => 'already']);
    }

    public function test_price_converts_to_the_receivers_currency(): void
    {
        $q = \App\Services\PaidReveal::quote('USD');
        $this->assertSame('USD', $q['currency']);
        $this->assertGreaterThan(0, $q['amount']);
        $this->assertLessThan(1, $q['amount']);
        $this->assertSame('₦100', \App\Services\PaidReveal::quote('NGN')['label']);
    }
}
