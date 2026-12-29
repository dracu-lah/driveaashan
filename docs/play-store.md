# Play Store package

The game goes to Google Play as a Trusted Web Activity (TWA): a small Android app that opens our website full screen, built with Bubblewrap. The documents linked here were read on 2026-12-27; read them again before an upload.

**Done by hand, never by a script here:** the domain, the developer account, the signing key, the upload and the publishing. Nothing in this repository holds a key, and none may be committed.

## 1. Before you start

- The site is live over HTTPS at `driveaashan.nevil.dev`, written `<domain>` below (`site/settings.ts`, or `SITE_URL` for another host). The game is at `https://<domain>/play/`, its manifest at `https://<domain>/play/manifest.webmanifest`.
- Decide the package name, for example `<reversed domain>.driveaashan`. It can never change after the first upload.
- Node.js, JDK 17 and the Android command line tools. Bubblewrap offers to install the last two.

## 2. Build

Keep the Android project outside this repository.

```sh
npm i -g @bubblewrap/cli
mkdir ~/driveaashan-android && cd ~/driveaashan-android
bubblewrap init --manifest="https://<domain>/play/manifest.webmanifest"
bubblewrap doctor
bubblewrap build
```

`init` asks for the package name, names, colours and the signing key, and writes `twa-manifest.json`. Check there: the start address is under `/play/`, orientation is landscape, display is fullscreen, and no extra permission or feature (location, notifications, billing) is switched on.

`build` writes `app-release-bundle.aab` (for Play) and `app-release-signed.apk` (for a phone: `bubblewrap install`).

For a later release run `bubblewrap update` (it raises the version) and then `bubblewrap build`. A change to the website alone needs no new upload.

Play asks for a minimum target API level, at present [Android 16, API 36](https://support.google.com/googleplay/android-developer/answer/11926878). Check `targetSdkVersion` in the generated `app/build.gradle`; if it is lower, take a newer Bubblewrap.

## 3. Signing

- `init` can create the upload key. Keep the keystore file and both passwords in the owner's password manager, with a copy elsewhere.
- For a build without prompts, set `BUBBLEWRAP_KEYSTORE_PASSWORD` and `BUBBLEWRAP_KEY_PASSWORD` in that shell only.
- With [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756), Google signs what players get with another key. Its fingerprint must be in the asset links file too.

## 4. Asset links

The file proves that the app and the site belong together. Without it the app shows the browser's address bar.

It must be at `https://<domain>/.well-known/assetlinks.json`, at the root of the domain, not under `/play/` ([format](https://developers.google.com/digital-asset-links/v1/getting-started)):

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "<package name>",
    "sha256_cert_fingerprints": ["<upload key SHA-256>", "<Play app signing SHA-256>"]
  }
}]
```

- Upload key: `keytool -list -v -keystore <keystore> -alias <alias>`.
- Play's key: Play Console, under the app's app signing page, after the first upload.
- `bubblewrap fingerprint add <SHA-256> --name=play` and `bubblewrap fingerprint generateAssetLinks --output=assetlinks.json` write the file for you.
- The site build does not put this file in `dist-site/` yet. Add it to the site once the fingerprints exist, and check that the address answers without a redirect.

## 5. What the store asks for

| Item | Our answer, to check against the shipped build |
|---|---|
| [Privacy policy](https://support.google.com/googleplay/android-developer/answer/9859455) | `https://<domain>/en/privacy/`. It must also be linked inside the app; the game links to it from Settings, under Privacy |
| [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) | The form is required even with no data. The game keeps progress on the phone and does not send it. A build with `VISITOR_COUNT_TOKEN` counts page views through Cloudflare; a build with `CLARITY_ID` also records app interactions with Microsoft after a yes, with cookies. Declare what the released build has. The host may log IP addresses; decide how to declare that |
| Ads | None |
| Sign-in | None |
| Content rating | Fill in the IARC questionnaire truthfully: road crashes are shown without injury |
| [Target audience and Families](https://support.google.com/googleplay/android-developer/answer/9893335) | Choose the ages the game is really made for (learners, 18 and over). Adding children brings the Families policy: no ads or tracking, safety rules for any social features such as "train with friends", and no plain website wrapper without the right to the site |
| Store listing | Name, short and full description, 512 x 512 icon (`public/icons/maskable-512.png`), 1024 x 500 feature graphic, phone screenshots in landscape |

A new personal developer account needs a [closed test with 12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465) before it may publish.

## 6. Check before the upload

1. Install the APK. No address bar appears (asset links are right).
2. Open once, switch on flight mode, close, open again, drive a level.
3. Progress from before an update of the site is still there.
4. If the address bar shows: `adb logcat -v brief | grep -e TWAProviderPicker` names the browser in use, then check the asset links file.

## Sources

- [Bubblewrap command line](https://github.com/GoogleChromeLabs/bubblewrap/blob/main/packages/cli/README.md)
- [Trusted Web Activity quick start](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start)
- The linked Play Console help pages above
