import React, { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { AdminLayout } from '../../Layouts/AdminLayout';
import { CheckCircle2, Copy, ExternalLink, Loader2, MessageCircle, RefreshCw, Send } from 'lucide-react';
import { toast } from 'sonner';

interface Settings {
  enabled: boolean; ready: boolean; token_set: boolean; token_ending: string | null; app_secret_set: boolean;
  phone_number_id: string; waba_id: string; display_number: string | null; verified_name: string | null; quality: string | null;
  webhook_url: string; verify_token: string; templates: { name: string; status: string }[]; last_error: string | null;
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
const LABELS: Record<string, string> = {
  giftnify_gift_arrived: 'Gift arrived', giftnify_whisper: 'Whisper', giftnify_gift_teaser: 'Scheduled-gift teaser',
  giftnify_order_update: 'Order updates', giftnify_code: 'Verification code',
};
const pill = (s: string) => s === 'APPROVED' ? 'bg-emerald-500/15 text-emerald-300' : s === 'PENDING' || s === 'IN_APPEAL' ? 'bg-amber-500/15 text-amber-300' : s === 'NOT_CREATED' ? 'bg-white/10 text-white/60' : 'bg-red-500/15 text-red-300';

export default function WhatsAppSettings({ settings: initial, adminPhone }: { settings: Settings; adminPhone: string }) {
  const { errors } = usePage().props as { errors: Record<string, string> };
  const [settings, setSettings] = useState(initial);
  const [f, setF] = useState({ access_token: '', app_secret: '', phone_number_id: initial.phone_number_id, waba_id: initial.waba_id, enabled: initial.enabled });
  const [saving, setSaving] = useState(false);
  const [tplBusy, setTplBusy] = useState(false);
  const [to, setTo] = useState(adminPhone);
  const [test, setTest] = useState<{ busy: boolean; ok?: boolean; text?: string }>({ busy: false });

  const save = () => {
    setSaving(true);
    router.post('/admin/settings/whatsapp', f, {
      preserveScroll: true,
      onSuccess: (p) => { setF((x) => ({ ...x, access_token: '', app_secret: '' })); const s = (p.props as any).settings; if (s) setSettings(s); },
      onFinish: () => setSaving(false),
    });
  };
  const templates = async () => {
    setTplBusy(true);
    const d = await post('/admin/settings/whatsapp/templates');
    setTplBusy(false);
    if (d.settings) setSettings(d.settings);
    (d.ok ? toast.success : toast.error)(d.message || 'Done.');
  };
  const runTest = async () => {
    setTest({ busy: true });
    const d = await post('/admin/settings/whatsapp/test', { to });
    setTest({ busy: false, ok: !!d.ok, text: d.message });
  };
  const copy = (t: string) => { navigator.clipboard?.writeText(t); toast.success('Copied.'); };
  const approved = settings.templates.filter((t) => t.status === 'APPROVED').length;

  return (
    <AdminLayout>
      <Head title="WhatsApp — Staff" />
      <div className="mx-auto max-w-3xl space-y-6 pb-16">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-extrabold text-white"><MessageCircle className="size-6 text-emerald-400" aria-hidden /> WhatsApp</h1>
          <p className="mt-2 text-sm text-white/60">Connect Giftnify's WhatsApp number through Meta's WhatsApp Cloud API. Gifts, whispers, scheduled-gift teasers, order updates and verification codes then reach receivers on WhatsApp from Giftnify's own number. The token and app secret are stored encrypted.</p>
        </div>

        <section className={box}>
          <p className={`flex items-center gap-2 font-bold ${settings.ready && approved ? 'text-emerald-300' : 'text-amber-300'}`}>
            {settings.ready && approved ? <CheckCircle2 className="size-5" aria-hidden /> : <MessageCircle className="size-5" aria-hidden />}
            {settings.ready ? (approved ? `Connected: ${settings.verified_name ?? ''} ${settings.display_number ?? ''}` : 'Connected, waiting for Meta to approve the templates') : settings.token_set ? 'Not sending yet' : 'Not connected'}
          </p>
          {settings.quality && <p className="mt-1 text-xs text-white/55">Number quality: {settings.quality}</p>}
          {settings.last_error && <p className="mt-2 text-xs text-red-300">{settings.last_error}</p>}
        </section>

        <section className={`${box} space-y-4`}>
          <h2 className="font-bold text-white">1. Number and access</h2>
          <ol className="list-decimal space-y-1 pl-5 text-xs text-white/60">
            <li>In <a className="text-pink-300 underline" href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">Meta for Developers</a>, create a Business app and add the WhatsApp product, linked to Giftnify's Meta Business account.</li>
            <li>WhatsApp → API Setup: add Giftnify's number. Copy the <b>Phone number ID</b> and <b>WhatsApp Business Account ID</b>.</li>
            <li>Business Settings → System users: create one, give it the app and the WhatsApp account, and generate a <b>permanent token</b> with whatsapp_business_messaging and whatsapp_business_management. Paste it below.</li>
          </ol>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-bold text-white/70">Phone number ID<input className={input} value={f.phone_number_id} onChange={(e) => setF({ ...f, phone_number_id: e.target.value })} inputMode="numeric" />{errors.phone_number_id && <span className="mt-1 block text-red-300">{errors.phone_number_id}</span>}</label>
            <label className="text-xs font-bold text-white/70">WhatsApp Business Account ID<input className={input} value={f.waba_id} onChange={(e) => setF({ ...f, waba_id: e.target.value })} inputMode="numeric" />{errors.waba_id && <span className="mt-1 block text-red-300">{errors.waba_id}</span>}</label>
          </div>
          <label className="block text-xs font-bold text-white/70">Permanent access token {settings.token_set && <span className="font-normal text-white/45">(saved, ends …{settings.token_ending}; paste a new one to replace)</span>}
            <input className={input} type="password" autoComplete="off" value={f.access_token} onChange={(e) => setF({ ...f, access_token: e.target.value })} placeholder={settings.token_set ? '••••••••' : 'EAAG…'} />
            {errors.access_token && <span className="mt-1 block text-red-300">{errors.access_token}</span>}
          </label>
          <label className="flex items-center gap-2 text-sm text-white/80"><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} className="size-4 accent-pink-500" /> Send gift messages on WhatsApp</label>
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-gradient-button px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">{saving && <Loader2 className="size-4 animate-spin" />} Save and check</button>
        </section>

        <section className={`${box} space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-white">2. Message templates</h2>
            <button onClick={templates} disabled={tplBusy || !settings.token_set} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/15 disabled:opacity-50">
              {tplBusy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Create / refresh templates
            </button>
          </div>
          <p className="text-xs text-white/55">WhatsApp only lets businesses start a chat with an approved template. This submits Giftnify's templates to Meta; each one is used as soon as Meta approves it (usually minutes). Until then, that message falls back to SMS or the sender shares the link.</p>
          <ul className="divide-y divide-white/5">
            {settings.templates.map((t) => (
              <li key={t.name} className="flex items-center justify-between py-2 text-sm">
                <span className="text-white/80">{LABELS[t.name] ?? t.name} <span className="font-mono text-[11px] text-white/35">{t.name}</span></span>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill(t.status)}`}>{t.status.replace('_', ' ').toLowerCase()}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${box} space-y-3`}>
          <h2 className="font-bold text-white">3. Webhook (delivery reports and approvals)</h2>
          <p className="text-xs text-white/55">Meta app → WhatsApp → Configuration → Webhook: paste these, then subscribe to <b>messages</b> and <b>message_template_status_update</b>.</p>
          {[['Callback URL', settings.webhook_url], ['Verify token', settings.verify_token]].map(([l, v]) => (
            <div key={l} className="flex items-center gap-2">
              <span className="w-28 shrink-0 text-xs font-bold text-white/60">{l}</span>
              <code className="min-w-0 flex-1 truncate rounded-lg bg-black/30 px-3 py-2 text-xs text-white/85">{v}</code>
              <button onClick={() => copy(v)} className="grid size-8 place-items-center rounded-lg bg-white/10 text-white" aria-label={`Copy ${l}`}><Copy className="size-4" /></button>
            </div>
          ))}
          <label className="block text-xs font-bold text-white/70">App secret {settings.app_secret_set && <span className="font-normal text-white/45">(saved)</span>} <span className="font-normal text-white/45">— Meta app → App settings → Basic</span>
            <input className={input} type="password" autoComplete="off" value={f.app_secret} onChange={(e) => setF({ ...f, app_secret: e.target.value })} placeholder={settings.app_secret_set ? '••••••••' : '32 letters and numbers'} />
            {errors.app_secret && <span className="mt-1 block text-red-300">{errors.app_secret}</span>}
          </label>
          <button onClick={save} disabled={saving || !f.app_secret} className="rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Save app secret</button>
        </section>

        <section className={`${box} space-y-3`}>
          <h2 className="font-bold text-white">4. Send a test</h2>
          <div className="flex gap-2">
            <input className={`${input} mt-0`} value={to} onChange={(e) => setTo(e.target.value)} placeholder="+234 803 555 0142" inputMode="tel" />
            <button onClick={runTest} disabled={test.busy || !settings.ready} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-500/20 px-4 text-sm font-bold text-emerald-200 disabled:opacity-50">{test.busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Send</button>
          </div>
          {test.text && <p className={`text-sm ${test.ok ? 'text-emerald-300' : 'text-red-300'}`}>{test.text}</p>}
          <a className="inline-flex items-center gap-1 text-xs text-white/50 underline" href="https://business.facebook.com/wa/manage/home/" target="_blank" rel="noreferrer">WhatsApp Manager <ExternalLink className="size-3" /></a>
        </section>
      </div>
    </AdminLayout>
  );
}
