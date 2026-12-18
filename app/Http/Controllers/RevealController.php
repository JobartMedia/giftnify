<?php

namespace App\Http\Controllers;

use App\Models\Gift;
use App\Jobs\NotifySender;
use App\Services\BankService;
use App\Services\GuessGame;
use App\Services\RecipientVerification;
use App\Services\WalletService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Recipient side of a gift.
 *
 * The page load never contains the sender's name or the gift value: both are
 * fetched from reveal() only after the message has been played, so the mystery
 * can't be spoiled by viewing the page source.
 */
class RevealController extends Controller
{
    /** Status order — a gift only ever moves forward. */
    private const PROGRESS = ['Sent' => 1, 'Opened' => 2, 'Message Viewed' => 3, 'Unlocked' => 4, 'Redeemed' => 5];

    private const DEMO = [
        'sender_name' => 'Seun Balogun',
        'recipient_name' => 'You',
        'occasion' => 'Birthday',
        'message_type' => 'text',
        'message_text' => "Happy birthday bro.\nYou deserve the world.\nBuy yourself something great from me.",
        'hint' => 'Someone who has known you since before you were this version of yourself.',
        'currency' => 'USD',
        'amount' => 50.00,
        'item' => null,
        'guess_hints' => ['We met in school.', 'I always have my hair in dreads.', 'I called you last week.'],
    ];

    /** /gift/demo-sorry: an anonymous apology that shows its name once forgiven. */
    private const SORRY_DEMO = [
        'sender_name' => 'Tobi Adeyemi',
        'recipient_name' => 'Ada',
        'occasion' => 'Sorry',
        'message_type' => 'text',
        'message_text' => "Ada, I'm sorry for what I said on Saturday.\nI was wrong, and you didn't deserve that.\nI miss us. Please forgive me.",
        'hint' => "Someone who hasn't stopped thinking about how they hurt you.",
        'currency' => 'NGN',
        'amount' => 10000.00,
        'item' => null,
        'guess_hints' => [],
    ];

    /** /gift/demo-whisper: an anonymous Crush Whisper, free, with hints to guess from. */
    private const WHISPER_DEMO = [
        'sender_name' => 'Tobi Adeyemi',
        'recipient_name' => 'Ada',
        'occasion' => 'Crush',
        'whisper_type' => 'crush',
        'message_type' => 'text',
        'message_text' => "Ada, I've wanted to tell you this for a while.\nYour laugh makes my whole week.\nI think you're amazing. 💘",
        'hint' => 'This person is a guy.',
        'currency' => 'NGN',
        'amount' => 0.0,
        'item' => null,
        'guess_hints' => ['This person is a guy.', 'He lives close to your street.', 'You talked to him this week.'],
    ];

    private function demo(string $token): array
    {
        if (str_starts_with($token, 'demo-sorry')) return self::SORRY_DEMO + ['whisper_type' => 'sorry', 'guess_hints' => ['This person is a guy.', 'You know him from school.', 'You argued on Saturday.']];
        if (str_starts_with($token, 'demo-whisper')) return self::WHISPER_DEMO;
        return self::DEMO;
    }

    /** App (API): the sealed gift, same fields as the website reveal page. */
    public function showJson(Request $request, string $token): JsonResponse
    {
        $page = $this->sealed($request, $token);
        $status = isset($page['error']) ? ($page['error'] === 'rate_limited' ? 429 : ($page['error'] === 'expired' ? 410 : 404)) : 200;
        return response()->json($page, $status);
    }

    public function show(Request $request, string $token): Response
    {
        return Inertia::render('Gift/Reveal', $this->sealed($request, $token));
    }

