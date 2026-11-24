# Releasing Intertrain (Android) on the WorldStreet Store

Store page: https://store.worldstreetgold.com/kashwallet (package `com.worldstreet.intertrain`).
Store docs: https://store.worldstreetgold.com/docs/publish-apk.md and https://store.worldstreetgold.com/docs/ota-updates.md

There are two ways to ship:

| Change | Ship with | Reaches users |
|---|---|---|
| JavaScript / screens / copy / API calls only | `npm run release:ota -- "message"` | Next app launch, no install |
| Native: new native module, Expo SDK upgrade, `app.json` permissions/plugins | `npm run release:apk -- "notes"` | In-app "Update available" prompt, then Android's installer |

When in doubt, it is native if `package.json` gained a package with native code, or `app.json` changed.

## One-time setup on a new machine

1. `npm install`, and log in to Expo as the project owner: `npx eas-cli@latest login` (account `portable`).
2. Store credentials, never in git or chat: create `~/.config/worldstore/kashwallet.env` (mode 600):

   ```bash
   export WORLDSTORE_KEY="ws_…"     # store console → Kash Wallet → CI keys (scopes: upload, publish_beta, ota)
   export WORLDSTORE_APP_ID="9cbf2df2-5037-4f75-b8f1-3000ccfbbf70"
   export WORLDSTORE_URL="https://store.worldstreetgold.com"
   ```

3. OTA signing key: put the private key at `keys/private-key.pem` (git-ignored). The matching certificate is
   `certs/certificate.pem` and is built into every APK. **Back the private key up offline.** If it is lost, installed
   APKs can never receive another OTA update and everyone has to install a new APK built with a new certificate.

## Shipping an OTA update

```bash
npm run release:ota -- "Fix the send button"          # 10% of devices first
ROLLOUT=100 npm run release:ota -- "Urgent fix"       # everyone at once
```

- It targets the `version` in `app.json` (runtime version policy `appVersion`). Only APKs built at that version get it.
- Raise the rollout, roll back, or use "Emergency: use built-in bundle" in the store console → Updates.
- The store halts a rollout by itself if crash reports jump (the app reports fatal errors through the store SDK).

## Shipping a new APK

1. If anything native changed, bump `version` in `app.json` (for example `1.0.0` → `1.1.0`). This keeps old OTA
   updates away from the new APK and new ones away from old APKs.
2. `npm run release:apk -- "What changed"`. It builds on EAS, downloads the APK to `dist-apk/`, and publishes it to
   the **beta** track at 100% (`ROLLOUT=10` for a slower start).
3. A person promotes it to **stable** in the store console. A CI key cannot publish to stable.

Rules the store enforces:
- The APK must be signed with the same key as every earlier release. EAS holds that keystore
  (`npx eas-cli@latest credentials -p android` → download a backup). Never generate a new one.
- `versionCode` must go up every time. EAS increments it remotely (`appVersionSource: remote`), so don't set it by hand.
- Users only see an APK update prompt for releases on the track the app checks (stable by default).

## Where things live

- `app.json` → `updates` (store OTA URL, channel `production`, code signing) and `runtimeVersion`.
- `eas.json` → `production-apk` profile (release APK).
- `src/lib/updater.ts` → store SDK: APK update checks, launch and crash reports.
- `src/components/UpdateBanner.tsx` → the "Update available" card (a mandatory update covers the app).
