#!/bin/bash
# Update giftnify.app to main@8716b2f (notification bell + email confirmation). Keeps .env, uploads and the database.
set -u
APP=/home/jobabapm/giftnify.app/giftnify
WEB=/home/jobabapm/giftnify.app/public_html
C=8716b2f
RAW=https://raw.githubusercontent.com/JobartMedia/giftnify
cd "$APP" || exit 1
fail=0
get() { mkdir -p "$(dirname "$2")"; curl -fsSL "$RAW/$C/$1" -o "$2.new" && mv "$2.new" "$2" || { echo "FAILED $1"; fail=1; }; }
for f in app/Http/Controllers/Api/AppApiController.php app/Http/Controllers/AuthController.php app/Http/Controllers/EmailVerificationController.php app/Http/Controllers/NotificationController.php app/Http/Controllers/RevealController.php app/Http/Controllers/WalletController.php app/Http/Middleware/HandleInertiaRequests.php app/Jobs/DeliverGift.php app/Jobs/NotifySender.php app/Models/User.php app/Services/Notify.php app/Services/PaidReveal.php app/Services/WhisperLinks.php app/Services/Whispers.php database/migrations/2026_12_14_000001_create_user_notifications.php routes/api.php routes/web.php; do get "$f" "$APP/$f"; done
for f in ; do
  get "public/$f" "$WEB/$f"
  [ -d "$APP/public" ] && get "public/$f" "$APP/public/$f"
done
[ $fail = 0 ] || { echo "Stopped: some files failed to download."; exit 1; }
echo "Files updated."
curl -fsSL "$RAW/deploy-build/build.tar.gz" -o /tmp/giftnify-build.tgz || { echo "FAILED build download"; exit 1; }
STAMP=$(date +%s)
for d in "$WEB" "$APP/public"; do
  if [ -f "$d/build/manifest.json" ]; then
    mv "$d/build" "$d/build.prev-$STAMP" && tar -xzf /tmp/giftnify-build.tgz -C "$d" && echo "Build updated in $d"
  fi
done
php artisan migrate --force
php artisan optimize:clear >/dev/null
php artisan optimize && echo "Caches built."
echo DONE
