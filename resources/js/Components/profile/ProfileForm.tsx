import React, { useEffect, useRef, useState } from 'react';
import { AtSign, Camera, Check, Copy, Gift, Loader2, X } from 'lucide-react';
import { Glyph } from '../icons/Glyph';

/**
 * Profile settings: photo, name, a unique username (live check), bio, phone,
 * and both personal links. Framework-free; keep both copies identical:
 *   resources/js/Components/profile/ProfileForm.tsx
 *   src/components/giftnify/profile/ProfileForm.tsx
 */

export interface ProfileData {
  name: string | null;
  username: string;
  email: string | null;
  phone: string | null;
  bio: string | null;
  avatar_url: string | null;
  gift_link: string;
  whisper_link: string;
  gift_link_on: boolean;
  zodiac?: { sign: string; symbol: string; element: string; range: string } | null;
}

export type SaveResult = { ok: true; profile: ProfileData } | { ok: false; error: string };

interface Props {
  initial: ProfileData;
  save: (form: FormData) => Promise<SaveResult>;
  check: (username: string) => Promise<{ ok: boolean; message: string }>;
  onSaved?: (p: ProfileData) => void;
}

const field = 'mt-1.5 block h-12 w-full rounded-2xl border border-[#EADCE4] bg-white px-4 text-base font-semibold text-[#22101D] outline-none transition placeholder:text-[#B5A3AE] focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10';
const label = 'block text-sm font-bold text-[#22101D]';

