<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\OgImage;

/** Link-preview pictures for whisper links and gift links. */
class OgImageController extends Controller
{
    /** Cached a day; open to the app (another origin) so it can attach the picture when sharing. */
    private const HEADERS = ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'public, max-age=86400', 'Access-Control-Allow-Origin' => '*'];

    public function whisper(string $username, string $ext = 'jpg')
    {
        $u = User::where('username', strtolower($username))->first();
        if (!$u) return redirect('/og-image.png');
        return response()->file(OgImage::whisper($u), self::HEADERS);
    }

    public function gift(string $username, string $ext = 'jpg')
    {
        $u = User::where('username', strtolower($username))->where('creator_enabled', true)->first();
        if (!$u) return redirect('/og-image.png');
        return response()->file(OgImage::gift($u), self::HEADERS);
    }
}
