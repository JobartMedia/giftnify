<?php

namespace App\Services;

use App\Jobs\DeliverGift;
use App\Models\Gift;
use App\Models\User;
use App\Support\WhisperTypes;
use Illuminate\Support\Str;

/**
 * Whispers: anonymous messages (crush, sorry, birthday…) with an optional gift.
 *
 * The receiver reads it, guesses who sent it from up to 3 hints, then answers
 * (forgive / it's mutual / this made my day…, or "please stop"). The sender
 * is told. Rules that keep it kind:
 *  - after "please stop", that sender can't whisper that person again;
 *  - while a whisper is unanswered, the sender waits a day before another;
 *  - at most 20 whispers a day per sender.
 */
class Whispers
{
    public const WAIT_HOURS = 24;
    public const DAILY_LIMIT = 20;
    private const UNPAID = ['Awaiting Payment', 'Cancelled', 'Refunded'];

    /** Why this sender can't whisper this contact now, or null. */
    public static function blockedReason(User $sender, ?string $contact): ?string
    {
        $today = Gift::where('sender_id', $sender->id)->whereNotNull('whisper_type')
            ->where('created_at', '>', now()->subDay())->count();
        if ($today >= self::DAILY_LIMIT) {
            return "You've sent a lot of whispers today. Try again tomorrow.";
        }

        $contact = trim((string)$contact);
        if ($contact === '') return null;

        $previous = Gift::where('sender_id', $sender->id)->whereNotNull('whisper_type')
            ->whereNotIn('status', self::UNPAID)
            ->where(\DB::raw('lower(recipient_contact)'), strtolower($contact));

        if ((clone $previous)->where('forgiveness', 'stop')->exists()) {
            return "They asked not to receive more whispers from you. Please give them space.";
        }
        $waiting = (clone $previous)->whereNull('forgiveness')->where('created_at', '>', now()->subHours(self::WAIT_HOURS))->latest()->first();
        if ($waiting) {
            $when = $waiting->created_at->addHours(self::WAIT_HOURS)->setTimezone('Africa/Lagos')->format('g:ia \o\n D j M');
            return "You whispered them recently. Give them a little time to answer. You can send another after {$when}.";
        }
        return null;
    }

    /**
     * Create a whisper. Free ones are delivered right away; with a gift, the
     * sender pays first (same checkout as any gift).
     *
     * @return array{gift: Gift, error: ?string}
     */
    public static function create(User $sender, array $v): array
    {
        $type = $v['type'];
        $contact = DeliveryService::normalizeContact($v['delivery'], $v['recipient_contact'] ?? null);

        $senderName = $sender->name ?: Str::before($sender->email, '@');
        [$hints, $hintError] = GuessGame::cleanHints($v['hints'] ?? [], $senderName, []);
        if ($hintError) return ['gift' => null, 'error' => $hintError];
        if (!$hints) return ['gift' => null, 'error' => 'Add at least one hint so they can guess who you are.'];

        $amount = round((float)($v['amount'] ?? 0), 2);
        $free = $amount <= 0;

        $gift = Gift::create([
            'token' => Gift::generateSecureToken(12),
            'sender_id' => $sender->id,
            'sender_name' => $senderName,
            'recipient_name' => trim($v['recipient_name']),
            'recipient_contact' => $contact,
            'occasion' => WhisperTypes::label($type),
            'whisper_type' => $type,
            'sender_hint' => $hints[0],
            'message_type' => 'text',
            'message_text' => trim($v['message']),
            'currency' => strtoupper($v['currency'] ?? 'NGN'),
            'amount' => $free ? 0 : $amount,
            'delivery' => $v['delivery'],
            'status' => $free ? 'Sent' : 'Awaiting Payment',
            'expires_at' => now()->addDays(90),
            'reveal_mode' => 'guess',
            'guess_hints' => $hints,
            'guess_answers' => [],
            'value_teaser' => 'mystery',
            'reveal_on_forgive' => (bool)($v['reveal_on_answer'] ?? false),
            'sorry_level' => $type === 'sorry' && in_array($v['level'] ?? null, ['small', 'serious', 'big'], true) ? $v['level'] : null,
        ]);

        if ($free && $gift->delivery !== 'Link') {
            DeliverGift::dispatch($gift->token);
        }
        return ['gift' => $gift, 'error' => null];
    }

