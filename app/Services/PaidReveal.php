<?php

namespace App\Services;

use App\Models\CmsCurrency;
use App\Models\CmsSetting;
use App\Models\Gift;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * "Didn't guess it? Pay to find out." The receiver of an anonymous whisper pays
 * a small fee (₦500 in Nigeria, $2 everywhere else; set in Admin → Site content),
 * and the sender's name is shown. The sender is told. Or they wait a week for 2 new guesses.
 */
class PaidReveal
{
    /** Stripe won't charge less than this (in USD-like currencies). */
    private const STRIPE_MIN = 0.5;

    public static function priceNgn(): float
    {
        $p = (float)(CmsSetting::get('reveal_price_ngn', 500) ?? 500);
        return $p > 0 ? $p : 500;
    }

    /** Price outside Nigeria, charged in US dollars. */
    public static function priceUsd(): float
    {
        $p = (float)(CmsSetting::get('reveal_price_usd', 2) ?? 2);
        return $p > 0 ? $p : 2;
    }

    public static function enabled(): bool
    {
        return (bool)(SiteContent::features()['paid_reveal'] ?? true);
    }

    /** Can this whisper still be unmasked by paying? */
    public static function eligible(Gift $gift): bool
    {
        return self::enabled() && $gift->whisper_type && $gift->reveal_mode === 'guess' && $gift->isAnonymous() && $gift->sender_id;
    }

    /** The receiver's currency: their own choice, else where they are. */
    public static function currencyFor(Request $request, ?User $user): string
    {
        $c = $user && ($user->currency_chosen ?? false) && $user->preferred_currency ? $user->preferred_currency : GeoCurrency::detect($request);
        return strtoupper((string)$c) ?: 'NGN';
    }

    /**
     * Price in $currency, and how it's charged.
     * @return array{currency: string, amount: float, label: string, charge_currency: string, charge_amount: float, provider: ?string}
     */
    public static function quote(string $currency): array
    {
        $per = CmsCurrency::pluck('per_usd', 'code')->map(fn ($r) => (float)$r);
        // Nigeria pays in naira; everyone else pays a flat price in US dollars.
        $currency = $currency === 'NGN' || empty($per['USD']) ? 'NGN' : 'USD';
        $amount = $currency === 'NGN' ? self::priceNgn() : self::priceUsd();

        $plan = PaymentService::chargePlan($currency) ?? ['currency' => 'NGN', 'rate' => $currency === 'NGN' ? 1.0 : ($per['NGN'] / max($per[$currency], 1e-9))];
        $cdec = (int)(CmsCurrency::where('code', $plan['currency'])->value('decimals') ?? 2);
        $charge = round($amount * $plan['rate'], $cdec);
        $provider = PaymentService::providerFor($plan['currency']);
        if ($provider === 'stripe' && $plan['currency'] !== 'NGN') {
            $charge = max($charge, self::STRIPE_MIN);
            if ($plan['currency'] === $currency) $amount = $charge;
        }

        return [
            'currency' => $currency,
            'amount' => $amount,
            'label' => self::format($amount, $currency),
            'charge_currency' => $plan['currency'],
            'charge_amount' => $charge,
            'provider' => $provider,
        ];
    }

    public static function format(float $amount, string $currency): string
    {
        $sym = CmsCurrency::where('code', $currency)->value('symbol') ?: $currency . ' ';
        $dec = $amount == floor($amount) ? 0 : 2;
        return $sym . number_format($amount, $dec);
    }

    /**
     * Start paying. Returns {status: paid|redirect|error, ...}.
     */
    public static function start(Request $request, Gift $gift, User $payer, ?string $returnTo): array
    {
        if (!self::eligible($gift)) {
            return ['status' => $gift->isAnonymous() ? 'error' : 'already', 'message' => 'Their name is already showing.'] + (!$gift->isAnonymous() ? self::revealed($gift) : []);
        }
        if ($gift->recipient_user_id && $gift->recipient_user_id !== $payer->id) {
            return ['status' => 'error', 'message' => 'Only the person this whisper was sent to can reveal it.'];
        }
        if ($gift->sender_id === $payer->id) {
            return ['status' => 'error', 'message' => 'You sent this one.'];
        }

        $q = self::quote(self::currencyFor($request, $payer));
        if (!$q['provider']) {
            return ['status' => 'error', 'message' => "Payments aren't set up yet, so revealing isn't available right now."];
        }

        $reference = 'gr-' . $gift->token . '-' . base_convert((string)time(), 10, 36);
        Payment::create([
            'reference' => $reference,
            'purpose' => 'reveal',
            'gift_token' => $gift->token,
            'user_id' => $payer->id,
            'provider' => $q['provider'],
            'amount' => $q['charge_amount'],
            'fee' => 0,
            'discount' => 0,
            'currency' => $q['charge_currency'],
            'status' => 'pending',
        ]);
        if ($returnTo && \App\Http\Controllers\PaymentController::allowedReturn($returnTo)) {
            Cache::put("payment-return:{$reference}", rtrim($returnTo, '/'), now()->addDay());
        }

        if ($q['provider'] === 'demo') {
            self::afterPaid(PaymentService::finalizePayment($reference));
            return ['status' => 'paid', 'reference' => $reference] + self::revealed($gift->fresh());
        }

        try {
            $checkout = PaymentService::startCheckout($q['provider'], [
                'reference' => $reference,
                'amount' => $q['charge_amount'],
                'currency' => $q['charge_currency'],
                'email' => $payer->email,
                'return_url' => route('payments.callback', ['reference' => $reference]),
                'description' => 'Giftnify: reveal who sent your whisper',
            ]);
        } catch (\Throwable $e) {
            Log::error('Reveal checkout failed', ['error' => $e->getMessage()]);
            Payment::where('reference', $reference)->update(['status' => 'failed']);
            return ['status' => 'error', 'message' => "We couldn't reach the payment provider. Nothing was charged. Try again in a minute."];
        }
        if (!empty($checkout['provider_ref'])) Payment::where('reference', $reference)->update(['provider_ref' => $checkout['provider_ref']]);

        return ['status' => 'redirect', 'reference' => $reference, 'redirect_url' => $checkout['redirect_url']];
    }

    public static function revealed(Gift $gift): array
    {
        $name = trim((string)$gift->sender_name) ?: 'A friend';
        return ['sender_name' => $name, 'sender_first' => explode(' ', $name)[0]];
    }

    /** After the first confirmation: tell the sender they've been found out. */
    public static function afterPaid(array $result): void
    {
        if (($result['status'] ?? null) !== 'paid' || empty($result['newly_paid']) || ($result['purpose'] ?? null) !== 'reveal') return;
        $gift = Gift::where('token', $result['gift_token'])->first();
        $sender = $gift?->sender_id ? User::find($gift->sender_id) : null;
        if (!$sender) return;
        $who = explode(' ', trim((string)$gift->recipient_name))[0] ?: 'They';
        Notify::send($sender->id, 'paid_reveal', "{$who} found out it was you", "They couldn't guess, so they unlocked your name.", '/activity', 'whisper');
        if (!$sender->email) return;
        try {
            DeliveryService::sendEmail($sender->email, "{$who} found out it was you 👀", 'emails.notice', [
                'line' => "{$who} couldn't guess who sent your anonymous whisper, so they unlocked your name. Now they know it was you.",
                'link' => url('/whisper'),
                'cta' => 'Open Giftnify',
            ]);
        } catch (\Throwable) {
        }
    }
}
