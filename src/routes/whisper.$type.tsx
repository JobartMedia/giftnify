import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AppShell } from "@/components/giftnify/ui";
import { WhisperComposer } from "@/components/giftnify/whisper/WhisperComposer";
import { WHISPERS, whisperDef, type WhisperType } from "@/components/giftnify/whisper/whispers";
import { useContent } from "@/lib/content";
import { useMe } from "@/lib/auth";
import { sendWhisper } from "@/lib/whispers.functions";
import { genieWhisper } from "@/lib/ai.functions";
import { getToken } from "@/lib/api";

export const Route = createFileRoute("/whisper/$type")({
  validateSearch: z.object({ to: z.string().optional(), contact: z.string().optional() }),
  beforeLoad: ({ params }) => {
    if (!WHISPERS.some((w) => w.id === params.type)) throw redirect({ to: "/whisper" });
  },
  head: ({ params }) => ({ meta: [{ title: `${whisperDef(params.type).label} Whisper — Giftnify` }] }),
  component: WhisperPage,
});

function WhisperPage() {
  const { type } = Route.useParams();
  const s = Route.useSearch();
  const { currencies, deliveryChannels, features, detectedCurrency, popularCurrencies } = useContent();
  const { me } = useMe();

  return (
    <AppShell wide>
      <WhisperComposer
        key={type}
        type={type as WhisperType}
        channels={deliveryChannels}
        currencies={currencies.map((c) => ({ code: c.code, symbol: c.symbol, name: c.name, per_usd: c.perUsd, decimals: c.decimals }))}
        defaultCurrency={(me?.currency_chosen && me?.preferred_currency) || detectedCurrency || me?.preferred_currency || "NGN"}
        detectedCurrency={detectedCurrency}
        popularCurrencies={popularCurrencies}
        initialTo={s.to ?? ""}
        initialContact={s.contact ?? ""}
        signedIn={!!me}
        signInHref={`/auth?redirect=${encodeURIComponent(`/whisper/${type}`)}`}
        hrefFor={(t) => `/whisper/${t}`}
        submit={sendWhisper}
        onCheckout={(url) => { window.location.href = url; }}
        myWhispersHref="/activity"
        genie={features.genie && getToken() ? (a) => genieWhisper(a as unknown as Record<string, string>) : null}
      />
    </AppShell>
  );
}
