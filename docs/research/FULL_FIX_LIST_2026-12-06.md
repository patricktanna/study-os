# Termtrail — 6 December full-list follow-up

This follows the check of live bundle `index-CQYs6WFb.js`. It records what was already fixed, what changed, and what still requires an external action. It does not claim store approval or physical-phone sign-in tests.

## A. Store access and links

- **Apple sign-in:** the Apple Developer portal confirms team `D3KJUN7ZQH`, native App ID `com.patrick.termtrail`, Sign in with Apple enabled as a primary App ID, and notification endpoint `https://termtrail.com/api/auth/apple/notifications`. Services ID `com.patrick.termtrail.signin` is enabled, grouped to that primary App ID, and lists domain `termtrail.com` and return URL `https://termtrail.com/api/auth/apple/callback`. After the owner's explicit browser approval, a dedicated key was created with only Sign in with Apple enabled. It was transferred to production outside the checkout/data directories with owner-only permissions; the verified downloaded copy was removed. Apple accepted both client credentials in the existing non-user provider probe. No student token or email was sent by that probe.
- **Hide My Email:** registered `termtrail.com` and `hello@termtrail.com` in Apple's email relay service; both show green SPF checks. No email was sent. A real relay sign-in, delivery and account-deletion test remains pending activation.
- **Activation:** the owner reconfirmed **7 December, 00:00 Bangkok**. Production has `STORE_FEATURES_FROM=2026-12-07`, all five Apple settings, `AI_REPORTS=on`, reviewer credentials and sample-data seeding configured. Read-only evaluation with the actual settings confirms `apple.native=true`, `apple.web=true`, `review=true`, `aiReports=true` at activation; all four remain false before that date. The running server's date gate was never bypassed. Its policy date is unchanged.
- **Reviewer access:** the private reviewer password was checked against production's configured scrypt hash without printing either. App Store Connect's version 1.0 Sign-In Information and review notes were saved, then reloaded: notes persisted and both credential fields were protected/redacted. The login bypasses ordinary invitations and closed sign-ups, creates only synthetic examples, and keeps user edits. Production login remains date-gated; its successful credential validation is not a phone-flow test.
- **Google Play:** the connected console still says identity verification is in progress and disables app creation. There is no Termtrail app-access page to fill yet. The existing review instructions remain prepared locally.
- **AI reports:** integration tests cover summaries, quiz questions and explanations arriving in the report-management interface. Production receipt must be checked after the agreed activation; no pre-activation report was submitted.
- **Association files:** neither native build declares Android App Links or iOS Universal Links; OAuth returns through the existing custom scheme. Missing association URLs now return 404 JSON with `no-store`, and the service worker excludes them from navigation fallback. No fabricated association is published.
- **Store badges:** both Coming soon badges and the shared release-timing caption already exist. Both public store listings remain unavailable, so there is no approved listing URL to publish.
- **RU links:** the individual exam-search URL now points directly to RU's observed HTTPS redirect destination. The registrar home and PDF still fail TLS; their working HTTP URLs explicitly open through the native external-browser handler. See `store-links-2026-12-06.json` for checks and scope.

## B. Historical requirements and enrollment flows

Commit `9113ab9` deployed successfully, with 1,900 tests passing on the production host. Live read-only curriculum checks confirm the older Law, Political Science, Mass Communication, Science, Education and four regional examples are enabled. The full evidence, 57-programme coverage and 1,251-plan audit are in `HISTORICAL_CURRICULA_AUDIT_2026-12-06.md` and its linked files.

Two admission combinations intentionally remain unsupported: Health/Physical Education and Industrial/Agricultural Education in **1/2567**. The main official 2567 handbook explicitly says both intakes are closed. The subsequent official 2/2567 addendum reopens them with the revised rules. Applying the 2562 revision to 1/2567 would invent an intake. The 2565/2566 entrants already retain their verified old curricula.

Law 2568 with ACC1101 and ACC1103 in 2/2568 and undated ACC1130 keeps **three courses/nine passed credits**. Law allows **six free-elective credits**, so the degree allocation is six, with three visibly outside the degree; 140 minus six leaves 134. A regression test covers the exact history and allocation. No passed record is discarded.

Onboarding requires admission year and term. Earlier entrants see the past-course flow; current entrants with no records proceed directly to current courses. Existing records remain editable. Thai instructions: `../PAST_COURSES_GUIDE_TH.md`.

## C. Picker, timetable and names

The original causes were unparsed registrar notes, a timetable response containing only timed sessions, a shared empty/selected-course prompt, and migration 080 copying English into both name fields. The follow-up adds advisory cohort/programme warnings, a distinct explicitly-unscheduled lecture list, selected-course notice wording, and verified Thai names with readable English fallbacks. Registrations stay editable; warnings never erase or refuse a real course selection. Source evidence and final counts are recorded in `course-picker-c-fixes-2026-12-06.json`.

Browser testing found a second ACC2133 issue: catalogue-only offerings were hidden unless already selected. Such currently offered rows now appear under “Other offered courses”, with a degree-credit verification notice. The curriculum catalogue, curriculum groups and degree allocation remain unchanged. The exact Law 2568 fixture can search ACC2133 before saving, sees the 62–64 enrollment warning, saves it, and then sees it in both the no-scheduled-lecture list and faculty-arranged exam section.

## D. Quizzes

Persisted balanced option order, answer mapping, pool rebalance and the 35% publication guard were already deployed. The remaining fix protects additional Thai all/none phrases and numeric references in both runtime and offline authoring checks. Referenced options retain their complete semantic order; aggregate choices remain anchored.

New note/course/material MCQs now require a nonblank explanation supplied by the model. Invalid batches retry and save nothing if validation still fails. Older questions without a saved explanation show an honest message after submission; no historical rationale is invented. The existing ค่ะ voice remains unchanged.

## E. Industrial training

MTT3901's junior-summer/final-stage scheduling fix was already deployed. Its existing tests place it in S/71 for entry 2569 at 18/21/22-credit caps. No new prerequisite on MTT4901/4902 is invented; the handbook's prerequisite row says CI.

## Validation

- Final combined suite: **162 files / 1,960 tests passed**. Production client build and server typecheck passed. Both workspace typechecks and the 15 offline quiz-authoring tests also passed.
- Independent review found no remaining regression in offering categories, name fallbacks, historical allocation or prerequisite preservation.
- Thai mobile browser checks passed for Law 2567 history/editing and the exact Law 2568 accounting-history case. The ACC2133 pre-selection warning, save, no-lecture list and faculty-arranged exam were observed in the UI. Saving it left the three passed records intact: nine recorded credits, six degree credits and 134 remaining.
- Local screenshots: `native/build/law-2567-qa/law-2568-acc2133-warning.jpg`, `no-scheduled-lecture.jpg`; Apple setup evidence: `native/build/store-blockers-qa/apple-relay-registered.jpg`.

## Deployment

Application commit **e79e119** was pushed to the owner's fork and deployed successfully on the production Mac mini at approximately 14:29 Bangkok on 6 December. The host repeated all **1,960 tests / 162 files** successfully before restarting. Public health is healthy and the live page loads **`index-Koswa62z.js`**. Both `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association` return **404, `application/json`, `Cache-Control: no-store`**, consistent with the apps not declaring these link systems. Public auth configuration still reports Apple native/web, review and AI reports as false before the owner-approved 7 December activation. No early activation or policy-date change occurred.

Physical iPhone Apple/Hide My Email/deletion tests and production report receipt still require activation. The iPhone is connected; no Android device was listed by the device tools during this check. No real student's account was used or deleted. Google Play app creation/review notes remain blocked by identity verification.
