#!/bin/bash
# Read-only speed check for giftnify.app
W=/home/jobabapm/giftnify.app/public_html
A=/home/jobabapm/giftnify.app/giftnify
JS=$(grep -o '"file": *"assets/app-[^"]*\.js"' $W/build/manifest.json | head -1 | sed 's/.*"assets/assets/;s/"$//')
CSS=$(ls $W/build/assets | grep -m1 '^app-.*\.css$')
for u in / /w/amosgift /@amosgift /build/$JS /build/assets/$CSS /og/w/amosgift.png; do
  curl -s -o /dev/null -H 'Accept-Encoding: gzip, br' -w "$u  code=%{http_code} ttfb=%{time_starttransfer}s total=%{time_total}s bytes=%{size_download}\n" "https://giftnify.app$u"
done
echo "--- asset headers"; curl -sI -H 'Accept-Encoding: gzip' "https://giftnify.app/build/$JS" | grep -iE 'encoding|cache-control|expires'
echo "--- page headers"; curl -sI -H 'Accept-Encoding: gzip' https://giftnify.app/ | grep -iE 'encoding|cache-control|x-litespeed|server'
echo "--- laravel caches"; ls $A/bootstrap/cache/
echo "--- env"; grep -E '^(APP_DEBUG|APP_ENV|CACHE_STORE|SESSION_DRIVER|QUEUE_CONNECTION|LOG_LEVEL)=' $A/.env
echo "--- php"; php -r 'echo "opcache=", (int)ini_get("opcache.enable"), " ", PHP_VERSION, "\n";'
echo "--- htaccess"; grep -ciE 'deflate|expires|gzip|Cache-Control' $W/.htaccess
echo "--- head of page"; curl -s https://giftnify.app/ | grep -oE '<(link|script)[^>]+>' | head -20
