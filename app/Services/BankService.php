<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/** Nigerian bank list and account-name lookup, through Paystack. */
class BankService
{
    private const FALLBACK = ['Access Bank', 'Fidelity Bank', 'First Bank of Nigeria', 'Guaranty Trust Bank', 'Kuda Bank', 'Moniepoint MFB', 'OPay Digital Services Limited (OPay)', 'United Bank For Africa', 'Wema Bank', 'Zenith Bank'];

    public static function ready(): bool
    {
        return !empty(config('services.payments.paystack_secret_key'));
    }

    /** @return array<string, string> bank name => bank code */
    public static function banks(): array
    {
        if (!self::ready()) {
            return array_fill_keys(self::FALLBACK, '');
        }

        $cached = Cache::get('paystack-banks-ng');
        if (is_array($cached) && $cached && array_filter($cached)) return $cached;

        // Only a real list from Paystack is cached. A failed fetch must not leave
        // bank codes empty for a day (that would stop every payout).
        try {
            $res = Http::withToken(config('services.payments.paystack_secret_key'))
                ->timeout(15)
                ->get('https://api.paystack.co/bank', ['country' => 'nigeria', 'perPage' => 300]);
        } catch (\Throwable $e) {
            Log::warning('Paystack bank list unreachable', ['error' => $e->getMessage()]);
            return array_fill_keys(self::FALLBACK, '');
        }
        if (!$res->successful()) {
            Log::warning('Paystack bank list failed', ['status' => $res->status()]);
            return array_fill_keys(self::FALLBACK, '');
        }
        $out = [];
        foreach ((array)$res->json('data') as $b) {
            if (!empty($b['active']) && !empty($b['name']) && !empty($b['code']) && ($b['currency'] ?? 'NGN') === 'NGN') {
                $out[$b['name']] = (string)$b['code'];
            }
        }
        if (!$out) return array_fill_keys(self::FALLBACK, '');
        ksort($out);
        Cache::put('paystack-banks-ng', $out, 86400);
        return $out;
    }

    /**
     * Paystack bank code for a bank name, also when the saved name is spelled a
     * little differently from Paystack's list (e.g. "GTBank", "First Bank").
     */
    public static function codeFor(?string $bankName): ?string
    {
        $bankName = trim((string)$bankName);
        if ($bankName === '') return null;
        $banks = self::banks();
        if (!empty($banks[$bankName])) return $banks[$bankName];

        $aliases = ['gtbank' => 'guarantytrust', 'gtb' => 'guarantytrust', 'uba' => 'unitedforafrica', 'fcmb' => 'firstcitymonument', 'stanbic' => 'stanbicibtc'];
        $want = self::norm($bankName);
        $want = $aliases[$want] ?? $want;
        $best = null;
        foreach ($banks as $name => $code) {
            if ($code === '') continue;
            $n = self::norm($name);
            if ($n === $want) return $code;
            if ($best === null && $want !== '' && (str_starts_with($n, $want) || str_starts_with($want, $n))) $best = $code;
        }
        if ($best) return $best;
        // OPay is listed by Paystack as "OPay Digital Services Limited (OPay)" or "Paycom (OPay)".
        foreach ($banks as $name => $code) {
            if ($code !== '' && str_contains(self::norm($name), $want) && strlen($want) >= 4) return $code;
        }
        return null;
    }

    private static function norm(string $s): string
    {
        $s = strtolower($s);
        $s = preg_replace('/\(.*?\)/', '', $s);
        $s = preg_replace('/\b(bank|plc|limited|ltd|nigeria|of|mfb|microfinance|digital|services|the)\b/', '', $s);
        return preg_replace('/[^a-z0-9]/', '', $s);
    }

    public static function names(): array
    {
        return array_keys(self::banks());
    }

    /**
     * Account name for a bank + 10-digit account, or null if not found.
     * Throws when no lookup is possible (no Paystack key on a live site).
     */
    public static function resolve(string $bankName, string $account): ?string
    {
        if (!self::ready()) {
            if (PaymentService::demoAllowed()) {
                return 'TEST ACCOUNT (not verified)';
            }
            throw new \RuntimeException('Bank lookup is not configured.');
        }

        $code = self::codeFor($bankName);
        if (!$code) return null;

        $res = Http::withToken(config('services.payments.paystack_secret_key'))
            ->timeout(15)
            ->get('https://api.paystack.co/bank/resolve', ['account_number' => $account, 'bank_code' => $code]);

        return $res->successful() ? ($res->json('data.account_name') ?: null) : null;
    }
}
