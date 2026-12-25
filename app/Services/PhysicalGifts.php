<?php

namespace App\Services;

use App\Models\CmsSetting;
use App\Models\Gift;
use App\Models\GiftOrder;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorProduct;
use Illuminate\Support\Facades\DB;

/**
 * Physical gifts from partner vendors, anywhere in Nigeria.
 *
 * The sender picks a product (cake, perfume, hamper, gift card, surprise) and
 * pays product + delivery in naira. Either the sender gives the address, or
 * the receiver is asked "Where should we deliver?" after the reveal, which
 * keeps the surprise. The vendor accepts, dispatches and marks it delivered;
 * once the receiver confirms (or 3 days pass) the vendor's share lands in
 * their Giftnify wallet, minus Giftnify's commission. A declined or cancelled
 * order goes back to the sender's wallet.
 */
class PhysicalGifts
{
    public const CATEGORIES = [
        'cake' => 'Cakes',
        'perfume' => 'Perfume',
        'hamper' => 'Hampers',
        'giftcard' => 'Gift cards',
        'surprise' => 'Surprises',
    ];

    public const STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta',
        'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara',
        'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];

    public const STATUS_LABELS = [
        'unpaid' => 'Waiting for payment',
        'awaiting_address' => 'Waiting for the delivery address',
        'awaiting_vendor' => 'Sent to the vendor',
        'accepted' => 'Being prepared',
        'out_for_delivery' => 'Out for delivery',
        'delivered' => 'Delivered',
        'completed' => 'Delivered',
        'cancelled' => 'Cancelled',
    ];

    /** Days after "delivered" before the vendor is paid without the receiver's confirmation. */
    public const AUTO_COMPLETE_DAYS = 3;

    /** Giftnify's cut of each order, in percent (Admin → Vendors). */
    public static function commission(): float
    {
        return max(0, min(50, (float)CmsSetting::get('physical_commission', 10)));
    }

    public static function enabled(): bool
    {
        return (bool)CmsSetting::get('physical_enabled', true);
    }

    /** Products a sender can pick for someone in $state. */
    public static function catalog(?string $state = null, ?string $category = null, int $limit = 60): array
    {
        $q = VendorProduct::query()->with('vendor')
            ->where('status', 'approved')->where('active', true)
            ->whereHas('vendor', fn ($v) => $v->where('status', 'approved'));
        if ($category && isset(self::CATEGORIES[$category])) $q->where('category', $category);

        return $q->orderBy('price')->limit(400)->get()
            ->filter(fn (VendorProduct $p) => !$state || in_array($state, $p->deliversTo(), true))
            ->take($limit)
            ->map(fn (VendorProduct $p) => self::productCard($p))
            ->values()->all();
    }

    public static function productCard(VendorProduct $p): array
    {
        return [
            'id' => $p->id,
            'name' => $p->name,
            'description' => $p->description,
            'category' => $p->category,
            'price' => (float)$p->price,
            'delivery_fee' => (float)$p->delivery_fee,
            'total' => $p->total(),
            'images' => $p->imageUrls(),
            'lead_days' => (int)$p->lead_days,
            'states' => $p->deliversTo(),
            'vendor' => ['name' => $p->vendor?->business_name, 'city' => $p->vendor?->city, 'state' => $p->vendor?->state],
        ];
    }

    /** The categories, states and whether any product exists yet (for the create page). */
    public static function meta(): array
    {
        return [
            'enabled' => self::enabled(),
            'categories' => collect(self::CATEGORIES)->map(fn ($label, $id) => ['id' => $id, 'label' => $label])->values()->all(),
            'states' => self::STATES,
            'has_products' => VendorProduct::where('status', 'approved')->where('active', true)
                ->whereHas('vendor', fn ($v) => $v->where('status', 'approved'))->exists(),
        ];
    }

    public const SHIPPING_RULES = [
        'product_id' => 'nullable|integer',
        'address_by' => 'nullable|in:sender,recipient',
        'ship_state' => 'nullable|string|max:40',
        'ship_city' => 'nullable|string|max:80',
        'ship_address' => 'nullable|string|max:300',
        'ship_phone' => 'nullable|string|max:30',
        'ship_name' => 'nullable|string|max:120',
        'ship_notes' => 'nullable|string|max:300',
        'deliver_on' => 'nullable|date',
    ];

