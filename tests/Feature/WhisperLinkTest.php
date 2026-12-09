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

    public function test_link_is_public_and_guests_can_send_then_claim(): void
    {
        $ada = $this->user('ada@example.com', 'Ada Obi', 'adaobi');
        $this->get('/w/adaobi')->assertOk();
        $p = $this->getJson('/api/v1/w/adaobi')->assertOk()->json('profile');
        $this->assertSame(['adaobi', 'Ada', 'send me anonymous whispers', 0], [$p['username'], $p['first_name'], $p['prompt'], $p['count']]);
        $this->assertStringNotContainsString('ada@example.com', json_encode($p));

        // A guest sends first, no account needed.
        $claim = $this->postJson('/w/adaobi', ['message' => 'Hi there', 'hints' => ['We sit together.']])->assertOk()->assertJson(['signed_in' => false])->json('claim_token');
        $this->assertSame(48, strlen($claim));
        $g = Gift::where('recipient_user_id', $ada->id)->first();
        $this->assertNull($g->sender_id);
        $this->assertSame(['We sit together.'], $g->guess_hints);
        $this->assertFalse(\App\Services\PaidReveal::eligible($g)); // no name to unlock yet

        // Then signs up and claims it: name hints are added and the owner can guess them.
        $kemi = $this->user('kemi@example.com', 'Kemi Bello');
        $this->actingAs($kemi)->postJson('/whispers/claim', ['tokens' => [$claim]])->assertOk()->assertJson(['claimed' => 1]);
        $g->refresh();
        $this->assertSame([$kemi->id, 'Kemi Bello', null], [$g->sender_id, $g->sender_name, $g->claim_token]);
        $this->assertSame(['We sit together.', 'Their name starts with "K".'], $g->guess_hints);
        $this->actingAs($kemi)->postJson('/whispers/claim', ['tokens' => [$claim]])->assertJson(['claimed' => 0]);

        $this->actingAs($ada)->postJson('/w/adaobi', ['message' => 'Hi me'])->assertStatus(422);
    }

    public function test_guest_limits_use_the_network_not_an_account(): void
    {
        $this->user('ada@example.com', 'Ada Obi', 'adaobi');
        for ($i = 0; $i < \App\Services\WhisperLinks::PER_RECEIVER_DAILY; $i++) {
            $this->postJson('/w/adaobi', ['message' => "Whisper {$i}"])->assertOk();
        }
        $this->postJson('/w/adaobi', ['message' => 'One more'])->assertStatus(422);
    }

    public function test_after_two_wrong_guesses_two_more_unlock_a_week_later(): void
    {
        $ada = $this->user('ada@example.com', 'Ada Obi', 'adaobi');
        $tobi = $this->user('tobi@example.com', 'Tobi Adeyemi');
        $this->actingAs($tobi)->postJson('/w/adaobi', ['message' => 'Guess me.'])->assertOk();
        $g = Gift::where('recipient_user_id', $ada->id)->first();

        $this->actingAs($ada);
        $this->postJson("/gift/{$g->token}/status", ['status' => 'Opened'])->assertOk();
        $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Tunde']);
        $out = $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Tayo'])->assertJson(['result' => 'out'])->json();
        $this->assertNotNull($out['next_round_at']);
        $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Tobi'])->assertJson(['result' => 'finished']);

        $this->travel(8)->days();
        $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Bola'])->assertJson(['result' => 'wrong', 'tries_left' => 1]);
        $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Tobi'])->assertJson(['result' => 'correct', 'sender_first' => 'Tobi']);
    }

    public function test_link_pages_have_their_own_preview(): void
    {
        $this->user('ada@example.com', 'Ada Obi', 'adaobi');
        $this->get('/w/adaobi')->assertOk()->assertSee('/og/w/adaobi.jpg', false)->assertSee('@adaobi: send me anonymous whispers', false);
        $this->get('/@adaobi')->assertOk()->assertSee('/og/u/adaobi.jpg', false)->assertSee('Giftnify Ada', false);
        $this->get('/og/w/adaobi.jpg')->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->get('/og/w/adaobi.png')->assertOk(); // old links keep working
        $this->get('/og/u/adaobi.jpg')->assertOk()->assertHeader('Content-Type', 'image/jpeg');
    }

    public function test_whisper_through_a_link_lands_in_the_inbox_with_two_hints(): void
    {
        $ada = $this->user('ada@example.com', 'Ada Obi', 'adaobi');
        $tobi = $this->user('tobi@example.com', 'Tobi Adeyemi');

        $this->actingAs($tobi)->postJson('/w/adaobi', ['message' => 'I have liked you since SS2.', 'hints' => ['We met in school.']])->assertOk()->assertJson(['count' => 1]);
        $g = Gift::where('recipient_user_id', $ada->id)->first();
        $this->assertSame(['confess', 'send me anonymous whispers', 'Sent', 0.0], [$g->whisper_type, $g->link_prompt, $g->status, (float)$g->amount]);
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
        $this->assertSame([true, 'Anonymous', '₦500'], [$r['anonymous'], $r['sender_name'], $r['paid_reveal']]);

        // Someone else can't pay to unmask a whisper sent to Ada's link.
        $this->actingAs($tobi)->postJson("/gift/{$g->token}/reveal-sender")->assertStatus(422);

        $this->actingAs($ada)->postJson("/gift/{$g->token}/reveal-sender")->assertOk()->assertJson(['status' => 'paid', 'sender_first' => 'Tobi']);
        $pay = Payment::where('gift_token', $g->token)->first();
        $this->assertSame(['reveal', 'paid', 'NGN', 500.0], [$pay->purpose, $pay->status, $pay->currency, (float)$pay->amount]);
        $this->assertSame('Unlocked', $g->fresh()->status); // unchanged by the reveal payment

        $this->postJson("/gift/{$g->token}/reveal")->assertJson(['anonymous' => false, 'sender_name' => 'Tobi Adeyemi', 'paid_reveal' => null]);
        $this->postJson("/gift/{$g->token}/reveal-sender")->assertJson(['status' => 'already']);
    }

    public function test_price_is_500_naira_or_2_dollars(): void
    {
        $this->assertSame('₦500', \App\Services\PaidReveal::quote('NGN')['label']);
        foreach (['USD', 'GBP', 'KES'] as $c) {
            $q = \App\Services\PaidReveal::quote($c);
            $this->assertSame(['USD', 2.0], [$q['currency'], (float)$q['amount']]);
        }
    }
}
