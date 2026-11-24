#!/usr/bin/env bash
# Send a JavaScript-only update over the air to every installed APK of the current app version.
# Never use it for native changes (those need release-apk.sh). Starts at a 10% rollout; raise it in the store console.
#   npm run release:ota -- "Fix the send button"
#   ROLLOUT=100 npm run release:ota -- "Urgent fix"
set -euo pipefail
cd "$(dirname "$0")/.."
MESSAGE="${1:?describe the update, e.g. npm run release:ota -- \"Fix the send button\"}"
[ -f ~/.config/worldstore/kashwallet.env ] && source ~/.config/worldstore/kashwallet.env
: "${WORLDSTORE_KEY:?set WORLDSTORE_KEY (see docs/RELEASING.md)}" "${WORLDSTORE_APP_ID:?}" "${WORLDSTORE_URL:=https://store.worldstreetgold.com}"
export WORLDSTORE_URL
KEY="${OTA_PRIVATE_KEY:-keys/private-key.pem}"
[ -f "$KEY" ] || KEY=~/.config/worldstore/kashwallet-ota-private-key.pem
[ -f "$KEY" ] || { echo "No OTA signing key. Put it at keys/private-key.pem (see docs/RELEASING.md)." >&2; exit 1; }
VERSION=$(node -p "require('./app.json').expo.version")

rm -rf dist && npx expo export --platform android
mkdir -p dist-apk && curl -fsSL "$WORLDSTORE_URL/cli/worldstore.mjs" -o dist-apk/worldstore.mjs
node dist-apk/worldstore.mjs ota publish --app "$WORLDSTORE_APP_ID" --channel production --platform android \
  --runtime-version "$VERSION" --dist dist --private-key "$KEY" --message "$MESSAGE" --rollout "${ROLLOUT:-10}"
