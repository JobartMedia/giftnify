<?php

namespace App\Services;

use App\Models\Gift;
use App\Models\User;
use Illuminate\Support\Str;

/**
 * Personal whisper links, like NGL: giftnify.app/w/{username}. Anyone can send
 * the owner an anonymous message, even before signing up: a guest gets a claim
 * token, and signing up later attaches the whisper to their account (so the
 * owner can guess them, and they hear how it landed). The owner reads it, gets
 * two hints to guess who it was, and can pay a small fee to find out.
 */
class WhisperLinks
{
    public const PROMPTS = [
        'send me anonymous whispers',
        'tell me something you never told me',
        'what do you really think of me?',
        'tell me your secret crush',
        'rate me 1 to 10, honestly',
        'ask me anything',
        'tell me a secret',
        'what was your first impression of me?',
    ];

    /** Per sender per receiver per day, so a link can't be flooded. */
    public const PER_RECEIVER_DAILY = 5;

    public static function prompt(User $u): string
    {
        return $u->whisper_prompt && trim($u->whisper_prompt) !== '' ? $u->whisper_prompt : self::PROMPTS[0];
    }

    /** Every user gets a link: makes a username from their name the first time. */
    public static function ensureUsername(User $u): string
    {
        if ($u->username) return $u->username;
        $base = Str::of(Str::ascii((string)($u->name ?: Str::before((string)$u->email, '@'))))->lower()->replaceMatches('/[^a-z0-9]+/', '')->limit(18, '')->toString();
        if (mb_strlen($base) < 3) $base = 'giftnify';
        $name = $base;
        for ($i = 0; in_array($name, Profiles::RESERVED, true) || User::where('username', $name)->where('id', '!=', $u->id)->exists(); $i++) {
            $name = $base . random_int(10, 9999);
            if ($i > 20) { $name = $base . Str::lower(Str::random(6)); break; }
        }
        $u->forceFill(['username' => $name])->save();
        return $name;
    }

    public static function find(string $username): ?User
    {
        return User::where('username', $username)->first();
    }

    public static function count(User $owner): int
    {
        return Gift::where('recipient_user_id', $owner->id)->whereNotNull('link_prompt')->count();
    }

    /** What anyone visiting the link sees. Never an email, phone or full name. */
    public static function publicProfile(User $owner): array
    {
        return [
            'username' => $owner->username,
            'first_name' => explode(' ', trim((string)$owner->name))[0] ?: $owner->username,
            'initial' => mb_strtoupper(mb_substr((string)($owner->name ?: $owner->username), 0, 1)),
            'prompt' => self::prompt($owner),
            'count' => self::count($owner),
            'open' => (bool)($owner->whisper_link_on ?? true),
        ];
    }

    /**
     * Send an anonymous message through the owner's link.
     * @return array{gift: ?Gift, error: ?string}
     */
    public static function send(?User $sender, User $owner, string $message, array $hints, ?string $prompt, ?string $ipHash = null): array
    {
        if (!($owner->whisper_link_on ?? true)) return ['gift' => null, 'error' => "@{$owner->username} isn't taking whispers right now."];
        if ($sender && $sender->id === $owner->id) return ['gift' => null, 'error' => "This is your own link. Share it so friends can whisper you."];
        if (!$sender && !$ipHash) return ['gift' => null, 'error' => 'Please try again.'];

        $mine = fn () => $sender
            ? Gift::where('sender_id', $sender->id)
            : Gift::where('sender_ip_hash', $ipHash)->whereNull('sender_id');

        $today = $mine()->whereNotNull('whisper_type')->where('created_at', '>', now()->subDay())->count();
        if ($today >= Whispers::DAILY_LIMIT) return ['gift' => null, 'error' => "You've sent a lot of whispers today. Try again tomorrow."];

        $toOwner = $mine()->where('recipient_user_id', $owner->id)->whereNotNull('whisper_type');
        $stopped = (clone $toOwner)->where('forgiveness', 'stop')->exists()
            || ($ipHash && Gift::where('sender_ip_hash', $ipHash)->where('recipient_user_id', $owner->id)->where('forgiveness', 'stop')->exists());
        if ($stopped) {
            return ['gift' => null, 'error' => 'They asked not to receive more whispers from you. Please give them space.'];
        }
        if ((clone $toOwner)->where('created_at', '>', now()->subDay())->count() >= self::PER_RECEIVER_DAILY) {
            return ['gift' => null, 'error' => "You've whispered @{$owner->username} a lot today. Try again tomorrow."];
        }

        // Guests have no name yet: their name hints are added when they claim the whisper.
        $senderName = $sender ? ($sender->name ?: Str::before((string)$sender->email, '@')) : 'Anonymous';
        [$clean, $err] = GuessGame::cleanHints($hints, $sender ? $senderName : '', []);
        if ($err) return ['gift' => null, 'error' => $err];
        if ($sender) $clean = GuessGame::autoHints($senderName, $clean);

        $prompt = $prompt && in_array($prompt, array_merge(self::PROMPTS, [self::prompt($owner)]), true) ? $prompt : self::prompt($owner);

        $gift = Gift::create([
            'token' => Gift::generateSecureToken(12),
            'sender_id' => $sender?->id,
            'sender_name' => $senderName,
            'claim_token' => $sender ? null : Str::random(48),
            'sender_ip_hash' => $ipHash,
            'recipient_user_id' => $owner->id,
            'recipient_name' => explode(' ', trim((string)$owner->name))[0] ?: $owner->username,
            'recipient_contact' => $owner->email,
            'occasion' => 'Anonymous message',
            'whisper_type' => 'confess',
            'link_prompt' => $prompt,
            'sender_hint' => $clean[0] ?? null,
            'message_type' => 'text',
            'message_text' => trim($message),
            'currency' => 'NGN',
            'amount' => 0,
            'delivery' => 'Link',
            'status' => 'Sent',
            'expires_at' => now()->addYear(),
            'reveal_mode' => 'guess',
            'guess_hints' => $clean,
            'guess_answers' => [],
            'value_teaser' => 'mystery',
            'reveal_on_forgive' => false,
        ]);

        Notify::send($owner->id, 'whisper_received', 'New anonymous message', "Someone answered \"{$prompt}\". Read it, then guess who.", '/gift/' . $gift->token, 'whisper');
        if ($owner->email) {
            try {
                DeliveryService::sendEmail($owner->email, 'You have a new anonymous message 🤫', 'emails.notice', [
                    'line' => "Someone answered \"{$prompt}\". Open it, then try to guess who sent it.",
                    'link' => route('reveal.show', ['token' => $gift->token]),
                    'cta' => 'Read it',
                ]);
            } catch (\Throwable) {
                // Email not set up: the message still waits in their inbox.
            }
        }
        return ['gift' => $gift, 'error' => null];
    }

