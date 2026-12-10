<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable, HasUuids;

    protected $fillable = [
        'name',
        'email',
        'password',
        'role',
        'preferred_currency',
        'avatar_url',
        'phone',
        'status',
        'username',
        'whisper_prompt',
        'whisper_link_on',
        'birth_month',
        'birth_day',
        'birthday_set_at',
        'leaderboard_opt_in',
        'birthday_visible',
        'birthday_reminders',
        'city',
        'country',
        'bio',
        'creator_enabled',
        'creator_currency',
        'creator_amounts',
        'creator_wall',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'creator_enabled' => 'boolean',
            'creator_amounts' => 'array',
            'creator_wall' => 'boolean',
            'birth_month' => 'integer',
            'birth_day' => 'integer',
            'birthday_set_at' => 'datetime',
            'leaderboard_opt_in' => 'boolean',
            'birthday_visible' => 'boolean',
            'onboarded_at' => 'datetime',
            'birthday_reminders' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (User $u) {
            if ($u->isDirty('phone')) $u->phone_key = \App\Services\BirthdayBook::phoneKey($u->phone);
        });
        // Every account gets a username, so both links (/w/name and /@name) work from day one.
        static::created(function (User $u) {
            if (!$u->username) \App\Services\WhisperLinks::ensureUsername($u);
        });
    }

    public function gifts()
    {
        return $this->hasMany(Gift::class, 'sender_id');
    }

    public function payments()
    {
        return $this->hasMany(Payment::class, 'user_id');
    }

    public function wallets()
    {
        return $this->hasMany(Wallet::class);
    }

    public function withdrawals()
    {
        return $this->hasMany(Withdrawal::class);
    }

    public function contacts()
    {
        return $this->hasMany(Contact::class, 'user_id');
    }

    public function isStaff(): bool
    {
        return in_array($this->role, ['admin', 'support', 'finance']);
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isFinance(): bool
    {
        return in_array($this->role, ['admin', 'finance']);
    }

    /** Password reset email in Giftnify's own branded design (falls back to Laravel's if email delivery is off). */
    public function sendPasswordResetNotification($token): void
    {
        $link = url('/reset-password/' . $token . '?email=' . urlencode((string)$this->email));
        try {
            \App\Services\DeliveryService::sendEmail((string)$this->email, 'Reset your Giftnify password', 'emails.notice', [
                'heading' => 'Reset your password',
                'line' => 'Hi ' . (explode(' ', trim((string)$this->name))[0] ?: 'there') . ', tap below to choose a new password. The link works for 60 minutes.',
                'link' => $link,
                'cta' => 'Choose a new password',
                'note' => "Didn't ask for this? You can ignore this email; your password stays the same.",
            ], true);
        } catch (\RuntimeException) {
            parent::sendPasswordResetNotification($token);
        }
    }

    /** Confirm-your-email message in Giftnify's design (link valid 3 days). */
    public function sendEmailVerificationNotification(): void
    {
        $link = \Illuminate\Support\Facades\URL::temporarySignedRoute('verification.verify', now()->addDays(3), ['id' => $this->id, 'hash' => sha1((string)$this->email)]);
        \App\Services\DeliveryService::sendEmail((string)$this->email, 'Confirm your email for Giftnify', 'emails.notice', [
            'heading' => 'Confirm your email',
            'line' => 'Hi ' . (explode(' ', trim((string)$this->name))[0] ?: 'there') . ', tap below to confirm this is your email. It keeps your account, gifts and wallet safe, and means we can reach you when someone opens your gift.',
            'link' => $link,
            'cta' => 'Confirm my email',
            'note' => "Didn't sign up for Giftnify? Ignore this email and nothing happens.",
        ], true);
    }
}
