<?php

namespace App\Http\Controllers;

use App\Models\Withdrawal;
use App\Services\WalletService;
use App\Models\AuditLog;
use App\Models\CmsSetting;
use App\Models\Gift;
use App\Models\GiftRedemption;
use App\Models\Payment;
use App\Models\PromoCode;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AdminController extends Controller
{
    public function dashboard(): Response
    {
        $stats = [
            'total_gifts' => Gift::count(),
            'delivered_gifts' => Gift::whereIn('status', ['Sent', 'Opened', 'Unlocked', 'Redeemed'])->count(),
            'total_volume' => (float)Payment::where('status', 'paid')->sum('amount'),
            'pending_payouts' => GiftRedemption::where('payout_status', 'pending')->count(),
            'users_count' => User::count(),
        ];

        $recentGifts = Gift::latest()->take(8)->get();
        $recentPayments = Payment::latest()->take(8)->get();

        return Inertia::render('Admin/Dashboard', [
            'stats' => $stats,
            'recent_gifts' => $recentGifts,
            'recent_payments' => $recentPayments,
        ]);
    }

    public function gifts(): Response
    {
        $gifts = Gift::latest()->paginate(25);
        return Inertia::render('Admin/Gifts', [
            'gifts' => $gifts,
        ]);
    }

    public function updateGiftStatus(Request $request, string $id)
    {
        $validated = $request->validate([
            'status' => 'required|in:Awaiting Payment,Preparing,Sent,Opened,Message Viewed,Unlocked,Redeemed,Refunded,Cancelled',
        ]);

        $gift = Gift::findOrFail($id);
        $old = $gift->status;
        $gift->update(['status' => $validated['status']]);

        AuditLog::record('gift.status_update', $gift->token, [
            'from' => $old,
            'to' => $validated['status'],
        ]);

        return back()->with('success', "Gift status updated to {$validated['status']}.");
    }

    public function payments(): Response
    {
        $payments = Payment::with('user')->latest()->paginate(25);
        return Inertia::render('Admin/Payments', [
            'payments' => $payments,
        ]);
    }

    /* ---------------- Payment settings (admins only) ---------------- */

    public function paymentSettings(Request $request): Response
    {
        abort_unless($request->user()->isAdmin(), 403);
        return Inertia::render('Admin/PaymentSettings', ['settings' => \App\Services\PaymentSettings::status()]);
    }

    public function googleSettings(Request $request): Response
    {
        abort_unless($request->user()->isAdmin(), 403);
        return Inertia::render('Admin/GoogleSettings', ['settings' => \App\Services\GoogleSettings::status()]);
    }

    public function saveGoogleSettings(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $v = $request->validate(['keys' => 'array', 'keys.*' => 'nullable|string|max:300', 'clear' => 'array', 'clear.*' => 'string']);
        $errors = \App\Services\GoogleSettings::save($v['keys'] ?? [], $v['clear'] ?? []);
        if ($errors) {
            return back()->withErrors(collect($errors)->mapWithKeys(fn ($m, $k) => ["keys.{$k}" => $m])->all());
        }
        AuditLog::record('settings.google_updated', 'google_keys', ['changed' => array_keys(array_filter($v['keys'] ?? [])), 'cleared' => $v['clear'] ?? []]);
        return back()->with('success', 'Google settings saved.');
    }

    public function brevoSettings(Request $request): Response
    {
        abort_unless($request->user()->isAdmin(), 403);
        return Inertia::render('Admin/BrevoSettings', ['settings' => \App\Services\BrevoSettings::status(), 'adminEmail' => $request->user()->email]);
    }

    public function saveBrevoSettings(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $v = $request->validate([
            'api_key' => 'nullable|string|max:300', 'sender_email' => 'nullable|string|max:254', 'sender_name' => 'nullable|string|max:60',
            'enabled' => 'boolean', 'sms_enabled' => 'boolean', 'sms_sender' => 'nullable|string|max:15', 'clear_key' => 'boolean',
        ]);
        if ($errors = \App\Services\BrevoSettings::save($v)) return back()->withErrors($errors);
        AuditLog::record('settings.brevo_updated', 'brevo_settings', ['key_changed' => !empty($v['api_key']), 'sms' => $v['sms_enabled'] ?? false]);
        if (!empty($v['api_key'])) {
            $check = \App\Services\BrevoSettings::check();
            if (!$check['ok']) return back()->withErrors(['api_key' => $check['message']]);
        }
        return back()->with('success', 'Brevo settings saved.');
    }

    /** Checks the key and sends a test email to the admin. */
    public function testBrevo(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $check = \App\Services\BrevoSettings::check();
        if (!$check['ok']) return response()->json($check);
        if (!\App\Services\BrevoSettings::emailReady()) return response()->json(['ok' => false, 'message' => 'Key works. Add a sender email (verified in Brevo) to send emails.']);
        $to = $request->input('to') && filter_var($request->input('to'), FILTER_VALIDATE_EMAIL) ? $request->input('to') : $request->user()->email;
        try {
            \Illuminate\Support\Facades\Mail::html('<div style="font-family:sans-serif;padding:24px"><h2 style="color:#E5007D">Brevo is connected 🎉</h2><p>Giftnify can now deliver gifts by email and send reminders.</p></div>', function ($m) use ($to) {
                $m->to($to)->subject('Giftnify × Brevo test email');
            });
        } catch (\Throwable $e) {
            return response()->json(['ok' => false, 'message' => \Illuminate\Support\Str::limit($e->getMessage(), 220)]);
        }
        return response()->json(['ok' => true, 'message' => "Test email sent to {$to}. Check the inbox (and spam).", 'account' => $check['account']]);
    }

    public function resendSettings(Request $request): Response
    {
        abort_unless($request->user()->isAdmin(), 403);
        return Inertia::render('Admin/ResendSettings', ['settings' => \App\Services\ResendSettings::status(), 'adminEmail' => $request->user()->email]);
    }

    public function saveResendSettings(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $v = $request->validate([
            'api_key' => 'nullable|string|max:300', 'webhook_secret' => 'nullable|string|max:300', 'sender_email' => 'nullable|string|max:254',
            'sender_name' => 'nullable|string|max:60', 'enabled' => 'boolean', 'clear_key' => 'boolean',
        ]);
        if ($errors = \App\Services\ResendSettings::save($v)) return back()->withErrors($errors);
        AuditLog::record('settings.resend_updated', 'resend_settings', ['key_changed' => !empty($v['api_key']), 'enabled' => $v['enabled'] ?? true]);
        if (!empty($v['api_key'])) {
            $check = \App\Services\ResendSettings::check();
            if (!$check['ok']) return back()->withErrors(['api_key' => $check['message']]);
        }
        return back()->with('success', 'Resend settings saved.');
    }

    /** Adds the sending domain in Resend and returns the DNS records to publish. */
    public function resendDomain(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        return response()->json(\App\Services\ResendSettings::setupDomain());
    }

    /** Checks the key and sends a test email through Resend. */
    public function testResend(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $check = \App\Services\ResendSettings::check();
        if (!$check['ok']) return response()->json($check);
        if (!\App\Services\ResendSettings::emailReady()) return response()->json(['ok' => false, 'message' => 'Key works. Add the sender email and switch Resend on to send.']);
        $to = $request->input('to') && filter_var($request->input('to'), FILTER_VALIDATE_EMAIL) ? $request->input('to') : $request->user()->email;
        try {
            \Illuminate\Support\Facades\Mail::mailer('resend_api')->send(['html' => 'emails.notice'], [
                'heading' => 'Resend is connected 🎉',
                'line' => 'Giftnify emails now go out through Resend: gift deliveries, sign-in codes, password resets and reminders. This is how they look.',
                'link' => url('/'), 'cta' => 'Open Giftnify',
            ], function ($m) use ($to) {
                $m->to($to)->subject('Giftnify × Resend test email');
            });
        } catch (\Throwable $e) {
            $msg = $e->getMessage();
            if (stripos($msg, 'not verified') !== false || stripos($msg, 'verify') !== false) $msg .= ' Set up the domain below and add its DNS records, then try again.';
            return response()->json(['ok' => false, 'message' => \Illuminate\Support\Str::limit($msg, 320)]);
        }
        return response()->json(['ok' => true, 'message' => "Test email sent to {$to} through Resend. Check the inbox (and spam)."]);
    }

    public function aiSettings(Request $request): Response
    {
        abort_unless($request->user()->isAdmin(), 403);
        return Inertia::render('Admin/AiSettings', ['settings' => \App\Services\AiSettings::status()]);
    }

    public function saveAiSettings(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $v = $request->validate([
            'provider' => 'required|string|max:20', 'model' => 'nullable|string|max:80', 'api_key' => 'nullable|string|max:300',
            'web_search' => 'boolean', 'enabled' => 'boolean', 'daily_limit' => 'nullable|integer|min:1|max:500', 'clear_key' => 'boolean', 'base_url' => 'nullable|string|max:300',
        ]);
        if ($errors = \App\Services\AiSettings::save($v)) return back()->withErrors($errors);
        AuditLog::record('settings.ai_updated', 'ai_settings', ['provider' => $v['provider'], 'model' => $v['model'] ?? null, 'key_changed' => !empty($v['api_key'])]);
        return back()->with('success', 'AI settings saved.');
    }

    /** Sends one tiny prompt so the admin knows the key and model work. */
    public function testAi(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        try {
            $r = \App\Services\Llm::complete('Reply with exactly: GiftGenie is ready.', [['role' => 'user', 'content' => 'Say it.']], ['max_tokens' => 30, 'temperature' => 0, 'timeout' => 30]);
            return response()->json(['ok' => true, 'reply' => mb_substr($r['text'], 0, 120)]);
        } catch (\Throwable $e) {
            return response()->json(['ok' => false, 'message' => $e->getMessage()], 200);
        }
    }

    public function savePaymentSettings(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $v = $request->validate([
            'keys' => 'array',
            'keys.*' => 'nullable|string|max:300',
            'clear' => 'array',
            'clear.*' => 'string',
            'allow_demo' => 'nullable|boolean',
            'payout_mode' => 'nullable|in:manual,approve,auto',
        ]);
        if (!empty($v['payout_mode'])) {
            \App\Services\PayoutService::setMode($v['payout_mode']);
            AuditLog::record('settings.payout_mode', 'payout_mode', ['mode' => $v['payout_mode']]);
        }
        $errors = \App\Services\PaymentSettings::save($v['keys'] ?? [], $v['clear'] ?? [], array_key_exists('allow_demo', $v) ? (bool)$v['allow_demo'] : null);
        if ($errors) {
            return back()->withErrors(collect($errors)->mapWithKeys(fn ($m, $k) => ["keys.{$k}" => $m])->all());
        }
        AuditLog::record('settings.payments_updated', 'payment_keys', [
            'changed' => array_keys(array_filter($v['keys'] ?? [])),
            'cleared' => $v['clear'] ?? [],
        ]);
        return back()->with('success', 'Payment settings saved.');
    }

    public function checkPaystack(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        \App\Services\PaymentSettings::apply();
        return response()->json(\App\Services\PaymentSettings::checkPaystack());
    }

    public function promos(): Response
    {
        $promos = PromoCode::latest()->get();
        return Inertia::render('Admin/Promos', [
            'promos' => $promos,
        ]);
    }

    public function storePromo(Request $request)
    {
        $validated = $request->validate([
            'code' => 'required|string|unique:promo_codes,code|max:30',
            'percent_off' => 'required|integer|min:1|max:100',
            'max_uses' => 'nullable|integer|min:1',
            'expires_at' => 'nullable|date',
        ]);

        PromoCode::create([
            'code' => strtoupper($validated['code']),
            'percent_off' => $validated['percent_off'],
            'max_uses' => $validated['max_uses'],
            'expires_at' => $validated['expires_at'],
            'active' => true,
        ]);

        return back()->with('success', 'Promo code created successfully.');
    }

    public function redemptions(): Response
    {
        $redemptions = GiftRedemption::with('gift')->latest()->paginate(25);
        return Inertia::render('Admin/Redemptions', [
            'redemptions' => $redemptions,
        ]);
    }

    public function updateRedemptionStatus(Request $request, string $id)
    {
        $validated = $request->validate([
            'payout_status' => 'required|in:pending,processing,completed,failed,cancelled',
        ]);

        $redemption = GiftRedemption::findOrFail($id);
        $redemption->update([
            'payout_status' => $validated['payout_status'],
            'processed_at' => $validated['payout_status'] === 'completed' ? now() : null,
        ]);

        AuditLog::record('payout.status_update', $redemption->gift_token, [
            'status' => $validated['payout_status'],
        ]);

        return back()->with('success', "Payout status updated to {$validated['payout_status']}.");
    }

    public function withdrawals(Request $request): Response
    {
        abort_unless($request->user()->isFinance(), 403);
        \App\Services\PayoutService::tick();

        $list = Withdrawal::with('user:id,name,email')->latest()->paginate(25);
        $list->getCollection()->transform(fn ($w) => [
            'id' => $w->id,
            'user' => $w->user ? ['name' => $w->user->name, 'email' => $w->user->email] : null,
            'amount' => (float)$w->amount,
            'currency' => $w->currency,
            'method' => $w->method,
            'details' => $w->details, // decrypted for finance staff only
            'status' => $w->status,
            'failure_reason' => $w->failure_reason,
            'created_at' => $w->created_at?->toISOString(),
            'processed_at' => $w->processed_at?->toISOString(),
            'payout_channel' => $w->payout_channel,
            'sent_with_paystack' => (bool)$w->transfer_reference,
            'payout_attempts' => (int)$w->payout_attempts,
            'paystack_eligible' => \App\Services\PayoutService::eligible($w),
        ]);

        return Inertia::render('Admin/Withdrawals', [
            'withdrawals' => $list,
            'payout_mode' => \App\Services\PayoutService::mode(),
            'paystack_ready' => \App\Services\PayoutService::ready(),
            'paystack_balance' => \App\Services\PayoutService::balance(),
            'pending_naira' => (float)Withdrawal::whereIn('status', ['pending', 'processing'])->where('currency', 'NGN')->where('method', 'Bank Transfer')->sum('amount'),
        ]);
    }

    public function sendWithdrawal(Request $request, string $id)
    {
        abort_unless($request->user()->isFinance(), 403);
        $r = \App\Services\PayoutService::send(Withdrawal::findOrFail($id), $request->user());
        return back()->with($r['ok'] ? 'success' : 'error', $r['message']);
    }

    public function verifyWithdrawal(Request $request, string $id)
    {
        abort_unless($request->user()->isFinance(), 403);
        $r = \App\Services\PayoutService::verify(Withdrawal::findOrFail($id), $request->user());
        return back()->with($r['ok'] ? 'success' : 'error', $r['message']);
    }

    public function updateWithdrawal(Request $request, string $id)
    {
        abort_unless($request->user()->isFinance(), 403);

        $v = $request->validate([
            'status' => 'required|in:processing,paid,failed,cancelled',
            'reason' => 'nullable|string|max:200',
        ]);

        WalletService::updateWithdrawal(Withdrawal::findOrFail($id), $v['status'], $request->user(), $v['reason'] ?? null);

        return back()->with('success', "Withdrawal marked {$v['status']}.");
    }
}
