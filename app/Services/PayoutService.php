<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\CmsSetting;
use App\Models\User;
use App\Models\Withdrawal;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Wallet withdrawals paid out by Paystack Transfers.
 *
 * Three modes, switched in Admin → Payment settings (pay-by-hand always stays available):
 *   manual  — staff send the money themselves and click Paid / Failed (default)
 *   approve — staff click "Send with Paystack" on each request
 *   auto    — Naira bank withdrawals are sent the moment the customer asks
 *
 * Only Naira bank transfers can go through Paystack. Airtime, data, electricity
 * and gift cards are always paid by hand. Paystack confirms the result by webhook
 * (transfer.success / transfer.failed / transfer.reversed) or by "Check status".
 * A failed or reversed transfer refunds the customer's wallet automatically.
 *
 * Nothing waits on a webhook alone: transfers still "processing" are re-checked
 * with Paystack every few minutes (scheduler, and whenever a wallet or the admin
 * withdrawals page is opened), and in auto mode a request Paystack refused for a
 * temporary reason (e.g. low Paystack balance) is tried again every 30 minutes
 * for up to 3 days. Staff are notified when Paystack refuses a payout.
 */
class PayoutService
{
    public const SETTING = 'payout_mode';
    public const MODES = ['manual', 'approve', 'auto'];
    public const REFERENCE_PREFIX = 'gnw-';

    public static function mode(): string
    {
        try {
            $m = CmsSetting::get(self::SETTING, 'manual');
        } catch (\Throwable) {
            return 'manual';
        }
        return in_array($m, self::MODES, true) ? $m : 'manual';
    }

    public static function setMode(string $mode): void
    {
        CmsSetting::updateOrCreate(['key' => self::SETTING], ['value' => in_array($mode, self::MODES, true) ? $mode : 'manual']);
    }

    public static function ready(): bool
    {
        return !empty(config('services.payments.paystack_secret_key'));
    }

    /** Can this request be paid by Paystack at all? */
    public static function eligible(Withdrawal $w): bool
    {
        return $w->method === 'Bank Transfer' && strtoupper($w->currency) === 'NGN';
    }

    /** Called right after a customer asks to withdraw. Sends it straight away in auto mode. */
    public static function afterRequested(Withdrawal $w): void
    {
        if (self::mode() !== 'auto' || !self::ready() || !self::eligible($w)) return;
        $r = self::send($w, null);
        if (!$r['ok']) {
            Log::warning('Automatic payout not sent; left for staff', ['withdrawal' => $w->id, 'reason' => $r['message']]);
        }
    }

