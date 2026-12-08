import React from 'react';
import { Head, router } from '@inertiajs/react';
import { AppLayout } from '../Layouts/AppLayout';
import { WelcomeFlow, type WelcomeProfile } from '../Components/contacts/WelcomeFlow';
import type { GoogleStatus } from '../Components/contacts/GoogleConnect';
import type { PhoneContact, ImportSource } from '../Components/contacts/ContactImport';

const csrfHeaders = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  if (m) return { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) };
  return { 'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content || '' };
};
async function call(url: string, init: RequestInit = {}) {
  const res = await fetch(url, { credentials: 'same-origin', ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrfHeaders(), ...(init.headers || {}) } });
  const d = await res.json().catch(() => ({}));
  return { res, d };
}
const firstError = (d: any, fallback: string) => d?.message || (d?.errors && Object.values(d.errors).flat()[0]) || fallback;

export default function Welcome({ profile, google, people, next, justConnected }: {
  profile: WelcomeProfile; google: GoogleStatus; people: number; next: string; justConnected: boolean;
}) {
  const connect = (want: 'both' | 'contacts' | 'calendar') => { window.location.href = `/integrations/google/connect?want=${want}&back=welcome`; };
  return (
    <AppLayout>
      <Head title="Welcome to Giftnify" />
      <WelcomeFlow
        profile={profile}
        google={google}
        people={people}
        justConnected={justConnected}
        next={next}
        links={{ whisper: '/whisper', leaderboard: '/leaderboard', send: '/create', occasions: '/occasions' }}
        go={(href) => router.visit(href)}
        saveProfile={async (data) => {
          const { res, d } = await call('/welcome/profile', { method: 'POST', body: JSON.stringify(data) });
          return res.ok ? { profile: d.profile } : { error: firstError(d, 'That did not save. Try again.') };
        }}
        connectGoogle={connect}
        googleContacts={async () => {
          const { res, d } = await call('/integrations/google/contacts');
          if (!res.ok) throw new Error(d.message || "Google Contacts didn't respond.");
          return d.contacts as PhoneContact[];
        }}
        importRows={async (rows: PhoneContact[], source: ImportSource) => {
          const { res, d } = await call('/occasions/contacts/import', { method: 'POST', body: JSON.stringify({ contacts: rows, source }) });
          return res.ok ? d : { error: firstError(d, 'That did not save. Try again.') };
        }}
        setCalendar={async (enabled) => {
          const { res, d } = await call('/integrations/google/calendar', { method: 'POST', body: JSON.stringify({ enabled }) });
          if (res.status === 409 && d.needs_connect) { connect('calendar'); return google; }
          if (!res.ok && d.available === undefined) throw new Error(d.message || "Google Calendar didn't respond.");
          return d as GoogleStatus;
        }}
        syncCalendar={async () => {
          const { d } = await call('/integrations/google/sync', { method: 'POST' });
          return d as GoogleStatus;
        }}
        finish={async () => { await call('/welcome/done', { method: 'POST' }); }}
      />
    </AppLayout>
  );
}
