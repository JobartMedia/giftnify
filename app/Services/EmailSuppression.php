<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;

/**
 * The do-not-email list. Every Giftnify email checks it before sending
 * (except codes someone has just asked for). People join it by tapping
 * "Unsubscribe" in any email, or automatically when Brevo reports a hard
 * bounce, spam complaint, block or invalid address.
 */
class EmailSuppression
{
    public const REASONS = ['unsubscribed', 'hard_bounce', 'spam', 'blocked', 'invalid'];

    public static function normalize(string $email): string
    {
        return strtolower(trim($email));
    }

    public static function isSuppressed(string $email): bool
    {
        return DB::table('email_suppressions')->where('email', self::normalize($email))->exists();
    }

    public static function suppress(string $email, string $reason, string $source): void
    {
        $email = self::normalize($email);
        if ($email === '' || strlen($email) > 191) return;
        $reason = in_array($reason, self::REASONS, true) ? $reason : 'blocked';
        DB::table('email_suppressions')->updateOrInsert(
            ['email' => $email],
            ['reason' => $reason, 'source' => $source, 'updated_at' => now(), 'created_at' => now()],
        );
    }

    public static function remove(string $email): void
    {
        DB::table('email_suppressions')->where('email', self::normalize($email))->delete();
    }

    /** A permanent, signed link: only Giftnify can make one for an address. */
    public static function unsubscribeUrl(string $email): string
    {
        $e = rtrim(strtr(base64_encode(self::normalize($email)), '+/', '-_'), '=');
        return URL::signedRoute('email.unsubscribe', ['e' => $e]);
    }

    public static function decode(string $e): ?string
    {
        $email = base64_decode(strtr($e, '-_', '+/'), true);
        return $email && filter_var($email, FILTER_VALIDATE_EMAIL) ? self::normalize($email) : null;
    }

    /** Where Brevo posts bounces and complaints. The token is derived from the app key. */
    public static function webhookToken(): string
    {
        return substr(hash_hmac('sha256', 'brevo-webhook', (string)config('app.key')), 0, 32);
    }

    public static function webhookUrl(): string
    {
        return url('/webhook/brevo/' . self::webhookToken());
    }

    public static function count(): int
    {
        return DB::table('email_suppressions')->count();
    }
}
