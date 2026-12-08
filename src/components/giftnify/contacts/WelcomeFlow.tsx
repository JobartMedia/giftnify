import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, CalendarCheck, Check, Loader2, Phone, RefreshCw } from 'lucide-react';
import { Glyph, type GlyphName } from '../icons/Glyph';
import { ContactImport, GoogleMark, type ImportSource, type PhoneContact } from './ContactImport';
import type { GoogleStatus } from './GoogleConnect';

/**
 * First-run onboarding: 1. birthday (+ phone), 2. people from Google Contacts
 * and the Giftnify Birthdays calendar in Google Calendar, 3. done.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/contacts/WelcomeFlow.tsx
 *   src/components/giftnify/contacts/WelcomeFlow.tsx
 */

export interface WelcomeProfile {
  first: string; phone?: string | null; birth_day?: number | null; birth_month?: number | null;
  birthday_locked: boolean; birthday_visible: boolean; via_google?: boolean;
}

interface Props {
  profile: WelcomeProfile;
  google: GoogleStatus;
  people: number;
  justConnected?: boolean;
  saveProfile: (d: { birth_day?: number; birth_month?: number; phone: string; birthday_visible: boolean }) => Promise<{ profile: WelcomeProfile } | { error: string }>;
  connectGoogle: (want: 'both' | 'contacts' | 'calendar') => void;
  googleContacts: () => Promise<PhoneContact[]>;
  importRows: (rows: PhoneContact[], source: ImportSource) => Promise<{ added: number; skipped: number } | { error: string }>;
  setCalendar: (enabled: boolean) => Promise<GoogleStatus>;
  syncCalendar?: () => Promise<GoogleStatus>;
  native?: (() => Promise<PhoneContact[] | null>) | null;
  finish: () => Promise<void>;
  go: (href: string) => void;
  next?: string;
  links: { whisper: string; leaderboard: string; send: string; occasions: string };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const EASE = [0.22, 1, 0.36, 1] as const;

export function WelcomeFlow(p: Props) {
  const reduce = useReducedMotion();
  const [profile, setProfile] = useState(p.profile);
  const [google, setGoogle] = useState(p.google);
  const [people, setPeople] = useState(p.people);
  const [step, setStep] = useState<0 | 1 | 2>(p.justConnected || p.profile.birth_month ? 1 : 0);
  const [dir, setDir] = useState(1);
  const move = (s: 0 | 1 | 2) => { setDir(s > step ? 1 : -1); setStep(s); if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); };

  const slide = {
    initial: reduce ? { opacity: 0 } : { opacity: 0, x: dir * 40 },
    animate: { opacity: 1, x: 0 },
    exit: reduce ? { opacity: 0 } : { opacity: 0, x: dir * -40 },
    transition: { duration: 0.35, ease: EASE },
  };

