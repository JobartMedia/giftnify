<?php

namespace App\Http\Controllers;

use App\Services\EmailSuppression;
use Illuminate\Http\Request;

/** Unsubscribe links in emails, and Brevo's bounce/complaint webhook. */
class EmailPreferencesController extends Controller
{
    /** The link in the email: asks to confirm (so link scanners can't unsubscribe people). */
    public function show(Request $request, string $e)
    {
        $email = EmailSuppression::decode($e);
        abort_unless($email, 404);
        return response()->view('email-unsubscribe', [
            'email' => $email,
            'done' => EmailSuppression::isSuppressed($email),
            'action' => $request->fullUrl(),
        ]);
    }

    /** Confirm button, and one-click unsubscribe from mail apps (RFC 8058). */
    public function unsubscribe(Request $request, string $e)
    {
        $email = EmailSuppression::decode($e);
        abort_unless($email, 404);
        if ($request->input('resubscribe')) {
            EmailSuppression::remove($email);
        } else {
            EmailSuppression::suppress($email, 'unsubscribed', $request->has('List-Unsubscribe') ? 'one_click' : 'link');
        }
        if ($request->has('List-Unsubscribe')) return response('', 200);
        return response()->view('email-unsubscribe', [
            'email' => $email,
            'done' => EmailSuppression::isSuppressed($email),
            'action' => $request->fullUrl(),
        ]);
    }

    /** Brevo transactional webhook: hard bounces, spam complaints, blocks, invalid addresses, unsubscribes. */
    public function brevo(Request $request, string $token)
    {
        abort_unless(hash_equals(EmailSuppression::webhookToken(), $token), 404);
        $events = array_is_list($request->all()) ? $request->all() : [$request->all()];
        $map = ['hard_bounce' => 'hard_bounce', 'spam' => 'spam', 'complaint' => 'spam', 'blocked' => 'blocked', 'invalid_email' => 'invalid', 'invalid' => 'invalid', 'unsubscribed' => 'unsubscribed'];
        $n = 0;
        foreach ($events as $ev) {
            $type = strtolower((string)($ev['event'] ?? ''));
            $email = (string)($ev['email'] ?? '');
            if (isset($map[$type]) && filter_var($email, FILTER_VALIDATE_EMAIL)) {
                EmailSuppression::suppress($email, $map[$type], 'brevo');
                $n++;
            }
        }
        return response()->json(['ok' => true, 'suppressed' => $n]);
    }
}
