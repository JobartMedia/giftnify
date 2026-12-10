@extends('emails.layout')
@section('body')
  @isset($heading)<h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;font-weight:800;color:#22101D">{{ $heading }}</h1>@endisset
  <p style="font-size:17px;line-height:1.5;margin:0 0 22px">{{ $line }}</p>
  <a href="{{ $link }}" style="display:inline-block;background:#E5007D;color:#ffffff;text-decoration:none;font-weight:800;padding:14px 26px;border-radius:999px">{{ $cta }}</a>
  @isset($note)<p style="margin:22px 0 0;font-size:13px;line-height:1.5;color:#7B6674">{{ $note }}</p>@endisset
@endsection
