import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Loader2, Volume2, VolumeX, X } from 'lucide-react';
import { Glyph, type GlyphName } from '../icons/Glyph';

/**
 * The notification bell: gifts opened, whispers received, guesses, replies.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/notifications/NotificationBell.tsx
 *   src/components/giftnify/notifications/NotificationBell.tsx
 */

export interface NotificationItem { id: number; kind: string; title: string; body: string | null; link: string | null; icon: string; read: boolean; at: string }
export interface NotificationApi {
  load: () => Promise<{ items: NotificationItem[]; unread: number }>;
  markRead: (ids: number[] | null) => Promise<{ unread: number }>;
  /** Open a notification's link (website: Inertia visit; app: router navigate). */
  open: (link: string) => void;
}

const GLYPHS: GlyphName[] = ['crush', 'sorry', 'birthday', 'missyou', 'thanks', 'prayer', 'kudos', 'encourage', 'whisper', 'heart', 'friends', 'crown', 'sparkle', 'hourglass', 'cake', 'confess'];
const glyphFor = (icon: string): GlyphName => (icon === 'gift' ? 'birthday' : (GLYPHS as string[]).includes(icon) ? (icon as GlyphName) : 'sparkle');

const SEEN = 'giftnify.bellSeen';
const SOUND = 'giftnify.bellSound';
const isWhisper = (n: NotificationItem) => n.kind.startsWith('whisper') || n.icon === 'whisper';

