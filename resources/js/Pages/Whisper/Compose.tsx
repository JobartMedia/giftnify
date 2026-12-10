import { InstallNudge } from '../../Components/InstallNudge';
import React from 'react';
import { Head, usePage } from '@inertiajs/react';
import { AppLayout } from '../../Layouts/AppLayout';
import { WhisperComposer, type WhisperPayload, type WhisperResult } from '../../Components/whisper/WhisperComposer';
import { whisperDef, whisperImage, type WhisperType } from '../../Components/whisper/whispers';

const csrfHeaders = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  if (m) return { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) };
  return { 'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content || '' };
};

export default function WhisperCompose({ type, to, contact }: { type: WhisperType; to?: string | null; contact?: string | null }) {
  const { cms, auth } = usePage().props as any;
  const def = whisperDef(type);
  const currencies = (cms?.currencies || []).map((c: any) => ({ code: c.code, symbol: c.symbol }));

  const submit = async (p: WhisperPayload): Promise<WhisperResult> => {
    try {
      const res = await fetch('/whispers', {
        method: 'POST', credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrfHeaders() },
        body: JSON.stringify(p),
      });
      const d = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 419) return { ok: false, error: 'Please sign in again.', signIn: true };
      if (!res.ok) return { ok: false, error: d.message || 'That did not send. Try again.' };
      return { ok: true, free: !!d.free, link: d.link, delivered: !!d.delivered, redirect: d.redirect };
    } catch {
      return { ok: false, error: 'No connection. Check your internet and try again.' };
    }
  };

  return (
    <AppLayout>
      <Head title={`${def.label} Whisper — Giftnify`}>
        <meta name="description" content={`${def.tagline} Send an anonymous ${def.label} Whisper on Giftnify. They get hints and 2 guesses.`} />
        <meta property="og:title" content={`${def.label} Whisper · Giftnify`} />
        <meta property="og:image" content={whisperImage(def.photo)} />
      </Head>
      <WhisperComposer
        afterSent={<InstallNudge after="whisper" />}
        type={type}
        channels={cms?.delivery_channels?.length ? cms.delivery_channels : ['Link']}
        currencies={currencies.length ? currencies : [{ code: 'NGN', symbol: '₦' }]}
        defaultCurrency={(auth?.user?.currency_chosen && auth?.user?.preferred_currency) || cms?.geo_currency || auth?.user?.preferred_currency || 'NGN'}
        detectedCurrency={cms?.geo_currency}
        popularCurrencies={cms?.popular_currencies ?? []}
        initialTo={to || ''}
        initialContact={contact || ''}
        signedIn={!!auth?.user}
        signInHref={`/login?redirect=${encodeURIComponent(`/whisper/${type}`)}`}
        hrefFor={(t) => `/whisper/${t}`}
        submit={submit}
        onCheckout={(url) => { window.location.href = url; }}
        myWhispersHref="/gifts"
        genie={cms?.genie && auth?.user ? async (a) => {
          const res = await fetch('/genie/whisper', { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrfHeaders() }, body: JSON.stringify(a) });
          const d = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(d.message || 'GiftGenie didn\'t answer. Try again.');
          return d;
        } : null}
      />
    </AppLayout>
  );
}