    /**
     * Checks a physical gift choice before the gift is saved.
     * @return array{0: ?VendorProduct, 1: ?string} [product, error]
     */
    public static function check(array $v): array
    {
        if (empty($v['product_id'])) return [null, null];
        if (!self::enabled()) return [null, 'Physical gifts are paused right now.'];
        $p = VendorProduct::with('vendor')->find($v['product_id']);
        if (!$p || $p->status !== 'approved' || !$p->active || !$p->vendor?->isApproved()) {
            return [null, "That gift isn't available any more. Pick another one."];
        }
        $state = (string)($v['ship_state'] ?? '');
        if (!in_array($state, self::STATES, true)) return [null, 'Choose the state it should be delivered to.'];
        if (!in_array($state, $p->deliversTo(), true)) return [null, "{$p->vendor->business_name} doesn't deliver to {$state}. Pick another gift."];
        if (($v['address_by'] ?? 'recipient') === 'sender') {
            if (mb_strlen(trim((string)($v['ship_address'] ?? ''))) < 8) return [null, 'Enter the full delivery address.'];
            if (!self::phoneOk($v['ship_phone'] ?? '')) return [null, "Enter a phone number the rider can call."];
        }
        if (!empty($v['deliver_on'])) {
            $d = \Illuminate\Support\Carbon::parse($v['deliver_on'])->startOfDay();
            if ($d->lt(now('Africa/Lagos')->startOfDay()->addDays($p->lead_days))) {
                return [null, "{$p->name} needs at least {$p->lead_days} day" . ($p->lead_days === 1 ? '' : 's') . ' to prepare. Pick a later date.'];
            }
            if ($d->gt(now()->addMonths(6))) return [null, 'Pick a delivery date within 6 months.'];
        }
        return [$p, null];
    }

    public static function phoneOk(?string $phone): bool
    {
        return (bool)preg_match('/^\+?[0-9][0-9\s\-]{9,17}$/', trim((string)$phone));
    }

    /** Creates the (unpaid) order for a gift that was just saved. */
    public static function attach(Gift $gift, VendorProduct $p, array $v): GiftOrder
    {
        $bySender = ($v['address_by'] ?? 'recipient') === 'sender';
        [$commission, $payout] = self::split($p->total());
        return GiftOrder::create([
            'gift_token' => $gift->token,
            'vendor_id' => $p->vendor_id,
            'product_id' => $p->id,
            'product_name' => $p->name,
            'product_image' => $p->imageUrls()[0] ?? null,
            'category' => $p->category,
            'price' => $p->price,
            'delivery_fee' => $p->delivery_fee,
            'commission' => $commission,
            'vendor_payout' => $payout,
            'address_by' => $bySender ? 'sender' : 'recipient',
            'state' => $v['ship_state'],
            'city' => $bySender ? (trim((string)($v['ship_city'] ?? '')) ?: null) : null,
            'address' => $bySender ? trim(strip_tags((string)$v['ship_address'])) : null,
            'phone' => $bySender ? trim((string)$v['ship_phone']) : null,
            'deliver_to' => $bySender ? (trim(strip_tags((string)($v['ship_name'] ?? ''))) ?: $gift->recipient_name) : null,
            'notes' => trim(strip_tags((string)($v['ship_notes'] ?? ''))) ?: null,
            'deliver_on' => !empty($v['deliver_on']) ? $v['deliver_on'] : ($gift->unlock_at?->timezone('Africa/Lagos')->toDateString()),
            'status' => 'unpaid',
        ]);
    }

    /** [commission, vendor payout] for an order total. */
    public static function split(float $total): array
    {
        $commission = round($total * self::commission() / 100, 2);
        return [$commission, round($total - $commission, 2)];
    }

