import React, { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { AdminLayout } from '../../Layouts/AdminLayout';
import { CheckCircle2, Copy, ExternalLink, Globe, Loader2, Mail, RefreshCw, Send } from 'lucide-react';
import { toast } from 'sonner';

interface DnsRecord { record?: string; name: string; type: string; value: string; priority?: number; status?: string }
interface Domain { id: string; name: string; status: string; records: DnsRecord[] }
interface Settings {
  key_set: boolean; key_ending: string | null; sender_email: string; sender_name: string; enabled: boolean;
  email_ready: boolean; domain: Domain | null; restricted: boolean; webhook_url: string; webhook_secret_set: boolean;
  suppressed: number; mailer: string;
}

const csrf = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return m ? { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) } : {};
};
const post = async (url: string, body: unknown = {}) => {
  const res = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...csrf() }, body: JSON.stringify(body) });
  return res.json().catch(() => ({ ok: false, message: 'Something went wrong. Try again.' }));
};
const box = 'rounded-2xl border border-white/10 bg-white/[0.03] p-5';
const input = 'mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-pink-400';
const statusColor = (s?: string) => (s === 'verified' ? 'text-emerald-300 bg-emerald-500/15' : s === 'failed' || s === 'temporary_failure' ? 'text-red-300 bg-red-500/15' : 'text-amber-300 bg-amber-500/15');