    /**
     * Sends one withdrawal with Paystack. Safe to call twice: a request that was
     * already sent is never sent again (one reference per withdrawal).
     *
     * @return array{ok: bool, message: string}
     */
    public static function send(Withdrawal $w, ?User $staff): array
    {
        if (!self::ready()) return ['ok' => false, 'message' => 'Add your Paystack secret key in Payment settings first.'];
        if (!self::eligible($w)) return ['ok' => false, 'message' => 'Only Naira bank withdrawals can be sent with Paystack. Pay this one by hand.'];

        // Claim the request so two clicks (or auto + staff) can never send it twice.
        $reference = self::REFERENCE_PREFIX . $w->id;
        $claimed = DB::transaction(function () use ($w, &$reference) {
            $row = Withdrawal::whereKey($w->id)->lockForUpdate()->first();
            if (!$row || $row->status !== 'pending' || $row->transfer_reference) return false;
            // A fresh reference per attempt (Paystack: 16–50 chars, lowercase a-z 0-9 - _).
            // Earlier attempts were refused before any money moved, so a new one is safe.
            $attempt = (int)$row->payout_attempts + 1;
            $reference = strtolower(self::REFERENCE_PREFIX . $row->id . ($attempt > 1 ? "-r{$attempt}" : ''));
            $row->update(['status' => 'processing', 'payout_channel' => 'paystack', 'transfer_reference' => $reference,
                'payout_attempts' => $attempt, 'last_attempt_at' => now()]);
            return true;
        });
        if (!$claimed) {
            return ['ok' => false, 'message' => 'This request was already sent or is no longer pending.'];
        }
        $w->refresh();

        $d = (array)$w->details;
        $bankCode = BankService::codeFor($d['bank'] ?? '') ?? '';
        if ($bankCode === '') {
            return self::undoClaim($w, "Paystack doesn't recognise the bank \"" . ($d['bank'] ?? '') . '". Pay this one by hand.', true);
        }

        $secret = (string)config('services.payments.paystack_secret_key');
        try {
            $recipient = Http::withToken($secret)->acceptJson()->timeout(20)->post('https://api.paystack.co/transferrecipient', [
                'type' => 'nuban',
                'name' => $d['account_name'] ?? 'Giftnify customer',
                'account_number' => $d['account'] ?? '',
                'bank_code' => $bankCode,
                'currency' => 'NGN',
            ]);
            if (!$recipient->successful() || !$recipient->json('data.recipient_code')) {
                return self::undoClaim($w, 'Paystack could not add this bank account: ' . ($recipient->json('message') ?? 'unknown error'), true);
            }
            // The account Paystack found must be the one the customer confirmed.
            $found = (string)$recipient->json('data.details.account_name');
            if ($found !== '' && !empty($d['account_name']) && !self::sameName($found, (string)$d['account_name'])) {
                return self::undoClaim($w, "The bank says this account belongs to \"{$found}\", not \"{$d['account_name']}\". Check it, then pay by hand.", true);
            }

            $transfer = Http::withToken($secret)->acceptJson()->timeout(30)->post('https://api.paystack.co/transfer', [
                'source' => 'balance',
                'amount' => (int)round((float)$w->amount * 100), // kobo
                'recipient' => $recipient->json('data.recipient_code'),
                'reference' => $reference,
                'reason' => 'Giftnify wallet withdrawal',
                'currency' => 'NGN',
            ]);
        } catch (\Throwable $e) {
            // We don't know whether Paystack received it: keep it "processing" and let "Check status" settle it.
            Log::error('Paystack transfer request failed', ['withdrawal' => $w->id, 'error' => $e->getMessage()]);
            $w->update(['failure_reason' => "Couldn't reach Paystack. Use Check status before paying again."]);
            return ['ok' => false, 'message' => "Couldn't reach Paystack. The request is marked Processing; use Check status in a minute before doing anything else."];
        }

        $status = (string)$transfer->json('data.status');
        $w->update(['transfer_code' => $transfer->json('data.transfer_code')]);

        if (!$transfer->successful()) {
            $msg = (string)($transfer->json('message') ?? 'unknown error');
            return self::undoClaim($w, 'Paystack refused the transfer: ' . $msg . self::hintFor($msg), !self::isTemporary($msg));
        }
        if ($status === 'otp') {
            // The transfer exists at Paystack and goes out once someone enters the OTP there.
            // Keep it Processing (never send it twice); Check status / the webhook settle it.
            $w->update(['failure_reason' => 'Waiting for OTP approval in your Paystack dashboard (Transfers). To skip this next time, turn off OTP for transfers in Paystack → Settings → Preferences.']);
            self::tellStaff($w, 'Approve a withdrawal in Paystack', '₦' . number_format((float)$w->amount) . ' is waiting for your OTP in the Paystack dashboard.');
            return ['ok' => true, 'message' => 'Paystack is waiting for your OTP: approve the transfer in the Paystack dashboard. It will show Paid once Paystack confirms.'];
        }

        AuditLog::record('withdrawal.paystack_sent', $w->id, ['amount' => (string)$w->amount, 'by' => $staff?->email ?? 'automatic']);

        if ($status === 'success') {
            WalletService::updateWithdrawal($w, 'paid', $staff, null, 'paystack');
            return ['ok' => true, 'message' => 'Sent with Paystack and confirmed.'];
        }
        if ($status === 'failed' || $status === 'reversed') {
            WalletService::updateWithdrawal($w, 'failed', $staff, 'Paystack could not complete the transfer. Refunded to wallet.', 'paystack');
            return ['ok' => false, 'message' => 'Paystack could not complete the transfer. The customer was refunded.'];
        }
        // pending / received / processing: Paystack confirms by webhook or Check status.
        return ['ok' => true, 'message' => 'Sent with Paystack. It will show Paid when Paystack confirms.'];
    }

