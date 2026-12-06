# Termtrail on Google Play: the App content declarations

Every declaration Play Console asks for under **Policy and programs → App content**, for the first
**internal testing** release of the Android app (`com.patrick.termtrail`). For each: the answer to
choose, why, and where in the code or docs it comes from (paths from the repository root,
`path:line`). Nothing here is submitted by anyone but the owner.

Checked against the code on the `android-app` branch and the release build's merged manifest
(`native/android/app/build/intermediates/merged_manifests/release/processReleaseManifest/AndroidManifest.xml`,
built 2 December 2026). Google's help pages were read on 2 December 2026 (list at the end).
**Updated the same day for the `privacy` branch** (account deletion, AI consent, the privacy pages,
self-hosted fonts, the web view and download fixes): sections 1, 7, 11, 12, 14 and 15 describe the
code on that branch, which is not deployed yet. Line numbers elsewhere are from `android-app`.
**Updated again on 3 December 2026** after a review of the privacy policy against the code: the AI
notice is version 2 (it names DeepSeek as a company in China, lists lecture ink and what is sent
without an AI button, and asks her age), DeepSeek is declared as a transfer she chooses after a
prominent disclosure rather than a service provider, section 11 cites symbols instead of line
numbers, and the addresses to enter are the English pages.
**Updated for the store launch fixes (the `store` branch, 3 December 2026, not deployed yet):**
section 2 (the App Review sign-in replaces the review Google account), sections 4, 8 and 11's
purchase row (the paid plan is removed), section 11 (Sign in with Apple, AI reports, the location
answer, AI-generated content), section 12 (Apple tokens revoked on deletion) and sections 14 and
15. The decisions cited as D1 to D30 are those of the store launch spec
(`termtrail-store-launch/build/STORE_FIX_SPEC.md`, kept outside the repository); where the code
differs, the code is the truth.

**The Android app is the website.** It is a web view of `https://termtrail.com/`
(`native/capacitor.config.json:7-10`) whose content the owner controls. Google's Data safety help
says data collected through a web view counts when "your app is in control of the code/behavior
delivered through that webview". So everything the site collects through the app is declared
here, plus what the app's own Java code does. Features that exist only in a web browser (web push
notifications, Google Calendar free/busy) are not in the app and are not declared.

## At a glance

| Declaration | Answer | Ready? |
|---|---|---|
| Privacy policy | `https://termtrail.com/privacy/en/` | **Written, not live yet.** Final text in `client/src/legal/privacy.*.md`; live once the owner sets `POLICY_STATUS = "final"` and deploys (section 1). |
| App access ("Sign-in details") | Restricted: sign-in needed. Give the App Review sign-in (an email and password made for review) and the path to an AI result. | **No.** Built (store launch); the owner sets the review login on the server and sets the account up once (section 2). |
| Ads | No | Yes |
| Content rating (IARC) | "No" to every content and interaction question | Yes |
| Target audience and content | Ages 18 and over | Yes (see the Termie and under-18 notes) |
| News apps | Not a news app | Yes |
| Government apps | No | Yes |
| Financial features | "My app doesn't provide any financial features" | Yes |
| Health apps | "My app doesn't provide any health features" | Yes |
| Advertising ID | No | Yes |
| Data safety | The tables below | Answers ready for the `privacy` branch. Delete account URL: `https://termtrail.com/delete-account/en/`. |
| Account deletion | In the app (Settings → Delete account) and by email; web page `https://termtrail.com/delete-account/en/` | **Built, not live yet** (same deploy as the policy; section 12). |

### What internal testing really needs

- **Data safety:** Google's help says: "Apps that are active on internal testing tracks are exempt
  from inclusion in the data safety section", and apps "exclusively active on this track do not need
  to complete the Data safety form" (answer 10787469).
- **Financial features and Health apps:** both help pages say "All developers that have an app
  published on Google Play must complete" the declaration, "including apps on closed testing, open
  testing, or production tracks" (answers 13849271 and 14738291). Internal testing is not named,
  and nothing says it is left out. Answer both now anyway.
- **The others** are not tied to a track on the pages read. `docs/ANDROID_APP.md:192-194` says Play
  Console lists the missing ones before the first release, "even to internal testers". Play Console's
  own list decides. Answering all of them now costs nothing, and every answer below is ready.
- **Before a closed test** (which a new personal account needs before production:
  `docs/ANDROID_APP.md:198-199`), Data safety is required, and with it the account-deletion web
  address. Both pages exist on the `privacy` branch and go live with its deploy (section 12).

---

## 1. Privacy policy

**Answer:** `https://termtrail.com/privacy/en/` (the English page, which links to the Thai one), so
Google's reviewers land on English without looking for the link. `https://termtrail.com/privacy`
also works: the server sends it on to `/privacy/`, the Thai page, which links to `/privacy/en/`.
Enter the same address in the store listing (`native/android/store/LISTING.md`, "App details").

**Why, and where it stands:**

- Google requires a privacy policy link in the store listing **and inside the app**, even if the
  app accessed no personal data (answer 9859455; User Data policy, answer 10144311).
- It must be on "an active, publicly accessible URL", "accessible worldwide without geographical
  restrictions, geofencing, or login requirements", and "on a standard, non-editable webpage (not a
  PDF or downloadable file)" (answer 9859455). The pages are plain HTML files of the build
  (`client/src/legal/legalHtml.ts`, built by `legalPages()` in `client/vite.config.ts`), served
  before sign-in with no script and nothing from another site (`server/test/legalPages.test.ts`).
- **The text:** `client/src/legal/privacy.th.md` and `privacy.en.md`, final wording written on
  2026-12-02, effective 7 December 2026 (`POLICY_VERSION`). Owner's notes, the checklist before
  publishing and what a lawyer should review: `docs/PRIVACY_POLICY_DRAFT.md`.
- **Not live yet:** `POLICY_STATUS` is still `"interim"` (`client/src/legal/policy.ts`), so
  `deploy/update.sh` refuses to deploy. The owner sets it to `"final"` after the checklist, then
  deploys. Until then the live site has no policy page.
- **Links inside the app** (decision 4(h)): beside the sign-in buttons on the front page with what
  Google sends (`client/src/screens/Login.tsx`), the front page's footer
  (`client/src/components/Landing.tsx`), the account menu (`client/src/components/Account.tsx`),
  Settings → Privacy (`client/src/components/PrivacySettings.tsx`), onboarding, the privacy notice
  and the AI notice. `legalPages.test.ts` checks each place.
- PDPA section 23 asks for notice "prior to or at the time of such collection": the link sits beside
  the Google buttons, and the short privacy notice is shown at the first sign-in, before onboarding
  (`client/src/components/PrivacyNotice.tsx`).

## 2. App access ("Sign-in details")

