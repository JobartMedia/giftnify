<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * The notification bell. Things that happen for someone (their gift was opened,
 * a whisper arrived, they were guessed) are kept here and shown in the bell on
 * the website and the app. Never includes amounts or who sent an anonymous gift.
 */
class Notify
{
    private const KEEP = 200;

    public static function send(?string $userId, string $kind, string $title, ?string $body = null, ?string $link = null, string $icon = 'gift'): void
    {
        if (!$userId) return;
        try {
            DB::table('user_notifications')->insert([
                'user_id' => $userId, 'kind' => $kind, 'title' => mb_substr($title, 0, 160),
                'body' => $body !== null ? mb_substr($body, 0, 300) : null,
                'link' => $link ? self::path($link) : null, 'icon' => $icon,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            // Keep the list short.
            if (random_int(1, 20) === 1) {
                $cut = DB::table('user_notifications')->where('user_id', $userId)->orderByDesc('id')->skip(self::KEEP)->value('id');
                if ($cut) DB::table('user_notifications')->where('user_id', $userId)->where('id', '<=', $cut)->delete();
            }
        } catch (\Throwable $e) {
            report($e); // never break the action that triggered it
        }
    }

    /** Links are stored as paths so they work on the website and in the app. */
    private static function path(string $link): string
    {
        $p = parse_url($link);
        if (!isset($p['host'])) return $link;
        return ($p['path'] ?? '/') . (isset($p['query']) ? '?' . $p['query'] : '');
    }

    /** Someone with an account matching a gift's email or phone (the gift is for them). */
    public static function userForContact(?string $contact): ?string
    {
        $c = trim((string)$contact);
        if ($c === '') return null;
        if (filter_var($c, FILTER_VALIDATE_EMAIL)) return User::where('email', strtolower($c))->value('id');
        $key = BirthdayBook::phoneKey($c);
        return $key ? User::where('phone_key', $key)->value('id') : null;
    }

    public static function unread(User $u): int
    {
        try { return DB::table('user_notifications')->where('user_id', $u->id)->whereNull('read_at')->count(); } catch (\Throwable) { return 0; }
    }

    public static function list(User $u, int $limit = 30): array
    {
        return DB::table('user_notifications')->where('user_id', $u->id)->orderByDesc('id')->limit($limit)->get()
            ->map(fn ($n) => [
                'id' => $n->id, 'kind' => $n->kind, 'title' => $n->title, 'body' => $n->body, 'link' => $n->link,
                'icon' => $n->icon, 'read' => (bool)$n->read_at, 'at' => \Illuminate\Support\Carbon::parse($n->created_at)->toISOString(),
            ])->all();
    }

    /** @param int[]|null $ids null = all */
    public static function markRead(User $u, ?array $ids = null): void
    {
        $q = DB::table('user_notifications')->where('user_id', $u->id)->whereNull('read_at');
        if ($ids !== null) $q->whereIn('id', array_map('intval', $ids));
        $q->update(['read_at' => now(), 'updated_at' => now()]);
    }
}