    /** Asks Paystack how a sent withdrawal ended and records it. */
    public static function verify(Withdrawal $w, ?User $staff): array
    {
        if (!$w->transfer_reference) return ['ok' => false, 'message' => 'This request was not sent with Paystack.'];
        try {
            $res = Http::withToken((string)config('services.payments.paystack_secret_key'))->acceptJson()->timeout(20)
                ->get('https://api.paystack.co/transfer/verify/' . urlencode($w->transfer_reference));
        } catch (\Throwable) {
            return ['ok' => false, 'message' => "Couldn't reach Paystack. Try again in a minute."];
        }
        if ($res->status() === 404 || ($res->status() === 400 && !$res->json('data'))) {
            // Paystack never received it: safe to send again.
            $w->update(['status' => 'pending', 'transfer_reference' => null, 'transfer_code' => null, 'payout_channel' => null,
                'failure_reason' => 'Paystack never received this transfer. Send it again or pay by hand.']);
            return ['ok' => true, 'message' => 'Paystack has no record of it, so nothing was sent. It is back to Pending.'];
        }
        return self::applyStatus($w, (string)$res->json('data.status'), $staff);
    }

    /** Paystack webhook: transfer.success / transfer.failed / transfer.reversed. */
    public static function fromWebhook(string $event, array $data): void
    {
        $reference = (string)($data['reference'] ?? '');
        if (!str_starts_with($reference, self::REFERENCE_PREFIX)) return;
        $w = Withdrawal::where('transfer_reference', $reference)->first();
        if (!$w) return;
        $status = match ($event) {
            'transfer.success' => 'success',
            'transfer.failed' => 'failed',
            'transfer.reversed' => 'reversed',
            default => '',
        };
        if ($status !== '') self::applyStatus($w, $status, null);
    }

    private static function applyStatus(Withdrawal $w, string $status, ?User $staff): array
    {
        return match ($status) {
            'success' => (function () use ($w, $staff) {
                WalletService::updateWithdrawal($w, 'paid', $staff, null, 'paystack');
                return ['ok' => true, 'message' => 'Paystack confirmed the transfer. Marked Paid.'];
            })(),
            'failed', 'reversed', 'abandoned', 'rejected' => (function () use ($w, $staff, $status) {
                WalletService::updateWithdrawal($w, 'failed', $staff, "Paystack transfer {$status}. Refunded to wallet.", 'paystack');
                return ['ok' => true, 'message' => "Paystack says the transfer {$status}. The customer was refunded."];
            })(),
            default => ['ok' => true, 'message' => 'Paystack is still processing this transfer (' . ($status ?: 'no status yet') . ').'],
        };
    }

    /**
     * Paystack refused before any money moved: back to Pending for staff, no refund needed.
     * $permanent: retrying won't help (wrong bank/account), so automatic retries stop.
     */
    private static function undoClaim(Withdrawal $w, string $reason, bool $permanent = false): array
    {
        $w->update(['status' => 'pending', 'transfer_reference' => null, 'transfer_code' => null, 'payout_channel' => null, 'failure_reason' => $reason,
            'payout_attempts' => $permanent ? max(self::MAX_AUTO_ATTEMPTS, (int)$w->payout_attempts) : (int)$w->payout_attempts]);
        Log::warning('Paystack payout not sent', ['withdrawal' => $w->id, 'reason' => $reason]);
        // Tell staff once per reason, so a low balance doesn't flood the bell.
        if (Cache::add('payout-alert:' . md5($reason), 1, 3600)) {
            self::tellStaff($w, 'A withdrawal could not be sent', $reason);
        }
        return ['ok' => false, 'message' => $reason];
    }

    public const MAX_AUTO_ATTEMPTS = 6;

