import React from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { AppLayout } from '../../Layouts/AppLayout';
import { GenieChat, ideaLink, type GenieReply } from '../../Components/genie/GenieChat';

const csrfHeaders = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  if (m) return { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) };
  return { 'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content || '' };
};

export default function GiftGenie({ ready }: { ready: boolean }) {
  const { cms, auth } = usePage().props as any;
  const code = auth?.user?.preferred_currency || 'NGN';
  const cur = (cms?.currencies ?? []).find((c: any) => c.code === code) ?? { code: 'NGN', symbol: '₦' };
  return (
    <AppLayout>
      <Head title="GiftGenie AI: find the perfect gift · Giftnify" />
      <GenieChat
        ready={ready}
        locked={!auth?.user && (cms?.site?.features?.require_account ?? true) ? { signUpHref: '/register?redirect=%2Fgiftsense', signInHref: '/login?redirect=%2Fgiftsense' } : null}
        currency={{ code: cur.code, symbol: cur.symbol }}
        ideaHref={(idea) => ideaLink(idea, cur.code, { guessMode: true })}
        go={(href) => router.visit(href)}
        send={async (messages) => {
          const res = await fetch('/genie/chat', {
            method: 'POST', credentials: 'same-origin',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrfHeaders() },
            body: JSON.stringify({ messages, currency: cur.code }),
          });
          const d = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(d.message || 'GiftGenie didn\'t answer. Try again.');
          return d as GenieReply;
        }}
      />
    </AppLayout>
  );
}
