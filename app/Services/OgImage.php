<?php

namespace App\Services;

use App\Models\User;

/**
 * Link-preview pictures (1200×630) for shared links, drawn on the server so
 * WhatsApp, Instagram, X, Facebook and iMessage show a branded card:
 *  - whisper links (/w/name): an anonymous "?" avatar and the owner's question
 *  - gift links (/@name): the creator's photo or initial, name and "Giftnify me"
 * Cached by content, so a picture is redrawn only when the profile changes.
 */
class OgImage
{
    private const W = 1200;
    private const H = 630;
    private const VERSION = 'v6';

    private static function font(string $name): string
    {
        return resource_path("fonts/{$name}.ttf");
    }

    private static function cachePath(string $key): string
    {
        $dir = storage_path('app/og');
        if (!is_dir($dir)) @mkdir($dir, 0775, true);
        return $dir . '/' . $key . '.jpg';
    }

    /** Returns the path of a cached PNG for a whisper link. */
    public static function whisper(User $u): string
    {
        $prompt = WhisperLinks::prompt($u);
        $first = explode(' ', trim((string)$u->name))[0] ?: $u->username;
        $key = 'w-' . md5(self::VERSION . $u->username . $prompt . $first);
        $path = self::cachePath($key);
        if (!is_file($path)) self::drawWhisper($path, (string)$u->username, $first, $prompt);
        return $path;
    }

    /** Returns the path of a cached PNG for a gift ("Giftnify me") link. */
    public static function gift(User $u): string
    {
        $avatar = self::localAvatar($u->avatar_url);
        $key = 'g-' . md5(self::VERSION . $u->username . $u->name . $u->bio . ($avatar ? filemtime($avatar) : ''));
        $path = self::cachePath($key);
        if (!is_file($path)) self::drawGift($path, (string)$u->username, (string)($u->name ?: $u->username), (string)($u->bio ?? ''), $avatar);
        return $path;
    }

    /* ---------------- drawing ---------------- */

    private static function canvas()
    {
        $im = imagecreatetruecolor(self::W, self::H);
        imagealphablending($im, true);
        imagesavealpha($im, true);
        imageantialias($im, true);
        return $im;
    }

    private static function hex($im, string $hex, int $alpha = 0)
    {
        $hex = ltrim($hex, '#');
        return imagecolorallocatealpha($im, hexdec(substr($hex, 0, 2)), hexdec(substr($hex, 2, 2)), hexdec(substr($hex, 4, 2)), $alpha);
    }

    private static function vGradient($im, string $from, string $to): void
    {
        [$r1, $g1, $b1] = sscanf(ltrim($from, '#'), '%02x%02x%02x');
        [$r2, $g2, $b2] = sscanf(ltrim($to, '#'), '%02x%02x%02x');
        for ($y = 0; $y < self::H; $y++) {
            $t = $y / (self::H - 1);
            $c = imagecolorallocate($im, (int)($r1 + ($r2 - $r1) * $t), (int)($g1 + ($g2 - $g1) * $t), (int)($b1 + ($b2 - $b1) * $t));
            imageline($im, 0, $y, self::W, $y, $c);
        }
    }

    /** Soft radial glow made of stacked translucent circles. */
    private static function glow($im, int $cx, int $cy, int $r, string $hex, int $strength = 6): void
    {
        $steps = 90;
        for ($i = $steps; $i >= 1; $i--) {
            $rr = (int)($r * $i / $steps);
            $alpha = 127 - (int)round($strength * 0.11 * (1 - $i / $steps)) - 1;
            imagefilledellipse($im, $cx, $cy, $rr * 2, $rr * 2, self::hex($im, $hex, max(0, min(127, $alpha))));
        }
    }

    private static function roundRect($im, int $x1, int $y1, int $x2, int $y2, int $r, $color): void
    {
        imagefilledrectangle($im, $x1 + $r, $y1, $x2 - $r, $y2, $color);
        imagefilledrectangle($im, $x1, $y1 + $r, $x2, $y2 - $r, $color);
        imagefilledellipse($im, $x1 + $r, $y1 + $r, $r * 2, $r * 2, $color);
        imagefilledellipse($im, $x2 - $r, $y1 + $r, $r * 2, $r * 2, $color);
        imagefilledellipse($im, $x1 + $r, $y2 - $r, $r * 2, $r * 2, $color);
        imagefilledellipse($im, $x2 - $r, $y2 - $r, $r * 2, $r * 2, $color);
    }

