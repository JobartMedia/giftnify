import React, { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

/**
 * Light / dark mode. The choice is saved on this device ("giftnify.theme":
 * light | dark | system); a tiny script in the page head applies it before
 * anything paints, so there is no flash. Default: light.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/theme/ThemeToggle.tsx
 *   src/components/giftnify/theme/ThemeToggle.tsx
 */

export type Theme = 'light' | 'dark' | 'system';
const KEY = 'giftnify.theme';

export function getTheme(): Theme {
  try { const t = localStorage.getItem(KEY); return t === 'dark' || t === 'system' ? t : 'light'; } catch { return 'light'; }
}
const prefersDark = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
export const isDark = (t: Theme = getTheme()) => t === 'dark' || (t === 'system' && prefersDark());

export function applyTheme(t: Theme = getTheme()) {
  if (typeof document === 'undefined') return;
  const dark = isDark(t);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#120910' : '#FFFFFF');
}

export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* fine */ }
  applyTheme(t);
  window.dispatchEvent(new CustomEvent('gn-theme', { detail: t }));
}

export function useTheme(): [Theme, boolean, (t: Theme) => void] {
  const [theme, set] = useState<Theme>('light');
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const sync = () => { const t = getTheme(); set(t); setDark(isDark(t)); };
    sync();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onSystem = () => { if (getTheme() === 'system') { applyTheme('system'); sync(); } };
    window.addEventListener('gn-theme', sync);
    window.addEventListener('storage', sync);
    mq?.addEventListener?.('change', onSystem);
    return () => { window.removeEventListener('gn-theme', sync); window.removeEventListener('storage', sync); mq?.removeEventListener?.('change', onSystem); };
  }, []);
  return [theme, dark, setTheme];
}

/** Round sun/moon button for headers. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [, dark, set] = useTheme();
  return (
    <button type="button" onClick={() => set(dark ? 'light' : 'dark')} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}
      className={`grid size-10 place-items-center rounded-full border border-[#EADCE4] bg-white text-[#22101D] transition hover:border-[#22101D]/25 active:scale-95 ${className}`}>
      {dark ? <Sun className="size-[18px]" aria-hidden /> : <Moon className="size-[18px]" aria-hidden />}
    </button>
  );
}

/** Light / Dark / Same as phone — for settings pages. */
export function ThemeChooser() {
  const [theme, , set] = useTheme();
  const opts: { id: Theme; label: string; icon: React.ReactNode }[] = [
    { id: 'light', label: 'Light', icon: <Sun className="size-4" aria-hidden /> },
    { id: 'dark', label: 'Dark', icon: <Moon className="size-4" aria-hidden /> },
    { id: 'system', label: 'Same as device', icon: <Monitor className="size-4" aria-hidden /> },
  ];
  return (
    <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-2">
      {opts.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={theme === o.id} onClick={() => set(o.id)}
          className={`flex h-12 items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition ${theme === o.id ? 'border-[#E5007D] bg-[#FFF0F7] text-[#B4005E]' : 'border-[#EADCE4] bg-white text-[#22101D] hover:border-[#22101D]/25'}`}>
          {o.icon}<span className="truncate">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Inline script for the page head: applies the saved theme before first paint. */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('${KEY}');var d=t==='dark'||(t==='system'&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#120910');}}catch(e){}})();`;
