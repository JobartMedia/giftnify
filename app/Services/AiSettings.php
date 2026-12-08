<?php

namespace App\Services;

use App\Models\CmsSetting;
use Illuminate\Support\Facades\Crypt;

/**
 * GiftGenie's AI provider, chosen in Admin → AI Genie. The API key is stored
 * encrypted (APP_KEY); the browser only ever sees its last 4 characters.
 * .env OPENAI_API_KEY still works as a fallback.
 */
class AiSettings
{
    public const SETTING = 'ai_settings';

    public const PROVIDERS = [
        'anthropic' => ['label' => 'Claude (Anthropic)', 'model' => 'claude-sonnet-5-5', 'keys' => 'https://console.anthropic.com/settings/keys', 'pattern' => '/^sk-ant-[A-Za-z0-9_\-]{20,}$/'],
        'openai' => ['label' => 'ChatGPT (OpenAI)', 'model' => 'gpt-5.5', 'keys' => 'https://platform.openai.com/api-keys', 'pattern' => '/^sk-[A-Za-z0-9_\-]{20,}$/'],
        'gemini' => ['label' => 'Gemini (Google)', 'model' => 'gemini-2.5-flash', 'keys' => 'https://aistudio.google.com/apikey', 'pattern' => '/^[A-Za-z0-9_\-]{30,}$/'],
    ];

    /** @return array{provider: string, model: string, key: ?string, web_search: bool, enabled: bool, daily_limit: int} */
    public static function current(): array
    {
        try {
            $s = (array)(CmsSetting::get(self::SETTING, []) ?? []);
        } catch (\Throwable) {
            $s = [];
        }
        $provider = isset(self::PROVIDERS[$s['provider'] ?? '']) ? $s['provider'] : null;
        $key = null;
        if (!empty($s['api_key'])) {
            try { $key = Crypt::decryptString($s['api_key']); } catch (\Throwable) { $key = null; }
        }
        if (!$key && config('services.ai.key')) {
            $key = (string)config('services.ai.key');
            $provider ??= 'openai';
        }
        $provider ??= 'anthropic';
        return [
            'provider' => $provider,
            'model' => trim((string)($s['model'] ?? '')) ?: self::PROVIDERS[$provider]['model'],
            'key' => $key ?: null,
            'web_search' => (bool)($s['web_search'] ?? true),
            'enabled' => (bool)($s['enabled'] ?? true),
            'daily_limit' => max(1, (int)($s['daily_limit'] ?? 40)),
        ];
    }

    public static function ready(): bool
    {
        $c = self::current();
        return $c['enabled'] && (bool)$c['key'];
    }

    public static function status(): array
    {
        $s = (array)(CmsSetting::get(self::SETTING, []) ?? []);
        $c = self::current();
        return [
            'provider' => $c['provider'],
            'model' => $c['model'],
            'web_search' => $c['web_search'],
            'enabled' => $c['enabled'],
            'daily_limit' => $c['daily_limit'],
            'key_set' => (bool)$c['key'],
            'key_source' => !empty($s['api_key']) ? 'console' : ($c['key'] ? 'env' : null),
            'key_ending' => $c['key'] ? substr($c['key'], -4) : null,
            'providers' => collect(self::PROVIDERS)->map(fn ($p, $id) => ['id' => $id, 'label' => $p['label'], 'model' => $p['model'], 'keys' => $p['keys']])->values(),
        ];
    }

    /** @return array<string, string> errors by field */
    public static function save(array $in): array
    {
        $s = (array)(CmsSetting::get(self::SETTING, []) ?? []);
        $provider = (string)($in['provider'] ?? $s['provider'] ?? 'anthropic');
        if (!isset(self::PROVIDERS[$provider])) return ['provider' => 'Pick a provider.'];
        if (($s['provider'] ?? null) !== $provider && empty($in['api_key'])) {
            // Switching provider: the old key belongs to the old provider.
            unset($s['api_key']);
        }
        $s['provider'] = $provider;
        $model = trim((string)($in['model'] ?? ''));
        if ($model !== '' && !preg_match('/^[A-Za-z0-9._:\-\/]{2,80}$/', $model)) return ['model' => 'That model name has characters we don\'t expect.'];
        $s['model'] = $model;
        $s['web_search'] = (bool)($in['web_search'] ?? true);
        $s['enabled'] = (bool)($in['enabled'] ?? true);
        $s['daily_limit'] = max(1, min(500, (int)($in['daily_limit'] ?? 40)));
        if (!empty($in['clear_key'])) unset($s['api_key']);
        $key = trim((string)($in['api_key'] ?? ''));
        if ($key !== '') {
            if (!preg_match(self::PROVIDERS[$provider]['pattern'], $key)) {
                return ['api_key' => 'That doesn\'t look like a ' . self::PROVIDERS[$provider]['label'] . ' API key.'];
            }
            $s['api_key'] = Crypt::encryptString($key);
        }
        CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => $s]);
        return [];
    }
}
