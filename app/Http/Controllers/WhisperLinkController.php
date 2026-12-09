<?php

namespace App\Http\Controllers;

use App\Models\Gift;
use App\Services\PaidReveal;
use App\Services\WhisperLinks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** NGL-style personal whisper links (/w/{username}), the inbox, and paying to reveal a sender. */
class WhisperLinkController extends Controller
{
    /** Website: the public link page. */
    public function show(Request $request, string $username): Response
    {
        $owner = WhisperLinks::find($username);
        abort_unless($owner, 404);
        \App\Support\Meta::forWhisper($owner);
        return Inertia::render('Whisper/Link', [
            'profile' => WhisperLinks::publicProfile($owner),
            'prompts' => WhisperLinks::PROMPTS,
            'is_owner' => $request->user()?->id === $owner->id,
        ]);
    }

    /** App: the same page's data. */
    public function showJson(Request $request, string $username): JsonResponse
    {
        $owner = WhisperLinks::find($username);
        if (!$owner) return response()->json(['message' => 'No one has that link.'], 404);
        $me = $request->user() ?? \Illuminate\Support\Facades\Auth::guard('sanctum')->user();
        return response()->json(['profile' => WhisperLinks::publicProfile($owner), 'prompts' => WhisperLinks::PROMPTS, 'is_owner' => $me?->id === $owner->id]);
    }

    public function send(Request $request, string $username): JsonResponse
    {
        $v = $request->validate([
            'message' => 'required|string|min:2|max:600',
            'hints' => 'nullable|array|max:2',
            'hints.*' => 'nullable|string|max:120',
            'prompt' => 'nullable|string|max:120',
        ]);
        $owner = WhisperLinks::find($username);
        if (!$owner) return response()->json(['message' => 'No one has that link.'], 404);
        $me = $request->user() ?? \Illuminate\Support\Facades\Auth::guard('sanctum')->user();
        $ipHash = hash_hmac('sha256', (string)$request->ip(), (string)config('app.key'));
        $r = WhisperLinks::send($me, $owner, $v['message'], $v['hints'] ?? [], $v['prompt'] ?? null, $ipHash);
        if ($r['error']) return response()->json(['message' => $r['error']], 422);
        return response()->json([
            'ok' => true,
            'count' => WhisperLinks::count($owner),
            'signed_in' => (bool)$me,
            // A guest keeps this; signing up claims the whisper.
            'claim_token' => $r['gift']->claim_token,
        ]);
    }

    /** After signing up: attach whispers sent as a guest. */
    public function claim(Request $request): JsonResponse
    {
        $v = $request->validate(['tokens' => 'required|array|max:20', 'tokens.*' => 'string|max:64']);
        return response()->json(['ok' => true, 'claimed' => WhisperLinks::claim($request->user(), $v['tokens'])]);
    }

    private function mine(Request $request): array
    {
        $u = $request->user();
        $username = WhisperLinks::ensureUsername($u);
        return [
            'link' => [
                'username' => $username,
                'url' => url('/w/' . $username),
                'prompt' => WhisperLinks::prompt($u),
                'open' => (bool)($u->whisper_link_on ?? true),
                'count' => WhisperLinks::count($u),
            ],
            'prompts' => WhisperLinks::PROMPTS,
            'items' => WhisperLinks::inbox($u),
            'reveal_price' => PaidReveal::enabled() ? PaidReveal::quote(PaidReveal::currencyFor($request, $u))['label'] : null,
        ];
    }

    public function inbox(Request $request): Response
    {
        return Inertia::render('Whisper/Inbox', $this->mine($request));
    }

    public function inboxJson(Request $request): JsonResponse
    {
        return response()->json($this->mine($request));
    }

    public function settings(Request $request): JsonResponse
    {
        $v = $request->validate(['prompt' => 'sometimes|nullable|string|max:120', 'open' => 'sometimes|boolean']);
        WhisperLinks::updateSettings($request->user(), $v);
        return response()->json(['ok' => true] + $this->mine($request));
    }

    /** Receiver pays to see who sent an anonymous whisper. */
    public function buyReveal(Request $request, string $token): JsonResponse
    {
        $v = $request->validate(['return_to' => 'nullable|url|max:300']);
        if (str_starts_with($token, 'demo')) {
            // The sample whisper: show how it works without charging.
            return response()->json(['status' => 'paid', 'demo' => true, 'sender_name' => 'Tobi Adeyemi', 'sender_first' => 'Tobi']);
        }
        $gift = Gift::where('token', $token)->firstOrFail();
        $user = $request->user() ?? \Illuminate\Support\Facades\Auth::guard('sanctum')->user();
        $r = PaidReveal::start($request, $gift, $user, $v['return_to'] ?? null);
        return response()->json($r, in_array($r['status'], ['paid', 'redirect', 'already'], true) ? 200 : 422);
    }
}
