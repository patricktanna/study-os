# The iOS app

`native/` holds an iPhone and iPad app for Termtrail. It is a **shell**: a native app with one
web view that shows the same web app, from the same server, that a browser shows. Nothing about
the web app changes when the shell is built, and nothing in `native/` is needed to run or deploy
the web app.

It is made with Capacitor 8 (the route `LECTURE_TRANSCRIPTS_PLAN.md` chose for the later in-app
browser). Capacitor's native code comes in through Swift Package Manager, so no CocoaPods. The
Android app (`native/android`, `docs/ANDROID_APP.md`) shares its configuration and offline page.

The store launch fixes (2026-12) are cited below as decisions D1–D30 and contract items 2.x of the
store launch spec (`termtrail-store-launch/build/STORE_FIX_SPEC.md`, kept outside the repository);
where the code differs, the code is the truth. The owner's side of Sign in with Apple, the App
Review sign-in and AI reports: `docs/APPLE_SIGN_IN.md`.

## What is where

| Path | What it is |
|---|---|
| `native/capacitor.config.json` | The app's identifier, name, and the address it shows (`server.url`). |
| `native/www/` | The only page inside the app itself: "cannot connect", with a try-again button. Shown when the site cannot be reached. Plain HTML, no build; shared with the Android app. Its icon is written into the page (a data address) by `make-icons.mjs`, because the Android app serves only the page itself. |
| `native/ios/App/` | The Xcode project (committed). `App/Info.plist` has the permission texts; `App/Assets.xcassets` the icon and launch screen. |
| `native/ios/App/App/AppAppleSignIn.swift` | The native Sign in with Apple plugin (below, "Signing in with Apple"). |
| `native/ios/App/App/App.entitlements` | The app's one entitlement, `com.apple.developer.applesignin` (`Default`), named by both build configurations of the App target (`CODE_SIGN_ENTITLEMENTS`). |
| `native/scripts/testflight.sh` | Build, sign and upload to TestFlight. `--no-upload` stops after signing; `--app-store` exports with the App Store settings below. |
| `native/scripts/run-on-mac.sh` | Build a signed Debug copy and open it on an Apple silicon Mac. |
| `native/scripts/ExportOptions.plist` | The default upload settings. Builds are marked **internal testers only**. |
| `native/scripts/ExportOptions-AppStore.plist` | Used only with `testflight.sh --app-store`: the same settings without the internal-only mark, so the build can go to external testers and to App Review. |
| `native/ios/store/APP_STORE.md` | Everything App Store Connect asks for: the Thai and English texts (checked by `server/test/storeListing.test.ts`), the review notes, addresses, App Privacy answers and the owner's checklist. |

Generated, do not edit by hand: the icon and launch images (`node scripts/make-icons.mjs`, from
the logo), `native/ios/App/App/public/` and `native/ios/App/App/capacitor.config.json`
(`npm run sync` in `native/`, after changing `capacitor.config.json` or `www/`).

The app's name is kept in step with the web app by `node scripts/rename-app.mjs`
(`server/test/brand.test.ts` fails if it drifts).

## App icon

`node scripts/make-icons.mjs` generates the iOS icon assets and their `Contents.json` from
`docs/brand/mark-cairn.svg`. All three use the same centered book drawing at **1024 × 1024**,
as 8-bit PNGs with an embedded **sRGB** profile. They are square source images with no baked
corner mask; iOS supplies the final shape.

| Asset in `App/Assets.xcassets/AppIcon.appiconset/` | Appearance and handling |
|---|---|
| `AppIcon-512@2x.png` | Default and App Store: full-bleed indigo background, white and amber books, RGB with no alpha channel. |
| `AppIcon-dark.png` | Dark: the same coloured books on a transparent background, RGBA. iOS supplies the background; the generator must not flatten this asset. |
| `AppIcon-tinted.png` | Tinted: grayscale artwork on an opaque black background, RGB with equal red, green and blue values. iOS applies the user's selected tint. |

