<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/**
 * Profile settings: name, a unique username people can find you by, bio, phone
 * and photo. The username drives both links: /w/{username} and /@{username}.
 */
class Profiles
{
    /** Words that are app pages, so they can't be anyone's username. */
    public const RESERVED = [
        'admin', 'api', 'app', 'giftnify', 'support', 'help', 'login', 'register', 'signup', 'signin', 'logout', 'auth',
        'wallet', 'create', 'gift', 'gifts', 'staff', 'root', 'me', 'w', 'inbox', 'whisper', 'whispers', 'profile',
        'settings', 'creator', 'creators', 'occasions', 'leaderboard', 'demo', 'activity', 'dashboard', 'about',
        'privacy', 'terms', 'contact', 'home', 'install', 'welcome', 'og', 'storage', 'reset', 'password', 'email',
        'webhook', 'official', 'team', 'anonymous', 'null', 'undefined',
    ];

    public static function usernameRules(?User $me): array
    {
        return ['required', 'string', 'min:3', 'max:30', 'regex:/^[a-zA-Z0-9_]+$/',
            Rule::notIn(self::RESERVED), Rule::unique('users', 'username')->ignore($me?->id)];
    }

    public const USERNAME_MESSAGES = [
        'username.regex' => 'Use only letters, numbers and underscores.',
        'username.unique' => 'Someone already has that username. Try another.',
        'username.not_in' => 'That username is reserved. Try another.',
        'username.min' => 'At least 3 characters.',
    ];

    /** Live check while typing. */
    public static function check(string $username, ?User $me): array
    {
        $u = strtolower(trim($username));
        if (mb_strlen($u) < 3) return ['ok' => false, 'message' => 'At least 3 characters.'];
        if (mb_strlen($u) > 30) return ['ok' => false, 'message' => '30 characters at most.'];
        if (!preg_match('/^[a-z0-9_]+$/', $u)) return ['ok' => false, 'message' => 'Use only letters, numbers and underscores.'];
        if (in_array($u, self::RESERVED, true)) return ['ok' => false, 'message' => 'That username is reserved.'];
        if ($me && strtolower((string)$me->username) === $u) return ['ok' => true, 'message' => "That's your username."];
        if (User::where('username', $u)->exists()) return ['ok' => false, 'message' => 'Taken. Try another.'];
        return ['ok' => true, 'message' => "@{$u} is free."];
    }

    public static function data(User $u): array
    {
        $username = WhisperLinks::ensureUsername($u);
        return [
            'name' => $u->name,
            'username' => $username,
            'email' => $u->email,
            'phone' => $u->phone,
            'bio' => $u->bio,
            'avatar_url' => $u->avatar_url,
            'gift_link' => url('/@' . $username),
            'whisper_link' => url('/w/' . $username),
            'gift_link_on' => (bool)($u->creator_enabled ?? true),
            'zodiac' => \App\Support\Zodiac::for($u->birth_day, $u->birth_month),
        ];
    }

    /** @param array{name?:string,username?:string,bio?:?string,phone?:?string,gift_link_on?:bool} $v */
    public static function update(User $u, array $v, ?UploadedFile $avatar = null): User
    {
        $data = [];
        if (isset($v['name'])) $data['name'] = trim($v['name']);
        if (isset($v['username'])) $data['username'] = strtolower(trim($v['username']));
        if (array_key_exists('bio', $v)) $data['bio'] = trim((string)$v['bio']) ?: null;
        if (array_key_exists('phone', $v)) $data['phone'] = trim((string)$v['phone']) ?: null;
        if (array_key_exists('gift_link_on', $v)) $data['creator_enabled'] = (bool)$v['gift_link_on'];
        if ($avatar) {
            $path = $avatar->store('avatars', 'public');
            $data['avatar_url'] = Storage::disk('public')->url($path);
        }
        if ($data) $u->forceFill($data)->save();
        return $u;
    }

    public static function validation(?User $me): array
    {
        return [
            'name' => 'sometimes|string|min:2|max:60',
            'username' => array_merge(['sometimes'], self::usernameRules($me)),
            'bio' => 'sometimes|nullable|string|max:160',
            'phone' => 'sometimes|nullable|string|max:40',
            'gift_link_on' => 'sometimes|boolean',
            'avatar' => 'sometimes|nullable|image|max:3072',
        ];
    }

    /**
     * Find someone to gift by username or name. Only what their public page
     * already shows: never an email or phone.
     */
    public static function search(string $q, ?User $me): array
    {
        $q = trim(ltrim(trim($q), '@'));
        if (mb_strlen($q) < 2) return [];
        $like = str_replace(['%', '_'], ['\%', '\_'], mb_strtolower($q));
        return User::query()
            ->where('creator_enabled', true)
            ->whereNotNull('username')
            ->when($me, fn ($w) => $w->where('id', '!=', $me->id))
            ->where(fn ($w) => $w->where('username', 'like', $like . '%')->orWhereRaw('lower(name) like ?', ['%' . $like . '%']))
            ->orderByRaw('case when username = ? then 0 when username like ? then 1 else 2 end', [$like, $like . '%'])
            ->limit(8)->get()
            ->map(fn (User $u) => [
                'username' => $u->username,
                'name' => explode(' ', trim((string)$u->name))[0] ?: $u->username,
                'initial' => mb_strtoupper(mb_substr((string)($u->name ?: $u->username), 0, 1)),
                'avatar_url' => $u->avatar_url,
                'bio' => $u->bio ? mb_substr($u->bio, 0, 80) : null,
            ])->values()->all();
    }
}
