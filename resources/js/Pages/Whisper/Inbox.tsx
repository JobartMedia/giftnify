import React from 'react';
import { Head } from '@inertiajs/react';
import { AppLayout } from '../../Layouts/AppLayout';
import { WhisperInbox, type InboxItem, type InboxLink } from '../../Components/whisper/WhisperInbox';

const csrfHeaders = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  if (m) return { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) };
  return { 'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content || '' };
};

export default function Inbox({ link, prompts, items, reveal_price }: { link: InboxLink; prompts: string[]; items: InboxItem[]; reveal_price: string | null }) {
  const save = async (v: { prompt?: string | null; open?: boolean }) => {
    const res = await fetch('/inbox/link', {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrfHeaders() },
      body: JSON.stringify(v),
    });
    return res.ok;
  };
  return (
    <AppLayout>
      <Head title="Whisper inbox" />
      <div className="px-4 pb-10 pt-6 sm:px-6">
        <WhisperInbox link={link} prompts={prompts} items={items} revealPrice={reveal_price} save={save} openHref={(t) => `/gift/${t}`} />
      </div>
    </AppLayout>
  );
}
