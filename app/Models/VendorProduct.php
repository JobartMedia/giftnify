<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VendorProduct extends Model
{
    protected $fillable = ['vendor_id', 'category', 'name', 'description', 'price', 'delivery_fee', 'images', 'states', 'lead_days', 'active', 'status'];

    protected $casts = ['images' => 'array', 'states' => 'array', 'active' => 'boolean', 'price' => 'decimal:2', 'delivery_fee' => 'decimal:2'];

    public function vendor() { return $this->belongsTo(Vendor::class); }

    /** States this product can be delivered to. */
    public function deliversTo(): array
    {
        $vendorStates = $this->vendor?->serves() ?? [];
        return $this->states ? array_values(array_intersect($this->states, $vendorStates)) : $vendorStates;
    }

    public function imageUrls(): array
    {
        return array_map(fn ($p) => str_starts_with($p, 'http') ? $p : \Illuminate\Support\Facades\Storage::disk('public')->url($p), $this->images ?: []);
    }

    public function total(): float
    {
        return round((float)$this->price + (float)$this->delivery_fee, 2);
    }
}
