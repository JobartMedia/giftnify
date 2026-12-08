<?php

namespace App\Http\Controllers;

use App\Services\DeliveryService;
use App\Services\PaymentService;
use App\Services\Whispers;
use App\Support\WhisperTypes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Whisper: anonymous messages with an optional gift. */
class WhisperController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Whisper/Index', ['types' => array_keys(WhisperTypes::TYPES)]);
    }

    public function compose(Request $request, string $type)
    {
        if (!\App\Services\SiteContent::features()['whisper']) return redirect('/');
        if (!WhisperTypes::exists($type)) return redirect('/whisper');
        return Inertia::render('Whisper/Compose', [
            'type' => $type,
            'to' => is_string($request->query('to')) ? mb_substr($request->query('to'), 0, 80) : null,
            'contact' => is_string($request->query('contact')) ? mb_substr($request->query('contact'), 0, 120) : null,
        ]);
    }

    /** Website and app: send a whisper. Free ones go now; with a gift, to checkout. */
    public function store(Request $request): JsonResponse
    {
        $v = $request->validate([
            'type' => 'required|in:' . implode(',', array_keys(WhisperTypes::TYPES)),
            'recipient_name' => 'required|string|min:2|max:80',
            'delivery' => 'required|in:WhatsApp,SMS,Email,Link',
            'recipient_contact' => 'nullable|string|max:120',
            'message' => 'required|string|min:3|max:1000',
            'hints' => 'required|array|min:1|max:3',
            'hints.*' => 'nullable|string|max:120',
            'reveal_on_answer' => 'boolean',
            'amount' => 'nullable|numeric|min:0|max:10000000',
            'currency' => 'nullable|string|size:3',
            'level' => 'nullable|in:small,serious,big',
        ], [
            'hints.required' => 'Add at least one hint so they can guess who you are.',
            'message.required' => 'Write your whisper first.',
        ]);

        $amount = (float)($v['amount'] ?? 0);
        if ($amount > 0) {
            $currency = strtoupper((string)($v['currency'] ?? ''));
            if (!in_array($currency, PaymentService::sendableCurrencies(), true)) {
                return $this->fail('currency', "Payments in {$currency} aren't available yet. Choose another currency, or send it without a gift.");
            }
            if ($amount < 0.5) return $this->fail('amount', 'Add a bigger gift, or send it without one.');
        }

        $deliveryError = DeliveryService::validate($v['delivery'], $v['recipient_contact'] ?? null);
        if ($deliveryError) return $this->fail('recipient_contact', $deliveryError);

        $blocked = Whispers::blockedReason($request->user(), DeliveryService::normalizeContact($v['delivery'], $v['recipient_contact'] ?? null));
        if ($blocked) return $this->fail('recipient_contact', $blocked);

        ['gift' => $gift, 'error' => $error] = Whispers::create($request->user(), $v);
        if ($error) return $this->fail('hints', $error);

        $link = route('reveal.show', ['token' => $gift->token]);
        return response()->json([
            'token' => $gift->token,
            'free' => $gift->isFree(),
            'link' => $link,
            'delivered' => $gift->isFree() && $gift->delivery !== 'Link',
            'redirect' => $gift->isFree() ? null : route('gifts.checkout', ['token' => $gift->token]),
        ], 201);
    }

    private function fail(string $field, string $message): JsonResponse
    {
        return response()->json(['message' => $message, 'errors' => [$field => [$message]]], 422);
    }
}
