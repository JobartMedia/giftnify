<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\GiftController;
use App\Http\Controllers\GiftSenseController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\OccasionsController;
use App\Http\Controllers\PasswordController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\RedemptionController;
use App\Http\Controllers\RevealController;
use App\Http\Controllers\WalletController;
use Illuminate\Support\Facades\Route;

// Public Static & Information Pages
Route::get('/', [HomeController::class, 'index'])->name('home');
Route::get('/demo', [HomeController::class, 'demo'])->name('demo');
Route::get('/help', [HomeController::class, 'help'])->name('help');
Route::get('/privacy', [HomeController::class, 'privacy'])->name('privacy');
Route::get('/terms', [HomeController::class, 'terms'])->name('terms');

// Gift Creation Wizard (Public draftable, auth validated on submit)
Route::get('/create', [GiftController::class, 'create'])->name('gifts.create');
Route::post('/create', [GiftController::class, 'store'])->middleware('account:send')->name('gifts.store');

// Gift Checkout & Payments
Route::get('/payment/callback/{reference}', [PaymentController::class, 'callback'])->name('payments.callback');

// Public Mystery Reveal & Redemption (Tokens can be opened by anyone with the link)
Route::get('/gift/{token}', [RevealController::class, 'show'])->name('reveal.show');
Route::post('/gift/{token}/status', [RevealController::class, 'updateStatus'])->name('reveal.status')->middleware('account:receive');
Route::post('/gift/{token}/reveal', [RevealController::class, 'reveal'])->name('reveal.open')->middleware('account:receive');
Route::post('/gift/{token}/forgive', [RevealController::class, 'forgive'])->name('reveal.forgive')->middleware('account:receive');
Route::post('/gift/{token}/answer', [RevealController::class, 'forgive'])->name('reveal.answer')->middleware('account:receive');
Route::post('/gift/{token}/guess', [RevealController::class, 'guess'])->name('reveal.guess')->middleware('account:receive');
Route::post('/gift/{token}/reply', [RevealController::class, 'reply'])->name('reveal.reply')->middleware('account:receive');
Route::post('/gift/{token}/code', [RevealController::class, 'sendCode'])->name('reveal.code')->middleware('account:receive');
Route::post('/gift/{token}/code/verify', [RevealController::class, 'verifyCode'])->name('reveal.code.verify')->middleware('account:receive');
Route::post('/gift-hint', [GiftController::class, 'hint'])->name('gifts.hint')->middleware('account:ai');
// Physical gifts: catalog for senders, delivery step for receivers
Route::get('/gifts/catalog', [\App\Http\Controllers\PhysicalGiftController::class, 'catalog'])->middleware('throttle:60,1');
Route::post('/gift/{token}/delivery', [\App\Http\Controllers\PhysicalGiftController::class, 'delivery'])->middleware(['account:receive', 'throttle:20,1']);
Route::post('/gift/{token}/received', [\App\Http\Controllers\PhysicalGiftController::class, 'received'])->middleware(['account:receive', 'throttle:20,1']);
Route::post('/gift/redeem', [RedemptionController::class, 'redeem'])->name('reveal.redeem')->middleware('account:receive');
Route::post('/gift/verify-bank', [RedemptionController::class, 'verifyBank'])->name('reveal.verify_bank')->middleware('account:receive');

Route::post('/gift/{token}/reveal-sender', [\App\Http\Controllers\WhisperLinkController::class, 'buyReveal'])->middleware(['account:receive', 'throttle:10,1']);

// Email unsubscribe (signed links in every email) and Brevo bounce/complaint webhook.
Route::get('/email/unsubscribe/{e}', [\App\Http\Controllers\EmailPreferencesController::class, 'show'])->middleware('signed')->name('email.unsubscribe');
Route::post('/email/unsubscribe/{e}', [\App\Http\Controllers\EmailPreferencesController::class, 'unsubscribe'])->middleware(['signed', 'throttle:30,1']);
Route::get('/webhook/whatsapp', [\App\Http\Controllers\WhatsAppWebhookController::class, 'verify'])->middleware('throttle:60,1');
Route::post('/webhook/whatsapp', [\App\Http\Controllers\WhatsAppWebhookController::class, 'handle'])->middleware('throttle:600,1');
Route::post('/webhook/resend', [\App\Http\Controllers\EmailPreferencesController::class, 'resend'])->middleware('throttle:120,1');
Route::post('/webhook/brevo/{token}', [\App\Http\Controllers\EmailPreferencesController::class, 'brevo'])->middleware('throttle:120,1');

