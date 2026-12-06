# Termtrail privacy policy: notes for the owner

**This file is not the policy, and this is not legal advice.** The policy students read is
published from these files, in Thai and English (`{app}` is filled in with the name, `{version}`
with the effective date from `POLICY_VERSION`):

| What | Source files | Public page | In the app |
|---|---|---|---|
| Privacy policy | `client/src/legal/privacy.th.md`, `privacy.en.md` | https://termtrail.com/privacy/ (Thai), https://termtrail.com/privacy/en/ | sheet from the sign-in page, account menu, Settings → Privacy, onboarding, the notices |
| Delete-account page | `client/src/legal/delete-account.th.md`, `delete-account.en.md` | https://termtrail.com/delete-account/, https://termtrail.com/delete-account/en/ | Settings → Delete account ("What is deleted…"), the policy |
| Short privacy notice (first sign-in, and after each new version) | `client/src/legal/notice.th.md`, `notice.en.md` | (none) | `components/PrivacyNotice.tsx` |

`https://termtrail.com/privacy` and `/delete-account` (no trailing slash) are sent on to the pages
above. The texts are read only by `client/src/legal/legalDoc.ts`, which refuses a `[bracket]`,
an unknown `{name}` or a TODO, so a draft cannot be published. `server/test/legalPages.test.ts`
checks that both languages have the same headings, lists, links and bold text, that the numbers
in them are the numbers the code keeps to, and that the text matches its fingerprint.

The reviewed draft that used to be here (2 December 2026) was written against the `android-app`
branch, before the privacy work. Its policy text is replaced by the published files above, which
describe the code on the `privacy` branch as it is now.

## Owner-approved clarification (2026-12-06)

The owner requested that section 4 match the clearer AI Settings explanation in Thai and English:
content created, added or selected in the app, no other device photos/files, and all existing study
uses, including diagrams, questions, explanations and written-answer marking. This clarifies the
initial policy before its 7 December effective date; it adds no processing, recipient or purpose.
The current fingerprint is `8f2f647bd31a3b88487328a4a32b29f4c5d63b0dab4a15ac23d516f79f8a08ce` in both
`client/src/legal/policy.ts` and `server/src/privacyNotice.ts`. Earlier acknowledgements remain tied
to their original text and do not count for this clarified wording. The separate AI consent notice
is unchanged. The owner also removed the standalone Google-data sentence from Login; the policy's
Google disclosure remains. The dated review below records the earlier wording and review history.

## Where it stood (2026-12-03, after the review of the policy against the code)

- The final wording is written, in Thai and English, and the fingerprint is updated
  (`POLICY_HISTORY` in `client/src/legal/policy.ts` and `POLICY_SHA256` in
  `server/src/privacyNotice.ts`: `5023d069748dbac16e52c44ce909639e3fa00085b3e0e795b9c57124f619dc62`, since
  section 6's unread-notice bullet gained, on 2026-12-03 at the owner's word ("Yes, add it"), the
  sentence that an account restored from a backup that cannot show whether she read the notice after
  the email is not deleted by that rule, the 2-year rule still applying; before that the same day the
  journal note (the deletions journal: its encrypted copy on the second computer, and calendar links
  turned off or replaced) was changed, after the unread-notice rule itself was added).
  Effective date: 7 December 2026 (`POLICY_VERSION`).
- 2026-12-03: a review compared every sentence with the code. Where the code fell short it was
  changed (HTTPS and the tunnel enforced by the server, the journal trimmed hourly, keyed hashes for
  the env-list reminders, the old `custom_events` copy dropped, a JSON export tool, the AI notice
  naming lecture ink and asking her age); where the text overstated, the text was changed (both
  languages; see `CLAUDE.md`, "Privacy policy review fixes"). The short notice now names DeepSeek as
  a company in China, says when the 2-year deletion pauses, and uses the app's own Thai words.
