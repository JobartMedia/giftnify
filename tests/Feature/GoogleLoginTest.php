<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GoogleLoginTest extends TestCase
{
    use RefreshDatabase;

    private const CLIENT = '123-abc.apps.googleusercontent.com';

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.google.client_id' => self::CLIENT, 'services.google.client_secret' => 'GOCSPX-abcdefghijklmnopqrstuv']);
    }

    private function idToken(array $claims): string
    {
        return 'h.' . rtrim(strtr(base64_encode(json_encode($claims + ['aud' => self::CLIENT])), '+/', '-_'), '=') . '.s';
    }

    private function fakeGoogle(array $claims): void
    {
        Http::fake(['oauth2.googleapis.com/token' => Http::response(['access_token' => 'ya29.x', 'expires_in' => 3600, 'id_token' => $this->idToken($claims)])]);
    }

    private function stateFrom(string $url): string
    {
        parse_str(parse_url($url, PHP_URL_QUERY), $q);
        return $q['state'];
    }

    public function test_sign_up_with_google_creates_account_and_goes_to_onboarding(): void
    {
        $res = $this->get('/auth/google');
        $url = $res->headers->get('Location');
        $this->assertStringStartsWith('https://accounts.google.com/o/oauth2/v2/auth?', $url);
        $this->assertStringContainsString('scope=openid+email+profile', $url);

        $this->fakeGoogle(['sub' => 'g-111', 'email' => 'Ada@Gmail.com', 'email_verified' => true, 'name' => 'Ada Obi', 'picture' => 'https://lh3.googleusercontent.com/a/x']);
        $this->get('/integrations/google/callback?code=abc&state=' . urlencode($this->stateFrom($url)))->assertRedirect('/welcome');

        $u = User::where('email', 'ada@gmail.com')->firstOrFail();
        $this->assertSame('g-111', $u->google_id);
        $this->assertSame('Ada Obi', $u->name);
        $this->assertNotNull($u->email_verified_at);
        $this->assertAuthenticatedAs($u);

        // Onboarding: birthday (locks), phone, then done.
        $this->postJson('/welcome/profile', ['birth_day' => 14, 'birth_month' => 2, 'phone' => '0803 555 0142', 'birthday_visible' => true])
            ->assertOk()->assertJsonPath('profile.birthday_locked', true);
        $this->postJson('/welcome/done')->assertOk();
        $u->refresh();
        $this->assertSame(2, (int)$u->birth_month);
        $this->assertNotNull($u->onboarded_at);
        $this->assertSame('8035550142', $u->phone_key);
    }

    public function test_existing_account_is_linked_by_verified_email_and_returns_home(): void
    {
        $u = User::create(['name' => 'Tobi', 'email' => 'tobi@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'user',
            'birth_day' => 3, 'birth_month' => 5, 'birthday_set_at' => now()]);
        $u->forceFill(['onboarded_at' => now()])->save();

        $url = $this->get('/auth/google?redirect=/leaderboard')->headers->get('Location');
        $this->fakeGoogle(['sub' => 'g-222', 'email' => 'tobi@example.com', 'email_verified' => true, 'name' => 'Tobi A']);
        $this->get('/integrations/google/callback?code=abc&state=' . urlencode($this->stateFrom($url)))->assertRedirect('/leaderboard');

        $this->assertSame('g-222', $u->fresh()->google_id);
        $this->assertSame(1, User::count());
        $this->assertAuthenticatedAs($u);
    }

    public function test_unverified_google_email_does_not_take_over_an_account(): void
    {
        User::create(['name' => 'Tobi', 'email' => 'tobi@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'user']);
        $url = $this->get('/auth/google')->headers->get('Location');
        $this->fakeGoogle(['sub' => 'g-333', 'email' => 'tobi@example.com', 'email_verified' => false, 'name' => 'Imposter']);
        $this->get('/integrations/google/callback?code=abc&state=' . urlencode($this->stateFrom($url)))->assertRedirect('/login');
        $this->assertGuest();
        $this->assertNull(User::first()->google_id);
    }

    public function test_token_for_another_app_is_rejected(): void
    {
        $url = $this->get('/auth/google')->headers->get('Location');
        Http::fake(['oauth2.googleapis.com/token' => Http::response(['access_token' => 'x', 'id_token' => 'h.' . rtrim(strtr(base64_encode(json_encode(['sub' => 'g', 'email' => 'a@b.co', 'email_verified' => true, 'aud' => 'other'])), '+/', '-_'), '=') . '.s'])]);
        $this->get('/integrations/google/callback?code=abc&state=' . urlencode($this->stateFrom($url)))->assertRedirect('/login');
        $this->assertSame(0, User::count());
    }

    public function test_app_sign_in_hands_over_a_token_once_via_the_nonce(): void
    {
        $start = $this->postJson('/api/v1/auth/google/start')->assertOk();
        $nonce = $start->json('nonce');
        $this->postJson('/api/v1/auth/google/poll', ['nonce' => $nonce])->assertStatus(202);

        $this->fakeGoogle(['sub' => 'g-444', 'email' => 'kemi@gmail.com', 'email_verified' => true, 'name' => 'Kemi']);
        $this->get('/integrations/google/callback?code=abc&state=' . urlencode($this->stateFrom($start->json('url'))))
            ->assertOk()->assertSee('signed in', false);
        $this->assertGuest('web');

        $poll = $this->postJson('/api/v1/auth/google/poll', ['nonce' => $nonce])->assertOk()
            ->assertJsonPath('user.email', 'kemi@gmail.com')->assertJsonPath('needs_onboarding', true);
        $token = $poll->json('token');
        $this->assertNotEmpty($token);
        $this->postJson('/api/v1/auth/google/poll', ['nonce' => $nonce])->assertStatus(410);

        $this->app['auth']->forgetGuards();
        $this->withToken($token)->postJson('/api/v1/me/welcome', ['birth_day' => 1, 'birth_month' => 9])->assertOk();
        $this->withToken($token)->postJson('/api/v1/me/onboarded')->assertOk();
        $this->assertNotNull(User::where('email', 'kemi@gmail.com')->first()->onboarded_at);
    }

    public function test_content_flags_google_login(): void
    {
        $this->getJson('/api/v1/content')->assertJsonPath('features.google_login', true);
        config(['services.google.client_id' => null]);
        $this->getJson('/api/v1/content')->assertJsonPath('features.google_login', false);
    }
}
