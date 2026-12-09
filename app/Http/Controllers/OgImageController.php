<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\OgImage;

/** Link-preview pictures for whisper links and gift links. */
class OgImageController extends Controller
{
    public function whisper(string $username)
    {
        $u = User::where('username', strtolower($username))->first();
        if (!$u) return redirect('/og-image.png');
        return response()->file(OgImage::whisper($u), ['Content-Type' => 'image/png', 'Cache-Control' => 'public, max-age=86400']);
    }

    public function gift(string $username)
    {
        $u = User::where('username', strtolower($username))->where('creator_enabled', true)->first();
        if (!$u) return redirect('/og-image.png');
        return response()->file(OgImage::gift($u), ['Content-Type' => 'image/png', 'Cache-Control' => 'public, max-age=86400']);
    }
}