    private function sealed(Request $request, string $token): array
    {
        if ($this->limit($request, 'reveal', 30)) {
            return ['error' => 'rate_limited', 'message' => 'Too many attempts. Please wait a minute and try again.'];
        }

        if ($this->isDemo($token)) {
            $d = $this->demo($token);
            $sorry = $d['occasion'] === 'Sorry';
            $whisper = $d['whisper_type'] ?? null;
            return [
                'gift' => [
                    'token' => $token,
                    'is_demo' => true,
                    'recipient_name' => $d['recipient_name'],
                    'occasion' => $d['occasion'],
                    'message_type' => $d['message_type'],
                    'message_text' => $d['message_text'],
                    'media_url' => null,
                    'hint' => $d['hint'],
                    'status' => 'Sent',
                    'revealed' => false,
                    'has_reply' => false,
                    'reveal_mode' => 'guess',
                    'guess' => ['hints' => array_slice($d['guess_hints'], 0, 1), 'tries_left' => Gift::GUESS_TRIES, 'result' => null],
                    'teaser' => $whisper ? null : "It's a 2-figure \$ gift.",
                    'sorry' => $sorry,
                    'whisper' => $whisper ? \App\Support\WhisperTypes::public($whisper) : null,
                    'reveal_price' => $whisper ? $this->revealPrice($request) : null,
                    'free' => (float)$d['amount'] <= 0,
                    'locked' => false,
                    'unlock_at' => null,
                ],
                'banks' => BankService::names(),
            ];
        }

        [$gift, $error] = $this->findAvailable($token);
        if (!$gift) {
            return $error;
        }

        // Scheduled gift still counting down: only what the lock screen needs. The message stays sealed.
        if ($gift->isLocked()) {
            return [
                'gift' => [
                    'token' => $gift->token,
                    'is_demo' => false,
                    'recipient_name' => $gift->recipient_name,
                    'occasion' => $gift->occasion,
                    'message_type' => $gift->message_type,
                    'message_text' => '',
                    'media_url' => null,
                    'hint' => null,
                    'status' => $gift->status,
                    'revealed' => false,
                    'has_reply' => false,
                    'reveal_mode' => $gift->reveal_mode === 'guess' ? 'guess' : 'classic',
                    'guess' => null,
                    'teaser' => $gift->valueTeaser(),
                    'locked' => true,
                    'unlock_at' => $gift->unlock_at->toISOString(),
                ],
                'banks' => [],
            ];
        }

        if ($gift->reveal_mode === 'guess') $gift->refreshGuessRound();
        $guess = $gift->reveal_mode === 'guess' ? [
            'hints' => GuessGame::visibleHints($gift),
            'tries_left' => GuessGame::triesLeft($gift),
            'result' => $gift->guess_result,
            'round' => (int)$gift->guess_round,
            'next_round_at' => $gift->guess_result === 'out' ? $gift->guess_round_at?->toISOString() : null,
        ] : null;

        return [
            'gift' => [
                'token' => $gift->token,
                'is_demo' => false,
                'recipient_name' => $gift->recipient_name,
                'occasion' => $gift->occasion,
                'message_type' => $gift->message_type,
                'message_text' => $gift->message_text,
                'media_url' => $gift->media_path ? Storage::disk('public')->url($gift->media_path) : null,
                'hint' => $gift->sender_hint,
                'status' => $gift->status,
                'revealed' => (bool)$gift->revealed_at || in_array($gift->status, ['Unlocked', 'Redeemed'], true),
                'has_reply' => (bool)$gift->replied_at,
                'reveal_mode' => $gift->reveal_mode === 'guess' ? 'guess' : 'classic', // anonymous is a surprise
                'guess' => $guess,
                'sorry' => $gift->isSorry(),
                'whisper' => $gift->whisper_type ? \App\Support\WhisperTypes::public($gift->whisper_type) : null,
                'link_prompt' => $gift->link_prompt,
                'reveal_price' => \App\Services\PaidReveal::eligible($gift) ? $this->revealPrice($request) : null,
                'free' => $gift->isFree(),
                'teaser' => $gift->valueTeaser(),
                'locked' => false,
                'unlock_at' => null,
            ],
            'banks' => BankService::names(),
        ];
    }

    public function updateStatus(Request $request, string $token): JsonResponse
    {
        $validated = $request->validate(['status' => 'required|in:Opened,Message Viewed']);
        if ($this->isDemo($token)) return response()->json(['ok' => true]);

        $gift = Gift::where('token', $token)->first();
        if ($gift?->isLocked()) return response()->json(['error' => 'locked'], 423);
        if ($gift && $this->progress($validated['status']) > $this->progress($gift->status)) {
            $wasUnopened = $this->progress($gift->status) < $this->progress('Opened');
            $gift->update(['status' => $validated['status']]);
            if ($wasUnopened) NotifySender::dispatch($gift->token, 'opened');
        }

        return response()->json(['ok' => true]);
    }

