import React, { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { AppLayout } from '../../Layouts/AppLayout';
import { Cake, Check, CreditCard, ImagePlus, Loader2, MapPin, Package, Pencil, Phone, Plus, ShoppingBasket, Sparkles, SprayCan, Store, Trash2, Truck, Wallet, X } from 'lucide-react';
import { toast } from 'sonner';

const naira = (n: number) => '₦' + Math.round(Number(n) || 0).toLocaleString('en-NG');
const ICONS: Record<string, React.ComponentType<{ className?: string }>> = { cake: Cake, perfume: SprayCan, hamper: ShoppingBasket, giftcard: CreditCard, surprise: Sparkles };
const field = 'w-full rounded-2xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink outline-none transition focus:border-magenta focus:ring-4 focus:ring-magenta/10';
const label = 'mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-soft';
const card = 'rounded-[2rem] border border-line bg-white p-5 sm:p-7';

const opts = (onDone?: () => void) => ({
  preserveScroll: true,
  onSuccess: () => onDone?.(),
  onError: (e: Record<string, string>) => toast.error(Object.values(e)[0] || 'Check the form and try again.'),
});

export default function Dashboard({ vendor, categories, states, commission, orders, products }: any) {
  const approved = vendor?.status === 'approved';
  const [tab, setTab] = useState<'orders' | 'gifts' | 'details'>(approved ? 'orders' : 'details');
  const open = orders.filter((o: any) => ['awaiting_vendor', 'accepted', 'out_for_delivery'].includes(o.status)).length;

  return (
    <AppLayout>
      <Head title="Sell on Giftnify — Partner vendors" />
      <div className="mx-auto max-w-4xl space-y-6 pb-20">
        {!vendor ? (
          <section className="overflow-hidden rounded-[2rem] bg-gradient-plum p-7 text-white sm:p-10">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#FFC2DE]"><Store className="size-3.5" /> Partner vendors</p>
            <h1 className="mt-4 font-display text-4xl font-extrabold leading-tight sm:text-5xl">Your cakes, perfumes and hampers, inside Giftnify's mystery gifts.</h1>
            <p className="mt-3 max-w-xl text-white/75">People across Nigeria send surprise gifts on Giftnify. List what you make, deliver it, and get paid to your Giftnify wallet. We keep {commission}% per order.</p>
            <ul className="mt-6 grid gap-3 text-sm font-semibold sm:grid-cols-3">
              {[['Prepaid orders', 'Senders pay before you start.'], ['You choose where', 'Only states you deliver to.'], ['Paid after delivery', 'Straight to your wallet.']].map(([t, d]) => (
                <li key={t} className="rounded-2xl bg-white/[0.08] p-4 ring-1 ring-inset ring-white/10"><span className="block font-extrabold">{t}</span><span className="text-white/65">{d}</span></li>
              ))}
            </ul>
          </section>
        ) : (
          <section className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-magenta">Partner vendor</p>
              <h1 className="font-display text-3xl font-extrabold text-ink">{vendor.business_name}</h1>
            </div>
            <a href="/wallet" className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2.5 text-sm font-bold text-ink"><Wallet className="size-4 text-magenta" /> Earnings in my wallet</a>
          </section>
        )}

        {vendor && !approved && (
          <div className={`rounded-3xl p-5 text-sm font-semibold ${vendor.status === 'pending' ? 'bg-[#FFF7E5] text-[#7A5200]' : 'bg-[#FFECEC] text-[#9B1C1C]'}`}>
            {vendor.status === 'pending' ? "Thanks for applying! We're reviewing your business and will notify you here. You can still edit your details below."
              : vendor.status === 'suspended' ? `Your vendor account is paused.${vendor.admin_note ? ' ' + vendor.admin_note : ''} Contact support if you think this is a mistake.`
              : `We couldn't approve your application.${vendor.admin_note ? ' ' + vendor.admin_note : ''}`}
          </div>
        )}

        {approved && (
          <div className="flex gap-2 overflow-x-auto" role="tablist">
            {([['orders', Truck, `Orders${open ? ` (${open})` : ''}`], ['gifts', Package, 'My gifts'], ['details', Store, 'Business']] as const).map(([id, Icon, l]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition ${tab === id ? 'bg-ink text-white' : 'border border-line bg-white text-ink'}`}>
                <Icon className="size-4" /> {l}
              </button>
            ))}
          </div>
        )}

        {approved && tab === 'orders' && <Orders orders={orders} />}
        {approved && tab === 'gifts' && <Gifts products={products} categories={categories} serves={vendor.states_served || [vendor.state]} />}
        {(!approved || tab === 'details') && <Details vendor={vendor} categories={categories} states={states} />}
      </div>
    </AppLayout>
  );
}

function Orders({ orders }: { orders: any[] }) {
  const [busy, setBusy] = useState<number | null>(null);
  const act = (o: any, action: string) => {
    let reason: string | null = null;
    if (action === 'decline') {
      reason = window.prompt('Why can’t you take this order? The sender is refunded.');
      if (reason === null) return;
    }
    setBusy(o.id);
    router.post(`/vendor/orders/${o.id}`, { action, reason }, { ...opts(() => toast.success('Updated')), onFinish: () => setBusy(null) });
  };
  if (orders.length === 0) {
    return <div className={`${card} text-center`}><Truck className="mx-auto size-8 text-magenta" /><p className="mt-2 font-extrabold text-ink">No orders yet</p><p className="text-sm text-ink-soft">When someone sends one of your gifts, it shows here and in your notifications.</p></div>;
  }
  return (
    <div className="grid gap-3">
      {orders.map((o) => (
        <article key={o.id} className={card}>
          <div className="flex gap-4">
            {o.image && <img src={o.image} alt="" className="size-20 shrink-0 rounded-2xl object-cover" />}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold text-ink">{o.product} <span className="font-mono text-xs text-ink-soft">#{o.ref}</span></p>
                <span className="rounded-full bg-petal px-3 py-1 text-xs font-bold text-magenta-deep">{o.status_label}</span>
              </div>
              <p className="mt-1 text-sm text-ink-soft">You get <b className="text-ink">{naira(o.payout)}</b> · {o.deliver_on ? `deliver on ${new Date(o.deliver_on + 'T12:00').toDateString()}` : 'deliver as soon as you can'}</p>
              {o.address ? (
                <div className="mt-3 space-y-1 rounded-2xl bg-[#FFF5FA] p-3 text-sm text-ink">
                  <p className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-magenta" /> {o.deliver_to ? <b>{o.deliver_to}: </b> : null}{o.address}{o.city ? `, ${o.city}` : ''}, {o.state}</p>
                  <p className="flex items-center gap-2"><Phone className="size-4 text-magenta" /> <a href={`tel:${o.phone}`} className="font-bold underline-offset-2 hover:underline">{o.phone}</a></p>
                </div>
              ) : o.status === 'awaiting_address' ? (
                <p className="mt-3 rounded-2xl bg-[#FFF7E5] p-3 text-sm font-semibold text-[#7A5200]">It's a surprise. We'll send the address in {o.state} once the receiver opens it. Get ready.</p>
              ) : null}
              {o.notes && <p className="mt-2 text-sm text-ink"><b>Note:</b> {o.notes}</p>}
              {o.cancel_reason && <p className="mt-2 text-sm text-ink-soft">{o.cancel_reason}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {o.status === 'awaiting_vendor' && <button disabled={busy === o.id} onClick={() => act(o, 'accept')} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-extrabold text-white shadow-glow"><Check className="size-4" /> Accept order</button>}
                {o.status === 'accepted' && <button disabled={busy === o.id} onClick={() => act(o, 'dispatch')} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-extrabold text-white shadow-glow"><Truck className="size-4" /> Out for delivery</button>}
                {['accepted', 'out_for_delivery'].includes(o.status) && <button disabled={busy === o.id} onClick={() => act(o, 'deliver')} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-5 py-2.5 text-sm font-extrabold text-ink"><Check className="size-4 text-mint" /> Delivered</button>}
                {['awaiting_address', 'awaiting_vendor', 'accepted'].includes(o.status) && <button disabled={busy === o.id} onClick={() => act(o, 'decline')} className="rounded-full px-4 py-2.5 text-sm font-bold text-ink-soft hover:text-ink">Can't do it</button>}
                {busy === o.id && <Loader2 className="size-5 animate-spin self-center text-magenta" />}
              </div>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

const blank = { id: null as number | null, category: 'cake', name: '', description: '', price: '', delivery_fee: '', lead_days: 1, states: [] as string[], active: true, keep: [] as string[] };

function Gifts({ products, categories, serves }: { products: any[]; categories: any[]; serves: string[] }) {
  const [form, setForm] = useState<typeof blank | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  const edit = (p: any) => { setFiles([]); setForm({ id: p.id, category: p.category, name: p.name, description: p.description || '', price: String(p.price), delivery_fee: String(p.delivery_fee), lead_days: p.lead_days, states: p.own_states || [], active: p.active, keep: p.images }); };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    router.post(form.id ? `/vendor/products/${form.id}` : '/vendor/products', {
      category: form.category, name: form.name, description: form.description, price: form.price, delivery_fee: form.delivery_fee || 0,
      lead_days: form.lead_days, states: form.states, active: form.active ? 1 : 0, keep_images: form.keep, images: files,
    }, { ...opts(() => { setForm(null); setFiles([]); }), forceFormData: true, onFinish: () => setSaving(false) });
  };

  if (form) {
    const imgs = form.keep.length + files.length;
    return (
      <form onSubmit={save} className={`${card} space-y-4`}>
        <div className="flex items-center justify-between"><h2 className="font-display text-xl font-extrabold text-ink">{form.id ? 'Edit gift' : 'Add a gift'}</h2>
          <button type="button" onClick={() => setForm(null)} className="grid size-9 place-items-center rounded-full border border-line" aria-label="Close"><X className="size-4" /></button></div>
        <div className="flex flex-wrap gap-2">
          {categories.map((c: any) => { const Icon = ICONS[c.id]; return (
            <button key={c.id} type="button" onClick={() => setForm({ ...form, category: c.id })} className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-bold ${form.category === c.id ? 'border-magenta bg-petal text-magenta-deep' : 'border-line bg-white text-ink'}`}>{Icon && <Icon className="size-4" />} {c.label}</button>
          ); })}
        </div>
        <label className="block"><span className={label}>Name</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} placeholder="e.g. Red velvet cake, 8 inch" /></label>
        <label className="block"><span className={label}>What's included</span><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} maxLength={1000} className={field} placeholder="Size, flavours, what's in the box…" /></label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label><span className={label}>Price (₦)</span><input required type="number" min={500} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className={field} /></label>
          <label><span className={label}>Delivery fee (₦)</span><input type="number" min={0} value={form.delivery_fee} onChange={(e) => setForm({ ...form, delivery_fee: e.target.value })} className={field} placeholder="0" /></label>
          <label><span className={label}>Days to prepare</span><input required type="number" min={0} max={30} value={form.lead_days} onChange={(e) => setForm({ ...form, lead_days: Number(e.target.value) })} className={field} /></label>
        </div>
        {serves.length > 1 && (
          <div><span className={label}>Deliver this gift to (leave empty for all your states)</span>
            <div className="flex flex-wrap gap-2">{serves.map((s) => { const on = form.states.includes(s); return (
              <button key={s} type="button" onClick={() => setForm({ ...form, states: on ? form.states.filter((x) => x !== s) : [...form.states, s] })} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${on ? 'border-magenta bg-petal text-magenta-deep' : 'border-line text-ink'}`}>{s}</button>
            ); })}</div></div>
        )}
        <div><span className={label}>Photos (up to 4)</span>
          <div className="flex flex-wrap gap-2">
            {form.keep.map((u) => <span key={u} className="relative"><img src={u} alt="" className="size-20 rounded-2xl object-cover" /><button type="button" onClick={() => setForm({ ...form, keep: form.keep.filter((x) => x !== u) })} className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink text-white" aria-label="Remove photo"><X className="size-3" /></button></span>)}
            {files.map((f, i) => <span key={i} className="relative"><img src={URL.createObjectURL(f)} alt="" className="size-20 rounded-2xl object-cover" /><button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink text-white" aria-label="Remove photo"><X className="size-3" /></button></span>)}
            {imgs < 4 && <label className="grid size-20 cursor-pointer place-items-center rounded-2xl border border-dashed border-line text-ink-soft hover:border-magenta"><ImagePlus className="size-6" /><input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => setFiles([...files, ...Array.from(e.target.files || [])].slice(0, 4 - form.keep.length))} /></label>}
          </div></div>
        <label className="flex items-center gap-2 text-sm font-semibold text-ink"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="size-4 accent-[#E5007D]" /> Available to send</label>
        <button disabled={saving} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-primary font-extrabold text-white shadow-glow disabled:opacity-60">{saving && <Loader2 className="size-4 animate-spin" />} Save gift</button>
        <p className="text-center text-xs text-ink-soft">New gifts show to senders once Giftnify approves them.</p>
      </form>
    );
  }

  return (
    <div className="space-y-3">
      <button onClick={() => { setFiles([]); setForm({ ...blank }); }} className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-3 text-sm font-extrabold text-white shadow-glow"><Plus className="size-4" /> Add a gift</button>
      {products.length === 0 ? <p className={`${card} text-center text-sm text-ink-soft`}>Add your first gift: a clear photo, what's included, and the price.</p> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {products.map((p) => (
            <article key={p.id} className="overflow-hidden rounded-[1.75rem] border border-line bg-white">
              {p.images[0] && <img src={p.images[0]} alt="" className="aspect-[4/3] w-full object-cover" />}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-extrabold text-ink">{p.name}</p>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${p.status === 'approved' ? (p.active ? 'bg-[#E7F8F1] text-mint' : 'bg-petal text-ink-soft') : p.status === 'pending' ? 'bg-[#FFF7E5] text-[#7A5200]' : 'bg-[#FFECEC] text-[#9B1C1C]'}`}>{p.status === 'approved' ? (p.active ? 'Live' : 'Hidden') : p.status === 'pending' ? 'In review' : 'Not approved'}</span>
                </div>
                <p className="text-sm text-ink-soft">{naira(p.price)} + {naira(p.delivery_fee)} delivery</p>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => edit(p)} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-xs font-bold text-ink"><Pencil className="size-3.5" /> Edit</button>
                  <button onClick={() => { if (window.confirm(`Remove ${p.name}?`)) router.delete(`/vendor/products/${p.id}`, opts(() => toast.success('Removed'))); }} className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-ink-soft hover:text-ink"><Trash2 className="size-3.5" /> Remove</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function Details({ vendor, categories, states }: any) {
  const { auth } = usePage().props as any;
  const [f, setF] = useState({
    business_name: vendor?.business_name ?? '', contact_name: vendor?.contact_name ?? auth?.user?.name ?? '', phone: vendor?.phone ?? '',
    email: vendor?.email ?? auth?.user?.email ?? '', state: vendor?.state ?? 'Lagos', city: vendor?.city ?? '', address: vendor?.address ?? '',
    categories: (vendor?.categories ?? []) as string[], states_served: (vendor?.states_served ?? []) as string[], about: vendor?.about ?? '', instagram: vendor?.instagram ?? '',
  });
  const [saving, setSaving] = useState(false);
  const toggle = (k: 'categories' | 'states_served', v: string) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = { ...f, states_served: f.states_served.length ? f.states_served : [f.state] };
    setSaving(true);
    router.post('/vendor', data, { ...opts(), onFinish: () => setSaving(false) });
  };
  return (
    <form onSubmit={submit} className={`${card} space-y-4`}>
      <h2 className="font-display text-xl font-extrabold text-ink">{vendor ? 'Business details' : 'Apply to sell on Giftnify'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className={label}>Business name</span><input required value={f.business_name} onChange={(e) => setF({ ...f, business_name: e.target.value })} className={field} /></label>
        <label><span className={label}>Your name</span><input value={f.contact_name} onChange={(e) => setF({ ...f, contact_name: e.target.value })} className={field} /></label>
        <label><span className={label}>Phone / WhatsApp</span><input required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={field} inputMode="tel" /></label>
        <label><span className={label}>Email</span><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={field} /></label>
        <label><span className={label}>State</span><select value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} className={field}>{states.map((s: string) => <option key={s}>{s}</option>)}</select></label>
        <label><span className={label}>City / area</span><input required value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} className={field} /></label>
        <label className="sm:col-span-2"><span className={label}>Shop address (optional)</span><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} className={field} /></label>
      </div>
      <div><span className={label}>What you sell</span>
        <div className="flex flex-wrap gap-2">{categories.map((c: any) => { const Icon = ICONS[c.id]; const on = f.categories.includes(c.id); return (
          <button key={c.id} type="button" onClick={() => toggle('categories', c.id)} className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-bold ${on ? 'border-magenta bg-petal text-magenta-deep' : 'border-line bg-white text-ink'}`}>{Icon && <Icon className="size-4" />} {c.label}</button>
        ); })}</div></div>
      <div><span className={label}>States you deliver to</span>
        <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">{states.map((s: string) => { const on = f.states_served.includes(s) || (!f.states_served.length && s === f.state); return (
          <button key={s} type="button" onClick={() => toggle('states_served', s)} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${on ? 'border-magenta bg-petal text-magenta-deep' : 'border-line text-ink'}`}>{s}</button>
        ); })}</div></div>
      <label className="block"><span className={label}>About your business</span><textarea value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} rows={3} maxLength={600} className={field} placeholder="What you make, how long you've been doing it…" /></label>
      <label className="block"><span className={label}>Instagram (optional)</span><input value={f.instagram} onChange={(e) => setF({ ...f, instagram: e.target.value })} className={field} placeholder="@yourshop" /></label>
      <button disabled={saving || !f.categories.length} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-primary font-extrabold text-white shadow-glow disabled:opacity-60">{saving && <Loader2 className="size-4 animate-spin" />} {vendor ? 'Save details' : 'Send application'}</button>
    </form>
  );
}
