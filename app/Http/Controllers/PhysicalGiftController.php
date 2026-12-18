<?php

namespace App\Http\Controllers;

use App\Models\Gift;
use App\Models\GiftOrder;
use App\Services\PhysicalGifts;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Physical gifts: the catalog for senders, and the delivery step for receivers. */
class PhysicalGiftController extends Controller
{
    public function catalog(Request $request): JsonResponse
    {
        $state = in_array($request->query('state'), PhysicalGifts::STATES, true) ? $request->query('state') : null;
        $category = is_string($request->query('category')) ? $request->query('category') : null;
        return response()->json(PhysicalGifts::meta() + [
            'products' => PhysicalGifts::enabled() ? PhysicalGifts::catalog($state, $category) : [],
        ]);
    }

    /** "Where should we deliver?" — answered by whoever holds the opened gift link. */
    public function delivery(Request $request, string $token): JsonResponse
    {
        $v = $request->validate([
            'state' => 'required|string|max:40',
            'city' => 'nullable|string|max:80',
            'address' => 'required|string|max:300',
            'phone' => 'required|string|max:30',
            'name' => 'nullable|string|max:120',
            'notes' => 'nullable|string|max:300',
        ]);
        [$gift, $order] = $this->find($token);
        if (!$order) return response()->json(['message' => 'Gift not found.'], 404);
        if (!$gift->revealed_at) return response()->json(['message' => 'Open your gift first.'], 409);

        $error = PhysicalGifts::setAddress($order, $v);
        if ($error) return response()->json(['message' => $error, 'errors' => ['address' => [$error]]], 422);
        return response()->json(['physical' => PhysicalGifts::forReveal($gift->fresh())]);
    }

    /** The receiver confirms it arrived: the vendor gets paid. */
    public function received(Request $request, string $token): JsonResponse
    {
        [$gift, $order] = $this->find($token);
        if (!$order) return response()->json(['message' => 'Gift not found.'], 404);
        $error = PhysicalGifts::complete($order, 'receiver');
        if ($error) return response()->json(['message' => $error], 422);
        if ($gift->sender_id) {
            \App\Services\Notify::send($gift->sender_id, 'physical', "{$gift->recipient_name} got your gift 🎁", "{$order->product_name} arrived safely.", '/activity', 'gift');
        }
        return response()->json(['physical' => PhysicalGifts::forReveal($gift->fresh())]);
    }

    private function find(string $token): array
    {
        $gift = Gift::where('token', $token)->first();
        $order = $gift ? GiftOrder::where('gift_token', $gift->token)->first() : null;
        return [$gift, $order];
    }
}