    /**
     * Called the moment the message ends. Returns who sent it and what it is,
     * and marks the gift as unlocked so the value is held for the recipient.
     */
    public function reveal(Request $request, string $token): JsonResponse
    {
        if ($this->limit($request, 'reveal-open', 20)) {
            return response()->json(['error' => 'rate_limited'], 429);
        }

        if ($this->isDemo($token)) {
            $d = $this->demo($token);
            $extra = !empty($d['whisper_type']) ? ['anonymous' => true, 'sender_name' => 'Anonymous', 'sender_first' => 'Anonymous', 'reveal_on_forgive' => true, 'whisper_type' => $d['whisper_type'], 'free' => (float)$d['amount'] <= 0] : [];
            return response()->json($extra + $this->revealPayload((object)array_merge($d, ['status' => 'Unlocked'])) + [
                'signed_in' => (bool)$request->user(),
                'wallet' => null,
                'verify' => ['required' => false, 'channel' => null, 'destination' => null],
            ]);
        }

        [$gift] = $this->findAvailable($token);
        if (!$gift) return response()->json(['error' => 'not_found'], 404);

        if ($gift->isLocked()) return response()->json(['error' => 'locked'], 423);

        // The message has to have been started before anything is revealed.
        if ($this->progress($gift->status) < $this->progress('Opened')) {
            return response()->json(['error' => 'message_not_played'], 409);
        }

        // Revealing without finishing the guessing game counts as skipping it.
        if ($gift->reveal_mode === 'guess' && !$gift->guess_result) {
            $gift->guess_result = 'skipped';
        }

        if ($this->progress($gift->status) < $this->progress('Unlocked')) {
            $gift->status = 'Unlocked';
        }
        $firstReveal = !$gift->revealed_at;
        $gift->revealed_at ??= now();
        $gift->save();
        if ($firstReveal) NotifySender::dispatch($gift->token, 'revealed');

        // Signed in? The cash lands in their wallet on this same request, so the
        // balance updates on the same screen as the name.
        $wallet = null;
        $user = $request->user();
        $verify = RecipientVerification::describe($gift, $request);
        if ($user && !$gift->item && !$verify['required']) {
            $credit = WalletService::creditGift($user, $gift->token);
            if (in_array($credit['result'], ['credited', 'already_credited'], true)) {
                $wallet = [
                    'credited' => true,
                    'balance' => (float)$credit['wallet']->balance,
                    'currency' => $credit['wallet']->currency,
                ];
                $gift->refresh();
            }
        }

        return response()->json($this->revealPayload($gift) + [
            'signed_in' => (bool)$user,
            'wallet' => $wallet,
            'verify' => $verify,
        ]);
    }

    /**
     * Guess who sent it. Three tries; each wrong guess unlocks the next hint.
     * The name is only sent back when the guess is right.
     */
    public function guess(Request $request, string $token): JsonResponse
    {
        if ($this->limit($request, 'reveal-guess', 12)) {
            return response()->json(['error' => 'rate_limited'], 429);
        }
        $validated = $request->validate(['guess' => 'required|string|min:1|max:80']);

        if ($this->isDemo($token)) {
            $key = "demo-guess:{$request->ip()}:{$token}";
            $used = (int)\Illuminate\Support\Facades\Cache::get($key, 0);
            $d = $this->demo($token);
            $demo = new Gift(['sender_name' => $d['sender_name'], 'guess_hints' => $d['guess_hints'], 'guess_attempts' => $used]);
            if (GuessGame::isCorrect($demo, $validated['guess'])) {
                \Illuminate\Support\Facades\Cache::forget($key);
                return response()->json(['result' => 'correct', 'sender_name' => $d['sender_name'], 'sender_first' => explode(' ', $d['sender_name'])[0]]);
            }
            $demo->guess_attempts = $used + 1;
            \Illuminate\Support\Facades\Cache::put($key, $used + 1, 600);
            if ($demo->guess_attempts >= Gift::GUESS_TRIES) {
                \Illuminate\Support\Facades\Cache::forget($key);
                return response()->json(['result' => 'out', 'tries_left' => 0, 'hints' => GuessGame::visibleHints($demo)]);
            }
            return response()->json(['result' => 'wrong', 'tries_left' => GuessGame::triesLeft($demo), 'hints' => GuessGame::visibleHints($demo)]);
        }

        [$gift] = $this->findAvailable($token);
        if (!$gift || $gift->reveal_mode !== 'guess') return response()->json(['error' => 'not_found'], 404);
        if ($gift->isLocked()) return response()->json(['error' => 'locked'], 423);
        if ($this->progress($gift->status) < $this->progress('Opened')) {
            return response()->json(['error' => 'message_not_played'], 409);
        }
        $gift->refreshGuessRound();
        if ($gift->guess_result) {
            return response()->json(['result' => 'finished', 'tries_left' => 0, 'hints' => GuessGame::visibleHints($gift), 'next_round_at' => $gift->guess_round_at?->toISOString()]);
        }

        return \Illuminate\Support\Facades\DB::transaction(function () use ($token, $validated) {
            $gift = Gift::where('token', $token)->lockForUpdate()->first();
            if (GuessGame::isCorrect($gift, $validated['guess'])) {
                $gift->update(['guess_result' => 'correct', 'guess_attempts' => $gift->guess_attempts + 1]);
                $name = $gift->revealedName();
                $who = explode(' ', trim((string)$gift->recipient_name))[0] ?: 'They';
                \App\Services\Notify::send($gift->sender_id, 'guessed', "{$who} guessed it was you", 'Your secret is out. See how they reacted.', '/activity', 'sparkle');
                return response()->json(['result' => 'correct', 'sender_name' => $name, 'sender_first' => explode(' ', $name)[0]]);
            }
            $gift->guess_attempts = $gift->guess_attempts + 1;
            if (GuessGame::triesLeft($gift) <= 0) {
                $gift->guess_result = 'out';
                // Whispers: two new guesses unlock a week later (or pay to see now).
                if ($gift->whisper_type) $gift->guess_round_at = now()->addDays(Gift::GUESS_ROUND_DAYS);
            }
            $gift->save();
            return response()->json([
                'result' => $gift->guess_result === 'out' ? 'out' : 'wrong',
                'tries_left' => GuessGame::triesLeft($gift),
                'hints' => GuessGame::visibleHints($gift),
                'next_round_at' => $gift->guess_round_at?->toISOString(),
            ]);
        });
    }