    /** Payment confirmed: the vendor can start (or wait for the address). */
    public static function paid(string $token): void
    {
        $order = GiftOrder::where('gift_token', $token)->where('status', 'unpaid')->first();
        if (!$order) return;
        $next = $order->hasAddress() ? 'awaiting_vendor' : 'awaiting_address';
        if (!GiftOrder::where('id', $order->id)->where('status', 'unpaid')->update(['status' => $next, 'paid_at' => now()])) return;
        $order->refresh();
        self::tellVendor($order, $next === 'awaiting_vendor'
            ? ["New order: {$order->product_name}", "Delivery in {$order->state}" . ($order->deliver_on ? ' on ' . $order->deliver_on->format('D j M') : '') . '. Accept it to start.']
            : ["New order: {$order->product_name}", "It's a surprise: we're waiting for the receiver's address in {$order->state}. Get ready."]);
    }

    /** The receiver (or the sender) tells us where to deliver. */
    public static function setAddress(GiftOrder $order, array $a): ?string
    {
        if (!in_array($order->status, ['awaiting_address', 'awaiting_vendor', 'accepted'], true)) {
            return $order->status === 'unpaid' ? 'This gift is not paid for yet.' : 'The rider is already on the way, so the address can no longer change.';
        }
        $state = (string)($a['state'] ?? $order->state);
        if (!in_array($state, self::STATES, true)) return 'Choose your state.';
        $product = $order->product;
        if ($state !== $order->state && $product && !in_array($state, $product->deliversTo(), true)) {
            return "This gift can only be delivered in {$order->state}" . ($product->deliversTo() ? ' or ' . implode(', ', array_diff($product->deliversTo(), [$order->state])) : '') . '.';
        }
        if (mb_strlen(trim((string)($a['address'] ?? ''))) < 8) return 'Enter your full address so the rider can find you.';
        if (!self::phoneOk($a['phone'] ?? '')) return 'Enter a phone number the rider can call.';

        $first = !$order->hasAddress();
        $order->update([
            'state' => $state,
            'city' => trim(strip_tags((string)($a['city'] ?? ''))) ?: null,
            'address' => trim(strip_tags((string)$a['address'])),
            'phone' => trim((string)$a['phone']),
            'deliver_to' => trim(strip_tags((string)($a['name'] ?? ''))) ?: ($order->gift?->recipient_name),
            'notes' => trim(strip_tags((string)($a['notes'] ?? ''))) ?: $order->notes,
            'status' => $order->status === 'awaiting_address' ? 'awaiting_vendor' : $order->status,
        ]);
        if ($first) {
            self::tellVendor($order, ["Address in: {$order->product_name}", "Deliver to {$order->city}, {$order->state}. Accept the order to start."]);
            if ($order->gift?->sender_id) {
                Notify::send($order->gift->sender_id, 'physical', "{$order->gift->recipient_name} told us where to deliver", "Your {$order->product_name} is with the vendor now.", '/activity', 'gift');
            }
        } else {
            self::tellVendor($order, ["Address changed: {$order->product_name}", 'Check the new delivery details.']);
        }
        return null;
    }

