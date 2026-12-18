import React, { useEffect, useMemo, useState } from 'react';
import { Cake, Check, CreditCard, MapPin, ShoppingBasket, Sparkles, SprayCan, Store, Truck } from 'lucide-react';

/**
 * Physical gifts from Giftnify's partner vendors (all of Nigeria): cakes,
 * perfume, hampers, gift cards and surprises. Used on the website's create
 * page and in the app. Framework-free; keep both copies identical:
 *   resources/js/Components/physical/PhysicalGiftPicker.tsx
 *   src/components/giftnify/physical/PhysicalGiftPicker.tsx
 */

export interface PhysicalProduct {
  id: number;
  name: string;
  description?: string | null;
  category: string;
  price: number;
  delivery_fee: number;
  total: number;
  images: string[];
  lead_days: number;
  states: string[];
  vendor: { name?: string | null; city?: string | null; state?: string | null };
}

export interface PhysicalCatalog {
  enabled: boolean;
  categories: { id: string; label: string }[];
  states: string[];
  has_products: boolean;
  products: PhysicalProduct[];
}

export interface PhysicalChoice {
  state: string;
  category: string | null;
  product: PhysicalProduct | null;
  addressBy: 'recipient' | 'sender';
  name: string;
  phone: string;
  address: string;
  city: string;
  notes: string;
  deliverOn: string;
}

export const emptyPhysical = (state = 'Lagos'): PhysicalChoice => ({
  state, category: null, product: null, addressBy: 'recipient', name: '', phone: '', address: '', city: '', notes: '', deliverOn: '',
});

export const naira = (n: number) => '₦' + Math.round(n).toLocaleString('en-NG');

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  cake: Cake, perfume: SprayCan, hamper: ShoppingBasket, giftcard: CreditCard, surprise: Sparkles,
};

const phoneOk = (p: string) => /^\+?[0-9][0-9\s-]{9,17}$/.test(p.trim());

/** What's still missing before the gift can be saved (null when ready). */
export function physicalError(c: PhysicalChoice): string | null {
  if (!c.product) return 'Choose a gift.';
  if (c.addressBy === 'sender') {
    if (c.address.trim().length < 8) return 'Enter the full delivery address.';
    if (!phoneOk(c.phone)) return 'Enter a phone number the rider can call.';
  }
  return null;
}

/** Adds the physical gift fields to the create-gift form. */
export function appendPhysical(form: FormData, c: PhysicalChoice) {
  if (!c.product) return;
  form.append('product_id', String(c.product.id));
  form.append('ship_state', c.state);
  form.append('address_by', c.addressBy);
  if (c.deliverOn) form.append('deliver_on', c.deliverOn);
  if (c.notes.trim()) form.append('ship_notes', c.notes.trim());
  if (c.addressBy === 'sender') {
    form.append('ship_address', c.address.trim());
    form.append('ship_phone', c.phone.trim());
    if (c.city.trim()) form.append('ship_city', c.city.trim());
    if (c.name.trim()) form.append('ship_name', c.name.trim());
  }
}

function earliest(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(0, days));
  return d.toISOString().slice(0, 10);
}

const field = 'w-full rounded-2xl border border-[#EADCE4] bg-white px-4 py-3 text-sm font-semibold text-[#22101D] outline-none transition placeholder:text-[#7B6674]/70 focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10';
const label = 'mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#7B6674]';

