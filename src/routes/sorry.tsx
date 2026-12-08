import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { AppShell } from "@/components/giftnify/ui";
import { SorryComposer, type SorryDraft } from "@/components/giftnify/sorry/SorryComposer";
import { useContent } from "@/lib/content";
import { useMe } from "@/lib/auth";

export const Route = createFileRoute("/sorry")({
  head: () => ({
    meta: [
      { title: "Sorry Whisper — say sorry with a gift · Giftnify" },
      { name: "description", content: "Too shy to say sorry face-to-face? Let Giftnify say it for you." },
    ],
  }),
  component: SorryPage,
});

function SorryPage() {
  const { currencies } = useContent();
  const { me } = useMe();
  const navigate = useNavigate();

  const go = (d: SorryDraft) => {
    navigate({
      to: "/create",
      search: {
        occasion: "Sorry", to: d.to, message: d.message, mode: d.mode, amount: d.amount, currency: d.currency,
        sorry_level: d.level, reveal_on_forgive: d.revealOnForgive,
      },
    });
  };

  return (
    <AppShell wide>
      <section className="relative mx-auto mb-6 max-w-5xl overflow-hidden rounded-[2rem] bg-gradient-plum px-6 py-8 text-white">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#FFC2DE]">
          <Heart className="size-3.5" aria-hidden /> Sorry Whisper
        </p>
        <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight">Too shy to say sorry face-to-face? Let Giftnify say it for you.</h1>
        <p className="mt-2 text-sm text-white/75">Pick the words, add a gift, send it in under a minute. They can tap Forgive, and you'll know.</p>
        <Link to="/gift/$token" params={{ token: "demo-sorry" }} className="mt-4 inline-flex text-sm font-bold text-[#FFD27A]">See what they'll receive →</Link>
      </section>
      <SorryComposer
        currencies={currencies.map((c) => ({ code: c.code, symbol: c.symbol }))}
        defaultCurrency={me?.preferred_currency || "NGN"}
        onContinue={go}
      />
    </AppShell>
  );
}
