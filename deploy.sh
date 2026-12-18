#!/bin/bash
# Update giftnify.app to main@0779b8b (PDF update: dark mode, zodiac, sounds, socials, physical gifts). Keeps .env, uploads and the database.
set -u
APP=/home/jobabapm/giftnify.app/giftnify
WEB=/home/jobabapm/giftnify.app/public_html
C=0779b8b
RAW=https://raw.githubusercontent.com/JobartMedia/giftnify
cd "$APP" || exit 1
fail=0
get() { mkdir -p "$(dirname "$2")"; curl -fsSL "$RAW/$C/$1" -o "$2.new" && mv "$2.new" "$2" || { echo "FAILED $1"; fail=1; }; }
for f in app/Support/Zodiac.php app/Services/SiteContent.php app/Services/Profiles.php app/Http/Controllers/CreatorController.php app/Http/Controllers/Api/AppApiController.php app/Http/Controllers/Admin/ContentController.php resources/views/app.blade.php app/Http/Controllers/Admin/VendorsController.php app/Http/Controllers/GiftController.php app/Http/Controllers/PhysicalGiftController.php app/Http/Controllers/RedemptionController.php app/Http/Controllers/RevealController.php app/Http/Controllers/VendorController.php app/Models/GiftOrder.php app/Models/Vendor.php app/Models/VendorProduct.php app/Services/PaymentService.php app/Services/PhysicalGifts.php app/Services/WalletService.php database/migrations/2026_12_18_000001_create_physical_gifts.php routes/api.php routes/console.php routes/web.php; do get "$f" "$APP/$f"; done
for f in sounds/notify.mp3 sounds/whisper.mp3; do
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
