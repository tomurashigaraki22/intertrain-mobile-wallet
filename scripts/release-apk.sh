#!/usr/bin/env bash
# Build a signed release APK on EAS and publish it to the WorldStreet Store (beta track).
# Use for native changes: new native modules, Expo SDK upgrades, app.json changes. Bump "version" in app.json first
# when the native side changed, so OTA updates for the old version don't reach the new APK.
#   npm run release:apk -- "What changed"            upload + publish to beta at 100%
#   ROLLOUT=10 npm run release:apk -- "What changed"  publish to 10% first
set -euo pipefail
cd "$(dirname "$0")/.."
NOTES="${1:-Bug fixes and improvements}"
[ -f ~/.config/worldstore/kashwallet.env ] && source ~/.config/worldstore/kashwallet.env
: "${WORLDSTORE_KEY:?set WORLDSTORE_KEY (see docs/RELEASING.md)}" "${WORLDSTORE_APP_ID:?}" "${WORLDSTORE_URL:=https://store.worldstreetgold.com}"
export WORLDSTORE_URL

echo "Building on EAS (versionCode goes up by itself)…" >&2
BUILD_JSON=$(npx -y eas-cli@latest build -p android --profile production-apk --non-interactive --wait --json)
URL=$(printf '%s' "$BUILD_JSON" | python3 -c "import json,sys;d=json.load(sys.stdin);d=d[0] if isinstance(d,list) else d;print(d['artifacts']['buildUrl'])")
mkdir -p dist-apk && APK="dist-apk/intertrain-$(date +%Y%m%d-%H%M).apk"
curl -fsSL "$URL" -o "$APK"
echo "APK: $APK" >&2

curl -fsSL "$WORLDSTORE_URL/cli/worldstore.mjs" -o dist-apk/worldstore.mjs
node dist-apk/worldstore.mjs publish "$APK" --app "$WORLDSTORE_APP_ID" --track beta --notes "$NOTES" --publish --rollout "${ROLLOUT:-100}"
