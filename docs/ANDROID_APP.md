# The Android app

`native/android` holds the Android app for Termtrail, made the way the iPhone app was
(`docs/IOS_APP.md`): a Capacitor 8 **shell**, one web view that shows the same web app from the
same server (`native/capacitor.config.json` → `server.url` = `https://termtrail.com/`). Nothing
about the web app changes when the shell is built, and nothing in `native/` is needed to run or
deploy the web app. Pages ask `nativePlatform()` (`client/src/native.ts`) only where the two apps
differ.

The store launch fixes (2026-12) are cited below as decisions D1–D30 of the store launch spec
(`termtrail-store-launch/build/STORE_FIX_SPEC.md`, kept outside the repository); where the code
differs, the code is the truth. Sign in with Apple, the App Review sign-in and AI reports, the
owner's side: `docs/APPLE_SIGN_IN.md`.

## What is where

| Path | What it is |
|---|---|
| `native/capacitor.config.json` | Shared with iOS: identifier, name, `server.url`, `server.errorPath`. |
| `native/www/index.html` | Shared with iOS: the "cannot connect" page, the only page inside the app. Copied into the Android project by `npm run sync:android` in `native/`. |
| `native/android/` | The Android Studio / Gradle project (committed). |
| `native/android/app/src/main/AndroidManifest.xml` | Permissions, the sign-in return address, no backup. |
| `native/android/app/src/main/java/com/patrick/termtrail/` | `MainActivity`, the four plugins (`AppSignInPlugin`, `AppCalendarPlugin`, `AppDictationPlugin`, `AppDownloadPlugin`) and `CameraCopies`. |
| `native/android/app/src/test/…/PluginRulesTest.java` | Unit tests for the plugins' rules (run by both scripts). |
| `native/android/app/src/androidTest/…/WebViewPrivacyTest.java` | On an emulator: the built app's web view refuses third-party cookies and mixed content, and its merged manifest opts out of web view metrics. Run before each Play release (below). |
| `native/scripts/check-android-manifest.mjs` | Run by both scripts after every build: fails the build if the merged manifest lacks `MetricsOptOut`, allows backup, or (release) allows plain http. |
| `native/android/app/src/main/res/` | Name (`values/strings.xml`), icon, splash, Thai toasts (`values-th`). |
| `native/android/store/play-icon-512.png` | The icon Google Play asks for in the listing (not in the app). |
| `native/android/store/LISTING.md`, `PLAY_CONSOLE.md` | The Play listing texts, and the answers for Play Console's forms (App access, Data safety, account deletion…). Sign in with Apple, the App Review sign-in and AI reports: `docs/APPLE_SIGN_IN.md`. |
| `native/scripts/android-debug.sh` | Build a debug APK; `--run` opens it in the emulator; `--server` points it at a local copy. |
| `native/scripts/android-release.sh` | Build a signed release bundle (AAB) for Google Play. Uploads nothing. |

Generated, do not edit by hand: the icon drawings, PNG icons and Play icon (`node scripts/make-icons.mjs`,
from the logo), and `native/android/app/src/main/assets/` (`npm run sync:android`). The name is
kept in step with the web app by `node scripts/rename-app.mjs`; `server/test/brand.test.ts` fails
if it, the icon drawing or the offline page's icon drifts.

### Icon checks (6 December 2026)