Play Console now shows this as **Sign-in details** (answer 9859455: "Under 'Sign-in details', click
Start declaration").

**Answer:** some or all of the app is restricted (sign-in is needed). Give one set of
instructions with the **App Review sign-in** (store launch, 2026-12; decision D16 of the store
launch spec), not a Google account.

**Why:** the app shows only the sign-in card until someone signs in. Every `/api` route needs a
signed-in account (`requireAuth` in `server/src/index.ts`). On the live site people sign in with
Google or Apple; neither suits a reviewer (Google: "Only provide account credentials specifically
used for testing", details "accessible at all times, reusable, and valid regardless of user
location", a way past 2-Step Verification: answer 15748846). The App Review sign-in is an email
and a password made for review only, which is what Google's form asks for.

**How it works** (`docs/APPLE_SIGN_IN.md`, section 9; `server/src/reviewLogin.ts`):

- **Where it is on screen:** inside the apps only (never in a browser), at the very bottom of the
  sign-in card, a quiet text button **"App Review sign-in"** (Thai: "เข้าสู่ระบบสำหรับผู้ตรวจแอป
  (App Review)"). It opens an email and password form with a **"Sign in"** button
  (`client/src/screens/Login.tsx`; contract 3.2 step 4 of the store launch spec). The button shows
  only while the server has the review login set (`"review": true` in `/api/auth/config`).
- **One fixed account,** set on the server as `REVIEW_LOGIN_EMAIL` and
  `REVIEW_LOGIN_PASSWORD_HASH` (only a one-way scrypt hash is kept; the password is never stored).
  It works whatever the invite list or `SIGNUPS_CLOSED` say, so items that used to be needed here
  (a Termtrail account made before review, the invite list, Google's test users) no longer apply
  to the reviewer. The address must be NEW and used for nothing else: never the owner's, never a
  student's, never signed into with Google or Apple (the server then refuses it), never in
  `ADMIN_EMAILS`, `SHARED_LECTURE_USERS` or `OWN_COURSES_ONLY_USERS`.
- **What the account can and cannot see:** everything a student sees for her own data; never the
  shared lecture content (`canReadSharedLectures` refuses the review account whatever
  `SHARED_LECTURE_USERS` says).
- **Limits:** 5 wrong tries per visitor per 15 minutes, then "try again later"; no 2-step code;
  works from any country (Cloudflare must not block it: `docs/APPLE_SIGN_IN.md`, section 13).
- **Deleting:** a reviewer may delete the account (Settings → Delete account); signing in again
  with the same details makes a fresh, empty account, which shows the privacy notice and the setup
  again.

**The owner, before submitting** (owner steps 6, 8 and 18 of the store launch spec):

1. Choose the new address, make a long random password in the password manager, run
   `npm run review-login-hash --workspace server` on the Mac mini, and set the two variables
   (`docs/APPLE_SIGN_IN.md`, section 9). Never write the email or password into this repository.
2. Sign in once with them in the Android app (or the iPhone app) on a clean device: read the
   privacy notice ("I've read this, continue"), complete the setup (Ramkhamhaeng University, a
   faculty, a program, the entry year and semester, "Get started"), choose this term's courses, and
   answer the AI notice once with "I am 20 or older" and "Use AI", so a reviewer lands in an app
   with content and AI on. Without chosen courses the timetable, exams and study plan stay empty
   by design (Phase 56).
3. Publish the Google OAuth consent screen "In production" and keep new accounts open to everyone
   while the app is in review (`ALLOWED_EMAILS`, `SIGNUPS_CLOSED`, `BETA_OPENS` unset), for a
   reviewer who tries their own Google or Apple account.
4. After approval, keep or turn off the review login (unset both variables and restart: the review
   account is signed out at start-up).

**Fields in Play Console:** username = the review address; password = its password (typed by the
owner into Play Console only, never into this repository); "Any other instructions":

```text
Please use the App Review sign-in, made for review. The details above are an email address and a
password, not a Google account.
1. Open Termtrail. The app opens in Thai: to read it in English, tap "ไทย" at the top right of the
   sign-in screen.
2. At the bottom of the sign-in card, tap "App Review sign-in" (Thai: "เข้าสู่ระบบสำหรับผู้ตรวจแอป
   (App Review)").
3. Enter the email address and password above and tap "Sign in".
The account is set up as a Ramkhamhaeng University student with this term's courses chosen, so
every screen has content. If it was deleted, signing in again makes a fresh account: tap "I've
read this, continue", choose Ramkhamhaeng University, a faculty, a program, this year and
semester as the entry year and semester, tap "Get started", then tick a few courses and save.
AI-generated content: Study > Notes > "+ Add note", type a few lines, tap "Save note". The AI
summary appears with a "Report this AI result" button (if the AI notice appears first, choose
"I am 20 or older" and tap "Use AI"; if AI is off, open the note and tap "Summarise this note
with AI"). Every AI result in the app has this button; reports go to us.
Location, camera, microphone and calendar are asked for only when you use those features, and
each is optional.
```

The AI-result path, checked against the app's labels (`client/src/i18n.tsx`: `sec.study`,
`nav.notes`, `notes.add` "+ Add note", `notes.submit` "Save note", `ai.consent.adult` "I am 20 or
older", `ai.consent.yes` "Use AI", `notes.summarizeNote` "Summarise this note with AI",
`aiReport.open` "Report this AI result"). It differs from the store launch spec's wording ("Save →
Summarise this note with AI → agree to the AI notice"): with AI not yet decided, the AI notice
appears when the first note is saved (`askFirst` in `client/src/components/AiConsent.tsx`) and the
summary is made with the note; "Summarise this note with AI" shows only on a saved note with no AI
summary (AI declined or off). The report button shows only while the server has `AI_REPORTS=on`.

Evidence for the other steps: the language button is on the sign-in page (`LanguageToggle` in
`client/src/i18n.tsx`, shown as "ไทย" while the app is in Thai; kept on the compact in-app sign-in);
onboarding labels `onboard.*` ("Program", "Entry year (B.E.)", "Semester", "Get started");
permissions are asked when first needed (`docs/ANDROID_APP.md`, "What it does").

The Google sign-in itself in the Android app (a Custom Tab; Chrome may show its own welcome screens
first) has still not been tried end to end with a real account: `docs/ANDROID_APP.md`.

## 3. Ads

**Answer:** No, the app does not contain ads.

**Why:** Google counts ads from SDKs, banners, and house ads that "promote your own products or
apps" (answer 9859455). Termtrail has none:

- No ad library: the release build's libraries are AndroidX, Capacitor, Cordova, Kotlin and
  Guava's listenablefuture only
  (`native/android/app/build/intermediates/incremental/lintVitalAnalyzeRelease/release-artifact-dependencies.xml`;
  `native/android/app/build.gradle:60-71`). The web app's dependencies are React, KaTeX and
  Mermaid (`client/package.json:12-17`).
- The front page's "iPhone app" card and App Store button, the only promotion of another app, are
  hidden inside the apps (`client/src/components/Landing.tsx:76`, `:192`).

## 4. Content rating (IARC questionnaire)

Google's help pages read do not list the questionnaire's category names or questions (answers
9898843, 9859655, 188189). Choose by meaning when Play Console shows them:

| Question area | Answer | Why, with evidence |
|---|---|---|
| Email for IARC | hello@termtrail.com | IARC writes to it (answer 9859655). |
| Category | The one for reference, news or educational apps, if offered | A study planner for university students (`native/android/store/LISTING.md`, "App details": category Education). |
| Violence, blood, fear or horror | No | Study planning, notes and practice questions only. |
| Sexual content or nudity | No | As above. |
| Bad language, crude humour | No | As above. |
| Drugs, alcohol, tobacco | No | As above. |
| Gambling, real or simulated | No | No games or prizes. |
| Users can talk to or share content with other users | No | There is no messaging or public posting. Every route for notes, photos, documents, transcripts and annotations returns only the signed-in student's own (`server/src/uploads.ts:5-19`; `server/src/lectureAnnotations.ts:77-86`). The only shared content is transcripts of the university's recorded lectures, with summaries and quizzes prepared from them for the trial; it is read-only and shown only to the accounts listed in `SHARED_LECTURE_USERS` (`server/src/savedLectures.ts:12-18`). |
| Shares the user's location with other users | No | The position goes only to Google Maps to draw a walking route, from the device (`client/src/components/Directions.tsx:1-12`, `:60-73`). No other user or our server gets it. |
| Digital purchases | No | No payment anywhere. Since the store launch fixes the paid plan is gone from the app and the server: the route that switched it on (`/api/subscription/activate`) is removed, the paywall and every price text are deleted, and AI is free (`server/src/ai.ts` `AI_IS_FREE`; decision D18; `server/test/storePublic.test.ts` and `storeClient.test.ts` fail on any `฿99`, `99 บาท` or `/เดือน`); no billing library in the release (`release-artifact-dependencies.xml`). |
| Unrestricted internet access | No | The web view shows only termtrail.com; links to other sites leave the app for Google Maps or the browser (`docs/ANDROID_APP.md:42-44`). |

Content note: the preloaded content is transcripts of the university's recorded lectures, with
summaries, quizzes and mock papers prepared from them (law and politics courses among them,
`CLAUDE.md` line 171). The code calls it "RU's preloaded content", kept to the owner's trial
"while permission for wider release is pending" (`server/src/savedLectures.ts:12`). It is shown
only to the accounts in `SHARED_LECTURE_USERS`. "Nobody in production" is only the code's default
when that setting is missing (`:13-18`); the live site sets it (`CLAUDE.md`, Phase 77), and its
value was not read. Check whether the review account is on that list. With the answers above, Play
Console computes the ratings; IARC Generic is used where no named authority applies (answer 188189).

## 5. Target audience and content

**Answer:** Ages **18 and over** only. Not designed for children.

**Why:** Termtrail is a degree planner for university students ("for Ramkhamhaeng University
students": `client/src/i18n.tsx:1330`; `native/android/store/LISTING.md`). Google's groups are "Age
5 and under", "Ages 6-8", "Ages 9-12", "Ages 13-15", "Ages 16-17", "Ages 18 and over"; a group with
children brings the Families policy (answer 9867159). The app asks no age (onboarding asks only
university, faculty, program, entry year and term: `client/src/screens/Onboarding.tsx:54-66`).
If the owner expects students under 18, adding "Ages 16-17" may bring extra checks. Google says
this group "may be considered to include children in some locales"; that if an app targets users
under 21, "you must consider if they would be considered children under their local laws"; and
that "Any apps that include children in their target audience must comply with" the Families
Policy (answer 9867159). Thai law treats everyone under 20 as a minor (Civil and Commercial Code
s.19; the privacy policy's section 8, "Children and young people", and the lawyer's questions in `docs/PRIVACY_POLICY_DRAFT.md`). So keep "Ages 18 and over" only unless legal
advice says otherwise. Google's **Restrict Minor Access** option is offered only when 18 and over
is the only group chosen (same page).

**If asked whether the app could appeal to children:** No, with one risk to settle first.
Google's help says marketing that suggests a child audience, "such as youthful animation or young
characters in graphic assets", may get the app rejected (answer 9867159). The feature graphic shows
Termie (`native/android/store/feature-graphic.html:10`), a university student drawn in a
"children's-app illustration style" (`docs/brand/nong-term/CHARACTER.md:60`, `:65`), and she is on the
app's signed-out front page. Owner's call: keep her, or use a graphic without her.

## 6. News apps

**Answer:** No, not a news app.

**Why:** in scope are apps in the "News and Magazine" category or that call themselves news or
magazines; "All other apps are out of scope" (answer 9949730). Termtrail is listed as Education and
its texts do not call it news (`native/android/store/LISTING.md`).

## 7. Government apps

**Answer:** No. Termtrail is not made by or for a government.

**Why:** Termtrail is the owner's own app (`docs/ANDROID_APP.md:149-157`). It shows the
university's published timetables and exam dates, imported offline from the registrar's PDFs
(`scripts/import-ru-term.mjs:1-13`), and sends the university nothing (`client/src/ruLinks.ts:18-22`).
Google asks an app that shares government information without being affiliated to make clear it
does not represent a government, and to show its sources (answer 9514050). The listing says the
app is independent of the university (`native/android/store/LISTING.md`), and on the `privacy`
branch the app says it too: "Termtrail is an independent app. Ramkhamhaeng University does not
make, run or endorse it." (owner's decision 15; `legal.independent` in `client/src/i18n.tsx`, in the
front page's footer and on both legal pages).

## 8. Financial features

**Answer:** "My app doesn't provide any financial features."

**Why:** Google's list covers banking and loans, payments and transfers, buy-now-pay-later and
rewards, trading and crypto, and credit, advice and insurance (answer 13849271). Termtrail takes no
payment and moves no money (the paid plan and its activate route are removed: decision D18 of the
store launch spec). The Costs screen only estimates
university fees from the university's fee table (`CLAUDE.md` line 100, Phase 19).

## 9. Health apps

**Answer:** "My app doesn't provide any health features."

**Why:** Google says a general app with no health content uses that option (answer 14738291).
Termtrail has no health or fitness features.

## 10. Advertising ID

**Answer:** No, the app does not use the advertising ID.

**Why:** the merged release manifest has no `com.google.android.gms.permission.AD_ID`. Its only
permissions are INTERNET, ACCESS_NETWORK_STATE, ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION,
CAMERA, READ_CALENDAR, RECORD_AUDIO and the app's own receiver permission
(`native/android/app/build/intermediates/merged_manifests/release/processReleaseManifest/AndroidManifest.xml:36-47`,
`:63-67`). No library that brings it is in the build: no Google Play services ads, no Firebase
(`native/android/app/build.gradle:60-82`: the Google services plugin is applied only if
`google-services.json` exists, and it does not). Google's page says apps targeting Android 13 or
later that use the ID must declare the permission (answer 6048248); this app targets 36
(`docs/ANDROID_APP.md:36`). Check the merged manifest again after adding any library (for example
Firebase for notifications: `docs/ANDROID_APP.md:73`).

---

## 11. Data safety

### Google's definitions, applied

From answer 10787469:

- **Collected** = sent off the device, by the app, its libraries, or a web view whose content the
  app controls. Data handled only on the device is not collected.
- **Shared** = sent to a third party. Not sharing: a **service provider** that processes it "on
  your behalf"; a transfer the user starts and "reasonably expects"; a transfer "based on a
  prominent in-app disclosure and consent that meets the requirements described in our User Data
  policy" (as quoted by the 2026-12-03 review; re-read answer 10787469 before filling the form);
  legal requests; anonymous data.
- **Processed ephemerally** = held only in memory, no longer than needed for that real-time
  request.
- **Optional** only if every user can choose not to provide it and the app still works.

How the third parties are treated below (the `privacy` branch):

| Who | Gets | Treated as | Why |
|---|---|---|---|
| Cloudflare | All traffic to termtrail.com (`docs/DEPLOY_SUBPATH.md`, "After the move"). Web Analytics (`/cdn-cgi/rum`) is turned OFF by the owner before the policy goes live (decision 16; the policy says so) | Service provider: not shared | Cloudflare's privacy policy, section 6: it is "a data processor for any of the content provided by Customers and End Users". |
| DeepSeek (AI) | Only after her yes in the AI notice: note text, photos and handwriting, ink on lecture summaries or transcripts, edited lecture summaries, documents, answers she asks AI to mark (`server/src/ai.ts` `aiText`/`aiChatCompletions`, refused without consent: `server/src/aiConsent.ts`). Never her name, email or account ID; pictures without metadata | **Not shared: a user-consented transfer after a prominent in-app disclosure** (`client/src/components/AiConsent.tsx`; enforced by the server at every AI call) | The AI notice (version 2) appears in the app before the first send. It says what is sent (including lecture ink), why, what is sent without an AI button (a new note's summary, ink, photos and notes added to a lecture, "Extract text"), to whom ("DeepSeek, a company in China, and its servers are outside Thailand"), that it is optional and where to turn it off, and asks her age (20 or older, or under 20 with a parent's or guardian's agreement) before "Use AI" can be pressed; "Don't use AI" is just as prominent. The server refuses every AI call without her current yes (`server/test/aiConsent.test.ts`, `server/test/aiGateway.test.ts`, which also fails if the code gains an AI purpose the notice does not name). This is not declared as a **service provider**: Google's deletion FAQ expects a developer to have a service provider delete data on request, and the delete page says honestly that what was already sent to DeepSeek cannot be deleted by us. Google's User Data policy keeps third-party AI integrations under its limited-use rules (answer 10144311), and DeepSeek's Open Platform terms (clauses 3.3, 5.5) say nothing about where or how long it keeps API data or that it does not train on it: get that in writing from DeepSeek (section 14). If DeepSeek will not give it, or the owner prefers, declare Photos, Files and docs and Other user-generated content as **shared** with DeepSeek (optional, the user's choice). |
| Google Maps | The phone's position, inside the embedded map's address, rounded to 5 decimals (`client/src/maps/locate.ts` `embedUrl`; `client/src/components/Directions.tsx`); with no position, the building, the language and the region; her IP address | User-initiated: not shared | She taps "Walking directions", and a line under the button says BEFORE the tap that her position goes to Google Maps and that Termtrail does not receive it (`map.sendsPosition`, `server/test/directionsNotice.test.ts`); the position is read only after the tap. Third-party cookies are turned off in the Android web view (`MainActivity.java`, `server/test/androidWebView.test.ts`). Whether partitioned (CHIPS) cookies are refused too was not verified, so nothing here claims that Google's map can set no cookies at all. |
| Google / Apple Calendar | Her calendar link, if she subscribes (`client/src/components/CalendarLinks.tsx`) | User-initiated: not shared | She adds it to her own calendar. |
| Google sign-in | Termtrail asks Google for the `email` scope only (`GOOGLE_SCOPES` in `server/src/auth.ts`), on the web and in the apps; Google's answer gives her email address and Google account ID (it can also carry a link to her profile picture, which Termtrail does not use or keep), and the server finishes the sign-in with Google | Not sharing | Google is the sign-in provider she chooses. Termtrail keeps her email address and Google account ID and nothing else from Google: no name and no profile picture (owner 2026-12-02; `findOrCreateUser` in `server/src/auth.ts`; the names and picture addresses stored before are cleared by migration 066 at the `privacy` deploy; `server/test/noNameOrPhoto.test.ts`). The app loads no picture from Google: the account button shows the first letter of her email. Outside the app, the owner adds testers' emails to the project's test-user list and to Play's testers list (the policy says so, section 5). |
| Apple sign-in (store launch) | Termtrail asks Apple for the `email` scope only, never the name (decision D15), in the iPhone app (Apple's own sheet), in a browser and in the Android app (Apple's sign-in page in a Custom Tab). Apple's signed answer gives her email address (or an address Apple's Hide My Email made) and her Apple account ID; at every Apple sign-in the server exchanges Apple's one-time code for a token, kept only to end the link with Apple: when the account is deleted, or when Apple tells the server she stopped using Sign in with Apple for Termtrail (`server/src/appleSignIn.ts`, `server/src/appleId.ts`; owner 2026-12-03 (Q20)). In both cases the server sends that token back to Apple to revoke it | Not sharing | Apple is the sign-in provider she chooses; the revocation is required by Apple (guideline 5.1.1(v)) and sends Apple nothing it did not issue. **No new data type:** the email address and the Apple account ID are the Email address and User IDs rows below; the token is part of the account (Account management). Not in her data copy, never logged (D8, D23). |
| Android System WebView (made by Google) | Addresses the app opens are checked with Google Safe Browsing ("the default value of EnableSafeBrowsing is true"). Usage and diagnostic data: none, the app opts out | Not collected by the app: part of Android | `android.webkit.WebView.MetricsOptOut` = true (`native/android/app/src/main/AndroidManifest.xml`; `androidWebView.test.ts`; `native/scripts/check-android-manifest.mjs` fails a build whose merged manifest lacks it). The privacy policy (section 5) says both. |
| Android's download manager | Nothing of hers but the file: it fetches the study plan's calendar file from a one-time address (`/api/dl/<token>`, once, within 2 minutes, no cookie or other header) | User-initiated on-device transfer: not shared | Google lists "On-device transfer to another app" as sharing even when nothing leaves the device (answer 10787469). Here she taps "Save calendar file", the receiver is Android's own download manager, and it gets no sign-in (`server/src/downloadLinks.ts`, `AppDownloadPlugin.java`; `downloadLinks.test.ts`, `appDownload.test.ts`, `androidWebView.test.ts`). |
| Android's speech recognizer | Her voice, if she taps Speak | Declared as collected, ephemeral, not shared | See "Voice or sound recordings" below. |

Google Fonts are gone: every font is bundled and served from termtrail.com (`client/src/fonts.ts`;
`server/test/fontsSelfHosted.test.ts` fails on any Google font address), so that row is no longer
here.

**IP addresses.** Termtrail's server and Cloudflare see her IP address with every request, and
Google sees it for sign-in and the map (rows above). Termtrail does not store IP addresses and
does not use them to find where she is (privacy policy section 2, "Technical information"). Google's
FAQ: "disclose your collection, use and sharing of IP addresses based on their particular usage and
practices", and declare location when IPs are used to find it (answer 10787469). So no location type
is declared for IPs.

### Overview questions

| Question (as the help page describes it) | Answer | Evidence |
|---|---|---|
| Does the app collect or share any of the required user data types? | Yes | The tables below. |
| Is all user data collected by the app encrypted in transit? | **Yes** | The app loads only `https://termtrail.com/` (`server.url` in `native/capacitor.config.json`); a release allows no plain http (`native/android/app/build.gradle`, `native/scripts/check-android-manifest.mjs`); the server sends Strict-Transport-Security and sends any plain-http request on to https (`httpsOnly` in `server/src/transport.ts`, `server/test/transport.test.ts`); the sign-in cookie is Secure (`sessionCookie` in `server/src/sessionStore.ts`, `server/test/signInPromises.test.ts`); the map and AI calls are https (`embedUrl` in `client/src/maps/locate.ts`; `deepSeekBaseUrl` in `server/src/env.ts`). Inside the server's own computer, the tunnel reaches the server over `http://127.0.0.1:3300`, which is not a network, and in production the server listens on 127.0.0.1 only (`listenHost` in `server/src/transport.ts`). |
| Do you provide a way for users to request that their data is deleted? | **Yes** | In the app: Settings → Delete account (the whole account) and Settings → Reset account (everything she made, the account kept); outside the app: email hello@termtrail.com from the sign-in address, done within 30 days (`client/src/legal/delete-account.*.md`). Google: "There is no prescribed mechanism"; "in-app features, contact forms, or a dedicated email alias" count (answer 10787469). Code: `server/src/accountDelete.ts`, `server/src/deleteAccountCli.ts`, `server/src/accountReset.ts`. |
| Account creation | Yes: Sign in with Google and Sign in with Apple (OAuth). The help pages read do not quote the form's options. | A first Google or Apple sign-in creates the account (`findOrCreateUser` through `signIn` in `server/src/auth.ts`; every Apple sign-in ends in the same `signIn`). The App Review sign-in (an email and password) is one account set by the owner for reviewers, not a way for anyone to make an account. |
| Delete account URL | `https://termtrail.com/delete-account/en/` | Section 12. Live with the `privacy` deploy. |
| A way to delete some or all data without deleting the account | Yes, in the app: Settings → Reset account, and deleting notes, documents, reminders, events and bookings one by one | `server/src/accountReset.ts`; `deleteNote` in `server/src/notes.ts`; `deleteMaterial` in `server/src/materials.ts`. No web address for it. |
| Independent security review | No (optional) | Google calls it "an optional review undertaken and paid for by developers". |

### Data types

Columns: **Collected** · **Shared** · **Ephemeral** (only asked when collected) · **Required or
optional** · **Purposes**.

App Store Connect's App Privacy must describe the same data (one server for both apps):
`native/ios/store/APP_STORE.md`, "App Privacy", maps each type below to Apple's and says where the
two forms' answers differ and why (Diagnostics' purpose, Device or other IDs, search history,
audio). Change both together.

#### Location

| Type | Collected | Shared | Ephemeral | Req./opt. | Purposes | What it is, evidence |
|---|---|---|---|---|---|---|
| Approximate location | Yes | No | No | Optional | App functionality | Android 12+ lets her give only an approximate position (both permissions asked: the `ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION` `uses-permission` lines in `native/android/app/src/main/AndroidManifest.xml`); then that is what goes to Google Maps. |
| Precise location | Yes | No | No | Optional | App functionality | When she opens walking directions with a map key set, the position, rounded to 5 decimals (about 1 m), goes from the device to Google inside the map's address (`client/src/components/Directions.tsx`; `client/src/maps/locate.ts` `embedUrl`); a line under the button says so before the tap (`directionsNotice.test.ts`). Never to our server. "Where am I?" stays on the phone (`client/src/screens/CampusMap.tsx`) and is not collected. Ephemeral answered No because the position leaves for Google, whose keeping is not ours to state. |

**Location and the App Store answer (store launch).** App Store Connect's App Privacy asks the same
question with a different definition, and the owner decides it there (`native/ios/store/APP_STORE.md`,
"App Privacy"): declare Precise Location as App Functionality, not linked, not used for tracking,
or explain why not. Keep the two stores consistent. On Google Play, Yes (above) is the safer
answer either way: Google counts data that a web view the app controls sends off the device, and
the position does leave the device for Google's map, even though our server never receives it.

#### Personal info

| Type | Collected | Shared | Ephemeral | Req./opt. | Purposes | What it is, evidence |
|---|---|---|---|---|---|---|
| Name | **No** | | | | | Not collected (owner 2026-12-02): sign-in asks Google for the `email` scope only and stores no name (`GOOGLE_SCOPES` and `findOrCreateUser` in `server/src/auth.ts`); the dev login has no name box. The names stored before are cleared by migration 066 when the `privacy` branch is deployed (`server/test/noNameOrPhoto.test.ts`). Answer No only once that deploy is live. |
| Email address | Yes | No | No | Required | App functionality, Account management | Matches the account and is shown in the account menu (`findOrCreateUser` in `server/src/auth.ts`; `client/src/components/Account.tsx`). From Google, or from Apple (only the token's verified `email`; with Hide My Email it is an address Apple made, which is a separate account here: D2, D11). The review account's address is the owner's, set on the server. |
| User IDs | Yes | No | No | Required | App functionality, Account management | Google account ID, Apple account ID (`users.apple_sub`, with Apple's token and the client it was issued to, kept only to revoke the link on deletion or after Apple's `consent-revoked` notice: D8, owner 2026-12-03 (Q20)) and Termtrail account ID (`findOrCreateUser` in `server/src/auth.ts`; `server/src/appleSignIn.ts`); "an account ID" is Google's own example. Sign in with Apple adds no data type beyond this row and Email address. |
| Address | No | | | | | Not asked anywhere. |
| Phone number | No | | | | | Not asked. |
| Race and ethnicity | No | | | | | Not asked. |
| Political or religious beliefs | No | | | | | Not asked. What she writes in notes is under Other user-generated content. |
| Sexual orientation | No | | | | | Not asked. |
| Other info | Yes | No | No | Required | App functionality | University, faculty, program, entry year and term (onboarding: `client/src/screens/Onboarding.tsx:54-66`; university and program are required there), graduation goal (`server/src/trailRoutes.ts:360-368`), grades she enters (`server/src/results.ts:50-87`), exam room and seat she types (`server/src/myExams.ts:71-113`), her answers to the privacy notice (which version, when: `server/src/privacyNotice.ts`) and to the AI notice (yes or no, which version, when, and the age answer it asks: `server/src/aiConsent.ts`). |

#### Financial info

| Type | Collected | Evidence |
|---|---|---|
| User payment info | No | No payment code; no billing library. |
| Purchase history | No | Nothing can be bought: the paid plan, its paywall and its activate route are removed (D18); `GET /api/subscription` only reports that AI is free (`AI_IS_FREE` in `server/src/ai.ts`). No payment was ever taken. |
| Credit score | No | |
| Other financial info | No | The Costs screen estimates fees; nothing financial about her is stored. |

#### Health and fitness, Messages, Contacts, Web browsing

| Type | Collected | Evidence |
|---|---|---|
| Health info, Fitness info | No | No such features. |
| Emails, SMS or MMS, Other in-app messages | No | No messaging between users. |
| Contacts | No | No contacts permission (merged manifest `:36-47`). |
| Web browsing history | No | The web view shows only termtrail.com; other sites open outside the app (`docs/ANDROID_APP.md:42-44`). |

#### Photos and videos

| Type | Collected | Shared | Ephemeral | Req./opt. | Purposes | What it is, evidence |
|---|---|---|---|---|---|---|
| Photos | Yes | No (DeepSeek: a transfer she chooses after the AI notice; see the DeepSeek row above) | No | Optional | App functionality | Note photos from the camera or gallery and handwritten pages, stored on the server without EXIF/GPS or other metadata (`server/src/storedImages.ts`, `storedImages.test.ts`); read by AI only after her yes (`server/src/aiConsent.ts`). Camera permission: `AndroidManifest.xml`. |
| Videos | No | | | | | The app takes no video. |

#### Audio files

| Type | Collected | Shared | Ephemeral | Req./opt. | Purposes | What it is, evidence |
|---|---|---|---|---|---|---|
| Voice or sound recordings | **Yes** | No | Yes | Optional | App functionality | The app asks for RECORD_AUDIO (its `uses-permission` line in `native/android/app/src/main/AndroidManifest.xml`; only when she taps Speak: `server/test/permissionsOnUse.test.ts`) and starts Android's speech recognizer itself (`native/android/app/src/main/java/com/patrick/termtrail/AppDictationPlugin.java:34`, `:48-50`, `:120-126`); the recognizer (Google's on most phones) may send her voice to Google to transcribe (`docs/ANDROID_APP.md:72`). Her tap on Speak starts it, and the app's own code never receives audio (`onBufferReceived` is empty) and gets back text only (`:78-83`), hence Shared No and Ephemeral Yes. Answering No is arguable (Google's help defines collection by the app and its libraries and does not mention system services), but that reads the definition narrowly, and a reviewer can see the microphone permission. The privacy policy says Speak uses Google's recognizer. |
| Music files, Other audio files | No | | | | | |

#### Files and docs

| Type | Collected | Shared | Ephemeral | Req./opt. | Purposes | What it is, evidence |
|---|---|---|---|---|---|---|
| Files and docs | Yes | No (DeepSeek: a transfer she chooses after the AI notice; see the DeepSeek row above) | No | Optional | App functionality | Documents uploaded in the lecture-notes screen (PDF, pictures, text) with their file names (`server/src/materials.ts` `storeMaterial`); text read from them, by AI for pictures and unreadable PDF pages only after her yes; imported lecture transcript files (`server/src/lectures.ts`), which are never sent to AI (`privateTranscripts.test.ts`, `aiConsent.test.ts`). Deleting a document deletes its files (`deleteMaterial`). |

#### Calendar

| Type | Collected | Shared | Ephemeral | Req./opt. | Purposes | What it is, evidence |
|---|---|---|---|---|---|---|
| Calendar events | Yes | No | No | Optional | App functionality | Reminders, to-dos and events (such as work shifts) she adds to Termtrail's calendar (`server/src/reminders.ts:129-145`, `:210-249`), her exam dates and seats (`server/src/myExams.ts:71-113`), e-Testing bookings (`server/src/etestingBookings.ts:81-100`). **Not collected:** busy times read from the phone's calendars, which stay on the phone (`native/android/app/src/main/java/com/patrick/termtrail/AppCalendarPlugin.java:26-39`, `:134-193`; `client/src/busyTimes.ts:1-13`; `client/src/components/TermPreview.tsx:74`). The calendar link she subscribes to is user-initiated. Google defines this type as "Information from a user's calendar such as events, event notes, and attendees" (answer 10787469). Declared Yes for what she enters in Termtrail's own calendar: that over-declares rather than under-declares, and the privacy policy (section 2, "Your studies") says these are entries she makes in Termtrail, while busy times from her phone's calendar stay on the phone (section 3). Alternative (owner's call): answer No here and put the same items under Other user-generated content and Other info. |

#### App activity

| Type | Collected | Shared | Ephemeral | Req./opt. | Purposes | What it is, evidence |
|---|---|---|---|---|---|---|
| App interactions | Yes | No | No | Required | App functionality, Account management | Last sign-in time (`findOrCreateUser` in `server/src/auth.ts`), used to delete accounts unused for 2 years (`server/src/retention.ts`); each signed-in device's last request, kept as the session's expiry (`server/src/sessionStore.ts`). No page-view analytics: Cloudflare Web Analytics is off (decision 16; owner's checklist in `docs/PRIVACY_POLICY_DRAFT.md`). If it were on, add Analytics here. |
| In-app search history | Yes | No | No | Optional | App functionality | The words of a note search, and of the search in lecture annotations, are sent to the server, used for that search and not stored (`server/src/notes.ts:143-146`; `client/src/components/AnnotationSearch.tsx:22` → `server/src/lectureAnnotations.ts:174-190`; no request log: `server/src/index.ts:7-98`). Ephemeral answered No because the words travel in the address through Cloudflare, whose logging is not known; change to Yes once the owner confirms Cloudflare keeps no such logs. |
| Installed apps | No | | | | | The manifest's `<queries>` only find a browser, camera and speech recognizer on the phone (`AndroidManifest.xml:54-73`); nothing is sent. |
| Other user-generated content | Yes | No (DeepSeek: a transfer she chooses after the AI notice; see the DeepSeek row above) | No | Optional | App functionality | Note text and titles (typed or dictated), edits, ink and handwriting, reminder notes, typed quiz answers, lecture annotations, edited summaries (`server/src/notes.ts`; `server/src/lectureAnnotations.ts`; `server/src/quiz.ts`; `server/src/lectures.ts`). Sent to DeepSeek only after her yes in the AI notice. **AI reports** (store launch, D19): when she taps "Report this AI result", the AI's output she reported (at most 2,000 characters; never her own text: for combined lecture notes the AI's summary lines and which passage went under each, not the passages (once she has edited the summary, each line by its number instead of its text); a summary she edited or an ink reading she corrected has no button, review fix 2026-12-03), her reason and an optional comment, linked to her account (`server/src/aiReports.ts`, table `ai_reports`); kept until the owner has looked at it, at most 180 days (`AI_REPORT_DAYS`); removed by Reset and Delete account, included in her data copy; never sent to DeepSeek. Only while `AI_REPORTS=on`. |
| Other actions | Yes | No | No | Optional | App functionality | Courses chosen each term (`server/src/api.ts:404-426`), quiz, mock and lecture-quiz answers and scores, flashcard reviews (`server/src/flashcards.ts:185-224`), study timer sessions (`server/src/analytics.ts:48-63`), ticked study tasks. |

#### App info and performance

| Type | Collected | Shared | Ephemeral | Req./opt. | Purposes | What it is, evidence |
|---|---|---|---|---|---|---|
| Crash logs | No | | | | | No crash-reporting library (`client/package.json:12-17`; release libraries). |
| Diagnostics | Yes | No | No | Required | Analytics | One server log line per sign-in step: time, device kind read from the user agent ("Android"), the step and outcome; no name, email, account ID or IP (`signInLog` in `server/src/auth.ts`; `/api/auth/me` writes nothing: `authMeQuiet.test.ts`). Also server error messages, which now and then can include part of what was being saved or read (errors are logged whole). Logs are deleted after 90 days (`server/src/logRetention.ts`, with `LOG_DIR` set). Google's purpose "Analytics" covers data about "how it performs". |
| Other app performance data | No | | | | | Cloudflare Web Analytics (page-load timing from `/cdn-cgi/rum`) is turned off before the policy goes live (decision 16). Answer Yes (Analytics) only if it is ever turned back on. |

#### Device or other IDs

| Type | Collected | Shared | Ephemeral | Req./opt. | Purposes | What it is, evidence |
|---|---|---|---|---|---|---|
| Device or other IDs | Yes | No | No | Required | App functionality, Account management | The random sign-in session ID in the `connect.sid` cookie of the app's web view, kept on the server for 30 days (`sessionCookie` and `SqliteSessionStore` in `server/src/sessionStore.ts`; `server/test/signInPromises.test.ts`). Google: "Identifiers that relate to an individual device, browser or app". No advertising ID (section 10). Web push addresses exist only in browsers, never in the app (`client/src/push.ts:31`). |


### AI-generated content

Google Play's AI-generated content policy asks for a way to report or flag AI output from inside
the app (as decision D30 of the store launch spec cites it; the policy page itself was not re-read
for this update: check it before filling the form). Termtrail's AI writes note summaries, readings
of photos and handwriting, practice questions, marking of written answers, course summaries,
chapter suggestions, lecture summaries and notes, and mock-exam questions (only after her yes in
the AI notice; it never makes images, voices or content for other users).

- **Every AI output has a "Report this AI result" button** ("รายงานผลลัพธ์ AI นี้"; a thumbs-down
  icon) beside it and beside every AI disclaimer (`client/src/components/ReportAiButton.tsx`;
  decisions D19, D30; `server/test/storeClient.test.ts` checks each screen has one). It opens a
  dialog: what is wrong (wrong / inappropriate or harmful / something else), an optional comment,
  and a line saying what is sent and that nothing goes to DeepSeek. Nothing is sent before "Send
  report".
- **The AI's output only, never her own text** (review fix 2026-12-03): for combined lecture notes the
  report carries the AI's summary lines and which of her passages went under each (by reference),
  not the passages (once she has edited the summary, each line by its number instead of its text);
  a summary she edited, or an ink reading she corrected, is her own text and has no report button.
- **Stored for the owner to review**: `POST /api/ai/reports` keeps the AI's output she reported,
  her reason and comment, linked to her account (Data safety above); at most 20 per account per day; kept until
  the owner closes it, at most 180 days. The owner reads them with
  `npm run ai-reports --workspace server -- list` and closes each with `done <id>`
  (`docs/APPLE_SIGN_IN.md`, section 10). There is no in-app screen for the owner and no reply to
  the student (store launch spec, section 6).
- **Off until `AI_REPORTS=on`** on the server, which the owner sets only once the privacy policy
  describes reports (store launch spec, section 4). With it off the button is not shown: set it
  before submitting.

---

## 12. Account deletion

**Answer for the Data safety form's "Delete account URL":** `https://termtrail.com/delete-account/en/`
(English, linking to the Thai page; `https://termtrail.com/delete-account` also works and opens
the Thai page, which links to `/delete-account/en/`). Built on
the `privacy` branch; live with the same deploy as the privacy policy (section 1).

### What a student can do (on the `privacy` branch)

- **In the app:** Settings → **Delete account** (a card under Reset account; `ConfirmDialog` shows
  her email; `client/src/screens/Settings.tsx`, `client/src/accountDelete.ts`). `POST
  /api/account/delete` runs `deleteAccount(db, userId)` (`server/src/accountDelete.ts`): in one
  transaction everything Reset deletes, her results, her subscriptions, every other row with her
  `user_id` (read from the database, so a new table is covered), every stored session of hers, then
  the account; then her uploaded files and a WAL checkpoint (deleted rows are zeroed:
  `secure_delete`). She is signed out everywhere and lands on the front page, which says the
  account was deleted. The privacy notice screen offers the same ("Don't want to continue? Delete
  my account"), and the route stays open behind the notice gate.
- **Outside the app (the web resource):** the public page `client/src/legal/delete-account.*.md`
  names "Termtrail" and "Patrick Tanna", gives the in-app steps (with the real button names:
  `legalPages.test.ts` checks them), and a way that needs no sign-in or reinstall: email
  hello@termtrail.com from the sign-in address, done within 30 days, with the owner's tool
  `server/src/deleteAccountCli.ts` (the same `deleteAccount`).
- **Removing Termtrail in her Google account** (myaccount.google.com/linkedapps) still deletes
  nothing ("This doesn't delete your data on the app": support.google.com/accounts/answer/13533235),
  and both legal pages say so.
- **Sign in with Apple (store launch).** Deleting an account that signed in with Apple also ends
  Termtrail's access at Apple: a database trigger copies Apple's token (with no user ID or email)
  into `apple_revocations` as the account row is deleted, and right after `POST /api/account/delete`
  answers, the server revokes it at Apple; a worker retries every minute with backoff (1, 5, 30
  minutes, then hourly) if Apple cannot be reached. A row goes only when Apple confirms (or says
  the token is already dead), or after 7 days (`APPLE_REVOCATION_DAYS`). This covers every way an
  account is deleted (the app, the owner's tool, the 2-year job) because it is one trigger
  (decision D9). The server log then shows `apple revocations: 1 done` (counts only).
- **Stopping Sign in with Apple in her Apple Account settings** signs her out of Termtrail
  everywhere and ends the token, but deletes nothing else; if her Apple Account itself is deleted
  and her Termtrail account can only be reached through an address Apple's Hide My Email made, the
  server deletes the Termtrail account (Apple's server-to-server notice, decision D10).

### Google's requirements, and how each is met

From the account-deletion help (answer 13327111) and the User Data policy (answer 10144311):

| Requirement | Met by |
|---|---|
| "If your app allows users to create an account from within your app" | It does: a first Google or Apple sign-in creates the account. |
| "a readily discoverable option to initiate app account deletion from within your app and outside of your app" | Settings → Delete account; the public page; links to the page in Settings, the account menu's privacy sheet, the front page's footer and the policy. |
| The web resource names the app or developer as on the listing and works without the app | The page names Termtrail and Patrick Tanna (the developer name on the listing must read Patrick Tanna: `LISTING.md`), and offers email. |
| "You must also delete the user data associated with that app account." Data kept only "for legitimate reasons", explained | Everything with her `user_id` goes (`server/test/accountDelete.test.ts` fills every table and checks no byte of hers is left in the file). What stays, each with its period, is on the page: backups 14 days, server logs 90 days, unlinked AI cost records 90 days, a hash of a revoked calendar address 180 days, a one-way hash of her account ID 15 days (to redo the deletion after a restore, trimmed every hour: `server/test/retention.test.ts`), Apple's token (linked to nobody) only until Apple confirms its revocation, at most 7 days (store launch; the page must say so once the policy step of the store launch spec, section 4, is done), entries in the server's env lists until the owner removes them, with a hash of the entry keyed by `SESSION_SECRET` in the database meanwhile so the server keeps warning (`server/test/deletionJournal.test.ts`). The numbers are tested against `RETENTION` (`legalPages.test.ts`). |
| Service providers | DeepSeek is not declared as a service provider (section 11: a transfer she chose after the in-app notice), so the delete page says honestly that what was already sent cannot be deleted by us and DeepSeek's own rules apply. Testers' lists at Apple and Google: the owner removes the email (the page promises it, and `deleteAccountCli.ts` prints the reminder). |
| "Temporary account deactivation ... does not qualify" | Deletion is immediate and final (no grace period, no undo). |
| "within a reasonably quick period of time" | In the app: at once. By email: within 30 days. |

### Accounts of people not invited (decision 3)

On the `privacy` branch, while `ALLOWED_EMAILS` is set, a sign-in by an address not on it makes no
account, in the browser, from the iPhone and Android apps and at the dev login (`signIn` in
`server/src/auth.ts`; `inviteOnly.test.ts`, `inviteOnlyDevLogin.test.ts`, `signInPaths.test.ts`).
The about 806 accounts made on 1 and 2 December are kept and work once the beta opens (owner's
decision).

## 13. Permissions in the release (no special declaration needed)

The merged release manifest asks for INTERNET, ACCESS_NETWORK_STATE, ACCESS_COARSE_LOCATION,
ACCESS_FINE_LOCATION, CAMERA, READ_CALENDAR and RECORD_AUDIO
(`.../processReleaseManifest/AndroidManifest.xml:36-47`). Google names SMS and Call Log as examples
needing a Permissions Declaration Form (answer 9859455); the app asks for neither, nor for location
in the background, nor for all files. Each permission is asked only when its feature is first used
(`native/android/app/src/main/AndroidManifest.xml:75`) and none is required to install
(`:89-93`).

## 14. Left for the owner

1. **The App Review sign-in** (replaces the review Google account this item used to ask for):
   choose a new address used for nothing else, make the password in the password manager, run
   `npm run review-login-hash --workspace server` on the Mac mini, set `REVIEW_LOGIN_EMAIL` and
   `REVIEW_LOGIN_PASSWORD_HASH`, sign in once with them in the app and set the account up (privacy
   notice, setup, this term's courses, AI on), and enter the email and password ONLY in Play Console
   → App content → App access, with the instructions in section 2 (`docs/APPLE_SIGN_IN.md`,
   section 9). Keep `SHARED_LECTURE_USERS` free of `*`, the review account and testers' accounts.
2. **Publish the privacy pages:** read the final texts (`client/src/legal/*.md`), go through the
   checklist in `docs/PRIVACY_POLICY_DRAFT.md` (Cloudflare "Always Use HTTPS" on and Web Analytics
   off, FileVault on, no other copies of the data, `HOST` and `LOG_DIR` set, hello@termtrail.com
   working, developer name "Patrick Tanna"), set `POLICY_STATUS = "final"` in
   `client/src/legal/policy.ts` and `server/src/privacyNotice.ts`, and deploy (section 1).
3. Then enter `https://termtrail.com/privacy/en/` (privacy policy) and
   `https://termtrail.com/delete-account/en/` (Delete account URL) in Play Console, the same privacy
   address in App Store Connect and on Google's OAuth consent screen, and open both in a private
   window to check they load without signing in.
4. Decide on Termie in the feature graphic (section 5). Keep the target audience at 18 and over
   unless legal advice says otherwise (the policy's under-20 wording is interim: decision 11).
5. **DeepSeek in writing.** Ask DeepSeek to confirm in writing where API requests are processed
   and stored, how long they are kept, and that API inputs are not used for training. Until then
   section 11 declares it as a user-consented transfer after the prominent disclosure; if DeepSeek
   will not confirm, declare Photos, Files and docs and Other user-generated content as **shared**
   (optional, the user's choice). The lawyer's questions are in `docs/PRIVACY_POLICY_DRAFT.md`.
6. **Voice recordings and Calendar events:** confirm the answers chosen in section 11.
7. Confirm what Cloudflare logs for termtrail.com (affects "In-app search history" being ephemeral),
   and that no Cloudflare feature sets its own cookie.
8. A copy of her data on request: the tool now exists (`server/src/exportAccountCli.ts`,
   `docs/DEPLOY_SUBPATH.md`, "A copy of her data asked for by email"). Send it within 30 days of
   the request, then delete the folder it wrote.
9. **No name or picture from Google (owner 2026-12-02).** In Google Auth Platform → Data Access,
   remove `.../auth/userinfo.profile` from the consent screen's scopes (keep `.../auth/userinfo.email`,
   and `calendar.freebusy` for busy times); the app no longer asks for it. In Data safety answer
   **Name: No** once the `privacy` deploy (which clears the stored names) is live.
10. **Store launch (2026-12), in this order** (owner steps of the store launch spec, section 5):
    - The privacy policy version that describes Sign in with Apple, the review login and AI reports
      is in force before any of their variables is set.
    - Sign in with Apple: the key, the Private Email Relay and the five `APPLE_*` variables
      (`docs/APPLE_SIGN_IN.md`), and `AI_REPORTS=on`, so the "Report this AI result" button shows
      (section 11, "AI-generated content").
    - Publish Google's OAuth consent screen "In production", and keep new accounts open to everyone
      (`ALLOWED_EMAILS`, `SIGNUPS_CLOSED`, `BETA_OPENS` unset) while the app is in review.
    - Try the Apple button in the Android app (Custom Tab) on the emulator or a phone: it has not
      been tried on Android by anyone.
    - Data safety: the Apple and AI-report additions in section 11, and the location answer kept
      consistent with the App Store's App Privacy decision.
    - The store listing's support address: `https://termtrail.com/support/en/` (LISTING.md, "App
      details").
    - Cloudflare lets Google's reviewers through (no country block or bot challenge on
      `termtrail.com/*`; `docs/APPLE_SIGN_IN.md`, section 13), and an uptime monitor on
      `https://termtrail.com/api/up`.
    - From time to time, read AI reports: `npm run ai-reports --workspace server -- list`, then
      `done <id>` for each.

Done on the `privacy` branch (were open here before): the AI notice and consent, enforced on the
server (version 2 on 2026-12-03, with her age answer); the JSON copy of her data; HTTPS enforced by
the server itself; walking directions saying it before the tap; `MetricsOptOut` and third-party cookies off in
the Android web view; one-time download addresses instead of the session cookie; whole-account
deletion and its web page; the invite-list gap; the privacy link beside the sign-in buttons, in
Settings and in the account menu; fonts served from termtrail.com.

## 15. Not verified

- The exact wording of Play Console's options (IARC categories and questions, the Sign-in details
  choices, the account-creation methods in Data safety): the help pages read do not list them.
- Whether Play Console really blocks an internal-testing release until each declaration is done.
- A review of an internal-testing release: whether Google reviews one, and whether the Custom Tab
  sign-in works on Google's review devices. A full Google sign-in in the Android app has not been
  done by anyone yet (`docs/ANDROID_APP.md`), nor has Sign in with Apple in its Custom Tab, nor the
  App Review sign-in, the compact sign-in or a "Report this AI result" in the Android app as built.
- Android System WebView's own traffic: what it does was read in Android's documentation
  (section 11); the traffic itself was not measured. `WebViewPrivacyTest.java` (instrumented) has
  not been run yet.
- The real download manager with a one-time address, on a phone.
- The live server's settings (`ALLOWED_EMAILS`, `SHARED_LECTURE_USERS`, `GOOGLE_MAPS_EMBED_KEY`,
  the AI key), Cloudflare's settings, FileVault: not read. The `privacy` branch is not deployed.

## Sources read (2 December 2026)

| Page | Used for |
|---|---|
| Data safety: https://support.google.com/googleplay/android-developer/answer/10787469 | Definitions of collected, shared, ephemeral, optional; data types and purposes (Calendar events, Voice or sound recordings); web views; on-device transfers; the user-initiated exception; IP addresses; internal-testing exemption; deletion question ("no prescribed mechanism"); security review. |
| Account deletion: https://support.google.com/googleplay/android-developer/answer/13327111 | In-app and web deletion, the web resource, retention, service providers. |
| User Data policy: https://support.google.com/googleplay/android-developer/answer/10144311 | Account deletion requirement, freezing does not count, privacy policy contents, link inside the app, prominent disclosure and consent. |
| Prepare your app for review: https://support.google.com/googleplay/android-developer/answer/9859455 | Privacy policy rules, Ads, Sign-in details, Target audience, Content ratings, Permissions declaration. |
| Sign-in details: https://support.google.com/googleplay/android-developer/answer/15748846 | Reviewer credentials: reusable, always valid, English, bypass 2-Step Verification, third-party sign-in. |
| Content ratings: https://support.google.com/googleplay/android-developer/answer/9898843, https://support.google.com/googleplay/android-developer/answer/9859655, https://support.google.com/googleplay/android-developer/answer/188189 | The IARC questionnaire steps; IARC Generic ratings. |
| Target audience and content: https://support.google.com/googleplay/android-developer/answer/9867159 | Age groups, teen groups that "may be considered to include children in some locales", users under 21, Families policy, Restrict Minor Access, appeal to children. |
| News apps: https://support.google.com/googleplay/android-developer/answer/9949730 | Who is in scope. |
| Government apps: https://support.google.com/googleplay/android-developer/answer/9514050 | The declaration; rules for apps not affiliated with a government. |
| Financial features: https://support.google.com/googleplay/android-developer/answer/13849271 | The "no financial features" option; which tracks. |
| Health apps: https://support.google.com/googleplay/android-developer/answer/14738291 | The "no health features" option; which tracks. |
| Manage WebView objects: https://developer.android.com/develop/ui/views/layout/webapps/managing-webview | Safe Browsing on by default; diagnostics uploaded only with the user's consent unless the app opts out (`MetricsOptOut`). |
| PDPA B.E. 2562, unofficial English translation: https://cc.kmutt.ac.th/Files/Act%20Eng/personal-data-protection-act-2019-en.pdf | Section 23 (notice "prior to or at the time of such collection"). |
| Advertising ID: https://support.google.com/googleplay/android-developer/answer/6048248 | AD_ID permission for apps targeting Android 13+. |
| Google Account linked apps: https://support.google.com/accounts/answer/13533235 | Removing Sign in with Google does not delete the app's data. |
| Cloudflare Privacy Policy: https://www.cloudflare.com/privacypolicy/ | Processor for customer content. |
| DeepSeek Open Platform Terms: https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html | Developer is the controller; delegation of processing; no retention or location stated. |


## 6 December release preparation

Activation is scheduled for **7 December,00:00Bangkok**, at the owner's request. Do not submit
until the live config shows reviewer access and AI reports enabled and the device checks pass.
The native App Review sign-in uses the same fixed credentials on iOS and Android and bypasses
closed public sign-ups. With `REVIEW_SAMPLE_DATA=on`, its first login supplies a Marketing profile,
three courses, labelled synthetic lecture notes/summaries and practice cards. Notes shows summaries;
Review shows the sample questions. Deleting the account and signing in again restores fresh samples.
No student's data or shared RU transcripts are exposed to reviewers.

AI-generated-content declaration: users can report summaries, quiz questions, revealed explanations,
mock questions and handwriting results from within the app. The report contains the result reference,
reason and optional comment; it is stored for the developer to review without opening an external app.
The support page explains this path. Confirm a summary, question and explanation report in production
after activation before marking the declaration verified.
