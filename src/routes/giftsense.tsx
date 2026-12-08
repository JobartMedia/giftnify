import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/giftnify/ui";
import { GenieChat, ideaLink } from "@/components/giftnify/genie/GenieChat";
import { genieChat, genieStatus } from "@/lib/ai.functions";
import { useContent } from "@/lib/content";
import { useMe } from "@/lib/auth";
import { getToken } from "@/lib/api";

export const Route = createFileRoute("/giftsense")({
  head: () => ({
    meta: [
      { title: "GiftGenie AI — find the perfect gift · Giftnify" },
      { name: "description", content: "Chat with GiftGenie: tell it about them or share their public profile, and get gift ideas Giftnify can send." },
    ],
  }),
  component: GiftGenie,
});

function GiftGenie() {
  const navigate = useNavigate();
  const { currencies, features } = useContent();
  const { me } = useMe();
  const [ready, setReady] = useState(true);
  useEffect(() => { genieStatus().then((s) => setReady(s.ready)).catch(() => setReady(false)); }, []);
  const code = me?.preferred_currency || "NGN";
  const cur = currencies.find((c) => c.code === code) ?? { code: "NGN", symbol: "₦" };
  return (
    <AppShell wide>
      <GenieChat
        ready={ready}
        locked={!getToken() && (features.require_account ?? true) ? { signUpHref: "/auth?mode=up&redirect=%2Fgiftsense", signInHref: "/auth?redirect=%2Fgiftsense" } : null}
        currency={{ code: cur.code, symbol: cur.symbol }}
        ideaHref={(idea) => ideaLink(idea, cur.code)}
        go={(href) => navigate({ href })}
        send={(messages) => genieChat(messages, cur.code)}
      />
    </AppShell>
  );
}
