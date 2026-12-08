<?php

namespace App\Http\Controllers;

use App\Services\AiSettings;
use App\Services\Genie;
use App\Support\WhisperTypes;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

/** GiftGenie AI: gift chat and Whisper helper (website and app). */
class GenieController extends Controller
{
    private function allowed(Request $request): ?\Illuminate\Http\JsonResponse
    {
        if (!AiSettings::ready() || !(\App\Services\SiteContent::features()['giftsense_ai'] ?? true)) {
            return response()->json(['message' => 'GiftGenie is not switched on yet. An admin can add an AI key in Admin → AI Genie.', 'offline' => true], 503);
        }
        $limit = AiSettings::current()['daily_limit'];
        $who = $request->user()?->id ?? $request->ip();
        $key = "genie:{$who}";
        if (RateLimiter::tooManyAttempts($key, $request->user() ? $limit : max(5, intdiv($limit, 3)))) {
            return response()->json(['message' => $request->user() ? 'You\'ve used GiftGenie a lot today. It will be back tomorrow.' : 'Sign in to keep chatting with GiftGenie.'], 429);
        }
        RateLimiter::hit($key, 86400);
        return null;
    }

    public function status()
    {
        return response()->json(['ready' => AiSettings::ready(), 'web_search' => AiSettings::current()['web_search']]);
    }

    public function chat(Request $request)
    {
        $v = $request->validate([
            'messages' => 'required|array|min:1|max:30',
            'messages.*.role' => 'required|in:user,assistant',
            'messages.*.content' => 'required|string|max:4000',
            'currency' => 'nullable|string|size:3',
        ]);
        if ($deny = $this->allowed($request)) return $deny;
        try {
            $first = $request->user() ? strtok((string)$request->user()->name, ' ') : null;
            return response()->json(Genie::chat($v['messages'], strtoupper($v['currency'] ?? ($request->user()?->preferred_currency ?: 'NGN')), $first ?: null));
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }
    }

    public function whisper(Request $request)
    {
        $v = $request->validate([
            'type' => 'required|string|max:20',
            'mode' => 'required|in:improve,lines,hints',
            'to' => 'nullable|string|max:80',
            'about' => 'nullable|string|max:1500',
            'draft' => 'nullable|string|max:1500',
            'tone' => 'nullable|string|max:30',
            'language' => 'nullable|string|max:30',
        ]);
        abort_unless(WhisperTypes::exists($v['type']), 422);
        if ($deny = $this->allowed($request)) return $deny;
        try {
            return response()->json(Genie::whisper($v['type'], $v['mode'], $v));
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }
    }
}
