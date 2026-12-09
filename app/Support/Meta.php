<?php

namespace App\Support;

use App\Models\User;
use App\Services\WhisperLinks;
use Illuminate\Support\Facades\View;

/**
 * Link previews: the title, description and picture WhatsApp, X, Instagram,
 * iMessage and others show when a Giftnify link is shared.
 */
class Meta
{
    public static function set(array $meta): void
    {
        View::share('meta', $meta);
    }

    private static function first(User $u): string
    {
        return explode(' ', trim((string)$u->name))[0] ?: (string)$u->username;
    }

    public static function forWhisper(User $u): void
    {
        $prompt = WhisperLinks::prompt($u);
        self::set([
            'title' => '@' . $u->username . ': ' . $prompt . ' 🤫',
            'description' => 'Send ' . self::first($u) . ' an anonymous whisper. They\'ll never know it was you… unless they guess.',
            'image' => url('/og/w/' . $u->username . '.jpg') . '?v=' . substr(md5($prompt . $u->name), 0, 8),
            'url' => url('/w/' . $u->username),
        ]);
    }

    public static function forGift(User $u): void
    {
        self::set([
            'title' => 'Giftnify ' . self::first($u) . ' 🎁 Send ' . self::first($u) . ' a mystery gift',
            'description' => $u->bio ? mb_substr($u->bio, 0, 150) : 'Surprise ' . self::first($u) . ' with a mystery gift. Add a note, a voice message or a video. It stays a secret until they open it.',
            'image' => url('/og/u/' . $u->username . '.jpg') . '?v=' . substr(md5($u->name . $u->bio . $u->avatar_url), 0, 8),
            'url' => url('/@' . $u->username),
        ]);
    }
}
