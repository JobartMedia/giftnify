import React, { Suspense, lazy, useEffect, useState } from 'react';
import { usePage } from '@inertiajs/react';
import { Bell, Download, X } from 'lucide-react';
import { isInstalledApp, type BIPEvent } from './InstallGate';

// The full install guide (iPhone/Android steps, QR on computers) loads only if they tap.
const InstallLanding = lazy(() => import('./InstallLanding'));
const DISMISSED = 'giftnify.installNudgeDismissed';

/**
 * "Install the app" invitation shown after someone sends a gift or whisper on
 * the website: the moment they want to know what happens next. Hidden inside the
 * installed app, after "Not now" (for 7 days), or when Admin switches it off.
 */
export function InstallNudge({ after = 'gift', dark = false }: { after?: 'gift' | 'whisper'; dark?: boolean }) {
  const props = usePage().props as any;
  const on = props.cms?.site?.features?.require_install ?? true;
  const [show, setShow] = useState(false);
  const [offer, setOffer] = useState<BIPEvent | null>(null);
  const [guide, setGuide] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let recent = false;
    try { recent = Date.now() - Number(localStorage.getItem(DISMISSED) || 0) < 7 * 864e5; } catch { /* fine */ }
    setShow(on && !isInstalledApp() && !recent);
    setOffer(window.__gnInstall ?? null);
    const ready = () => setOffer(window.__gnInstall ?? null);
    const installed = () => { setDone(true); setOffer(null); };
    window.addEventListener('gn-installable', ready);
    window.addEventListener('appinstalled', installed);
    return () => { window.removeEventListener('gn-installable', ready); window.removeEventListener('appinstalled', installed); };
  }, [on]);

  if (!show) return null;

  const install = async () => {
    if (!offer) { setGuide(true); return; }
    await offer.prompt();
    const r = await offer.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
    if (r.outcome === 'accepted') setDone(true);
    window.__gnInstall = null; setOffer(null);
  };
  const later = () => { try { localStorage.setItem(DISMISSED, String(Date.now())); } catch { /* fine */ } setShow(false); };

  const what = after === 'whisper' ? 'they read it, guess, or reply' : 'they open your gift and react';
  const card = dark ? 'bg-white/[0.07] text-white ring-1 ring-inset ring-white/15' : 'border border-line bg-white text-ink shadow-soft';
  const soft = dark ? 'text-white/70' : 'text-ink-soft';

  return (
    <>
      <div className={`relative mt-6 rounded-[1.6rem] p-5 text-left ${card}`}>
        <button type="button" onClick={later} aria-label="Not now" className={`absolute right-3 top-3 grid size-8 place-items-center rounded-full ${dark ? 'hover:bg-white/10' : 'hover:bg-black/5'}`}>
          <X className="size-4" aria-hidden />
        </button>
        {done ? (
          <p className="pr-6 font-extrabold">Installed. Open Giftnify from your home screen; we'll ping you there.</p>
        ) : (
          <>
            <div className="flex items-center gap-3 pr-6">
              <img src="/icons/icon-192.png?v=3d" alt="" className="size-12 shrink-0 rounded-[14px] shadow-md" />
              <div>
                <p className="font-display text-lg font-extrabold leading-tight">Don't miss the moment</p>
                <p className={`text-sm ${soft}`}>Get a ping the second {what}.</p>
              </div>
            </div>
            <button type="button" onClick={install}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E5007D] to-[#B4005E] font-extrabold text-white shadow-[0_10px_26px_rgba(229,0,125,0.3)]">
              {offer ? <Download className="size-5" aria-hidden /> : <Bell className="size-5" aria-hidden />} Install the free app
            </button>
            <p className={`mt-2 text-center text-xs ${soft}`}>No app store. Takes 10 seconds. <button type="button" onClick={later} className="font-bold underline-offset-2 hover:underline">Not now</button></p>
          </>
        )}
      </div>
      {guide && (
        <div className="fixed inset-0 z-[80] overflow-y-auto" role="dialog" aria-modal="true" aria-label="Install Giftnify">
          <Suspense fallback={<div className="min-h-[100dvh] bg-[#1A0612]" />}>
            <InstallLanding path="/" after={after} onClose={() => setGuide(false)} />
          </Suspense>
        </div>
      )}
    </>
  );
}
