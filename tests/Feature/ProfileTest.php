<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $email, string $name): User
    {
        return User::create(['name' => $name, 'email' => $email, 'password' => Hash::make('a-long-password'), 'role' => 'user']);
    }

    public function test_new_accounts_get_a_username_and_a_live_gift_link(): void
    {
        $u = $this->user('ada@example.com', 'Ada Obi');
        $this->assertSame('adaobi', $u->fresh()->username);
        $this->assertTrue((bool)$u->fresh()->creator_enabled);
        $this->assertSame('adaobi' !== $this->user('ada2@example.com', 'Ada Obi')->fresh()->username, true);
    }

    public function test_choose_a_unique_username_and_edit_profile(): void
    {
        $ada = $this->user('ada@example.com', 'Ada Obi');
        $this->user('tobi@example.com', 'Tobi Ade');

        $this->actingAs($ada)->getJson('/username/check?username=tobiade')->assertJson(['ok' => false]);
        $this->actingAs($ada)->getJson('/username/check?username=inbox')->assertJson(['ok' => false]);
        $this->actingAs($ada)->getJson('/username/check?username=ada_creates')->assertJson(['ok' => true]);

        $this->actingAs($ada)->postJson('/profile', ['username' => 'TobiAde'])->assertStatus(422);
        $this->actingAs($ada)->postJson('/profile', ['name' => 'Ada O.', 'username' => 'Ada_Creates', 'bio' => 'I bake.', 'phone' => '+2348030000000'])
            ->assertOk()->assertJsonPath('profile.username', 'ada_creates')->assertJsonPath('profile.bio', 'I bake.');
        $this->get('/w/ada_creates')->assertOk();
        $this->get('/profile')->assertOk();

        // The app uses the same endpoints under /api/v1.
        $this->actingAs($ada, 'sanctum')->getJson('/api/v1/me/profile')->assertOk()->assertJsonPath('profile.username', 'ada_creates');
    }

    public function test_search_people_to_gift_by_username(): void
    {
        $ada = $this->user('ada@example.com', 'Ada Obi');
        $this->user('tobi@example.com', 'Tobi Ade');
        $off = $this->user('hidden@example.com', 'Tobi Hidden');
        $off->forceFill(['creator_enabled' => false])->save();

        $people = $this->actingAs($ada)->getJson('/people/search?q=@tobi')->assertOk()->json('people');
        $this->assertSame(['tobiade'], array_column($people, 'username'));
        $this->assertStringNotContainsString('tobi@example.com', json_encode($people));
        $this->get('/create?creator=tobiade')->assertOk();
    }
}