// Confirm-your-email link (signed; works without being signed in)
Route::get('/email/verify/{id}/{hash}', [\App\Http\Controllers\EmailVerificationController::class, 'verify'])->middleware(['signed', 'throttle:20,1'])->name('verification.verify');
// Link-preview pictures
Route::get('/og/w/{username}.{ext}', [\App\Http\Controllers\OgImageController::class, 'whisper'])->where(['username' => '[A-Za-z0-9_]{3,30}', 'ext' => 'jpg|png'])->middleware('throttle:60,1');
Route::get('/og/u/{username}.{ext}', [\App\Http\Controllers\OgImageController::class, 'gift'])->where(['username' => '[A-Za-z0-9_]{3,30}', 'ext' => 'jpg|png'])->middleware('throttle:60,1');
// Personal whisper links, like NGL: giftnify.app/w/name
Route::get('/w/{username}', [\App\Http\Controllers\WhisperLinkController::class, 'show'])->where('username', '[A-Za-z0-9_]{3,30}')->name('whisper.link');
Route::post('/w/{username}', [\App\Http\Controllers\WhisperLinkController::class, 'send'])->where('username', '[A-Za-z0-9_]{3,30}')->middleware(['throttle:10,1']);

// Creator gift links: giftnify.app/@name
Route::get('/@{username}', [\App\Http\Controllers\CreatorController::class, 'show'])
    ->where('username', '[A-Za-z0-9_]{3,30}')->name('creator.show');

// Google Contacts + Calendar
Route::get('/media/music/{id}', [\App\Http\Controllers\Admin\ContentController::class, 'musicFile'])->where('id', 'u[a-z0-9]{10}')->name('music.file');
Route::get('/auth/google', [\App\Http\Controllers\GoogleController::class, 'login'])->middleware('throttle:20,1')->name('google.login');
Route::get('/integrations/google/callback', [\App\Http\Controllers\GoogleController::class, 'callback'])->name('google.callback');
Route::get('/integrations/google/app/{user}', [\App\Http\Controllers\GoogleController::class, 'appStart'])->middleware('signed')->name('google.app-start');

// Whisper: anonymous messages (crush, sorry, birthday…) with an optional gift
Route::get('/whisper', [\App\Http\Controllers\WhisperController::class, 'index'])->name('whisper');
Route::get('/whisper/apology', fn (\Illuminate\Http\Request $r) => redirect('/whisper/sorry' . ($r->getQueryString() ? '?' . $r->getQueryString() : '')));
Route::get('/whisper/{type}', [\App\Http\Controllers\WhisperController::class, 'compose'])->where('type', '[a-z]+')->name('whisper.compose');
Route::get('/sorry', fn (\Illuminate\Http\Request $r) => redirect('/whisper/sorry' . ($r->query('to') ? '?to=' . urlencode((string)$r->query('to')) : '')))->name('sorry');

// Birthday leaderboard (public board; your rank needs sign-in)
Route::get('/leaderboard', [\App\Http\Controllers\LeaderboardController::class, 'index'])->name('leaderboard');

// GiftSense AI
Route::get('/giftsense', [GiftSenseController::class, 'index'])->name('giftsense.index');
Route::post('/giftsense/generate', [GiftSenseController::class, 'generate'])->name('giftsense.generate')->middleware('account:ai');
Route::post('/giftsense/write-message', [GiftSenseController::class, 'writeMessage'])->name('giftsense.write_message')->middleware('account:ai');
Route::get('/genie/status', [\App\Http\Controllers\GenieController::class, 'status']);
Route::post('/genie/chat', [\App\Http\Controllers\GenieController::class, 'chat'])->middleware('throttle:12,1')->middleware('account:ai');
Route::post('/genie/whisper', [\App\Http\Controllers\GenieController::class, 'whisper'])->middleware('throttle:12,1')->middleware('account:ai');

