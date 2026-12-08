import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Clock3, EyeOff, Heart, Sparkles, UserRound, X } from 'lucide-react';

/**
 * Sorry Whisper composer: who, how close, what to say (from templates), named
 * or anonymous, and how sorry (gift level). Hands off to the normal gift form
 * for delivery and payment. Framework-free; keep both copies identical:
 *   resources/js/Components/sorry/SorryComposer.tsx
 *   src/components/giftnify/sorry/SorryComposer.tsx
 */

export type SorryLevel = 'small' | 'serious' | 'big';
export interface SorryDraft {
  to: string;
  message: string;
  mode: 'classic' | 'anonymous';
  revealOnForgive: boolean;
  level: SorryLevel;
  amount: number;
  currency: string;
}
interface Props {
  currencies: { code: string; symbol: string }[];
  defaultCurrency?: string;
  initialName?: string;
  busy?: boolean;
  onContinue: (d: SorryDraft) => void;
}

const CIRCLES = [
  { id: 'partner', label: 'Partner', emoji: '💑' },
  { id: 'friend', label: 'Friend', emoji: '🤝' },
  { id: 'parent', label: 'Mum or Dad', emoji: '🙏🏾' },
  { id: 'family', label: 'Family', emoji: '🏠' },
  { id: 'church', label: 'Church', emoji: '⛪' },
  { id: 'work', label: 'Work', emoji: '💼' },
] as const;
type Circle = (typeof CIRCLES)[number]['id'];

// {n} becomes their name. Short, sincere, and in our own voice.
const TEMPLATES: Record<Circle, string[]> = {
  partner: [
    "{n}, I'm sorry. I hate it when we fight, and I hate that I hurt you. Please forgive me.",
    "I was wrong and you were right. No excuses. I miss you, {n}.",
    "I don't want to lose you over this. I'm sorry for what I said. Can we talk?",
  ],
  friend: [
    'Guy, I messed up. No excuse. Forgive your person? 🙏🏾',
    "{n}, I've been thinking about it and I was wrong. Let's not let this spoil our friendship.",
    'I miss us. I know I was out of line. Can we talk?',
  ],
  parent: [
    "Mummy, I'm sorry for how I spoke to you. You didn't deserve that. Please forgive me.",
    "Daddy, I was wrong. I'm sorry I disappointed you. I'll do better.",
    "I know I hurt you. I'm sorry, and I love you.",
  ],
  family: [
    "{n}, I know I offended you. I'm sorry. Let's settle it, we're family.",
    "I'm sorry for my part in our quarrel. Life is too short for malice.",
    'I was wrong, {n}. I miss talking to you. Please forgive me.',
  ],
  church: [
    "{n}, I'm sorry for my attitude. Please forgive me and keep me in your prayers.",
    'I know my words hurt you. I was wrong, and I want peace between us.',
    "I'm sorry for what happened. Let's put it behind us in love.",
  ],
  work: [
    "{n}, I'm sorry for how I handled things. It won't happen again.",
    'I was out of line earlier. I apologise, and I value working with you.',
    "I'm sorry I let you down on this. I'll make it right.",
  ],
};

const LEVELS: { id: SorryLevel; emoji: string; title: string; line: string; example: string }[] = [
  { id: 'small', emoji: '🌱', title: 'Small sorry', line: 'Small quarrel, small sorry', example: 'Forgot to call back, late again' },
  { id: 'serious', emoji: '💔', title: 'Serious sorry', line: 'I really hurt you', example: 'Shouted, said something unkind' },
  { id: 'big', emoji: '🙏🏾', title: 'Big sorry', line: 'I messed up badly', example: 'Broke a promise, forgot the anniversary' },
];

const PRESETS: Record<string, [number, number, number]> = {
  NGN: [2000, 10000, 25000], USD: [5, 20, 50], GBP: [5, 15, 40], EUR: [5, 20, 45],
  CAD: [7, 25, 60], GHS: [30, 120, 300], KES: [500, 2000, 5000], ZAR: [80, 300, 750],
};

