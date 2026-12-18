<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A partner business that makes and delivers physical gifts. */
class Vendor extends Model
{
    protected $fillable = ['user_id', 'business_name', 'slug', 'contact_name', 'phone', 'email', 'state', 'city', 'address',
        'categories', 'states_served', 'about', 'instagram', 'status', 'admin_note', 'approved_at'];

    protected $casts = ['categories' => 'array', 'states_served' => 'array', 'approved_at' => 'datetime'];

    public function user() { return $this->belongsTo(User::class); }
    public function products() { return $this->hasMany(VendorProduct::class); }
    public function orders() { return $this->hasMany(GiftOrder::class); }

    public function isApproved(): bool { return $this->status === 'approved'; }

    /** States this vendor delivers to (their own state when none are listed). */
    public function serves(): array
    {
        return $this->states_served ?: [$this->state];
    }
}