    private static function textWidth(string $font, float $size, string $text): int
    {
        $b = imagettfbbox($size, 0, $font, $text);
        return (int)abs($b[2] - $b[0]);
    }

    /** Wraps text into at most $maxLines lines that fit $width; adds "…" if cut. */
    private static function wrap(string $font, float $size, string $text, int $width, int $maxLines): array
    {
        $words = preg_split('/\s+/u', trim($text)) ?: [];
        $lines = [];
        $line = '';
        foreach ($words as $w) {
            $try = $line === '' ? $w : "$line $w";
            if (self::textWidth($font, $size, $try) <= $width) { $line = $try; continue; }
            if ($line !== '') $lines[] = $line;
            $line = $w;
            if (count($lines) === $maxLines) break;
        }
        if (count($lines) < $maxLines && $line !== '') $lines[] = $line;
        $used = implode(' ', $lines);
        if (mb_strlen($used) < mb_strlen(trim($text)) && $lines) {
            $last = array_pop($lines);
            while ($last !== '' && self::textWidth($font, $size, $last . '…') > $width) $last = mb_substr($last, 0, -1);
            $lines[] = rtrim($last) . '…';
        }
        return $lines;
    }

    private static function text($im, string $font, float $size, int $x, int $y, $color, string $text): void
    {
        imagettftext($im, $size, 0, $x, $y, $color, $font, $text);
    }

    private static function pasteImage($im, string $file, int $x, int $y, int $w, int $h): void
    {
        if (!is_file($file)) return;
        $src = @imagecreatefromstring((string)file_get_contents($file));
        if (!$src) return;
        imagealphablending($src, true);
        imagecopyresampled($im, $src, $x, $y, 0, 0, $w, $h, imagesx($src), imagesy($src));
        imagedestroy($src);
    }

    /** Copies an image into a circle. */
    private static function pasteCircle($im, string $file, int $cx, int $cy, int $d): bool
    {
        $src = @imagecreatefromstring((string)@file_get_contents($file));
        if (!$src) return false;
        $sw = imagesx($src); $sh = imagesy($src); $s = min($sw, $sh);
        $tmp = imagecreatetruecolor($d, $d);
        imagealphablending($tmp, false); imagesavealpha($tmp, true);
        imagefill($tmp, 0, 0, imagecolorallocatealpha($tmp, 0, 0, 0, 127));
        imagecopyresampled($tmp, $src, 0, 0, (int)(($sw - $s) / 2), (int)(($sh - $s) / 2), $d, $d, $s, $s);
        $r = $d / 2;
        for ($y = 0; $y < $d; $y++) for ($x = 0; $x < $d; $x++) {
            if ((($x - $r + .5) ** 2 + ($y - $r + .5) ** 2) > $r * $r) imagesetpixel($tmp, $x, $y, imagecolorallocatealpha($tmp, 0, 0, 0, 127));
        }
        imagealphablending($im, true);
        imagecopy($im, $tmp, (int)($cx - $r), (int)($cy - $r), 0, 0, $d, $d);
        imagedestroy($tmp); imagedestroy($src);
        return true;
    }

    private static function sparkle($im, int $cx, int $cy, int $r, $color): void
    {
        $pts = [];
        for ($i = 0; $i < 8; $i++) {
            $a = M_PI / 4 * $i - M_PI / 2;
            $rr = $i % 2 === 0 ? $r : $r * 0.28;
            $pts[] = (int)($cx + cos($a) * $rr);
            $pts[] = (int)($cy + sin($a) * $rr);
        }
        imagefilledpolygon($im, $pts, $color);
    }

    private static function save($im, string $path): void
    {
        // JPEG: about a third of the PNG's size, so previews and shares load fast on mobile data.
        imageinterlace($im, true);
        imagejpeg($im, $path, 80);
        imagedestroy($im);
    }

