<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * One call to whichever AI provider is set in Admin → AI Genie, optionally
 * with the provider's own web search. Returns the text and any web sources.
 */
class Llm
{
    /**
     * @param array{search?: bool, max_tokens?: int, temperature?: float, timeout?: int} $opt
     * @return array{text: string, sources: array<int, array{title: string, url: string}>}
     */
    public static function complete(string $system, array $messages, array $opt = []): array
    {
        $c = AiSettings::current();
        if (!AiSettings::ready()) throw new \RuntimeException('GiftGenie is not switched on yet.');
        $search = ($opt['search'] ?? false) && $c['web_search'] && $c['search_supported'];
        $max = (int)($opt['max_tokens'] ?? 1500);
        $temp = (float)($opt['temperature'] ?? 0.8);
        $timeout = (int)($opt['timeout'] ?? ($search ? 75 : 40));
        // Only user/assistant turns, newest last, plain text.
        $messages = array_values(array_filter(array_map(fn ($m) => [
            'role' => ($m['role'] ?? '') === 'assistant' ? 'assistant' : 'user',
            'content' => mb_substr(trim((string)($m['content'] ?? '')), 0, 4000),
        ], $messages), fn ($m) => $m['content'] !== ''));
        if (!$messages || end($messages)['role'] !== 'user') throw new \RuntimeException('Nothing to answer.');

        try {
            return match ($c['kind']) {
                'openai' => self::openai($c, $system, $messages, $search, $max, $temp, $timeout),
                'gemini' => self::gemini($c, $system, $messages, $search, $max, $temp, $timeout),
                'compat' => self::compat($c, $system, $messages, $max, $temp, $timeout),
                default => self::anthropic($c, $system, $messages, $search, $max, $temp, $timeout),
            };
        } catch (\RuntimeException $e) {
            throw $e;
        } catch (\Illuminate\Http\Client\ConnectionException $e) {
            Log::warning('AI connection failed: ' . $e->getMessage());
            throw new \RuntimeException($c['provider'] === 'ollama' || $c['provider'] === 'custom'
                ? "Couldn't reach the AI server at {$c['base_url']}. Check the address in Admin → AI Genie and that the server is running."
                : 'Couldn\'t reach the AI provider. Check the internet connection and try again.');
        } catch (\Throwable $e) {
            Log::warning('AI call failed: ' . $e->getMessage());
            throw new \RuntimeException('GiftGenie is busy right now. Try again in a moment.');
        }
    }

    private static function fail($res, string $provider): never
    {
        $msg = (string)($res->json('error.message') ?? $res->json('error.0.message') ?? $res->body());
        Log::warning("AI {$provider} error {$res->status()}: " . mb_substr($msg, 0, 300));
        throw new \RuntimeException(match (true) {
            $provider === 'gemini' && str_contains($msg, 'ACCESS_TOKEN_TYPE_UNSUPPORTED') => 'Google refused this key type for that model. Try the model "gemini-flash-latest" or a newer Gemini 3 model in Admin → AI Genie.',
            $res->status() === 402 => 'The AI account has no credit left. Top it up with your provider.',
            in_array($res->status(), [401, 403], true) => 'The AI key was refused. Check it in Admin → AI Genie.',
            in_array($res->status(), [400, 404], true) && preg_match('/model/i', $msg) => 'That AI model name was not found. Check it in Admin → AI Genie.',
            $res->status() === 404 => 'That AI model or address was not found. Check it in Admin → AI Genie.',
            $res->status() === 429 => 'GiftGenie is very busy. Try again in a minute.',
            default => 'GiftGenie is busy right now. Try again in a moment.',
        });
    }

    private static function anthropic(array $c, string $system, array $messages, bool $search, int $max, float $temp, int $timeout): array
    {
        $body = ['model' => $c['model'], 'max_tokens' => $max, 'temperature' => $temp, 'system' => $system, 'messages' => $messages];
        if ($search) $body['tools'] = [['type' => 'web_search_20250305', 'name' => 'web_search', 'max_uses' => 4]];
        $res = Http::withHeaders(['x-api-key' => $c['key'], 'anthropic-version' => '2023-06-01'])
            ->acceptJson()->timeout($timeout)->post('https://api.anthropic.com/v1/messages', $body);
        if (!$res->successful()) self::fail($res, 'anthropic');
        $text = ''; $sources = [];
        foreach ((array)$res->json('content', []) as $b) {
            if (($b['type'] ?? '') === 'text') {
                $text .= $b['text'];
                foreach ((array)($b['citations'] ?? []) as $ci) if (!empty($ci['url'])) $sources[$ci['url']] = ['title' => (string)($ci['title'] ?? $ci['url']), 'url' => $ci['url']];
            }
            if (($b['type'] ?? '') === 'web_search_tool_result' && is_array($b['content'] ?? null)) {
                foreach ($b['content'] as $r) if (!empty($r['url']) && count($sources) < 8) $sources[$r['url']] ??= ['title' => (string)($r['title'] ?? $r['url']), 'url' => $r['url']];
            }
        }
        return ['text' => trim($text), 'sources' => array_values($sources)];
    }

