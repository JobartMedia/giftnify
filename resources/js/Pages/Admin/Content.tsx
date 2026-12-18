import React, { useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { AdminLayout } from '../../Layouts/AdminLayout';
import { Bell, ImageUp, Music2, Palette, Pause, Play, RotateCcw, Share2, Trash2, Upload } from 'lucide-react';
import { SocialIcon } from '../../Components/social/SocialLinks';
import { toast } from 'sonner';

interface Track { id: string; title: string; mood: string; url: string; builtin: boolean; enabled: boolean }
interface Props {
  texts: Record<string, string>; textDefaults: Record<string, string>;
  features: Record<string, boolean>; featureLabels: Record<string, string>;
  whisper: { images: Record<string, string>; types: Record<string, { tagline?: string | null; heading?: string | null }> };
  types: { id: string; label: string }[];
  music: Track[];
  revealPrice: number;
  revealPriceUsd: number;
  socials: Record<string, string>;
  socialDefs: Record<string, string>;
  sounds: Record<string, string>;
  soundDefs: Record<string, { label: string; default: string }>;
}

const TEXT_LABELS: Record<string, string> = {
  home_headline: 'Home headline (first line)', home_headline_accent: 'Home headline (second line)', home_subtitle: 'Home subtitle', home_cta: 'Main button',
};
const box = 'rounded-2xl border border-white/10 bg-white/[0.03] p-5';
const input = 'mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-pink-400';
const btn = 'rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#07040d] hover:bg-white/90 disabled:opacity-50';

export default function Content(p: Props) {
  const [texts, setTexts] = useState(p.texts);
  const [features, setFeatures] = useState(p.features);
  const [revealPrice, setRevealPrice] = useState(String(p.revealPrice ?? 500));
  const [revealPriceUsd, setRevealPriceUsd] = useState(String(p.revealPriceUsd ?? 2));
  const [types, setTypes] = useState(p.whisper.types);
  const [saving, setSaving] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [track, setTrack] = useState<{ title: string; mood: string; file: File | null }>({ title: '', mood: '', file: null });
  const [socials, setSocials] = useState<Record<string, string>>(p.socials || {});
  const { errors } = usePage().props as unknown as { errors: Record<string, string> };
  const playUrl = (id: string, url: string) => {
    if (playing === id) { audio.current?.pause(); setPlaying(null); return; }
    audio.current?.pause(); const a = new Audio(url); void a.play(); audio.current = a; setPlaying(id); a.onended = () => setPlaying(null);
  };

  const post = (key: string, url: string, data: Record<string, unknown> | FormData, msg?: string) => {
    setSaving(key);
    router.post(url, data as never, { preserveScroll: true, forceFormData: data instanceof FormData, onSuccess: () => msg && toast.success(msg), onFinish: () => setSaving(null) });
  };
  const play = (t: Track) => {
    if (playing === t.id) { audio.current?.pause(); setPlaying(null); return; }
    audio.current?.pause(); const a = new Audio(t.url); void a.play(); audio.current = a; setPlaying(t.id); a.onended = () => setPlaying(null);
  };
  const imageFor = (key: string) => p.whisper.images[key] || `/images/whisper/${key}.webp`;

  return (
    <AdminLayout>
      <Head title="Site content & media — Staff" />
      <div className="mx-auto max-w-4xl space-y-6 pb-16">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-extrabold text-white"><Palette className="size-6 text-pink-400" aria-hidden /> Site content &amp; media</h1>
          <p className="mt-2 text-sm text-white/60">Edit what people see on the website and in the app: home text, which features are on, Whisper pictures and wording, and background music for video and voice messages. Changes show within a minute.</p>
        </div>

        {/* Text + features */}
        <section className={box}>
          <h2 className="font-bold text-white">Home page text</h2>
          <div className="mt-3 grid gap-4">
            {Object.keys(TEXT_LABELS).map((k) => (
              <label key={k} className="block text-sm font-semibold text-white/85">{TEXT_LABELS[k]}
                {k === 'home_subtitle'
                  ? <textarea rows={2} value={texts[k] ?? ''} onChange={(e) => setTexts({ ...texts, [k]: e.target.value })} placeholder={p.textDefaults[k]} className={input} />
                  : <input value={texts[k] ?? ''} onChange={(e) => setTexts({ ...texts, [k]: e.target.value })} placeholder={p.textDefaults[k]} className={input} />}
              </label>
            ))}
          </div>
          <h2 className="mt-6 font-bold text-white">Features</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {Object.entries(p.featureLabels).map(([k, label]) => (
              <label key={k} className="flex items-center gap-3 rounded-xl bg-black/20 px-3 py-2.5 text-sm text-white/85">
                <input type="checkbox" checked={!!features[k]} onChange={(e) => setFeatures({ ...features, [k]: e.target.checked })} className="size-4 accent-pink-500" /> {label}
              </label>
            ))}
          </div>
          <div className="mt-5 grid max-w-lg gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-white/80">
              Reveal price in Nigeria (₦)
              <input type="number" min={1} value={revealPrice} onChange={(e) => setRevealPrice(e.target.value)} className={input} />
            </label>
            <label className="block text-sm font-semibold text-white/80">
              Reveal price everywhere else (US$)
              <input type="number" min={0.5} step={0.5} value={revealPriceUsd} onChange={(e) => setRevealPriceUsd(e.target.value)} className={input} />
            </label>
          </div>
          <p className="mt-2 max-w-lg text-xs text-white/60">Or the receiver waits 7 days for 2 new guesses.</p>
          <button type="button" disabled={saving === 'texts'} onClick={() => post('texts', '/admin/content/texts', { texts, features, reveal_price_ngn: Number(revealPrice) || 500, reveal_price_usd: Number(revealPriceUsd) || 2 }, 'Saved.')} className={`${btn} mt-5`}>Save text &amp; features</button>
        </section>

        {/* Whisper */}
        <section className={box}>
          <h2 className="font-bold text-white">Whisper pictures &amp; wording</h2>
          <p className="mt-1 text-sm text-white/55">Pictures: JPG, PNG or WebP, 4:3 (about 1200×900), up to 4 MB. Leave wording empty to use the built-in text. In headings, {'{n}'} becomes the receiver's first name.</p>
          <div className="mt-4 grid gap-4">
            {[{ id: 'hero', label: 'Whisper landing page (wide picture)' }, ...p.types].map((t) => (
              <div key={t.id} className="grid gap-4 rounded-xl bg-black/20 p-4 sm:grid-cols-[180px_minmax(0,1fr)]">
                <div>
                  <img src={imageFor(t.id)} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
                  <div className="mt-2 flex gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/15">
                      <ImageUp className="size-3.5" aria-hidden /> Replace
                      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => {
                        const f = e.target.files?.[0]; if (!f) return;
                        const fd = new FormData(); fd.append('key', t.id); fd.append('image', f);
                        post(`img-${t.id}`, '/admin/content/whisper/image', fd, 'Picture updated.');
                      }} />
                    </label>
                    {p.whisper.images[t.id] && (
                      <button type="button" onClick={() => router.delete(`/admin/content/whisper/image/${t.id}`, { preserveScroll: true })} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-white/60 hover:text-white">
                        <RotateCcw className="size-3.5" aria-hidden /> Original
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <p className="font-bold text-white">{t.label}</p>
                  {t.id !== 'hero' && (
                    <>
                      <label className="mt-2 block text-xs font-semibold text-white/70">Tagline (cards and banner)
                        <input value={types[t.id]?.tagline ?? ''} maxLength={120} onChange={(e) => setTypes({ ...types, [t.id]: { ...types[t.id], tagline: e.target.value } })} className={input} placeholder="Built-in tagline" />
                      </label>
                      <label className="mt-2 block text-xs font-semibold text-white/70">What the receiver sees first
                        <input value={types[t.id]?.heading ?? ''} maxLength={120} onChange={(e) => setTypes({ ...types, [t.id]: { ...types[t.id], heading: e.target.value } })} className={input} placeholder="{n}, someone…" />
                      </label>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
          <button type="button" disabled={saving === 'whisper'} onClick={() => post('whisper', '/admin/content/whisper', { types }, 'Whisper wording saved.')} className={`${btn} mt-5`}>Save Whisper wording</button>
        </section>

        {/* Music */}
        <section className={box}>
          <h2 className="flex items-center gap-2 font-bold text-white"><Share2 className="size-5 text-pink-400" aria-hidden /> Giftnify social media</h2>
          <p className="mt-1 text-sm text-white/55">Paste a full link or just the handle (e.g. <b className="text-white/75">@giftnify</b>; for WhatsApp, the number with country code). Icons appear in the website footer and the app's profile page once a link is filled in; leave a box empty to hide that icon.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {Object.entries(p.socialDefs).map(([k, label]) => (
              <label key={k} className="block text-xs font-semibold text-white/70">
                <span className="flex items-center gap-2"><SocialIcon name={k} className="size-4 text-white/80" /> {label}</span>
                <input value={socials[k] || ''} onChange={(e) => setSocials({ ...socials, [k]: e.target.value })} className={input} placeholder={k === 'whatsapp' ? '2348012345678 or https://wa.me/…' : '@giftnify or https://…'} />
                {errors?.[`socials.${k}`] && <span className="mt-1 block text-red-300">{errors[`socials.${k}`]}</span>}
              </label>
            ))}
          </div>
          <button type="button" className={`${btn} mt-4`} disabled={saving === 'socials'} onClick={() => post('socials', '/admin/content/socials', { socials }, 'Social links saved.')}>Save social links</button>
        </section>

        <section className={box}>
          <h2 className="flex items-center gap-2 font-bold text-white"><Bell className="size-5 text-pink-400" aria-hidden /> Notification sounds</h2>
          <p className="mt-1 text-sm text-white/55">Played when a new notification arrives while someone has Giftnify open. Upload a short sound (MP3, M4A, OGG or WAV, up to 1 MB, ideally under 2 seconds), or keep the built-in one.</p>
          <ul className="mt-4 divide-y divide-white/10 overflow-hidden rounded-xl bg-black/20">
            {Object.entries(p.soundDefs).map(([k, d]) => {
              const url = p.sounds[k] || d.default;
              const custom = url !== d.default;
              return (
                <li key={k} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <button type="button" onClick={() => playUrl(`sound-${k}`, url)} aria-label={playing === `sound-${k}` ? 'Stop' : `Play ${d.label}`} className="grid size-9 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20">
                    {playing === `sound-${k}` ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white">{d.label}</p>
                    <p className="text-xs text-white/50">{custom ? 'Your upload' : 'Built-in sound'}</p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/15">
                    <Upload className="size-4" aria-hidden /> {saving === `sound-${k}` ? 'Uploading…' : 'Upload'}
                    <input type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,.mp3,.m4a,.ogg,.wav" className="sr-only"
                      onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; const fd = new FormData(); fd.append('kind', k); fd.append('sound', f); post(`sound-${k}`, '/admin/content/sound', fd, 'Sound uploaded.'); e.target.value = ''; }} />
                  </label>
                  {custom && (
                    <button type="button" onClick={() => router.delete(`/admin/content/sound/${k}`, { preserveScroll: true, onSuccess: () => toast.success('Back to the built-in sound.') })} className="inline-flex items-center gap-1.5 text-xs font-bold text-white/55 hover:text-white">
                      <RotateCcw className="size-3.5" aria-hidden /> Use built-in
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {(errors?.sound || errors?.kind) && <p className="mt-2 text-sm font-semibold text-red-300">{errors.sound || errors.kind}</p>}
        </section>

        <section className={box}>
          <h2 className="flex items-center gap-2 font-bold text-white"><Music2 className="size-5 text-pink-400" aria-hidden /> Background music</h2>
          <p className="mt-1 text-sm text-white/55">Senders can mix one of these softly under their video or voice message. The built-in tracks are original Giftnify music. Only upload music you own or have a licence for.</p>
          <ul className="mt-4 divide-y divide-white/10 overflow-hidden rounded-xl bg-black/20">
            {p.music.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                <button type="button" onClick={() => play(t)} aria-label={playing === t.id ? 'Stop' : 'Play'} className="grid size-9 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20">
                  {playing === t.id ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{t.title}</p>
                  <p className="text-xs text-white/50">{t.mood} · {t.builtin ? 'Built in' : 'Uploaded'}</p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-white/70">
                  <input type="checkbox" checked={t.enabled} onChange={(e) => router.post(`/admin/content/music/${t.id}`, { enabled: e.target.checked }, { preserveScroll: true })} className="size-4 accent-pink-500" /> On
                </label>
                {!t.builtin && (
                  <button type="button" onClick={() => { if (confirm(`Remove "${t.title}"?`)) router.delete(`/admin/content/music/${t.id}`, { preserveScroll: true }); }} aria-label={`Remove ${t.title}`} className="grid size-9 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-red-300">
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-3 rounded-xl bg-black/20 p-4 sm:grid-cols-[1fr_140px_auto] sm:items-end">
            <label className="block text-xs font-semibold text-white/70">Track name<input value={track.title} onChange={(e) => setTrack({ ...track, title: e.target.value })} maxLength={40} className={input} placeholder="e.g. Sweet Afro Love" /></label>
            <label className="block text-xs font-semibold text-white/70">Mood<input value={track.mood} onChange={(e) => setTrack({ ...track, mood: e.target.value })} maxLength={20} className={input} placeholder="Romantic" /></label>
            <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/15">
              <Upload className="size-4" aria-hidden /> {track.file ? track.file.name.slice(0, 18) : 'Choose MP3'}
              <input type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,.mp3,.m4a" className="sr-only" onChange={(e) => setTrack({ ...track, file: e.target.files?.[0] ?? null })} />
            </label>
            <button type="button" disabled={!track.title.trim() || !track.file || saving === 'music'} className={`${btn} sm:col-span-3`}
              onClick={() => {
                const fd = new FormData(); fd.append('title', track.title.trim()); fd.append('mood', track.mood.trim()); fd.append('file', track.file!);
                post('music', '/admin/content/music', fd, 'Track added.'); setTrack({ title: '', mood: '', file: null });
              }}>Add track</button>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
