import React, { Suspense, lazy, useEffect, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { ChevronLeft, Gift as GiftIcon, Home as HomeIcon, Inbox } from 'lucide-react';

/**
 * Giftnify on the web is an installable app (PWA). In a normal browser tab,
 * visitors see a mini landing page and install the app first; opened as the
 * installed app, the whole site works. Admin → Site content → "require_install"
 * switches this off. Staff, payment returns, sign-in links and legal pages are never blocked.
 */

export type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
declare global { interface Window { __gnInstall?: BIPEvent | null } }

// Catch the browser's install offer as early as possible (it fires once, often before React mounts).
if (typeof window !== 'undefined' && !('__gnInstall' in window)) {
  window.__gnInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__gnInstall = e as BIPEvent; window.dispatchEvent(new Event('gn-installable')); });
}

// Whisper links (/w/name) and gift links (/@name) open straight away: send first, install later.
const OPEN_PATHS = /^\/(w|@[A-Za-z0-9_]+|admin|privacy|terms|help|forgot-password|reset-password|password|integrations|auth\/google|payment|payments|checkout|media|storage|email|verify|unsubscribe)(\/|$)/;
const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|twitterbot|linkedinbot|telegrambot|discordbot|preview|lighthouse|pagespeed/i;
export const PENDING = 'giftnify.pending';

// The install screen (and its animations) loads only for visitors who actually see it.
const InstallLanding = lazy(() => import('./InstallLanding'));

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

export type Platform = 'ios' | 'android' | 'desktop';
export type Browser = 'safari' | 'chromium' | 'samsung' | 'firefox' | 'inapp' | 'other';
export function detect(): { platform: Platform; browser: Browser } {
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
  return <Suspense fallback={<div className="min-h-[100dvh] bg-[#1A0612]" />}><InstallLanding path={path} /></Suspense>;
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
