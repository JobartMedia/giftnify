<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="h-full">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#ffffff">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    @php
        $m = array_merge([
            'title' => "Giftnify — More than a gift. It's a feeling.",
            'description' => 'Send mystery gifts with a personal video, voice note or letter. The sender and the gift stay hidden until the message plays.',
            'image' => url('/og-image.png'),
            'url' => url()->current(),
        ], $meta ?? []);
    @endphp
    <meta name="description" content="{{ $m['description'] }}">
    <title inertia>{{ $m['title'] }}</title>

    <link rel="icon" href="/favicon.ico?v=3d" type="image/x-icon">
    <!-- Installable app: same site, same data -->
    <link rel="manifest" href="/manifest.webmanifest?v=3d">
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=3d">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-title" content="Giftnify">
    <meta name="apple-mobile-web-app-status-bar-style" content="default">
    <meta property="og:site_name" content="Giftnify">
    <meta property="og:type" content="website">
    <meta property="og:title" content="{{ $m['title'] }}">
    <meta property="og:description" content="{{ $m['description'] }}">
    <meta property="og:url" content="{{ $m['url'] }}">
    <meta property="og:image" content="{{ $m['image'] }}">
    <meta property="og:image:type" content="{{ str_contains($m['image'], '.jpg') ? 'image/jpeg' : 'image/png' }}">
    <meta property="og:image:alt" content="{{ $m['title'] }}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{{ $m['title'] }}">
    <meta name="twitter:description" content="{{ $m['description'] }}">
    <meta name="twitter:image" content="{{ $m['image'] }}">

    {{-- Fonts are served from this site (no wait on Google): Manrope (text) + Bricolage Grotesque (display), trimmed to what Giftnify uses. --}}
    <link rel="preload" href="/fonts/manrope.woff2?v=1" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="/fonts/bricolage.woff2?v=1" as="font" type="font/woff2" crossorigin>
    @php
        $p = '/' . ltrim(request()->path(), '/');
        $dark = (bool)preg_match('#^/(w|gift)(/|$)#', $p);
    @endphp
    <style>
        @font-face{font-family:"Manrope";src:url(/fonts/manrope.woff2?v=1) format("woff2");font-weight:400 800;font-style:normal;font-display:swap}
        @font-face{font-family:"Bricolage Grotesque";src:url(/fonts/bricolage.woff2?v=1) format("woff2");font-weight:600 800;font-style:normal;font-display:swap}
        /* Shows at once while the app loads, so there's never a blank screen. */
        #gn-boot{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:{{ $dark ? 'radial-gradient(60% 45% at 50% 0%,rgba(229,0,125,.55),transparent 70%),#1A0612' : '#fff' }};transition:opacity .25s ease}
        #gn-boot.gn-gone{opacity:0;pointer-events:none}
        #gn-boot svg{width:64px;height:64px;animation:gn-pulse 1.2s ease-in-out infinite}
        #gn-boot p{margin:14px 0 0;font:800 20px/1 "Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.02em;color:{{ $dark ? '#fff' : '#22101D' }};text-align:center}
        @keyframes gn-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
        @media (prefers-reduced-motion:reduce){#gn-boot svg{animation:none}}
    </style>

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.tsx'])
    {{-- Pre-download this page's own script (and what it imports) alongside the app. Only preloaded,
         never started here: the app starts it, so pages that share code with the app can't deadlock. --}}
    @php
        $preload = [];
        $pageKey = isset($page['component']) ? 'resources/js/Pages/' . $page['component'] . '.tsx' : null;
        $manifestFile = public_path('build/manifest.json');
        if ($pageKey && !is_file(public_path('hot')) && is_file($manifestFile)) {
            $manifest = json_decode((string)file_get_contents($manifestFile), true) ?: [];
            $walk = function ($k) use (&$walk, &$preload, $manifest) {
                if (!isset($manifest[$k]['file']) || isset($preload[$manifest[$k]['file']])) return;
                $preload[$manifest[$k]['file']] = true;
                foreach ($manifest[$k]['imports'] ?? [] as $i) $walk($i);
            };
            $walk($pageKey);
        }
    @endphp
    @foreach (array_keys($preload) as $file)
        <link rel="modulepreload" href="{{ asset('build/' . $file) }}">
    @endforeach
    @inertiaHead
</head>
<body class="h-full bg-white text-ink font-sans antialiased">
    <div id="gn-boot" aria-hidden="true">
        <div>
            <svg viewBox="0 0 64 64" fill="none"><defs><linearGradient id="gnb" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#FF5DAA"/><stop offset="1" stop-color="#B4005E"/></linearGradient></defs><rect x="8" y="24" width="48" height="34" rx="7" fill="url(#gnb)"/><rect x="5" y="16" width="54" height="12" rx="5" fill="#E5007D"/><rect x="28" y="16" width="8" height="42" fill="#FFD27A"/><path d="M32 16c-4-9-15-10-15-3 0 5 9 4 15 3zm0 0c4-9 15-10 15-3 0 5-9 4-15 3z" fill="#FFD27A"/></svg>
            <p>Giftnify</p>
        </div>
    </div>
    @inertia
</body>
</html>
