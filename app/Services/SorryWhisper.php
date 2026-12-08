<?php

namespace App\Services;

use App\Models\Gift;
use App\Models\User;

/**
 * Sorry Whisper: an apology with a gift.
 *
 * The recipient answers Forgive, Need some time, or Please stop, and the sender
 * is told. Two rules keep it kind: once someone says "please stop", that sender
 * can't send them another Sorry Whisper; and while one is still unanswered, the
 * sender waits a day before sending another.
 */
class SorryWhisper
{
    public const ANSWERS = ['forgiven', 'time', 'stop'];
    public const WAIT_HOURS = 24;
    private const UNPAID = ['Awaiting Payment', 'Cancelled', 'Refunded'];

    /** Why this sender can't send a Sorry Whisper to this contact now, or null. */
    public static function blockedReason(User $sender, ?string $contact): ?string
    {
        $contact = trim((string)$contact);
        if ($contact === '') return null;

        $previous = Gift::where('sender_id', $sender->id)->where('occasion', 'Sorry')
            ->whereNotIn('status', self::UNPAID)
            ->where(\DB::raw('lower(recipient_contact)'), strtolower($contact));

        if ((clone $previous)->where('forgiveness', 'stop')->exists()) {
            return 'They asked not to receive more Sorry Whispers from you. Please give them space.';
        }
        $waiting = (clone $previous)->whereNull('forgiveness')->where('created_at', '>', now()->subHours(self::WAIT_HOURS))->latest()->first();
        if ($waiting) {
            $when = $waiting->created_at->addHours(self::WAIT_HOURS)->setTimezone('Africa/Lagos')->format('g:ia \o\n D j M');
            return "You sent them a Sorry Whisper recently. Give them a little time to answer. You can send another after {$when}.";
        }
        return null;
    }

    /**
     * Record the recipient's answer and tell the sender.
     *
     * @return array{forgiveness: string, sender_name?: string, sender_first?: string}
     */
    public static function answer(Gift $gift, string $answer): array
    {
        $changed = $gift->forgiveness !== $answer;
        $gift->update(['forgiveness' => $answer, 'forgiveness_at' => now()]);
        if ($changed) self::notifySender($gift);

        $out = ['forgiveness' => $answer];
        // An anonymous sender who chose "show my name if they forgive me".
        if ($answer === 'forgiven' && $gift->isAnonymous() && $gift->reveal_on_forgive) {
            $out['sender_name'] = $gift->sender_name;
            $out['sender_first'] = explode(' ', trim((string)$gift->sender_name))[0];
        }
        return $out;
    }

    public static function notifySender(Gift $gift): void
    {
        $sender = $gift->sender_id ? User::find($gift->sender_id) : null;
        if (!$sender?->email) return;
        $first = explode(' ', trim((string)$gift->recipient_name))[0] ?: 'They';

        [$subject, $headline, $body] = match ($gift->forgiveness) {
            'forgiven' => [
                "{$first} forgave you ❤️",
                "{$first} forgave you ❤️",
                'Your Sorry Whisper landed. Now follow it up: a call, a visit, or simply doing what you promised.',
            ],
            'time' => [
                "{$first} saw your Sorry Whisper",
                "{$first} needs a little time",
                "They saw your apology and opened your gift. They're not ready yet, and that's okay. Give them space; we'll tell you if that changes.",
            ],
            'stop' => [
                "{$first} saw your Sorry Whisper",
                "{$first} asked for space",
                "They've asked not to receive more Sorry Whispers from you. Please respect that. Sometimes the kindest apology is giving someone room.",
            ],
            default => [null, null, null],
        };
        if (!$subject) return;

        try {
            DeliveryService::sendEmail($sender->email, $subject, 'emails.sorry-answer', [
                'name' => explode(' ', trim((string)$sender->name))[0],
                'headline' => $headline,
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
        if (!$gift->isSorry() || in_array($gift->status, self::UNPAID, true)) return null;
        return match ($gift->forgiveness) {
            'forgiven' => 'Forgiven ❤️',
            'time' => 'Needs some time',
            'stop' => 'Asked for space',
            default => $gift->revealed_at ? 'Seen · awaiting an answer'
                : (in_array($gift->status, ['Opened', 'Message Viewed'], true) ? 'Opened' : 'Not opened yet'),
        };
    }
}
