<?php

namespace App\Mail;

use Illuminate\Support\Facades\Http;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\MessageConverter;

/**
 * Sends Laravel mail through Resend's API (POST https://api.resend.com/emails),
 * so nothing extra has to be installed with Composer.
 */
class ResendTransport extends AbstractTransport
{
    /** Headers Resend builds itself; everything else (e.g. List-Unsubscribe) is passed on. */
    private const OWN_HEADERS = ['from', 'to', 'cc', 'bcc', 'reply-to', 'subject', 'content-type', 'mime-version', 'date', 'message-id', 'content-transfer-encoding', 'sender', 'return-path'];

    public function __construct(private string $apiKey)
    {
        parent::__construct();
    }

    protected function doSend(SentMessage $message): void
    {
        $email = MessageConverter::toEmail($message->getOriginalMessage());
        $fmt = fn (Address $a) => $a->getName() ? sprintf('%s <%s>', str_replace(['"', '<', '>'], '', $a->getName()), $a->getAddress()) : $a->getAddress();
        $list = fn (array $as) => array_values(array_map($fmt, $as));

        $headers = [];
        foreach ($email->getHeaders()->all() as $h) {
            if (!in_array(strtolower($h->getName()), self::OWN_HEADERS, true)) $headers[$h->getName()] = $h->getBodyAsString();
        }

        $payload = array_filter([
            'from' => ($f = $email->getFrom()[0] ?? null) ? $fmt($f) : null,
            'to' => $list($email->getTo()),
            'cc' => $list($email->getCc()) ?: null,
            'bcc' => $list($email->getBcc()) ?: null,
            'reply_to' => $list($email->getReplyTo()) ?: null,
            'subject' => $email->getSubject() ?: '(no subject)',
            'html' => $email->getHtmlBody() ? (string)$email->getHtmlBody() : null,
            'text' => $email->getTextBody() ? (string)$email->getTextBody() : null,
            'headers' => $headers ?: null,
            'attachments' => array_map(fn ($a) => ['filename' => $a->getFilename() ?: 'file', 'content' => base64_encode($a->getBody())], $email->getAttachments()) ?: null,
        ], fn ($v) => $v !== null);
        if (!isset($payload['html']) && !isset($payload['text'])) $payload['text'] = ' ';

        $res = Http::withToken($this->apiKey)->acceptJson()->timeout(20)->post('https://api.resend.com/emails', $payload);
        if (!$res->successful()) {
            throw new TransportException('Resend refused the email: ' . mb_substr((string)($res->json('message') ?? $res->body()), 0, 220));
        }
        $message->setMessageId((string)($res->json('id') ?? $message->getMessageId()));
    }

    public function __toString(): string
    {
        return 'resend';
    }
}
