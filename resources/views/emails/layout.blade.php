<!doctype html>
<html lang="en">
<body style="margin:0;background:#FFF8FB;font-family:Manrope,Helvetica,Arial,sans-serif;color:#22101D">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #EEE2E9;border-radius:24px;padding:32px">
        <tr><td style="font-size:20px;font-weight:800;color:#E5007D;padding-bottom:20px">Giftnify</td></tr>
        <tr><td>@yield('body')</td></tr>
      </table>
      <p style="font-size:12px;color:#6E5A68;margin-top:16px">More than a gift. It's a feeling.</p>
      @isset($unsubscribeUrl)
        <p style="font-size:12px;color:#6E5A68;margin-top:4px">You got this because of activity on Giftnify (giftnify.app). <a href="{{ $unsubscribeUrl }}" style="color:#6E5A68">Unsubscribe</a></p>
      @endisset
    </td></tr>
  </table>
</body>
</html>