export function PhysicalGiftPicker({ value, onChange, loadCatalog, recipientName, vendorHref = '/vendor' }: {
  value: PhysicalChoice;
  onChange: (c: PhysicalChoice) => void;
  loadCatalog: (state: string, category: string | null) => Promise<PhysicalCatalog>;
  recipientName?: string;
  vendorHref?: string;
}) {
  const [catalog, setCatalog] = useState<PhysicalCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const them = (recipientName || '').trim().split(/\s+/)[0] || 'them';
  const set = (patch: Partial<PhysicalChoice>) => onChange({ ...value, ...patch });

  useEffect(() => {
    let live = true;
    setLoading(true); setFailed(false);
    loadCatalog(value.state, value.category)
      .then((c) => { if (!live) return; setCatalog(c); })
      .catch(() => live && setFailed(true))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.state, value.category]);

  // A picked gift that doesn't deliver to the new state is dropped.
  useEffect(() => {
    if (value.product && !value.product.states.includes(value.state)) set({ product: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.state]);

  const states = catalog?.states ?? ['Lagos'];
  const categories = catalog?.categories ?? [];
  const products = catalog?.products ?? [];
  const minDate = useMemo(() => earliest(value.product?.lead_days ?? 1), [value.product?.lead_days]);

  if (catalog && !catalog.enabled) {
    return <p className="rounded-2xl bg-[#FFF5FA] p-5 text-center text-sm font-semibold text-[#7B6674]">Physical gifts are paused for now. Send cash, and they can buy what they love.</p>;
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="block">
          <span className={label}>Deliver in</span>
          <span className="relative block">
            <MapPin className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#E5007D]" aria-hidden />
            <select value={value.state} onChange={(e) => set({ state: e.target.value })} className={`${field} appearance-none pl-10`} aria-label="State to deliver in">
              {states.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </span>
        </label>
        <p className="text-xs font-semibold text-[#7B6674] sm:pb-3.5">Delivered anywhere in Nigeria by our partner vendors.</p>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Gift type">
        {[{ id: null as string | null, label: 'All' }, ...categories].map((c) => {
          const Icon = c.id ? ICONS[c.id] : Store;
          const on = value.category === c.id;
          return (
            <button key={c.id ?? 'all'} type="button" role="tab" aria-selected={on} onClick={() => set({ category: c.id })}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-bold transition ${on ? 'border-[#E5007D] bg-[#FFF0F7] text-[#B4005E]' : 'border-[#EADCE4] bg-white text-[#22101D] hover:border-[#E5007D]/40'}`}>
              {Icon && <Icon className="size-4" />} {c.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-3xl bg-[#FFF0F7]" />)}
        </div>
      ) : failed ? (
        <p className="rounded-2xl bg-[#FFF5FA] p-5 text-center text-sm font-semibold text-[#7B6674]">Couldn't load gifts. Check your connection and try again.</p>
      ) : products.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#EADCE4] p-6 text-center">
          <Store className="mx-auto size-8 text-[#E5007D]" aria-hidden />
          <p className="mt-2 font-extrabold text-[#22101D]">{catalog?.has_products ? `No ${value.category ? categories.find((c) => c.id === value.category)?.label.toLowerCase() : 'gifts'} in ${value.state} yet` : 'Physical gifts are arriving soon'}</p>
          <p className="mt-1 text-sm text-[#7B6674]">{catalog?.has_products ? 'Try another type, or a nearby state.' : "We're signing up bakers, perfumers and gift shops across Nigeria."}</p>
          <a href={vendorHref} className="mt-3 inline-block text-sm font-bold text-[#E5007D] underline-offset-4 hover:underline">Sell your gifts on Giftnify</a>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {products.map((p) => {
            const on = value.product?.id === p.id;
            return (
              <button key={p.id} type="button" onClick={() => set({ product: on ? null : p, deliverOn: '' })} aria-pressed={on}
                className={`group relative overflow-hidden rounded-3xl border text-left transition ${on ? 'border-[#E5007D] ring-4 ring-[#E5007D]/15' : 'border-[#EADCE4] bg-white hover:-translate-y-0.5 hover:border-[#E5007D]/40'}`}>
                <span className="block aspect-square overflow-hidden bg-[#FFF0F7]">
                  {p.images[0] ? <img src={p.images[0]} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" /> : null}
                </span>
                {on && <span className="absolute right-2.5 top-2.5 grid size-8 place-items-center rounded-full bg-[#E5007D] text-white shadow"><Check className="size-4" aria-hidden /></span>}
                <span className="block p-3.5">
                  <span className="line-clamp-2 text-sm font-extrabold leading-snug text-[#22101D]">{p.name}</span>
                  <span className="mt-0.5 block truncate text-xs font-semibold text-[#7B6674]">{p.vendor.name}{p.vendor.city ? ` · ${p.vendor.city}` : ''}</span>
                  <span className="mt-2 block text-base font-black text-[#E5007D]">{naira(p.total)}</span>
                  <span className="block text-[11px] font-semibold text-[#7B6674]">{p.delivery_fee > 0 ? `incl. ${naira(p.delivery_fee)} delivery` : 'Free delivery'}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {value.product && (
        <div className="space-y-4 rounded-3xl border border-[#EADCE4] bg-white p-5">
          {value.product.description && <p className="text-sm text-[#7B6674]">{value.product.description}</p>}
          <div>
            <p className="flex items-center gap-2 font-extrabold text-[#22101D]"><Truck className="size-4 text-[#E5007D]" aria-hidden /> Delivery address</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Who gives the address">
              {([['recipient', `Ask ${them} after they open it`, 'Keeps the surprise. We ask where to deliver.'], ['sender', 'I know the address', 'It goes straight to the vendor.']] as const).map(([id, t, d]) => (
                <button key={id} type="button" role="radio" aria-checked={value.addressBy === id} onClick={() => set({ addressBy: id })}
                  className={`rounded-2xl border p-4 text-left transition ${value.addressBy === id ? 'border-[#E5007D] bg-[#FFF0F7]' : 'border-[#EADCE4] bg-white hover:border-[#E5007D]/40'}`}>
                  <span className="block text-sm font-extrabold text-[#22101D]">{t}</span>
                  <span className="mt-0.5 block text-xs text-[#7B6674]">{d}</span>
                </button>
              ))}
            </div>
          </div>
          {value.addressBy === 'sender' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="sm:col-span-2"><span className={label}>Street address</span>
                <input value={value.address} onChange={(e) => set({ address: e.target.value })} className={field} placeholder="House number, street, area" autoComplete="street-address" /></label>
              <label><span className={label}>City / area</span>
                <input value={value.city} onChange={(e) => set({ city: e.target.value })} className={field} placeholder="e.g. Lekki" /></label>
              <label><span className={label}>Phone for the rider</span>
                <input value={value.phone} onChange={(e) => set({ phone: e.target.value })} className={field} inputMode="tel" placeholder="0801 234 5678" /></label>
              <label className="sm:col-span-2"><span className={label}>Receiver's name (optional)</span>
                <input value={value.name} onChange={(e) => set({ name: e.target.value })} className={field} placeholder={recipientName || 'Full name'} /></label>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className={label}>Deliver on (optional)</span>
              <input type="date" min={minDate} value={value.deliverOn} onChange={(e) => set({ deliverOn: e.target.value })} className={field} /></label>
            <label><span className={label}>Note for the vendor (optional)</span>
              <input value={value.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={300} className={field} placeholder='e.g. Write "Happy 30th, Ada"' /></label>
          </div>
          <p className="text-xs text-[#7B6674]">{value.product.lead_days > 0 ? `Needs ${value.product.lead_days} day${value.product.lead_days === 1 ? '' : 's'} to prepare. ` : ''}If the vendor can't deliver, your money comes back to your Giftnify wallet.</p>
        </div>
      )}
    </div>
  );
}