    private static function drawWhisper(string $path, string $username, string $first, string $prompt): void
    {
        $im = self::canvas();
        self::vGradient($im, '#2A0B1F', '#12040D');
        self::glow($im, 220, 120, 520, '#E5007D', 70);
        self::glow($im, 1080, 600, 420, '#FFD27A', 40);
        // dot grid
        $dot = self::hex($im, '#FFFFFF', 118);
        for ($y = 20; $y < self::H; $y += 30) for ($x = 20; $x < self::W; $x += 30) imagefilledellipse($im, $x, $y, 3, 3, $dot);

        $display = self::font('Bricolage-ExtraBold');
        $bold = self::font('Manrope-Bold');
        $med = self::font('Manrope-Medium');

        // Anonymous avatar: gradient ring + "?"
        $cx = 230; $cy = 300; $d = 250;
        $ring = ['#FFD27A', '#FF5DAA', '#8B6CFF', '#FFD27A'];
        for ($a = 0; $a < 360; $a += 2) {
            $seg = $a / 120; $i = (int)floor($seg); $t = $seg - $i;
            [$r1, $g1, $b1] = sscanf(ltrim($ring[$i], '#'), '%02x%02x%02x');
            [$r2, $g2, $b2] = sscanf(ltrim($ring[min($i + 1, 3)], '#'), '%02x%02x%02x');
            $c = imagecolorallocate($im, (int)($r1 + ($r2 - $r1) * $t), (int)($g1 + ($g2 - $g1) * $t), (int)($b1 + ($b2 - $b1) * $t));
            imagefilledarc($im, $cx, $cy, $d + 24, $d + 24, $a, $a + 3, $c, IMG_ARC_PIE);
        }
        imagefilledellipse($im, $cx, $cy, $d, $d, self::hex($im, '#2A0B1F'));
        imagefilledellipse($im, $cx, $cy, $d - 30, $d - 30, self::hex($im, '#3A1030'));
        $q = '?';
        $qs = 150;
        $qw = self::textWidth($display, $qs, $q);
        self::text($im, $display, $qs, (int)($cx - $qw / 2), $cy + 55, self::hex($im, '#FFFFFF'), $q);
        // little whisper badge
        imagefilledellipse($im, $cx + 92, $cy + 92, 70, 70, self::hex($im, '#FFFFFF'));
        self::roundRect($im, $cx + 72, $cy + 78, $cx + 112, $cy + 104, 10, self::hex($im, '#E5007D'));
        imagefilledpolygon($im, [$cx + 78, $cy + 102, $cx + 90, $cy + 102, $cx + 76, $cy + 114], self::hex($im, '#E5007D'));

        // Speech bubble with the question
        $bx1 = 430; $bx2 = 1130;
        $lines = self::wrap($display, 50, $prompt, $bx2 - $bx1 - 80, 3);
        $by1 = 175;
        $by2 = $by1 + 80 + count($lines) * 66;
        self::roundRect($im, $bx1, $by1, $bx2, $by2, 40, self::hex($im, '#E5007D'));
        imagefilledpolygon($im, [$bx1 + 10, $by2 - 40, $bx1 + 70, $by2 - 2, $bx1 - 30, $by2 + 20], self::hex($im, '#E5007D'));
        self::text($im, $bold, 20, $bx1 + 40, $by1 + 48, self::hex($im, '#FFFFFF', 30), strtoupper($first) . ' ASKS');
        foreach ($lines as $i => $l) self::text($im, $display, 50, $bx1 + 40, $by1 + 112 + $i * 66, self::hex($im, '#FFFFFF'), $l);

        self::text($im, $bold, 30, 430, 140, self::hex($im, '#FFC2DE'), '@' . $username);

        // Call to action pill
        $cta = 'Whisper anonymously  →';
        $cw = self::textWidth($display, 30, $cta);
        $py = min(560, $by2 + 70);
        self::roundRect($im, 430, $py - 50, 430 + $cw + 60, $py + 18, 34, self::hex($im, '#FFD27A'));
        self::text($im, $display, 30, 460, $py - 2, self::hex($im, '#2A0B1F'), $cta);

        // Footer: brand + link
        self::pasteImage($im, public_path('icons/icon-192.png'), 60, 530, 64, 64);
        self::text($im, $display, 28, 140, 572, self::hex($im, '#FFFFFF'), 'Giftnify');
        $link = 'giftnify.app/w/' . $username;
        self::text($im, $med, 22, self::W - 60 - self::textWidth($med, 22, $link), 572, self::hex($im, '#FFFFFF', 40), $link);
        self::sparkle($im, 1110, 90, 34, self::hex($im, '#FFD27A'));
        self::sparkle($im, 1050, 140, 14, self::hex($im, '#FFD27A', 30));

        self::save($im, $path);
    }

