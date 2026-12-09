import React, { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { AdminLayout } from '../../Layouts/AdminLayout';
import { CheckCircle2, ExternalLink, Loader2, Mail, MessageSquare, Send } from 'lucide-react';
import { toast } from 'sonner';

interface Settings {
  key_set: boolean; key_ending: string | null; sender_email: string; sender_name: string; enabled: boolean;
  sms_enabled: boolean; sms_sender: string; email_ready: boolean; sms_ready: boolean;
  account: { email?: string; company?: string; sms_credits?: number | null } | null;
  webhook_url: string; suppressed: number;
}

const csrf = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return m ? { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) } : {};
};
const box = 'rounded-2xl border border-white/10 bg-white/[0.03] p-5';
const input = 'mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-pink-400';

export default function BrevoSettings({ settings, adminEmail }: { settings: Settings; adminEmail: string }) {
  const { errors } = usePage().props as { errors: Record<string, string> };
  const [f, setF] = useState({ api_key: '', sender_email: settings.sender_email, sender_name: settings.sender_name, enabled: settings.enabled, sms_enabled: settings.sms_enabled, sms_sender: settings.sms_sender });
  const [saving, setSaving] = useState(false);
  const [to, setTo] = useState(adminEmail);
  const [test, setTest] = useState<{ busy: boolean; ok?: boolean; text?: string }>({ busy: false });

  const save = (extra: Record<string, unknown> = {}) => {
    setSaving(true);
    router.post('/admin/settings/brevo', { ...f, ...extra }, {
      preserveScroll: true,
      onSuccess: () => { setF((x) => ({ ...x, api_key: '' })); toast.success('Brevo settings saved.'); },
      onFinish: () => setSaving(false),
    });
  };
  const runTest = async () => {
    setTest({ busy: true });
    const res = await fetch('/admin/settings/brevo/test', { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrf() }, body: JSON.stringify({ to }) });
    const d = await res.json().catch(() => ({}));
    setTest({ busy: false, ok: !!d.ok, text: d.message || (d.ok ? 'Done.' : 'It did not work.') });
  };

  return (
    <AdminLayout>
      <Head title="Brevo email & SMS — Staff" />
      <div className="mx-auto max-w-3xl space-y-6 pb-16">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-extrabold text-white"><Mail className="size-6 text-pink-400" aria-hidden /> Brevo email &amp; SMS</h1>
          <p className="mt-2 text-sm text-white/60">Connect Brevo and every Giftnify email goes through it: gifts delivered to the receiver's email, sign-in codes, password resets and birthday reminders. You can also send gifts by SMS with your Brevo SMS credits. The key is stored encrypted.</p>
        </div>

        <section className={box}>
          <div className="grid gap-2 sm:grid-cols-2">
            <p className={`flex items-center gap-2 font-bold ${settings.email_ready ? 'text-emerald-300' : 'text-amber-300'}`}>
              {settings.email_ready ? <CheckCircle2 className="size-5" aria-hidden /> : <Mail className="size-5" aria-hidden />}
              {settings.email_ready ? 'Email delivery is on' : 'Email delivery is off'}
            </p>
            <p className={`flex items-center gap-2 font-bold ${settings.sms_ready ? 'text-emerald-300' : 'text-white/50'}`}>
              <MessageSquare className="size-5" aria-hidden /> {settings.sms_ready ? 'SMS delivery is on' : 'SMS delivery is off'}
            </p>
          </div>
          {settings.account?.email && (
            <p className="mt-2 text-sm text-white/60">Brevo account: <b className="text-white">{settings.account.company || settings.account.email}</b>{settings.account.sms_credits != null && <> · {settings.account.sms_credits} SMS credits</>}</p>
          )}
          {settings.key_set && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input value={to} onChange={(e) => setTo(e.target.value)} aria-label="Send test email to" className="w-64 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none" />
              <button type="button" onClick={runTest} disabled={test.busy} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/15">
                {test.busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Send a test email
              </button>
              {test.text && <p className={`w-full text-sm font-semibold ${test.ok ? 'text-emerald-300' : 'text-red-300'}`}>{test.text}</p>}
            </div>
          )}
        </section>

        <section className={box}>
          <h2 className="font-bold text-white">Connect</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-white/60">
            <li>In Brevo, open <b className="text-white/80">Senders, domains &amp; dedicated IPs</b> and verify your sender email (best: authenticate your domain so emails don't land in spam).</li>
            <li>Open <b className="text-white/80">SMTP &amp; API → API keys</b>, create a key (it starts with <code>xkeysib-</code>) and paste it below.</li>
          </ol>
          <a href="https://app.brevo.com/settings/keys/api" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-pink-300 underline">Open Brevo API keys <ExternalLink className="size-3" aria-hidden /></a>

          <label className="mt-5 block text-sm font-semibold text-white/85">API key
            {settings.key_set && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-300">Saved · ends {settings.key_ending}</span>}
            <input type="password" autoComplete="off" spellCheck={false} value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })}
              placeholder={settings.key_set ? 'Leave empty to keep the saved key' : 'xkeysib-…'} className={input} />
          </label>
          {errors?.api_key && <p className="mt-1 text-xs font-semibold text-red-300">{errors.api_key}</p>}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-white/85">Sender email (verified in Brevo)
              <input type="email" value={f.sender_email} onChange={(e) => setF({ ...f, sender_email: e.target.value })} placeholder="hello@giftnify.app" className={input} />
            </label>
            <label className="block text-sm font-semibold text-white/85">Sender name
              <input value={f.sender_name} onChange={(e) => setF({ ...f, sender_name: e.target.value })} placeholder="Giftnify" className={input} />
            </label>
          </div>
          {errors?.sender_email && <p className="mt-1 text-xs font-semibold text-red-300">{errors.sender_email}</p>}

          <div className="mt-5 grid gap-3">
            <label className="flex items-start gap-3 text-sm text-white/85">
              <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} className="mt-0.5 size-4 shrink-0 accent-pink-500" />
              <span><b>Use Brevo for Giftnify emails</b><span className="block text-xs text-white/50">Gift delivery by email, reminders, codes and resets. Turn off to pause without removing the key.</span></span>
            </label>
            <label className="flex items-start gap-3 text-sm text-white/85">
              <input type="checkbox" checked={f.sms_enabled} onChange={(e) => setF({ ...f, sms_enabled: e.target.checked })} className="mt-0.5 size-4 shrink-0 accent-pink-500" />
              <span><b>Also send gifts by SMS with Brevo</b><span className="block text-xs text-white/50">Needs SMS credits in Brevo (bought separately). Used when Termii isn't set up.</span></span>
            </label>
            {f.sms_enabled && (
              <label className="block max-w-xs text-sm font-semibold text-white/85">SMS sender name
                <input value={f.sms_sender} onChange={(e) => setF({ ...f, sms_sender: e.target.value })} maxLength={15} placeholder="Giftnify" className={input} />
                <span className="mt-1 block text-xs font-normal text-white/45">Up to 11 letters or numbers, no spaces.</span>
              </label>
            )}
            {errors?.sms_sender && <p className="text-xs font-semibold text-red-300">{errors.sms_sender}</p>}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => save()} disabled={saving} className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#07040d] hover:bg-white/90 disabled:opacity-50">{saving ? 'Checking with Brevo…' : 'Save'}</button>
            {settings.key_set && <button type="button" onClick={() => { if (confirm('Disconnect Brevo? Email delivery will stop.')) save({ clear_key: true, api_key: '' }); }} className="text-sm font-semibold text-white/50 hover:text-white">Disconnect</button>}
          </div>
        </section>

        <section className={box}>
          <h2 className="text-lg font-extrabold text-white">Unsubscribes and bounces</h2>
          <p className="mt-1 text-sm text-white/60">Every Giftnify email has an Unsubscribe link (and one-click unsubscribe for Gmail and Yahoo). Addresses that unsubscribe, bounce, complain or are invalid go on the do-not-email list and are skipped. Codes people ask for themselves still go out.</p>
          <p className="mt-3 text-sm font-bold text-white">{settings.suppressed} {settings.suppressed === 1 ? 'address' : 'addresses'} on the do-not-email list</p>
          <p className="mt-4 text-sm font-semibold text-white/80">Brevo webhook (Transactional → Settings → Webhooks): tick hard bounce, spam, blocked, invalid email and unsubscribed, and use this URL:</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-black/40 px-3 py-2 text-xs text-white/80">{settings.webhook_url}</code>
            <button type="button" onClick={() => { navigator.clipboard?.writeText(settings.webhook_url); toast.success('Copied.'); }} className="shrink-0 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/10">Copy</button>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
