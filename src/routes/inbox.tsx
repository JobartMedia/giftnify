import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/giftnify/ui";
import { WhisperInbox } from "@/components/giftnify/whisper/WhisperInbox";
import { getInbox, saveWhisperLink, type InboxData } from "@/lib/whisperLink.functions";
import { getToken } from "@/lib/api";

export const Route = createFileRoute("/inbox")({
  head: () => ({ meta: [{ title: "Whisper inbox · Giftnify" }, { name: "robots", content: "noindex" }] }),
  component: InboxPage,
});

function InboxPage() {
  const [state, setState] = useState<"loading" | "signed_out" | "error" | "ready">("loading");
  const [data, setData] = useState<InboxData | null>(null);

  useEffect(() => {
    if (!getToken()) { setState("signed_out"); return; }
    getInbox().then((d) => { setData(d); setState("ready"); })
      .catch((e: { status?: number }) => setState(e?.status === 401 ? "signed_out" : "error"));
  }, []);

  return (
    <AppShell wide>
      {state === "loading" && <div className="mx-auto h-72 max-w-2xl animate-pulse rounded-[2rem] bg-muted" aria-busy="true" />}
      {state === "signed_out" && (
        <div className="mx-auto max-w-md py-16 text-center">
          <h1 className="font-display text-3xl font-extrabold">Get your anonymous link</h1>
          <p className="mt-2 text-muted-foreground">Create a free account to get your own whisper link and read anonymous messages.</p>
          <Link to="/auth" search={{ mode: "up", redirect: "/inbox" }} className="mt-6 inline-flex h-12 items-center rounded-full bg-gradient-primary px-6 font-extrabold text-primary-foreground shadow-glow">Create my link</Link>
        </div>
      )}
      {state === "error" && <p className="py-16 text-center text-muted-foreground">We couldn't load your inbox. Check your connection and try again.</p>}
      {state === "ready" && data && (
        <WhisperInbox link={data.link} prompts={data.prompts} items={data.items} revealPrice={data.reveal_price} save={saveWhisperLink} openHref={(t) => `/gift/${t}`} />
      )}
    </AppShell>
  );
}
