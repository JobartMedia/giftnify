import React from 'react';
import { Head, usePage } from '@inertiajs/react';
import { WhisperLink, type LinkProfile, type LinkSendResult } from '../../Components/whisper/WhisperLink';
import { Wordmark } from '../../Layouts/AppLayout';

const csrfHeaders = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  if (m) return { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) };
  return { 'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content || '' };
};

export default function WhisperLinkPage({ profile, is_owner }: { profile: LinkProfile; prompts: string[]; is_owner: boolean }) {
  const { auth } = usePage().props as any;
  const here = `/w/${profile.username}`;
  const url = typeof window !== 'undefined' ? `${window.location.origin}${here}` : here;

  const send = async (input: { message: string; hints: string[]; prompt: string }): Promise<LinkSendResult> => {
    const res = await fetch(here, {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrfHeaders() },
      body: JSON.stringify(input),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, count: d.count };
    if (res.status === 401 || res.status === 419) return { ok: false, error: 'Create a free account to send.', needsAccount: true };
    return { ok: false, error: d.message || 'That did not send. Try again.' };
  };

  return (
    <>
      <Head title={`@${profile.username} · ${profile.prompt}`}>
        <meta name="description" content={`Send @${profile.username} an anonymous whisper on Giftnify: "${profile.prompt}"`} />
        <meta property="og:title" content={`${profile.prompt} · @${profile.username}`} />
        <meta property="og:description" content="Send me an anonymous whisper on Giftnify 🤫" />
        <meta property="og:image" content="/images/share/whisper-bg.webp" />
      </Head>
      <WhisperLink
        profile={profile}
        isOwner={is_owner}
        signedIn={!!auth?.user}
        send={send}
        signUpHref={`/register?redirect=${encodeURIComponent(here)}`}
        ownHref={auth?.user ? '/inbox' : `/register?redirect=${encodeURIComponent('/inbox')}`}
        linkUrl={url}
        logo={<a href="/" aria-label="Giftnify home"><Wordmark light /></a>}
      />
    </>
  );
}