export function ProfileForm({ initial, save, check, onSaved }: Props) {
  const [p, setP] = useState(initial);
  const [name, setName] = useState(initial.name || '');
  const [username, setUsername] = useState(initial.username || '');
  const [bio, setBio] = useState(initial.bio || '');
  const [phone, setPhone] = useState(initial.phone || '');
  const [giftOn, setGiftOn] = useState(initial.gift_link_on);
  const [avatar, setAvatar] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(initial.avatar_url);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Live username check while typing.
  useEffect(() => {
    const u = username.trim().toLowerCase();
    if (u === (p.username || '').toLowerCase()) { setStatus(null); return; }
    setChecking(true);
    const t = setTimeout(() => {
      check(u).then(setStatus).catch(() => setStatus(null)).finally(() => setChecking(false));
    }, 350);
    return () => { clearTimeout(t); };
  }, [username, p.username, check]);

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 3 * 1024 * 1024) { setError('That photo is over 3 MB. Pick a smaller one.'); return; }
    setAvatar(f);
    setPreview(URL.createObjectURL(f));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (status && !status.ok) { setError(status.message); return; }
    setBusy(true); setError(null); setSaved(false);
    const fd = new FormData();
    fd.append('name', name.trim());
    fd.append('username', username.trim().toLowerCase());
    fd.append('bio', bio.trim());
    fd.append('phone', phone.trim());
    fd.append('gift_link_on', giftOn ? '1' : '0');
    if (avatar) fd.append('avatar', avatar);
    try {
      const r = await save(fd);
      if (r.ok) {
        setP(r.profile); setAvatar(null); setStatus(null); setSaved(true);
        onSaved?.(r.profile);
        setTimeout(() => setSaved(false), 2500);
      } else setError(r.error);
    } catch {
      setError("That didn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(text); setTimeout(() => setCopied(null), 1600); } catch { /* fine */ }
  };

  const initial1 = (name || username || 'G').trim().charAt(0).toUpperCase();
  const handle = username.trim().toLowerCase() || p.username;

  return (
    <form onSubmit={submit} className="grid gap-6">
      {/* Photo */}
      <div className="flex items-center gap-4">
        <button type="button" onClick={() => fileRef.current?.click()} aria-label="Change profile photo"
          className="group relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-[#FF5DAA] to-[#B4005E] font-display text-3xl font-extrabold text-white ring-4 ring-white shadow-[0_10px_30px_rgba(180,0,94,0.25)]">
          {preview ? <img src={preview} alt="" className="size-full object-cover" /> : initial1}
          <span className="absolute inset-x-0 bottom-0 grid h-8 place-items-center bg-black/45 text-white opacity-90 transition group-hover:opacity-100"><Camera className="size-4" aria-hidden /></span>
        </button>
        <div className="min-w-0">
          <p className="font-display text-xl font-extrabold text-[#22101D]">{name || 'Your name'}</p>
          <p className="truncate text-sm font-bold text-[#B4005E]">@{handle}</p>
          {p.zodiac && (
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#F4EEFF] px-2.5 py-1 text-xs font-bold text-[#5B3FA8]" title={p.zodiac.range}>
              <span aria-hidden className="text-sm leading-none">{p.zodiac.symbol}</span>{p.zodiac.sign} · {p.zodiac.element}
            </p>
          )}
          <button type="button" onClick={() => fileRef.current?.click()} className="mt-1 text-sm font-bold text-[#6E5A68] underline-offset-4 hover:underline">
            {preview ? 'Change photo' : 'Add a photo'}
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" onChange={pick} className="hidden" />
      </div>

      <label className={label}>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required minLength={2} autoComplete="name" className={field} />
      </label>

      <div>
        <label htmlFor="pf-username" className={label}>Username</label>
        <div className="relative mt-1.5">
          <AtSign className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#B4005E]" aria-hidden />
          <input id="pf-username" value={username} maxLength={30} required minLength={3} autoCapitalize="none" autoCorrect="off" spellCheck={false}
            onChange={(e) => setUsername(e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 30))}
            aria-describedby="pf-username-help"
            className={`${field} mt-0 pl-10 pr-11 ${status && !status.ok ? 'border-[#E0245E] focus:border-[#E0245E]' : ''}`} />
          <span className="absolute right-3.5 top-1/2 -translate-y-1/2">
            {checking ? <Loader2 className="size-4 animate-spin text-[#6E5A68]" aria-hidden />
              : status ? (status.ok ? <Check className="size-5 text-[#0E9F6E]" aria-hidden /> : <X className="size-5 text-[#E0245E]" aria-hidden />) : null}
          </span>
        </div>
        <p id="pf-username-help" aria-live="polite" className={`mt-1.5 text-xs font-semibold ${status ? (status.ok ? 'text-[#0E9F6E]' : 'text-[#E0245E]') : 'text-[#6E5A68]'}`}>
          {status ? status.message : 'Letters, numbers and _ only. People can find and gift you by it.'}
        </p>
      </div>

      <label className={label}>
        Bio <span className="font-semibold text-[#6E5A68]">(shows on your gift link)</span>
        <textarea value={bio} onChange={(e) => setBio(e.target.value.slice(0, 160))} rows={3} placeholder="Creator, foodie, birthday is in May 🎂"
          className={`${field} h-auto resize-none py-3`} />
        <span className="mt-1 block text-right text-xs font-semibold tabular-nums text-[#B5A3AE]">{bio.length}/160</span>
      </label>

      <label className={label}>
        Phone <span className="font-semibold text-[#6E5A68]">(private)</span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} inputMode="tel" autoComplete="tel" placeholder="+234…" className={field} />
      </label>

      {p.email && (
        <div className={label}>
          Email <span className="font-semibold text-[#6E5A68]">(private)</span>
          <p className="mt-1.5 rounded-2xl bg-[#F7F1F4] px-4 py-3 text-base font-semibold text-[#6E5A68]">{p.email}</p>
        </div>
      )}

      {/* Links */}
      <div className="grid gap-3">
        <p className={label}>Your links</p>
        {[
          { url: `${originOf(p.whisper_link)}/w/${handle}`, title: 'Whisper link', sub: 'Friends send you anonymous whispers', icon: <Glyph name="whisper" size={26} /> },
          { url: `${originOf(p.gift_link)}/@${handle}`, title: 'Giftnify me link', sub: giftOn ? 'Fans and friends send you mystery gifts' : 'Switched off', icon: <Gift className="size-5 text-[#B4005E]" aria-hidden /> },
        ].map((l) => (
          <div key={l.title} className="flex items-center gap-3 rounded-2xl border border-[#EADCE4] bg-white p-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#FFF0F7]">{l.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold text-[#22101D]">{l.title}</span>
              <span className="block truncate text-xs font-semibold text-[#6E5A68]">{l.url.replace(/^https?:\/\//, '')}</span>
            </span>
            <button type="button" onClick={() => copy(l.url)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#22101D] px-3 text-xs font-extrabold text-white">
              {copied === l.url ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}{copied === l.url ? 'Copied' : 'Copy'}
            </button>
          </div>
        ))}
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[#F7F1F4] px-4 py-3">
          <span className="text-sm font-bold text-[#22101D]">Let people send me gifts through my gift link</span>
          <input type="checkbox" checked={giftOn} onChange={(e) => setGiftOn(e.target.checked)} className="size-5 accent-[#E5007D]" />
        </label>
        {username.trim().toLowerCase() !== p.username && <p className="text-xs font-semibold text-[#A15C00]">Changing your username changes both links. Old links stop working.</p>}
      </div>

      {error && <p role="alert" className="rounded-2xl bg-[#FDECEF] px-4 py-3 text-sm font-bold text-[#B4123C]">{error}</p>}

      <button type="submit" disabled={busy || checking || (!!status && !status.ok)}
        className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E5007D] to-[#B4005E] text-base font-extrabold text-white shadow-[0_12px_30px_rgba(229,0,125,0.3)] transition active:scale-[0.98] disabled:opacity-50">
        {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : saved ? <><Check className="size-5" aria-hidden /> Saved</> : 'Save profile'}
      </button>
    </form>
  );
}

function originOf(url: string): string {
  try { return new URL(url).origin; } catch { return 'https://giftnify.app'; }
}
