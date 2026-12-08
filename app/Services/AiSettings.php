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

    /**
     * kind: anthropic | openai (Responses API) | gemini | compat (OpenAI-style /chat/completions).
     * search: the provider's own web search is used for public-profile lookups.
     * We never check key formats (providers change them, e.g. Gemini's new "AQ." keys); "Test it" checks for real.
     */
    public const PROVIDERS = [
        'anthropic' => ['label' => 'Claude (Anthropic)', 'kind' => 'anthropic', 'model' => 'claude-sonnet-5-5', 'keys' => 'https://console.anthropic.com/settings/keys', 'search' => true, 'key_required' => true],
        'openai' => ['label' => 'ChatGPT (OpenAI)', 'kind' => 'openai', 'model' => 'gpt-5.5', 'keys' => 'https://platform.openai.com/api-keys', 'search' => true, 'key_required' => true],
        'gemini' => ['label' => 'Gemini (Google)', 'kind' => 'gemini', 'model' => 'gemini-flash-latest', 'keys' => 'https://aistudio.google.com/apikey', 'search' => true, 'key_required' => true],
        'deepseek' => ['label' => 'DeepSeek', 'kind' => 'compat', 'model' => 'deepseek-flash', 'base_url' => 'https://api.deepseek.com', 'keys' => 'https://platform.deepseek.com/api_keys', 'search' => false, 'key_required' => true],
        'ollama' => ['label' => 'Ollama (local or cloud)', 'kind' => 'compat', 'model' => 'qwen3:8b', 'base_url' => 'http://localhost:11434/v1', 'keys' => 'https://ollama.com/settings/keys', 'search' => false, 'key_required' => false],
        'xai' => ['label' => 'Grok (xAI)', 'kind' => 'compat', 'model' => 'grok-4.6', 'base_url' => 'https://api.x.ai/v1', 'keys' => 'https://console.x.ai', 'search' => false, 'key_required' => true],
        'groq' => ['label' => 'Groq (fast Llama, Qwen…)', 'kind' => 'compat', 'model' => 'llama-3.3-70b-versatile', 'base_url' => 'https://api.groq.com/openai/v1', 'keys' => 'https://console.groq.com/keys', 'search' => false, 'key_required' => true],
        'mistral' => ['label' => 'Mistral', 'kind' => 'compat', 'model' => 'mistral-small-latest', 'base_url' => 'https://api.mistral.ai/v1', 'keys' => 'https://console.mistral.ai/api-keys', 'search' => false, 'key_required' => true],
        'openrouter' => ['label' => 'OpenRouter (hundreds of models)', 'kind' => 'compat', 'model' => 'openrouter/auto', 'base_url' => 'https://openrouter.ai/api/v1', 'keys' => 'https://openrouter.ai/settings/keys', 'search' => false, 'key_required' => true],
        'custom' => ['label' => 'Other (OpenAI-compatible)', 'kind' => 'compat', 'model' => '', 'base_url' => '', 'keys' => '', 'search' => false, 'key_required' => false],
    ];

    /** @return array{provider: string, kind: string, model: string, key: ?string, base_url: string, web_search: bool, search_supported: bool, enabled: bool, daily_limit: int} */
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
        $p = self::PROVIDERS[$provider];
        return [
            'provider' => $provider,
            'kind' => $p['kind'],
            'model' => trim((string)($s['model'] ?? '')) ?: $p['model'],
            'key' => $key ?: null,
            'base_url' => rtrim(trim((string)($s['base_url'] ?? '')) ?: (string)($p['base_url'] ?? ''), '/'),
            'web_search' => (bool)($s['web_search'] ?? true),
            'search_supported' => (bool)$p['search'],
            'enabled' => (bool)($s['enabled'] ?? true),
            'daily_limit' => max(1, (int)($s['daily_limit'] ?? 40)),
        ];
    }

    public static function ready(): bool
    {
        $c = self::current();
        $p = self::PROVIDERS[$c['provider']];
        if (!$c['enabled'] || $c['model'] === '') return false;
        if ($p['kind'] === 'compat' && $c['base_url'] === '') return false;
        return $p['key_required'] ? (bool)$c['key'] : true;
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
            'base_url' => $c['base_url'],
            'ready' => self::ready(),
            'providers' => collect(self::PROVIDERS)->map(fn ($p, $id) => [
                'id' => $id, 'label' => $p['label'], 'model' => $p['model'], 'keys' => $p['keys'], 'search' => $p['search'],
                'key_required' => $p['key_required'], 'base_url' => $p['base_url'] ?? null, 'compat' => $p['kind'] === 'compat',
            ])->values(),
        ];
    }

    /** @return array<string, string> errors by field */
    public static function save(array $in): array
    {
        $s = (array)(CmsSetting::get(self::SETTING, []) ?? []);
        $provider = (string)($in['provider'] ?? $s['provider'] ?? 'anthropic');
        if (!isset(self::PROVIDERS[$provider])) return ['provider' => 'Pick a provider.'];
        if (($s['provider'] ?? null) !== $provider) {
            // Switching provider: the old key and address belong to the old one.
            if (empty($in['api_key'])) unset($s['api_key']);
            if (!array_key_exists('base_url', $in)) unset($s['base_url']);
        }
        $s['provider'] = $provider;
        $model = trim((string)($in['model'] ?? ''));
        if ($model !== '' && !preg_match('/^[A-Za-z0-9._:\-\/]{2,80}$/', $model)) return ['model' => 'That model name has characters we don\'t expect.'];
        $s['model'] = $model;
        $s['web_search'] = (bool)($in['web_search'] ?? true);
        $s['enabled'] = (bool)($in['enabled'] ?? true);
        $s['daily_limit'] = max(1, min(500, (int)($in['daily_limit'] ?? 40)));
        if (!empty($in['clear_key'])) unset($s['api_key']);
        if (array_key_exists('base_url', $in)) {
            $url = trim((string)$in['base_url']);
            if ($url !== '' && !preg_match('~^https?://[^\s]+$~i', $url)) return ['base_url' => 'Enter a full address starting with http:// or https://'];
            $s['base_url'] = rtrim($url, '/');
        }
        if (($s['provider'] ?? null) === 'custom' && empty($s['base_url'])) return ['base_url' => 'Enter the API address, e.g. https://your-server.com/v1'];
        // Keys are pasted from many places: strip quotes, spaces and a leading "Bearer".
        $key = trim(preg_replace('/^Bearer\s+/i', '', trim((string)($in['api_key'] ?? ''))), " \t\n\r\0\x0B\"'");
        if ($key !== '') {
            if (preg_match('/\s/', $key) || strlen($key) < 8 || strlen($key) > 500) {
                return ['api_key' => 'That key has spaces in it or is too short. Copy it again from your provider.'];
            }
            $s['api_key'] = Crypt::encryptString($key);
        }
        CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => $s]);
        return [];
    }
}
