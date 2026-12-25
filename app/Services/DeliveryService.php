<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/**
 * Validation, and the actual sending, for every channel a gift can travel by.
 * Channels are offered to senders only when they are really configured.
 */
class DeliveryService
{
    public static function normalizePhone(string $phone): string
    {
        return preg_replace('/[\s().-]/', '', $phone);
    }

    /** Channels a sender can pick right now. Link always works. */
    public static function availableChannels(): array
    {
        $channels = [];
        if (self::whatsAppReady()) $channels[] = 'WhatsApp';
        if (self::termiiReady() || BrevoSettings::smsReady()) $channels[] = 'SMS';
        if (config('services.email_delivery')) $channels[] = 'Email';
        $channels[] = 'Link';
        return $channels;
    }

    /** Giftnify's WhatsApp number (Meta Cloud API, template approved) or a Termii WhatsApp device. */
    public static function whatsAppReady(): bool
    {
        return (WhatsAppCloud::ready() && WhatsAppCloud::approved('giftnify_gift_arrived'))
            || (self::termiiReady() && config('services.termii.whatsapp_device'));
    }

    /**
     * A gift message on WhatsApp: through Giftnify's own number (approved
     * template) when connected, else Termii's plain text. $template/$params/$path
     * are for the Cloud API; $text for Termii.
     */
    public static function sendWhatsApp(string $to, string $template, array $params, string $path, string $text, ?string $giftToken = null): void
    {
        if (WhatsAppCloud::ready() && WhatsAppCloud::approved($template)) {
            $id = WhatsAppCloud::sendTemplate($to, $template, $params, $path);
            // Meta reports delivery failures later by webhook, keyed by this id.
            if ($giftToken) \Illuminate\Support\Facades\Cache::put('wa-msg:' . $id, $giftToken, now()->addDays(3));
            return;
        }
        self::sendText('WhatsApp', $to, $text);
    }

    public static function termiiReady(): bool
    {
        return !empty(config('services.termii.key'));
    }

    public static function validate(string $channel, ?string $contact): ?string
    {
        $contact = trim((string)$contact);

        if (!in_array($channel, self::availableChannels(), true)) {
            return "{$channel} delivery isn't available yet. Choose another way to send it.";
        }

        if ($channel === 'Link') {
            return null;
        }

        if ($channel === 'Email') {
            if (empty($contact)) {
                return "Add the recipient's email address.";
            }
            if (!filter_var($contact, FILTER_VALIDATE_EMAIL) || strlen($contact) > 254) {
                return 'Enter a valid email, like name@example.com.';
            }
            return null;
        }

        if ($channel === 'WhatsApp' || $channel === 'SMS') {
            if (empty($contact)) {
                return "Add the recipient's phone number for {$channel}.";
            }
            $clean = self::internationalPhone($contact);
            if (!preg_match('/^\+[1-9]\d{7,14}$/', $clean)) {
                return 'Use the full number with country code, like +234 803 555 0142.';
            }
            return null;
        }

        return 'Choose how to deliver the gift.';
    }

    public static function normalizeContact(string $channel, ?string $contact): ?string
    {
        $contact = trim((string)$contact);
        if ($channel === 'Link') {
            return $contact ?: null;
        }
        if ($channel === 'Email') {
            return strtolower($contact);
        }
        return self::internationalPhone($contact);
    }

    /** "0803 555 0142" → "+2348035550142" (Nigerian local numbers); others unchanged. */
    public static function internationalPhone(string $phone): string
    {
        $p = self::normalizePhone($phone);
        if (preg_match('/^0[789][01]\d{8}$/', $p)) return '+234' . substr($p, 1);
        if (preg_match('/^234\d{10}$/', $p)) return '+' . $p;
        return $p;
    }

    /** Masks a phone or email for display: ••••0142 / t•••@gmail.com */
    public static function mask(?string $contact): string
    {
        $c = (string)$contact;
        if (str_contains($c, '@')) {
            [$u, $d] = explode('@', $c, 2);
            return mb_substr($u, 0, 1) . '•••@' . $d;
        }
        return '••••' . substr($c, -4);
    }

    /**
     * Sends a short text by SMS or WhatsApp through Termii.
     * Throws on failure so queued jobs retry.
     */
    public static function sendText(string $channel, string $to, string $message): void
    {
        if ($channel === 'SMS' && !self::termiiReady() && BrevoSettings::smsReady()) {
            BrevoSettings::sendSms($to, $message);
            return;
        }
        if (!self::termiiReady() || ($channel === 'WhatsApp' && !config('services.termii.whatsapp_device'))) {
            throw new \RuntimeException('SMS/WhatsApp provider is not configured.');
        }

        $isWhatsApp = $channel === 'WhatsApp';
        $response = Http::timeout(15)->post(config('services.termii.base_url') . '/api/sms/send', [
            'api_key' => config('services.termii.key'),
            'to' => ltrim(self::normalizePhone($to), '+'),
            'from' => $isWhatsApp ? config('services.termii.whatsapp_device') : config('services.termii.sender_id'),
            'sms' => $message,
            'type' => 'plain',
            'channel' => $isWhatsApp ? 'whatsapp' : 'dnd', // dnd = transactional route
        ]);

        if (!$response->successful() || ($response->json('code') && $response->json('code') !== 'ok')) {
            Log::warning('Termii send failed', ['status' => $response->status(), 'body' => mb_substr($response->body(), 0, 300)]);
            throw new \RuntimeException('Message provider rejected the message.');
        }
    }

    /**
     * Sends an HTML email using the app's mailer. Every email carries an
     * unsubscribe link (and one-click List-Unsubscribe headers); addresses on
     * the do-not-email list are skipped, except $essential emails such as a
     * code the person has just asked for.
     */
    public static function sendEmail(string $to, string $subject, string $view, array $data, bool $essential = false): void
    {
        if (!config('services.email_delivery')) {
            throw new \RuntimeException('Email provider is not configured.');
        }
        $to = trim($to);
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
            Log::info('Email skipped: invalid address');
            return;
        }
        if (!$essential && EmailSuppression::isSuppressed($to)) {
            Log::info('Email skipped: address is on the do-not-email list');
            return;
        }
        $unsubscribe = EmailSuppression::unsubscribeUrl($to);
        $data['unsubscribeUrl'] = $unsubscribe;
        Mail::send(['html' => $view], $data, function ($m) use ($to, $subject, $unsubscribe) {
            $m->to($to)->subject($subject);
            $headers = $m->getSymfonyMessage()->getHeaders();
            $headers->addTextHeader('List-Unsubscribe', '<' . $unsubscribe . '>');
            $headers->addTextHeader('List-Unsubscribe-Post', 'List-Unsubscribe=One-Click');
        });
    }
}