    /**
     * Record the receiver's answer and tell the sender.
     *
     * @return array{forgiveness: string, sender_name?: string, sender_first?: string}
     */
    public static function answer(Gift $gift, string $answer): array
    {
        $changed = $gift->forgiveness !== $answer;
        $wasHidden = $gift->isAnonymous();
        $gift->update(['forgiveness' => $answer, 'forgiveness_at' => now()]);
        if ($changed) self::notifySender($gift);

        $out = ['forgiveness' => $answer];
        // A hidden sender who chose "show my name if they say yes".
        if ($wasHidden && !$gift->isAnonymous()) {
            $out['sender_name'] = $gift->sender_name;
            $out['sender_first'] = explode(' ', trim((string)$gift->sender_name))[0];
        }
        return $out;
    }

    public static function allowedAnswers(Gift $gift): array
    {
        return WhisperTypes::answers($gift->whisper_type ?: 'sorry');
    }

    public static function notifySender(Gift $gift): void
    {
        $sender = $gift->sender_id ? User::find($gift->sender_id) : null;
        if (!$sender) return;
        $first = explode(' ', trim((string)$gift->recipient_name))[0] ?: 'They';

        [$subject, $body] = match ($gift->forgiveness) {
            'forgiven' => ["{$first} forgave you ❤️", 'Your Apology Whisper landed. Now follow it up: a call, a visit, or simply doing what you promised.'],
            'mutual' => ["{$first} says the feeling's mutual 💘", $gift->reveal_on_forgive ? 'They now know it was you. Your move: say hi!' : "They don't know it's you yet. Send another whisper, or tell them yourself."],
            'friends' => ["{$first} answered your Crush Whisper", "They'd like to stay friends. That took courage to send, and it was kind of them to answer honestly."],
            'love' => ["Your whisper made {$first}'s day ❤️", 'They read it and sent you a heart back.'],
            'time' => ["{$first} saw your Apology Whisper", "They're not ready yet, and that's okay. Give them space; we'll tell you if that changes."],
            'stop' => ["{$first} asked for space", "They've asked not to receive more whispers from you. Please respect that."],
            default => [null, null],
        };
        if (!$subject) return;

        Notify::send($sender->id, 'whisper_answer', trim(preg_replace('/[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}\x{FE0F}]/u', '', $subject)), $body, '/activity', $gift->forgiveness === 'stop' ? 'whisper' : 'heart');

        if (!$sender->email) return;
        try {
            DeliveryService::sendEmail($sender->email, $subject, 'emails.sorry-answer', [
                'name' => explode(' ', trim((string)$sender->name))[0],
                'headline' => $subject,
                'body' => $body,
                'answer' => $gift->forgiveness,
                'link' => url('/gifts'),
            ]);
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /** What the sender sees in their gift list. */
    public static function status(Gift $gift): ?string
    {
        if (!$gift->isWhisper() && !$gift->isSorry()) return null;
        if (in_array($gift->status, self::UNPAID, true)) return null;
        return match ($gift->forgiveness) {
            'forgiven' => 'Forgiven ❤️',
            'mutual' => "It's mutual 💘",
            'friends' => 'Just friends 🤝',
            'love' => 'Made their day ❤️',
            'time' => 'Needs some time',
            'stop' => 'Asked for space',
            default => match ($gift->guess_result) {
                'correct' => 'They guessed you!',
                'out', 'skipped' => "Read · didn't guess you",
                default => $gift->revealed_at ? 'Read · no answer yet'
                    : (in_array($gift->status, ['Opened', 'Message Viewed'], true) ? 'Opened' : 'Not opened yet'),
            },
        };
    }
}