    private static function openai(array $c, string $system, array $messages, bool $search, int $max, float $temp, int $timeout): array
    {
        $body = ['model' => $c['model'], 'instructions' => $system, 'input' => $messages, 'max_output_tokens' => $max];
        if (!preg_match('/^(o\d|gpt-5)/', $c['model'])) $body['temperature'] = $temp;
        if ($search) $body['tools'] = [['type' => 'web_search']];
        $res = Http::withToken($c['key'])->acceptJson()->timeout($timeout)->post('https://api.openai.com/v1/responses', $body);
        if (!$res->successful()) self::fail($res, 'openai');
        $text = ''; $sources = [];
        foreach ((array)$res->json('output', []) as $item) {
            if (($item['type'] ?? '') !== 'message') continue;
            foreach ((array)($item['content'] ?? []) as $part) {
                if (($part['type'] ?? '') !== 'output_text') continue;
                $text .= $part['text'];
                foreach ((array)($part['annotations'] ?? []) as $a) {
                    if (($a['type'] ?? '') === 'url_citation' && !empty($a['url'])) $sources[$a['url']] = ['title' => (string)($a['title'] ?? $a['url']), 'url' => $a['url']];
                }
            }
        }
        return ['text' => trim($text), 'sources' => array_values($sources)];
    }

    private static function gemini(array $c, string $system, array $messages, bool $search, int $max, float $temp, int $timeout): array
    {
        $body = [
            'systemInstruction' => ['parts' => [['text' => $system]]],
            'contents' => array_map(fn ($m) => ['role' => $m['role'] === 'assistant' ? 'model' : 'user', 'parts' => [['text' => $m['content']]]], $messages),
            'generationConfig' => ['maxOutputTokens' => $max, 'temperature' => $temp],
        ];
        if ($search) $body['tools'] = [['google_search' => (object)[]]];
        $res = Http::withHeaders(['x-goog-api-key' => $c['key']])->acceptJson()->timeout($timeout)
            ->post('https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($c['model']) . ':generateContent', $body);
        if (!$res->successful()) self::fail($res, 'gemini');
        $text = collect((array)$res->json('candidates.0.content.parts', []))->pluck('text')->filter()->implode('');
        $sources = [];
        foreach ((array)$res->json('candidates.0.groundingMetadata.groundingChunks', []) as $g) {
            if (!empty($g['web']['uri'])) $sources[$g['web']['uri']] = ['title' => (string)($g['web']['title'] ?? 'Source'), 'url' => $g['web']['uri']];
        }
        return ['text' => trim($text), 'sources' => array_values($sources)];
    }

    /** DeepSeek, Ollama, Grok, Groq, Mistral, OpenRouter and any OpenAI-compatible server. */
    private static function compat(array $c, string $system, array $messages, int $max, float $temp, int $timeout): array
    {
        $req = Http::acceptJson()->timeout($c['provider'] === 'ollama' ? max($timeout, 120) : $timeout);
        if ($c['key']) $req = $req->withToken($c['key']);
        if ($c['provider'] === 'openrouter') $req = $req->withHeaders(['HTTP-Referer' => rtrim(config('app.url'), '/'), 'X-Title' => 'Giftnify']);
        $res = $req->post($c['base_url'] . '/chat/completions', [
            'model' => $c['model'],
            'messages' => array_merge([['role' => 'system', 'content' => $system]], $messages),
            'max_tokens' => $max,
            'temperature' => $temp,
            'stream' => false,
        ]);
        if (!$res->successful()) self::fail($res, $c['provider']);
        $text = (string)($res->json('choices.0.message.content') ?? '');
        // Reasoning models (DeepSeek, Qwen) may include their thinking.
        $text = trim(preg_replace('~<think>.*?</think>~s', '', $text));
        $sources = [];
        foreach ((array)$res->json('citations', []) as $u) if (is_string($u)) $sources[$u] = ['title' => parse_url($u, PHP_URL_HOST) ?: $u, 'url' => $u];
        return ['text' => $text, 'sources' => array_values($sources)];
    }

    /** Pulls the JSON object out of a model reply (tolerates code fences and chatter). */
    public static function json(string $text): ?array
    {
        $t = preg_replace('/^```(?:json)?|```$/m', '', trim($text));
        $start = strpos($t, '{'); $end = strrpos($t, '}');
        if ($start === false || $end === false || $end <= $start) return null;
        $d = json_decode(substr($t, $start, $end - $start + 1), true);
        return is_array($d) ? $d : null;
    }
}
