import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown, Loader2, RefreshCw, Wand2 } from 'lucide-react';
import { Glyph } from '../icons/Glyph';
import type { WhisperType } from './whispers';

/**
 * GiftGenie inside the Whisper composer: rewrite the whisper, suggest
 * pickup/apology/opening lines, or guess-who hints, personal to the receiver.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/whisper/WhisperGenie.tsx
 *   src/components/giftnify/whisper/WhisperGenie.tsx
 */

export type GenieMode = 'improve' | 'lines' | 'hints';
export interface GenieAsk { type: WhisperType; mode: GenieMode; to: string; about: string; draft: string; tone: string; language: string }
export type GenieAnswer = { options: { text: string; note: string }[]; tip: string };

const TONES = ['Sweet', 'Funny', 'Poetic', 'Bold', 'Shy'];
const LANGS = ['English', 'Pidgin', 'Yoruba', 'Igbo', 'Hausa'];

const LINES: Partial<Record<WhisperType, string>> = { crush: 'Pickup lines', sorry: 'Apology lines', birthday: 'Birthday lines', prayer: 'Prayers' };

export function WhisperGenie({ type, to, draft, mode: fixedMode, ask, onUse, compact }: {
  type: WhisperType; to: string; draft: string; mode?: 'hints';
  ask: (a: GenieAsk) => Promise<GenieAnswer>;
  onUse: (text: string, mode: GenieMode) => void;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<GenieMode>(fixedMode ?? 'improve');
  const [about, setAbout] = useState('');
  const [tone, setTone] = useState('Sweet');
  const [lang, setLang] = useState('English');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<GenieAnswer | null>(null);
  const [used, setUsed] = useState<string | null>(null);
  const first = to.trim().split(/\s+/)[0] || 'them';

  const go = async () => {
    setBusy(true); setErr(null); setUsed(null);
    try { setRes(await ask({ type, mode, to, about, draft, tone, language: lang })); }
    catch (e) { setErr(e instanceof Error && e.message ? e.message : 'GiftGenie didn\'t answer. Try again.'); }
    finally { setBusy(false); }
  };

  const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-xs font-bold transition ${on ? 'bg-ink text-white' : 'bg-white text-ink ring-1 ring-inset ring-line hover:bg-petal'}`;
  const modes: { id: GenieMode; label: string }[] = fixedMode ? [{ id: 'hints', label: 'Hint ideas' }] : [{ id: 'improve', label: draft.trim() ? 'Make mine better' : 'Write it for me' }, { id: 'lines', label: LINES[type] ?? 'Opening lines' }];

  return (
    <div className={`overflow-hidden rounded-2xl border border-[#E5007D]/20 bg-gradient-to-br from-[#FFF0F7] via-white to-[#FFF8E6] ${compact ? 'mt-3' : 'mt-4'}`}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <motion.span animate={reduce ? undefined : { rotate: [0, -8, 8, 0] }} transition={{ duration: 3, repeat: Infinity, repeatDelay: 2 }}
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-white shadow-soft"><Glyph name="sparkle" size={26} /></motion.span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold text-ink">{fixedMode ? 'Ask GiftGenie for clever hints' : 'Ask GiftGenie to help'}</span>
          <span className="block text-xs text-ink-soft">{fixedMode ? 'Hints that tease without giving you away' : `Make it personal to ${first}${type === 'crush' ? ', or get pickup lines' : type === 'sorry' ? ', or get apology lines' : ''}`}</span>
        </span>
        <ChevronDown className={`size-5 shrink-0 text-ink-soft transition ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
            <div className="grid gap-3 px-4 pb-4">
              {modes.length > 1 && (
                <div className="grid grid-cols-2 gap-1 rounded-full bg-white p-1 ring-1 ring-inset ring-line">
                  {modes.map((m) => (
                    <button key={m.id} type="button" onClick={() => { setMode(m.id); setRes(null); }} aria-pressed={mode === m.id}
                      className={`rounded-full px-3 py-2 text-xs font-extrabold transition ${mode === m.id ? 'bg-gradient-primary text-white shadow-glow' : 'text-ink-soft'}`}>{m.label}</button>
                  ))}
                </div>
              )}
              <label className="block">
                <span className="text-xs font-bold text-ink">{type === 'sorry' ? `What happened with ${first}?` : `Tell Genie about ${first}`}</span>
                <textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={2} maxLength={1500}
                  placeholder={type === 'sorry' ? 'e.g. I missed her birthday dinner and didn\'t call' : type === 'crush' ? 'e.g. Sits two rows ahead in class, loves Asake, always laughing' : 'Something only they would get: a habit, a memory, what they love'}
                  className="mt-1 w-full resize-none rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10" />
              </label>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tone">{TONES.map((t) => <button key={t} type="button" onClick={() => setTone(t)} className={chip(tone === t)}>{t}</button>)}</div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Language">{LANGS.map((l) => <button key={l} type="button" onClick={() => setLang(l)} className={chip(lang === l)}>{l}</button>)}</div>
              <button type="button" onClick={go} disabled={busy}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gradient-primary px-5 text-sm font-extrabold text-white shadow-glow transition active:scale-[0.98] disabled:opacity-70">
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : res ? <RefreshCw className="size-4" aria-hidden /> : <Wand2 className="size-4" aria-hidden />}
                {busy ? 'GiftGenie is writing…' : res ? 'Try again' : 'Ask GiftGenie'}
              </button>
              {err && <p role="alert" className="text-sm font-bold text-[#A12B2B]">{err}</p>}
              {res && (
                <div className="grid gap-2">
                  {res.options.map((o, i) => (
                    <motion.div key={o.text} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}
                      className={`rounded-2xl border bg-white p-3.5 ${used === o.text ? 'border-[#0B7A55]' : 'border-line'}`}>
                      {o.note && <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#B4005E]">{o.note}</p>}
                      <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-ink">{o.text}</p>
                      <button type="button" onClick={() => { onUse(o.text, mode); setUsed(o.text); }}
                        className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold ${used === o.text ? 'bg-[#E9F7EF] text-[#0B7A55]' : 'bg-ink text-white'}`}>
                        {used === o.text ? <><Check className="size-3.5" aria-hidden /> {mode === 'hints' ? 'Added' : 'Using this'}</> : mode === 'hints' ? 'Add as a hint' : 'Use this'}
                      </button>
                    </motion.div>
                  ))}
                  {res.tip && <p className="flex gap-2 rounded-2xl bg-white/70 p-3 text-xs text-ink-soft"><Glyph name="sparkle" size={16} /> {res.tip}</p>}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