    /** The recipient's first reaction: a written note and/or a short voice note. */
    public function reply(Request $request, string $token): JsonResponse
    {
        if ($this->limit($request, 'reveal-reply', 6)) {
            return response()->json(['error' => 'rate_limited'], 429);
        }

        $validated = $request->validate([
            'text' => 'nullable|string|max:1000',
            'voice' => 'nullable|file|mimetypes:audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,video/webm|max:10240',
        ]);
        if (empty(trim($validated['text'] ?? '')) && !$request->hasFile('voice')) {
            return response()->json(['error' => 'empty'], 422);
        }

        if ($this->isDemo($token)) return response()->json(['ok' => true, 'demo' => true]);

        [$gift] = $this->findAvailable($token);
        if (!$gift || !$gift->revealed_at) return response()->json(['error' => 'not_found'], 404);
        if ($gift->replied_at) return response()->json(['error' => 'already_replied'], 409);

        $gift->reply_text = trim($validated['text'] ?? '') ?: null;
        if ($request->hasFile('voice')) {
            $gift->reply_media_path = $request->file('voice')->store('gifts/replies', 'public');
        }
        $gift->replied_at = now();
        $gift->save();
        NotifySender::dispatch($gift->token, 'replied');

        return response()->json(['ok' => true]);
    }

    /** Sends a one-time code to the phone or email the gift was addressed to. */
    public function sendCode(Request $request, string $token): JsonResponse
    {
        [$gift] = $this->findAvailable($token);
        if (!$gift || !$gift->revealed_at) return response()->json(['result' => 'not_found'], 404);

        $result = RecipientVerification::send($gift, $request);
        return response()->json(['result' => $result], $result === 'ok' || $result === 'not_needed' ? 200 : 422);
    }

    public function verifyCode(Request $request, string $token): JsonResponse
    {
        $validated = $request->validate(['code' => 'required|string|size:6']);
        if ($this->limit($request, 'gift-code-verify', 10)) {
            return response()->json(['result' => 'locked'], 429);
        }
        [$gift] = $this->findAvailable($token);
        if (!$gift) return response()->json(['result' => 'not_found'], 404);

        $result = RecipientVerification::verify($gift, $validated['code'], $request);
        return response()->json([
            'result' => $result,
            'ticket' => $result === 'ok' ? RecipientVerification::issueTicket($gift) : null,
        ], $result === 'ok' ? 200 : 422);
    }

    /* ------------------------------------------------------------------ */

