<?php

namespace App\Services;

use App\Models\CmsSetting;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Giftnify's own WhatsApp number, through Meta's WhatsApp Cloud API
 * (Admin → WhatsApp). The access token and app secret are stored encrypted.
 *
 * Messages that Giftnify starts (a gift arrived, a whisper, a teaser, order
 * updates, sign-in codes) must use templates Meta has approved. "Create
 * templates" submits Giftnify's set to Meta in one click; each one is used as
 * soon as Meta approves it. Until then that message falls back to the other
 * channels (SMS via Termii/Brevo) or the sender shares the link.
 */
class WhatsAppCloud
{
    public const SETTING = 'whatsapp_cloud';
    public const GRAPH = 'https://graph.facebook.com/v23.0';
    public const LANG = 'en';

    /**
     * Giftnify's templates. {{n}} are filled per message; every one has a
     * "View" button that opens https://giftnify.app/{suffix}.
     */
    public const TEMPLATES = [
        'giftnify_gift_arrived' => [
            'category' => 'UTILITY',
            'body' => "Hi {{1}}, someone sent you a mystery gift on Giftnify 🎁\n\n{{2}}\n\nTap below to open it and find out who it is from.",
            'example' => ['Ada', 'It comes with a personal message.'],
            'button' => 'Open my gift',
            'example_url' => 'gift/abc123',
        ],
        'giftnify_whisper' => [
            'category' => 'UTILITY',
            'body' => "Hi {{1}}, someone sent you an anonymous {{2}} Whisper on Giftnify 🤫\n\nRead it, then try to guess who sent it.",
            'example' => ['Ada', 'Crush'],
            'button' => 'Read the whisper',
            'example_url' => 'gift/abc123',
        ],
        'giftnify_gift_teaser' => [
            'category' => 'UTILITY',
            'body' => "Hi {{1}}, something is coming… Someone scheduled a mystery gift for you on Giftnify. It unlocks {{2}}.",
            'example' => ['Ada', 'Sat 14 Feb, 9:00 AM'],
            'button' => 'See the countdown',
            'example_url' => 'gift/abc123',
        ],
        'giftnify_order_update' => [
            'category' => 'UTILITY',
            'body' => "Hi {{1}}, an update on your Giftnify gift: {{2}}",
            'example' => ['Ada', 'your red velvet cake is out for delivery.'],
            'button' => 'View details',
            'example_url' => 'gift/abc123',
        ],
    ];
    /** Meta's fixed-format sign-in code template (copy-code button). */
    public const CODE_TEMPLATE = 'giftnify_code';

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

    public static function token(): ?string { return self::secret('access_token'); }
    public static function appSecret(): ?string { return self::secret('app_secret'); }

    public static function ready(): bool
    {
        $s = self::raw();
        return (bool)($s['enabled'] ?? true) && self::token() && !empty($s['phone_number_id']);
    }

    /** Is this template approved by Meta (so we can send it)? */
    public static function approved(string $name): bool
    {
        return (self::raw()['templates'][$name] ?? null) === 'APPROVED';
    }

