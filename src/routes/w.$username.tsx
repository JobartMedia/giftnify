import { AppBell } from "@/components/giftnify/notifications/AppBell";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Logo } from "@/components/giftnify/ui";
import { WhisperLink, type LinkProfile } from "@/components/giftnify/whisper/WhisperLink";
import { claimWhispers, getWhisperLink, sendToWhisperLink } from "@/lib/whisperLink.functions";
import { API_URL, getToken } from "@/lib/api";

export const Route = createFileRoute("/w/$username")({
  head: ({ params }) => ({ meta: [{ title: `Whisper @${params.username} anonymously · Giftnify` }] }),
  component: LinkPage,
});

function LinkPage() {
  const { username } = Route.useParams();
  const [data, setData] = useState<{ profile: LinkProfile; is_owner: boolean } | null | undefined>(undefined);

  useEffect(() => {
    setData(undefined);
    getWhisperLink(username).then(setData).catch(() => setData(null));
  }, [username]);

  if (data === undefined) return <div className="min-h-[100dvh] bg-gradient-plum" aria-busy="true" />;
  if (data === null) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-gradient-plum px-5 text-center text-white">
        <div>
          <h1 className="font-display text-3xl font-extrabold">No one has that link</h1>
          <p className="mt-2 text-white/70">Check the spelling, or ask them to share it again.</p>
          <Link to="/inbox" className="mt-6 inline-flex h-12 items-center rounded-full bg-white px-6 font-extrabold text-plum">Get your own link</Link>
        </div>
      </div>
    );
  }

  const here = `/w/${data.profile.username}`;
  const signedIn = !!getToken();
  return (
    <WhisperLink
      profile={data.profile}
      isOwner={data.is_owner}
      signedIn={signedIn}
      send={(input) => sendToWhisperLink(username, input)}
      signUpHref={`/auth?mode=up&redirect=${encodeURIComponent(here)}`}
      ownHref={signedIn ? "/inbox" : `/auth?mode=up&redirect=${encodeURIComponent("/inbox")}`}
      linkUrl={typeof window !== "undefined" ? `${window.location.origin}${here}` : here}
      logo={<div className="flex items-center gap-2"><Link to="/" aria-label="Giftnify home"><Logo light /></Link><AppBell tone="dark" align="left" /></div>}
      claim={claimWhispers}
      imageUrl={`${API_URL}/og/w/${data.profile.username}.jpg`}
    />
  );
}
