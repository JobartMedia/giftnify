import React, { useEffect, useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronLeft, Copy, Download, ExternalLink, Gift as GiftIcon, Home as HomeIcon, Inbox, Lock, MoreVertical, PlusSquare, Share, Smartphone, Sparkles } from 'lucide-react';
import { Glyph } from './icons/Glyph';

/**
 * Giftnify on the web is an installable app (PWA). In a normal browser tab,
 * visitors see a mini landing page and install the app first; opened as the
 * installed app, the whole site works. Admin → Site content → "require_install"
 * switches this off. Staff, payment returns, sign-in links and legal pages are never blocked.
 */

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
declare global { interface Window { __gnInstall?: BIPEvent | null } }

// Catch the browser's install offer as early as possible (it fires once, often before React mounts).
if (typeof window !== 'undefined' && !('__gnInstall' in window)) {
  window.__gnInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__gnInstall = e as BIPEvent; window.dispatchEvent(new Event('gn-installable')); });
}

// Whisper links (/w/name) and gift links (/@name) open straight away: send first, install later.
const OPEN_PATHS = /^\/(w|@[A-Za-z0-9_]+|admin|privacy|terms|help|forgot-password|reset-password|password|integrations|auth\/google|payment|payments|checkout|media|storage|email|verify|unsubscribe)(\/|$)/;
const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|twitterbot|linkedinbot|telegrambot|discordbot|preview|lighthouse|pagespeed/i;
const PENDING = 'giftnify.pending';

export function isInstalledApp(): boolean {
  if (typeof window === 'undefined') return true;
  const mm = (q: string) => window.matchMedia?.(q).matches;
  const standalone = mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || mm('(display-mode: minimal-ui)') || mm('(display-mode: window-controls-overlay)')
    || (navigator as Navigator & { standalone?: boolean }).standalone === true || document.referrer.startsWith('android-app://');
  try {
    if (standalone || new URLSearchParams(location.search).get('source') === 'app') sessionStorage.setItem('gn.app', '1');
    return standalone || sessionStorage.getItem('gn.app') === '1';
  } catch {
    return standalone;
  }
}

type Platform = 'ios' | 'android' | 'desktop';
type Browser = 'safari' | 'chromium' | 'samsung' | 'firefox' | 'inapp' | 'other';
function detect(): { platform: Platform; browser: Browser } {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const platform: Platform = ios ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop';
  const browser: Browser = /FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|musical_ly|WhatsApp/i.test(ua) ? 'inapp'
    : /SamsungBrowser/i.test(ua) ? 'samsung'
    : /Firefox|FxiOS/i.test(ua) ? 'firefox'
    : ios && !/CriOS|EdgiOS/i.test(ua) ? 'safari'
    : /Chrome|Chromium|Edg|CriOS|EdgiOS|OPR/i.test(ua) ? 'chromium'
    : /Safari/i.test(ua) ? 'safari' : 'other';
  return { platform, browser };
}

export function InstallGate({ children }: { children: React.ReactNode }) {
  const page = usePage();
  const props = page.props as any;
  const path = (page.url || '/').split('?')[0];
  const required = props.cms?.site?.features?.require_install ?? true;
  const staff = !!props.auth?.user?.is_staff;
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(true);
  useEffect(() => { setInstalled(isInstalledApp()); setReady(true); }, []);

  // Inside the installed app: continue to a gift link that was opened before installing.
  useEffect(() => {
    if (!ready || !installed) return;
    try {
      const p = JSON.parse(localStorage.getItem(PENDING) || 'null');
      if (p && p.path && Date.now() - p.at < 14 * 864e5) {
        localStorage.removeItem(PENDING);
        if (p.path !== path) router.visit(p.path);
      }
    } catch { /* fine */ }
  }, [ready, installed]); // eslint-disable-line react-hooks/exhaustive-deps

  const gated = ready && required && !installed && !staff && !OPEN_PATHS.test(path) && !BOTS.test(navigator.userAgent);
  if (!gated) {
    // Full-screen pages (a gift, a whisper link) have no menu: in the installed app give them a way back.
    const giftPage = ready && installed && /^\/gift\//.test(path);
    const linkPage = ready && installed && /^\/w\//.test(path);
    return (
      <>
        {children}
        {giftPage && <><div aria-hidden className="h-20 bg-[#2A0B1F]" /><FloatingNav /></>}
        {linkPage && (
          <button type="button" aria-label="Go back" onClick={() => { if (window.history.length > 1) window.history.back(); else router.visit('/'); }}
            className="fixed left-3 top-[max(env(safe-area-inset-top),12px)] z-50 grid size-11 place-items-center rounded-full bg-white/20 text-white ring-1 ring-white/30 backdrop-blur-md active:scale-95">
            <ChevronLeft className="size-6" aria-hidden />
          </button>
        )}
      </>
    );
  }
  return <InstallLanding path={path} />;
}

