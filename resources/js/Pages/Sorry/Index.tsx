import React, { useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { AppLayout } from '../../Layouts/AppLayout';
import { SorryComposer, type SorryDraft } from '../../Components/sorry/SorryComposer';
import { Heart, MessageCircleHeart, ShieldCheck } from 'lucide-react';

export default function SorryPage({ to }: { to?: string | null }) {
  const { cms, auth } = usePage().props as any;
  const currencies = (cms?.currencies || []).map((c: any) => ({ code: c.code, symbol: c.symbol }));
  const [busy, setBusy] = useState(false);

  const go = (d: SorryDraft) => {
    setBusy(true);
    router.get('/create', {
      occasion: 'Sorry', to: d.to, message: d.message, mode: d.mode, amount: String(d.amount),
      currency: d.currency, sorry_level: d.level, reveal_on_forgive: d.revealOnForgive ? '1' : '0',
    }, { onFinish: () => setBusy(false) });
  };

  return (
    <AppLayout>
      <Head title="Sorry Whisper — say sorry with a gift · Giftnify">
        <meta name="description" content="Too shy to say sorry face-to-face? Let Giftnify say it for you. Send an apology with a mystery gift; they can tap Forgive." />
        <meta property="og:title" content="Sorry Whisper 🤍 Too shy to say sorry? Let Giftnify say it for you." />
      </Head>

      <section className="relative mx-auto mb-8 max-w-5xl overflow-hidden rounded-[2rem] bg-gradient-plum px-6 py-10 text-white sm:px-10">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-[#E5007D]/30 blur-3xl" />
        <p className="relative inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#FFC2DE]">
          <Heart className="size-3.5" aria-hidden /> Sorry Whisper
        </p>
        <h1 className="relative mt-4 max-w-2xl font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
          Too shy to say sorry face-to-face? Let Giftnify say it for you.
        </h1>
        <p className="relative mt-3 max-w-xl text-white/75">Pick the words, add a gift, send it in under a minute. They read it privately and can tap <b className="text-white">Forgive</b>. You'll know the moment they do.</p>
        <ul className="relative mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/80">
          <li className="flex items-center gap-1.5"><MessageCircleHeart className="size-4 text-[#FFC2DE]" aria-hidden /> Ready-made words, or your own</li>
          <li className="flex items-center gap-1.5"><Heart className="size-4 text-[#FFC2DE]" aria-hidden /> Named or anonymous</li>
          <li className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-[#FFC2DE]" aria-hidden /> They can ask for space, and we respect it</li>
        </ul>
        <Link href="/gift/demo-sorry" className="relative mt-6 inline-flex text-sm font-bold text-[#FFD27A] underline-offset-4 hover:underline">See what they'll receive →</Link>
      </section>

      <SorryComposer
        currencies={currencies.length ? currencies : [{ code: 'NGN', symbol: '₦' }]}
        defaultCurrency={auth?.user?.preferred_currency || 'NGN'}
        initialName={to || ''}
        busy={busy}
        onContinue={go}
      />
    </AppLayout>
  );
}