    /** Vendor moves the order along. $action: accept | decline | dispatch | deliver */
    public static function vendorAction(Vendor $vendor, GiftOrder $order, string $action, ?string $reason = null): ?string
    {
        if ($order->vendor_id !== $vendor->id) return 'Not your order.';
        $gift = $order->gift;
        switch ($action) {
            case 'accept':
                if ($order->status !== 'awaiting_vendor') return 'This order can’t be accepted now.';
                $order->update(['status' => 'accepted', 'accepted_at' => now()]);
                self::tellSender($order, "{$vendor->business_name} is preparing your gift", "{$order->product_name} for {$gift?->recipient_name}.");
                return null;
            case 'decline':
                if (!in_array($order->status, ['awaiting_address', 'awaiting_vendor', 'accepted'], true)) return 'This order can’t be declined now.';
                return self::cancel($order, $reason ?: "{$vendor->business_name} couldn't take this order.");
            case 'dispatch':
                if ($order->status !== 'accepted') return 'Accept the order first.';
                $order->update(['status' => 'out_for_delivery', 'dispatched_at' => now()]);
                self::tellSender($order, 'Your gift is on the way 🚚', "{$order->product_name} is out for delivery to {$gift?->recipient_name}.");
                self::whatsApp($order->phone, $order->deliver_to ?: $gift?->recipient_name, "your {$order->product_name} is out for delivery. Keep your phone close for the rider.", $gift ? "gift/{$gift->token}" : '');
                if ($gift?->recipient_user_id) Notify::send($gift->recipient_user_id, 'physical', 'Your gift is on the way 🚚', "{$order->product_name} is out for delivery.", "/gift/{$gift->token}", 'gift');
                return null;
            case 'deliver':
                if (!in_array($order->status, ['accepted', 'out_for_delivery'], true)) return 'This order can’t be marked delivered now.';
                $order->update(['status' => 'delivered', 'delivered_at' => now(), 'dispatched_at' => $order->dispatched_at ?? now()]);
                self::tellSender($order, 'Delivered 🎉', "{$order->product_name} was delivered to {$gift?->recipient_name}.");
                self::whatsApp($order->phone, $order->deliver_to ?: $gift?->recipient_name, "your {$order->product_name} has been delivered. Tap below to say you got it.", $gift ? "gift/{$gift->token}" : '');
                if ($gift?->recipient_user_id) Notify::send($gift->recipient_user_id, 'physical', 'Your gift was delivered 🎉', 'Tap to confirm you got it.', "/gift/{$gift->token}", 'gift');
                return null;
        }
        return 'Unknown action.';
    }

    /** The receiver says they got it (or the waiting time passed): the vendor is paid. */
    public static function complete(GiftOrder $order, string $by = 'receiver'): ?string
    {
        return DB::transaction(function () use ($order, $by) {
            $o = GiftOrder::where('id', $order->id)->lockForUpdate()->first();
            if ($o->status === 'completed') return null;
            if ($o->status !== 'delivered' && !($by === 'admin' && in_array($o->status, ['accepted', 'out_for_delivery'], true))) {
                return 'This gift hasn’t been delivered yet.';
            }
            $o->update(['status' => 'completed', 'completed_at' => now(), 'delivered_at' => $o->delivered_at ?? now()]);
            Gift::where('token', $o->gift_token)->whereNull('redeemed_at')->update(['status' => 'Redeemed', 'redeemed_at' => now()]);
            $vendorUser = $o->vendor?->user;
            if ($vendorUser && (float)$o->vendor_payout > 0) {
                WalletService::creditVendorPayout($vendorUser, $o);
                Notify::send($vendorUser->id, 'physical', 'You’ve been paid', "₦" . number_format((float)$o->vendor_payout) . " for {$o->product_name} is in your wallet.", '/wallet', 'wallet');
            }
            return null;
        });
    }

    /** Cancels an order and returns the money to the sender's wallet. */
    public static function cancel(GiftOrder $order, string $reason): ?string
    {
        return DB::transaction(function () use ($order, $reason) {
            $o = GiftOrder::where('id', $order->id)->lockForUpdate()->first();
            if (in_array($o->status, ['completed', 'cancelled'], true)) return 'This order is already closed.';
            $wasPaid = $o->status !== 'unpaid';
            $o->update(['status' => 'cancelled', 'cancelled_at' => now(), 'cancel_reason' => mb_substr($reason, 0, 300)]);
            $gift = Gift::where('token', $o->gift_token)->lockForUpdate()->first();
            if ($gift && $wasPaid && $gift->sender_id && ($sender = User::find($gift->sender_id))) {
                WalletService::refundPhysical($sender, $gift);
                $gift->update(['status' => 'Refunded']);
                Notify::send($sender->id, 'physical', 'Gift order cancelled, money refunded',
                    "{$o->product_name}: {$reason} ₦" . number_format((float)$gift->amount) . ' is back in your wallet.', '/wallet', 'wallet');
            } elseif ($gift && !$wasPaid) {
                $gift->update(['status' => 'Cancelled']);
            }
            return null;
        });
    }

    /** Pays vendors for orders delivered more than AUTO_COMPLETE_DAYS ago. */
    public static function autoComplete(): int
    {
        $n = 0;
        GiftOrder::where('status', 'delivered')->where('delivered_at', '<', now()->subDays(self::AUTO_COMPLETE_DAYS))
            ->each(function (GiftOrder $o) use (&$n) { if (self::complete($o, 'auto') === null) $n++; });
        return $n;
    }