function FloatingNav() {
  const back = () => { if (window.history.length > 1) window.history.back(); else router.visit('/'); };
  return (
    <div className="fixed bottom-[max(env(safe-area-inset-bottom),14px)] left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#14060F]/70 p-1 text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md">
      <button type="button" onClick={back} aria-label="Go back" className="grid size-10 place-items-center rounded-full hover:bg-white/10"><ChevronLeft className="size-5" aria-hidden /></button>
      <button type="button" onClick={() => router.visit('/')} aria-label="Home" className="grid size-10 place-items-center rounded-full hover:bg-white/10"><HomeIcon className="size-5" aria-hidden /></button>
      <button type="button" onClick={() => router.visit('/inbox')} aria-label="Whisper inbox" className="grid size-10 place-items-center rounded-full hover:bg-white/10"><Inbox className="size-5" aria-hidden /></button>
    </div>
  );
}

function InstallLanding({ path }: { path: string }) {
  const reduce = useReducedMotion();
  const { platform, browser } = useMemo(detect, []);
  const [offer, setOffer] = useState<BIPEvent | null>(() => (typeof window !== 'undefined' ? window.__gnInstall ?? null : null));
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const giftLink = /^\/gift\/[^/]+$/.test(path) && !path.startsWith('/gift/demo');
  const linkUser = path.match(/^\/w\/([A-Za-z0-9_]{3,30})$/)?.[1] ?? null;

  useEffect(() => {
    const on = () => setOffer(window.__gnInstall ?? null);
    const installedNow = () => { setDone(true); setOffer(null); };
    window.addEventListener('gn-installable', on);
    window.addEventListener('appinstalled', installedNow);
    return () => { window.removeEventListener('gn-installable', on); window.removeEventListener('appinstalled', installedNow); };
  }, []);

  // Remember where they were going, so the app opens it after installing.
  useEffect(() => {
    if (path !== '/') try { localStorage.setItem(PENDING, JSON.stringify({ path, at: Date.now() })); } catch { /* fine */ }
  }, [path]);

  // On a computer, a QR code to open it on the phone.
  useEffect(() => {
    if (platform !== 'desktop') return;
    import('qrcode').then((Q) => Q.toDataURL(location.origin + path, { margin: 1, width: 220, color: { dark: '#2A0B1F', light: '#FFFFFF' } })).then(setQr).catch(() => undefined);
  }, [platform, path]);

  const install = async () => {
    if (!offer) return;
    await offer.prompt();
    const r = await offer.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
    if (r.outcome === 'accepted') setDone(true);
    window.__gnInstall = null; setOffer(null);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.origin + path); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* fine */ }
  };

  const rise = (d: number) => (reduce ? {} : { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay: d, duration: 0.55, ease: [0.22, 1, 0.36, 1] as const } });

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[radial-gradient(circle_at_50%_0%,#7A1F5C_0%,#2A0B1F_45%,#12040D_100%)] text-white">
      <span aria-hidden className="pointer-events-none absolute -left-24 top-24 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(255,79,163,0.35),transparent)]" />
      <span aria-hidden className="pointer-events-none absolute -right-20 bottom-10 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(255,210,122,0.22),transparent)]" />

      <div className="relative mx-auto flex min-h-[100dvh] max-w-md flex-col px-6 pb-8 pt-10">
        <motion.div {...rise(0)} className="flex items-center justify-center gap-2">
          <img src="/images/brand/logo-light.webp" alt="Giftnify" className="h-9" />
        </motion.div>

        {/* Hero */}
        <motion.div {...rise(0.08)} className="relative mx-auto mt-8 grid size-40 place-items-center">
          <motion.span className="absolute inset-0 rounded-[2.4rem] bg-gradient-to-br from-[#FF7AB8] via-[#E5007D] to-[#7A1F5C] shadow-[0_20px_60px_rgba(229,0,125,0.45)]"
            animate={reduce ? undefined : { rotate: [0, 4, 0, -4, 0] }} transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }} />
          <img src="/icons/icon-512.png?v=3d" alt="Giftnify app icon" className="relative size-32 rounded-[2rem] shadow-[0_18px_40px_rgba(0,0,0,0.35)]" />
          {(['heart', 'sparkle', 'whisper'] as const).map((g, i) => (
            <motion.span key={g} aria-hidden className="absolute" style={{ left: ['-18%', '92%', '-8%'][i], top: ['8%', '18%', '78%'][i] }}
              animate={reduce ? undefined : { y: [0, -8, 0] }} transition={{ duration: 3 + i, repeat: Infinity, ease: 'easeInOut', delay: i * 0.4 }}>
              <span className="grid size-12 place-items-center rounded-2xl bg-white/95 shadow-lg"><Glyph name={g} size={30} /></span>
            </motion.span>
          ))}
        </motion.div>

        <motion.h1 {...rise(0.16)} className="mt-9 text-center font-display text-[2.1rem] font-extrabold leading-[1.05] tracking-tight">
          {linkUser ? <>@{linkUser} wants your <span className="bg-gradient-to-r from-[#FFC2DE] to-[#FFD27A] bg-clip-text text-transparent">anonymous whisper</span></> : giftLink ? <>Someone sent you <span className="bg-gradient-to-r from-[#FFC2DE] to-[#FFD27A] bg-clip-text text-transparent">a surprise</span></> : <>Get the <span className="bg-gradient-to-r from-[#FFC2DE] to-[#FFD27A] bg-clip-text text-transparent">Giftnify</span> app</>}
        </motion.h1>
        <motion.p {...rise(0.22)} className="mx-auto mt-3 max-w-xs text-center text-white/75">
          {linkUser
            ? 'Install the free Giftnify app to send it. They will never know it was you, unless they guess.'
            : giftLink
            ? 'Install the free Giftnify app to open it. It takes 10 seconds and your gift will be waiting.'
            : 'Mystery gifts, anonymous whispers and birthday reminders. Install the free app to start.'}
        </motion.p>

        {!giftLink && !linkUser && (
          <motion.ul {...rise(0.28)} className="mx-auto mt-6 grid w-full gap-2.5">
            {[
              { g: 'birthday' as const, t: 'Send mystery gifts with a video or voice note' },
              { g: 'whisper' as const, t: 'Whisper anonymously. They guess who' },
              { g: 'sparkle' as const, t: 'GiftGenie AI finds the perfect gift' },
            ].map((b) => (
              <li key={b.t} className="flex items-center gap-3 rounded-2xl bg-white/[0.07] px-4 py-3 text-sm font-semibold ring-1 ring-inset ring-white/10">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white"><Glyph name={b.g} size={22} /></span>{b.t}
              </li>
            ))}
          </motion.ul>
        )}

        {/* Install */}
        <motion.div {...rise(0.34)} className="mt-auto pt-8">
          <AnimatePresence mode="wait">
            {done ? (
              <motion.div key="done" initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-3xl bg-white p-5 text-center text-ink">
                <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#E9F7EF]"><Check className="size-7 text-[#0B7A55]" aria-hidden /></span>
                <p className="mt-3 font-display text-xl font-extrabold">Installed!</p>
                <p className="mt-1 text-sm text-ink-soft">Open <b>Giftnify</b> from your home screen{platform === 'desktop' ? ' or apps list' : ''}{giftLink ? '. Your gift opens there.' : ' to continue.'}</p>
              </motion.div>
            ) : offer ? (
              <motion.button key="btn" type="button" onClick={install} whileTap={{ scale: 0.97 }}
                className="flex h-16 w-full items-center justify-center gap-2.5 rounded-full bg-gradient-primary text-lg font-extrabold text-white shadow-[0_14px_40px_rgba(229,0,125,0.5)]">
                <Download className="size-6" aria-hidden /> Install the app, free
              </motion.button>
            ) : browser === 'inapp' ? (
              <Steps key="inapp" title="Open this page in your browser first" steps={[
                { icon: <MoreVertical className="size-5" aria-hidden />, text: <>Tap the <b>⋯</b> menu at the top</> },
                { icon: <ExternalLink className="size-5" aria-hidden />, text: <>Choose <b>Open in {platform === 'ios' ? 'Safari' : 'Chrome'}</b></> },
                { icon: <Download className="size-5" aria-hidden />, text: <>Then tap <b>Install the app</b></> },
              ]} />
            ) : platform === 'ios' ? (
              <Steps key="ios" title="Install on your iPhone in 3 taps" steps={[
                { icon: <Share className="size-5" aria-hidden />, text: <>Tap <b>Share</b> {browser === 'safari' ? 'at the bottom of Safari' : 'in your browser menu'}</> },
                { icon: <PlusSquare className="size-5" aria-hidden />, text: <>Scroll and tap <b>Add to Home Screen</b></> },
                { icon: <Smartphone className="size-5" aria-hidden />, text: <>Tap <b>Add</b>, then open <b>Giftnify</b> from your home screen</> },
              ]} footer={browser === 'firefox' ? 'Using Firefox? Open this page in Safari to install.' : undefined} />
            ) : platform === 'android' ? (
              <Steps key="android" title="Install on your phone" steps={[
                { icon: <MoreVertical className="size-5" aria-hidden />, text: <>Tap your browser's <b>⋮</b> menu</> },
                { icon: <Download className="size-5" aria-hidden />, text: <>Tap <b>Install app</b> or <b>Add to Home screen</b></> },
                { icon: <Smartphone className="size-5" aria-hidden />, text: <>Open <b>Giftnify</b> from your home screen</> },
              ]} footer={browser === 'firefox' ? 'Tip: Chrome installs it in one tap.' : undefined} />
            ) : (
              <div key="desktop" className="rounded-3xl bg-white p-5 text-ink">
                <p className="font-display text-lg font-extrabold">Install on this computer or your phone</p>
                <div className="mt-3 flex items-center gap-4">
                  {qr && <img src={qr} alt="QR code to open Giftnify on your phone" className="size-28 shrink-0 rounded-xl ring-1 ring-line" />}
                  <p className="text-sm text-ink-soft">Scan with your phone camera to install on your phone. On this computer, open the site in <b>Chrome</b> or <b>Edge</b> and click the install icon in the address bar{browser === 'safari' ? ', or in Safari choose File → Add to Dock' : ''}.</p>
                </div>
              </div>
            )}
          </AnimatePresence>

          {giftLink && (
            <button type="button" onClick={copy} className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-white/85 ring-1 ring-inset ring-white/20 hover:bg-white/10">
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {copied ? 'Gift link copied' : 'Copy my gift link (to paste in the app)'}
            </button>
          )}
          <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-white/55">
            <Lock className="size-3.5" aria-hidden /> Free. No app store needed. Takes under a minute.
          </p>
        </motion.div>
      </div>
    </div>
  );
}

