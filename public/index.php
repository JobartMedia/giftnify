<?php

use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

/*
 * Where the app lives. Normal layout: this folder is "public" inside the app.
 * cPanel layout: this folder is "public_html" and the app sits next to it in
 * a folder called "giftnify" (home/USER/giftnify).
 */
$base = file_exists(__DIR__.'/../bootstrap/app.php') ? __DIR__.'/..' : __DIR__.'/../giftnify';

// Determine if the application is in maintenance mode...
if (file_exists($maintenance = $base.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

// Register the Composer autoloader...
require $base.'/vendor/autoload.php';

// Bootstrap Laravel and handle the request...
$app = require_once $base.'/bootstrap/app.php';
$app->usePublicPath(__DIR__);
$app->handleRequest(Request::capture());
