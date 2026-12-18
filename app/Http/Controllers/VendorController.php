<?php

namespace App\Http\Controllers;

use App\Models\GiftOrder;
use App\Models\Vendor;
use App\Models\VendorProduct;
use App\Services\PhysicalGifts;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Partner vendors: apply, list products, and handle orders at /vendor. */
class VendorController extends Controller
{
    public function index(Request $request): Response
    {
        $vendor = Vendor::where('user_id', $request->user()->id)->first();
        $data = [
            'vendor' => $vendor ? $this->vendorData($vendor) : null,
            'categories' => PhysicalGifts::meta()['categories'],
            'states' => PhysicalGifts::STATES,
            'commission' => PhysicalGifts::commission(),
            'orders' => [],
            'products' => [],
        ];
        if ($vendor) {
            $data['orders'] = $vendor->orders()->where('status', '!=', 'unpaid')->latest()->limit(100)->get()
                ->map(fn (GiftOrder $o) => PhysicalGifts::forVendor($o))->all();
            $data['products'] = $vendor->products()->where(fn ($q) => $q->where('status', '!=', 'rejected')->orWhere('active', true))->latest()->get()->map(fn (VendorProduct $p) => PhysicalGifts::productCard($p) + [
                'status' => $p->status, 'active' => $p->active, 'own_states' => $p->states,
            ])->all();
        }
        return Inertia::render('Vendor/Dashboard', $data);
    }

    /** Apply to sell (or update the business details). */
    public function save(Request $request)
    {
        $v = $request->validate([
            'business_name' => 'required|string|min:2|max:120',
            'contact_name' => 'nullable|string|max:120',
            'phone' => 'required|string|max:30',
            'email' => 'nullable|email|max:160',
            'state' => ['required', Rule::in(PhysicalGifts::STATES)],
            'city' => 'required|string|max:80',
            'address' => 'nullable|string|max:255',
            'categories' => 'required|array|min:1',
            'categories.*' => [Rule::in(array_keys(PhysicalGifts::CATEGORIES))],
            'states_served' => 'required|array|min:1',
            'states_served.*' => [Rule::in(PhysicalGifts::STATES)],
            'about' => 'nullable|string|max:600',
            'instagram' => 'nullable|string|max:120',
        ]);
        if (!PhysicalGifts::phoneOk($v['phone'])) return back()->withErrors(['phone' => 'Enter a valid phone number.']);

        $user = $request->user();
        $vendor = Vendor::where('user_id', $user->id)->first();
        $fields = collect($v)->map(fn ($x) => is_string($x) ? trim(strip_tags($x)) : $x)->all();
        if ($vendor) {
            $vendor->update($fields);
        } else {
            $vendor = Vendor::create($fields + [
                'user_id' => $user->id,
                'slug' => Str::slug($v['business_name']) . '-' . Str::lower(Str::random(5)),
                'email' => $v['email'] ?? $user->email,
                'status' => 'pending',
            ]);
            \App\Models\User::whereIn('role', ['admin', 'support'])->pluck('id')->each(fn ($id) =>
                \App\Services\Notify::send($id, 'vendor_apply', 'New vendor application', "{$vendor->business_name} ({$vendor->state}) wants to sell on Giftnify.", '/admin/vendors', 'gift'));
        }
        return back()->with('success', $vendor->wasRecentlyCreated ? "Thanks! We'll review your application shortly." : 'Saved.');
    }

    public function saveProduct(Request $request, ?int $id = null)
    {
        $vendor = $this->vendor($request);
        $v = $request->validate([
            'category' => ['required', Rule::in(array_keys(PhysicalGifts::CATEGORIES))],
            'name' => 'required|string|min:2|max:120',
            'description' => 'nullable|string|max:1000',
            'price' => 'required|numeric|min:500|max:10000000',
            'delivery_fee' => 'nullable|numeric|min:0|max:500000',
            'lead_days' => 'required|integer|min:0|max:30',
            'states' => 'nullable|array',
            'states.*' => [Rule::in($vendor->serves())],
            'active' => 'nullable|boolean',
            'images' => 'nullable|array|max:4',
            'images.*' => 'image|mimes:jpg,jpeg,png,webp|max:4096',
            'keep_images' => 'nullable|array',
            'keep_images.*' => 'string',
        ]);
        $product = $id ? $vendor->products()->findOrFail($id) : new VendorProduct(['vendor_id' => $vendor->id]);

        $kept = array_values(array_filter($product->images ?: [], fn ($p) => in_array(Storage::disk('public')->url($p), $v['keep_images'] ?? [], true)));
        foreach (array_diff($product->images ?: [], $kept) as $gone) Storage::disk('public')->delete($gone);
        foreach ($request->file('images', []) as $file) {
            if (count($kept) >= 4) break;
            $kept[] = $file->store('vendors/' . $vendor->id, 'public');
        }
        if (!$kept) return back()->withErrors(['images' => 'Add at least one photo of the gift.']);

        $priceChanged = $product->exists && ((float)$product->price !== (float)$v['price'] || $product->name !== $v['name']);
        $product->fill([
            'category' => $v['category'],
            'name' => trim(strip_tags($v['name'])),
            'description' => trim(strip_tags((string)($v['description'] ?? ''))) ?: null,
            'price' => $v['price'],
            'delivery_fee' => $v['delivery_fee'] ?? 0,
            'lead_days' => $v['lead_days'],
            'states' => !empty($v['states']) ? array_values($v['states']) : null,
            'active' => (bool)($v['active'] ?? true),
            'images' => $kept,
        ]);
        // New products, and renamed ones, are checked by Giftnify before they show.
        if (!$product->exists || ($priceChanged && $product->name !== $product->getOriginal('name'))) $product->status = 'pending';
        $product->save();
        return back()->with('success', $product->status === 'pending' ? 'Saved. It shows to senders once Giftnify approves it.' : 'Saved.');
    }

    public function deleteProduct(Request $request, int $id)
    {
        $product = $this->vendor($request)->products()->findOrFail($id);
        // Kept for past orders; just hidden.
        $product->update(['active' => false, 'status' => 'rejected']);
        return back()->with('success', 'Removed.');
    }

    public function order(Request $request, int $id)
    {
        $v = $request->validate(['action' => 'required|in:accept,decline,dispatch,deliver', 'reason' => 'nullable|string|max:200']);
        $vendor = $this->vendor($request);
        $order = $vendor->orders()->findOrFail($id);
        $error = PhysicalGifts::vendorAction($vendor, $order, $v['action'], $v['reason'] ?? null);
        return $error ? back()->withErrors(['order' => $error]) : back()->with('success', 'Updated.');
    }

    private function vendor(Request $request): Vendor
    {
        $vendor = Vendor::where('user_id', $request->user()->id)->first();
        abort_unless($vendor && $vendor->isApproved(), 403, 'Your vendor account is not active yet.');
        return $vendor;
    }

    private function vendorData(Vendor $v): array
    {
        return $v->only(['id', 'business_name', 'contact_name', 'phone', 'email', 'state', 'city', 'address', 'categories', 'states_served', 'about', 'instagram', 'status', 'admin_note']);
    }
}
