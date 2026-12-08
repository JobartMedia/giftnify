<?php

namespace Tests\Feature;

use App\Models\Gift;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class SorryWhisperTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.email_delivery' => true]);
        Mail::fake();
    }

    private function user(string $email, string $name): User
    {
        return User::create(['name' => $name, 'email' => $email, 'password' => Hash::make('a-long-password'), 'role' => 'user']);
    }

    private function send(User $from, array $extra = []): \Illuminate\Testing\TestResponse
    {
        return $this->actingAs($from)->post('/create', array_merge([
            'recipient_name' => 'Ada', 'delivery' => 'Email', 'recipient_contact' => 'ada@example.com', 'occasion' => 'Sorry',
            'message_type' => 'text', 'message_text' => "Ada, I'm sorry for Saturday.", 'currency' => 'NGN', 'amount' => 10000,
            'reveal_mode' => 'anonymous', 'reveal_on_forgive' => true, 'sorry_level' => 'serious',
        ], $extra));
    }

    private function paidAndRevealed(string $token): Gift
    {
        $g = Gift::where('token', $token)->first();
        $g->update(['status' => 'Sent']);
        $this->postJson("/gift/{$token}/status", ['status' => 'Opened'])->assertOk();
        $this->postJson("/gift/{$token}/reveal")->assertOk()->assertJson(['sorry' => true, 'anonymous' => true, 'forgiveness' => null, 'reveal_on_forgive' => true]);
        return $g->fresh();
    }

    public function test_anonymous_sorry_shows_the_name_only_when_forgiven_and_tells_the_sender(): void
    {
        config(['services.email_delivery' => true]);
        Mail::fake();
        $tobi = $this->user('tobi@example.com', 'Tobi Adeyemi');
        $token = $this->send($tobi)->assertOk()->json('token');

        $g = Gift::where('token', $token)->first();
        $this->assertSame(['Sorry', 'anonymous', 'serious', true], [$g->occasion, $g->reveal_mode, $g->sorry_level, $g->reveal_on_forgive]);

        // Sealed page flags it as an apology and never shows the name.
        Gift::where('token', $token)->update(['status' => 'Sent']);
        $sealed = $this->get("/gift/{$token}")->viewData('page')['props']['gift'];
        $this->assertTrue($sealed['sorry']);
        $this->assertStringNotContainsString('Tobi', json_encode($sealed));

        // Can't answer before reading it.
        $this->postJson("/gift/{$token}/forgive", ['answer' => 'forgiven'])->assertStatus(409);

        $this->paidAndRevealed($token);
        $this->postJson("/gift/{$token}/forgive", ['answer' => 'time'])->assertOk()
            ->assertJson(['forgiveness' => 'time'])->assertJsonMissing(['sender_name' => 'Tobi Adeyemi']);
        $this->postJson("/gift/{$token}/forgive", ['answer' => 'forgiven'])->assertOk()
            ->assertJson(['forgiveness' => 'forgiven', 'sender_name' => 'Tobi Adeyemi', 'sender_first' => 'Tobi']);

        $this->assertSame('Forgiven ❤️', \App\Services\Whispers::status($g->fresh()));
        $this->actingAs($tobi, 'sanctum')->getJson('/api/v1/gifts')->assertJsonPath('0.sorry_status', 'Forgiven ❤️');
    }

    public function test_named_sorry_has_no_guess_game_and_no_reveal_on_forgive(): void
    {
        $tobi = $this->user('tobi@example.com', 'Tobi Adeyemi');
        $token = $this->send($tobi, ['reveal_mode' => 'guess'])->assertOk()->json('token');
        $g = Gift::where('token', $token)->first();
        $this->assertSame(['classic', false], [$g->reveal_mode, $g->reveal_on_forgive]);
    }

    public function test_please_stop_blocks_further_sorries_and_unanswered_ones_wait_a_day(): void
    {
        $tobi = $this->user('tobi@example.com', 'Tobi Adeyemi');
        $first = $this->send($tobi)->assertOk()->json('token');
        Gift::where('token', $first)->update(['status' => 'Sent']);

        // Still unanswered and under a day old.
        $this->send($tobi)->assertStatus(422);
        $this->assertStringContainsString('Give them a little time', $this->send($tobi)->json('message'));

        // A different person is fine.
        $this->send($tobi, ['recipient_contact' => 'kemi@example.com'])->assertOk();

        // After a day it's allowed again...
        Gift::where('token', $first)->update(['created_at' => now()->subHours(25)]);
        $this->send($tobi)->assertOk();

        // ...unless they asked to stop.
        Gift::where('occasion', 'Sorry')->where('recipient_contact', 'ada@example.com')->update(['status' => 'Unlocked', 'revealed_at' => now(), 'created_at' => now()->subDays(2)]);
        $this->postJson("/gift/{$first}/forgive", ['answer' => 'stop'])->assertOk();
        $this->assertStringContainsString('asked not to receive', $this->send($tobi)->json('message'));

        // Birthday gifts to the same person aren't affected.
        $this->send($tobi, ['occasion' => 'Birthday'])->assertOk();
    }

    public function test_sorry_demo_and_composer_page(): void
    {
        $this->get('/sorry')->assertRedirect('/whisper/sorry');
        $sealed = $this->getJson('/api/v1/gifts/demo-sorry/sealed')->assertOk()->json('gift');
        $this->assertSame(['Sorry', true, 'sorry'], [$sealed['occasion'], $sealed['sorry'], $sealed['whisper']['type']]);
        $this->postJson('/api/v1/gifts/demo-sorry/reveal')->assertOk()->assertJson(['anonymous' => true, 'sorry' => true]);
        $this->postJson('/api/v1/gifts/demo-sorry/forgive', ['answer' => 'forgiven'])->assertOk()->assertJson(['sender_first' => 'Tobi']);
        $this->postJson('/api/v1/gifts/demo-sorry/forgive', ['answer' => 'maybe'])->assertStatus(422);
    }

    public function test_create_page_takes_the_composer_prefill(): void
    {
        $tobi = $this->user('tobi@example.com', 'Tobi Adeyemi');
        $this->actingAs($tobi)->get('/create?occasion=Sorry&to=Ada&message=' . urlencode("I'm sorry") . '&mode=anonymous&amount=10000&sorry_level=serious&reveal_on_forgive=1')
            ->assertOk()->assertInertia(fn ($p) => $p->where('preselected.message', "I'm sorry")->where('preselected.sorry_level', 'serious')->where('preselected.reveal_on_forgive', true));
    }
}