The existing book logo remains the source. Adaptive icons have separate 108dp background,
colour foreground and monochrome layers. The centred 61.44dp design box preserves the mark's
proportions; its visible artwork stays inside the central 66dp safe circle for launcher masks.
Legacy square/round icons remain supplied at all five densities. The Play listing PNG is an
unmasked 512×512, 32-bit sRGB image with fully opaque pixels and no external shadow.
`server/test/androidIconAssets.test.ts` checks the rendered safe area and centring, resource
wiring, legacy sizes and Play image format. Follow Google's [adaptive-icon guidance](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)
and [Play listing specifications](https://developer.android.com/distribute/google-play/resources/icon-design-specifications).

Play Console checked 6 December 2026: Google is still verifying the developer's identity;
Create app is disabled until account verification completes. A signed local release is not
an uploaded or published Play release.

The icon release was built and installed on the connected OPPO on 6 December 2026:
version 0.1.0 / 263400452. Signed Play bundle:
`native/build/android/termtrail-0.1.0-263400452.aab`. Release unit tests and manifest
checks passed; the complete application suite passed 1,761 tests across 147 files.

## The identity

| | |
|---|---|
| Application id | `com.patrick.termtrail`, the same as the iPhone app's bundle identifier. Once an app with it is on Google Play it can never change. It is also the scheme Google sign-in returns to. |
| Version | `versionName` 0.1.0 (as on iOS); `versionCode` is the UTC time of the release build as `yyDDDHHmm` (year, day of the year, hour, minute), set by `android-release.sh`, so every upload is higher than the last. A debug build is 1. |
| Runs on | Android 7.0 (API 24) or later; built for Android 16 (target and compile SDK 36). Phones without a camera, GPS or microphone can install it. |

## What it does, and how it differs from the iPhone app

Everything the web app does in Chrome on a phone, it does here, with these differences:

- **Links to other sites** (Google Maps directions, the university's pages) leave the app, to the
  Google Maps app or the browser. A map or page **inside** a page (the walking-directions map) stays
  in the app.
- **Permissions** are asked by Android the first time they are needed, never at start: location
  ("Where am I?", walking directions), camera (photographing notes), calendar (busy times),
  microphone (Speak). Android writes its own question; there are no custom texts as on iOS.
- **Offline.** Unlike the iPhone's web view, Android's runs the site's service worker, so after one
  visit the app opens even with no connection and shows the last-loaded app, with the web app's own
  "offline" notices. The "cannot connect" page shows when nothing is cached yet (a first start
  offline) or the site answers with an error, and goes back to the site by itself when the
  connection returns (`MainActivity` tells the web view; Android's does not notice by itself).
- **Saving files** (owner 2026-12-02, decision 4(m)). Android's web view cannot save a file itself:
  Android's download manager, a separate app, does. It is never given her sign-in. The page asks the
  server for a **one-time address** (`POST /api/downloads`: one file of hers, once, for two minutes,
  kept in memory as a hash; `server/src/downloadLinks.ts`) and hands only that address to the app's
  `AppDownload` plugin (`AppDownloadPlugin.java`), which gives it to the download manager with no
  cookie and no other header. The plugin accepts only `<server.url>api/dl/<43-character token>`
  (checked with `java.net.URI`, like AppSignIn) and a plain `.ics` file name. The file goes to
  Downloads (Android 10 and later) or the app's own folder (before), and the page says which. The
  web view's own download listener refuses EVERY download with a message: it requests an address
  itself before the listener runs, so it would spend a one-time address, and the old way handed the
  download manager the session cookie. In a browser and the iPhone app the file stays an ordinary
  link (`ServerFileLink` in `client/src/components/ServerFile.tsx` chooses); an Android app from
  before `AppDownload` gets no link, only "update the app, or use Chrome". The study plan's `.ics`
  file goes this way and is kept in the Android app (in the iPhone app it is not offered: D20). A
  file the page makes itself (a note saved as a text file) cannot be saved from the app, and
  **printing** does nothing in a web view, so since the store launch fixes the app shows neither
  "save as text" nor Print for a note (D20).
- **The web view's privacy settings** (decision 4(g)). `android.webkit.WebView.MetricsOptOut` is set
  in the manifest, so Android's web view sends Google no usage or diagnostic data from this app,
  whatever the phone's own setting. **Third-party cookies are off**: Capacitor's Cordova layer turns
  them on while it builds the bridge (`CapacitorCordovaCookieManager`), and `MainActivity` turns
  them off again right after. Nothing needs them: Google sign-in runs in a Custom Tab, busy times
  come from the phone, and Google's map in the walking-directions sheet works with its key alone (not
  yet seen with the owner's key in a build made after this change). Google Safe Browsing stays on,
  Android's default: the web view checks the addresses the app opens with Google. These cover the
  app's web view only; the Custom Tab used for Google sign-in follows Chrome's own settings.
- **Camera copies.** A photo she takes for a note is written by the camera app into the app's own
  Pictures folder (Capacitor's file chooser) and may carry where it was taken. `CameraCopies`
  deletes those copies once they are a day old, each time the app starts fresh (never on resume,
  when a photo she attached may still be in use by the page).
- **Back** goes back in the web app's own history when there is any (the web app keeps little), and
  otherwise puts the app in the background, so a half-written note is still there.
- **The screen edges.** On phones whose Android System WebView is version 140 or later (kept up to
  date by Google Play), the page draws under the status and navigation bars, using the same safe
  areas as on iPhone. On older ones Android pads the page instead (plain bars above and below).
- **No notifications when the app is closed** (below). The To-dos screen says so, and that Chrome
  can: open termtrail.com in Chrome and turn them on there.
- **What the apps show differently from a browser** (store launch, 2026-12; D20, D28): the same
  as in the iPhone app (`docs/IOS_APP.md`, "What the apps show differently from a browser"): a
  compact sign-in card instead of the front page; no lecture-collector bookmark or transcript
  import; no Print or "save as text" for notes; the Reminders card says reminders show as a banner
  while the app is open (`rem.notify.app`); the map's location error points to the phone's
  Settings (`map.noLocationApp`); the sign-ups-closed note uses the app's own wording
  (`land.signupsClosedOnApp`); an old build's sign-in message says only "please update the app"
  (`auth.appTooOld`). The one difference: the study-plan `.ics` download stays on Android.
- **The App Review sign-in** (D16): when the server has the review login set, the sign-in card in
  the app (never in a browser) has a quiet "App Review sign-in" button at its foot, for Google
  Play's reviewers as for Apple's (`native/android/store/PLAY_CONSOLE.md`, section 2;
  `docs/APPLE_SIGN_IN.md`, section 9).

## Each iOS-only feature, decided

| iPhone app | Android app | Decision |
|---|---|---|
| Google sign-in in the system sign-in sheet (`AppSignIn.swift`) | `AppSignInPlugin`: a **Custom Tab** (Chrome, or the phone's default browser, with its own cookies) | Ported. Same contract and limits; details below. |
| Sign in with Apple in Apple's own sheet (`AppAppleSignIn.swift`, store launch) | none: the same `AppSignInPlugin` Custom Tab, opened at Apple's sign-in page | **No Android plugin** (D12). Apple has no system sheet on Android; the Custom Tab path needs no Android code. Details below. |
| Busy times from the phone's calendars (`AppCalendar.swift`, EventKit) | `AppCalendarPlugin`: Android's **CalendarContract**, read on the phone | Ported. Start and end times only; details below. |
| Apple's PencilKit for handwriting (`AppInk.swift`) | none | **The web drawing pad** (`HandwritingPad`, with Pen only and palm rejection) is used, as in a browser. There is no system-wide pen canvas on Android to match PencilKit; the web pad already works with a stylus. Revisit only if testers with a stylus find it lacking. |
| Dictation (`AppDictation.swift`, Apple's speech recognition) | `AppDictationPlugin`: Android's **SpeechRecognizer** | Ported as a native plugin: Android's web view has no working web speech recognition. One utterance per tap, Thai or English with the app's language. Registered only on a phone that has a recognizer (almost every phone with Google's app), so elsewhere the Speak button is hidden. **Privacy difference:** iOS keeps the audio on the phone when it can; Android's recognizer (Google's) may send it to Google to transcribe, as Chrome's dictation does. |
| No notifications when closed | No notifications when closed | Same. A web view has no Web Push. On Android this needs **Firebase Cloud Messaging (FCM)**: a Firebase project, its `google-services.json` in `native/android/app/`, the notification permission, a plugin that hands the page an FCM token, and the server sending through FCM beside its web push (`server/src/push.ts`, which never puts reminder text in a push; FCM data messages can keep that rule). **The owner's decision**, not started. |

### Signing in with Google

As on iOS (`docs/IOS_APP.md`, "Signing in with Google"), Google refuses a sign-in inside the
app's web view, so the login page's Google button calls the app's plugin. It opens
`https://termtrail.com/api/auth/google?app=<challenge>` in a Custom Tab. After Google, the server
sends the tab to `com.patrick.termtrail://signin?code=<one-time code>`; Android gives that address
to the app (the intent filter in `AndroidManifest.xml`; the activity is `singleTask`, so the tab
closes), the plugin hands it to the page, and the page redeems the code with its verifier for its
own session (`server/src/appSignIn.ts`: once, two minutes, bound to the verifier).

- **Nothing new on the server or at Google.** The return scheme is both apps' identifier
  (`IOS_APP_SCHEME`'s default), and the Custom Tab is a browser, so it uses the same web client
  "Termtrail web" and its `https://termtrail.com/api/auth/google/callback`. No Android OAuth client.
- **The limits, kept from iOS.** The tab opens only an https address under `server.url`, checked
  with `java.net.URI`, which refuses `@` and `\` (Android's own `Uri` would read
  `https://evil.example\@termtrail.com/` as termtrail.com). Only `<applicationId>://signin` comes
  back, and only while a sign-in is waiting: a stray link does nothing. Another app could claim the
  same scheme on Android; the verifier is why a code it catches is useless.
- **Cancelling.** Closing the tab (Back or ×) returns to the login page with no message.
- **The Google project is in Testing**: only the listed test users can sign in, in the app as in a
  browser. Sign-ups are closed on the live site until 7 December 2026 (`SIGNUPS_CLOSED`): a Google
  account with no Termtrail account gets the same "not open yet" message in the app. Before either
  app is submitted for review, the Google project must be published "In production" and new
  accounts open to everyone (owner step 8 of the store launch spec).

### Signing in with Apple

An account made with Apple (perhaps with an address Apple's Hide My Email made) must be reachable
on every platform, so the Apple button shows in the Android app too when the server has
`apple.web` on (`GET /api/auth/config`; `docs/APPLE_SIGN_IN.md`). It uses the Google path above
unchanged: the page calls the same `AppSignIn` plugin with
`https://termtrail.com/api/auth/apple?app=<challenge>`, the Custom Tab shows Apple's own sign-in
page, Apple posts the answer back to the server (`/api/auth/apple/callback`), the server's return
page sends the tab to `com.patrick.termtrail://signin?code=<one-time code>` (a link to tap is on
the page as well, in case the tab does not follow by itself), and the page redeems the code with its
verifier at `/api/auth/apple/redeem` (contract 2.3 and 2.6 of the store launch spec). Closing the
tab, or cancelling at Apple, returns to the login page with no message.

- **No Android code changed.** The plugin's limits are the same: an https address under
  `server.url` going out, only `<applicationId>://signin` coming back.
- **On Apple's side** this is the "web" client, the Services ID `com.patrick.termtrail.signin`
  with the return address `https://termtrail.com/api/auth/apple/callback`, not the iPhone app's
  bundle identifier.
- **Not yet tried on a device or the emulator** (owner step 12 of the store launch spec). The
  server's part was tested with stand-ins for Apple.

### Busy times

Settings → Calendars → "Use this phone's calendars" asks for the calendar permission, then reads
every calendar the phone shows (Google, Exchange, Samsung…) on the phone: only start and end
times; never titles, places, notes or people; nothing stored or sent to the server. Left out:
events marked free (Google Calendar marks all-day events free unless she changes it), cancelled
events, invitations she declined, Google's Birthdays calendar, and her own Termtrail feed (a
calendar whose name starts with the app's name: Android has no event address to recognise it by,
as iOS does). An all-day event marked busy covers her whole day where the phone is. If she refuses
the permission for good, the screen says where to allow it (Settings → Apps → Termtrail →
Permissions → Calendar).

## Building

Needs, on the development Mac (installed 2026-12-02):

- **JDK 21**: `brew install openjdk@21` (Capacitor 8 compiles for Java 21; the scripts find it at
  Homebrew's path, or set `JAVA_HOME`).
- **The Android SDK** at `~/Library/Android/sdk` (or set `ANDROID_HOME`) with platform 36
  (`sdkmanager "platforms;android-36"`), build tools, platform tools, the emulator and the system
  image `system-images;android-36;google_apis;arm64-v8a`. Android Studio is not needed.

```bash
bash native/scripts/android-debug.sh
```

Runs the plugin tests and writes `native/build/android/termtrail-debug.apk`, signed with this Mac's
Android debug key (it installs on an emulator, or on a phone with "Install unknown apps" allowed;
Google Play does not take it).

```bash
bash native/scripts/android-debug.sh --run
```

Also opens it: on a phone plugged in with USB debugging on, or a running emulator; with neither, it
starts the emulator **Termtrail** (a Pixel 7 on Android 16, made the first time from the installed
system image).

To try web changes in the app before they are deployed, run a local copy of the site and point a
debug build at it (Google sign-in needs https, so use the local dev login there):

```bash
bash native/scripts/android-debug.sh --run --server http://localhost:5280/
```

The script connects the phone's `localhost:5280` to this Mac's (`adb reverse`). Use `localhost`,
not `10.0.2.2`: only a page from localhost or https may ask for location or the camera. Such a build
allows plain http; a release never does. The next plain build shows `server.url` again.

To open the project in Android Studio instead: `npm run open:android` in `native/`.

## Publishing to Google Play (internal testing)

Nothing is uploaded by any script. Each step below is the owner's, and only with his go-ahead.

### Once: the developer account and the app

1. A Google Play developer account (one-time fee of US$25, with identity verification), at
   play.google.com/console.
2. Play Console → Create app: name **Termtrail**, default language **Thai**, app (not game), free.
3. **Play App Signing** is on by default for a new app: Google keeps the key that signs what phones
   install; each upload is signed with the owner's **upload key**, below.

### Once: the upload key

The owner makes it on his Mac and keeps it out of the repository (`*.jks` is ignored there). The
password is typed, never shown, and kept in the Mac's keychain, where `android-release.sh` reads it:

```bash
mkdir -p ~/.termtrail && keytool -genkeypair -keystore ~/.termtrail/upload-keystore.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

```bash
security add-generic-password -a "$USER" -s termtrail-android-upload -w
```

(`keytool` asks for the password and the name to put in the key; `security` asks for the same
password and stores it.) Back up `upload-keystore.jks` and its password somewhere safe, apart
from this Mac. Losing them is not fatal with Play App Signing (Play Console can register a new
upload key), but it stops uploads until then. Another place or alias: `TERMTRAIL_UPLOAD_KEYSTORE`,
`TERMTRAIL_UPLOAD_KEY_ALIAS`.

### Each release

```bash
bash native/scripts/android-release.sh
```

Writes `native/build/android/termtrail-0.1.0-<versionCode>.aab`, signed with the upload key (the
script checks the signature). Then, in Play Console → Termtrail → Testing → **Internal testing**:
Create new release → upload the `.aab` → release notes → roll out. Testers: an email list of
Google accounts (up to 100), each of whom opens the opt-in link once and then installs Termtrail
from the Play Store. Internal test releases usually reach testers within minutes.

Before each upload, check the web view's privacy settings in the app as built, on the emulator,
with a build pointed at a local copy (never the live site): start a local copy, then

```bash
bash native/scripts/android-debug.sh --run --server http://localhost:5280/
(cd native/android && ./gradlew :app:connectedDebugAndroidTest -PlocalServer)
```

(`WebViewPrivacyTest`: third-party cookies off, no mixed content, `MetricsOptOut` in the merged
manifest.) The release script itself refuses a bundle whose merged manifest lacks `MetricsOptOut`,
allows backup or allows plain http (`check-android-manifest.mjs`).

The first upload also asks for the store listing basics and some declarations before a release can
go out, even to internal testers (Play Console lists what is missing): app access, ads, content
rating, target audience, data safety, a privacy policy address.

### Before a public release

- **Google's rules for new personal accounts** (as of 2025; check Play Console): a closed test
  with at least 12 testers for 14 days before production access can be requested.
- **A privacy policy** at a public address (`https://termtrail.com/privacy/`, `/privacy/en/`), a
  support address (`https://termtrail.com/support/`, `/support/en/`), and honest **Data safety**
  answers: the app reads location, calendar times and audio on the phone; the site keeps her
  account and study data, AI reports included (`native/android/store/PLAY_CONSOLE.md`, section 11).
- **Sign-in for Google's reviewers** (App access): the App Review sign-in above, with its email
  and password typed only into Play Console (App content → App access), plus the path to an AI
  result and its "Report this AI result" button (`native/android/store/PLAY_CONSOLE.md`, section
  2). The Google project must still be published, and sign-ups open, for a reviewer who tries
  their own Google account.
- **Minimum functionality.** Google Play, like Apple (guideline 4.2), turns away apps that are a
  website in a frame. The native parts (sign-in, calendar, dictation) and the controls hidden or
  reworded in the apps help; notifications through FCM and shipping the web app inside the app
  (`docs/IOS_APP.md`, "Going to App Review") would settle it.
- Google Play requires new apps and updates to target a recent Android version each year; this
  one targets 36 (Android 16).

## What has been checked (2026-12-02, the emulator "Termtrail": Pixel 7, Android 16, Google APIs, WebView 133)

- The project builds a debug APK and a signed release bundle (signed, for the check only, with a
  throwaway key that was then deleted, never the owner's); the plugin unit tests pass (3);
  the APK carries the identifier, version, name, permissions and target SDK above; the release has
  no backup and no plain http.
- **The live site** (`https://termtrail.com/`): the app shows the front page with the beta note.
  The Google button opened Chrome for `https://termtrail.com/api/auth/google?app=<challenge>`;
  the live server hands that address to Google with the app's mark in `state` and the right return
  address. Back from Chrome = cancelled, no message. The return address delivered to the app
  (`com.patrick.termtrail://signin?…`, as the server sends it) closed Chrome and came back into the
  page: `error=signups_closed` showed "This Google account has no Termtrail account, and sign-ups
  are not open yet"; a made-up `code=` was redeemed by the page and refused by the server ("couldn't
  sign in"); a stray return link with no sign-in waiting did nothing.
- **A local copy of this branch** (`--server http://localhost:5280/`, dev login): the room button's
  "Open in Google Maps" left the app for the Google Maps app; a cross-site map in a frame stayed
  inside; "Where am I?" asked for location and put the dot on the right building at Bang Na; the
  camera button asked for the camera, opened the camera app, and the photo joined the note; Speak
  asked for the microphone and started Android's recognizer in Thai (the emulator has no microphone
  input, so it heard nothing and the app ended quietly); busy times asked for the calendar and read
  a work shift and an all-day trip from a test calendar, leaving out a free event, a cancelled one
  and a calendar named like the app's feed; Settings → Calendars showed the Android wording and only
  the Google Calendar button; the To-dos card showed the Android advice; the study plan's calendar
  file was saved to Downloads, signed in; a note's text file showed the "use Chrome" message.
- **Offline**: a first start with no connection showed the "cannot connect" page with its icon,
  and the app went to the site by itself within two seconds of the connection returning; "Try
  again" works; after a visit, an offline start shows the cached app; the web view now knows when
  it is offline.
- **Back**: goes back in the page's history, else to the home screen with the app kept.

**Not checked**: a real Google sign-in all the way round. On the fresh emulator Chrome first shows
its own first-run screen, whose "continue" accepts Google's terms: that is for the owner to tap,
and the sign-in itself needs one of the Google project's test users. To try it: `bash
native/scripts/android-debug.sh --run`, tap through Chrome's first screen in the emulator window,
then sign in with a test user (and an existing Termtrail account while sign-ups are closed). Also
not checked: a real phone, real speech, a stylus on the web pad, a WebView 140+ (edge-to-edge
drawing), Android 7–9.

## Privacy settings and downloads (2026-12-02, decisions 4(g) and 4(m)): what has been checked

- **Checked on this Mac, without a phone or emulator:** the JUnit rules (6 tests, including every
  address and file name `AppDownload` accepts or refuses, and which camera copies go); a debug
  build; its merged manifest and the APK itself carry `MetricsOptOut = true` and no backup
  (`aapt2 dump xmltree`); the server's one-time addresses and the page's choice of link, app or
  "update" (`server/test/downloadLinks.test.ts`, `appDownload.test.ts`); the source rules
  (`androidWebView.test.ts`: no Java code reads cookies or sets a Cookie header, only AppDownload
  uses the download manager and it adds no header, the listener refuses all, third-party cookies
  off right after the bridge is built, the manifest check runs in both scripts, no Swift code hands
  out cookies).
- **The page in the headless browser** on a local copy, with a stand-in for the Android plugin:
  the save button (44 px, English and Thai), one `POST /api/downloads`, the plugin given exactly
  `http://localhost:<port>/api/dl/<token>` and `studyos-plan.ics`, the page never fetching the
  address itself, the address then answering the plan once with no cookie (the same bytes as the
  browser's file) and 404 after; a refusal shows "Couldn't save the file"; without the plugin, no
  link and the "update the app" line; in a browser, the old link unchanged.
- **Checked on the emulator "Termtrail" (2026-12-03),** a debug build pointed at a local copy of
  the privacy branch (dev login, fresh database, AI pointed at a closed local port):
  `WebViewPrivacyTest` 2 of 2 pass (`./gradlew :app:connectedDebugAndroidTest -PlocalServer`; the
  plain `connectedDebugAndroidTest` also runs Capacitor's Cordova module, whose test build fails
  on duplicate Kotlin classes, so name the app module). By hand: the privacy page opens in the
  app with its back link; the privacy notice comes before onboarding; the account button shows
  the email's letter; the AI notice keeps "Use AI" disabled until an age answer is picked, and the
  stored consent carries it; "Save calendar file (.ics)" saved a 39-event file in Downloads
  through the one-time address; Delete account showed her email, then left no account, consent
  row or session, an empty camera folder and no offline copy, and the front page said the account
  was deleted.
- **Not checked:** the toast for a note's text file, the camera-copy clean-up of a real camera
  photo. Google's walking-directions map with third-party cookies off needs the owner's map key:
  open the directions sheet once in a build made after this change. A phone.
- **Old builds:** an Android build from before this change still hands the session cookie to the
  download manager when the study plan's file is saved from a page cached before this change; with
  the new page it shows "update the app" instead. This document records installs on the emulator
  only; the owner should confirm no tester's phone has an older build.