function Steps({ title, steps, footer }: { title: string; steps: { icon: React.ReactNode; text: React.ReactNode }[]; footer?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl bg-white p-5 text-ink">
      <p className="flex items-center gap-2 font-display text-lg font-extrabold"><Sparkles className="size-5 text-[#E5007D]" aria-hidden /> {title}</p>
      <ol className="mt-3 grid gap-2.5">
        {steps.map((s, i) => (
          <motion.li key={i} initial={reduce ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.12 }}
            className="flex items-center gap-3 rounded-2xl bg-petal px-3.5 py-3 text-sm">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white font-extrabold text-[#B4005E] shadow-soft">{s.icon}</span>
            <span><span className="mr-1 font-extrabold text-[#B4005E]">{i + 1}.</span>{s.text}</span>
          </motion.li>
        ))}
      </ol>
      {footer && <p className="mt-3 text-xs text-ink-soft">{footer}</p>}
    </motion.div>
  );
}

/** In the installed app: paste a gift link that was copied before installing (iPhones keep app storage separate). */
export function PasteGiftLink() {
  const [v, setV] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const open = () => {
    const m = v.trim().match(/\/gift\/([A-Za-z0-9_-]+)/);
    if (!m) { setErr('Paste the whole gift link, like giftnify.app/gift/abc123'); return; }
    router.visit(`/gift/${m[1]}`);
  };
  return (
    <div className="rounded-3xl border border-line bg-white p-4 shadow-soft">
      <p className="flex items-center gap-2 text-sm font-extrabold text-ink"><GiftIcon className="size-4 text-[#E5007D]" aria-hidden /> Got a gift link?</p>
      <div className="mt-2 flex gap-2">
        <input value={v} onChange={(e) => { setV(e.target.value); setErr(null); }} placeholder="Paste it here" aria-label="Gift link"
          className="h-11 min-w-0 flex-1 rounded-2xl border border-line px-3 text-sm outline-none focus:border-[#E5007D]" />
        <button type="button" onClick={open} className="h-11 shrink-0 rounded-2xl bg-ink px-4 text-sm font-extrabold text-white">Open</button>
      </div>
      {err && <p className="mt-1.5 text-xs font-bold text-[#A12B2B]">{err}</p>}
    </div>
  );
}
