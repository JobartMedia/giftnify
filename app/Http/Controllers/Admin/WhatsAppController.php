<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Services\DeliveryService;
use App\Services\WhatsAppCloud;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Admin → WhatsApp: connect Giftnify's number (Meta WhatsApp Cloud API). */
class WhatsAppController extends Controller
{
    public function show(Request $request): Response
    {
        abort_unless($request->user()->isAdmin(), 403);
        if (WhatsAppCloud::token()) WhatsAppCloud::syncTemplates();
        return Inertia::render('Admin/WhatsAppSettings', ['settings' => WhatsAppCloud::status(), 'adminPhone' => (string)$request->user()->phone]);
    }

    public function save(Request $request)
    {
        abort_unless($request->user()->isAdmin(), 403);
        $v = $request->validate([
            'access_token' => 'nullable|string|max:1000', 'app_secret' => 'nullable|string|max:100',
            'phone_number_id' => 'nullable|string|max:40', 'waba_id' => 'nullable|string|max:40',
            'enabled' => 'boolean', 'clear_token' => 'boolean',
        ]);
        if ($errors = WhatsAppCloud::save($v)) return back()->withErrors($errors);
        AuditLog::record('settings.whatsapp_updated', 'whatsapp_cloud', ['token_changed' => !empty($v['access_token'])], $request->user()->id);
        if (WhatsAppCloud::token() && (WhatsAppCloud::raw()['phone_number_id'] ?? '')) {
            $check = WhatsAppCloud::check();
            if (!$check['ok']) return back()->withErrors(['access_token' => $check['message']]);
            return back()->with('success', $check['message']);
        }
        return back()->with('success', 'Saved.');
    }

    public function templates(Request $request): JsonResponse
    {
        abort_unless($request->user()->isAdmin(), 403);
        $r = WhatsAppCloud::createTemplates();
        return response()->json($r + ['settings' => WhatsAppCloud::status()]);
    }

    public function test(Request $request): JsonResponse
    {
        abort_unless($request->user()->isAdmin(), 403);
        $to = DeliveryService::normalizePhone((string)$request->input('to'));
        if (!preg_match('/^\+[1-9]\d{7,14}$/', $to)) return response()->json(['ok' => false, 'message' => 'Use the full number with country code, like +234 803 555 0142.']);
        $check = WhatsAppCloud::check();
        if (!$check['ok']) return response()->json($check);
        try {
            if (WhatsAppCloud::approved('giftnify_gift_arrived')) {
                WhatsAppCloud::sendTemplate($to, 'giftnify_gift_arrived', [explode(' ', $request->user()->name)[0], 'This is a test from Giftnify Admin.'], 'gift/demo');
                return response()->json(['ok' => true, 'message' => 'Sent the "gift arrived" template. Check WhatsApp on that phone.']);
            }
            WhatsAppCloud::sendText($to, 'Giftnify WhatsApp is connected 🎉 Gift messages start once Meta approves the templates.');
            return response()->json(['ok' => true, 'message' => 'Sent a plain test message. It only arrives if that number messaged Giftnify in the last 24 hours; templates are still waiting for Meta.']);
        } catch (\Throwable $e) {
            return response()->json(['ok' => false, 'message' => $e->getMessage()]);
        }
    }
}
