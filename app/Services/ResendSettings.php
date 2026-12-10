<?php

namespace App\Services;

use App\Models\CmsSetting;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

/**
 * Resend (email), set in Admin → Resend email. The API key and webhook secret
 * are stored encrypted. When on, every Giftnify email goes through Resend,
 * ahead of Brevo and the server's own mail.
 */
class ResendSettings
{
    public const SETTING = 'resend_settings';
    private const API = 'https://api.resend.com';

    public static function raw(): array
    {
        try { return (array)(CmsSetting::get(self::SETTING, []) ?? []); } catch (\Throwable) { return []; }
    }

    private static function secret(string $field): ?string
    {
        $s = self::raw();
        if (empty($s[$field])) return null;
        try { return Crypt::decryptString($s[$field]); } catch (\Throwable) { return null; }
    }

    public static function key(): ?string { return self::secret('api_key'); }
    public static function webhookSecret(): ?string { return self::secret('webhook_secret'); }

    public static function emailReady(): bool
    {
        $s = self::raw();
        return (bool)($s['enabled'] ?? true) && self::key() && !empty($s['sender_email']);
    }

    /** Runs at boot (after Brevo): point Laravel's mailer at Resend. */
    public static function apply(): void
    {
        if (!self::emailReady()) return;
        $s = self::raw();
        config([
            'mail.mailers.resend_api' => ['transport' => 'resend_api'],
            'mail.default' => 'resend_api',
            'mail.from.address' => $s['sender_email'],
            'mail.from.name' => $s['sender_name'] ?: 'Giftnify',
            'services.email_delivery' => true,
        ]);
    }

    public static function senderDomain(): string
    {
        $e = (string)(self::raw()['sender_email'] ?? '');
        return $e !== '' && str_contains($e, '@') ? strtolower(substr(strrchr($e, '@'), 1)) : (string)parse_url((string)config('app.url'), PHP_URL_HOST);
    }

    public static function status(): array
    {
        $s = self::raw();
        $key = self::key();
        return [
            'key_set' => (bool)$key,
            'key_ending' => $key ? substr($key, -4) : null,
            'sender_email' => $s['sender_email'] ?? 'hello@' . self::senderDomain(),
            'sender_name' => $s['sender_name'] ?? 'Giftnify',
            'enabled' => (bool)($s['enabled'] ?? true),
            'email_ready' => self::emailReady(),
            'domain' => $s['domain'] ?? null,
            'restricted' => (bool)($s['restricted'] ?? false),
            'webhook_url' => url('/webhook/resend'),
            'webhook_secret_set' => (bool)self::webhookSecret(),
            'suppressed' => EmailSuppression::count(),
            'mailer' => (string)config('mail.default'),
        ];
    }