    /**
     * A guest signed up after whispering: attach their whispers to the account,
     * so the receiver can guess them and they hear how it landed.
     * @param string[] $tokens
     */
    public static function claim(User $u, array $tokens): int
    {
        $tokens = array_values(array_filter($tokens, fn ($t) => is_string($t) && strlen($t) === 48));
        if (!$tokens) return 0;
        $name = $u->name ?: Str::before((string)$u->email, '@');
        $n = 0;
        foreach (Gift::whereIn('claim_token', $tokens)->whereNull('sender_id')->get() as $g) {
            if ($g->recipient_user_id === $u->id) { $g->forceFill(['claim_token' => null])->save(); continue; }
            $g->forceFill([
                'sender_id' => $u->id,
                'sender_name' => $name,
                'guess_hints' => GuessGame::autoHints($name, (array)($g->guess_hints ?? [])),
                'claim_token' => null,
            ]);
            $g->sender_hint = $g->guess_hints[0] ?? null;
            $g->save();
            $n++;
        }
        return $n;
    }

    /** Whispers addressed to this user: through their link, or sent to their email/phone. */
    public static function inbox(User $u): array
    {
        $email = strtolower((string)$u->email);
        $phone = $u->phone_key ?? null;
        $gifts = Gift::whereNotNull('whisper_type')
            ->whereNotIn('status', ['Awaiting Payment', 'Cancelled', 'Refunded'])
            ->where(function ($q) use ($u, $email, $phone) {
                $q->where('recipient_user_id', $u->id);
                if ($email !== '') $q->orWhere(\DB::raw('lower(recipient_contact)'), $email);
                if ($phone) $q->orWhere('recipient_contact', 'like', '%' . $phone);
            })
            ->where(fn ($q) => $q->whereNull('unlock_at')->orWhere('unlock_at', '<=', now()))
            ->latest()->limit(100)->get();

        return $gifts->map(function (Gift $g) {
            $hidden = $g->isAnonymous();
            return [
                'token' => $g->token,
                'prompt' => $g->link_prompt,
                'type' => $g->whisper_type,
                'label' => \App\Support\WhisperTypes::label((string)$g->whisper_type),
                'preview' => Str::limit((string)$g->message_text, 90),
                'new' => !$g->revealed_at && !in_array($g->status, ['Opened', 'Unlocked', 'Redeemed'], true),
                'answered' => $g->forgiveness,
                'from' => $hidden ? null : explode(' ', trim((string)$g->sender_name))[0],
                'guessed' => $g->guess_result === 'correct',
                'paid_reveal' => (bool)$g->reveal_paid_at,
                'has_gift' => !$g->isFree(),
                'at' => $g->created_at?->toISOString(),
            ];
        })->all();
    }

    public static function updateSettings(User $u, array $v): void
    {
        $data = [];
        if (array_key_exists('prompt', $v)) {
            $p = trim(preg_replace('/\s+/', ' ', strip_tags((string)$v['prompt'])) ?? '');
            $data['whisper_prompt'] = $p !== '' ? mb_substr($p, 0, 120) : null;
        }
        if (array_key_exists('open', $v)) $data['whisper_link_on'] = (bool)$v['open'];
        if ($data) $u->forceFill($data)->save();
    }
}
