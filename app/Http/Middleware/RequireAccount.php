<?php

namespace App\Http\Middleware;

use App\Services\SiteContent;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sending, opening (receiving) gifts and the AI need an account; browsing doesn't.
 * Works for website sessions and app tokens. Demo gifts stay open to everyone.
 * Admin → Site content → "require_account" switches it off.
 */
class RequireAccount
{
    public function handle(Request $request, Closure $next, string $what = 'this'): Response
    {
        if (!(SiteContent::features()['require_account'] ?? true)) return $next($request);
        if (str_starts_with((string)$request->route('token'), 'demo')) return $next($request);

        $user = $request->user() ?? Auth::guard('sanctum')->user();
        if ($user) {
            Auth::setUser($user);
            return $next($request);
        }

        $message = match ($what) {
            'receive' => 'Create a free Giftnify account to open your gift.',
            'ai' => 'Create a free Giftnify account to use GiftGenie.',
            default => 'Create a free Giftnify account to send a gift.',
        };
        if ($request->expectsJson() || $request->is('api/*')) {
            return response()->json(['message' => $message, 'needs_account' => true], 401);
        }
        $back = $request->headers->get('referer') ?: url('/');
        $path = parse_url($back, PHP_URL_PATH) ?: '/';
        return redirect('/register?redirect=' . urlencode($path))->with('error', $message);
    }
}