function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function NotificationBell({ api, initialUnread = 0, tone = 'light', align = 'right', className = '', sounds }: {
  api: NotificationApi; initialUnread?: number; tone?: 'light' | 'dark'; align?: 'left' | 'right'; className?: string;
  /** Played when something new arrives: whisper sound for whispers, the plain one for the rest. */
  sounds?: { whisper?: string; general?: string };
}) {
  const [open, setOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  useEffect(() => { try { setSoundOn(localStorage.getItem(SOUND) !== 'off'); } catch { /* fine */ } }, []);
  const soundRef = useRef({ on: true, sounds });
  soundRef.current = { on: soundOn, sounds };
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      const d = await api.load();
      setItems(d.items); setUnread(d.unread);
      // A sound for anything new since this device last looked (once per notification).
      const top = d.items.reduce((m, n) => Math.max(m, n.id), 0);
      let seen = 0;
      try { seen = Number(localStorage.getItem(SEEN) || 0); localStorage.setItem(SEEN, String(Math.max(seen, top))); } catch { /* fine */ }
      const fresh = d.items.filter((n) => !n.read && n.id > seen);
      const { on, sounds: s } = soundRef.current;
      if (seen > 0 && fresh.length && on && s) {
        const src = fresh.some(isWhisper) ? (s.whisper || s.general) : (s.general || s.whisper);
        if (src) { const a = new Audio(src); a.volume = 0.7; a.play().catch(() => { /* the browser wants a tap first */ }); }
      }
    } catch { /* keep what we have */ }
  }, [api]);

  // First check shortly after the page opens (sets this device's starting point).
  useEffect(() => { const t = setTimeout(refresh, 1500); return () => clearTimeout(t); }, [refresh]);

  useEffect(() => { setUnread(initialUnread); }, [initialUnread]);

  // Check every minute while the page is visible, and when coming back to it.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') refresh(); };
    const t = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [refresh]);

  // Close on outside tap or Escape.
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent | TouchEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down); document.addEventListener('touchstart', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('touchstart', down); document.removeEventListener('keydown', key); };
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) { setBusy(items === null); await refresh(); setBusy(false); }
  };
  const readAll = async () => {
    setItems((xs) => xs?.map((x) => ({ ...x, read: true })) ?? xs); setUnread(0);
    try { const r = await api.markRead(null); setUnread(r.unread); } catch { /* fine */ }
  };
  const go = async (n: NotificationItem) => {
    if (!n.read) {
      setItems((xs) => xs?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? xs);
      setUnread((u) => Math.max(0, u - 1));
      api.markRead([n.id]).catch(() => {});
    }
    setOpen(false);
    if (n.link) api.open(n.link);
  };

  const btn = tone === 'dark'
    ? 'bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-md hover:bg-white/25'
    : 'border border-[#EADCE4] bg-white text-[#22101D] hover:border-[#22101D]/25';

  return (
    <div ref={box} className={`relative ${className}`}>
      <button type="button" onClick={toggle} aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} aria-expanded={open} aria-haspopup="dialog"
        className={`relative grid size-10 place-items-center rounded-full transition active:scale-95 ${btn}`}>
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#E5007D] px-1 text-[11px] font-extrabold leading-none text-white ring-2 ring-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div role="dialog" aria-label="Notifications"
          className={`fixed inset-x-3 top-16 z-[90] max-h-[75dvh] overflow-hidden rounded-[1.5rem] border border-[#EADCE4] bg-white text-left text-[#22101D] shadow-[0_24px_60px_rgba(34,16,29,0.25)] sm:absolute sm:inset-x-auto sm:top-12 sm:w-[380px] ${align === 'left' ? 'sm:left-0' : 'sm:right-0'}`}>
          <div className="flex items-center justify-between border-b border-[#F3E7EE] px-4 py-3">
            <p className="font-display text-lg font-extrabold">Notifications</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => { const v = !soundOn; setSoundOn(v); try { localStorage.setItem(SOUND, v ? 'on' : 'off'); } catch { /* fine */ } }}
                aria-label={soundOn ? 'Turn notification sounds off' : 'Turn notification sounds on'} title={soundOn ? 'Sound on' : 'Sound off'}
                className="grid size-8 place-items-center rounded-full text-[#6E5A68] hover:bg-black/5">
                {soundOn ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
              </button>
              {unread > 0 && (
                <button type="button" onClick={readAll} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold text-[#B4005E] hover:bg-[#FFF0F7]">
                  <CheckCheck className="size-4" aria-hidden /> Mark all read
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid size-8 place-items-center rounded-full hover:bg-black/5 sm:hidden"><X className="size-4" aria-hidden /></button>
            </div>
          </div>
          <div className="max-h-[calc(75dvh-56px)] overflow-y-auto overscroll-contain">
            {busy && <div className="grid place-items-center py-10"><Loader2 className="size-6 animate-spin text-[#B4005E]" aria-hidden /></div>}
            {!busy && items && items.length === 0 && (
              <div className="px-6 py-10 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#FFF0F7]"><Bell className="size-6 text-[#B4005E]" aria-hidden /></span>
                <p className="mt-3 font-extrabold">Nothing yet</p>
                <p className="mt-1 text-sm text-[#6E5A68]">When someone opens your gift, guesses you, or whispers you, it shows up here.</p>
              </div>
            )}
            {!busy && items && items.length > 0 && (
              <ul>
                {items.map((n) => (
                  <li key={n.id}>
                    <button type="button" onClick={() => go(n)} className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#FFF5FA] ${n.read ? '' : 'bg-[#FFF8FB]'}`}>
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#FFF0F7]"><Glyph name={glyphFor(n.icon)} size={24} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className={`text-sm leading-snug ${n.read ? 'font-bold' : 'font-extrabold'}`}>{n.title}</span>
                          <span className="shrink-0 text-[11px] font-semibold text-[#9A8794]">{ago(n.at)}</span>
                        </span>
                        {n.body && <span className="mt-0.5 block text-[13px] leading-snug text-[#6E5A68]">{n.body}</span>}
                      </span>
                      {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#E5007D]" aria-label="New" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** "Confirm your email" strip for accounts made with email + password. */
export function EmailConfirmBanner({ email, resend }: { email: string; resend: () => Promise<{ ok: boolean; message?: string }> }) {
  const [state, setState] = useState<{ busy: boolean; text?: string; ok?: boolean }>({ busy: false });
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const send = async () => {
    setState({ busy: true });
    try { const r = await resend(); setState({ busy: false, ok: r.ok, text: r.message || (r.ok ? 'Sent. Check your inbox.' : 'Could not send. Try again soon.') }); }
    catch { setState({ busy: false, ok: false, text: 'Could not send. Try again in a few minutes.' }); }
  };
  return (
    <div role="status" className="flex items-center gap-3 bg-gradient-to-r from-[#FFF0F7] to-[#FFF7E8] px-4 py-2.5 text-sm text-[#22101D]">
      <span className="min-w-0 flex-1">
        <b>Confirm your email.</b> We sent a link to <b className="break-all">{email}</b>.{' '}
        {state.text ? <span className={state.ok ? 'text-[#0B7A55]' : 'text-[#B4123C]'}>{state.text}</span>
          : <button type="button" onClick={send} disabled={state.busy} className="font-bold text-[#B4005E] underline underline-offset-2">{state.busy ? 'Sending…' : 'Resend it'}</button>}
      </span>
      <button type="button" onClick={() => setHidden(true)} aria-label="Hide for now" className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-black/5"><X className="size-4" aria-hidden /></button>
    </div>
  );
}
