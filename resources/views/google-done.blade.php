<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Giftnify</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:radial-gradient(circle at 20% 0%,#FFE3F1,#FFF4FA 60%);color:#251522;padding:24px}
.c{max-width:380px;text-align:center;background:#fff;border-radius:28px;padding:36px 28px;box-shadow:0 12px 40px rgba(229,0,125,.14);animation:up .6s cubic-bezier(.22,1,.36,1)}
h1{font-size:24px;margin:16px 0 8px}p{color:#6E5A68;line-height:1.55;margin:0}
.i{width:84px;height:84px;margin:0 auto;border-radius:26px;display:grid;place-items:center;background:{{ $ok ? 'linear-gradient(135deg,#FF4FA3,#E5007D)' : '#FFF1F1' }};box-shadow:0 10px 30px rgba(229,0,125,.25);animation:pop .7s cubic-bezier(.34,1.56,.64,1)}
@keyframes up{from{opacity:0;transform:translateY(16px)}}@keyframes pop{from{transform:scale(0) rotate(-20deg)}}
@media (prefers-reduced-motion:reduce){.c,.i{animation:none}}</style></head>
<body><div class="c"><div class="i">
@if($ok)<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
@else<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#A12B2B" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 7v6M12 17h.01"/><circle cx="12" cy="12" r="9.5"/></svg>@endif
</div><h1>{{ $title ?? ($ok ? 'All set' : 'Not connected') }}</h1>
<p>{{ $message }}</p><p style="margin-top:14px;font-weight:700;color:#251522">Go back to the Giftnify app. It will carry on by itself.</p></div></body></html>