    private static function drawGift(string $path, string $username, string $name, string $bio, ?string $avatar): void
    {
        $im = self::canvas();
        self::vGradient($im, '#FFF5FA', '#FFE3F1');
        self::glow($im, 1040, 140, 460, '#FFD27A', 55);
        self::glow($im, 150, 640, 420, '#FF5DAA', 40);

        $display = self::font('Bricolage-ExtraBold');
        $bold = self::font('Manrope-Bold');
        $med = self::font('Manrope-Medium');
        $ink = self::hex($im, '#22101D');
        $muted = self::hex($im, '#6E5A68');

        // Avatar: photo or initial
        $cx = 150; $cy = 150; $d = 170;
        imagefilledellipse($im, $cx, $cy, $d + 20, $d + 20, self::hex($im, '#FFFFFF'));
        $drawn = $avatar && self::pasteCircle($im, $avatar, $cx, $cy, $d);
        if (!$drawn) {
            imagefilledellipse($im, $cx, $cy, $d, $d, self::hex($im, '#E5007D'));
            imagefilledellipse($im, $cx - 20, $cy - 30, $d - 60, $d - 60, self::hex($im, '#FF5DAA', 70));
            $ini = mb_strtoupper(mb_substr($name, 0, 1));
            $iw = self::textWidth($display, 96, $ini);
            self::text($im, $display, 96, (int)($cx - $iw / 2), $cy + 36, self::hex($im, '#FFFFFF'), $ini);
        }

        // Name, handle, bio
        $lines = self::wrap($display, 60, $name, 560, 2);
        $y = 320;
        foreach ($lines as $i => $l) self::text($im, $display, 60, 70, $y + $i * 70, $ink, $l);
        $y += (count($lines) - 1) * 70 + 50;
        self::text($im, $bold, 26, 72, $y, self::hex($im, '#B4005E'), '@' . $username);
        if (trim($bio) !== '') {
            $bl = self::wrap($med, 24, $bio, 520, 2);
            foreach ($bl as $i => $l) self::text($im, $med, 24, 72, $y + 44 + $i * 34, $muted, $l);
        }

        // Big 3D gift on the right
        self::pasteImage($im, public_path('images/icons/gift.webp'), 740, 70, 380, 380);
        self::sparkle($im, 760, 110, 26, self::hex($im, '#FFC93C'));
        self::sparkle($im, 1120, 420, 18, self::hex($im, '#FFC93C'));

        // CTA pill
        $cta = 'Send me a mystery gift  →';
        $cw = self::textWidth($display, 32, $cta);
        $px = 1130 - $cw - 60;
        self::roundRect($im, $px, 470, 1130, 542, 36, self::hex($im, '#E5007D'));
        self::text($im, $display, 32, $px + 30, 518, self::hex($im, '#FFFFFF'), $cta);

        // Footer
        self::pasteImage($im, public_path('icons/icon-192.png'), 70, 560, 44, 44);
        self::text($im, $display, 22, 124, 590, $ink, 'Giftnify');
        $link = 'giftnify.app/@' . $username;
        self::text($im, $med, 20, 1130 - self::textWidth($med, 20, $link), 598, $muted, $link);

        self::save($im, $path);
    }

    /** Only images stored on this server are drawn (never fetched from the internet). */
    private static function localAvatar(?string $url): ?string
    {
        if (!$url) return null;
        $p = parse_url($url, PHP_URL_PATH) ?: '';
        if (!str_starts_with($p, '/storage/')) return null;
        $rel = substr($p, strlen('/storage/'));
        $file = rtrim((string)config('filesystems.disks.public.root'), '/') . '/' . $rel;
        return is_file($file) ? $file : null;
    }
}
