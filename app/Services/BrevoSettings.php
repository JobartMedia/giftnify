<?php

namespace App\Services;

use App\Models\CmsSetting;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

/**
 * Brevo (email and SMS), set in Admin → Brevo. The API key is stored encrypted.
 * When connected, all Giftnify emails go through Brevo, gifts can be delivered
 * to the receiver's email, and (optionally) by SMS.
 */
class BrevoSettings
{
    public const SETTING = 'brevo_settings';

    public static function raw(): array
    {
        try { return (array)(CmsSetting::get(self::SETTING, []) ?? []); } catch (\Throwable) { return []; }
    }

    public static function key(): ?string
    {
        $s = self::raw();
        if (empty($s['api_key'])) return null;
        try { return Crypt::decryptString($s['api_key']); } catch (\Throwable) { return null; }
    }

    public static function emailReady(): bool
    {
        $s = self::raw();
        return (bool)($s['enabled'] ?? true) && self::key() && !empty($s['sender_email']);
    }

    public static function smsReady(): bool
    {
        $s = self::raw();
        return (bool)($s['enabled'] ?? true) && (bool)($s['sms_enabled'] ?? false) && self::key() && !empty($s['sms_sender']);
    }

    /** Runs at boot: point Laravel's mailer at Brevo. */
    public static function apply(): void
    {
        if (!self::emailReady()) return;
        $s = self::raw();
        config([
            'mail.mailers.brevo' => ['transport' => 'brevo'],
            'mail.default' => 'brevo',
            'mail.from.address' => $s['sender_email'],
            'mail.from.name' => $s['sender_name'] ?: 'Giftnify',
            'services.email_delivery' => true,
        ]);
    }

    public static function status(): array
    {
        $s = self::raw();
        $key = self::key();
        return [
            'key_set' => (bool)$key,
            'key_ending' => $key ? substr($key, -4) : null,
            'sender_email' => $s['sender_email'] ?? '',
            'sender_name' => $s['sender_name'] ?? 'Giftnify',
            'enabled' => (bool)($s['enabled'] ?? true),
            'sms_enabled' => (bool)($s['sms_enabled'] ?? false),
            'sms_sender' => $s['sms_sender'] ?? 'Giftnify',
            'email_ready' => self::emailReady(),
            'sms_ready' => self::smsReady(),
            'account' => $s['account'] ?? null,
            'webhook_url' => EmailSuppression::webhookUrl(),
            'suppressed' => EmailSuppression::count(),
        ];
    }

    /** @return array<string, string> errors */
    public static function save(array $in): array
    {
        $s = self::raw();
        $key = trim(preg_replace('/^Bearer\s+/i', '', trim((string)($in['api_key'] ?? ''))), " \t\n\r\0\x0B\"'");
        if ($key !== '') {
            if (preg_match('/\s/', $key) || strlen($key) < 20) return ['api_key' => 'That key looks cut short. Copy the whole API key from Brevo → SMTP & API → API keys.'];
            if (str_starts_with($key, 'xsmtpsib-')) return ['api_key' => 'That is an SMTP key. Giftnify needs an API key (it starts with "xkeysib-"): Brevo → SMTP & API → API keys.'];
            $s['api_key'] = Crypt::encryptString($key);
            unset($s['account']);
        }
        if (!empty($in['clear_key'])) { unset($s['api_key'], $s['account']); }
        $email = strtolower(trim((string)($in['sender_email'] ?? $s['sender_email'] ?? '')));
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) return ['sender_email' => 'Enter the sender email you verified in Brevo, like hello@giftnify.app.'];
        $s['sender_email'] = $email;
        $s['sender_name'] = mb_substr(trim((string)($in['sender_name'] ?? $s['sender_name'] ?? 'Giftnify')), 0, 60) ?: 'Giftnify';
        $s['enabled'] = (bool)($in['enabled'] ?? true);
        $s['sms_enabled'] = (bool)($in['sms_enabled'] ?? false);
        $sms = trim((string)($in['sms_sender'] ?? $s['sms_sender'] ?? 'Giftnify'));
        if ($s['sms_enabled'] && !preg_match('/^(?:[A-Za-z0-9]{1,11}|\d{1,15})$/', $sms)) return ['sms_sender' => 'SMS sender: up to 11 letters/numbers with no spaces (e.g. Giftnify), or a phone number.'];
        $s['sms_sender'] = $sms;
        CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => $s]);
        return [];
    }

    /** Checks the key with Brevo and remembers the account email and plan. */
    public static function check(): array
    {
        $key = self::key();
        if (!$key) return ['ok' => false, 'message' => 'Add your Brevo API key first.'];
        try {
            $res = Http::withHeaders(['api-key' => $key])->acceptJson()->timeout(15)->get('https://api.brevo.com/v3/account');
        } catch (\Throwable) {
            return ['ok' => false, 'message' => "Couldn't reach Brevo. Check the internet connection."];
        }
        if (in_array($res->status(), [401, 403], true)) return ['ok' => false, 'message' => 'Brevo refused this API key. Create a new one in Brevo → SMTP & API → API keys.'];
        if (!$res->successful()) return ['ok' => false, 'message' => 'Brevo did not answer properly (' . $res->status() . '). Try again.'];
        $sms = collect((array)$res->json('plan', []))->firstWhere('type', 'sms');
        $account = ['email' => $res->json('email'), 'company' => $res->json('companyName'), 'sms_credits' => $sms['credits'] ?? null];
        $s = self::raw(); $s['account'] = $account;
        CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => $s]);
        return ['ok' => true, 'account' => $account];
    }

    /** Sends a transactional SMS. Throws on failure so queued jobs retry. */
    public static function sendSms(string $to, string $message): void
    {
        $res = Http::withHeaders(['api-key' => (string)self::key()])->acceptJson()->timeout(15)
            ->post('https://api.brevo.com/v3/transactionalSMS/send', [
                'sender' => self::raw()['sms_sender'] ?? 'Giftnify',
                'recipient' => ltrim(DeliveryService::normalizePhone($to), '+'),
                'content' => $message,
                'tag' => 'gift',
            ]);
        if (!$res->successful()) {
            \Illuminate\Support\Facades\Log::warning('Brevo SMS failed', ['status' => $res->status(), 'body' => mb_substr($res->body(), 0, 300)]);
            throw new \RuntimeException('Brevo rejected the SMS.');
        }
    }
}
