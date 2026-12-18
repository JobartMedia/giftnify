<?php

namespace App\Services;

use App\Models\CmsSetting;
use App\Support\WhisperTypes;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Everything staff can edit in Admin → Site content & media: home page text,
 * feature switches, Whisper pictures and wording, and the background music
 * library for video and voice messages. Website and app read the same values.
 */
class SiteContent
{
    public const TEXT = [
        'home_headline' => 'More than a gift.',
        'home_headline_accent' => "It's a feeling.",
        'home_subtitle' => 'Send a mystery gift with a private video, voice note or letter. The sender and the gift stay hidden until your message plays.',
        'home_cta' => 'Send a mystery gift',
    ];

    public const FEATURES = [
        'require_install' => 'After someone sends a gift or whisper on the website, invite them to install the app',
        'require_account' => 'Sending, opening gifts and the AI need an account (browsing stays open)',
        'giftsense_ai' => 'GiftGenie AI (gift chat and Whisper helper)',
        'whisper' => 'Whisper (anonymous messages)',
        'video_messages' => 'Video messages',
        'voice_messages' => 'Voice messages',
        'background_music' => 'Background music on video and voice messages',
        'promo_codes' => 'Promo codes at checkout',
        'paid_reveal' => 'Whisper receivers can pay to reveal who sent it after 2 wrong guesses',
    ];

    /** Built-in tracks: original Giftnify music, generated for the app (no licences needed). */
    public const MUSIC = [
        'soft-piano' => ['title' => 'Soft Piano', 'mood' => 'Tender'],
        'warm-strings' => ['title' => 'Warm Strings', 'mood' => 'Emotional'],
        'music-box' => ['title' => 'Music Box', 'mood' => 'Sweet'],
        'afro-love' => ['title' => 'Afro Love', 'mood' => 'Romantic'],
        'lofi-heart' => ['title' => 'Lo-fi Heart', 'mood' => 'Chill'],
    ];

    public static function texts(): array
    {
        $out = [];
        foreach (self::TEXT as $k => $default) {
            $v = CmsSetting::get($k);
            $out[$k] = is_string($v) && trim($v) !== '' ? $v : $default;
        }
        return $out;
    }

    public static function features(): array
    {
        $f = (array)(CmsSetting::get('features', []) ?? []);
        return collect(self::FEATURES)->mapWithKeys(fn ($_, $k) => [$k => (bool)($f[$k] ?? true)])->all();
    }

    public static function whisper(): array
    {
        $w = (array)(CmsSetting::get('whisper_content', []) ?? []);
        return ['images' => (array)($w['images'] ?? []), 'types' => (array)($w['types'] ?? [])];
    }

    /** @return array<int, array{id: string, title: string, mood: string, url: string, builtin: bool, enabled: bool}> */
    public static function music(bool $all = false, bool $absolute = false): array
    {
        $m = (array)(CmsSetting::get('music_library', []) ?? []);
        $off = (array)($m['disabled'] ?? []);
        $list = [];
        foreach (self::MUSIC as $id => $t) {
            $list[] = ['id' => $id, 'title' => $t['title'], 'mood' => $t['mood'], 'url' => "/audio/music/{$id}.mp3", 'builtin' => true, 'enabled' => !in_array($id, $off, true)];
        }
        foreach ((array)($m['uploads'] ?? []) as $u) {
            $list[] = ['id' => $u['id'], 'title' => $u['title'], 'mood' => $u['mood'] ?? 'Custom', 'url' => route('music.file', $u['id'], $absolute), 'builtin' => false, 'enabled' => !in_array($u['id'], $off, true)];
        }
        return $all ? $list : array_values(array_filter($list, fn ($t) => $t['enabled']));
    }

    /** What the website pages and the app need. */
    public static function public(bool $absolute = false): array
    {
        return [
            'text' => self::texts(),
            'whisper' => self::whisper(),
            'features' => self::features(),
            'music' => self::features()['background_music'] ? self::music(false, $absolute) : [],
            'socials' => self::socials(),
            'sounds' => self::sounds($absolute),
        ];
    }

    /* ---------- Giftnify's social media (Admin → Site content) ---------- */