  const steps = ['Your birthday', 'Your people', 'All set'];
  return (
    <div className="mx-auto max-w-xl pb-16 pt-2">
      {/* Progress */}
      <div className="flex items-center gap-2" aria-label={`Step ${step + 1} of 3: ${steps[step]}`}>
        {steps.map((label, i) => (
          <div key={label} className="flex-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-[#F1E4EC]">
              <motion.div className="h-full rounded-full bg-gradient-primary" initial={false} animate={{ width: i <= step ? '100%' : '0%' }} transition={{ duration: 0.5, ease: EASE }} />
            </div>
            <p className={`mt-1.5 text-[11px] font-extrabold uppercase tracking-wide ${i === step ? 'text-[#B4005E]' : 'text-ink-soft/70'}`}>{label}</p>
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {step === 0 && (
          <motion.div key="s0" {...slide}>
            <BirthdayStep profile={profile} onSaved={(pr) => { setProfile(pr); move(1); }} save={p.saveProfile} />
          </motion.div>
        )}
        {step === 1 && (
          <motion.div key="s1" {...slide}>
            <Header icon="friends" title="Bring in your people" text="We'll remind you before their birthdays, and put every date in your Google Calendar." />
            <div className="mt-6 grid gap-4">
              <ContactImport
                title="Add from your contacts"
                save={p.importRows}
                native={p.native}
                autoGoogle={!!p.justConnected && google.connected && !!google.contacts}
                google={google.connected && google.contacts ? p.googleContacts : null}
                connectGoogle={google.available && !(google.connected && google.contacts) ? () => p.connectGoogle('both') : null}
                onDone={(n) => setPeople((c) => c + n)}
              />
              {google.available && <CalendarCard google={google} onChange={setGoogle} connect={() => p.connectGoogle(google.connected ? 'calendar' : 'both')} setCalendar={p.setCalendar} sync={p.syncCalendar} />}
            </div>
            <div className="mt-6 flex items-center gap-3">
              {!profile.birthday_locked && (
                <button type="button" onClick={() => move(0)} className="grid size-[52px] shrink-0 place-items-center rounded-full border border-line bg-white text-ink" aria-label="Back"><ArrowLeft className="size-5" aria-hidden /></button>
              )}
              <button type="button" onClick={() => move(2)}
                className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-ink px-6 font-extrabold text-white transition active:scale-[0.99]">
                {people > 0 || google.calendar ? 'Continue' : 'Skip for now'} <ArrowRight className="size-5" aria-hidden />
              </button>
            </div>
            {people > 0 && <p className="mt-3 text-center text-sm font-bold text-[#0B7A55]">{people} {people === 1 ? 'person' : 'people'} on your list</p>}
          </motion.div>
        )}
        {step === 2 && (
          <motion.div key="s2" {...slide}>
            <DoneStep first={profile.first} people={people} calendar={!!google.calendar} links={p.links}
              finish={async (href) => { await p.finish().catch(() => undefined); p.go(href); }} next={p.next || '/'} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Header({ icon, title, text }: { icon: GlyphName; title: string; text: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="mt-8 text-center">
      <motion.span className="mx-auto grid size-20 place-items-center rounded-[1.75rem] bg-petal shadow-soft"
        initial={reduce ? false : { scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
        <Glyph name={icon} size={52} />
      </motion.span>
      <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-ink-soft">{text}</p>
    </div>
  );
}

function BirthdayStep({ profile, save, onSaved }: { profile: WelcomeProfile; save: Props['saveProfile']; onSaved: (p: WelcomeProfile) => void }) {
  const [day, setDay] = useState<number>(profile.birth_day ?? 0);
  const [month, setMonth] = useState<number>(profile.birth_month ?? 0);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [visible, setVisible] = useState(profile.birthday_visible);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sel = 'h-[54px] w-full rounded-2xl border border-line bg-white px-4 text-base font-semibold text-ink outline-none transition focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.birthday_locked && (!day || !month)) { setErr('Pick your birthday day and month.'); return; }
    setBusy(true); setErr(null);
    const r = await save({ ...(profile.birthday_locked ? {} : { birth_day: day, birth_month: month }), phone, birthday_visible: visible });
    setBusy(false);
    if ('error' in r) { setErr(r.error); return; }
    onSaved(r.profile);
  };

  return (
    <form onSubmit={submit}>
      <Header icon="birthday" title={`Welcome, ${profile.first}!`} text="When's your birthday? Friends get reminded to gift you, and you join the Most Gifted leaderboard." />
      <div className="mt-6 grid gap-4 rounded-[1.75rem] border border-line bg-white p-5 shadow-soft sm:p-6">
        {profile.birthday_locked ? (
          <p className="inline-flex items-center gap-2 rounded-2xl bg-petal px-4 py-3 font-bold text-ink"><Glyph name="birthday" size={22} /> {profile.birth_day} {MONTHS[(profile.birth_month ?? 1) - 1]}</p>
        ) : (
          <div>
            <p className="mb-1.5 text-sm font-bold text-ink">Your birthday <span className="font-semibold text-ink-soft">· day and month only</span></p>
            <div className="grid grid-cols-[1fr_1.7fr] gap-2.5">
              <select aria-label="Day" value={day} onChange={(e) => setDay(Number(e.target.value))} className={sel}>
                <option value={0}>Day</option>
                {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
              </select>
              <select aria-label="Month" value={month} onChange={(e) => setMonth(Number(e.target.value))} className={sel}>
                <option value={0}>Month</option>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </div>
            <p className="mt-1.5 text-xs text-ink-soft">It can't be changed later, so friends can trust it.</p>
          </div>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold text-ink">Phone number <span className="font-semibold text-ink-soft">· optional</span></span>
          <span className="relative block">
            <Phone className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
            <input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0803 555 0142"
              className="h-[54px] w-full rounded-2xl border border-line bg-white pl-11 pr-4 text-base text-ink outline-none transition focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10" />
          </span>
          <span className="mt-1.5 block text-xs text-ink-soft">Friends who have your number in their contacts can find your birthday.</span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-petal/70 p-3.5 text-sm">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#E5007D]" />
          <span><b className="text-ink">Let friends see my birthday</b><span className="block text-ink-soft">Only people who already have your number or email.</span></span>
        </label>
        {err && <p role="alert" className="text-sm font-bold text-[#A12B2B]">{err}</p>}
        <button type="submit" disabled={busy}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 text-base font-extrabold text-white shadow-glow transition active:scale-[0.99] disabled:opacity-70">
          {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null} Continue <ArrowRight className="size-5" aria-hidden />
        </button>
      </div>
    </form>
  );
}

function CalendarCard({ google, onChange, connect, setCalendar, sync }: {
  google: GoogleStatus; onChange: (g: GoogleStatus) => void; connect: () => void;
  setCalendar: (on: boolean) => Promise<GoogleStatus>; sync?: () => Promise<GoogleStatus>;
}) {
  const [busy, setBusy] = useState<'cal' | 'sync' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async (k: 'cal' | 'sync', fn: () => Promise<GoogleStatus>) => {
    setBusy(k); setErr(null);
    try { onChange(await fn()); } catch (e) { setErr(e instanceof Error ? e.message : 'Google Calendar did not respond.'); } finally { setBusy(null); }
  };
  const on = !!google.calendar;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-line bg-white p-5 shadow-soft sm:p-6">
      <div className="flex items-start gap-3">
        <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-[#EEF3FF]">
          <CalendarCheck className="size-6 text-[#3B5BDB]" aria-hidden />
          <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-white shadow"><GoogleMark className="size-3.5" /></span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-extrabold text-ink">Sync to Google Calendar</p>
          <p className="mt-0.5 text-sm text-ink-soft">A "Giftnify Birthdays" calendar with a reminder a week before and the day before. We can't see your other calendars.</p>
        </div>
        {google.connected && (
          <label className="relative mt-1 inline-flex shrink-0 cursor-pointer items-center">
            <input type="checkbox" className="peer sr-only" checked={on} disabled={!!busy}
              onChange={(e) => { const v = e.target.checked; void run('cal', () => setCalendar(v)); }} aria-label="Sync birthdays to Google Calendar" />
            <span className="h-8 w-14 rounded-full bg-[#E5D9E1] transition peer-checked:bg-[#E5007D] peer-disabled:opacity-60" />
            <motion.span layout className={`absolute top-1 size-6 rounded-full bg-white shadow ${on ? 'left-7' : 'left-1'}`} transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
          </label>
        )}
      </div>
      {!google.connected ? (
        <button type="button" onClick={connect}
          className="mt-4 inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full border border-line bg-white px-5 text-sm font-extrabold text-ink shadow-soft transition hover:-translate-y-0.5 hover:shadow-glow">
          <GoogleMark /> Connect Google Calendar
        </button>
      ) : on ? (
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#E9F7EF] px-4 py-3 text-sm font-bold text-[#0B7A55]">
          <Check className="size-4 shrink-0" aria-hidden />
          <span className="flex-1">{google.calendar_events ?? 0} {(google.calendar_events ?? 0) === 1 ? 'birthday' : 'birthdays'} in your calendar. New people are added automatically.</span>
          {sync && <button type="button" aria-label="Update now" onClick={() => run('sync', sync)} disabled={!!busy} className="grid size-8 place-items-center rounded-full hover:bg-white/70">
            {busy === 'sync' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />}</button>}
        </div>
      ) : null}
      {busy === 'cal' && <p className="mt-3 inline-flex items-center gap-2 text-sm text-ink-soft"><Loader2 className="size-4 animate-spin" aria-hidden /> Updating your calendar…</p>}
      {(err || google.error) && <p role="alert" className="mt-3 text-sm font-bold text-[#A12B2B]">{err || google.error}</p>}
    </div>
  );
}

function DoneStep({ first, people, calendar, links, finish, next }: {
  first: string; people: number; calendar: boolean; links: Props['links']; finish: (href: string) => Promise<void>; next: string;
}) {
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState<string | null>(null);
  const goTo = async (href: string) => { setBusy(href); await finish(href); };
  const burst = ['heart', 'sparkle', 'birthday', 'crush', 'kudos', 'sparkle', 'heart', 'thanks'] as const;
  const cards = [
    { href: links.whisper, icon: 'whisper' as const, t: 'Send a Whisper', d: 'Say it anonymously. They guess who.' },
    { href: links.send, icon: 'birthday' as const, t: 'Send a mystery gift', d: 'Pick the occasion, we wrap the surprise.' },
    { href: links.leaderboard, icon: 'crown' as const, t: 'Most Gifted leaderboard', d: 'See who gets the most love this month.' },
  ];
  return (
    <div className="mt-8 text-center">
      <div className="relative mx-auto size-28">
        {!reduce && burst.map((g, i) => {
          const a = (i / burst.length) * Math.PI * 2;
          return (
            <motion.span key={i} aria-hidden className="absolute left-1/2 top-1/2"
              initial={{ x: -12, y: -12, opacity: 0, scale: 0.4 }}
              animate={{ x: Math.cos(a) * 86 - 12, y: Math.sin(a) * 70 - 12, opacity: [0, 1, 0], scale: 1 }}
              transition={{ duration: 1.4, delay: 0.15 + i * 0.04, ease: 'easeOut' }}>
              <Glyph name={g} size={24} />
            </motion.span>
          );
        })}
        <motion.span className="grid size-28 place-items-center rounded-[2rem] bg-gradient-primary shadow-glow"
          initial={reduce ? false : { scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 14 }}>
          <Check className="size-14 text-white" strokeWidth={3} aria-hidden />
        </motion.span>
      </div>
      <h1 className="mt-6 font-display text-3xl font-extrabold tracking-tight text-ink">You're all set, {first}!</h1>
      <p className="mx-auto mt-2 max-w-sm text-ink-soft">
        {people > 0 ? `We'll remind you before ${people === 1 ? 'their' : 'all ' + people} birthdays` : "Add people any time from Occasions"}
        {calendar ? ', and they\'re in your Google Calendar.' : '.'}
      </p>
      <div className="mt-7 grid gap-3 text-left">
        {cards.map((c, i) => (
          <motion.button key={c.t} type="button" onClick={() => goTo(c.href)} disabled={!!busy}
            initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.08, duration: 0.45, ease: EASE }}
            whileHover={reduce ? undefined : { y: -3 }} whileTap={reduce ? undefined : { scale: 0.98 }}
            className="flex items-center gap-4 rounded-[1.5rem] border border-line bg-white p-4 text-left shadow-soft transition-shadow hover:shadow-glow">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-petal"><Glyph name={c.icon} size={36} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-base font-extrabold text-ink">{c.t}</span>
              <span className="block text-sm text-ink-soft">{c.d}</span>
            </span>
            {busy === c.href ? <Loader2 className="size-5 animate-spin text-ink-soft" aria-hidden /> : <ArrowRight className="size-5 text-[#B4005E]" aria-hidden />}
          </motion.button>
        ))}
      </div>
      <button type="button" onClick={() => goTo(next)} disabled={!!busy} className="mt-6 text-sm font-bold text-ink-soft hover:text-ink">
        {next === '/' ? 'Go to home' : 'Continue where I was'}
      </button>
    </div>
  );
}
