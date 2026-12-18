<?php

use App\Http\Controllers\Api\AppApiController;
use App\Http\Controllers\GiftController;
use App\Http\Controllers\GiftSenseController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\RedemptionController;
use App\Http\Controllers\RevealController;
use App\Http\Controllers\WalletController;
use App\Http\Middleware\OptionalApiUser;
use Illuminate\Support\Facades\Route;

// Public payment webhooks (exempt from CSRF)
Route::post('/webhook/{provider}', [PaymentController::class, 'webhook'])->name('api.webhook');
Route::post('/public/payments/webhook/{provider}', [PaymentController::class, 'webhook'])->name('api.public_webhook');

/*
 | App API (v1) — the Giftnify app reads and writes the same data as the website.
 | Sign-in returns a token; send it as "Authorization: Bearer <token>".
 */
Route::prefix('v1')->name('api.v1.')->middleware(OptionalApiUser::class)->group(function () {
    // Accounts
    Route::post('/auth/register', [AppApiController::class, 'register'])->middleware('throttle:10,1');
    Route::post('/auth/login', [AppApiController::class, 'login'])->middleware('throttle:20,1');
    Route::post('/auth/google/start', [\App\Http\Controllers\GoogleController::class, 'appLoginStart'])->middleware('throttle:10,1');
    Route::post('/auth/google/poll', [AppApiController::class, 'googleLoginPoll'])->middleware('throttle:90,1');
    Route::post('/auth/forgot-password', [AppApiController::class, 'forgotPassword'])->middleware('throttle:5,1');

    // Shared content
    Route::get('/content', [AppApiController::class, 'content']);
    Route::get('/leaderboard', [\App\Http\Controllers\LeaderboardController::class, 'show']);
    Route::get('/banks', [AppApiController::class, 'banks']);
    Route::post('/support', [AppApiController::class, 'support']);

    // AI helpers
    Route::post('/ai/write-message', [GiftSenseController::class, 'writeMessage'])->middleware('account:ai');
    Route::post('/ai/ideas', [GiftSenseController::class, 'generate'])->middleware('account:ai');
    Route::get('/ai/genie', [\App\Http\Controllers\GenieController::class, 'status']);
    Route::post('/ai/genie', [\App\Http\Controllers\GenieController::class, 'chat'])->middleware('throttle:12,1')->middleware('account:ai');
    Route::post('/ai/whisper', [\App\Http\Controllers\GenieController::class, 'whisper'])->middleware('throttle:12,1')->middleware('account:ai');
    Route::post('/ai/hint', [GiftController::class, 'hint'])->middleware('account:ai');

    // Opening a gift: anyone with the link sees it sealed; opening it needs an account (demo gifts excepted)
    Route::get('/gifts/{token}/sealed', [RevealController::class, 'showJson']);
    Route::post('/gifts/{token}/status', [RevealController::class, 'updateStatus'])->middleware('account:receive');
    Route::post('/gifts/{token}/reveal', [RevealController::class, 'reveal'])->middleware('account:receive');
    Route::post('/gifts/{token}/forgive', [RevealController::class, 'forgive'])->middleware('account:receive');
    Route::post('/gifts/{token}/answer', [RevealController::class, 'forgive'])->middleware('account:receive');
    Route::post('/gifts/{token}/guess', [RevealController::class, 'guess'])->middleware('account:receive');
    Route::post('/gifts/{token}/reply', [RevealController::class, 'reply'])->middleware('account:receive');
    Route::post('/gifts/{token}/code', [RevealController::class, 'sendCode'])->middleware('account:receive');
    Route::post('/gifts/{token}/code/verify', [RevealController::class, 'verifyCode'])->middleware('account:receive');
    Route::post('/gifts/{token}/reveal-sender', [\App\Http\Controllers\WhisperLinkController::class, 'buyReveal'])->middleware(['account:receive', 'throttle:10,1']);
    Route::get('/w/{username}', [\App\Http\Controllers\WhisperLinkController::class, 'showJson'])->where('username', '[A-Za-z0-9_]{3,30}');
    Route::post('/w/{username}', [\App\Http\Controllers\WhisperLinkController::class, 'send'])->where('username', '[A-Za-z0-9_]{3,30}')->middleware(['throttle:10,1']);
    Route::get('/gifts/catalog', [\App\Http\Controllers\PhysicalGiftController::class, 'catalog'])->middleware('throttle:60,1');
    Route::post('/gifts/{token}/delivery', [\App\Http\Controllers\PhysicalGiftController::class, 'delivery'])->middleware(['account:receive', 'throttle:20,1']);
    Route::post('/gifts/{token}/received', [\App\Http\Controllers\PhysicalGiftController::class, 'received'])->middleware(['account:receive', 'throttle:20,1']);
    Route::post('/redeem', [RedemptionController::class, 'redeem'])->middleware('account:receive');
    Route::post('/verify-bank', [RedemptionController::class, 'verifyBank'])->middleware('account:receive');

    // Signed in
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/auth/logout', [AppApiController::class, 'logout']);
        Route::get('/me', [AppApiController::class, 'showMe']);
        Route::patch('/me', [AppApiController::class, 'updateMe']);

        Route::get('/gifts', [AppApiController::class, 'myGifts']);
        Route::post('/gifts', [GiftController::class, 'store'])->middleware('throttle:20,1');
        Route::post('/whispers', [\App\Http\Controllers\WhisperController::class, 'store'])->middleware('throttle:20,1');
        Route::get('/me/inbox', [\App\Http\Controllers\WhisperLinkController::class, 'inboxJson']);
        Route::get('/me/notifications', [\App\Http\Controllers\NotificationController::class, 'index'])->middleware('throttle:120,1');
        Route::post('/me/notifications/read', [\App\Http\Controllers\NotificationController::class, 'read'])->middleware('throttle:60,1');
        Route::post('/me/verify-email', [\App\Http\Controllers\EmailVerificationController::class, 'resend'])->middleware('throttle:3,10');
        Route::get('/me/profile', [\App\Http\Controllers\ProfileController::class, 'show']);
        Route::post('/me/profile', [\App\Http\Controllers\ProfileController::class, 'update'])->middleware('throttle:20,1');
        Route::get('/username/check', [\App\Http\Controllers\ProfileController::class, 'check'])->middleware('throttle:60,1');
        Route::get('/people/search', [\App\Http\Controllers\ProfileController::class, 'search'])->middleware('throttle:60,1');
        Route::post('/whispers/claim', [\App\Http\Controllers\WhisperLinkController::class, 'claim'])->middleware('throttle:20,1');
        Route::patch('/me/whisper-link', [\App\Http\Controllers\WhisperLinkController::class, 'settings'])->middleware('throttle:30,1');
        Route::post('/promo/check', [AppApiController::class, 'checkPromo']);
        Route::post('/checkout/{token}/quote', [PaymentController::class, 'quote']);
        Route::post('/checkout/{token}/start', [PaymentController::class, 'apiStart']);
        Route::get('/payments/{reference}', [PaymentController::class, 'apiStatus']);

        Route::get('/wallet', [WalletController::class, 'show']);
        Route::post('/wallet/withdraw', [WalletController::class, 'withdraw']);
        Route::post('/gifts/{token}/claim', [WalletController::class, 'claim']);

        Route::get('/me/welcome', fn (\Illuminate\Http\Request $r) => response()->json(['profile' => \App\Http\Controllers\WelcomeController::profile($r->user()), 'people' => $r->user()->contacts()->count()]));
        Route::post('/me/welcome', [\App\Http\Controllers\WelcomeController::class, 'saveProfile'])->middleware('throttle:20,1');
        Route::post('/me/onboarded', [\App\Http\Controllers\WelcomeController::class, 'done']);
        Route::post('/me/birthday', [\App\Http\Controllers\LeaderboardController::class, 'birthday'])->middleware('throttle:20,1');
        Route::get('/contacts', [AppApiController::class, 'contacts']);
        Route::post('/contacts', [AppApiController::class, 'storeContact']);
        Route::get('/integrations/google', [\App\Http\Controllers\GoogleController::class, 'status']);
        Route::post('/integrations/google/link', [\App\Http\Controllers\GoogleController::class, 'appLink'])->middleware('throttle:10,1');
        Route::get('/integrations/google/contacts', [\App\Http\Controllers\GoogleController::class, 'contacts'])->middleware('throttle:10,1');
        Route::post('/integrations/google/calendar', [\App\Http\Controllers\GoogleController::class, 'calendar'])->middleware('throttle:10,1');
        Route::post('/integrations/google/sync', [\App\Http\Controllers\GoogleController::class, 'sync'])->middleware('throttle:6,1');
        Route::delete('/integrations/google', [\App\Http\Controllers\GoogleController::class, 'disconnect']);
        Route::post('/contacts/import', [AppApiController::class, 'importContacts'])->middleware('throttle:10,1');
        Route::delete('/contacts/{id}', [AppApiController::class, 'destroyContact']);
    });
});