// Occasions & Calendar
Route::get('/occasions', [OccasionsController::class, 'index'])->name('occasions.index');

// Auth Routes
Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
    Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
    Route::get('/forgot-password', [PasswordController::class, 'showForgot'])->name('password.request');
    Route::post('/forgot-password', [PasswordController::class, 'sendLink'])->middleware('throttle:5,1')->name('password.email');
    Route::get('/reset-password/{token}', [PasswordController::class, 'showReset'])->name('password.reset');
    Route::post('/reset-password', [PasswordController::class, 'reset'])->middleware('throttle:10,1')->name('password.update');
});

Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth')->name('logout');

// Authenticated User Routes
Route::middleware('auth')->group(function () {
    Route::get('/activity', [GiftController::class, 'index'])->name('gifts.index');

    // Checkout needs an account so the sender can track the gift and read replies
    Route::get('/checkout/{token}', [PaymentController::class, 'checkout'])->name('gifts.checkout');
    Route::post('/checkout/{token}/quote', [PaymentController::class, 'quote'])->name('gifts.quote');
    Route::post('/payment/start', [PaymentController::class, 'start'])->name('payments.start');
    Route::get('/gifts/{token}/success', [PaymentController::class, 'success'])->name('gifts.success');

    // My gift link (creator)
    Route::get('/notifications', [\App\Http\Controllers\NotificationController::class, 'index'])->middleware('throttle:120,1');
    Route::post('/notifications/read', [\App\Http\Controllers\NotificationController::class, 'read'])->middleware('throttle:60,1');
    Route::post('/email/verification-notification', [\App\Http\Controllers\EmailVerificationController::class, 'resend'])->middleware('throttle:3,10')->name('verification.send');
    Route::get('/profile', [\App\Http\Controllers\ProfileController::class, 'edit'])->name('profile.edit');
    Route::post('/profile', [\App\Http\Controllers\ProfileController::class, 'update'])->middleware('throttle:20,1')->name('profile.update');
    Route::get('/username/check', [\App\Http\Controllers\ProfileController::class, 'check'])->middleware('throttle:60,1');
    Route::get('/people/search', [\App\Http\Controllers\ProfileController::class, 'search'])->middleware('throttle:60,1');
    Route::get('/creator', [\App\Http\Controllers\CreatorController::class, 'edit'])->name('creator.edit');
    Route::post('/creator', [\App\Http\Controllers\CreatorController::class, 'update'])->name('creator.update');
    Route::post('/account/currency', function (\Illuminate\Http\Request $r) {
        $v = $r->validate(['currency' => ['required', 'string', 'size:3', \Illuminate\Validation\Rule::exists('cms_currencies', 'code')->where('active', true)]]);
        $r->user()->forceFill(['preferred_currency' => $v['currency'], 'currency_chosen' => true])->save();
        return response()->json(['ok' => true]);
    })->middleware('throttle:30,1');
    Route::get('/welcome', [\App\Http\Controllers\WelcomeController::class, 'show'])->name('welcome');
    Route::post('/welcome/profile', [\App\Http\Controllers\WelcomeController::class, 'saveProfile'])->middleware('throttle:20,1');
    Route::post('/welcome/done', [\App\Http\Controllers\WelcomeController::class, 'done']);
    Route::post('/whispers', [\App\Http\Controllers\WhisperController::class, 'store'])->middleware('throttle:20,1')->name('whispers.store');
    Route::get('/inbox', [\App\Http\Controllers\WhisperLinkController::class, 'inbox'])->name('whisper.inbox');
    Route::post('/whispers/claim', [\App\Http\Controllers\WhisperLinkController::class, 'claim'])->middleware('throttle:20,1');
    Route::post('/inbox/link', [\App\Http\Controllers\WhisperLinkController::class, 'settings'])->middleware('throttle:30,1');
    Route::post('/leaderboard/birthday', [\App\Http\Controllers\LeaderboardController::class, 'birthday'])->middleware('throttle:20,1')->name('leaderboard.birthday');
    Route::post('/creator/gifts/{token}/wall', [\App\Http\Controllers\CreatorController::class, 'wall'])->name('creator.wall');

    // Partner vendors (physical gifts)
    Route::get('/vendor', [\App\Http\Controllers\VendorController::class, 'index'])->name('vendor.index');
    Route::post('/vendor', [\App\Http\Controllers\VendorController::class, 'save'])->middleware('throttle:20,1');
    Route::post('/vendor/products/{id?}', [\App\Http\Controllers\VendorController::class, 'saveProduct'])->whereNumber('id')->middleware('throttle:30,1');
    Route::delete('/vendor/products/{id}', [\App\Http\Controllers\VendorController::class, 'deleteProduct'])->whereNumber('id');
    Route::post('/vendor/orders/{id}', [\App\Http\Controllers\VendorController::class, 'order'])->whereNumber('id')->middleware('throttle:60,1');

    // Wallet
    Route::get('/wallet', [WalletController::class, 'index'])->name('wallet.index');
    Route::post('/wallet/withdraw', [WalletController::class, 'withdraw'])->name('wallet.withdraw');
    Route::post('/gift/{token}/claim', [WalletController::class, 'claim'])->name('wallet.claim');
    Route::post('/occasions/contacts', [OccasionsController::class, 'storeContact'])->name('contacts.store');
    Route::post('/occasions/contacts/import', [OccasionsController::class, 'import'])->middleware('throttle:10,1')->name('contacts.import');
    Route::get('/integrations/google/connect', [\App\Http\Controllers\GoogleController::class, 'connect'])->name('google.connect');
    Route::get('/integrations/google/contacts', [\App\Http\Controllers\GoogleController::class, 'contacts'])->middleware('throttle:10,1');
    Route::post('/integrations/google/calendar', [\App\Http\Controllers\GoogleController::class, 'calendar'])->middleware('throttle:10,1');
    Route::post('/integrations/google/sync', [\App\Http\Controllers\GoogleController::class, 'sync'])->middleware('throttle:6,1');
    Route::delete('/integrations/google', [\App\Http\Controllers\GoogleController::class, 'disconnect']);
    Route::get('/occasions/gift/{contact}', [\App\Http\Controllers\GoogleController::class, 'gift'])->name('occasions.gift');
    Route::post('/occasions/settings', [OccasionsController::class, 'settings'])->name('occasions.settings');
    Route::delete('/occasions/contacts/{id}', [OccasionsController::class, 'destroyContact'])->name('contacts.destroy');

    // Admin & Staff Area
    Route::middleware('admin')->prefix('admin')->name('admin.')->group(function () {
        Route::get('/', [AdminController::class, 'dashboard'])->name('dashboard');
        Route::get('/gifts', [AdminController::class, 'gifts'])->name('gifts');
        Route::patch('/gifts/{id}', [AdminController::class, 'updateGiftStatus'])->name('gifts.update');
        Route::get('/payments', [AdminController::class, 'payments'])->name('payments');
        Route::get('/settings/payments', [AdminController::class, 'paymentSettings'])->name('settings.payments');
        Route::post('/settings/payments', [AdminController::class, 'savePaymentSettings'])->name('settings.payments.save');
        Route::get('/settings/google', [AdminController::class, 'googleSettings'])->name('settings.google');
        Route::get('/settings/ai', [AdminController::class, 'aiSettings'])->name('settings.ai');
        Route::get('/settings/whatsapp', [\App\Http\Controllers\Admin\WhatsAppController::class, 'show'])->name('settings.whatsapp');
        Route::post('/settings/whatsapp', [\App\Http\Controllers\Admin\WhatsAppController::class, 'save'])->name('settings.whatsapp.save');
        Route::post('/settings/whatsapp/templates', [\App\Http\Controllers\Admin\WhatsAppController::class, 'templates'])->middleware('throttle:6,1');
        Route::post('/settings/whatsapp/test', [\App\Http\Controllers\Admin\WhatsAppController::class, 'test'])->middleware('throttle:6,1');
        Route::get('/settings/resend', [AdminController::class, 'resendSettings'])->name('settings.resend');
        Route::post('/settings/resend', [AdminController::class, 'saveResendSettings'])->name('settings.resend.save');
        Route::post('/settings/resend/test', [AdminController::class, 'testResend'])->middleware('throttle:6,1')->name('settings.resend.test');
        Route::post('/settings/resend/domain', [AdminController::class, 'resendDomain'])->middleware('throttle:10,1')->name('settings.resend.domain');
        Route::get('/settings/brevo', [AdminController::class, 'brevoSettings'])->name('settings.brevo');
        Route::post('/settings/brevo', [AdminController::class, 'saveBrevoSettings'])->name('settings.brevo.save');
        Route::post('/settings/brevo/test', [AdminController::class, 'testBrevo'])->middleware('throttle:6,1')->name('settings.brevo.test');
        Route::get('/content', [\App\Http\Controllers\Admin\ContentController::class, 'index'])->name('content');
        Route::post('/content/texts', [\App\Http\Controllers\Admin\ContentController::class, 'saveTexts']);
        Route::post('/content/whisper', [\App\Http\Controllers\Admin\ContentController::class, 'saveWhisper']);
        Route::post('/content/whisper/image', [\App\Http\Controllers\Admin\ContentController::class, 'whisperImage']);
        Route::delete('/content/whisper/image/{key}', [\App\Http\Controllers\Admin\ContentController::class, 'resetWhisperImage']);
        Route::post('/content/socials', [\App\Http\Controllers\Admin\ContentController::class, 'saveSocials']);
        Route::post('/content/sound', [\App\Http\Controllers\Admin\ContentController::class, 'saveSound']);
        Route::delete('/content/sound/{kind}', [\App\Http\Controllers\Admin\ContentController::class, 'resetSound']);
        Route::post('/content/music', [\App\Http\Controllers\Admin\ContentController::class, 'addMusic']);
        Route::post('/content/music/{id}', [\App\Http\Controllers\Admin\ContentController::class, 'toggleMusic']);
        Route::delete('/content/music/{id}', [\App\Http\Controllers\Admin\ContentController::class, 'deleteMusic']);
        Route::post('/settings/ai', [AdminController::class, 'saveAiSettings'])->name('settings.ai.save');
        Route::post('/settings/ai/test', [AdminController::class, 'testAi'])->middleware('throttle:10,1')->name('settings.ai.test');
        Route::post('/settings/google', [AdminController::class, 'saveGoogleSettings'])->name('settings.google.save');
        Route::post('/settings/payments/check', [AdminController::class, 'checkPaystack'])->middleware('throttle:10,1')->name('settings.payments.check');
        Route::get('/vendors', [\App\Http\Controllers\Admin\VendorsController::class, 'index'])->name('vendors');
        Route::post('/vendors/settings', [\App\Http\Controllers\Admin\VendorsController::class, 'settings']);
        Route::post('/vendors/{id}', [\App\Http\Controllers\Admin\VendorsController::class, 'vendor'])->whereNumber('id');
        Route::post('/vendors/products/{id}', [\App\Http\Controllers\Admin\VendorsController::class, 'product'])->whereNumber('id');
        Route::post('/vendors/orders/{id}', [\App\Http\Controllers\Admin\VendorsController::class, 'order'])->whereNumber('id');
        Route::get('/promos', [AdminController::class, 'promos'])->name('promos');
        Route::post('/promos', [AdminController::class, 'storePromo'])->name('promos.store');
        Route::get('/redemptions', [AdminController::class, 'redemptions'])->name('redemptions');
        Route::get('/withdrawals', [AdminController::class, 'withdrawals'])->name('withdrawals');
        Route::patch('/withdrawals/{id}', [AdminController::class, 'updateWithdrawal'])->name('withdrawals.update');
        Route::post('/withdrawals/{id}/send', [AdminController::class, 'sendWithdrawal'])->middleware('throttle:30,1')->name('withdrawals.send');
        Route::post('/withdrawals/{id}/verify', [AdminController::class, 'verifyWithdrawal'])->middleware('throttle:30,1')->name('withdrawals.verify');
        Route::patch('/redemptions/{id}', [AdminController::class, 'updateRedemptionStatus'])->name('redemptions.update');
    });
});
