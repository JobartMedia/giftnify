<?php

namespace App\Http\Controllers;

use App\Services\Notify;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The bell: GET the latest, POST to mark them read (website and app). */
class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $u = $request->user();
        return response()->json(['items' => Notify::list($u), 'unread' => Notify::unread($u)]);
    }

    public function read(Request $request): JsonResponse
    {
        $v = $request->validate(['ids' => 'nullable|array|max:100', 'ids.*' => 'integer']);
        Notify::markRead($request->user(), $v['ids'] ?? null);
        return response()->json(['ok' => true, 'unread' => Notify::unread($request->user())]);
    }
}