    /** The webhook's verify token: generated once, shown in Admin, pasted into Meta. */
    public static function verifyToken(): string
    {
        $s = self::raw();
        if (empty($s['verify_token'])) {
            $s['verify_token'] = 'gn_' . Str::lower(Str::random(32));
            CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => $s]);
        }
        return $s['verify_token'];
    }

    public static function status(): array
    {
        $s = self::raw();
        $token = self::token();
        $templates = [];
        foreach (array_merge(array_keys(self::TEMPLATES), [self::CODE_TEMPLATE]) as $name) {
            $templates[] = ['name' => $name, 'status' => $s['templates'][$name] ?? 'NOT_CREATED'];
        }
        return [
            'enabled' => (bool)($s['enabled'] ?? true),
            'ready' => self::ready(),
            'token_set' => (bool)$token,
            'token_ending' => $token ? substr($token, -4) : null,
            'app_secret_set' => (bool)self::appSecret(),
            'phone_number_id' => $s['phone_number_id'] ?? '',
            'waba_id' => $s['waba_id'] ?? '',
            'display_number' => $s['display_number'] ?? null,
            'verified_name' => $s['verified_name'] ?? null,
            'quality' => $s['quality'] ?? null,
            'webhook_url' => url('/webhook/whatsapp'),
            'verify_token' => self::verifyToken(),
            'templates' => $templates,
            'last_error' => $s['last_error'] ?? null,
        ];
    }

    /** @return array<string, string> errors */
    public static function save(array $in): array
    {
        $s = self::raw();
        $clean = fn ($v) => trim(preg_replace('/^Bearer\s+/i', '', trim((string)$v)), " \t\n\r\0\x0B\"'");
        $token = $clean($in['access_token'] ?? '');
        if ($token !== '') {
            if (preg_match('/\s/', $token) || strlen($token) < 40) return ['access_token' => "That doesn't look like a WhatsApp access token. Use a permanent System User token from Meta Business Settings."];
            $s['access_token'] = Crypt::encryptString($token);
        }
        if (!empty($in['clear_token'])) unset($s['access_token']);
        $secret = $clean($in['app_secret'] ?? '');
        if ($secret !== '') {
            if (!preg_match('/^[a-f0-9]{32}$/i', $secret)) return ['app_secret' => 'The App Secret is 32 letters and numbers (Meta app → App settings → Basic).'];
            $s['app_secret'] = Crypt::encryptString($secret);
        }
        foreach (['phone_number_id', 'waba_id'] as $f) {
            if (array_key_exists($f, $in)) {
                $v = preg_replace('/\D/', '', (string)$in[$f]);
                if ($v !== '' && strlen($v) < 8) return [$f => 'This is a long number from WhatsApp → API Setup in Meta.'];
                if (($s[$f] ?? '') !== $v) unset($s['display_number'], $s['verified_name'], $s['quality']);
                $s[$f] = $v;
            }
        }
        $s['enabled'] = (bool)($in['enabled'] ?? $s['enabled'] ?? true);
        CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => $s]);
        return [];
    }

    private static function remember(array $patch): void
    {
        CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => array_merge(self::raw(), $patch)]);
    }

    private static function http()
    {
        return Http::withToken((string)self::token())->acceptJson()->timeout(20);
    }

    /** Checks the token and number with Meta, and refreshes template statuses. */
    public static function check(): array
    {
        $s = self::raw();
        if (!self::token() || empty($s['phone_number_id'])) return ['ok' => false, 'message' => 'Add the access token and the Phone number ID first.'];
        try {
            $r = self::http()->get(self::GRAPH . '/' . $s['phone_number_id'], ['fields' => 'display_phone_number,verified_name,quality_rating,code_verification_status']);
        } catch (\Throwable) {
            return ['ok' => false, 'message' => "Couldn't reach Meta. Try again in a minute."];
        }
        if (!$r->successful()) {
            $msg = (string)($r->json('error.message') ?? 'Meta refused the request.');
            self::remember(['last_error' => mb_substr($msg, 0, 250)]);
            return ['ok' => false, 'message' => 'Meta says: ' . $msg];
        }
        self::remember([
            'display_number' => $r->json('display_phone_number'), 'verified_name' => $r->json('verified_name'),
            'quality' => $r->json('quality_rating'), 'last_error' => null,
        ]);
        self::syncTemplates();
        return ['ok' => true, 'message' => 'Connected: ' . $r->json('verified_name') . ' (' . $r->json('display_phone_number') . ').'];
    }

    /** Reads the template statuses from Meta (APPROVED / PENDING / REJECTED). */
    public static function syncTemplates(): void
    {
        $s = self::raw();
        if (empty($s['waba_id']) || !self::token()) return;
        try {
            $r = self::http()->get(self::GRAPH . '/' . $s['waba_id'] . '/message_templates', ['fields' => 'name,status,language', 'limit' => 200]);
        } catch (\Throwable) { return; }
        if (!$r->successful()) return;
        $map = [];
        foreach ((array)$r->json('data') as $t) {
            if (($t['language'] ?? '') === self::LANG && str_starts_with((string)($t['name'] ?? ''), 'giftnify_')) $map[$t['name']] = $t['status'];
        }
        self::remember(['templates' => $map]);
    }

    /** Submits Giftnify's templates to Meta for approval (skips ones that exist). */
    public static function createTemplates(): array
    {
        $s = self::raw();
        if (empty($s['waba_id'])) return ['ok' => false, 'message' => 'Add the WhatsApp Business Account ID first.'];
        self::syncTemplates();
        $have = self::raw()['templates'] ?? [];
        $base = rtrim((string)config('app.url'), '/') . '/';
        $made = 0; $errors = [];
        foreach (self::TEMPLATES as $name => $t) {
            if (isset($have[$name])) continue;
            $payload = [
                'name' => $name, 'language' => self::LANG, 'category' => $t['category'],
                'components' => [
                    ['type' => 'BODY', 'text' => $t['body'], 'example' => ['body_text' => [$t['example']]]],
                    ['type' => 'BUTTONS', 'buttons' => [['type' => 'URL', 'text' => $t['button'], 'url' => $base . '{{1}}', 'example' => [$base . $t['example_url']]]]],
                ],
            ];
            $made += self::submit($payload, $errors);
        }
        if (!isset($have[self::CODE_TEMPLATE])) {
            $made += self::submit([
                'name' => self::CODE_TEMPLATE, 'language' => self::LANG, 'category' => 'AUTHENTICATION',
                'components' => [
                    ['type' => 'BODY', 'add_security_recommendation' => true],
                    ['type' => 'FOOTER', 'code_expiration_minutes' => 10],
                    ['type' => 'BUTTONS', 'buttons' => [['type' => 'OTP', 'otp_type' => 'COPY_CODE', 'text' => 'Copy code']]],
                ],
            ], $errors);
        }
        self::syncTemplates();
        if ($errors) return ['ok' => $made > 0, 'message' => ($made ? "Sent {$made} for approval. " : '') . 'Meta refused: ' . implode(' · ', array_slice($errors, 0, 3))];
        return ['ok' => true, 'message' => $made ? "Sent {$made} templates to Meta for approval. Approval usually takes minutes to a few hours." : 'All templates already exist in Meta.'];
    }

    private static function submit(array $payload, array &$errors): int
    {
        try {
            $r = self::http()->post(self::GRAPH . '/' . self::raw()['waba_id'] . '/message_templates', $payload);
        } catch (\Throwable) {
            $errors[] = "{$payload['name']}: couldn't reach Meta";
            return 0;
        }
        if ($r->successful()) return 1;
        $errors[] = $payload['name'] . ': ' . ($r->json('error.error_user_msg') ?? $r->json('error.message') ?? 'refused');
        return 0;
    }

    /**
     * Sends one of Giftnify's templates. $params fill {{1}}, {{2}}…; $path is
     * the button's link after https://giftnify.app/ (e.g. "gift/abc123").
     * Throws on failure so queued deliveries retry. Returns Meta's message id.
     */
    public static function sendTemplate(string $to, string $name, array $params, string $path): string
    {
        if (!self::ready()) throw new \RuntimeException('WhatsApp is not connected.');
        if (!self::approved($name)) throw new \RuntimeException("WhatsApp template {$name} is not approved yet.");
        $components = [
            ['type' => 'body', 'parameters' => array_map(fn ($p) => ['type' => 'text', 'text' => self::param($p)], $params)],
            ['type' => 'button', 'sub_type' => 'url', 'index' => '0', 'parameters' => [['type' => 'text', 'text' => ltrim($path, '/')]]],
        ];
        return self::post($to, ['type' => 'template', 'template' => ['name' => $name, 'language' => ['code' => self::LANG], 'components' => $components]]);
    }

    /** A sign-in / verification code, with Meta's copy-code button. */
    public static function sendCode(string $to, string $code): string
    {
        if (!self::ready() || !self::approved(self::CODE_TEMPLATE)) throw new \RuntimeException('WhatsApp codes are not set up.');
        return self::post($to, ['type' => 'template', 'template' => ['name' => self::CODE_TEMPLATE, 'language' => ['code' => self::LANG], 'components' => [
            ['type' => 'body', 'parameters' => [['type' => 'text', 'text' => $code]]],
            ['type' => 'button', 'sub_type' => 'url', 'index' => '0', 'parameters' => [['type' => 'text', 'text' => $code]]],
        ]]]);
    }

    /** Free-form text: only delivered within 24h of the person messaging Giftnify (used for the admin test). */
    public static function sendText(string $to, string $text): string
    {
        if (!self::ready()) throw new \RuntimeException('WhatsApp is not connected.');
        return self::post($to, ['type' => 'text', 'text' => ['preview_url' => true, 'body' => mb_substr($text, 0, 4000)]]);
    }

    private static function post(string $to, array $message): string
    {
        $to = ltrim(DeliveryService::normalizePhone($to), '+');
        if (!preg_match('/^[1-9]\d{7,14}$/', $to)) throw new \RuntimeException('Invalid WhatsApp number.');
        $r = self::http()->post(self::GRAPH . '/' . self::raw()['phone_number_id'] . '/messages',
            ['messaging_product' => 'whatsapp', 'recipient_type' => 'individual', 'to' => $to] + $message);
        if (!$r->successful() || !$r->json('messages.0.id')) {
            $msg = (string)($r->json('error.error_data.details') ?? $r->json('error.message') ?? 'Meta refused the message.');
            Log::warning('WhatsApp send failed', ['status' => $r->status(), 'error' => mb_substr($msg, 0, 300)]);
            throw new \RuntimeException('WhatsApp: ' . mb_substr($msg, 0, 200));
        }
        return (string)$r->json('messages.0.id');
    }

    /** Template parameters can't hold new lines, tabs or 4+ spaces, and max ~1000 chars. */
    private static function param($v): string
    {
        $v = preg_replace('/\s+/', ' ', trim((string)$v));
        return mb_substr($v !== '' ? $v : '-', 0, 900);
    }

    /** Meta's webhook signature (X-Hub-Signature-256). */
    public static function validSignature(string $payload, ?string $header): bool
    {
        $secret = self::appSecret();
        if (!$secret || !$header || !str_starts_with($header, 'sha256=')) return false;
        return hash_equals('sha256=' . hash_hmac('sha256', $payload, $secret), $header);
    }
}