export default function ResendSettings({ settings, adminEmail }: { settings: Settings; adminEmail: string }) {
  const { errors } = usePage().props as { errors: Record<string, string> };
  const [f, setF] = useState({ api_key: '', webhook_secret: '', sender_email: settings.sender_email, sender_name: settings.sender_name, enabled: settings.enabled });
  const [saving, setSaving] = useState(false);
  const [to, setTo] = useState(adminEmail);
  const [test, setTest] = useState<{ busy: boolean; ok?: boolean; text?: string }>({ busy: false });
  const [domain, setDomain] = useState<Domain | null>(settings.domain);
  const [domBusy, setDomBusy] = useState(false);
  const [domMsg, setDomMsg] = useState<string | null>(null);

  const save = (extra: Record<string, unknown> = {}) => {
    setSaving(true);
    router.post('/admin/settings/resend', { ...f, ...extra }, {
      preserveScroll: true,
      onSuccess: (p) => {
        setF((x) => ({ ...x, api_key: '', webhook_secret: '' }));
        const s = (p.props as unknown as { settings: Settings }).settings;
        if (s) setDomain(s.domain);
        toast.success('Resend settings saved.');
      },
      onFinish: () => setSaving(false),
    });
  };
  const runTest = async () => {
    setTest({ busy: true });
    const d = await post('/admin/settings/resend/test', { to });
    setTest({ busy: false, ok: !!d.ok, text: d.message || (d.ok ? 'Done.' : 'It did not work.') });
  };
  const setupDomain = async () => {
    setDomBusy(true); setDomMsg(null);
    const d = await post('/admin/settings/resend/domain');
    setDomBusy(false);
    if (d.ok) setDomain(d.domain); else setDomMsg(d.message || 'It did not work.');
  };
  const copy = (t: string) => { navigator.clipboard?.writeText(t); toast.success('Copied.'); };

  const live = settings.email_ready && settings.mailer === 'resend_api';

  return (
    <AdminLayout>
      <Head title="Resend email — Staff" />
      <div className="mx-auto max-w-3xl space-y-6 pb-16">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-extrabold text-white"><Mail className="size-6 text-pink-400" aria-hidden /> Resend email</h1>
          <p className="mt-2 text-sm text-white/60">Paste a Resend API key and switch it on: every Giftnify email then goes through Resend (gift deliveries, sign-in codes, password resets, birthday reminders). It takes over from Brevo and the server's own mail. Keys are stored encrypted.</p>
        </div>

        <section className={box}>
          <p className={`flex items-center gap-2 font-bold ${live ? 'text-emerald-300' : 'text-amber-300'}`}>
            {live ? <CheckCircle2 className="size-5" aria-hidden /> : <Mail className="size-5" aria-hidden />}
            {live ? 'Emails are going out through Resend' : settings.key_set ? 'Resend is not sending yet' : 'Not connected'}
          </p>
          {!live && <p className="mt-1 text-sm text-white/55">Emails currently go out through: <b className="text-white/80">{settings.mailer === 'brevo' ? 'Brevo' : settings.mailer === 'sendmail' ? "the server's own mail" : settings.mailer}</b></p>}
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
          <h2 className="font-bold text-white">1. Connect</h2>
          <p className="mt-1 text-sm text-white/60">In Resend, open <b className="text-white/80">API Keys → Create API key</b>. Choose <b className="text-white/80">Full access</b> so Giftnify can also set up your domain here. The key starts with <code>re_</code>.</p>
          <a href="https://resend.com/api-keys" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-pink-300 underline">Open Resend API keys <ExternalLink className="size-3" aria-hidden /></a>

          <label className="mt-5 block text-sm font-semibold text-white/85">API key
            {settings.key_set && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-300">Saved · ends {settings.key_ending}</span>}
            <input type="password" autoComplete="off" spellCheck={false} value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })}
              placeholder={settings.key_set ? 'Leave empty to keep the saved key' : 're_…'} className={input} />
          </label>
          {errors?.api_key && <p className="mt-1 text-xs font-semibold text-red-300">{errors.api_key}</p>}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-white/85">Send from
              <input type="email" value={f.sender_email} onChange={(e) => setF({ ...f, sender_email: e.target.value })} placeholder="hello@giftnify.app" className={input} />
            </label>
            <label className="block text-sm font-semibold text-white/85">Sender name
              <input value={f.sender_name} onChange={(e) => setF({ ...f, sender_name: e.target.value })} placeholder="Giftnify" className={input} />
            </label>
          </div>
          {errors?.sender_email && <p className="mt-1 text-xs font-semibold text-red-300">{errors.sender_email}</p>}

          <label className="mt-5 flex items-start gap-3 text-sm text-white/85">
            <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} className="mt-0.5 size-4 shrink-0 accent-pink-500" />
            <span><b>Use Resend for Giftnify emails</b><span className="block text-xs text-white/50">Turn off to pause without removing the key (email falls back to Brevo or the server's mail).</span></span>
          </label>

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => save()} disabled={saving} className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#07040d] hover:bg-white/90 disabled:opacity-50">{saving ? 'Checking with Resend…' : 'Save'}</button>
            {settings.key_set && <button type="button" onClick={() => { if (confirm('Disconnect Resend? Email falls back to Brevo or the server\'s mail.')) save({ clear_key: true, api_key: '' }); }} className="text-sm font-semibold text-white/50 hover:text-white">Disconnect</button>}
          </div>
        </section>

        <section className={box}>
          <h2 className="flex items-center gap-2 font-bold text-white"><Globe className="size-4 text-pink-300" aria-hidden /> 2. Verify your domain</h2>
          <p className="mt-1 text-sm text-white/60">Resend only sends from a domain you've verified. Giftnify adds the domain to Resend for you; then publish the DNS records below (cPanel → Zone Editor) and press Check again. Verification usually takes a few minutes.</p>
          {domain ? (
            <div className="mt-4">
              <p className="flex items-center gap-2 text-sm font-bold text-white">{domain.name}
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${statusColor(domain.status)}`}>{domain.status === 'verified' ? 'Verified' : domain.status.replace(/_/g, ' ')}</span>
              </p>
              {domain.records.length > 0 && domain.status !== 'verified' && (
                <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/5 text-white/50"><tr><th className="px-3 py-2">Type</th><th className="px-3 py-2">Name</th><th className="px-3 py-2">Value</th><th className="px-3 py-2">Priority</th><th className="px-3 py-2">Status</th></tr></thead>
                    <tbody>
                      {domain.records.map((r, i) => (
                        <tr key={i} className="border-t border-white/10 align-top text-white/80">
                          <td className="px-3 py-2 font-bold">{r.type}</td>
                          <td className="px-3 py-2"><button type="button" onClick={() => copy(r.name)} className="inline-flex items-center gap-1 font-mono hover:text-white">{r.name}<Copy className="size-3" aria-hidden /></button></td>
                          <td className="max-w-[16rem] px-3 py-2"><button type="button" onClick={() => copy(r.value)} className="inline-flex items-start gap-1 break-all text-left font-mono hover:text-white">{r.value}<Copy className="mt-0.5 size-3 shrink-0" aria-hidden /></button></td>
                          <td className="px-3 py-2">{r.priority ?? ''}</td>
                          <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 font-bold ${statusColor(r.status)}`}>{r.status || '—'}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : settings.restricted ? (
            <p className="mt-3 text-sm text-amber-200">This key is "sending access" only, so the domain can't be checked from here. Make sure it's verified in Resend → Domains.</p>
          ) : null}
          {settings.key_set && !settings.restricted && (
            <button type="button" onClick={setupDomain} disabled={domBusy} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/15 disabled:opacity-50">
              {domBusy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />} {domain ? 'Check again' : 'Set up my domain in Resend'}
            </button>
          )}
          {domMsg && <p className="mt-2 text-sm font-semibold text-red-300">{domMsg}</p>}
        </section>

        <section className={box}>
          <h2 className="font-bold text-white">3. Bounces and spam reports (optional)</h2>
          <p className="mt-1 text-sm text-white/60">In Resend → Webhooks → Add endpoint, use this URL and tick <b className="text-white/80">email.bounced</b> and <b className="text-white/80">email.complained</b>. Then paste the webhook's signing secret here. Bounced or complaining addresses go on the do-not-email list ({settings.suppressed} now), which protects your sending reputation.</p>
          <div className="mt-3 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-black/40 px-3 py-2 text-xs text-white/80">{settings.webhook_url}</code>
            <button type="button" onClick={() => copy(settings.webhook_url)} className="shrink-0 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/10">Copy</button>
          </div>
          <label className="mt-4 block text-sm font-semibold text-white/85">Signing secret
            {settings.webhook_secret_set && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-300">Saved</span>}
            <input type="password" autoComplete="off" spellCheck={false} value={f.webhook_secret} onChange={(e) => setF({ ...f, webhook_secret: e.target.value })} placeholder={settings.webhook_secret_set ? 'Leave empty to keep it' : 'whsec_…'} className={input} />
          </label>
          {errors?.webhook_secret && <p className="mt-1 text-xs font-semibold text-red-300">{errors.webhook_secret}</p>}
          <button type="button" onClick={() => save()} disabled={saving} className="mt-3 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/15 disabled:opacity-50">Save secret</button>
        </section>
      </div>
    </AdminLayout>
  );
}