    public const SOCIALS = [
        'instagram' => ['label' => 'Instagram', 'base' => 'https://instagram.com/'],
        'tiktok' => ['label' => 'TikTok', 'base' => 'https://www.tiktok.com/@'],
        'x' => ['label' => 'X (Twitter)', 'base' => 'https://x.com/'],
        'facebook' => ['label' => 'Facebook', 'base' => 'https://facebook.com/'],
        'youtube' => ['label' => 'YouTube', 'base' => 'https://youtube.com/@'],
        'whatsapp' => ['label' => 'WhatsApp', 'base' => 'https://wa.me/'],
        'snapchat' => ['label' => 'Snapchat', 'base' => 'https://snapchat.com/add/'],
        'threads' => ['label' => 'Threads', 'base' => 'https://www.threads.net/@'],
        'linkedin' => ['label' => 'LinkedIn', 'base' => 'https://www.linkedin.com/company/'],
        'telegram' => ['label' => 'Telegram', 'base' => 'https://t.me/'],
    ];

    /** Only the ones that have a link, in display order. @return array<string,string> */
    public static function socials(): array
    {
        $s = (array)(CmsSetting::get('socials', []) ?? []);
        return array_filter(array_intersect_key(array_merge(array_fill_keys(array_keys(self::SOCIALS), ''), $s), self::SOCIALS));
    }

    /** Accepts full links or just a handle ("@giftnify", WhatsApp number). @return array<string,string> errors */
    public static function saveSocials(array $in): array
    {
        $out = [];
        $errors = [];
        foreach (self::SOCIALS as $k => $def) {
            $v = trim((string)($in[$k] ?? ''));
            if ($v === '') continue;
            if (!preg_match('#^https?://#i', $v)) {
                $handle = ltrim($v, '@');
                if ($k === 'whatsapp') $handle = preg_replace('/\D+/', '', $handle);
                if ($handle === '' || preg_match('/\s/', $handle)) { $errors[$k] = "Enter a link or a {$def['label']} handle."; continue; }
                $v = $def['base'] . $handle;
            }
            if (!filter_var($v, FILTER_VALIDATE_URL) || !preg_match('#^https://#i', $v)) { $errors[$k] = "That {$def['label']} link doesn't look right (it should start with https://)."; continue; }
            $out[$k] = mb_substr($v, 0, 300);
        }
        if ($errors) return $errors;
        CmsSetting::updateOrCreate(['key' => 'socials'], ['value' => $out]);
        return [];
    }

    /* ---------- Notification sounds (Admin → Site content) ---------- */

    public const SOUNDS = [
        'whisper' => ['label' => 'Whisper notification', 'default' => '/sounds/whisper.mp3'],
        'general' => ['label' => 'Other notifications', 'default' => '/sounds/notify.mp3'],
    ];

    /** @return array<string,string> kind => url (uploaded, else the built-in sound) */
    public static function sounds(bool $absolute = false): array
    {
        $s = (array)(CmsSetting::get('notification_sounds', []) ?? []);
        $out = [];
        foreach (self::SOUNDS as $k => $def) {
            $u = $s[$k] ?? $def['default'];
            $out[$k] = $absolute && str_starts_with($u, '/') ? url($u) : $u;
        }
        return $out;
    }

    public static function setSound(string $kind, $file): void
    {
        $s = (array)(CmsSetting::get('notification_sounds', []) ?? []);
        if (!empty($s[$kind])) self::deleteUpload($s[$kind]);
        $path = $file->storeAs('site/sounds', $kind . '-' . Str::random(8) . '.' . ($file->extension() ?: 'mp3'), 'public');
        $s[$kind] = Storage::disk('public')->url($path);
        CmsSetting::updateOrCreate(['key' => 'notification_sounds'], ['value' => $s]);
    }

    public static function resetSound(string $kind): void
    {
        $s = (array)(CmsSetting::get('notification_sounds', []) ?? []);
        if (!empty($s[$kind])) self::deleteUpload($s[$kind]);
        unset($s[$kind]);
        CmsSetting::updateOrCreate(['key' => 'notification_sounds'], ['value' => $s]);
    }

