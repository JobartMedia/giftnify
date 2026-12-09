import React, { useEffect, useState } from 'react';
import { AtSign, Loader2, Search } from 'lucide-react';

/**
 * Find someone on Giftnify by username or name, to gift them. Shows only what
 * their public gift page shows. Framework-free; keep both copies identical:
 *   resources/js/Components/profile/PersonSearch.tsx
 *   src/components/giftnify/profile/PersonSearch.tsx
 */

export interface Person { username: string; name: string; initial: string; avatar_url: string | null; bio: string | null }

interface Props {
  search: (q: string) => Promise<Person[]>;
  onPick: (p: Person) => void;
  /** Light surfaces by default. */
  placeholder?: string;
  autoFocus?: boolean;
}

export function PersonSearch({ search, onPick, placeholder = 'Search @username or name', autoFocus }: Props) {
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const term = q.trim().replace(/^@/, '');
    if (term.length < 2) { setPeople([]); setDone(false); return; }
    setBusy(true);
    let live = true;
    const t = setTimeout(() => {
      search(term).then((r) => { if (live) { setPeople(r); setDone(true); } }).catch(() => { if (live) setPeople([]); }).finally(() => { if (live) setBusy(false); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [q, search]);

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Find someone on Giftnify</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#6E5A68]" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} autoCapitalize="none" autoCorrect="off" spellCheck={false}
          className="block w-full rounded-2xl border border-[#EADCE4] bg-white py-3.5 pl-11 pr-11 text-base font-semibold text-[#22101D] outline-none placeholder:text-[#B5A3AE] focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10" />
        {busy && <Loader2 className="absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-[#6E5A68]" aria-hidden />}
      </label>
      {people.length > 0 && (
        <ul className="mt-2 overflow-hidden rounded-2xl border border-[#EADCE4] bg-white" role="listbox" aria-label="People on Giftnify">
          {people.map((p) => (
            <li key={p.username}>
              <button type="button" onClick={() => onPick(p)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-[#FFF5FA]">
                <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-[#FF5DAA] to-[#B4005E] font-extrabold text-white">
                  {p.avatar_url ? <img src={p.avatar_url} alt="" className="size-full object-cover" /> : p.initial}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold text-[#22101D]">{p.name}</span>
                  <span className="flex items-center gap-0.5 truncate text-sm font-bold text-[#B4005E]"><AtSign className="size-3.5" aria-hidden />{p.username}</span>
                </span>
                <span className="shrink-0 rounded-full bg-[#22101D] px-3 py-1.5 text-xs font-extrabold text-white">Gift</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {done && !busy && people.length === 0 && (
        <p className="mt-2 rounded-2xl bg-[#F7F1F4] px-4 py-3 text-sm font-semibold text-[#6E5A68]">No one with that username yet. Check the spelling, or send to their phone or email instead.</p>
      )}
    </div>
  );
}
