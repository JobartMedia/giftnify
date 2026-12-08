import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, MapPin, Search, X } from 'lucide-react';

/**
 * Searchable currency picker. The visitor's own currency (detected from where
 * they are) is chosen automatically and shown first, then popular ones, then all.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/currency/CurrencyPicker.tsx
 *   src/components/giftnify/currency/CurrencyPicker.tsx
 */

export interface PickerCurrency { code: string; symbol: string; name: string; per_usd?: number; perUsd?: number; decimals?: number }

const rate = (c?: PickerCurrency) => Number(c?.per_usd ?? c?.perUsd ?? 1) || 1;

/** Converts between currencies with the site's rates. */
export function convertAmount(amount: number, from: PickerCurrency | undefined, to: PickerCurrency | undefined) {
  return (amount / rate(from)) * rate(to);
}

/** Rounds to a friendly number (2 significant digits, at least a whole unit). */
export function niceAmount(n: number, decimals = 2) {
  if (!Number.isFinite(n) || n <= 0) return decimals === 0 ? 1 : 1;
  const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1));
  const v = Math.round(n / mag) * mag;
  return decimals === 0 || v >= 10 ? Math.round(v) : Math.round(v * 100) / 100;
}

/** Four quick amounts that feel natural in any currency (about $5, $10, $25, $50). */
export function presetsFor(c: PickerCurrency | undefined, usd: number[] = [5, 10, 25, 50]) {
  if (c?.code === 'NGN') return [5000, 10000, 25000, 50000];
  return usd.map((u) => niceAmount(u * rate(c), c?.decimals ?? 2));
}

export function CurrencyPicker({ value, currencies, detected, popular = [], onChange, compact = false, dark = false }: {
  value: string;
  currencies: PickerCurrency[];
  detected?: string | null;
  popular?: string[];
  onChange: (code: string) => void;
  compact?: boolean;
  dark?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const cur = currencies.find((c) => c.code === value);
  useEffect(() => { if (open) setTimeout(() => search.current?.focus(), 60); else setQ(''); }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const match = (c: PickerCurrency) => !needle || c.code.toLowerCase().includes(needle) || c.name.toLowerCase().includes(needle) || c.symbol.toLowerCase() === needle;
    const list = currencies.filter(match);
    if (needle) return [{ title: 'Results', items: list }];
    const top = [detected, ...popular].filter((c, i, a): c is string => !!c && a.indexOf(c) === i);
    const topItems = top.map((c) => list.find((x) => x.code === c)).filter((x): x is PickerCurrency => !!x);
    return [
      { title: 'Popular', items: topItems },
      { title: 'All currencies', items: list.filter((c) => !top.includes(c.code)).sort((a, b) => a.name.localeCompare(b.name)) },
    ];
  }, [q, currencies, detected, popular]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className={`inline-flex min-w-0 items-center gap-2 rounded-full font-bold transition active:scale-[0.98] ${compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'} ${dark ? 'bg-white/10 text-white ring-1 ring-inset ring-white/15 hover:bg-white/15' : 'bg-petal text-ink ring-1 ring-inset ring-[#E5007D]/15 hover:bg-[#FFE3F1]'}`}>
        <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-extrabold ${dark ? 'bg-white text-ink' : 'bg-white text-[#B4005E] shadow-soft'}`}>{(cur?.symbol ?? value).slice(0, 3)}</span>
        <span className="truncate">{value}{!compact && cur ? <span className="font-semibold opacity-70"> · {cur.name}</span> : null}</span>
        <ChevronDown className="size-4 shrink-0 opacity-70" aria-hidden />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center sm:p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div role="dialog" aria-modal="true" aria-label="Choose a currency" onClick={(e) => e.stopPropagation()}
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-[2rem] bg-white text-ink shadow-2xl sm:rounded-[2rem]">
              <div className="flex items-center gap-2 border-b border-line p-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
                  <input ref={search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search currency or country money…" aria-label="Search currencies"
                    className="h-12 w-full rounded-2xl border border-line bg-[#FFFAFC] pl-10 pr-3 text-[15px] outline-none focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10" />
                </div>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid size-11 place-items-center rounded-full hover:bg-petal"><X className="size-5" aria-hidden /></button>
              </div>
              <div className="overflow-y-auto px-2 pb-4">
                {groups.map((g) => g.items.length > 0 && (
                  <div key={g.title}>
                    <p className="px-3 pb-1 pt-4 text-[11px] font-extrabold uppercase tracking-wider text-ink-soft">{g.title}</p>
                    <ul>
                      {g.items.map((c) => (
                        <li key={c.code}>
                          <button type="button" onClick={() => { onChange(c.code); setOpen(false); }}
                            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-petal ${c.code === value ? 'bg-petal' : ''}`}>
                            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-sm font-extrabold text-[#B4005E] shadow-soft ring-1 ring-inset ring-line">{c.symbol.slice(0, 3)}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-extrabold">{c.name}</span>
                              <span className="flex items-center gap-1 text-xs text-ink-soft">{c.code}{c.code === detected && <><MapPin className="ml-1 size-3 text-[#0B7A55]" aria-hidden /><span className="font-bold text-[#0B7A55]">Your location</span></>}</span>
                            </span>
                            {c.code === value && <Check className="size-5 shrink-0 text-[#E5007D]" aria-hidden />}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {groups.every((g) => g.items.length === 0) && <p className="p-6 text-center text-sm text-ink-soft">No currency matches "{q}".</p>}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