    private function revealPayload(object $gift): array
    {
        $name = $gift instanceof Gift ? $gift->revealedName() : (trim((string)$gift->sender_name) ?: 'A friend');
        return [
            'anonymous' => $gift instanceof Gift && $gift->isAnonymous(),
            'guess_result' => $gift instanceof Gift ? $gift->guess_result : null,
            'sender_name' => $name,
            'sender_first' => explode(' ', $name)[0],
            'currency' => $gift->currency,
            'amount' => (float)$gift->amount,
            'item' => $gift->item,
            'status' => $gift->status,
            'redeemed' => $gift->status === 'Redeemed',
            'sorry' => $gift instanceof Gift ? $gift->isSorry() : ($gift->occasion ?? null) === 'Sorry',
            'whisper_type' => $gift->whisper_type ?? null,
            'free' => (float)$gift->amount <= 0 && empty($gift->item),
            'forgiveness' => $gift instanceof Gift ? $gift->forgiveness : null,
            'reveal_on_forgive' => $gift instanceof Gift && $gift->isAnonymous() && $gift->reveal_on_forgive,
            'paid_reveal' => $gift instanceof Gift
                ? (\App\Services\PaidReveal::eligible($gift) ? $this->revealPrice(request()) : null)
                : (!empty($gift->whisper_type) ? $this->revealPrice(request()) : null),
            // Guesses ran out: 2 new ones unlock on this date (or pay now).
            'next_round_at' => $gift instanceof Gift && $gift->isAnonymous() && $gift->guess_result === 'out' ? $gift->guess_round_at?->toISOString() : null,
            // Sent from a link without an account: no name to guess or unlock until they join.
            'unclaimed' => $gift instanceof Gift && $gift->whisper_type && !$gift->sender_id && $gift->claim_token !== null,
            // A physical gift from a partner vendor: what it is and where delivery stands.
            'physical' => $gift instanceof Gift && $gift->item ? \App\Services\PhysicalGifts::forReveal($gift) : null,
        ];
    }

    private function revealPrice(Request $request): ?string
    {
        if (!\App\Services\PaidReveal::enabled()) return null;
        $user = $request->user() ?? \Illuminate\Support\Facades\Auth::guard('sanctum')->user();
        return \App\Services\PaidReveal::quote(\App\Services\PaidReveal::currencyFor($request, $user))['label'];
    }

    /**
     * Sorry Whisper: the recipient answers. forgiven | time | stop.
     * Only after the reveal, so they've read the apology first.
     */
    public function forgive(Request $request, string $token): JsonResponse
    {
        if ($this->limit($request, 'reveal-forgive', 10)) {
            return response()->json(['error' => 'rate_limited'], 429);
        }
        if ($this->isDemo($token)) {
            $d = $this->demo($token);
            $answers = \App\Support\WhisperTypes::answers($d['whisper_type'] ?? 'sorry');
            $v = $request->validate(['answer' => 'required|in:' . implode(',', $answers)]);
            return response()->json(['forgiveness' => $v['answer'], 'demo' => true]
                + ($v['answer'] === $answers[0] ? ['sender_name' => $d['sender_name'], 'sender_first' => explode(' ', $d['sender_name'])[0]] : []));
        }

        [$gift] = $this->findAvailable($token);
        if (!$gift || (!$gift->isWhisper() && !$gift->isSorry())) return response()->json(['error' => 'not_found'], 404);
        $v = $request->validate(['answer' => 'required|in:' . implode(',', \App\Services\Whispers::allowedAnswers($gift))]);
        if (!$gift->revealed_at) return response()->json(['error' => 'not_revealed'], 409);

        return response()->json(\App\Services\Whispers::answer($gift, $v['answer']));
    }

    /** @return array{0: ?Gift, 1: array} */
    private function findAvailable(string $token): array
    {
        $gift = Gift::where('token', $token)->first();

        if (!$gift || in_array($gift->status, ['Awaiting Payment', 'Cancelled', 'Refunded'], true)) {
            return [null, ['error' => 'not_found', 'message' => "This gift couldn't be found or is no longer available. Check the link, or ask the sender to share it again."]];
        }
        if ($gift->expires_at && $gift->expires_at->isPast() && $gift->status !== 'Redeemed') {
            return [null, ['error' => 'expired', 'message' => 'This gift link has expired. Ask the sender to get in touch with Giftnify support.']];
        }
        return [$gift, []];
    }

    private function progress(?string $status): int
    {
        return self::PROGRESS[$status] ?? 0;
    }

    private function isDemo(string $token): bool
    {
        return str_starts_with($token, 'demo-');
    }

    private function limit(Request $request, string $bucket, int $perMinute): bool
    {
        $key = "{$bucket}:{$request->ip()}";
        if (RateLimiter::tooManyAttempts($key, $perMinute)) return true;
        RateLimiter::hit($key, 60);
        return false;
    }
}
