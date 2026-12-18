<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Services\SiteContent;
use App\Support\WhisperTypes;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;

/** Admin → Site content & media. */
class ContentController extends Controller
{
    private function admin(Request $r): void
    {
        abort_unless($r->user()->isAdmin(), 403);
    }

    public function index(Request $request)
    {
        $this->admin($request);
        return Inertia::render('Admin/Content', [
            'texts' => SiteContent::texts(),
            'textDefaults' => SiteContent::TEXT,
            'features' => SiteContent::features(),
            'featureLabels' => SiteContent::FEATURES,
            'whisper' => SiteContent::whisper(),
            'types' => collect(WhisperTypes::TYPES)->map(fn ($t, $id) => ['id' => $id, 'label' => $t['label']])->values(),
            'music' => SiteContent::music(true),
            'revealPrice' => \App\Services\PaidReveal::priceNgn(),
            'revealPriceUsd' => \App\Services\PaidReveal::priceUsd(),
            'socials' => SiteContent::socials(),
            'socialDefs' => collect(SiteContent::SOCIALS)->map(fn ($d) => $d['label']),
            'sounds' => SiteContent::sounds(),
            'soundDefs' => collect(SiteContent::SOUNDS)->map(fn ($d) => ['label' => $d['label'], 'default' => $d['default']]),
        ]);
    }

    public function saveSocials(Request $request)
    {
        $this->admin($request);
        $v = $request->validate(['socials' => 'array', 'socials.*' => 'nullable|string|max:300']);
        if ($errors = SiteContent::saveSocials($v['socials'] ?? [])) {
            return back()->withErrors(collect($errors)->mapWithKeys(fn ($m, $k) => ["socials.$k" => $m])->all());
        }
        AuditLog::record('content.socials_updated', 'site_content', []);
        return back()->with('success', 'Social links saved.');
    }

    public function saveSound(Request $request)
    {
        $this->admin($request);
        $v = $request->validate([
            'kind' => 'required|in:' . implode(',', array_keys(SiteContent::SOUNDS)),
            // Short sounds only: mp3, m4a/aac, ogg or wav up to 1 MB.
            'sound' => 'required|file|max:1024|mimetypes:audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/x-wav,audio/wave,audio/webm',
        ]);
        SiteContent::setSound($v['kind'], $request->file('sound'));
        AuditLog::record('content.sound_updated', 'site_content', ['kind' => $v['kind']]);
        return back()->with('success', 'Sound uploaded.');
    }

    public function resetSound(Request $request, string $kind)
    {
        $this->admin($request);
        abort_unless(array_key_exists($kind, SiteContent::SOUNDS), 404);
        SiteContent::resetSound($kind);
        return back()->with('success', 'Back to the built-in sound.');
    }

    public function saveTexts(Request $request)
    {
        $this->admin($request);
        $v = $request->validate(['texts' => 'array', 'texts.*' => 'nullable|string|max:300', 'features' => 'array', 'features.*' => 'boolean', 'reveal_price_ngn' => 'nullable|numeric|min:1|max:1000000', 'reveal_price_usd' => 'nullable|numeric|min:0.5|max:1000']);
        if (isset($v['reveal_price_ngn'])) \App\Models\CmsSetting::updateOrCreate(['key' => 'reveal_price_ngn'], ['value' => (float)$v['reveal_price_ngn']]);
        if (isset($v['reveal_price_usd'])) \App\Models\CmsSetting::updateOrCreate(['key' => 'reveal_price_usd'], ['value' => (float)$v['reveal_price_usd']]);
        SiteContent::saveTexts($v['texts'] ?? [], $v['features'] ?? []);
        AuditLog::record('content.texts_updated', 'site_content', ['features' => $v['features'] ?? []]);
        return back()->with('success', 'Saved.');
    }

    public function saveWhisper(Request $request)
    {
        $this->admin($request);
        $v = $request->validate(['types' => 'array', 'types.*.tagline' => 'nullable|string|max:120', 'types.*.heading' => 'nullable|string|max:120']);
        SiteContent::saveWhisperTypes($v['types'] ?? []);
        return back()->with('success', 'Whisper wording saved.');
    }

    public function whisperImage(Request $request)
    {
        $this->admin($request);
        $v = $request->validate(['key' => 'required|string|max:20', 'image' => 'required|image|mimes:jpg,jpeg,png,webp|max:4096']);
        abort_unless($v['key'] === 'hero' || WhisperTypes::exists($v['key']), 422);
        SiteContent::setWhisperImage($v['key'], $request->file('image'));
        AuditLog::record('content.whisper_image', 'site_content', ['key' => $v['key']]);
        return back()->with('success', 'Picture updated.');
    }

    public function resetWhisperImage(Request $request, string $key)
    {
        $this->admin($request);
        SiteContent::removeWhisperImage($key);
        return back()->with('success', 'Back to the Giftnify picture.');
    }

    public function addMusic(Request $request)
    {
        $this->admin($request);
        $v = $request->validate(['title' => 'required|string|max:40', 'mood' => 'nullable|string|max:20', 'file' => 'required|file|mimes:mp3,mpga,m4a,aac,ogg,wav|max:10240']);
        SiteContent::addMusic($v['title'], (string)($v['mood'] ?? ''), $request->file('file'));
        AuditLog::record('content.music_added', 'site_content', ['title' => $v['title']]);
        return back()->with('success', 'Track added. Only upload music you have the rights to.');
    }

    public function toggleMusic(Request $request, string $id)
    {
        $this->admin($request);
        SiteContent::toggleMusic($id, $request->boolean('enabled'));
        return back();
    }

    public function deleteMusic(Request $request, string $id)
    {
        $this->admin($request);
        SiteContent::deleteMusic($id);
        return back()->with('success', 'Track removed.');
    }

    /** Uploaded tracks, readable from the app too (CORS) so they can be mixed into recordings. */
    public function musicFile(string $id)
    {
        $path = SiteContent::musicPath($id);
        abort_unless($path && Storage::disk('public')->exists($path), 404);
        return response()->file(Storage::disk('public')->path($path), [
            'Access-Control-Allow-Origin' => '*',
            'Cache-Control' => 'public, max-age=604800',
        ]);
    }
}
