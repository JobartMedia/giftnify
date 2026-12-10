<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>Giftnify</title>
</head>
<body style="margin:0;padding:0;background:#FFF5FA;font-family:Manrope,'Segoe UI',Helvetica,Arial,sans-serif;color:#22101D;-webkit-font-smoothing:antialiased">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF5FA;padding:28px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
        {{-- Logo --}}
        <tr><td align="center" style="padding:4px 0 20px">
          <a href="{{ url('/') }}" style="text-decoration:none">
            <img src="{{ url('/images/email/giftnify-logo.png') }}" width="177" height="48" alt="Giftnify" style="display:block;border:0;outline:none;width:177px;height:48px">
          </a>
        </td></tr>
        {{-- Card --}}
        <tr><td style="background:#ffffff;border:1px solid #F1DCE7;border-radius:24px;overflow:hidden">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="height:6px;line-height:6px;font-size:0;background:#E5007D;background-image:linear-gradient(90deg,#FF5DAA,#E5007D,#FFB547)">&nbsp;</td></tr>
            <tr><td style="padding:32px 30px 34px;font-size:16px;line-height:1.55">@yield('body')</td></tr>
          </table>
        </td></tr>
        {{-- Footer --}}
        <tr><td align="center" style="padding:22px 16px 0">
          <p style="margin:0;font-size:13px;font-weight:700;color:#B4005E">More than a gift. It's a feeling.</p>
          <p style="margin:8px 0 0;font-size:12px;line-height:1.6;color:#7B6674">
            <a href="{{ url('/') }}" style="color:#7B6674;text-decoration:none">giftnify.app</a>
            @isset($unsubscribeUrl)
              &nbsp;·&nbsp; You got this because of activity on Giftnify. <a href="{{ $unsubscribeUrl }}" style="color:#7B6674;text-decoration:underline">Unsubscribe</a>
            @endisset
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
