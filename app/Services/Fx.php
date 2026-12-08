<?php

namespace App\Services;

use App\Models\CmsCurrency;
use App\Support\Currencies;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/** Exchange rates: refreshed daily from a free public feed (no key needed). */
class Fx
{
    public const FEED = 'https://open.er-api.com/v6/latest/USD';

    /** Adds any missing currencies (never changes ones staff edited). */
    public static function seed(): int
    {
        $existing = CmsCurrency::pluck('code')->all();
        $n = 0;
        foreach (Currencies::ALL as $code => [$symbol, $name, $decimals, $perUsd]) {
            if (in_array($code, $existing, true)) continue;
            CmsCurrency::create(['code' => $code, 'symbol' => $symbol, 'name' => $name, 'decimals' => $decimals, 'per_usd' => $perUsd, 'active' => true]);
            $n++;
        }
        cache()->forget('cms_currencies');
        return $n;
    }

    /** @return int how many rates were updated */
    public static function refresh(): int
    {
        try {
            $res = Http::acceptJson()->timeout(10)->get(self::FEED);
        } catch (\Throwable $e) {
            Log::info('Exchange-rate refresh skipped: ' . $e->getMessage());
            return 0;
        }
        $rates = (array)$res->json('rates', []);
        if (!$res->successful() || ($res->json('result') && $res->json('result') !== 'success') || empty($rates['NGN'])) return 0;
        $n = 0;
        foreach (CmsCurrency::all() as $c) {
            $r = (float)($rates[$c->code] ?? 0);
            if ($r > 0 && $c->code !== 'USD') { $c->update(['per_usd' => $r]); $n++; }
        }
        cache()->forget('cms_currencies');
        cache()->put('fx_refreshed_at', now()->toIso8601String(), now()->addDays(30));
        return $n;
    }
}
