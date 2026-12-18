import { NotificationBell } from '../../Components/notifications/NotificationBell';
import { webNotifications } from '../../lib/notifications';
import React, { useMemo } from 'react';
import { applyWhisperContent } from '../../Components/whisper/whispers';
import { Head, usePage } from '@inertiajs/react';
import { AlertTriangle } from 'lucide-react';
import { Wordmark } from '../../Components/Wordmark';
import { RevealTheatre, type RevealApi, type RevealGift, type RedeemResult } from '../../Components/reveal/RevealTheatre';

// The cookie always holds the current session's token (the meta tag goes stale after sign-in/sign-up).
const csrfHeaders = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  if (m) return { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) };
  return { 'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content || '' };
};

async function post(url: string, body: unknown) {
  const isForm = body instanceof FormData;
  return fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', ...csrfHeaders(), ...(isForm ? {} : { 'Content-Type': 'application/json' }) },
    body: isForm ? body : JSON.stringify(body),
  });
}

export default function Reveal({ gift, error, message, banks }: any) {
  const shared = usePage().props as any;
  const authUser = shared.auth?.user ?? null;
  applyWhisperContent(shared.cms?.site?.whisper);
  // Opening a gift needs an account (demo gifts and the admin switch aside).
  const needsAccount = !!gift && !shared.auth?.user && (shared.cms?.site?.features?.require_account ?? true) && !String(gift.token).startsWith('demo');
  const back = gift ? encodeURIComponent(`/gift/${gift.token}`) : '';
  const api = useMemo<RevealApi | null>(() => {
    if (!gift) return null;
    const t = encodeURIComponent(gift.token);
    return {
      markOpened: () => { void post(`/gift/${t}/status`, { status: 'Opened' }).catch(() => {}); },
      reveal: async () => {
        const res = await post(`/gift/${t}/reveal`, {});
        if (!res.ok) throw new Error(String(res.status));
        const d = await res.json();
        return {
          senderName: d.sender_name,
          senderFirst: d.sender_first,
          currency: d.currency,
          amount: Number(d.amount),
          item: d.item,
          redeemed: !!d.redeemed,
          signedIn: !!d.signed_in,
          wallet: d.wallet ?? null,
          verify: d.verify ?? null,
          anonymous: !!d.anonymous,
          guessResult: d.guess_result ?? null,
          forgiveness: d.forgiveness ?? null,
          revealOnForgive: !!d.reveal_on_forgive,
          whisperType: d.whisper_type ?? null,
          free: !!d.free,
          paidReveal: d.paid_reveal ?? null,
          nextRoundAt: d.next_round_at ?? null,
          unclaimed: !!d.unclaimed,
          physical: d.physical ?? null,
        };
      },
      setDelivery: async (a) => {
        const res = await post(`/gift/${t}/delivery`, a);
        const d = await res.json().catch(() => ({}));
        return res.ok ? { physical: d.physical } : { error: d.message || 'Could not save the address. Try again.' };
      },
      confirmReceived: async () => {
        const res = await post(`/gift/${t}/received`, {});
        const d = await res.json().catch(() => ({}));
        return res.ok ? { physical: d.physical } : { error: d.message || 'Something went wrong. Try again.' };
      },
      forgive: async (answer) => {
        const res = await post(`/gift/${t}/forgive`, { answer });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.forgiveness) return { forgiveness: 'error' as const };
        return { forgiveness: d.forgiveness, senderName: d.sender_name, senderFirst: d.sender_first };
      },
      buyReveal: async () => {
        const res = await post(`/gift/${t}/reveal-sender`, {});
        const d = await res.json().catch(() => ({}));
        return { status: d.status || 'error', redirectUrl: d.redirect_url, senderName: d.sender_name, senderFirst: d.sender_first, message: d.message };
      },
      guess: async (text: string) => {
        const res = await post(`/gift/${t}/guess`, { guess: text });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.result) return { result: 'error' as const, triesLeft: 0, hints: [] };
        return { result: d.result, triesLeft: Number(d.tries_left ?? 0), hints: d.hints ?? [], senderName: d.sender_name, senderFirst: d.sender_first };
      },
      reply: async ({ text, voice }) => {
        const form = new FormData();
        if (text) form.append('text', text);
        if (voice) form.append('voice', voice, voice.type.includes('mp4') ? 'reply.m4a' : 'reply.webm');
        const res = await post(`/gift/${t}/reply`, form);
        if (res.ok) return 'ok';
        if (res.status === 409) return 'already_replied';
        return 'error';
      },
      redeem: async (method, details) => {
        const res = await post('/gift/redeem', { token: gift.token, method, details });
        const d = await res.json().catch(() => ({}));
        return (d.result as RedeemResult) || 'error';
      },
      sendCode: async () => {
        const res = await post(`/gift/${t}/code`, {});
        const d = await res.json().catch(() => ({}));
        return d.result || (res.ok ? 'ok' : 'error');
      },
      verifyCode: async (code: string) => {
        const res = await post(`/gift/${t}/code/verify`, { code });
        const d = await res.json().catch(() => ({}));
        return d.result || (res.ok ? 'ok' : 'error');
      },
      claim: async () => {
        const res = await post(`/gift/${t}/claim`, {});
        if (res.status === 401 || res.status === 419) return { result: 'signed_out' };
        return res.json().catch(() => ({ result: 'error' }));
      },
      verifyBank: async (bank, account) => {
        const res = await post('/gift/verify-bank', { bank, account });
        if (!res.ok) return null; // not found or lookup unavailable
        const d = await res.json();
        return d.account_name || null;
      },
    };
  }, [gift]);

  if (error || !gift || !api) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-gradient-plum px-5 text-white">
        <Head title="Gift unavailable" />
        <div className="w-full max-w-md text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-white/10 text-[#FFC56B]">
            <AlertTriangle className="size-7" aria-hidden />
          </span>
          <h1 className="mt-5 font-display text-3xl font-extrabold">This gift can't be opened</h1>
          <p className="mt-2 text-white/70">{message || "This gift couldn't be found or is no longer available."}</p>
          <div className="mt-7 grid gap-2.5">
            <a href="/help" className="inline-flex h-12 items-center justify-center rounded-full bg-white font-extrabold text-plum">Get help</a>
            <a href="/" className="inline-flex h-12 items-center justify-center rounded-full text-sm font-bold text-white/75 hover:text-white">Go to Giftnify</a>
          </div>
        </div>
      </div>
    );
  }

  const revealGift: RevealGift = {
    token: gift.token,
    isDemo: !!gift.is_demo,
    recipientName: gift.recipient_name,
    occasion: gift.occasion,
    messageType: gift.message_type,
    messageText: gift.message_text || '',
    mediaUrl: gift.media_url,
    hint: gift.hint,
    revealed: !!gift.revealed,
    hasReply: !!gift.has_reply,
    revealMode: gift.reveal_mode === 'guess' ? 'guess' : 'classic',
    guess: gift.guess ? { hints: gift.guess.hints ?? [], triesLeft: Number(gift.guess.tries_left ?? 2), result: gift.guess.result ?? null } : null,
    teaser: gift.teaser ?? null,
    locked: !!gift.locked,
    unlockAt: gift.unlock_at ?? null,
    sorry: !!gift.sorry,
    whisper: gift.whisper ?? null,
    free: !!gift.free,
    linkPrompt: gift.link_prompt ?? null,
    revealPrice: gift.reveal_price ?? null,
  };
  const autoOpen = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('revealed') === '1';

  return (
    <>
      <Head title={gift.whisper ? `A ${gift.whisper.label} Whisper for you` : gift.sorry ? 'Someone is sorry' : 'You got a gift'} />
      <RevealTheatre
        gift={revealGift}
        api={api}
        whisperSound={shared.cms?.site?.sounds?.whisper}
        walletHref="/wallet"
        banks={banks}
        signInHref={`/login?redirect=${encodeURIComponent(`/gift/${gift.token}`)}`}
        autoOpen={autoOpen}
        accountGate={needsAccount ? { signUpHref: `/register?redirect=${back}`, signInHref: `/login?redirect=${back}` } : null}
        logo={<div className="flex items-center gap-2"><a href="/" aria-label="Giftnify home"><Wordmark light /></a>{authUser && <NotificationBell api={webNotifications} initialUnread={authUser.notifications_unread ?? 0} tone="dark" align="left" sounds={shared.cms?.site?.sounds} />}</div>}
        icon={(name, size) => (
          <img
            src={`/images/icons/${name === 'giftOpen' ? 'gift-open' : name}.webp`}
            alt=""
            aria-hidden
            width={size}
            height={size}
            draggable={false}
            className="shadow-icon select-none object-contain"
            style={{ width: size, height: size }}
          />
        )}
      />
    </>
  );
}
