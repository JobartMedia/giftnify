<?php

namespace Tests\Feature;

use App\Services\DeliveryService;
use App\Services\EmailSuppression;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class EmailSuppressionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.email_delivery' => true, 'mail.default' => 'array']);
    }

    private function sentCount(): int
    {
        return app('mailer')->getSymfonyTransport()->messages()->count();
    }

    public function test_every_email_has_an_unsubscribe_link_and_one_click_header(): void
    {
        DeliveryService::sendEmail('ada@example.com', 'Hi', 'emails.notice', ['line' => 'Hello', 'link' => url('/'), 'cta' => 'Open']);
        $msg = app('mailer')->getSymfonyTransport()->messages()->first()->getOriginalMessage();
        $this->assertStringContainsString('/email/unsubscribe/', $msg->getHtmlBody());
        $this->assertStringContainsString('One-Click', $msg->getHeaders()->get('List-Unsubscribe-Post')->getBodyAsString());
    }

    public function test_unsubscribe_link_confirms_then_stops_emails_but_not_codes(): void
    {
        $url = EmailSuppression::unsubscribeUrl('Ada@Example.com');
        $this->get($url)->assertOk()->assertSee('Stop Giftnify emails?');
        $this->assertFalse(EmailSuppression::isSuppressed('ada@example.com')); // opening the link alone does nothing
        $this->post($url)->assertOk()->assertSee("You're unsubscribed", false);
        $this->assertTrue(EmailSuppression::isSuppressed('ada@example.com'));

        DeliveryService::sendEmail('ada@example.com', 'Hi', 'emails.notice', ['line' => 'x', 'link' => url('/'), 'cta' => 'Open']);
        $this->assertSame(0, $this->sentCount());
        DeliveryService::sendEmail('ada@example.com', 'Your code', 'emails.code', ['code' => '123456'], essential: true);
        $this->assertSame(1, $this->sentCount());

        $this->post($url, ['resubscribe' => 1])->assertOk();
        $this->assertFalse(EmailSuppression::isSuppressed('ada@example.com'));
    }

    public function test_tampered_links_are_refused_and_one_click_works(): void
    {
        $url = EmailSuppression::unsubscribeUrl('ada@example.com');
        $this->get(str_replace('signature=', 'signature=x', $url))->assertForbidden();
        $this->post($url, ['List-Unsubscribe' => 'One-Click'])->assertOk();
        $this->assertTrue(EmailSuppression::isSuppressed('ada@example.com'));
    }

    public function test_brevo_webhook_suppresses_bounces_and_complaints(): void
    {
        $this->postJson('/webhook/brevo/wrong-token', ['event' => 'hard_bounce', 'email' => 'a@b.com'])->assertNotFound();
        $this->postJson(EmailSuppression::webhookUrl(), ['event' => 'hard_bounce', 'email' => 'gone@example.com'])->assertJson(['suppressed' => 1]);
        $this->postJson(EmailSuppression::webhookUrl(), ['event' => 'spam', 'email' => 'angry@example.com'])->assertJson(['suppressed' => 1]);
        $this->postJson(EmailSuppression::webhookUrl(), ['event' => 'delivered', 'email' => 'fine@example.com'])->assertJson(['suppressed' => 0]);
        $this->assertTrue(EmailSuppression::isSuppressed('gone@example.com'));
        $this->assertTrue(EmailSuppression::isSuppressed('angry@example.com'));
        $this->assertFalse(EmailSuppression::isSuppressed('fine@example.com'));
    }

    public function test_invalid_addresses_are_skipped(): void
    {
        DeliveryService::sendEmail('not-an-email', 'Hi', 'emails.notice', ['line' => 'x', 'link' => url('/'), 'cta' => 'Open']);
        $this->assertSame(0, $this->sentCount());
    }
}
