import React, { useState } from 'react';
import { Check, Loader2, MapPin, PackageCheck, Truck } from 'lucide-react';

/**
 * The receiver's side of a physical gift, on the dark reveal screen:
 * "Where should we deliver?", then where the delivery stands.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/physical/DeliveryPanel.tsx
 *   src/components/giftnify/physical/DeliveryPanel.tsx
 */

export interface PhysicalInfo {
  name: string;
  image?: string | null;
  category: string;
  status: string;
  status_label: string;
  needs_address: boolean;
  can_change_address: boolean;
  can_confirm: boolean;
  state: string;
  states: string[];
  city?: string | null;
  deliver_on?: string | null;
  vendor?: string | null;
}

export interface DeliveryAddress { state: string; city: string; address: string; phone: string; name: string; notes: string }

type Result = { physical?: PhysicalInfo; error?: string };

export interface DeliveryApi {
  setDelivery(a: DeliveryAddress): Promise<Result>;
  confirmReceived(): Promise<Result>;
}

const STEPS: [string, string][] = [['awaiting_vendor', 'With the vendor'], ['accepted', 'Being prepared'], ['out_for_delivery', 'On the way'], ['delivered', 'Delivered']];
const ORDER = ['awaiting_address', 'awaiting_vendor', 'accepted', 'out_for_delivery', 'delivered', 'completed'];

const input = 'w-full rounded-2xl bg-white/10 px-4 py-3 text-sm font-semibold text-white outline-none ring-1 ring-inset ring-white/15 placeholder:text-white/45 focus:ring-2 focus:ring-[#FFD27A]';

export function DeliveryPanel({ physical, api, recipientName }: { physical: PhysicalInfo; api: DeliveryApi; recipientName?: string }) {
  const [info, setInfo] = useState(physical);
  const [editing, setEditing] = useState(physical.needs_address);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [a, setA] = useState<DeliveryAddress>({ state: physical.state, city: '', address: '', phone: '', name: recipientName || '', notes: '' });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null);
    const r: Result = await api.setDelivery(a).catch(() => ({ error: 'Connection error. Try again.' }));
    setBusy(false);
    if (r.physical) { setInfo(r.physical); setEditing(false); } else setError(r.error || 'Something went wrong. Try again.');
  };
  const confirm = async () => {
    setBusy(true); setError(null);
    const r: Result = await api.confirmReceived().catch(() => ({ error: 'Connection error. Try again.' }));
    setBusy(false);
    if (r.physical) setInfo(r.physical); else setError(r.error || 'Something went wrong. Try again.');
  };

  const at = ORDER.indexOf(info.status);

  if (info.status === 'cancelled') {
    return <p className="rounded-2xl bg-white/[0.08] p-4 text-center text-sm font-semibold text-white/80">This delivery was cancelled. The sender got their money back.</p>;
  }

  if (editing) {
    return (
      <form onSubmit={submit} className="space-y-3 rounded-[1.5rem] bg-white/[0.08] p-5 text-left ring-1 ring-inset ring-white/15">
        <p className="flex items-center gap-2 font-display text-lg font-extrabold"><MapPin className="size-5 text-[#FFD27A]" aria-hidden /> Where should we deliver?</p>
        <p className="text-sm text-white/70">Only the vendor delivering it sees this.</p>
        <select value={a.state} onChange={(e) => setA({ ...a, state: e.target.value })} className={input} aria-label="State">
          {(info.states.length ? info.states : [info.state]).map((s) => <option key={s} value={s} className="text-black">{s}</option>)}
        </select>
        <input value={a.address} onChange={(e) => setA({ ...a, address: e.target.value })} className={input} placeholder="House number, street, area" autoComplete="street-address" required />
        <div className="grid grid-cols-2 gap-2">
          <input value={a.city} onChange={(e) => setA({ ...a, city: e.target.value })} className={input} placeholder="City / area" />
          <input value={a.phone} onChange={(e) => setA({ ...a, phone: e.target.value })} className={input} placeholder="Phone number" inputMode="tel" autoComplete="tel" required />
        </div>
        <input value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} className={input} placeholder="Your name" autoComplete="name" />
        <input value={a.notes} onChange={(e) => setA({ ...a, notes: e.target.value })} className={input} placeholder="Landmark or note for the rider (optional)" maxLength={300} />
        {error && <p className="text-sm font-semibold text-[#FFB4C8]" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="inline-flex h-13 min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FFD27A] font-extrabold text-plum transition active:scale-[0.98] disabled:opacity-60">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Truck className="size-4" aria-hidden />} Send it to me
        </button>
        {!info.needs_address && <button type="button" onClick={() => setEditing(false)} className="w-full text-sm font-bold text-white/70">Keep the current address</button>}
      </form>
    );
  }

  return (
    <div className="rounded-[1.5rem] bg-white/[0.08] p-5 text-left ring-1 ring-inset ring-white/15">
      <p className="flex items-center gap-2 font-display text-lg font-extrabold">
        {info.status === 'completed' ? <PackageCheck className="size-5 text-[#7EF0C4]" aria-hidden /> : <Truck className="size-5 text-[#FFD27A]" aria-hidden />}
        {info.status === 'completed' ? 'Enjoy your gift!' : info.status_label}
      </p>
      <p className="mt-1 text-sm text-white/70">
        {info.vendor ? `${info.vendor} is delivering to ` : 'Delivering to '}{info.city ? `${info.city}, ` : ''}{info.state}{info.deliver_on ? ` on ${new Date(info.deliver_on + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}.
      </p>
      <ol className="mt-4 grid grid-cols-4 gap-1.5" aria-label="Delivery progress">
        {STEPS.map(([id, label]) => {
          const done = at >= ORDER.indexOf(id);
          return (
            <li key={id} className="text-center">
              <span className={`mx-auto block h-1.5 rounded-full ${done ? 'bg-[#7EF0C4]' : 'bg-white/15'}`} />
              <span className={`mt-1.5 block text-[11px] font-bold leading-tight ${done ? 'text-white' : 'text-white/50'}`}>{label}</span>
            </li>
          );
        })}
      </ol>
      {error && <p className="mt-3 text-sm font-semibold text-[#FFB4C8]" role="alert">{error}</p>}
      {info.can_confirm && (
        <button type="button" onClick={confirm} disabled={busy} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#7EF0C4] font-extrabold text-plum transition active:scale-[0.98] disabled:opacity-60">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} I got it
        </button>
      )}
      {info.can_change_address && (
        <button type="button" onClick={() => setEditing(true)} className="mt-3 w-full text-sm font-bold text-white/70 hover:text-white">Change delivery address</button>
      )}
    </div>
  );
}