The asset catalog selects dark and tinted through `luminosity` appearances. Both Debug and
Release select `AppIcon`. Apple's current guidance permits bitmap asset catalogs; Icon Composer
is an option for more control over Liquid Glass, not a requirement for these assets. See
[Apple's app icon guidance](https://developer.apple.com/design/human-interface-guidelines/app-icons)
and [asset catalog appearance guidance](https://developer.apple.com/documentation/xcode/configuring-your-app-icon).

`server/test/iosIconAssets.test.ts` verifies the generated files' dimensions, profiles,
opacity/transparency, grayscale pixels, appearance wiring and consistent centered silhouette.
Run with `npm run test --workspace server -- --run test/iosIconAssets.test.ts test/brand.test.ts`.

## The identity

| | |
|---|---|
| Bundle identifier | `com.patrick.termtrail` |
| Developer team | Patrick Tanna, `D3KJUN7ZQH` (individual) |
| Version | `0.1.0`; the build number is the upload time, set by the script |
| Runs on | iPhone and iPad, iOS 15 or later |

On the developer account (2026-11-15), all made by Xcode's automatic signing:

- an **Apple Development** certificate, in the development machine's keychain;
- the bundle identifier `com.patrick.termtrail`, registered as an App ID, with its App Store
  profile ("iOS Team Store Provisioning Profile: com.patrick.termtrail"). Distribution signing
  is Apple's cloud-managed certificate, so there is no distribution key to keep;
- the development Mac, registered as a test device (so the app can run on it).

In App Store Connect (2026-11-15): the app **Termtrail**, Apple ID `6835044878`, iOS, primary
language Thai, SKU `termtrail-ios`, all users of the account have access. The bundle identifier
is therefore **permanent**. The first build, `0.1.0 (202611150853)`, is uploaded to TestFlight.

App Store Connect availability was saved on **6 December 2026** as **Thailand only**.
Automatic availability in future countries or regions is off; mainland China is excluded.
These availability settings do not record App Review approval or a public release.

TestFlight has one internal group, **Termtrail team**, with automatic distribution on (every
build `testflight.sh` uploads goes to the group by itself; Apple does not let that be changed
later). A tester must first be a user of the App Store Connect account
(Users and Access → +, Developer role, access to Termtrail only: the form ticks every app by
default) and **must accept that invitation** before the group's "Add Testers" list shows them.

The group has two testers since 2026-11-15, the owner and the repository owner (status
"Invited": TestFlight has emailed each; they install the TestFlight app on the iPhone, signed in
with that same Apple ID, and accept there). Being the account holder does not make someone a
tester: they must be added to the group like anyone else.

Xcode refuses to sign when the account has an updated Program License Agreement waiting
("PLA Update available"). Only the account holder can accept it, at developer.apple.com/account.

## What the first version does and does not do

It shows the site (`https://termtrail.com/`), so everything the web app does on an
iPhone in Safari, it does here, with these differences:

- **Links to other sites** (Google Maps directions, the university's lecture pages) leave the app
  and open in Safari or the Maps app. The Google map inside the directions sheet stays in the app.
- **Location** ("Where am I?", walking directions) and the **camera** (photographing notes) ask
  through iOS, with the texts in `Info.plist`.
- **No notifications when the app is closed.** A web view has no web push; that needs Apple's push
  service and native code. The Reminders screen says so (`inNativeApp()` in
  `client/src/native.ts`, `rem.push.native-app`): reminders still show in the app while it is
  open. Since the store launch fixes it no longer sends her to the Home Screen web app (D28).
- **No offline cache.** A web view has no service worker by default, so with no connection the
  app shows its "cannot connect" page instead of the last-seen screens.
- **Files and printing.** A web view handles neither by itself, so the controls that would do
  nothing are not shown in the app (D20): no Print and no "save as text" for a note, and no
  study-plan calendar file (`.ics`) in the iOS app. The calendar subscription (Settings →
  Calendars) stays: it is an address the Calendar app subscribes to, not a file (not yet tried
  inside the app).
- **Sign-in** is Google through the system's sign-in sheet (Phase 65, below) and Sign in with
  Apple through Apple's own sheet (below). Inside the apps only, the review account has its own
  quiet button at the foot of the sign-in card ("The App Review sign-in", below).

### What the apps show differently from a browser (store launch, 2026-12)

So that the app reads as an app and not as a website in a frame (guideline 4.2), and so that no
text in it calls it unfinished (guideline 2.2), the web app changes a few things when it runs
inside the iOS or Android app (`inNativeApp()`; D20, D28):

- **A compact sign-in.** No marketing front page: only the dark sky behind the logo, the name,
  the tagline, the theme and language buttons in the corner, and the sign-in card (Google, Apple,
  the notes about what each sends, errors, the privacy and support links). No mountain or city,
  no Termie, no App Store button, no screenshots, no university picker, nothing below the first
  screen. A browser still gets the full front page.
- **Hidden:** the lecture-collector bookmark and transcript import (Library), Print and "save as
  text" for notes, and, in the iOS app only, the study-plan `.ics` download (Android keeps it:
  its download manager saves the file).
- **Reworded:** the Reminders card says reminders show as a banner while the app is open
  (`rem.notify.app`) and never "this browser does not support notifications"; the map's location
  error points to the phone's Settings (`map.noLocationApp`); an old build's sign-in message says
  only "please update the app" (`auth.appTooOld`); the closed-app notification line no longer
  mentions Safari or the Home Screen (`rem.push.native-app`); while new accounts are closed, the
  note on the sign-in card gives the opening date without the website's own wording
  (`land.signupsClosedOnApp`).
- **Rule:** no string of the app's own (`client/src/i18n.tsx`) shown inside the apps says "beta",
  "trial", "เบต้า", "ทดลอง", "browser", "เบราว์เซอร์", "Safari" or "Home Screen"
  (`server/test/storeClient.test.ts` checks the keys above). The legal texts are not covered: the
  privacy policy and the other texts in `client/src/legal/`, which the apps show in a sheet
  (`LegalSheet`), are the policy owner's, and the current privacy text still says "trial" and
  "browser" (policy questions Q8 and P7; `docs/OPEN_ITEMS.md`, "Store launch", item 20).

## Signing in with Google

Google refuses a sign-in inside an app's web view. So, in the app, the login page's Google
button calls the app's own plugin (`native/ios/App/App/AppSignIn.swift`), which opens the site's
sign-in in the system sign-in sheet: a real browser that shares Safari's cookies, so someone
already signed in to Google there only has to tap their account. iOS first asks "Termtrail wants
to use termtrail.com to sign in".

The sheet is not the app, so it cannot pass on a session. It comes back to the app with a
one-time code, and the page in the app exchanges the code for its own session
(`server/src/appSignIn.ts` explains what keeps that code from being worth stealing).

What it needs:

- **On the server:** Google sign-in set up as for any browser (`GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET`, `APP_URL`; `docs/DEPLOY.md`). The app uses the same web client: no
  iOS client, nothing added in Google Cloud. `IOS_APP_SCHEME` is the app's bundle identifier
  by default.
- **In the app:** build `202611151316` (on TestFlight, 2026-11-15) or later. Every earlier build
  shows "this version cannot sign in with Google yet": Capacitor's `SceneDelegate.swift` builds
  the app's screen in code, and it built a plain `CAPBridgeViewController` instead of the app's
  own `MainViewController`, so the plugin was never registered (the storyboard was changed, but
  the app does not use it). Found with a probe page that reports what the app gives the page;
  `server/test/appSignIn.test.ts` now checks `SceneDelegate`. Builds before `202611151106` also
  open the old address (`amsima.com/termtrail`), which leaves the app for Safari.

Setting a Google client on a site **switches its access-code login off**.

The Google side exists (2026-11-15), in the owner's Google Cloud project **Termtrail** (project
ID `termtrail`), separate from his other projects so that Google's sign-in screen says
"Termtrail":

- the sign-in screen: app name Termtrail, external users, publishing status **Testing**. In
  Testing only the listed test users can sign in (two are listed), so the trial stays private
  without the access code. Adding a tester: Google Auth Platform → Audience → Add users.
  Publishing it ("In production") opens sign-in to every Google account;
- the web client **Termtrail web**, with the redirect address
  `https://termtrail.com/api/auth/google/callback` (and the old site's, kept for now). Its ID is
  on the Clients page; its secret is shown once, when it is made: Google does not show it again,
  and a lost one is replaced with "Add secret" on the client's page.

The client is on the trial server since 15 November 2026, so the access-code login is off
there. When setting a client on a server, put the secret on first, then the ID: the ID is what
switches Google on (`bash deploy/set-env.sh GOOGLE_CLIENT_SECRET`, then `GOOGLE_CLIENT_ID`, on
the host). Checked from outside: both the browser's and the app's sign-in address hand over to
Google with the right client and return address, and Google answers with its sign-in page.

An account is matched by its email address, ignoring capitals: someone who typed their address
with a capital at the access-code login gets the same account when Google reports it in
lowercase.

In a browser, the owner has signed in with his Google account (15 November 2026). Not tried:
the app's own path, which is the real sign-in sheet on a phone. For the app, everything after
Google was tried with a stand-in for Google, and the login page with a simulated plugin.

Google's sign-in screen must be published **"In production"** before either app is submitted
(owner step 8 of the store launch spec): in Testing only the listed test users can sign in, so
App Review's own Google account would be refused. The email and free/busy scopes are
non-sensitive, so Google checks only the branding.

## Signing in with Apple

App Review requires Sign in with Apple wherever Google sign-in is offered (guideline 4.8). The
server side, the key and everything the owner sets up are in `docs/APPLE_SIGN_IN.md`; this
section is the app's side. Which way the button signs in is decided on the page
(`appleMode()` in `client/src/appleSignIn.ts`, D12):

- **Native, in the iPhone app.** When the app has the `AppAppleSignIn` plugin and the server
  says `apple.native` (`GET /api/auth/config`, contract 2.4), the button calls
  `Capacitor.Plugins.AppAppleSignIn.start({ nonce })` (`native/ios/App/App/AppAppleSignIn.swift`,
  registered in `MainViewController.capacitorDidLoad()` beside the other plugins; contract 2.5).
  The plugin shows Apple's own sheet (AuthenticationServices) asking for the **email scope
  only**, never the name, and returns Apple's identity token and authorization code; it never
  reads an email or a name from the credential. The page made a raw nonce and gave the plugin
  only its SHA-256 (D4); it posts the token, the code and the raw nonce to
  `POST /api/auth/apple/native`, which checks the token was made for the bundle identifier
  `com.patrick.termtrail` and for that nonce, exchanges the code with Apple, and signs her in
  (D5, D8, D14). Closing the sheet is a quiet cancel; a second tap while the sheet is open is
  ignored (`BUSY`).
- **The sheet, in an older iPhone build and in the Android app.** A build without the plugin
  (every build before the store build) uses the same system sign-in sheet as Google (the
  `AppSignIn` plugin) with `/api/auth/apple?app=<challenge>`; Apple's page posts back to the
  server, which returns to the app at `com.patrick.termtrail://signin?code=…`, and the page
  redeems the one-time code at `POST /api/auth/apple/redeem` (contract 2.3, 2.6). This needs
  `apple.web` on the server. The Android app uses this path in a Custom Tab (`docs/ANDROID_APP.md`).
- **In a browser,** the same flow through a full-page visit to Apple (`?web=`), back to
  `/#apple=<code>`.

The button is Apple's white style in every theme (white, black logo and text, the Google
button's size and shadow), directly under Google's, labelled "Sign in with Apple" /
"ลงชื่อเข้าด้วย Apple" (D27). The Thai label, and "ซ่อนอีเมลของฉัน" / "แชร์อีเมลของฉัน" for Hide
My Email / Share My Email, are iOS 27.2's own strings (AuthKitUI, `th.lproj`; review fix 2026-12-03).
The owner still checks the logo drawing against Apple's Human Interface Guidelines resources
before submitting.

**The entitlement.** The app carries `com.apple.developer.applesignin` (`App.entitlements`). A
wildcard profile cannot carry it, so the archive is no longer signed with the team's wildcard
development profile (see "Building").

Not tried by anyone yet: Apple's real servers, the native sheet on a device, the sheet path on
Android, App Review. The server side was tested with stand-ins for Apple
(`server/test/appleId.test.ts`, `server/test/appleSignIn.test.ts`); the plugin's rules by
`server/test/iosStore.test.ts`.

## The App Review sign-in

App Review needs an account it can sign in to without a Google or Apple account of ours. When
the server has `REVIEW_LOGIN_EMAIL` and `REVIEW_LOGIN_PASSWORD_HASH` set (`docs/APPLE_SIGN_IN.md`,
section 9; D16), the sign-in card **inside the apps only** has a quiet text button at its very
bottom, "App Review sign-in" / "เข้าสู่ระบบสำหรับผู้ตรวจแอป (App Review)", which opens an email and
password form (`POST /api/auth/review`). A browser never shows the button.

- The address and password are typed only into App Store Connect (App Review Information →
  Sign-in required) and Play Console (App content → App access). They are never written into the
  repository, a document or a chat.
- The review account never reads the shared lecture content, and can never be an address that a
  real account signed in to with Google or Apple (the server refuses it).
- A reviewer may delete the account (Settings → Delete account); signing in again with the same
  details makes a fresh, empty account.
- After approval the owner keeps it or turns it off; turned off, the review account is signed
  out when the server starts.

## Going to App Review

The shell was first built for the team's own testers on TestFlight. The list that stood here
(Phase 64) and where each item stands after the store launch fixes:

1. **Ship the web app inside the app:** NOT done. The app still shows `https://termtrail.com/`
   (`server.url`). Instead, the app hides or rewords everything that read as a website in a
   frame (above, "What the apps show differently from a browser"), and its native parts are
   real: Sign in with Apple, PencilKit handwriting (`AppInk`), on-device dictation
   (`AppDictation`) and busy times from the phone's calendars (`AppCalendar`). If Apple rejects
   the app under guideline 4.2, the fallback is this item: the client built into `native/www`,
   the API address made absolute, and sign-in that works across sites (a web view blocks the
   session cookie from another site, so a token, or Capacitor's native HTTP). Not built.
2. **Real sign-in with Sign in with Apple beside Google:** done in code (above); live once the
   owner sets the Apple variables.
3. **Something native:** done as listed in 1. Notifications through Apple's push service are
   still not built.
4. **Privacy policy address, App Privacy answers, screenshots, support address:** the privacy
   pages (`/privacy/`, `/privacy/en/`) and the support pages (`/support/`, `/support/en/`) are
   built; the App Privacy answers are drafted for the owner in `native/ios/store/APP_STORE.md`;
   screenshots are not made.
5. **`testFlightInternalTestingOnly`:** kept in `ExportOptions.plist`, so the default upload
   stays internal-only (D25). `bash native/scripts/testflight.sh --app-store` exports with
   `ExportOptions-AppStore.plist` instead, which lacks the mark: that build can go to external
   testers and to App Review. It is a deliberate choice at each run.

### The submission checklist

In this order (owner steps of the store launch spec, section 5):

1. The privacy policy version that describes Sign in with Apple, the review login and AI reports
   is in force (`POLICY_STATUS` final) before any of the variables below is set.
2. The store variables are set on the live server and checked: the five `APPLE_*`,
   `AI_REPORTS=on`, `REVIEW_LOGIN_EMAIL` and `REVIEW_LOGIN_PASSWORD_HASH`
   (`docs/APPLE_SIGN_IN.md`, sections 5 and 9). `GET /api/auth/config` shows
   `"apple":{"native":true,"web":true}`, `"review":true` and `"aiReports":true`.
3. Google's OAuth consent screen is published "In production".
4. New accounts are open to everyone while the build is in review (`ALLOWED_EMAILS`,
   `SIGNUPS_CLOSED` and `BETA_OPENS` unset), so App Review's own Apple ID (Hide My Email included)
   and Google account work. If not, the owner records that he accepts a likely rejection under
   2.1 and 4.8, and the review notes use the alternate sentence (`APP_STORE.md`).
5. The entitlement check after merging (see "Signing" under "Building").
6. `bash native/scripts/testflight.sh --app-store`.
7. From TestFlight, on an iPhone and an iPad: Sign in with Apple (sharing and hiding the email),
   Google, the review sign-in, Delete account (the server log then shows
   `apple revocations: 1 done` within seconds), delete an Apple account and sign in with Apple
   again at once (still signed in two minutes later), PencilKit, dictation, busy times, the
   compact sign-in, the hidden and reworded controls, and one "Report this AI result".
8. Cloudflare lets Apple and App Review through (`docs/APPLE_SIGN_IN.md`, section 13); then, from
   a network outside Thailand or a VPN, the TestFlight build signs in with the review account and
   opens Today, Notes and Settings.
9. App Store Connect: everything in `native/ios/store/APP_STORE.md`, then submit.

## Building

Icon release check, 6 December 2026: archive and device Release builds succeeded;
0.1.0 (202612060450) installed on the connected iPhone. All three appearances compiled
into the asset catalog. The full application suite passed 1,761 tests across 147 files.
App Store upload completed in Xcode Organizer on 6 December 2026 for 0.1.0
(202612060450). The owner made an unlocked Apple Distribution identity available in
`fangdai-signing-2`; export logs confirm that identity signed the app. No certificate
was created or revoked by this icon-update workflow. The first command-line attempts
had stopped because the former `fangdai-signing` keychain was locked. Development
signing success alone does not prove distribution-key access. Apple processing,
TestFlight availability and public App Review approval remain separate from upload.

Xcode 27 is the selected toolchain on the development machine since 3 December 2026 (before
that it was not, so commands set `DEVELOPER_DIR`; the script still does, which is harmless). To compile without signing, which touches nothing on
the Apple account:

```bash
cd native && npm install && npx cap sync ios
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild -project ios/App/App.xcodeproj \
  -scheme App -configuration Release -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO build
```

To sign and upload (`--no-upload` stops after signing):

```bash
bash native/scripts/testflight.sh               # internal testers only (ExportOptions.plist)
bash native/scripts/testflight.sh --app-store   # may go to external testers and App Review
```

The default run is the same as before the store launch fixes: the upload is marked for internal
testers only. `--app-store` is the only way to make a build App Review can take (D25); the script
says so on one line before the export. The two options can be combined
(`--no-upload --app-store`).

### Signing

Signing uses the Apple account that Xcode is signed in to. A wildcard profile cannot carry Sign
in with Apple, so since the app has the `com.apple.developer.applesignin` entitlement, automatic
signing (`-allowProvisioningUpdates`) makes an **explicit development profile** for
`com.patrick.termtrail` for the archive, and regenerates the App Store profile with the
capability for the export. The upload needs the app to exist in App Store Connect first (My Apps
→ + → New App: iOS, name "Termtrail", primary language Thai, bundle identifier
`com.patrick.termtrail`, SKU `termtrail-ios`).

Once, after merging the store launch branch, check that the signed app really carries the
entitlement (the unsigned compile below cannot tell):

```bash
bash native/scripts/testflight.sh --no-upload
codesign -d --entitlements - native/build/App-<build>.xcarchive/Products/Applications/App.app
```

The output must list `com.apple.developer.applesignin`. If it does not, or signing fails, check
that the App ID `com.patrick.termtrail` has Sign in with Apple enabled at Apple
(`docs/APPLE_SIGN_IN.md`, section 1) and run the script again.

To run it on an Apple silicon Mac, with no simulator and no phone:

```bash
bash native/scripts/run-on-mac.sh
```

An iOS app does not open on a Mac by itself ("incorrect executable format"); the script puts it
in the wrapper bundle that App Store iPhone apps use on a Mac.

## What has been checked

- The project compiles for iPhone, Debug and Release, unsigned (Xcode 27.2, iOS SDK 27.2).
- The built app carries the right identifier, version, name, permission texts and config.
- The "cannot connect" page, in a desktop browser at phone size: it renders, and "Try again"
  returns to the site.
- Signing and upload: the archive signs for development, exports signed for the App Store, and
  `testflight.sh` uploaded build `202611150853`, which App Store Connect lists under TestFlight.
- On the development Mac (`run-on-mac.sh`): the app starts and stays running, with no crash
  report.
- Google sign-in (Phase 65): the server's part with a stand-in for Google, the login page with a
  simulated plugin, the plugin's limit on what it opens; the app compiles and signs with it.
- **Checked in the iPhone 17 simulator (iOS 27.2), 3 December 2026,** a simulator build of the
  `privacy` branch pointed at a local copy of the site (`http://localhost:5180`, dev sign-in, a
  made-up student): the privacy policy opens from the login page, in Thai and English, and
  "← Termtrail" comes back; after signing in, the privacy notice comes first and "อ่านแล้ว ไปต่อ"
  records it (version, Thai, the text's hash); setup and the course list work; the header shows
  the account's letter, not a photo, and the database keeps no name or picture; Settings →
  AI ช่วยเรียน starts off, "ใช้ AI" stays greyed until an age is chosen, then turns AI on with
  the age recorded, and one tap turns it off again; "ใช้ปฏิทินใน iPhone" shows iOS's calendar
  prompt with the new start-and-end-times text, and "Don't Allow" gives the message pointing to
  Settings → Termtrail → ปฏิทิน; Settings → ลบบัญชี names the account, and after confirming the
  app says "ลบบัญชีของคุณแล้ว" at the login page, with no row, session, or byte of the account's
  id or email left in the database file or its WAL.
- **Not checked:** Google sign-in in the system sheet, the links that leave the app, the camera
  and location prompts, a calendar with "Allow Full Access", and the "cannot connect" page inside
  the real app. Nor has it run on a phone.
- **Store launch fixes (2026-12), not checked by this documentation:** whether the store build
  compiles with `AppAppleSignIn.swift` and the entitlement is the native lane's check (an
  unsigned compile cannot catch a profile or entitlement mismatch: that is the codesign check
  under "Signing"). Nobody has yet tried the native Apple sheet, the sheet path to Apple, the
  review sign-in, the compact sign-in or a "Report this AI result" in the real app, on a phone or
  an iPad, against Apple's real servers, or with App Review.

### Notes and lectures, 16 November 2026

In build `202611160958`, **My Notes → + Add note → Pen** opens PencilKit inside the writing field. Dragging the top of the tray changes its height. Build `202611160932` introduced the half-screen PencilKit editor for summary annotations. Older builds use the web pen tools where needed. Standalone notes use the full-page editor. Build `202611160616` introduced native Thai and English dictation. The web app serves the prebuilt lecture library to the two trial accounts.

On a physical iPad, open Pen, rest a palm while writing, tap Done, reopen the ink, save and check the image. In a lecture summary, underline a phrase with the Pencil, scroll to **My Notes** above the editor, then save and reopen the annotation. Tap Speak, dictate a sentence, stop and check the saved note. These device checks remain open.