    /** What the receiver sees about their physical gift (no money, no vendor contacts). */
    public static function forReveal(Gift $gift): ?array
    {
        $o = GiftOrder::where('gift_token', $gift->token)->first();
        if (!$o) return null;
        return [
            'name' => $o->product_name,
            'image' => $o->product_image,
            'category' => $o->category,
            'status' => $o->status,
            'status_label' => self::STATUS_LABELS[$o->status] ?? $o->status,
            'needs_address' => $o->status === 'awaiting_address',
            'can_change_address' => in_array($o->status, ['awaiting_address', 'awaiting_vendor', 'accepted'], true),
            'can_confirm' => $o->status === 'delivered',
            'state' => $o->state,
            'states' => $o->product?->deliversTo() ?: [$o->state],
            'city' => $o->hasAddress() ? $o->city : null,
            'deliver_on' => $o->deliver_on?->toDateString(),
            'vendor' => $o->vendor?->business_name,
        ];
    }

    /** For the sender's list of gifts. */
    public static function forSender(GiftOrder $o): array
    {
        return [
            'name' => $o->product_name, 'image' => $o->product_image, 'status' => $o->status,
            'status_label' => self::STATUS_LABELS[$o->status] ?? $o->status, 'vendor' => $o->vendor?->business_name,
            'state' => $o->state, 'deliver_on' => $o->deliver_on?->toDateString(),
        ];
    }

    /** What the vendor sees for an order. The address only once it is theirs to deliver. */
    public static function forVendor(GiftOrder $o): array
    {
        $showAddress = in_array($o->status, ['awaiting_vendor', 'accepted', 'out_for_delivery', 'delivered'], true);
        return [
            'id' => $o->id,
            'ref' => strtoupper(substr($o->gift_token, 0, 8)),
            'product' => $o->product_name,
            'image' => $o->product_image,
            'category' => $o->category,
            'status' => $o->status,
            'status_label' => self::STATUS_LABELS[$o->status] ?? $o->status,
            'price' => (float)$o->price,
            'delivery_fee' => (float)$o->delivery_fee,
            'payout' => (float)$o->vendor_payout,
            'state' => $o->state,
            'city' => $o->city,
            'address' => $showAddress ? $o->address : null,
            'phone' => $showAddress ? $o->phone : null,
            'deliver_to' => $showAddress ? $o->deliver_to : null,
            'notes' => $o->notes,
            'deliver_on' => $o->deliver_on?->toDateString(),
            'paid_at' => $o->paid_at?->toISOString(),
            'created_at' => $o->created_at?->toISOString(),
            'cancel_reason' => $o->cancel_reason,
        ];
    }

    private static function tellVendor(GiftOrder $o, array $msg): void
    {
        if ($uid = $o->vendor?->user_id) Notify::send($uid, 'vendor_order', $msg[0], $msg[1], '/vendor', 'gift');
        self::whatsApp($o->vendor?->phone, $o->vendor?->contact_name ?: $o->vendor?->business_name, rtrim($msg[0], '.') . '. ' . $msg[1], 'vendor');
    }

    /** Order updates on Giftnify's WhatsApp number, when connected. Never blocks the order flow. */
    private static function whatsApp(?string $phone, ?string $name, string $update, string $path): void
    {
        if (!$phone || !WhatsAppCloud::ready() || !WhatsAppCloud::approved('giftnify_order_update')) return;
        $to = DeliveryService::normalizePhone($phone);
        if (str_starts_with($to, '0')) $to = '+234' . substr($to, 1); // Nigerian local format
        try {
            WhatsAppCloud::sendTemplate($to, 'giftnify_order_update', [trim(explode(' ', (string)$name)[0]) ?: 'there', $update], $path);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::info('WhatsApp order update not sent', ['error' => $e->getMessage()]);
        }
    }

    private static function tellSender(GiftOrder $o, string $title, string $body): void
    {
        if ($sid = $o->gift?->sender_id) Notify::send($sid, 'physical', $title, $body, '/activity', 'gift');
    }
}
