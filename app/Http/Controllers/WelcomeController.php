<?php

namespace App\Http\Controllers;

use App\Services\BirthdayBook;
use App\Services\Leaderboard;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * First-run onboarding after sign-up (email or Google):
 * 1. your birthday (and phone, so friends find you), 2. Google Contacts and
 * the Google Calendar sync, 3. done. Website /welcome and the app's /welcome
 * share resources/js/Components/contacts/WelcomeFlow ↔ src/components/giftnify/contacts/WelcomeFlow.
 */
class WelcomeController extends Controller
{
    public function show(Request $request)
    {
        $user = $request->user();
        $next = (string)$request->query('next', '/');
        if (!str_starts_with($next, '/') || str_starts_with($next, '//')) $next = '/';

        return Inertia::render('Welcome', [
            'profile' => self::profile($user),
            'google' => GoogleController::statusFor($user),
            'people' => $user->contacts()->count(),
            'next' => $next,
            'justConnected' => $request->query('google') === 'contacts',
        ]);
    }

    public static function profile($user): array
    {
        return [
            'first' => strtok((string)$user->name, ' ') ?: 'there',
            'phone' => $user->phone,
            'birth_day' => $user->birth_day,
            'birth_month' => $user->birth_month,
            'birthday_locked' => (bool)$user->birthday_set_at,
            'birthday_visible' => (bool)($user->birthday_visible ?? true),
            'via_google' => (bool)$user->google_id,
        ];
    }

    /** Step 1: birthday (locks once set), phone and who can see the birthday. */
    public function saveProfile(Request $request)
    {
        $user = $request->user();
        $locked = (bool)$user->birthday_set_at;
        $v = $request->validate([
            'birth_day' => [$locked ? 'nullable' : 'required', 'integer', 'min:1', 'max:31'],
            'birth_month' => [$locked ? 'nullable' : 'required', 'integer', 'min:1', 'max:12'],
            'phone' => 'nullable|string|max:40',
            'birthday_visible' => 'boolean',
        ], [
            'birth_day.required' => 'Pick the day of your birthday.',
            'birth_month.required' => 'Pick the month of your birthday.',
        ]);
        if (!$locked && !checkdate((int)$v['birth_month'], (int)$v['birth_day'], 2000)) {
            return response()->json(['message' => 'That date does not exist.', 'errors' => ['birth_day' => ['That date does not exist.']]], 422);
        }

        $data = ['birthday_visible' => (bool)($v['birthday_visible'] ?? $user->birthday_visible ?? true)];
        if ($request->has('phone')) $data['phone'] = trim((string)$v['phone']) ?: null;
        if (!$locked) $data += BirthdayBook::birthdayFromRequest($v);
        $user->update($data);
        if ($user->birth_month) Leaderboard::forget((int)$user->birth_month);

        return response()->json(['profile' => self::profile($user->fresh())]);
    }

    public function done(Request $request)
    {
        $user = $request->user();
        if (!$user->onboarded_at) $user->forceFill(['onboarded_at' => now()])->save();
        return response()->json(['ok' => true]);
    }
}
