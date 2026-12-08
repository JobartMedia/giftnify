import React, { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { AdminLayout } from '../../Layouts/AdminLayout';
import { CheckCircle2, ExternalLink, Loader2, Sparkles, Zap } from 'lucide-react';
import { toast } from 'sonner';

interface Provider { id: string; label: string; model: string; keys: string; search: boolean; key_required: boolean; base_url: string | null; compat: boolean }
interface Settings {
  provider: string; model: string; web_search: boolean; enabled: boolean; daily_limit: number;
  key_set: boolean; key_source: 'console' | 'env' | null; key_ending: string | null; base_url: string; ready: boolean; providers: Provider[];
}

const csrf = (): Record<string, string> => {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return m ? { 'X-XSRF-TOKEN': decodeURIComponent(m[1]) } : {};
};

export default function AiSettings({ settings }: { settings: Settings }) {
  const { errors } = usePage().props as { errors: Record<string, string> };
  const [f, setF] = useState({ provider: settings.provider, model: settings.model, api_key: '', base_url: settings.base_url, web_search: settings.web_search, enabled: settings.enabled, daily_limit: settings.daily_limit });
  const [saving, setSaving] = useState(false);
  const [test, setTest] = useState<{ busy: boolean; ok?: boolean; text?: string }>({ busy: false });
  const p = settings.providers.find((x) => x.id === f.provider) ?? settings.providers[0];
  const switching = f.provider !== settings.provider;

  const save = (extra: Record<string, unknown> = {}) => {
    setSaving(true);
    router.post('/admin/settings/ai', { ...f, ...extra }, {
      preserveScroll: true,
      onSuccess: () => { setF((x) => ({ ...x, api_key: '' })); toast.success('AI settings saved.'); },
      onFinish: () => setSaving(false),
    });
  };
  const runTest = async () => {
    setTest({ busy: true });
    const res = await fetch('/admin/settings/ai/test', { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', ...csrf() } });
    const d = await res.json().catch(() => ({}));
    setTest({ busy: false, ok: !!d.ok, text: d.ok ? `Replied: "${d.reply}"` : d.message || 'It did not answer.' });
  };
  const input = 'mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-pink-400';

  return (
    <AdminLayout>
      <Head title="AI Genie — Staff" />
      <div className="mx-auto max-w-3xl space-y-6 pb-16">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-extrabold text-white"><Sparkles className="size-6 text-pink-400" aria-hidden /> AI Genie</h1>
          <p className="mt-2 text-sm text-white/60">Powers GiftGenie chat (gift ideas, reading public profiles), the Whisper helper (pickup and apology lines), message writing and mystery hints. The key is stored encrypted.</p>
        </div>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <p className={`flex items-center gap-2 font-bold ${settings.key_set && settings.enabled ? 'text-emerald-300' : 'text-amber-300'}`}>
            {settings.ready ? <><CheckCircle2 className="size-5" aria-hidden /> On · {settings.providers.find((x) => x.id === settings.provider)?.label} · {settings.model}</> : !settings.enabled ? 'Switched off: people see "GiftGenie is waking up".' : 'Not set up yet: GiftGenie can\'t answer.'}
          </p>
          {settings.ready && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" onClick={runTest} disabled={test.busy} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/15">
                {test.busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Zap className="size-4" aria-hidden />} Test it
              </button>
              {test.text && <span className={`text-sm font-semibold ${test.ok ? 'text-emerald-300' : 'text-red-300'}`}>{test.text}</span>}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="font-bold text-white">Provider</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {settings.providers.map((x) => (
              <button key={x.id} type="button" onClick={() => setF({ ...f, provider: x.id, model: x.id === settings.provider ? settings.model : x.model, base_url: x.id === settings.provider ? settings.base_url : (x.base_url ?? '') })}
                className={`rounded-xl border px-4 py-3 text-left text-sm font-bold transition ${f.provider === x.id ? 'border-pink-400 bg-pink-500/10 text-white' : 'border-white/10 text-white/70 hover:border-white/25'}`}>
                {x.label}
                <span className="mt-0.5 block text-xs font-medium text-white/45">{x.model ? `Default model: ${x.model}` : 'Any OpenAI-compatible server'}</span>
                <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${x.search ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-white/50'}`}>{x.search ? 'Can read public profiles' : 'No web reading'}</span>
              </button>
            ))}
          </div>

          {p.compat && (
            <>
              <label className="mt-5 block text-sm font-semibold text-white/85">Server address (base URL)
                <input value={f.base_url} onChange={(e) => setF({ ...f, base_url: e.target.value })} placeholder={p.base_url || 'https://your-server.com/v1'} spellCheck={false} className={input} />
              </label>
              {errors?.base_url && <p className="mt-1 text-xs font-semibold text-red-300">{errors.base_url}</p>}
              {f.provider === 'ollama' && (
                <p className="mt-1 text-xs text-white/50">
                  On your own PC: keep <code>http://localhost:11434/v1</code> and no key (run <code>ollama pull {f.model || 'qwen3:8b'}</code> first). On the live website the server can't see your PC, so use Ollama Cloud: <code>https://ollama.com/v1</code> with an Ollama key.
                </p>
              )}
            </>
          )}

          <label className="mt-5 block text-sm font-semibold text-white/85">API key{!p.key_required && <span className="ml-1 font-normal text-white/45">(optional)</span>}
            {settings.key_set && !switching && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-300">Saved{settings.key_source === 'env' ? ' in .env' : ''} · ends {settings.key_ending}</span>}
            <input type="password" autoComplete="off" spellCheck={false} value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })}
              placeholder={switching || !settings.key_set ? `Paste your ${p.label} key` : 'Leave empty to keep the saved key'} className={input} />
          </label>
          {errors?.api_key && <p className="mt-1 text-xs font-semibold text-red-300">{errors.api_key}</p>}
          {p.keys && <a href={p.keys} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-pink-300 underline">Get a {p.label} key <ExternalLink className="size-3" aria-hidden /></a>}

          <label className="mt-4 block text-sm font-semibold text-white/85">Model
            <input value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} placeholder={p.model} className={input} />
          </label>
          {errors?.model && <p className="mt-1 text-xs font-semibold text-red-300">{errors.model}</p>}
          <p className="mt-1 text-xs text-white/45">Use the exact model name from your provider. Faster, cheaper models work well for gifts.</p>

          <div className="mt-5 grid gap-3">
            <label className="flex items-start gap-3 text-sm text-white/85">
              <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} className="mt-0.5 size-4 shrink-0 accent-pink-500" />
              <span><b>GiftGenie is on</b><span className="block text-xs text-white/50">Turn off to pause all AI features without removing the key.</span></span>
            </label>
            <label className="flex items-start gap-3 text-sm text-white/85">
              <input type="checkbox" checked={f.web_search} onChange={(e) => setF({ ...f, web_search: e.target.checked })} className="mt-0.5 size-4 shrink-0 accent-pink-500" />
              <span><b>Let GiftGenie read public profiles on the web</b><span className="block text-xs text-white/50">Only when the sender shares a public link or handle, and only to learn tastes for gift ideas. Works with Claude, ChatGPT and Gemini (billed by them; for Claude, enable web search in the Anthropic Console). {!p.search && <b className="text-amber-300">{p.label} can't read the web, so GiftGenie will ask the sender to describe the person instead.</b>}</span></span>
            </label>
            <label className="block text-sm font-semibold text-white/85">AI requests per person per day
              <input type="number" min={1} max={500} value={f.daily_limit} onChange={(e) => setF({ ...f, daily_limit: Number(e.target.value) })} className={`${input} max-w-[10rem]`} />
            </label>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => save()} disabled={saving} className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#07040d] hover:bg-white/90 disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
            {settings.key_source === 'console' && <button type="button" onClick={() => save({ clear_key: true, api_key: '' })} className="text-sm font-semibold text-white/50 hover:text-white">Remove saved key</button>}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
