import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Capacitor } from "@capacitor/core";
import { Loader2 } from "lucide-react";
import { AppShell } from "@/components/giftnify/ui";
import { WelcomeFlow, type WelcomeProfile } from "@/components/giftnify/contacts/WelcomeFlow";
import type { GoogleStatus } from "@/components/giftnify/contacts/GoogleConnect";
import { api, ApiError, getToken } from "@/lib/api";
import { connectGoogle, googleCalendar, googleContacts, googleStatus, googleSync, importContacts, readPhoneContacts } from "@/lib/contacts";

export const Route = createFileRoute("/welcome")({
  validateSearch: z.object({ next: z.string().max(200).optional() }),
  head: () => ({ meta: [{ title: "Welcome to Giftnify" }] }),
  component: WelcomePage,
});

const safe = (p?: string) => (p && p.startsWith("/") && !p.startsWith("//") && !p.includes("://") ? p : "/");

function WelcomePage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [data, setData] = useState<{ profile: WelcomeProfile; people: number } | null>(null);
  const [google, setGoogle] = useState<GoogleStatus | null>(null);
  const [justConnected, setJustConnected] = useState(false);
  const before = useRef<GoogleStatus | null>(null);
  const isApp = typeof window !== "undefined" && Capacitor.isNativePlatform();

  useEffect(() => {
    if (!getToken()) { navigate({ to: "/auth", replace: true }); return; }
    api<{ profile: WelcomeProfile; people: number }>("/me/welcome").then(setData).catch(() => navigate({ to: "/", replace: true }));
    const load = () => googleStatus().then((g) => {
      // Came back from Google with Contacts allowed: open the tick list straight away.
      if (before.current && !(before.current.connected && before.current.contacts) && g.connected && g.contacts) setJustConnected(true);
      before.current = g; setGoogle(g);
    }).catch(() => setGoogle({ available: false, connected: false }));
    load();
    const onVis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!data || !google) {
    return <AppShell><div className="grid min-h-[60vh] place-items-center"><Loader2 className="size-7 animate-spin text-primary" aria-label="Loading" /></div></AppShell>;
  }

  return (
    <AppShell nav={false}>
      <WelcomeFlow
        key={`${google.connected}-${google.contacts}-${google.calendar}`}
        profile={data.profile}
        google={google}
        people={data.people}
        justConnected={justConnected}
        next={safe(next)}
        links={{ whisper: "/whisper", leaderboard: "/leaderboard", send: "/create", occasions: "/occasions" }}
        go={(href) => navigate({ to: href as "/", replace: true })}
        saveProfile={async (d) => {
          try { return await api<{ profile: WelcomeProfile }>("/me/welcome", { body: d }); }
          catch (e) { return { error: e instanceof ApiError ? e.message : "That did not save. Try again." }; }
        }}
        connectGoogle={(want) => { connectGoogle(want).catch(() => undefined); }}
        googleContacts={googleContacts}
        importRows={async (rows, source) => {
          try { const r = await importContacts(rows, source); setData((x) => (x ? { ...x, people: x.people + r.added } : x)); return r; }
          catch (e) { return { error: e instanceof ApiError ? e.message : "That did not save. Try again." }; }
        }}
        setCalendar={async (enabled) => {
          try { return await googleCalendar(enabled); }
          catch (e) {
            if (e instanceof ApiError && e.status === 409) { await connectGoogle("calendar"); return google; }
            throw e;
          }
        }}
        syncCalendar={googleSync}
        native={isApp ? readPhoneContacts : null}
        finish={async () => { await api("/me/onboarded", { method: "POST" }).catch(() => undefined); }}
      />
    </AppShell>
  );
}
