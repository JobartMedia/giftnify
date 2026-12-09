@extends('emails.layout')
@section('body')
  <h1 style="font-size:26px;line-height:1.15;margin:0 0 12px">{{ $headline }}</h1>
  <p style="font-size:15px;line-height:1.6;color:#6E5A68;margin:0 0 20px">Hi {{ $name }}, {{ $body }}</p>
  @if($answer === 'forgiven')
    <p style="margin:0 0 24px"><a href="{{ $link }}" style="display:inline-block;background:#E5007D;color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:14px 24px;border-radius:999px">See your gifts</a></p>
  @endif
  <p style="font-size:12px;color:#6E5A68;margin:0">Sent because you sent an Apology Whisper on Giftnify.</p>
@endsection
