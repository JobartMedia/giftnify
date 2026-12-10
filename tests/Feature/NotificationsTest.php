<?php

namespace Tests\Feature;

use App\Models\Gift;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class NotificationsTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $email, string $name, ?string $username = null): User
    {
        $u = User::create(['name' => $name, 'email' => $email, 'password' => Hash::make('a-long-password'), 'role' => 'user']);
        if ($username) $u->forceFill(['username' => $username])->save();
        return $u;
    }

    public function test_bell_gets_new_whispers_and_guesses(): void
    {
        $ada = $this->user('ada@example.com', 'Ada Obi', 'adaobi');
        $tobi = $this->user('tobi@example.com', 'Tobi Adeyemi');

        $this->actingAs($tobi)->postJson('/w/adaobi', ['message' => 'Guess me.'])->assertOk();
        $bell = $this->actingAs($ada)->getJson('/notifications')->assertOk()->json();
        $this->assertSame(1, $bell['unread']);
        $this->assertSame('New anonymous message', $bell['items'][0]['title']);
        $this->assertStringStartsWith('/gift/', $bell['items'][0]['link']);
        $this->assertStringNotContainsString('Tobi', json_encode($bell)); // never reveals the sender

        $g = Gift::where('recipient_user_id', $ada->id)->first();
        $this->actingAs($ada)->postJson("/gift/{$g->token}/status", ['status' => 'Opened']);
        $this->actingAs($ada)->postJson("/gift/{$g->token}/guess", ['guess' => 'Tobi'])->assertJson(['result' => 'correct']);
        $tobiBell = $this->actingAs($tobi)->getJson('/api/v1/me/notifications')->assertOk()->json();
        $this->assertContains('Ada guessed it was you', array_column($tobiBell['items'], 'title'));

        $this->actingAs($ada)->postJson('/notifications/read', [])->assertJson(['unread' => 0]);
    }

    public function test_manual_sign_up_must_confirm_email(): void
    {
        config(['services.email_delivery' => true, 'mail.default' => 'array']);
        $this->post('/register', [
            'name' => 'Kemi Bello', 'email' => 'kemi@example.com', 'password' => 'a-long-password-1', 'password_confirmation' => 'a-long-password-1',
            'birth_day' => 5, 'birth_month' => 6,
        ])->assertRedirect();
        $kemi = User::where('email', 'kemi@example.com')->first();
        $this->assertNull($kemi->email_verified_at);

        $mail = app('mailer')->getSymfonyTransport()->messages()->first()->getOriginalMessage();
        $this->assertSame('Confirm your email for Giftnify', $mail->getSubject());
        preg_match('#href="([^"]+/email/verify/[^"]+)"#', $mail->getHtmlBody(), $m);
        $this->assertNotEmpty($m);

        $this->get('/')->assertInertia(fn ($p) => $p->where('auth.user.email_verified', false));
        $this->actingAs($kemi)->postJson('/wallet/withdraw', ['currency' => 'NGN', 'amount' => 100])->assertStatus(403)->assertJson(['result' => 'email_unverified']);

        $this->get(html_entity_decode($m[1]))->assertRedirect('/?email_verified=1');
        $this->assertNotNull($kemi->fresh()->email_verified_at);

        // A tampered link does nothing.
        $bad = URL::temporarySignedRoute('verification.verify', now()->addDay(), ['id' => $kemi->id, 'hash' => 'nope']);
        $this->get($bad)->assertNotFound();
    }
}
