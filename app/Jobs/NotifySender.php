<?php

namespace App\Jobs;

use App\Models\Gift;
use App\Services\DeliveryService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

/** Emails the sender when their gift is opened, revealed or replied to. */
class NotifySender implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(public string $token, public string $event)
    {
    }

    public function handle(): void
    {
        $gift = Gift::with('sender')->where('token', $this->token)->first();
        if (!$gift || !$gift->sender_id) return;

        $first = trim(explode(' ', (string)$gift->recipient_name)[0]) ?: 'They';
        $what = $gift->whisper_type ? 'whisper' : 'gift';
        [$subject, $line] = match ($this->event) {
            'opened' => ["{$first} is opening your {$what}", "{$first} just started your message."],
            'revealed' => ["{$first} found out it was you", "{$first} watched your message and saw it was from you."],
            'replied' => ["{$first} replied to your {$what}", "{$first} sent you a reply. Open Giftnify to read or hear it."],
            default => [null, null],
        };
        if (!$subject) return;

        // The bell, whether or not email is set up.
        \App\Services\Notify::send($gift->sender_id, 'gift_' . $this->event, $subject, $line, '/activity', $this->event === 'replied' ? 'heart' : ($gift->whisper_type ? 'whisper' : 'gift'));

        $email = $gift->sender?->email;
        if (!config('services.email_delivery') || !$email) return;

        DeliveryService::sendEmail($email, $subject, 'emails.notice', [
            'line' => $line,
            'link' => route('gifts.index'),
            'cta' => $this->event === 'replied' ? 'See their reply' : 'See your gifts',
        ]);
    }
}
