<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use App\Http\Middleware\HandleInertiaRequests;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        // Correct client IPs (rate limits) and https detection behind a proxy/CDN.
        $middleware->trustProxies(at: '*');
        $middleware->append(\App\Http\Middleware\SecurityHeaders::class);

        $middleware->web(append: [
            HandleInertiaRequests::class,
            \Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets::class,
        ]);

        $middleware->alias([
            'admin' => \App\Http\Middleware\AdminMiddleware::class,
            'account' => \App\Http\Middleware\RequireAccount::class,
        ]);

        $middleware->validateCsrfTokens(except: [
            'api/webhook/*',
            'api/public/payments/webhook/*',
            'webhook/*',
            'email/unsubscribe/*',
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // The app's API always gets JSON errors (never an HTML error page or a login redirect).
        $exceptions->shouldRenderJsonWhen(fn ($request) => $request->is('api/*') || $request->expectsJson());
        // A missing page during in-site navigation reloads as the full branded error page (not Inertia's pop-up).
        $exceptions->respond(function ($response, $e, $request) {
            if ($request->isMethod('GET') && $request->header('X-Inertia') && in_array($response->getStatusCode(), [403, 404, 500, 503], true)) {
                return \Inertia\Inertia::location($request->fullUrl());
            }
            return $response;
        });
    })->create();