const fill = (t: string, name: string) => t.replaceAll('{n}', name.trim().split(/\s+/)[0] || 'friend');

export function SorryComposer({ currencies, defaultCurrency = 'NGN', initialName = '', busy, onContinue }: Props) {
  const [to, setTo] = useState(initialName);
  const [circle, setCircle] = useState<Circle>('partner');
  const [picked, setPicked] = useState<number | 'own'>(0);
  const [message, setMessage] = useState(() => fill(TEMPLATES.partner[0], initialName));
  const [edited, setEdited] = useState(false);
  const [mode, setMode] = useState<'classic' | 'anonymous'>('classic');
  const [revealOnForgive, setRevealOnForgive] = useState(true);
  const codes = currencies.map((c) => c.code);
  const [currency, setCurrency] = useState(codes.includes(defaultCurrency) ? defaultCurrency : codes[0] || 'NGN');
  const [level, setLevel] = useState<SorryLevel>('serious');
  const [custom, setCustom] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preset = PRESETS[currency] ?? PRESETS.USD;
  const amount = custom ?? preset[LEVELS.findIndex((l) => l.id === level)];
  const symbol = currencies.find((c) => c.code === currency)?.symbol ?? '';
  const first = to.trim().split(/\s+/)[0] || 'them';

  const choose = (c: Circle, i: number | 'own') => {
    setCircle(c); setPicked(i); setEdited(false);
    setMessage(i === 'own' ? '' : fill(TEMPLATES[c][i], to));
  };
  const rename = (v: string) => {
    setTo(v);
    if (!edited && picked !== 'own') setMessage(fill(TEMPLATES[circle][picked], v));
  };

  // A gentle sincerity check, not a gate.
  const checks = useMemo(() => {
    const t = message.toLowerCase();
    return [
      { ok: /\b(sorry|apologi[sz]e|forgive)\b/.test(t), label: 'Says sorry' },
      { ok: t.length > 0 && !/\bbut\b/.test(t), label: 'No "but…"' },
      { ok: message.trim().length >= 40, label: 'More than one line' },
    ];
  }, [message]);

  const submit = () => {
    if (to.trim().length < 2) return setError('Who are you saying sorry to? Add their name.');
    if (message.trim().length < 5) return setError('Write a few words, or pick a message above.');
    if (!amount || amount <= 0) return setError('Choose how sorry you are.');
    setError(null);
    onContinue({ to: to.trim(), message: message.trim(), mode, revealOnForgive: mode === 'anonymous' && revealOnForgive, level, amount, currency });
  };

  const card = 'rounded-[1.75rem] border border-line bg-white p-5 shadow-soft sm:p-6';
  const h2 = 'font-display text-lg font-extrabold text-ink';
  const step = 'mr-2 inline-grid size-7 place-items-center rounded-full bg-petal align-middle text-sm font-extrabold text-[#B4005E]';

  return (
    <div className="mx-auto grid max-w-5xl gap-6 pb-10 lg:grid-cols-[1fr_360px] lg:items-start">
      <div className="grid gap-5">
        {/* 1. Who */}
        <section className={card}>
          <label htmlFor="sorry-to" className={h2}><span className={step}>1</span>Who are you saying sorry to?</label>
          <input id="sorry-to" value={to} onChange={(e) => rename(e.target.value)} maxLength={80} placeholder="Their name, e.g. Ada"
            className="mt-4 h-13 min-h-[52px] w-full rounded-2xl border border-line bg-white px-4 text-base font-semibold text-ink outline-none focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10" />
          <p className="mt-4 text-sm font-bold text-ink">Who are they to you?</p>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Relationship">
            {CIRCLES.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={circle === c.id} onClick={() => choose(c.id, 0)}
                className={`rounded-full px-3.5 py-2 text-sm font-bold transition ${circle === c.id ? 'bg-ink text-white' : 'bg-petal text-ink hover:bg-[#FCE2EF]'}`}>
                <span aria-hidden>{c.emoji}</span> {c.label}
              </button>
            ))}
          </div>
        </section>

        {/* 2. What to say */}
        <section className={card}>
          <h2 className={h2}><span className={step}>2</span>Pick the words, then make them yours</h2>
          <p className="mt-1 text-sm text-ink-soft">Not sure what to say? Start from one of these and change anything.</p>
          <div className="mt-4 grid gap-2.5">
            {TEMPLATES[circle].map((t, i) => (
              <button key={i} type="button" onClick={() => choose(circle, i)} aria-pressed={picked === i}
                className={`rounded-2xl border px-4 py-3 text-left text-sm leading-relaxed transition ${picked === i ? 'border-[#E5007D] bg-[#FFF0F7] text-ink' : 'border-line bg-white text-ink-soft hover:border-[#E5007D]/40'}`}>
                “{fill(t, to)}”
              </button>
            ))}
            <button type="button" onClick={() => choose(circle, 'own')} aria-pressed={picked === 'own'}
              className={`rounded-2xl border border-dashed px-4 py-3 text-left text-sm font-bold transition ${picked === 'own' ? 'border-[#E5007D] bg-[#FFF0F7] text-[#B4005E]' : 'border-line text-ink-soft hover:border-[#E5007D]/40'}`}>
              ✍🏾 I'll write my own
            </button>
          </div>
          <label htmlFor="sorry-msg" className="sr-only">Your apology</label>
          <textarea id="sorry-msg" value={message} onChange={(e) => { setMessage(e.target.value); setEdited(true); }} rows={4} maxLength={1000}
            placeholder={`Say what happened, say sorry, and say what you'll do differently, ${first === 'them' ? '' : first}.`}
            className="mt-4 w-full resize-y rounded-2xl border border-line bg-white p-4 text-base leading-relaxed text-ink outline-none focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10" />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {checks.map((c) => (
              <span key={c.label} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${c.ok ? 'bg-[#E7F8F0] text-[#0B7A55]' : 'bg-petal text-ink-soft'}`}>
                {c.ok ? <Check className="size-3.5" aria-hidden /> : <span aria-hidden>○</span>} {c.label}
              </span>
            ))}
            <span className="ml-auto text-xs text-ink-soft">{message.length}/1000</span>
          </div>
        </section>

        {/* 3. Named or anonymous */}
        <section className={card}>
          <h2 className={h2}><span className={step}>3</span>Own it, or whisper it?</h2>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Show your name">
            {([
              ['classic', <UserRound key="i" className="size-5" aria-hidden />, 'Named', 'They see it\'s you. Best for partners and close friends.'],
              ['anonymous', <EyeOff key="i" className="size-5" aria-hidden />, 'Anonymous', 'Too shy to show face? They feel the sincerity first.'],
            ] as const).map(([id, icon, title, line]) => (
              <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)}
                className={`rounded-2xl border-2 p-4 text-left transition ${mode === id ? 'border-[#E5007D] bg-[#FFF0F7]' : 'border-line bg-white hover:border-[#E5007D]/40'}`}>
                <span className="flex items-center gap-2 font-extrabold text-ink">{icon} {title}</span>
                <span className="mt-1 block text-sm text-ink-soft">{line}</span>
              </button>
            ))}
          </div>
          {mode === 'anonymous' && (
            <label className="mt-3 flex items-start gap-3 rounded-2xl bg-[#FFF8E6] p-4 text-sm">
              <input type="checkbox" checked={revealOnForgive} onChange={(e) => setRevealOnForgive(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#E5007D]" />
              <span><b className="text-ink">Show my name if they forgive me</b><br /><span className="text-[#7A4B00]">When they tap Forgive, they'll see it was you. If they don't, you stay anonymous.</span></span>
            </label>
          )}
        </section>

        {/* 4. How sorry */}
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={h2}><span className={step}>4</span>How sorry are you?</h2>
            {currencies.length > 1 && (
              <select aria-label="Currency" value={currency} onChange={(e) => { setCurrency(e.target.value); setCustom(null); }}
                className="h-10 rounded-full border border-line bg-white px-3 text-sm font-bold text-ink outline-none">
                {currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
            )}
          </div>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Sorry level">
            {LEVELS.map((l, i) => (
              <button key={l.id} type="button" role="radio" aria-checked={level === l.id && custom === null} onClick={() => { setLevel(l.id); setCustom(null); }}
                className={`min-w-0 rounded-2xl border-2 p-4 text-left transition ${level === l.id && custom === null ? 'border-[#E5007D] bg-[#FFF0F7]' : 'border-line bg-white hover:border-[#E5007D]/40'}`}>
                <span className="text-2xl" aria-hidden>{l.emoji}</span>
                <span className="mt-1 block font-extrabold text-ink">{l.title}</span>
                <span className="block font-display text-xl font-extrabold text-[#B4005E]">{symbol}{preset[i].toLocaleString()}</span>
                <span className="mt-1 block text-xs font-semibold text-ink">“{l.line}”</span>
                <span className="block text-xs text-ink-soft">{l.example}</span>
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
            Or your own amount:
            <span className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-bold text-ink">{symbol}</span>
              <input type="number" inputMode="numeric" min={1} value={custom ?? ''} onChange={(e) => setCustom(e.target.value ? Math.max(1, Number(e.target.value)) : null)}
                placeholder="Amount" className="h-10 w-32 rounded-full border border-line bg-white pl-8 pr-3 text-sm font-bold text-ink outline-none focus:border-[#E5007D]" />
            </span>
          </label>
          <p className="mt-3 text-xs text-ink-soft">A gift can't buy forgiveness. It shows you mean it. The amount stays a surprise until they open it.</p>
        </section>
      </div>

      {/* Live preview */}
      <aside className="lg:sticky lg:top-24">
        <p className="mb-2 text-center text-xs font-bold uppercase tracking-wide text-ink-soft">What {first} will see</p>
        <div className="overflow-hidden rounded-[2rem] bg-gradient-plum p-6 text-white shadow-soft">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-[#FFC2DE]"><Heart className="size-3.5" aria-hidden /> Sorry Whisper</p>
          <p className="mt-4 font-display text-2xl font-extrabold leading-tight">{to.trim() ? `${first}, someone is sorry.` : 'Someone is sorry.'}</p>
          <blockquote className="mt-4 line-clamp-6 whitespace-pre-line rounded-2xl bg-white/[0.08] p-4 text-[15px] leading-relaxed text-white/90 ring-1 ring-inset ring-white/10">
            {message.trim() || 'Your apology will appear here.'}
          </blockquote>
          <p className="mt-4 text-sm font-semibold text-white/70">
            From <span className="text-white">{mode === 'anonymous' ? (revealOnForgive ? 'Anonymous (your name shows if they forgive)' : 'Anonymous') : 'you'}</span> · with a mystery gift
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2" aria-hidden>
            <span className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-white text-sm font-extrabold text-plum"><Heart className="size-4 fill-[#E5007D] text-[#E5007D]" /> Forgive</span>
            <span className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-white/12 text-sm font-bold ring-1 ring-inset ring-white/25"><Clock3 className="size-4" /> Need time</span>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 px-2 text-xs text-ink-soft">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-[#E5007D]" aria-hidden />
          You'll be told when they forgive you. If they ask for space, we'll let you know that too.
        </p>
      </aside>

      {/* Action */}
      <div className="lg:col-span-2">
        <div className="flex flex-col gap-2">
          {error && <p role="alert" className="flex items-center gap-1.5 text-sm font-bold text-[#A12B2B]"><X className="size-4" aria-hidden /> {error}</p>}
          <button type="button" onClick={submit} disabled={busy}
            className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 text-base font-extrabold text-white shadow-glow transition active:scale-[0.99] disabled:opacity-70 lg:ml-auto lg:w-auto">
            Continue: send {symbol}{amount.toLocaleString()} Sorry Whisper <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
