<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Confirm-your-email for accounts made with email + password (Google accounts are already confirmed). */
class EmailVerificationController extends Controller
{
    /** The link in the email. Signed, so it works without being signed in (e.g. opened on another device). */
    public function verify(Request $request, string $id, string $hash)
    {
        $user = User::find($id);
        abort_unless($user && hash_equals(sha1((string)$user->email), $hash), 404);
        if (!$user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
            \App\Services\Notify::send($user->id, 'email_verified', 'Email confirmed', 'Thanks! Your account is all set.', '/profile', 'sparkle');
        }
        return redirect('/?email_verified=1')->with('success', 'Email confirmed. Thanks!');
    }

    public function resend(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->email_verified_at) return response()->json(['ok' => true, 'verified' => true]);
        try {
            $user->sendEmailVerificationNotification();
        } catch (\Throwable $e) {
            report($e);
            return response()->json(['ok' => false, 'message' => "We couldn't send the email right now. Try again in a few minutes."], 503);
        }
        return response()->json(['ok' => true, 'message' => "Sent. Check {$user->email} (and spam)."]);
    }
}
