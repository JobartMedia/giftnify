import { createFileRoute, redirect } from "@tanstack/react-router";

/** Sorry is now one of the Whisper types. */
export const Route = createFileRoute("/sorry")({
  beforeLoad: () => { throw redirect({ to: "/whisper/$type", params: { type: "sorry" } }); },
});
