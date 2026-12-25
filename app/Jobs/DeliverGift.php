<?php

namespace App\Jobs;

use App\Models\Gift;
use App\Services\DeliveryService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

/**
 * Sends the sealed gift link to the recipient after payment is confirmed.
 * Never reveals the sender or the exact value. Retries with backoff.
 *
 * Scheduled gifts ("Birthday Bomb") get two messages: a teaser now
 * ("Something is coming… unlocks at 12:00 AM") and the gift itself when it
 * unlocks, sent by the `giftnify:release-scheduled` command (every minute).
 */
class DeliverGift implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 5;

    public function __construct(public string $token)
    {
    }

    public function backoff(): array
    {
        return [30, 120, 600, 1800];
    }

    public function handle(): void
    {
        $gift = Gift::where('token', $this->token)->first();
        if (!$gift || $gift->status === 'Awaiting Payment' || $gift->delivery_status === 'sent') {
            return;
        }

        // The receiver's bell, if they have an account (their gift link page, or the email/phone it was sent to).
        if (!$gift->isLocked()) {
            $for = $gift->recipient_user_id ?: \App\Services\Notify::userForContact($gift->recipient_contact);
            if ($for && $for !== $gift->sender_id && !\Illuminate\Support\Facades\DB::table('user_notifications')->where('user_id', $for)->where('link', '/gift/' . $gift->token)->exists()) {
                $wt = $gift->whisper_type ? \App\Support\WhisperTypes::public($gift->whisper_type) : null;
                \App\Services\Notify::send($for, 'gift_received',
                    $wt ? "Someone sent you a {$wt['label']} Whisper" : ($gift->recipient_user_id ? 'Someone just Giftnified you' : 'You got a mystery gift'),
                    $wt ? 'Read it, then guess who.' : 'Open it to see what it is, and who it is from.',
                    '/gift/' . $gift->token, $wt ? 'whisper' : 'gift');
            }
        }

        if ($gift->delivery === 'Link' || !$gift->recipient_contact) {
            $gift->update(['delivery_status' => 'manual']);
            return;
        }

        $link = route('reveal.show', ['token' => $gift->token]);
        $name = trim(explode(' ', (string)$gift->recipient_name)[0]) ?: 'there';
        $teaser = $gift->valueTeaser();

        // Scheduled: the teaser goes now; the gift itself when it unlocks.
        if ($gift->isLocked()) {
            if (!$gift->teaser_sent_at) {
                $when = $gift->unlock_at->copy()->setTimezone(config('app.display_timezone', 'Africa/Lagos'))->format('D j M, g:i A');
                if ($gift->delivery === 'Email') {
                    DeliveryService::sendEmail($gift->recipient_contact, 'Something is coming…', 'emails.teaser', [
                        'name' => $name, 'occasion' => $gift->occasion, 'when' => $when, 'teaser' => $teaser, 'link' => $link,
                    ]);
                } else {
                    $text = "Hi {$name}, something is coming… Someone scheduled a mystery gift for you on Giftnify. It unlocks {$when}." .
                        ($teaser ? " {$teaser}" : '') . " Watch the countdown: {$link}";
                    if ($gift->delivery === 'WhatsApp') {
                        DeliveryService::sendWhatsApp($gift->recipient_contact, 'giftnify_gift_teaser', [$name, $when], 'gift/' . $gift->token, $text, $gift->token);
                    } else {
                        DeliveryService::sendText($gift->delivery, $gift->recipient_contact, $text);
                    }
                }
                $gift->update(['teaser_sent_at' => now(), 'delivery_status' => 'scheduled', 'delivery_error' => null]);
            }
            return;
        }

        $creatorGift = (bool)$gift->recipient_user_id;
        $sorry = $gift->isSorry();
        $whisper = $gift->whisper_type ? \App\Support\WhisperTypes::public($gift->whisper_type) : null;
        if ($gift->delivery === 'Email') {
            $subject = $whisper ? "Someone sent you a {$whisper['label']} Whisper {$whisper['emoji']}"
                : ($sorry ? 'Someone sent you an Apology Whisper 🤍' : ($creatorGift ? 'Someone just Giftnified you' : 'You got a mystery gift'));
            DeliveryService::sendEmail($gift->recipient_contact, $subject, 'emails.gift', [
                'sorry' => $sorry && !$whisper,
                'whisper' => $whisper,
                'free' => $gift->isFree(),
                'name' => $name,
                'occasion' => $gift->occasion,
                'hint' => $gift->reveal_mode === 'guess' ? null : $gift->sender_hint,
                'game' => $gift->reveal_mode === 'guess',
                'teaser' => $teaser,
                'link' => $link,
            ]);
        } else {
            $hint = $gift->reveal_mode === 'guess'
                ? ' Can you guess who sent it? You get 3 tries.'
                : ($gift->sender_hint ? " Hint: {$gift->sender_hint}" : '');
            $text = $whisper
                ? "Hi {$name}, someone sent you an anonymous {$whisper['label']} Whisper {$whisper['emoji']} on Giftnify" . ($gift->isFree() ? '' : ', with a gift') . ". Can you guess who? Read it here: {$link}"
                : ($sorry
                ? "Hi {$name}, someone sent you an Apology Whisper on Giftnify: an apology, with a gift. Read it here: {$link}"
                : "Hi {$name}, someone sent you a mystery gift on Giftnify." . ($teaser ? " {$teaser}" : '') . "{$hint} Open it here: {$link}");
            if ($gift->delivery === 'WhatsApp') {
                // Giftnify's own number: approved templates with an "Open" button.
                $line = $sorry ? "It's an apology, with a gift." : trim(($teaser ?: 'It comes with a personal message.') . $hint);
                [$template, $params] = $whisper
                    ? ['giftnify_whisper', [$name, $whisper['label']]]
                    : ['giftnify_gift_arrived', [$name, $line]];
                DeliveryService::sendWhatsApp($gift->recipient_contact, $template, $params, 'gift/' . $gift->token, $text, $gift->token);
            } else {
                DeliveryService::sendText($gift->delivery, $gift->recipient_contact, $text);
            }
        }

        $gift->update(['delivery_status' => 'sent', 'delivered_at' => now(), 'delivery_error' => null]);
    }

    public function failed(\Throwable $e): void
    {
        Gift::where('token', $this->token)->update([
            'delivery_status' => 'failed',
            'delivery_error' => mb_substr($e->getMessage(), 0, 250),
        ]);
    }
}
