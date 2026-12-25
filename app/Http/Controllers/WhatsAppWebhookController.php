<?php

namespace App\Http\Controllers;

use App\Models\CmsSetting;
use App\Models\Gift;
use App\Services\WhatsAppCloud;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Meta's WhatsApp webhook (callback URL shown in Admin → WhatsApp).
 * GET: Meta checks the verify token. POST: message statuses (a failed
 * delivery marks the gift failed so the sender can share the link) and
 * template approvals. Signed with the app secret (X-Hub-Signature-256).
 */
class WhatsAppWebhookController extends Controller
{
    public function verify(Request $request)
    {
        if ($request->query('hub_mode') === 'subscribe' && hash_equals(WhatsAppCloud::verifyToken(), (string)$request->query('hub_verify_token'))) {
            return response((string)$request->query('hub_challenge'), 200)->header('Content-Type', 'text/plain');
        }
        return response('Forbidden', 403);
    }

    public function handle(Request $request)
    {
        $payload = $request->getContent();
        if (!WhatsAppCloud::validSignature($payload, $request->header('X-Hub-Signature-256'))) {
            return response('Invalid signature', 401);
        }
        $json = json_decode($payload, true) ?: [];
        foreach ((array)($json['entry'] ?? []) as $entry) {
            foreach ((array)($entry['changes'] ?? []) as $change) {
                $value = (array)($change['value'] ?? []);
                if (($change['field'] ?? '') === 'message_template_status_update') {
                    $this->templateStatus($value);
                    continue;
                }
                foreach ((array)($value['statuses'] ?? []) as $st) {
                    if (($st['status'] ?? '') !== 'failed') continue;
                    $token = Cache::get('wa-msg:' . ($st['id'] ?? ''));
                    $why = (string)($st['errors'][0]['error_data']['details'] ?? $st['errors'][0]['title'] ?? 'WhatsApp could not deliver it.');
                    if ($token) {
                        Gift::where('token', $token)->update(['delivery_status' => 'failed', 'delivery_error' => mb_substr('WhatsApp: ' . $why, 0, 250)]);
                    }
                    Log::info('WhatsApp message failed', ['reason' => $why]);
                }
            }
        }
        return response('ok', 200);
    }

    private function templateStatus(array $v): void
    {
        $name = (string)($v['message_template_name'] ?? '');
        $event = (string)($v['event'] ?? '');
        if (!str_starts_with($name, 'giftnify_') || $event === '') return;
        $s = WhatsAppCloud::raw();
        $s['templates'][$name] = $event; // APPROVED / REJECTED / PAUSED / DISABLED…
        CmsSetting::updateOrCreate(['key' => WhatsAppCloud::SETTING], ['value' => $s]);
    }
}
