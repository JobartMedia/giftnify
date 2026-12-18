import React, { useMemo, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { AdminLayout } from '../../Layouts/AdminLayout';
import { Check, Package, Percent, Store, Truck, X } from 'lucide-react';
import { toast } from 'sonner';

const naira = (n: number) => '₦' + Math.round(Number(n) || 0).toLocaleString('en-NG');
const pill = (status: string) => ({
  approved: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  completed: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  delivered: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20',
  pending: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
  awaiting_address: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
  awaiting_vendor: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
  accepted: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
  out_for_delivery: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
}[status] ?? 'bg-red-500/10 text-red-400 border-red-500/20');

function Pill({ s, label }: { s: string; label?: string }) {
  return <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${pill(s)}`}>{label ?? s.replace(/_/g, ' ')}</span>;
}

const done = (msg = 'Updated') => ({
  preserveScroll: true,
  onSuccess: () => toast.success(msg),
  onError: (e: Record<string, string>) => toast.error(Object.values(e)[0] || 'Could not update.'),
});

export default function Vendors({ vendors, products, orders, settings }: any) {
  const [tab, setTab] = useState<'vendors' | 'products' | 'orders'>('vendors');
  const [commission, setCommission] = useState<number>(settings.commission);
  const [enabled, setEnabled] = useState<boolean>(settings.enabled);
  const pendingVendors = vendors.filter((v: any) => v.status === 'pending').length;
  const pendingProducts = products.filter((p: any) => p.status === 'pending').length;
  const openOrders = orders.filter((o: any) => !['completed', 'cancelled'].includes(o.status)).length;
  const vendorName = useMemo(() => Object.fromEntries(vendors.map((v: any) => [v.id, v.business_name])), [vendors]);

  const setVendor = (id: number, status: string) => {
    const note = status === 'approved' ? null : window.prompt('Note to the vendor (optional)') ?? null;
    router.post(`/admin/vendors/${id}`, { status, note }, done());
  };
  const orderAction = (id: number, action: 'cancel' | 'complete') => {
    if (action === 'cancel') {
      const reason = window.prompt('Why is it cancelled? The sender sees this, and gets a refund to their wallet.');
      if (reason === null) return;
      router.post(`/admin/vendors/orders/${id}`, { action, reason }, done('Cancelled and refunded'));
    } else router.post(`/admin/vendors/orders/${id}`, { action }, done('Completed, vendor paid'));
  };

  return (
    <AdminLayout>
      <Head title="Vendors & physical gifts" />
      <div className="space-y-6 pb-16">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-white">Vendors & physical gifts</h1>
          <p className="text-xs text-white/60">Approve partner vendors and their gifts, and keep an eye on deliveries across Nigeria.</p>
        </div>

        <form className="glass-panel-elevated flex flex-wrap items-end gap-4 rounded-3xl p-5"
          onSubmit={(e) => { e.preventDefault(); router.post('/admin/vendors/settings', { commission, enabled }, done('Saved')); }}>
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-white/50">Giftnify commission</span>
            <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3">
              <input type="number" min={0} max={50} step={0.5} value={commission} onChange={(e) => setCommission(Number(e.target.value))} className="w-20 bg-transparent py-2 text-sm font-bold text-white outline-none" />
              <Percent className="size-4 text-white/40" />
            </span>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm font-semibold text-white/80">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-pink-500" /> Physical gifts on
          </label>
          <button className="rounded-2xl bg-gradient-button px-5 py-2.5 text-xs font-bold text-white">Save</button>
          <p className="basis-full text-[11px] text-white/45">Vendors get the gift price + delivery fee minus this %, in their Giftnify wallet, once the receiver confirms delivery (or 3 days after "delivered").</p>
        </form>

        <div className="flex gap-2">
          {([['vendors', Store, `Vendors${pendingVendors ? ` · ${pendingVendors} new` : ''}`], ['products', Package, `Gifts${pendingProducts ? ` · ${pendingProducts} to review` : ''}`], ['orders', Truck, `Orders${openOrders ? ` · ${openOrders} open` : ''}`]] as const).map(([id, Icon, label]) => (
            <button key={id} type="button" onClick={() => setTab(id)} className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${tab === id ? 'bg-white text-black' : 'bg-white/5 text-white/70 hover:bg-white/10'}`}>
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>

        {tab === 'vendors' && (
          <div className="grid gap-3">
            {vendors.length === 0 && <p className="rounded-3xl bg-white/5 p-8 text-center text-sm text-white/50">No vendor applications yet. Vendors apply at giftnify.app/vendor.</p>}
            {vendors.map((v: any) => (
              <div key={v.id} className="glass-panel-elevated rounded-3xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-base font-extrabold text-white">{v.business_name} <Pill s={v.status} /></p>
                    <p className="text-xs text-white/60">{v.contact_name ? `${v.contact_name} · ` : ''}{v.phone}{v.email ? ` · ${v.email}` : ''}{v.instagram ? ` · IG ${v.instagram}` : ''}</p>
                    <p className="mt-1 text-xs text-white/60">{v.city}, {v.state}{v.address ? ` · ${v.address}` : ''}</p>
                    <p className="mt-1 text-xs text-white/50">Sells: {(v.categories || []).join(', ')} · Delivers to: {(v.states_served || []).join(', ')} · {v.products_count} gifts</p>
                    {v.about && <p className="mt-2 max-w-2xl text-xs text-white/70">{v.about}</p>}
                    {v.admin_note && <p className="mt-1 text-[11px] text-amber-300/80">Note: {v.admin_note}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {v.status !== 'approved' && <button onClick={() => setVendor(v.id, 'approved')} className="flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300"><Check className="size-3.5" /> Approve</button>}
                    {v.status === 'approved' && <button onClick={() => setVendor(v.id, 'suspended')} className="rounded-xl bg-white/5 px-3 py-2 text-xs font-bold text-white/70">Suspend</button>}
                    {v.status === 'pending' && <button onClick={() => setVendor(v.id, 'rejected')} className="flex items-center gap-1 rounded-xl bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300"><X className="size-3.5" /> Reject</button>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'products' && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {products.length === 0 && <p className="rounded-3xl bg-white/5 p-8 text-center text-sm text-white/50 sm:col-span-2 lg:col-span-3">No gifts listed yet.</p>}
            {products.map((p: any) => (
              <div key={p.id} className="glass-panel-elevated overflow-hidden rounded-3xl">
                {p.images?.[0] && <img src={p.images[0]} alt="" className="aspect-[4/3] w-full object-cover" />}
                <div className="space-y-1 p-4">
                  <p className="text-sm font-extrabold text-white">{p.name} <Pill s={p.status} /></p>
                  <p className="text-xs text-white/60">{vendorName[p.vendor_id] ?? p.vendor?.name} · {p.category} · {p.active ? 'on' : 'hidden'}</p>
                  <p className="text-xs text-white/80">{naira(p.price)} + {naira(p.delivery_fee)} delivery · {p.lead_days}d prep</p>
                  {p.description && <p className="line-clamp-3 text-xs text-white/50">{p.description}</p>}
                  <div className="flex gap-2 pt-2">
                    {p.status !== 'approved' && <button onClick={() => router.post(`/admin/vendors/products/${p.id}`, { status: 'approved' }, done('Approved'))} className="rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300">Approve</button>}
                    {p.status !== 'rejected' && <button onClick={() => router.post(`/admin/vendors/products/${p.id}`, { status: 'rejected' }, done('Rejected'))} className="rounded-xl bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-300">Reject</button>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'orders' && (
          <div className="glass-panel-elevated overflow-x-auto rounded-3xl p-5">
            <table className="w-full text-left text-xs">
              <thead className="text-white/45"><tr>
                <th className="pb-3">Ref</th><th className="pb-3">Gift</th><th className="pb-3">Vendor</th><th className="pb-3">From → To</th><th className="pb-3">Where / when</th><th className="pb-3">Money</th><th className="pb-3">Status</th><th />
              </tr></thead>
              <tbody className="divide-y divide-white/5">
                {orders.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-white/40">No paid orders yet.</td></tr>}
                {orders.map((o: any) => (
                  <tr key={o.id} className="align-top">
                    <td className="py-3 font-mono font-bold text-white/80">{o.ref}</td>
                    <td className="py-3 font-bold text-white">{o.product}</td>
                    <td className="py-3 text-white/70">{o.vendor}</td>
                    <td className="py-3 text-white/70">{o.sender} → {o.recipient}</td>
                    <td className="py-3 text-white/60">{o.city ? `${o.city}, ` : ''}{o.state}{o.deliver_on ? ` · ${o.deliver_on}` : ''}</td>
                    <td className="py-3 text-white/70">{naira(o.price + o.delivery_fee)}<br /><span className="text-white/40">vendor {naira(o.payout)} · us {naira(o.commission)}</span></td>
                    <td className="py-3"><Pill s={o.status} label={o.status_label} />{o.cancel_reason && <p className="mt-1 max-w-[160px] text-[10px] text-white/40">{o.cancel_reason}</p>}</td>
                    <td className="py-3 text-right">
                      {!['completed', 'cancelled'].includes(o.status) && (
                        <div className="flex justify-end gap-1.5">
                          {['accepted', 'out_for_delivery', 'delivered'].includes(o.status) && <button onClick={() => orderAction(o.id, 'complete')} className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-bold text-emerald-300">Complete</button>}
                          <button onClick={() => orderAction(o.id, 'cancel')} className="rounded-lg bg-red-500/10 px-2.5 py-1 font-bold text-red-300">Cancel + refund</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