    /** @return array<string, string> errors */
    public static function save(array $in): array
    {
        $s = self::raw();
        $clean = fn ($v) => trim(preg_replace('/^Bearer\s+/i', '', trim((string)$v)), " \t\n\r\0\x0B\"'");
        $key = $clean($in['api_key'] ?? '');
        if ($key !== '') {
            if (!str_starts_with($key, 're_') || preg_match('/\s/', $key) || strlen($key) < 20) return ['api_key' => 'That doesn\'t look like a Resend API key. It starts with "re_": Resend → API Keys → Create API key.'];
            $s['api_key'] = Crypt::encryptString($key);
            unset($s['domain'], $s['restricted']);
        }
        if (!empty($in['clear_key'])) unset($s['api_key'], $s['domain'], $s['restricted']);
        $secret = $clean($in['webhook_secret'] ?? '');
        if ($secret !== '') {
            if (!str_starts_with($secret, 'whsec_')) return ['webhook_secret' => 'The signing secret starts with "whsec_" (Resend → Webhooks → your webhook).'];
            $s['webhook_secret'] = Crypt::encryptString($secret);
        }
        $email = strtolower(trim((string)($in['sender_email'] ?? $s['sender_email'] ?? '')));
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) return ['sender_email' => 'Enter the address emails come from, like hello@giftnify.app.'];
        $s['sender_email'] = $email;
        $s['sender_name'] = mb_substr(trim((string)($in['sender_name'] ?? $s['sender_name'] ?? 'Giftnify')), 0, 60) ?: 'Giftnify';
        $s['enabled'] = (bool)($in['enabled'] ?? true);
        CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => $s]);
        return [];
    }

    private static function http()
    {
        return Http::withToken((string)self::key())->acceptJson()->timeout(15);
    }

    private static function remember(array $patch): void
    {
        $s = self::raw();
        CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => array_merge($s, $patch)]);
    }

    /**
     * Checks the key and the sender's domain in Resend. A "sending access" key
     * can't read domains; that's fine, it can still send.
     */
    public static function check(): array
    {
        if (!self::key()) return ['ok' => false, 'message' => 'Add your Resend API key first.'];
        try { $res = self::http()->get(self::API . '/domains'); } catch (\Throwable) {
            return ['ok' => false, 'message' => "Couldn't reach Resend. Check the internet connection."];
        }
        if ($res->status() === 401 && $res->json('name') === 'restricted_api_key') {
            self::remember(['restricted' => true]);
            return ['ok' => true, 'restricted' => true, 'domain' => self::raw()['domain'] ?? null];
        }
        if (in_array($res->status(), [401, 403], true)) return ['ok' => false, 'message' => 'Resend refused this API key. Create a new one in Resend → API Keys.'];
        if (!$res->successful()) return ['ok' => false, 'message' => 'Resend did not answer properly (' . $res->status() . '). Try again.'];
        $want = self::senderDomain();
        $d = collect((array)$res->json('data', []))->first(fn ($x) => strtolower((string)($x['name'] ?? '')) === $want);
        $domain = $d ? self::domainDetails((string)$d['id']) ?? ['id' => $d['id'], 'name' => $d['name'], 'status' => $d['status'] ?? 'unknown', 'records' => []] : null;
        self::remember(['restricted' => false, 'domain' => $domain]);
        return ['ok' => true, 'restricted' => false, 'domain' => $domain];
    }

    private static function domainDetails(string $id): ?array
    {
        $r = self::http()->get(self::API . '/domains/' . $id);
        if (!$r->successful()) return null;
        return [
            'id' => $r->json('id'), 'name' => $r->json('name'), 'status' => $r->json('status'),
            'records' => array_map(fn ($x) => array_intersect_key((array)$x, array_flip(['record', 'name', 'type', 'value', 'priority', 'status', 'ttl'])), (array)$r->json('records', [])),
        ];
    }

    /** Adds the sender's domain to Resend (if missing) and asks Resend to check its DNS records. */
    public static function setupDomain(): array
    {
        $c = self::check();
        if (!$c['ok']) return $c;
        if ($c['restricted']) return ['ok' => false, 'message' => 'This key can only send. To set up the domain here, use a "Full access" key, or add the domain in Resend → Domains.'];
        $domain = $c['domain'];
        if (!$domain) {
            $r = self::http()->post(self::API . '/domains', ['name' => self::senderDomain()]);
            if (!$r->successful()) return ['ok' => false, 'message' => 'Resend: ' . mb_substr((string)($r->json('message') ?? $r->body()), 0, 200)];
            $domain = self::domainDetails((string)$r->json('id'));
        }
        if ($domain && ($domain['status'] ?? '') !== 'verified') {
            self::http()->post(self::API . '/domains/' . $domain['id'] . '/verify');
            $domain = self::domainDetails((string)$domain['id']) ?? $domain;
        }
        self::remember(['domain' => $domain]);
        return ['ok' => true, 'domain' => $domain];
    }

    /**
     * Resend webhooks are signed the Svix way: base64 HMAC-SHA256 of
     * "{id}.{timestamp}.{body}" with the base64 part of the whsec_ secret.
     */
    public static function verifyWebhook(string $id, string $timestamp, string $signatures, string $body): bool
    {
        $secret = self::webhookSecret();
        if (!$secret || $id === '' || !ctype_digit($timestamp) || abs(time() - (int)$timestamp) > 300) return false;
        $key = base64_decode(substr($secret, strlen('whsec_')), true);
        if ($key === false) return false;
        $expected = base64_encode(hash_hmac('sha256', "{$id}.{$timestamp}.{$body}", $key, true));
        foreach (preg_split('/\s+/', trim($signatures)) as $sig) {
            [$ver, $val] = array_pad(explode(',', $sig, 2), 2, '');
            if ($ver === 'v1' && hash_equals($expected, $val)) return true;
        }
        return false;
    }
}