- **Your decision of 2026-12-02: from Google, Termtrail keeps only each student's email address and
  Google account ID.** Built on 2026-12-03: every sign-in (the browser, the iPhone and Android apps,
  the dev login) asks Google for the `email` scope only (`GOOGLE_SCOPES` in `server/src/auth.ts`) and
  writes no name and no picture address; `/api/auth/me` and the data copy have neither; the account
  button shows the first letter of her email and the menu shows her email (no Google picture is
  loaded any more). **The values already stored (about 812 names and 811 picture addresses on the
  live database) are cleared when this branch is deployed**: migration 066 empties `users.name` and
  `users.avatar_url` at the first start, triggers keep them empty whatever writes to `users` (also an
  older version put back by `update.sh`'s roll-back), and the one-time rebuild (VACUUM) runs right
  after it at the same start, so the old text leaves the database file too (secure_delete alone
  overwrites the current values but not the older copies earlier sign-ins left in the file's free
  space). If the rebuild cannot run at that start (not enough disk), it is tried again every hour.
  If a roll-back's older code writes a name again, the triggers empty it and make the next start of
  the new version rebuild the file again (`docs/DEPLOY_SUBPATH.md`, item 11, for the rest of what a
  roll-back means). They stay in copies made before the deploy: the daily backups in `backups/`
  until they are deleted at 14 days (from the deploy on, a daily backup copies only the live rows,
  so it never holds them), and any copy covered by checklist item 4. Policy section 6 now covers
  this: "anything deleted, by you or by us, can stay in a backup for up to 14 days" (it said
  "something you deleted"); to end it sooner, delete the backups made before the deploy once it has
  run a few days without trouble (`docs/DEPLOY_SUBPATH.md`, item 3). The columns are cleared rather
  than dropped because the roll-back puts back the previous code but not the database, and that code
  reads both columns on every request. Policy, notice and delete page (Thai and English) say so; the
  fingerprint above is the new one. Your step: checklist item 17.
- **What Google sends with the `email` scope is not checked against Google.** The code keeps only
  the account ID and the email whatever the answer holds (`server/test/noNameOrPhoto.test.ts` runs a
  Google answer with a name and a picture through the real sign-in), but Google's userinfo answer
  can carry `picture` (a link to the profile picture) even with this scope. So policy section 2 and
  `PLAY_CONSOLE.md` say what Termtrail KEEPS, and that the answer can include a picture link that is
  not used or kept, rather than what Google sends. Optional check, once: in Google's OAuth
  Playground (or a local sign-in that logs only the answer's key names, never the values), ask for
  the `email` scope only and look at the keys of `https://www.googleapis.com/oauth2/v3/userinfo`.
- The AI notice is version 2 (`AI_CONSENT_VERSION`, `AI_NOTICE_VERSION`, `AI_NOTICE_FINGERPRINT`):
  everyone, including students who already said yes to version 1, is asked again, and must say
  whether she is 20 or older or under 20 with a parent's or guardian's agreement before "Use AI".
- **`POLICY_STATUS` is `"final"` since 2026-12-03** (owner: "Yes, make it final (Recommended)", with the
  deploy of the merged privacy and store branches). Before that it was `"interim"`, on purpose: while it was, `deploy/update.sh` refuses to
  deploy and a production server never asks for or records the notice. Setting it to `"final"` is
  your approval of the wording. Do it only after the checklist below, in BOTH
  `client/src/legal/policy.ts` and `server/src/privacyNotice.ts` (the test keeps them equal), then
  run `npm test` and deploy with the new `update.sh` (`docs/DEPLOY_SUBPATH.md`).
- Any later change to the hashed texts (policy, notice, delete page) asks every student to read the
  notice again. Before the first publication (while `"interim"`), just update the fingerprint.

## Before you set POLICY_STATUS = "final": things the policy says that the code cannot make true

Each of these is stated as a fact in the policy. If one is not true on the day, change it first, or
change the policy.

| # | Make sure that… | Policy says |
|---|---|---|
| 1 | Cloudflare **Always Use HTTPS** is on for termtrail.com (decision 16). | §5 "It makes every connection encrypted (HTTPS)"; §9 "Every connection to termtrail.com is encrypted". |
| 2 | Cloudflare **Web Analytics** is off for termtrail.com: no `/cdn-cgi/rum` script in the pages (decision 16). Check a page's source after turning it off. | §2 "no analytics or tracking tools"; §5 "Its Web Analytics is turned off". |
| 3 | The Mac mini's disk is encrypted (**FileVault** on) (decision 16). | §9 "Its disk is encrypted". |
| 4 | No other copy of `~/termtrail-data` or `~/termtrail/logs` exists: Time Machine or any other backup of the Mac mini, copies of the live database on another computer (Phase 69 used one for testing), an old Fly.io volume. | §6 "Every backup is deleted after 14 days"; logs 90 days; "on the same computer". |
| 5 | `HOST` is absent or `127.0.0.1` in `~/termtrail/termtrail.env` (names only: `grep -o '^[A-Z_]*=' ~/termtrail/termtrail.env`). The server now refuses to start in production with any other `HOST` (`server/src/transport.ts`), so a wrong value shows up as a failed deploy, which `deploy/update.sh` rolls back. | §9 "it accepts connections only through Cloudflare's tunnel". |
| 6 | `LOG_DIR` is set (`deploy/update.sh` adds it), so logs really go at 90 days. The start-up log must not say `LOG_DIR is not set`. | §6 "Server logs: deleted after 90 days". |
| 7 | cloudflared on the Mac does not log at debug level (its own logs can hold visitors' addresses and `/cal/<token>.ics` links), or its logs are deleted within 90 days. | §2 "{app} does not store [your internet address] in its database or its logs". |
| 8 | hello@termtrail.com receives mail, and someone reads it. | every page publishes it for deletion, copies and questions. |
| 9 | The developer name on Google Play and the App Store reads **Patrick Tanna**. | delete page: "{app} is made by Patrick Tanna" (Google wants the same name on the page and the listing). |
| 10 | The env file has `DEEPSEEK_API_KEY`, no `ANTHROPIC_*` line, and no `DEEPSEEK_BASE_URL` other than DeepSeek's own. | §4 "To whom: DeepSeek". |
| 11 | No Cloudflare feature adds its own cookie (for example Bot Fight Mode's `__cf_bm`). If one does, add a line about it under Cloudflare in §5. | §2 "{app} sets no other cookie" (true of the app; a Cloudflare cookie would not be in the policy). |
| 12 | Cloudflare does not cache HTML ("Cache Everything" would serve an old policy). | §10 "the newest is always at this address". |
| 13 | No lecture quiz bank was made from a student's own imported transcript. On the live database: `SELECT COUNT(*) FROM lecture_quiz_banks WHERE private_transcript_id IS NOT NULL` must be 0, and no bank file in the shared notes folder was made from a private transcript. If any exist: delete them before 7 December, and add the dated sentence in `docs/DEPLOY_SUBPATH.md` ("Quiz banks made from a student's own transcript") to §4 of both languages. The server warns at every start while any is in the database. | §4 "Never sent: lecture transcripts you import"; "That work used none of your information". |
| 14 | The legacy account (`legacy@studyos.local`, id `legacy-user-0001`, migration 013) is gone or still wanted. Its id is fixed, not random, and it holds early data of a real student. If nobody uses it, delete it with `deleteAccountCli.ts legacy@studyos.local`. | §2 "a random account ID"; §6 "a one-way scrambled form of the account ID". |
| 15 | `ALLOWED_EMAILS` is removed (or emptied) on 7 December when sign-ups open. | §6 "The invite list ... deleted when sign-ups open to everyone". |
| 16 | A copy of a student's data made with `exportAccountCli.ts` is deleted from the Mac once it is sent. | §6 "A copy of your data that you asked for ... deleted from our computer once it has been sent to you". |
| 17 | In Google Auth Platform → Data Access, `.../auth/userinfo.profile` is removed from the consent screen's scopes (keep `.../auth/userinfo.email`, and `calendar.freebusy` for busy times). After the deploy, the start-up log shows `migration applied: 066_no_name_or_photo.sql` before `one-time database clean-up done`. | §2 "At sign-in we ask Google only for your email address"; "From Google we keep only your email address and your Google account ID". |

## What the policy promises you will do by hand

| Promise | How | Where it is written |
|---|---|---|
| Delete an account asked for by email within 30 days, and reply | `deleteAccountCli.ts` (`docs/DEPLOY_SUBPATH.md`, "Deleting an account asked for by email") | delete page, policy §7 |
| Send a full copy of her data **as a JSON file, with her photos and documents, by email within 30 days** (decision 10) | `exportAccountCli.ts` (`docs/DEPLOY_SUBPATH.md`, "A copy of her data asked for by email"): every table with her `user_id` and the rows that hang off them, her results through `server/src/results.ts`, her uploaded files; `server/test/accountExport.test.ts` fails if anything Delete account removes is missing. Then delete the folder it wrote. | policy §7 items 2 and 3, §6 |
| Remove a deleted account from `ALLOWED_EMAILS`, `ADMIN_EMAILS`, `SHARED_LECTURE_USERS`, `OWN_COURSES_ONLY_USERS` | `deleteAccountCli.ts --lists`, then `deploy/set-env.sh`; the server warns at every start until done | delete page "What stays for a while" |
| Remove a deleted tester's email from TestFlight, Play Console testers and the Google project's test users | by hand, in each console (`deleteAccountCli.ts` prints the reminder) | delete page "Outside {app}'s server" |
| Remove the invite list when sign-ups open | `deploy/set-env.sh ALLOWED_EMAILS` (empty), or delete the line | policy §6 |
| Delete the account of a child aged 10 or under when you learn of it (decision 11) | `deleteAccountCli.ts` | policy §8 |
| Answer a student whose Google email address changed (accounts are matched by email, so a sign-in with the new address finds no account) | by email; move her account to the new address by hand | policy §7 item 4 |
| Answer objections and requests to limit use (s.32, s.34) | by email | policy §7 item 6 |
| Tell the PDPC within 72 hours of a breach where possible, and the students at high risk | by hand | policy §9 |
| Announce an important change in the app 7 days ahead, and update the policy BEFORE changing what the site collects | `UPCOMING_CHANGE` + `changes.*.md` (`client/src/legal/policy.ts`) | policy §10 |

## What a lawyer should review

1. **Under-20s (decision 11, interim).** The policy and both notices say a student under 20 "should"
   have a parent or guardian read and agree, and that an account of a child aged 10 or under is
   deleted when we learn of it. Since 2026-12-03 the AI notice (the one consent the app relies on)
   cannot be answered yes until she chooses "I am 20 or older" or "I am under 20, and my parent or
   guardian has read this and agrees"; the choice is stored with her answer (migration 065), and the
   server refuses a yes without it. The app asks no date of birth and checks nothing else. Questions: is "should"
   enough under PDPA s.20 for consent-based processing (AI and its transfer abroad, phone
   permissions, notifications) by students aged 10 to 19, or is a parent's consent needed, and how
   would it be shown? Does s.20 read "not over ten" (Thai "ไม่เกินสิบปี", which the policy follows)
   or "below ten" (the unofficial English translation)? Target audience on Play is 18 and over.
2. **Legal grounds (decision 12).** As written: s.24(3) (contract/service) for the account, study
   data, notes and files, the sign-in cookie, the calendar link, the invite list and the records of
   her AI answer and notice acknowledgement; s.24(5) (legitimate interest) for server logs,
   internet addresses and AI cost records; s.19 (consent) for phone permissions, notifications and
   AI. Check each, in particular keeping consent records under s.24(3) (perhaps s.24(6), a legal
   duty, fits better) and whether s.24(5) needs a balancing note.
3. **The transfer to DeepSeek (s.28, by consent).** Since 2026-12-03 the AI notice and the policy
   say "DeepSeek, a company in China" whose servers are outside Thailand, and that the law there may
   not protect data as well (AI notice version 2). They do not say where DeepSeek's servers are,
   because nothing DeepSeek publishes for its API says so. Ask DeepSeek in writing: where API data
   is processed and stored, for how long, and that it is not used for training. DeepSeek's own
   privacy policy (for its apps) says it stores data in the People's Republic of China; its terms for
   app makers say nothing about where API data is processed or for how long. Questions: is the
   notice enough for s.28's "informed of the inadequate protection" exception; is DeepSeek a
   processor needing a written agreement (s.40); should DeepSeek's retention be asked and stated.
   Also the other transfers: the policy says sending data through Cloudflare, Google, Apple and the
   push services "is part of running the service you asked for" (meant as the s.28 contract
   exception). Confirm.
4. **No postal address (decision 13).** s.23(5) asks for the controller's details and contact
   channels; the policy gives a name, an email address and "server in Thailand", no postal
   address. Also: is a representative in Thailand (s.37(5)) or a data protection officer (s.41)
   needed?
5. Also worth a look: the rights section (s.30 30 days, s.31 format "JSON"), the breach wording, the
   statement that withdrawing consent does not make earlier processing unlawful, and the PDPC
   complaint channel (pdpc.or.th was not reachable when the draft was written).
6. **Phone permissions (2026-12-03 review).** The policy bases camera, microphone, location and
   calendar on consent (s.19) "given in your phone's permission prompt" (decision 12). Android's and
   iOS's prompts show no purpose written by the app, so a reviewer suggested contract (s.24(3), "needed
   for the feature you tapped") fits better. Not changed: it is the owner's decision 12.
7. **The ~806 accounts made on 1–2 December (s.23).** They were made before any notice existed; each
   sees the privacy notice at her next visit, but one who never comes back never sees it and her
   email and Google ID are kept up to 2 years (her name and picture address are cleared at the
   `privacy` deploy, decision of 2026-12-02). Ask: is a one-time email telling them where the
   policy is enough, should accounts that never acknowledge a final notice be deleted sooner (for
   example 90 days after the policy goes live), and does content any of them sent to AI before the
   notice existed need more than this? **Decided by the owner on 2026-12-03:** "we can delete if
   they don't return after 90 days and send them an email notice to them on day 60". Built
   (`server/src/noticeFollowUp.ts`): an account with no acknowledgement of any notice version gets
   ONE email on day 60 (day 0 = when the server first asks for the notice, not before 7 December
   2026, or the day the account was made if later) and is deleted after the date it gives (day 90,
   and never less than 30 days after the email). Nothing is deleted without an email Cloudflare
   says was delivered (queued, bounced or unclear: kept, and never emailed again); accounts not on
   the invite list are left alone, and so, once Sign in with Apple ships, is an account with a Hide
   My Email address (never emailed, never deleted by this rule: owner 2026-12-03, "Skip them"). After a restore the job is held until the owner runs `resume`,
   which keeps every account the copy shows was emailed, and `kept <address>` keeps one emailed
   after the copy was made: neither is emailed again or deleted by this rule (the 2-year rule still
   applies), because the copy cannot show whether she read the notice after the email (policy
   section 6, added at the owner's word 2026-12-03). Policy section 6, the notice
   and section 5 (Cloudflare sends the email) say so. Still for the lawyer: is one email to the
   sign-in address enough notice before deleting, is "has not pressed I've read this" the right
   test, and does content any of them sent to AI before the notice existed need more?

## Evidence: each promise, the code that keeps it, the test that checks it

Paths from the repository root. "No test" means the promise rests on the code (or a setting) alone.

| Policy | Promise | Code | Test |
|---|---|---|---|
| §1 | Contact hello@termtrail.com, the same on every page | `CONTACT_EMAIL` in `client/src/legal/policy.ts` | `legalPages.test.ts` |
| §1, delete page | Made by Patrick Tanna; the independence line | `client/src/legal/*.md`; `legal.independent` in `client/src/i18n.tsx`; front-page footer `components/Landing.tsx` | `legalPages.test.ts` |
| §2 Account | Only the `email` scope is asked for, on every path; only the email and Google ID are kept, no name or picture (stored ones cleared by migration 066, kept empty by its triggers, then the one-time VACUUM); `/api/auth/me` and the data copy have neither; unverified email refused | `server/src/auth.ts` (`GOOGLE_SCOPES`, `setupAuth`, `findOrCreateUser`), `server/migrations/066_no_name_or_photo.sql`, `server/src/accountExport.ts` | `noNameOrPhoto.test.ts`, `noNameOrPhotoDevLogin.test.ts`, `signIn.test.ts`, `inviteOnly.test.ts`, `signInPromises.test.ts` (unverified email, scope) |
| §2 Account | Random account ID, created and last sign-in times, plan label; no paid plan sold | `findOrCreateUser`; `AI_IS_FREE` in `server/src/ai.ts` | `signIn.test.ts` |
| §2 Account | Every AI answer kept with notice version, age answer and time; notice acknowledgement with version, language, time | `server/src/aiConsent.ts` (migrations 062, 065); `server/src/privacyNotice.ts` (migration 063) | `aiConsent.test.ts`, `privacyNotice.test.ts` |
| §2 Account | Invite list in server settings; refused before anything is written | `server/src/allowlist.ts`; `signIn` in `server/src/auth.ts` | `inviteOnly.test.ts`, `inviteOnlyDevLogin.test.ts`, `signInPaths.test.ts`, `allowlist.test.ts` |
| §2 Studies | Profile, courses, results, exams, bookings, reminders, plan, timer, answers, flashcards | tables with `user_id` (listed by `tablesWithUserId` in `server/src/accountDelete.ts`) | `accountDelete.test.ts`, `accountReset.test.ts` |
| §2 Studies | Reminders the app adds are not re-made after she deletes one | `server/src/universityReminders.ts` (`reminder_sources`) | `universityReminders.test.ts`, `examReminders.test.ts` |
| §2 Notes | Pictures stored without hidden details; PDF and text kept as uploaded | `server/src/storedImages.ts` | `storedImages.test.ts`, `storageWiring.test.ts` |
| §2 Notes | The transcript bookmark runs in her browser and saves a file; nothing reaches us until she imports it | `client/public/collector/ru-vod.js`; `server/src/lectures.ts` | `lectures.test.ts` |
| §2 Technical | One cookie, random, Secure, HttpOnly, 30 days; no other cookie; the server's record deleted at sign-out | `sessionCookie` in `server/src/sessionStore.ts` (used by `index.ts`) | `sessionStore.test.ts` (expiry), `signInPromises.test.ts` (flags, sign-out) |
| §2 Technical | Sign-in log lines: time, device kind, step; no name, email, account ID or IP; `/api/auth/me` not logged; the IP address read only by the access-code guard (in memory), no IP column anywhere | `signInLog` in `server/src/auth.ts` | `authMeQuiet.test.ts`, `signInPaths.test.ts`, `signInPromises.test.ts` |
| §2 Technical | AI cost records not linked to her | `logUsage` in `server/src/ai.ts`; migration 064 | `aiGateway.test.ts`, `accountDelete.test.ts` |
| §2 Technical | No ads, analytics, tracking or crash reporting | every package list (web, server, Android, iPhone); Cloudflare Web Analytics off (checklist 2) | `noTracking.test.ts`, `fontsSelfHosted.test.ts` |
| §2 Phone features | Permissions asked when first needed | the calendar and dictation plugins; the map, directions and notification switches | `permissionsOnUse.test.ts` |
| §2 Notifications | Web only; empty signed push; the browser asks what is due; real push services only | `server/src/push.ts`, `client/public/push-sw.js` | `push.test.ts` |
| §2 Calendar link | Contents; no name, notes or reminders; a new link or "off" empties the old one | `server/src/calendarFeed.ts` | `calendarFeed.test.ts`, `retention.test.ts` |
| §3 | Busy times: only start, end and the listed markers; never saved or sent; the in-app text says exactly what is read | `client/src/busyTimes.ts`; `AppCalendarPlugin.java`; `AppCalendar.swift`; `busy.*` in `client/src/i18n.tsx` | `busyTimesWording.test.ts`, `termFit.test.ts` |
| §3 | Drafts kept under her account, never shown to another | `client/src/noteDraft.ts`, `client/src/deviceData.ts` | `noteDraftInk.test.ts` |
| §3 | Offline copy deleted at sign-out, Reset, Delete and before another account's screens; never shown to another account | `client/src/offlineCopy.ts`, `client/src/signOut.ts`, `server/src/accountHeader.ts` | `offlineCopy.test.ts` |
| §3 | Android: no cloud backup or device transfer | `AndroidManifest.xml`, `res/xml/data_extraction_rules.xml`; `native/scripts/check-android-manifest.mjs` | `androidWebView.test.ts` |
| §3 | Android camera copies deleted at sign-out, Reset, Delete, and a day old at a fresh start | `CameraCopies.java`, `AppDeviceDataPlugin.java`, `client/src/cameraCopies.ts` | `PluginRulesTest.java`, `androidWebView.test.ts` |
| §3 | Android downloads: one-time address, 2 minutes, no cookie handed to the download manager | `server/src/downloadLinks.ts`, `AppDownloadPlugin.java`, `client/src/appDownload.ts` | `downloadLinks.test.ts`, `appDownload.test.ts`, `androidWebView.test.ts` |
| §4 | Nothing goes to AI without her current yes (and her age answer); checked at the moment of sending; 403 `AI_CONSENT_REQUIRED` opens the notice; the notice names every purpose the code sends for | `server/src/ai.ts` (`aiText`, `aiChatCompletions`), `server/src/aiConsent.ts`, `client/src/components/AiConsent.tsx` | `aiConsent.test.ts` (every AI route), `aiGateway.test.ts` (purposes, age, fingerprint), `aiRetry.test.ts` |
| §4 | DeepSeek only | `server/src/env.ts` (`deepSeekBaseUrl`), `deepSeek()` in `server/src/ai.ts` | `deepseekOnly.test.ts` |
| §4 | No name, email or account sent; pictures without hidden details | `cleanImage` in `server/src/ai.ts` | `aiConsent.test.ts`, `aiGateway.test.ts` |
| §4 | Imported transcripts never sent to AI, by the app or by any offline script | AI code never reads `lecture_transcripts`; `connect()` in `scripts/lecture-quiz-bank.py` | `privateTranscripts.test.ts`, `aiConsent.test.ts`, `python3 -I scripts/test_lecture_quiz_bank.py` |
| §4 | Off in Settings → AI study help; queued work not sent | `PUT /api/ai/consent`; `client/src/components/AiConsent.tsx` | `aiConsent.test.ts` |
| §5 | Walking directions: the button says before the tap that the position goes to Google; position rounded to 5 decimals; never to our server | `client/src/components/Directions.tsx`, `client/src/maps/locate.ts` | `directionsNotice.test.ts` |
| §5 | Android web view: diagnostics off (`MetricsOptOut`), third-party cookies off, Safe Browsing on | `AndroidManifest.xml`, `MainActivity.java` | `androidWebView.test.ts`, `WebViewPrivacyTest.java` (instrumented, not yet run) |
| §5 | Speech: Android recognizer, Apple on device when possible; only text comes back | `AppDictationPlugin.java`, `AppDictation.swift` | `permissionsOnUse.test.ts` (on-device setting) |
| §5 | Fonts from our own server (no Google Fonts) | `client/src/fonts.ts`, `client/index.html` (CSP) | `fontsSelfHosted.test.ts` |
| §6 | Unused accounts deleted after 2 years (`deleteAccount`) | `server/src/retention.ts` | `retention.test.ts` |
| §6, §2, §5, notice | An account whose owner never read the notice: one email on day 60 (through Cloudflare), deleted after the date it gives (day 90, at least 30 days after the email); no deletion without an email Cloudflare says was delivered, while the notice is not live, with a suspect or backward clock, or for accounts not on the invite list; never a second email; time she could not act (the server down, the notice not live, off the invite list) moves her date later; sending pauses after unclear answers; the record of the email goes when the notice is read (`ackNotice`); a Hide My Email address (`isRelayAddress` in mail.ts) is never emailed (marked undeliverable on its day, `sendsTo`): delivery there could never be confirmed, so that account is never deleted by this rule (owner 2026-12-03, Q1 "Never delete these", then "Skip them"; §6 says so since the store wording was applied, 2026-12-03; so does the notice's "How long" line, owner 2026-12-03 "Add the exception"); after a restore from a backup that cannot show whether she read the notice after the email, the account is kept from this rule (the 2-year rule still applies): the job is held until `resume`, which keeps every account the copy shows was emailed, and `kept <address>` keeps one emailed after the copy was made (status `kept`, journalled) | `server/src/noticeFollowUp.ts` (`resumeFollowUp`, `keepEmailed`), `server/src/noticeFollowUpCli.ts`, `server/src/mail.ts`, `server/src/retention.ts`, migration 067 | `noticeFollowUp.test.ts`, `legalPages.test.ts` (numbers) |
| §6 | Backups: every file in `backups/` gone at 14 days, newest 14 dailies | `pruneBackups` in `server/src/backup.ts` | `backup.test.ts` |
| §6 | Logs 90 days | `server/src/logRetention.ts` (`LOG_DIR`) | `logRetention.test.ts` |
| §6 | AI cost records 90 days; revoked calendar hashes 180 days | `server/src/retention.ts`, `pruneRevokedFeeds` in `server/src/calendarFeed.ts` | `retention.test.ts`, `legalPages.test.ts` (numbers) |
| §6 | Push records 7 days | `pruneSentPushes` in `server/src/push.ts` | `signInPromises.test.ts` |
| §6 | Every number in the texts is the constant the code uses (30 days, 2 minutes, 7, 15, 45, 180, 90, 14 days, 2 years, "within 2 days") | the constants named in the test | `legalPages.test.ts` |
| §6 | Sessions: deleted at sign-out, else 30 days after the last visit | `server/src/sessionStore.ts` | `sessionStore.test.ts` |
| §6 | Sign-in codes 2 minutes, once | `server/src/appSignIn.ts` | `appSignIn.test.ts` |
| §6 | Uploads deleted with their note or document; unused files a day later | `server/src/notes.ts` (`deleteNote`), `server/src/materials.ts` (`deleteMaterial`), `server/src/uploadFiles.ts` | `noteDelete.test.ts`, `uploadFiles.test.ts`, `notePhotoDelete.test.ts` |
| §6, delete page | One-way scrambled account ID kept 15 days to redo deletions and AI "no" after a restore (a Reset after a yes is journalled as a "no": a restore keeps AI off, owner 2026-12-03); trimmed every hour | `server/src/deletionJournal.ts`, `server/src/retention.ts` | `deletionJournal.test.ts`, `retention.test.ts` |
| delete page | An env list still naming a deleted account: a hash keyed by `SESSION_SECRET` (not in the database) until removed | `server/src/accountDelete.ts` | `deletionJournal.test.ts` |
| §7 | A full copy as JSON with her files, on request | `server/src/accountExport.ts`, `server/src/exportAccountCli.ts` | `accountExport.test.ts` |
| §7, delete page | Delete account in Settings: everything of hers, every session, her files; the front page then says so | `server/src/accountDelete.ts`, `client/src/accountDelete.ts`, `client/src/screens/Settings.tsx` | `accountDelete.test.ts`, `legalPages.test.ts` (button names) |
| §7, delete page | By email, the same helper | `server/src/deleteAccountCli.ts` | `accountDeleteCli.test.ts` |
| §7 | Reset keeps the sign-in, deletes what she made | `server/src/accountReset.ts`, `client/src/accountReset.ts` | `accountReset.test.ts` |
| §9 | Every request checked against her account; files only to her | `requireAuth`, `server/src/uploads.ts`, `X-Expect-Account` check | `uploadFiles.test.ts`, `savedLectures.test.ts`, `offlineCopy.test.ts` |
| §9 | Deleted data overwritten in the database file (`secure_delete`), one VACUUM with a checked copy first, after the migrations at the same start; the old `custom_events` copy dropped (migration 065); the cleared names and picture addresses leave the file (migration 066) | `openDb` in `server/src/db.ts`, `server/src/dbMaintenance.ts` | `dbHygiene.test.ts`, `accountReset.test.ts`, `noNameOrPhoto.test.ts` |
| §5, §9 | Every connection encrypted (HSTS, http sent to https); the server listens on 127.0.0.1 only in production; no deploy config abroad | `server/src/transport.ts`, `index.ts` | `transport.test.ts` |
| §9 | Android release refuses plain http | `native/android/app/build.gradle`, `check-android-manifest.mjs` | No vitest (the build script fails a release that allows it) |
| §10 | Notice at first sign-in and after each new version; stored with version, text fingerprint, language, time; banner 7 days before a change | `server/src/privacyNotice.ts`, `components/PrivacyNotice.tsx`, `components/PolicyBanner.tsx`, `client/src/legal/policy.ts` | `privacyNotice.test.ts`, `legalPages.test.ts` |

## Public pages read for the draft (2 December 2026)

- Cloudflare Privacy Policy: https://www.cloudflare.com/privacypolicy/ (linked from §5).
- Google Privacy Policy: https://policies.google.com/privacy (linked from §5).
- DeepSeek Open Platform Terms of Service (effective 29 April 2026): https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html (clauses 3.3, 5.5, 8.1; no statement on where or how long API data is kept).
- DeepSeek Privacy Policy (last update 10 February 2026): https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html (stores data in the People's Republic of China; does not cover end users of developers' apps).
- Google Account Help, linked apps: https://support.google.com/accounts/answer/13533235 ("This doesn't delete your data on the app").
- Personal Data Protection Act B.E. 2562 (2019), unofficial English translation: https://cc.kmutt.ac.th/Files/Act%20Eng/personal-data-protection-act-2019-en.pdf (sections 19, 20, 23, 24, 28-36, 37, 40, 41, 73).
- Google Play User Data policy: https://support.google.com/googleplay/android-developer/answer/10144311.
- Android Developers, "Manage WebView objects": https://developer.android.com/develop/ui/views/layout/webapps/managing-webview (Safe Browsing on by default; `MetricsOptOut`).

## Not checked

- The live server's settings, Cloudflare's dashboard and logs, FileVault, cloudflared's log level,
  and whether any other copy of the data exists (the checklist above).
- The iPhone app's own storage on the phone and whether Apple's device backup includes it (the
  policy says nothing about iPhone backups).
- What Google's embedded map stores as cookies in a browser or in the iPhone app; Android System
  WebView's own traffic (from Android's documentation, not measured).
- Where and for how long DeepSeek keeps what the API receives.
- The live database: private-transcript quiz banks (checklist 13), the legacy account (14), how many
  of the ~806 accounts used AI before the notice existed.
- The new AI notice and its age choice, the HTTPS redirect and HSTS, in a real browser against the
  live tunnel (tested in vitest and in a local headless check only).
- The PDPC's current complaint channel (its site refused the request when the draft was written).
