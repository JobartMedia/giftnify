<?php

namespace App\Mail;

use Illuminate\Support\Facades\Http;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;
use Symfony\Component\Mime\MessageConverter;

/**
 * Sends Laravel mail through Brevo's API (POST https://api.brevo.com/v3/smtp/email),
 * so nothing extra has to be installed with Composer.
 */
class BrevoTransport extends AbstractTransport
{
    public function __construct(private string $apiKey)
    {
        parent::__construct();
    }

    protected function doSend(SentMessage $message): void
    {
        $email = MessageConverter::toEmail($message->getOriginalMessage());
        $addr = fn (Address $a) => array_filter(['email' => $a->getAddress(), 'name' => $a->getName() ?: null]);
        $from = $email->getFrom()[0] ?? null;

        $payload = array_filter([
            'sender' => $from ? $addr($from) : null,
            'to' => array_map($addr, $email->getTo()),
            'cc' => array_map($addr, $email->getCc()) ?: null,
            'bcc' => array_map($addr, $email->getBcc()) ?: null,
            'replyTo' => ($r = $email->getReplyTo()[0] ?? null) ? $addr($r) : null,
            'subject' => $email->getSubject() ?: '(no subject)',
            'htmlContent' => $email->getHtmlBody() ? (string)$email->getHtmlBody() : null,
            'textContent' => $email->getTextBody() ? (string)$email->getTextBody() : null,
            'attachment' => array_map(fn ($a) => ['name' => $a->getFilename() ?: 'file', 'content' => base64_encode($a->getBody())], $email->getAttachments()) ?: null,
        ], fn ($v) => $v !== null);
        if (!isset($payload['htmlContent']) && !isset($payload['textContent'])) $payload['textContent'] = ' ';

        $res = Http::withHeaders(['api-key' => $this->apiKey])->acceptJson()->timeout(20)
            ->post('https://api.brevo.com/v3/smtp/email', $payload);
        if (!$res->successful()) {
            throw new TransportException('Brevo refused the email: ' . mb_substr((string)($res->json('message') ?? $res->body()), 0, 200));
        }
        $message->setMessageId((string)($res->json('messageId') ?? $message->getMessageId()));
    }

    public function __toString(): string
    {
        return 'brevo';
    }
}
