@php
    $path = '/' . ltrim(request()->path(), '/');
    $home = url('/');
    $redirect = $redirect ?? false;
@endphp
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex">
    <meta name="theme-color" content="#1A0612">
    <title>{{ $title }} — Giftnify</title>
    <link rel="icon" href="/favicon.ico?v=3d">
    <link rel="preload" href="/fonts/bricolage.woff2?v=1" as="font" type="font/woff2" crossorigin>
    <style>
        @font-face{font-family:"Manrope";src:url(/fonts/manrope.woff2?v=1) format("woff2");font-weight:400 800;font-display:swap}
        @font-face{font-family:"Bricolage Grotesque";src:url(/fonts/bricolage.woff2?v=1) format("woff2");font-weight:600 800;font-display:swap}
        *{box-sizing:border-box}
        html,body{margin:0;min-height:100%}
        body{min-height:100dvh;display:grid;place-items:center;padding:28px 20px;font-family:Manrope,system-ui,sans-serif;color:#fff;
            background:radial-gradient(60% 45% at 50% 0%,rgba(229,0,125,.55),transparent 70%),radial-gradient(40% 35% at 85% 100%,rgba(255,181,71,.22),transparent 70%),#1A0612}
        .wrap{width:100%;max-width:440px;text-align:center}
        .logo{display:inline-flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font:800 22px/1 "Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.02em}
        .logo img{width:36px;height:36px;border-radius:10px}
        .code{margin:34px 0 0;font:800 clamp(88px,28vw,140px)/.9 "Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.05em;
            background:linear-gradient(135deg,#FFD27A,#FF5DAA 45%,#B98CFF);-webkit-background-clip:text;background-clip:text;color:transparent}
        .gift{display:block;margin:-8px auto 0;width:84px;height:84px;animation:float 3s ease-in-out infinite}
        h1{margin:18px 0 0;font:800 28px/1.15 "Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.02em}
        p.lead{margin:10px auto 0;max-width:360px;color:rgba(255,255,255,.75);font-size:16px;line-height:1.55}
        .reasons{margin:22px 0 0;padding:16px 18px;text-align:left;list-style:none;border-radius:20px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
        .reasons b{display:block;margin-bottom:8px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#FFD27A}
        .reasons li{position:relative;padding-left:18px;margin-top:7px;font-size:14px;line-height:1.45;color:rgba(255,255,255,.82)}
        .reasons li:before{content:"";position:absolute;left:2px;top:.55em;width:7px;height:7px;border-radius:50%;background:#FF5DAA}
        .actions{display:grid;gap:10px;margin-top:24px}
        .btn{display:flex;align-items:center;justify-content:center;gap:8px;height:54px;border-radius:999px;font:800 16px/1 Manrope,system-ui,sans-serif;text-decoration:none;border:0;cursor:pointer}
        .btn.primary{background:linear-gradient(90deg,#FFD27A,#FF9A3D);color:#2A0B1F;box-shadow:0 12px 30px rgba(255,154,61,.25)}
        .btn.ghost{background:rgba(255,255,255,.08);color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.15)}
        .count{margin-top:14px;font-size:13px;color:rgba(255,255,255,.55)}
        .count button{background:none;border:0;padding:0;color:rgba(255,255,255,.8);font:inherit;text-decoration:underline;cursor:pointer}
        .ref{margin-top:18px;font-size:12px;color:rgba(255,255,255,.4);word-break:break-all}
        @keyframes float{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-8px) rotate(4deg)}}
        @media (prefers-reduced-motion:reduce){.gift{animation:none}}
    </style>
</head>
<body>
<main class="wrap">
    <a class="logo" href="{{ $home }}" aria-label="Giftnify home"><img src="/icons/icon-192.png?v=3d" alt="" width="36" height="36">Giftnify</a>
    <div class="code" aria-hidden="true">{{ $code }}</div>
    <svg class="gift" viewBox="0 0 64 64" fill="none" aria-hidden="true"><defs><linearGradient id="eg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#FF5DAA"/><stop offset="1" stop-color="#B4005E"/></linearGradient></defs><rect x="8" y="24" width="48" height="34" rx="7" fill="url(#eg)"/><rect x="5" y="16" width="54" height="12" rx="5" fill="#E5007D"/><rect x="28" y="16" width="8" height="42" fill="#FFD27A"/><path d="M32 16c-4-9-15-10-15-3 0 5 9 4 15 3zm0 0c4-9 15-10 15-3 0 5-9 4-15 3z" fill="#FFD27A"/></svg>
    <h1>{{ $title }}</h1>
    <p class="lead">{{ $lead }}</p>
    @if (!empty($reasons))
        <ul class="reasons"><b>This can happen when</b>@foreach ($reasons as $r)<li>{{ $r }}</li>@endforeach</ul>
    @endif
    <div class="actions">
        <a class="btn primary" href="{{ $home }}">Take me home</a>
        @if (!empty($retry))
            <a class="btn ghost" href="{{ url()->current() }}">Try again</a>
        @else
            <button class="btn ghost" type="button" onclick="history.length > 1 ? history.back() : location.assign('{{ $home }}')">Go back</button>
        @endif
    </div>
    @if ($redirect)
        <p class="count" id="count" aria-live="polite">Taking you home in <span id="secs">10</span>s · <button type="button" id="stay">Stay here</button></p>
        <script>
            (function () {
                var s = 10, el = document.getElementById('secs'), box = document.getElementById('count');
                var t = setInterval(function () { s--; if (el) el.textContent = s; if (s <= 0) { clearInterval(t); location.replace('{{ $home }}'); } }, 1000);
                document.getElementById('stay').onclick = function () { clearInterval(t); box.textContent = 'Okay, staying here.'; };
            })();
        </script>
    @endif
    <p class="ref">{{ request()->getHost() }}{{ $path === '/' ? '' : $path }}</p>
</main>
</body>
</html>
