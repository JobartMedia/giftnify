<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The physical side of a gift: what the vendor makes, and where it goes. */
class GiftOrder extends Model
{
    protected $fillable = ['gift_token', 'vendor_id', 'product_id', 'product_name', 'product_image', 'category', 'price', 'delivery_fee',
        'commission', 'vendor_payout', 'address_by', 'state', 'city', 'address', 'phone', 'deliver_to', 'notes', 'deliver_on', 'status',
        'cancel_reason', 'paid_at', 'accepted_at', 'dispatched_at', 'delivered_at', 'completed_at', 'cancelled_at'];

    protected $casts = [
        'address' => 'encrypted', 'phone' => 'encrypted', 'deliver_on' => 'date',
        'paid_at' => 'datetime', 'accepted_at' => 'datetime', 'dispatched_at' => 'datetime', 'delivered_at' => 'datetime',
        'completed_at' => 'datetime', 'cancelled_at' => 'datetime',
        'price' => 'decimal:2', 'delivery_fee' => 'decimal:2', 'commission' => 'decimal:2', 'vendor_payout' => 'decimal:2',
    ];

    public function vendor() { return $this->belongsTo(Vendor::class); }
    public function product() { return $this->belongsTo(VendorProduct::class, 'product_id'); }
    public function gift() { return $this->belongsTo(Gift::class, 'gift_token', 'token'); }

    public function hasAddress(): bool { return trim((string)$this->address) !== '' && trim((string)$this->phone) !== ''; }
}
