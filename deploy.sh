#!/bin/bash
# Update giftnify.app to main@14f50d8. Keeps .env, uploads and the database.
set -u
APP=/home/jobabapm/giftnify.app/giftnify
WEB=/home/jobabapm/giftnify.app/public_html
C=14f50d8
RAW=https://raw.githubusercontent.com/JobartMedia/giftnify
cd "$APP" || exit 1
FILES="app/Http/Controllers/Admin/ContentController.php app/Http/Controllers/Api/AppApiController.php app/Http/Controllers/CreatorController.php app/Http/Controllers/OgImageController.php app/Http/Controllers/ProfileController.php app/Http/Controllers/RevealController.php app/Http/Controllers/WhisperLinkController.php app/Jobs/DeliverGift.php app/Models/Gift.php app/Models/User.php app/Services/GuessGame.php app/Services/OgImage.php app/Services/PaidReveal.php app/Services/Profiles.php app/Services/WhisperLinks.php app/Services/Whispers.php app/Support/Meta.php app/Support/WhisperTypes.php database/migrations/2026_12_13_000001_rename_sorry_occasion_label.php database/migrations/2026_12_13_000002_gift_links_for_all_guest_whispers_rounds.php database/seeders/DatabaseSeeder.php resources/fonts/Bricolage-ExtraBold.ttf resources/fonts/Manrope-Bold.ttf resources/fonts/Manrope-Medium.ttf resources/views/app.blade.php resources/views/emails/sorry-answer.blade.php routes/api.php routes/web.php"
fail=0
for f in $FILES; do
  mkdir -p "$(dirname "$f")"
  curl -fsSL "$RAW/$C/$f" -o "$f.new" && mv "$f.new" "$f" || { echo "FAILED $f"; fail=1; }
done
[ $fail = 0 ] || { echo "Stopped: some files failed to download."; exit 1; }
echo "PHP files updated."

# Website build (public/build): put it wherever the live manifest is.
curl -fsSL "$RAW/deploy-build/build.tar.gz" -o /tmp/giftnify-build.tgz || { echo "FAILED build download"; exit 1; }
STAMP=$(date +%s)
for d in "$WEB" "$APP/public"; do
  if [ -f "$d/build/manifest.json" ]; then
    mv "$d/build" "$d/build.prev-$STAMP" && tar -xzf /tmp/giftnify-build.tgz -C "$d" && echo "Build updated in $d (old one kept as build.prev-$STAMP)"
  fi
done

mkdir -p storage/app/og
php -r 'echo extension_loaded("gd") ? "GD ok\n" : "GD MISSING\n";'
php artisan migrate --force
php artisan optimize:clear >/dev/null && echo "Caches cleared."
echo "DONE"
