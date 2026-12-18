import { NotificationBell } from '../../Components/notifications/NotificationBell';
import { webNotifications } from '../../lib/notifications';
import { InstallNudge } from '../../Components/InstallNudge';
import React from 'react';
import { Head, usePage } from '@inertiajs/react';
import { WhisperLink, type LinkProfile, type LinkSendResult } from '../../Components/whisper/WhisperLink';
import { Wordmark } from '../../Components/Wordmark';

const csrfHeaders = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  if (m) return { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) };
  return { 'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content || '' };
};

export default function WhisperLinkPage({ profile, is_owner }: { profile: LinkProfile; prompts: string[]; is_owner: boolean }) {
  const { auth, cms } = usePage().props as any;
  const here = `/w/${profile.username}`;
  const url = typeof window !== 'undefined' ? `${window.location.origin}${here}` : here;

  const send = async (input: { message: string; hints: string[]; prompt: string }): Promise<LinkSendResult> => {
    const res = await fetch(here, {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrfHeaders() },
      body: JSON.stringify(input),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, count: d.count, claimToken: d.claim_token };
    if (res.status === 419) return { ok: false, error: 'This page expired. Refresh and send again.' };
    return { ok: false, error: d.message || 'That did not send. Try again.' };
  };

  return (
    <>
      {auth?.user && (
        <div className="fixed right-3 top-[max(env(safe-area-inset-top),12px)] z-50">
          <NotificationBell api={webNotifications} initialUnread={auth.user.notifications_unread ?? 0} tone="dark" sounds={cms?.site?.sounds} />
        </div>
      )}
      {/* Link-preview tags come from the server (app.blade.php), so crawlers see them. */}
      <Head title={`@${profile.username}: ${profile.prompt} 🤫`} />
      <WhisperLink
        afterSent={<InstallNudge after="whisper" dark />}
        profile={profile}
        isOwner={is_owner}
        signedIn={!!auth?.user}
        send={send}
        signUpHref={`/register?redirect=${encodeURIComponent(here)}`}
        ownHref={auth?.user ? '/inbox' : `/register?redirect=${encodeURIComponent('/inbox')}`}
        linkUrl={url}
        claim={(tokens) => fetch('/whispers/claim', { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrfHeaders() }, body: JSON.stringify({ tokens }) }).then((r) => { if (!r.ok) throw new Error('claim'); })}
        logo={<a href="/" aria-label="Giftnify home"><Wordmark light /></a>}
      />
    </>
  );
}
