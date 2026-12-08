<?php

namespace App\Services;

use App\Models\CmsCurrency;
use App\Support\Currencies;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Picks the visitor's currency from where they are, so nobody has to switch it:
 * 1. Cloudflare's CF-IPCountry header (free when the site is behind Cloudflare),
 * 2. a cached IP lookup (ipwho.is, then ipapi.co), 3. Naira. Only country-level data is used; nothing is stored about the person.
 */
class GeoCurrency
{
    public static function country(Request $request): ?string
    {
        $cf = strtoupper((string)$request->header('CF-IPCountry'));
        if (preg_match('/^[A-Z]{2}$/', $cf) && !in_array($cf, ['XX', 'T1'], true)) return $cf;

        $ip = (string)$request->ip();
        if ($ip && filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            $hit = Cache::remember('geo:' . sha1($ip), now()->addDays(7), function () use ($ip) {
                foreach ([
                    fn () => Http::timeout(3)->acceptJson()->get("https://ipwho.is/{$ip}", ['fields' => 'success,country_code'])->json(),
                    fn () => Http::timeout(3)->acceptJson()->get("https://ipapi.co/{$ip}/json/")->json(),
                ] as $lookup) {
                    try {
                        $d = (array)$lookup();
                        $cc = strtoupper((string)($d['country_code'] ?? ''));
                        if (preg_match('/^[A-Z]{2}$/', $cc)) return $cc;
                    } catch (\Throwable) {
                    }
                }
                return '';
            });
            if ($hit) return $hit;
        }

        // No browser-language guess: most browsers say "en-US" even in Nigeria.
        return null;
    }

    /** The currency code to show this visitor (session-cached). */
    public static function detect(Request $request): string
    {
        if ($request->hasSession() && ($c = $request->session()->get('geo_currency'))) return $c;
        $country = self::country($request);
        $code = Currencies::forCountry($country) ?? 'NGN';
        $active = Cache::remember('active_currency_codes', 300, fn () => CmsCurrency::where('active', true)->pluck('code')->all());
        if (!in_array($code, $active, true)) $code = in_array('USD', $active, true) ? 'USD' : ($active[0] ?? 'NGN');
        if ($request->hasSession()) $request->session()->put('geo_currency', $code);
        return $code;
    }
}
