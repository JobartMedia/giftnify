<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CmsSetting;
use App\Models\GiftOrder;
use App\Models\Vendor;
use App\Models\VendorProduct;
use App\Services\PhysicalGifts;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Admin → Vendors: approve partners and their products, watch physical orders. */
class VendorsController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Admin/Vendors', [
            'vendors' => Vendor::withCount('products')->latest()->get()->map(fn (Vendor $v) => $v->only([
                'id', 'business_name', 'contact_name', 'phone', 'email', 'state', 'city', 'address', 'categories', 'states_served', 'about', 'instagram', 'status', 'admin_note',
            ]) + ['products_count' => $v->products_count, 'created_at' => $v->created_at?->toISOString()]),
            'products' => VendorProduct::with('vendor')->latest()->limit(300)->get()->map(fn (VendorProduct $p) => PhysicalGifts::productCard($p) + [
                'status' => $p->status, 'active' => $p->active, 'vendor_id' => $p->vendor_id,
            ]),
            'orders' => GiftOrder::with('vendor', 'gift')->where('status', '!=', 'unpaid')->latest()->limit(200)->get()->map(fn (GiftOrder $o) => PhysicalGifts::forVendor($o) + [
                'vendor' => $o->vendor?->business_name,
                'sender' => $o->gift?->sender_name,
                'recipient' => $o->gift?->recipient_name,
                'commission' => (float)$o->commission,
            ]),
            'settings' => ['commission' => PhysicalGifts::commission(), 'enabled' => PhysicalGifts::enabled()],
        ]);
    }

    public function settings(Request $request)
    {
        $v = $request->validate(['commission' => 'required|numeric|min:0|max:50', 'enabled' => 'required|boolean']);
        CmsSetting::updateOrCreate(['key' => 'physical_commission'], ['value' => (float)$v['commission']]);
        CmsSetting::updateOrCreate(['key' => 'physical_enabled'], ['value' => (bool)$v['enabled']]);
        return back()->with('success', 'Saved.');
    }

    public function vendor(Request $request, int $id)
    {
        $v = $request->validate(['status' => 'required|in:approved,suspended,rejected,pending', 'note' => 'nullable|string|max:300']);
        $vendor = Vendor::findOrFail($id);
        $vendor->update(['status' => $v['status'], 'admin_note' => $v['note'] ?? $vendor->admin_note, 'approved_at' => $v['status'] === 'approved' ? ($vendor->approved_at ?? now()) : $vendor->approved_at]);
        $msg = ['approved' => ['You’re a Giftnify partner 🎉', 'Add your gifts so senders can pick them.'],
            'suspended' => ['Your vendor account is paused', $v['note'] ?? 'Contact Giftnify support for details.'],
            'rejected' => ['Vendor application update', $v['note'] ?? "We can't take your application right now."]][$v['status']] ?? null;
        if ($msg) \App\Services\Notify::send($vendor->user_id, 'vendor', $msg[0], $msg[1], '/vendor', 'gift');
        return back()->with('success', 'Updated.');
    }

    public function product(Request $request, int $id)
    {
        $v = $request->validate(['status' => 'required|in:approved,rejected,pending']);
        $p = VendorProduct::with('vendor')->findOrFail($id);
        $p->update(['status' => $v['status']]);
        if ($v['status'] !== 'pending') {
            \App\Services\Notify::send($p->vendor->user_id, 'vendor', $v['status'] === 'approved' ? "{$p->name} is live" : "{$p->name} wasn't approved",
                $v['status'] === 'approved' ? 'Senders can now pick it.' : 'Edit it and save again for another review.', '/vendor', 'gift');
        }
        return back()->with('success', 'Updated.');
    }

    public function order(Request $request, int $id)
    {
        $v = $request->validate(['action' => 'required|in:cancel,complete', 'reason' => 'nullable|string|max:200']);
        $order = GiftOrder::findOrFail($id);
        $error = $v['action'] === 'cancel'
            ? PhysicalGifts::cancel($order, $v['reason'] ?: 'Cancelled by Giftnify.')
            : PhysicalGifts::complete($order, 'admin');
        if (!$error) \App\Models\AuditLog::record("physical_order_{$v['action']}", (string)$order->id, ['reason' => $v['reason'] ?? null], $request->user()->id);
        return $error ? back()->withErrors(['order' => $error]) : back()->with('success', 'Updated.');
    }
}
