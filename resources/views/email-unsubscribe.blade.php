<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Email preferences · Giftnify</title>
  <link rel="icon" href="/favicon.ico?v=3d">
</head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#FFF8FB;font-family:Manrope,Helvetica,Arial,sans-serif;color:#22101D;padding:24px">
  <main style="max-width:440px;width:100%;background:#fff;border:1px solid #EEE2E9;border-radius:24px;padding:32px;text-align:center">
    <img src="/icons/icon-192.png?v=3d" alt="Giftnify" width="64" height="64" style="border-radius:16px">
    @if ($done)
      <h1 style="font-size:24px;margin:20px 0 8px">You're unsubscribed</h1>
      <p style="color:#6E5A68;margin:0 0 24px">Giftnify won't email <b>{{ $email }}</b> any more. Codes you ask for yourself will still arrive.</p>
      <form method="post" action="{{ $action }}">
        @csrf
        <input type="hidden" name="resubscribe" value="1">
        <button type="submit" style="border:1px solid #EEE2E9;background:#fff;border-radius:999px;padding:12px 20px;font-weight:700;cursor:pointer">Changed your mind? Email me again</button>
      </form>
    @else
      <h1 style="font-size:24px;margin:20px 0 8px">Stop Giftnify emails?</h1>
      <p style="color:#6E5A68;margin:0 0 24px">We'll stop sending gift notifications, whisper alerts and reminders to <b>{{ $email }}</b>.</p>
      <form method="post" action="{{ $action }}">
        @csrf
        <button type="submit" style="border:0;background:#E5007D;color:#fff;border-radius:999px;padding:14px 24px;font-weight:800;font-size:16px;cursor:pointer">Unsubscribe</button>
      </form>
    @endif
    <p style="margin-top:24px"><a href="/" style="color:#B4005E;font-weight:700">Go to Giftnify</a></p>
  </main>
</body>
</html>
