<?php

namespace Tests\Feature;

use App\Models\Gift;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class WhisperTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.email_delivery' => true]);
        Mail::fake();
    }

    private function user(string $email = 'tobi@example.com', string $name = 'Tobi Adeyemi'): User
    {
        return User::create(['name' => $name, 'email' => $email, 'password' => Hash::make('a-long-password'), 'role' => 'user']);
    }

    private function whisper(User $from, array $extra = [])
    {
        return $this->actingAs($from)->postJson('/whispers', array_merge([
            'type' => 'crush', 'recipient_name' => 'Ada', 'delivery' => 'Email', 'recipient_contact' => 'ada@example.com',
            'message' => "Ada, your laugh makes my week.", 'hints' => ['This person is a guy.', 'He lives close to your street.', 'You talked this week.'],
            'reveal_on_answer' => true,
        ], $extra));
    }

    public function test_free_whisper_is_delivered_now_and_stays_anonymous_until_guessed(): void
    {
        $tobi = $this->user();
        $res = $this->whisper($tobi)->assertCreated()->assertJson(['free' => true, 'delivered' => true, 'redirect' => null]);
        $g = Gift::where('token', $res->json('token'))->first();
        $this->assertSame(['Sent', 'crush', 'guess', 'Crush', 0.0], [$g->status, $g->whisper_type, $g->reveal_mode, $g->occasion, (float)$g->amount]);
        $this->assertNotNull($g->fresh()->delivered_at);

        $sealed = $this->getJson("/api/v1/gifts/{$g->token}/sealed")->assertOk()->json('gift');
        $this->assertSame(['crush', true, ['This person is a guy.']], [$sealed['whisper']['type'], $sealed['free'], $sealed['guess']['hints']]);
        $this->assertStringNotContainsString('Tobi', json_encode($sealed));

        $this->postJson("/gift/{$g->token}/status", ['status' => 'Opened'])->assertOk();
        $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Emeka'])->assertJson(['result' => 'wrong', 'tries_left' => 2])
            ->assertJsonPath('hints.1', 'He lives close to your street.');
        $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Kola'])->assertJson(['result' => 'wrong']);
        $this->postJson("/gift/{$g->token}/guess", ['guess' => 'Femi'])->assertJson(['result' => 'out']);

        // Didn't guess: still anonymous at the reveal, and no wallet or code steps for a free whisper.
        $r = $this->postJson("/gift/{$g->token}/reveal")->assertOk()->json();
        $this->assertSame([true, 'Anonymous', true, 'crush'], [$r['anonymous'], $r['sender_name'], $r['free'], $r['whisper_type']]);
        $this->assertFalse($r['verify']['required']);

        // "It's mutual" + "show my name on a yes" reveals them.
        $this->postJson("/gift/{$g->token}/answer", ['answer' => 'forgiven'])->assertStatus(422);
        $this->postJson("/gift/{$g->token}/answer", ['answer' => 'mutual'])->assertOk()->assertJson(['forgiveness' => 'mutual', 'sender_first' => 'Tobi']);
        $this->assertSame("It's mutual 💘", \App\Services\Whispers::status($g->fresh()));
    }

    public function test_a_right_guess_shows_the_name(): void
    {
        $tobi = $this->user();
        $token = $this->whisper($tobi, ['reveal_on_answer' => false, 'type' => 'birthday'])->json('token');
        $this->postJson("/gift/{$token}/status", ['status' => 'Opened']);
        $this->postJson("/gift/{$token}/guess", ['guess' => 'tobi'])->assertJson(['result' => 'correct', 'sender_first' => 'Tobi']);
        $this->postJson("/gift/{$token}/reveal")->assertJson(['anonymous' => false, 'sender_name' => 'Tobi Adeyemi']);
        $this->postJson("/gift/{$token}/answer", ['answer' => 'love'])->assertOk();
    }

    public function test_whisper_with_a_gift_goes_to_checkout(): void
    {
        $tobi = $this->user();
        $res = $this->whisper($tobi, ['type' => 'sorry', 'amount' => 5000, 'currency' => 'NGN', 'level' => 'serious']);
        if ($res->status() === 422) {
            $this->assertStringContainsString("aren't available", $res->json('message')); // no payment provider set in this environment
            return;
        }
        $res->assertCreated()->assertJson(['free' => false]);
        $g = Gift::where('token', $res->json('token'))->first();
        $this->assertSame(['Awaiting Payment', 'serious'], [$g->status, $g->sorry_level]);
        $this->assertStringContainsString('/checkout', $res->json('redirect'));
    }

    public function test_hints_must_not_name_you_and_at_least_one_is_needed(): void
    {
        $tobi = $this->user();
        $this->whisper($tobi, ['hints' => []])->assertStatus(422);
        $this->whisper($tobi, ['hints' => ['It is Tobi from 3B']])->assertStatus(422);
        $this->whisper($tobi, ['hints' => ['', '  ']])->assertStatus(422);
    }

    public function test_kindness_rules_stop_wait_and_daily_limit(): void
    {
        $tobi = $this->user();
        $first = $this->whisper($tobi)->assertCreated()->json('token');
        $this->assertStringContainsString('Give them a little time', $this->whisper($tobi)->assertStatus(422)->json('message'));
        $this->whisper($tobi, ['recipient_contact' => 'kemi@example.com'])->assertCreated();

        Gift::where('token', $first)->update(['status' => 'Unlocked', 'revealed_at' => now()]);
        $this->postJson("/gift/{$first}/answer", ['answer' => 'stop'])->assertOk();
        Gift::where('token', $first)->update(['created_at' => now()->subDays(3)]);
        $this->assertStringContainsString('asked not to receive', $this->whisper($tobi, ['type' => 'birthday'])->json('message'));

        Gift::where('sender_id', $tobi->id)->update(['created_at' => now()]);
        for ($i = 0; $i < 20; $i++) Gift::create(['token' => Gift::generateSecureToken(12), 'sender_id' => $tobi->id, 'sender_name' => 'T', 'recipient_name' => 'X',
            'whisper_type' => 'crush', 'occasion' => 'Crush', 'message_type' => 'text', 'message_text' => 'x', 'currency' => 'NGN', 'amount' => 0,
            'delivery' => 'Link', 'status' => 'Sent', 'expires_at' => now()->addDays(9)]);
        $this->assertStringContainsString('a lot of whispers', $this->whisper($tobi, ['recipient_contact' => 'new@example.com'])->json('message'));
    }

    public function test_pages_demo_and_app_api(): void
    {
        $this->get('/whisper')->assertOk();
        $this->get('/whisper/crush')->assertOk();
        $this->get('/whisper/nope')->assertRedirect('/whisper');

        $sealed = $this->getJson('/api/v1/gifts/demo-whisper/sealed')->json('gift');
        $this->assertSame(['crush', 1], [$sealed['whisper']['type'], count($sealed['guess']['hints'])]);
        $this->postJson('/api/v1/gifts/demo-whisper/guess', ['guess' => 'Tobi'])->assertJson(['result' => 'correct']);
        $this->postJson('/api/v1/gifts/demo-whisper/answer', ['answer' => 'mutual'])->assertJson(['sender_first' => 'Tobi']);

        $tobi = $this->user();
        $this->actingAs($tobi, 'sanctum')->postJson('/api/v1/whispers', [
            'type' => 'thanks', 'recipient_name' => 'Pastor', 'delivery' => 'Link', 'message' => 'Thank you for everything.', 'hints' => ['We sit in the same row.'],
        ])->assertCreated()->assertJson(['free' => true, 'delivered' => false]);
    }
}
