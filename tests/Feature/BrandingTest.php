<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class BrandingTest extends TestCase
{
    use RefreshDatabase;

    public function test_404_is_branded_with_reasons_and_a_way_home(): void
    {
        $this->get('/no-such-page')->assertNotFound()->assertSee('This page wandered off')->assertSee('Take me home')->assertSee('Taking you home in', false);
        $this->get('/w/nobody_here')->assertNotFound()->assertSee("This whisper link isn&#039;t here", false)->assertSee('changed their username');
        $this->get('/@nobody_here')->assertNotFound()->assertSee('gift link');
    }

    public function test_in_site_navigation_to_a_missing_page_loads_the_full_error_page(): void
    {
        $this->get('/no-such-page', ['X-Inertia' => 'true'])->assertStatus(409)->assertHeader('X-Inertia-Location');
    }

    public function test_emails_carry_the_logo_and_password_resets_are_branded(): void
    {
        config(['services.email_delivery' => true, 'mail.default' => 'array']);
        User::create(['name' => 'Ada Obi', 'email' => 'ada@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'user']);
        Password::sendResetLink(['email' => 'ada@example.com']);
        $msg = app('mailer')->getSymfonyTransport()->messages()->first()->getOriginalMessage();
        $this->assertSame('Reset your Giftnify password', $msg->getSubject());
        $html = $msg->getHtmlBody();
        $this->assertStringContainsString('/images/email/giftnify-logo.png', $html);
        $this->assertStringContainsString('/reset-password/', $html);
        $this->assertStringContainsString('Hi Ada', $html);
    }
}