    private static function deleteUpload(string $url): void
    {
        $rel = ltrim(Str::after((string)parse_url($url, PHP_URL_PATH), '/storage/'), '/');
        if ($rel !== '' && str_starts_with($rel, 'site/sounds/')) Storage::disk('public')->delete($rel);
    }

    public static function saveTexts(array $texts, array $features): void
    {
        foreach (self::TEXT as $k => $_) {
            if (array_key_exists($k, $texts)) {
                CmsSetting::updateOrCreate(['key' => $k], ['value' => mb_substr(trim((string)$texts[$k]), 0, 300)]);
            }
        }
        $f = (array)(CmsSetting::get('features', []) ?? []);
        foreach (self::FEATURES as $k => $_) {
            if (array_key_exists($k, $features)) $f[$k] = (bool)$features[$k];
        }
        CmsSetting::updateOrCreate(['key' => 'features'], ['value' => $f]);
    }

    public static function saveWhisperTypes(array $types): void
    {
        $w = self::whisper();
        foreach ($types as $type => $v) {
            if (!WhisperTypes::exists($type)) continue;
            $w['types'][$type] = [
                'tagline' => mb_substr(trim((string)($v['tagline'] ?? '')), 0, 120) ?: null,
                'heading' => mb_substr(trim((string)($v['heading'] ?? '')), 0, 120) ?: null,
            ];
        }
        CmsSetting::updateOrCreate(['key' => 'whisper_content'], ['value' => $w]);
    }

    public static function setWhisperImage(string $key, $file): void
    {
        $w = self::whisper();
        self::removeWhisperImage($key, false);
        $path = $file->storeAs('site/whisper', $key . '-' . Str::random(8) . '.' . $file->extension(), 'public');
        $w = self::whisper();
        $w['images'][$key] = Storage::disk('public')->url($path);
        CmsSetting::updateOrCreate(['key' => 'whisper_content'], ['value' => $w]);
    }

    public static function removeWhisperImage(string $key, bool $save = true): void
    {
        $w = self::whisper();
        $url = $w['images'][$key] ?? null;
        if ($url && ($p = strstr($url, '/storage/'))) Storage::disk('public')->delete(substr($p, strlen('/storage/')));
        unset($w['images'][$key]);
        if ($save || $url) CmsSetting::updateOrCreate(['key' => 'whisper_content'], ['value' => $w]);
    }

    public static function addMusic(string $title, string $mood, $file): void
    {
        $m = (array)(CmsSetting::get('music_library', []) ?? []);
        $id = 'u' . Str::lower(Str::random(10));
        $path = $file->storeAs('site/music', $id . '.' . ($file->extension() ?: 'mp3'), 'public');
        $m['uploads'][] = ['id' => $id, 'title' => mb_substr($title, 0, 40), 'mood' => mb_substr($mood ?: 'Custom', 0, 20), 'path' => $path];
        CmsSetting::updateOrCreate(['key' => 'music_library'], ['value' => $m]);
    }

    public static function musicPath(string $id): ?string
    {
        $m = (array)(CmsSetting::get('music_library', []) ?? []);
        foreach ((array)($m['uploads'] ?? []) as $u) if ($u['id'] === $id) return $u['path'];
        return null;
    }

    public static function toggleMusic(string $id, bool $enabled): void
    {
        $m = (array)(CmsSetting::get('music_library', []) ?? []);
        $off = array_values(array_diff((array)($m['disabled'] ?? []), [$id]));
        if (!$enabled) $off[] = $id;
        $m['disabled'] = $off;
        CmsSetting::updateOrCreate(['key' => 'music_library'], ['value' => $m]);
    }

    public static function deleteMusic(string $id): void
    {
        $m = (array)(CmsSetting::get('music_library', []) ?? []);
        $m['uploads'] = array_values(array_filter((array)($m['uploads'] ?? []), function ($u) use ($id) {
            if ($u['id'] !== $id) return true;
            Storage::disk('public')->delete($u['path']);
            return false;
        }));
        CmsSetting::updateOrCreate(['key' => 'music_library'], ['value' => $m]);
    }
}
