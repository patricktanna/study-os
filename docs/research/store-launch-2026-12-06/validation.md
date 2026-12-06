# Store launch fixes — 6 December 2026

The application changes are deployed; submission is still awaiting Apple setup, console access and completion of physical-device tests.

## Shipped code

Production code: `9bb91c6` on `fork/pat-edits` (includes `b285820`, `b769e5d`, `4a86af4`). Web bundle `index-BEnloJ-t.js`; update marker `594123c46f7bca2545dd`.

- Lecture attempts already saved a shuffled option order, but a random five-question sample could have nearly all keys first. New lecture and mock attempts balance answer positions while persisting the order once. Grading, explanation, review, expiry and statistics use that mapping. Legacy mock attempts retain identity order through migration082. Positional references keep their original semantic order; final all/none options remain anchored. New publications with ambiguous references are rejected for review.
- Rebalanced all2,800 stored lecture questions across ten source-course pools (including aliases such as ACC1103→ACC1101). Each position is now at most about25.3%. All36 stored mock-paper editions pass35%; the12 active papers were already balanced and remain immutable. Build and import gates reject a course exceeding35%. See `pool-balance.json`.
- Five existing lecture attempts, all25 drawn questions and the existing mock attempt retain identical effective questions, answer orders, answers and scores. Revision snapshots protect the old lecture items. SQLite foreign-key check: no errors. See `attempt-preservation.json`.
- AI reports now cover revealed lecture explanations and final results, plus the explanation shown in mock review. Reports for summaries, questions and explanations were saved and read through the report-management interface in integration tests. Support pages explain the in-app report action. Production submissions remain disabled until the agreed activation date.
- New generated-note quizzes retain their one-sentence explanation in the existing question column, only returning it after answering. The prompt usesค่ะ consistently when addressing the learner. Existing historical questions are not retrospectively assigned invented explanations.
- The reviewer-only login can seed a Marketing profile, three selected current courses and three explicitly synthetic lecture notes/summaries with practice cards. It never exposes student data or shared RU transcripts, and never manufactures privacy acknowledgement or AI consent. Edits survive later logins; account deletion followed by login recreates a new sample account.
- MTT3901 was missed because industrial training uses a3xxx code. Its source year-three placement now activates the same final-stage planning guidance. At caps18/21/22 it is inS/71; degree plans complete with no unplaced courses. The handbook places it after Junior Year, and its official prerequisite row saysCI, not a prerequisite onMTT4901/4902. We did not invent that prerequisite. Sources: science guidePDF page11 (printed363), course list58, prerequisite table59: https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf.
- Fixed the documented Apple-only unread-notice risk: disabling Apple, invalid client settings or an unverifiable Apple service pauses notice emails/deletions for Apple-only accounts and extends existing deadlines by blocked intervals. The provider probe sends no student's email or token.

## Activation chosen by the owner

The owner explicitly chose **7 December2026**, retaining the published policy's initial effective date. Production settings are staged with `STORE_FEATURES_FROM=2026-12-07`, `AI_REPORTS=on`, valid reviewer credentials and `REVIEW_SAMPLE_DATA=on`.

The activation boundary is00:00Bangkok /6December17:00UTC. The same date gate protects the actual routes and the public configuration and evaluates without restarting. Invalid dates fail closed. Revocation processing is not stopped by this date.

Read-only verification against the actual production settings:

- Now: `review:false`, `aiReports:false`, Apple native/webfalse (expected).
- At activation: `review:true`, `aiReports:true`, Apple native/webfalse.
- Staged reviewer password validates against its production scrypt hash. It is not printed in chat, logs or this repository; a private owner-only handoff file is outside the repository.

Apple remains false because none of the five Apple settings or a dedicated Sign in with Apple key is installed. The existing App Store Connect upload key must not be reused. Expected public identifiers remain `com.patrick.termtrail` and `com.patrick.termtrail.signin`, callback `https://termtrail.com/api/auth/apple/callback`. Their current Apple Developer settings, relay sender registration, key and real Hide My Email flow still need verification after account access. A hidden relay address must itself pass the invite list; the implementation does not bypass invitations for arbitrary relay addresses.

## Validation and artifacts

- Final production deploy: build/type checks and **1,747 tests in145 files passed**.
- Python authoring/import regression suite also passes, including the35% build guard.
- All17 protected catalogue, offering, examination, curriculum, transcript, summary and OnDemand tables match the pre-change backup exactly.
- Current offerings still resolve2762central and206regional course codes. ACC1103 retains10 transcripts and10 summaries. The six reported OnDemand examples remain indexed; no video was downloaded or proxied.
- Signed iOS archive: `native/build/App-202612060350.xcarchive`. The release app was also rebuilt for the connected physical iPhone with build202612060350 and successfully installed. The generic archive's original provisioning profile did not include this phone; the device build fixed that. The archive has not been uploaded.
- Signed Android bundle: `native/build/android/termtrail-0.1.0-263400350.aab`. Release unit tests and manifest checks pass. Also built the matching signed releaseAPK. Both installation attempts on the connectedOPPO phone were rejected with installer code-99; no successful Android installation or phone-flow test is claimed. Screen mirroring did not become available and was stopped.
- iPhone Mirroring could not connect to its configured iPhone. Google sign-in and OnDemand opening were requested as user-assisted checks on the installed build; no result has yet been received.

## Still needed before submission

1. Sign into Apple Developer / App Store Connect, install the dedicated Sign in with Apple key, verify IDs/redirect/relay, and test Apple sign-up/sign-in/Hide My Email/deletion on the real iPhone. The code and provider-health tests do not replace this.
2. Sign into the correct Google Play developer account. The Chrome account checked opened developer-account creation; App Store Connect remained at sign-in. Reviewer instructions are prepared in the store documents but have **not** been entered in either console.
3. After7December activation, confirm a summary, quiz-question and explanation report reaches production; test reviewer sign-in and deletion/recreation in both installed apps. Complete Google sign-in, isolated test-account deletion and external OnDemand opening on both phones. Do not delete a real student's account for testing.
4. Complete the Android installation with the owner's on-phone approval and verify the release build. Physical-device end-to-end tests remain incomplete.

Store badges were not changed because there is no verified approved store listing. Android uses the custom sign-in return scheme, with no verified HTTPS App Links intent, so assetlinks.json is not required. The registrar guide's HTTPS endpoint failed TLS checks; its existing workingHTTP link was preserved as requested.

Store policy references checked: https://developer.apple.com/app-store/review/guidelines/ and https://support.google.com/googleplay/android-developer/answer/14094294?hl=en.
