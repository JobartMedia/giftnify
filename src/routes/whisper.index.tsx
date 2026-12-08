import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/giftnify/ui";
import { WhisperHub } from "@/components/giftnify/whisper/WhisperHub";

export const Route = createFileRoute("/whisper/")({
  head: () => ({ meta: [{ title: "Whisper — say it anonymously · Giftnify" }, { name: "description", content: "Send an anonymous whisper. They get hints and 2 guesses to find out it's you." }] }),
  component: () => (
    <AppShell wide>
      <WhisperHub hrefFor={(t) => `/whisper/${t}`} demoHref="/gift/demo-whisper" linkHref="/inbox" />
    </AppShell>
  ),
});