    /** Re-checks transfers Paystack hasn't settled yet. Safe to run any time. */
    public static function reconcile(int $limit = 20): int
    {
        if (!self::ready()) return 0;
        $n = 0;
        Withdrawal::where('status', 'processing')->whereNotNull('transfer_reference')
            ->where('updated_at', '<', now()->subMinutes(2))->oldest('updated_at')->limit($limit)->get()
            ->each(function (Withdrawal $w) use (&$n) {
                $r = self::verify($w, null);
                $w->touch(); // next check waits its turn
                if ($r['ok']) $n++;
            });
        return $n;
    }

    /** Auto mode: tries again the requests Paystack refused for a temporary reason. */
    public static function retryPending(int $limit = 10): int
    {
        if (self::mode() !== 'auto' || !self::ready()) return 0;
        $n = 0;
        Withdrawal::where('status', 'pending')->where('method', 'Bank Transfer')->where('currency', 'NGN')
            ->whereNull('transfer_reference')->where('payout_attempts', '<', self::MAX_AUTO_ATTEMPTS)
            ->where('created_at', '>', now()->subDays(3))
            ->where(fn ($q) => $q->whereNull('last_attempt_at')->orWhere('last_attempt_at', '<', now()->subMinutes(30)))
            ->oldest()->limit($limit)->get()
            ->each(function (Withdrawal $w) use (&$n) { if (self::send($w, null)['ok']) $n++; });
        return $n;
    }

    /** Runs reconcile + retry at most every 2 minutes (for page loads, when no cron runs). */
    public static function tick(): void
    {
        if (!self::ready() || !Cache::add('payout-tick', 1, 120)) return;
        try { self::reconcile(5); self::retryPending(3); } catch (\Throwable $e) { Log::warning('Payout tick failed', ['error' => $e->getMessage()]); }
    }

    /** Naira available in the Paystack balance (what transfers are paid from), or null. */
    public static function balance(): ?float
    {
        if (!self::ready()) return null;
        return Cache::remember('paystack-balance', 60, function () {
            try {
                $res = Http::withToken((string)config('services.payments.paystack_secret_key'))->acceptJson()->timeout(10)->get('https://api.paystack.co/balance');
            } catch (\Throwable) {
                return null;
            }
            if (!$res->successful()) return null;
            foreach ((array)$res->json('data') as $row) {
                if (strtoupper($row['currency'] ?? '') === 'NGN') return round(((float)($row['balance'] ?? 0)) / 100, 2);
            }
            return 0.0;
        });
    }

    private static function isTemporary(string $msg): bool
    {
        $m = strtolower($msg);
        return str_contains($m, 'balance') || str_contains($m, 'try again') || str_contains($m, 'timeout') || str_contains($m, 'temporar')
            || str_contains($m, 'unavailable') || str_contains($m, 'processing') || str_contains($m, 'not enabled') || str_contains($m, 'otp');
    }

    private static function sameName(string $a, string $b): bool
    {
        $words = fn ($s) => array_values(array_filter(preg_split('/[^a-z]+/', strtolower($s))));
        $x = $words($a); $y = $words($b);
        return $x && $y && count(array_intersect($x, $y)) >= min(2, count($x), count($y));
    }

    private static function tellStaff(Withdrawal $w, string $title, string $body): void
    {
        try {
            User::whereIn('role', ['admin', 'finance'])->pluck('id')->each(fn ($id) => Notify::send($id, 'payout', $title, $body, '/admin/withdrawals', 'wallet'));
        } catch (\Throwable) { /* the log line is enough */ }
    }

    private static function hintFor(string $msg): string
    {
        $m = strtolower($msg);
        if (str_contains($m, 'balance')) return ' Your Paystack balance is too low. Payouts come from the Paystack balance, not your bank: top it up (Paystack → Transfers → Top up), or set settlements to stay in the Paystack balance.';
        if (str_contains($m, 'third party payouts') || str_contains($m, 'not enabled') || str_contains($m, 'starter business')) {
            return ' Transfers are not switched on for your Paystack account yet; contact Paystack support to enable them.';
        }
        return '';
    }
}
