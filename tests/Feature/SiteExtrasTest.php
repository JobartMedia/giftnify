<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\SiteContent;
use App\Support\Zodiac;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SiteExtrasTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'admin']);
    }

    public function test_zodiac_from_birthday_shows_on_profiles(): void
    {
        $this->assertSame('Libra', Zodiac::for(15, 10)['sign']);
        $this->assertSame('Capricorn', Zodiac::for(1, 1)['sign']);
        $this->assertSame('Capricorn', Zodiac::for(25, 12)['sign']);
        $this->assertSame('Pisces', Zodiac::for(29, 2)['sign']);
        $this->assertNull(Zodiac::for(31, 2));

        $u = User::create(['name' => 'Ada Obi', 'email' => 'ada@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'user']);
        $u->forceFill(['birth_day' => 15, 'birth_month' => 10])->save();
        $this->actingAs($u)->getJson('/api/v1/me')->assertJsonPath('zodiac.sign', 'Libra');
        $this->get('/@' . $u->fresh()->username)->assertOk()->assertSee('Libra');

        $u->forceFill(['birthday_visible' => false])->save();
        $this->get('/@' . $u->fresh()->username)->assertOk()->assertDontSee('Libra');
    }

    public function test_admin_sets_social_links_from_handles(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin)->post('/admin/content/socials', ['socials' => ['instagram' => '@giftnify', 'whatsapp' => '+234 801 234 5678', 'x' => 'https://x.com/giftnify', 'tiktok' => '']])->assertSessionHasNoErrors();
        $this->assertSame([
            'instagram' => 'https://instagram.com/giftnify', 'x' => 'https://x.com/giftnify', 'whatsapp' => 'https://wa.me/2348012345678',
        ], SiteContent::socials());
        $this->getJson('/api/v1/content')->assertJsonPath('socials.instagram', 'https://instagram.com/giftnify');
        $this->actingAs($admin)->post('/admin/content/socials', ['socials' => ['facebook' => 'http://not secure']])->assertSessionHasErrors('socials.facebook');
    }

    public function test_notification_sounds_default_and_upload(): void
    {
        $this->assertSame('/sounds/whisper.mp3', SiteContent::sounds()['whisper']);
        Storage::fake('public');
        $admin = User::create(['name' => 'Boss', 'email' => 'boss@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'admin']);
        $file = UploadedFile::fake()->createWithContent('you-got-a-whisper.mp3', random_bytes(2000))->mimeType('audio/mpeg');
        $this->actingAs($admin)->post('/admin/content/sound', ['kind' => 'whisper', 'sound' => $file])->assertSessionHasNoErrors();
        $this->assertStringContainsString('site/sounds/whisper-', SiteContent::sounds()['whisper']);
        $this->actingAs($admin)->delete('/admin/content/sound/whisper');
        $this->assertSame('/sounds/whisper.mp3', SiteContent::sounds()['whisper']);
    }
}
