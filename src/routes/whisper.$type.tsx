import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AppShell } from "@/components/giftnify/ui";
import { WhisperComposer } from "@/components/giftnify/whisper/WhisperComposer";
import { WHISPERS, whisperDef, type WhisperType } from "@/components/giftnify/whisper/whispers";
import { useContent } from "@/lib/content";
import { useMe } from "@/lib/auth";
import { sendWhisper } from "@/lib/whispers.functions";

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
  const { currencies, deliveryChannels } = useContent();
  const { me } = useMe();

  return (
    <AppShell wide>
      <WhisperComposer
        key={type}
        type={type as WhisperType}
        channels={deliveryChannels}
        currencies={currencies.map((c) => ({ code: c.code, symbol: c.symbol }))}
        defaultCurrency={me?.preferred_currency || "NGN"}
        initialTo={s.to ?? ""}
        initialContact={s.contact ?? ""}
        signedIn={!!me}
        signInHref={`/auth?redirect=${encodeURIComponent(`/whisper/${type}`)}`}
        hrefFor={(t) => `/whisper/${t}`}
        submit={sendWhisper}
        onCheckout={(url) => { window.location.href = url; }}
        myWhispersHref="/activity"
      />
    </AppShell>
  );
}
