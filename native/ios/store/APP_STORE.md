# Termtrail on the App Store: the App Store Connect texts

Everything App Store Connect asks for to submit the iPhone and iPad app (`com.patrick.termtrail`,
Apple ID `6835044878`) for review, for Thailand only. Two localisations: **Thai** (`th`, the
primary language, already set in App Store Connect) and **English (U.K.)** (`en-GB`, British
spelling). Paste each block as it is. Nothing here is submitted by anyone but the owner.

Each text App Store Connect takes is in a block that `server/test/storeListing.test.ts` reads:
a marker `<!-- store:<locale>:<field> -->` and, under it, a fenced `text` block holding exactly the
text to paste. The test checks the limits below, the keywords' rules, that no field names another
platform's store or calls the app unfinished, that every address is on `https://termtrail.com/`,
and that the only email address is `hello@termtrail.com`. Change a text here, then run
`npx vitest run test/storeListing.test.ts` in `server/`.

Limits used (characters are counted as `[...text].length`, so a Thai vowel or tone mark counts as
one; keywords are counted in bytes, and a Thai character is 3 bytes in UTF-8):

| Field | App Store Connect | Limit |
|---|---|---|
| `name` | Name | 30 characters |
| `subtitle` | Subtitle | 30 characters |
| `promotional` | Promotional Text | 170 characters |
| `description` | Description | 4,000 characters |
| `keywords` | Keywords | 100 bytes, commas with no spaces |
| `whatsnew` | What's New in This Version | 4,000 characters |
| `review-notes` | App Review Information → Notes (English only) | 4,000 bytes |

Keywords never name a university, Apple, iPhone, Google or another app (guideline 2.3.7). No text
says the app is unfinished or for a limited test period (guideline 2.2); where it matters, say
"invitation-only".

## English (U.K.), `en-GB`

<!-- store:en-GB:name -->
```text
Termtrail
```

<!-- store:en-GB:subtitle -->
```text
Plan your degree, term by term
```

<!-- store:en-GB:promotional -->
```text
Plan every term to your degree, around your exams, classes and the rest of your life.
```

<!-- store:en-GB:keywords -->
```text
study planner,timetable,exam,degree,student,university,flashcards,quiz,notes,semester,thai
```

<!-- store:en-GB:description -->
```text
Termtrail plans your degree around your life.

Tell it when you'd like to graduate and how many credits you can take each term: it tells you whether the goal can be met and lays out which courses to take, term by term, following your faculty's own study plan. Change the goal or switch summer terms on or off and the plan updates at once.

It also plans your study day by day before each exam, in the hours you set, with less on days full of your own commitments, such as work shifts, and each exam's last week booked first.

• Timetable and exam dates for the courses you choose, from the university's published schedules
• A preview of the term before you register: classes, finals and clashes with your own commitments
• Reminders the evening before each exam, and early reminders for e-Testing registration
• Campus map with walking directions to the building of each class
• Notes by typing, dictation or handwriting with Apple Pencil
• Flashcards with spaced repetition, practice quizzes and mock exams
• Optional AI study help that summarises your notes and writes practice questions. AI can be wrong: check with your textbooks. Every AI result can be reported.

Termtrail is free, with no ads and no tracking, in Thai and English.

Course data is currently available for students of Ramkhamhaeng University's Faculty of Business Administration.

Termtrail is an independent app made by Patrick Tanna and is not affiliated with Ramkhamhaeng University.
```

<!-- store:en-GB:whatsnew -->
```text
The first release of Termtrail on the App Store.
```

### Notes for App Review

The **Sign-In Information** fields (user name and password) hold the review account's details:
the owner types them into App Store Connect only (`docs/APPLE_SIGN_IN.md`, section 9). They are
never written here.

The notes below assume new accounts are open to everyone while the build is in review (owner step
8 in the store launch spec: `ALLOWED_EMAILS`, `SIGNUPS_CLOSED` and `BETA_OPENS` unset on the live
server). **If new accounts are invitation-only when you submit**, replace the sentence "Sign in with
Apple and Sign in with Google also work with your own accounts." with this one, and record that you
accept the likely rejection under guidelines 2.1 and 4.8:

```text
Sign in with Apple and Google currently work only for invited addresses; the review account above is invited.
```

<!-- store:en-GB:review-notes -->
```text
Termtrail is a free study planner for university students in Thailand. It plans a student's degree term by term, builds a day-by-day study plan towards each exam around the student's own commitments, and offers notes, flashcards and practice quizzes. It has no purchases, subscriptions or ads.

SIGNING IN FOR REVIEW
Please use the review account:
1. The app opens in Thai. To read it in English, tap "ไทย" at the top right of the sign-in screen.
2. At the bottom of the sign-in card, tap "App Review sign-in" (in Thai: "เข้าสู่ระบบสำหรับผู้ตรวจแอป (App Review)").
3. Enter the email address and password given in the Sign-In Information fields of this submission and tap "Sign in".
4. Read the short privacy notice and tap "I've read this, continue".
5. The review account includes a Marketing programme, three current courses, and three labelled synthetic lecture notes. Open Notes to inspect the sample summaries and Review to practise the sample questions. Settings and the course picker can be changed normally.
The dedicated App Review sign-in bypasses the invitation list and closed public sign-ups. Google and Apple sign-in require invited addresses. The review account can be deleted in Settings > Delete account; signing in again with the same details creates a new sample account.

SIGN IN WITH APPLE
Sign in with Apple is offered next to Google on the sign-in screen and uses the system Apple ID sheet (AuthenticationServices). We ask Apple for the email address only, never the name. When an account is deleted, the app revokes its Sign in with Apple token through Apple's REST API straight away.

FEATURES THAT USE THE DEVICE
- Handwriting with Apple Pencil or a finger: Study > Notes > "+ Add note" > "Pen" opens a PencilKit canvas with the system tool picker.
- Dictation: Study > Notes > "+ Add note" > "Speak" uses the Speech framework, on the device when the device supports it.
- Busy times: Settings > Calendars > "Use the iPhone's calendars" reads only when events start and end, and whether each makes the user busy, from the Calendar (EventKit), to show clashes with classes in the term preview. Nothing is uploaded.
- Google sign-in uses ASWebAuthenticationSession.
- Without a connection the app shows its own offline screen with a "Try again" button.
Each permission is asked the first time its feature is used, never at launch.

AI STUDY HELP
AI features (note summaries, practice questions, marking written answers) are optional. The first use asks for consent; until the user agrees nothing is sent. To see one: Study > Notes > "+ Add note", type a few lines and tap "Save note". The AI notice appears: choose "I am 20 or older" and tap "Use AI". The note is saved with its AI summary and a "Report this AI result" button. (If AI was declined, open the note and tap "Summarise this note with AI".) Every AI result has a "Report this AI result" button (a summary the user has edited is her own text and has none); a report carries the AI output only and goes to us, not to the AI provider.

OTHER NOTES
- Termtrail is not affiliated with Ramkhamhaeng University. Timetables and exam dates come from the university's public documents. Recorded-lecture links open the university's own website, which needs a student login.
- Privacy policy: https://termtrail.com/privacy/en/ - Support: https://termtrail.com/support/en/
- Contact: hello@termtrail.com
```

## Thai, `th`

<!-- store:th:name -->
```text
Termtrail
```

<!-- store:th:subtitle -->
```text
วางแผนเรียนจนจบ ทีละเทอม
```

<!-- store:th:promotional -->
```text
วางแผนทุกเทอมจนจบปริญญา ให้เข้ากับวันสอบ ตารางเรียน และชีวิตส่วนอื่นของคุณ
```

<!-- store:th:keywords -->
```text
ตารางเรียน,ตารางสอบ,ปริญญา,วางแผน
```

<!-- store:th:description -->
```text
Termtrail วางแผนเรียนจนจบให้เข้ากับชีวิตคุณ

บอกว่าอยากจบเมื่อไร และลงเรียนได้เทอมละกี่หน่วยกิต แล้ว Termtrail จะบอกว่าจบทันหรือไม่ และวางวิชาทีละเทอมจนครบหน่วยกิตที่ต้องใช้จบ ตามแผนการเรียนของคณะ เปลี่ยนเป้าหมาย หรือเปิดปิดภาคฤดูร้อน แผนจะปรับให้ทันที

แบ่งการอ่าน ควิซ และข้อสอบจำลองเป็นงานรายวันก่อนวันสอบแต่ละวิชา ในเวลาที่คุณมีจริง วันที่มีนัดของคุณเองเยอะ เช่น วันเข้ากะทำงาน จะเบาลง และจัดสัปดาห์สุดท้ายก่อนสอบแต่ละวิชาให้ก่อน

• ตารางเรียนและวันสอบของวิชาที่คุณเลือก จากเอกสารที่มหาวิทยาลัยประกาศ
• ดูตัวอย่างเทอมก่อนลงทะเบียน: เวลาเรียน วันสอบปลายภาค และเวลาที่ชนกับนัดของคุณเอง
• เตือนคืนก่อนสอบทุกวิชา และเตือนล่วงหน้าก่อนเปิดลงทะเบียนสอบ e-Testing
• แผนที่มหาวิทยาลัย ดูว่าแต่ละวิชาเรียนที่ตึกไหน พร้อมเส้นทางเดินไปถึง
• จดโน้ตด้วยการพิมพ์ พูด หรือเขียนด้วย Apple Pencil
• บัตรทวนแบบทบทวนเป็นระยะ ควิซฝึก และข้อสอบจำลอง
• AI ช่วยเรียน จะใช้หรือไม่ก็ได้ ช่วยสรุปโน้ตและออกคำถามฝึก AI อาจผิดได้ ยึดตำราเป็นหลัก และรายงานผลลัพธ์ AI ได้ทุกอัน

Termtrail ใช้ฟรี ไม่มีโฆษณา ไม่มีการติดตาม ใช้ได้ทั้งภาษาไทยและภาษาอังกฤษ

ตอนนี้มีข้อมูลรายวิชาสำหรับนักศึกษาคณะบริหารธุรกิจ มหาวิทยาลัยรามคำแหง

Termtrail เป็นแอปอิสระที่ Patrick Tanna ทำขึ้น และไม่มีส่วนเกี่ยวข้องกับมหาวิทยาลัยรามคำแหง
```

<!-- store:th:whatsnew -->
```text
Termtrail รุ่นแรกบน App Store
```

The Thai description says what the English one says, in the words of the front page where they say
the same thing (`land.featuresIntro`, `land.f.trail.body`, `land.f.studyplan.body`,
`land.f.map.body`, `land.f.exams.body` in `client/src/i18n.tsx`).

## Addresses

| App Store Connect field | `th` | `en-GB` |
|---|---|---|
| Privacy Policy URL | https://termtrail.com/privacy/ | https://termtrail.com/privacy/en/ |
| Support URL | https://termtrail.com/support/ | https://termtrail.com/support/en/ |
| Marketing URL (optional) | https://termtrail.com/ | https://termtrail.com/ |

All four pages are plain public pages of the site (no sign-in, nothing from another site). The
privacy pages are live once `POLICY_STATUS` is `"final"` and deployed; the support pages with the
store build's deploy. Open each in a private window before submitting.

## Category, price and availability

- **Primary category:** Education. **Secondary:** Productivity.
- **Price:** Free. No in-app purchases, no subscriptions (the paid plan and its price are gone from
  the app and the server).
- **Availability:** Thailand only (Pricing and Availability → countries and regions: Thailand).
- **Devices:** iPhone and iPad (iOS 15 or later).
- **Content rights:** the app shows the university's published timetables and exam dates (read
  from its public documents) and an embedded Google map. Answer the question about third-party
  content accordingly (the owner's answer).

## Age rating (the owner answers the questionnaire)

Suggested answers, to check against the questions App Store Connect shows today:

- Violence, horror, sexual content, nudity, profanity, alcohol, tobacco, drugs, gambling,
  contests, medical or treatment information: **none**.
- Unrestricted web access: **No**. The app shows termtrail.com only; links to other sites open in
  Safari or the Maps app.
- User-generated content shared with other users, messaging or chat: **No**. Each student sees
  only what she made; AI reports go to the owner only.
- Advertising: **No**.

## App Privacy (for the owner to confirm against the privacy policy)

No data is used for tracking, nothing is shared with data brokers, and there are no purchases.
App Privacy and Google Play's Data safety form (`native/android/store/PLAY_CONSOLE.md`, section 11)
must describe the same data: the two apps use one server. Every type below was checked against
what the server stores per student (the tables with a `user_id`, and `users`) on 3 December 2026;
where the two stores' answers differ, the reason is under the table. Change both together.

App Store Connect → App Privacy:

| Data type | Collected | Purpose | Linked to the user | Tracking |
|---|---|---|---|---|
| Contact Info → Email Address | Yes (from Google or Apple; may be a Hide My Email address) | App Functionality | Yes | No |
| Identifiers → User ID | Yes (the Termtrail account ID, the Google or Apple account ID) | App Functionality | Yes | No |
| User Content → Photos or Videos | Yes (note photos, handwritten pages) | App Functionality | Yes | No |
| User Content → Other User Content | Yes (notes and their titles, typed or dictated; documents she uploads, with their file names; ink, annotations and summaries she edits; reminders, to-dos and events she enters, such as work shifts; typed quiz answers; e-Testing bookings and the exam dates she enters; AI reports: the AI's output she reported, her reason and her comment, never her own text) | App Functionality | Yes | No |
| Usage Data → Product Interaction | Yes (last sign-in time, used to delete accounts unused for 2 years; each signed-in device's last request, kept as the session's expiry; courses chosen each term; quiz, mock and lecture-quiz answers and scores; flashcard reviews; study-timer sessions; ticked study tasks) | App Functionality | Yes | No |
| Other Data → Other Data Types | Yes (university, faculty, program, entry year and term; graduation goal and trail settings; grades she enters; the exam room and seat she types; her answers to the privacy notice and the AI notice, with the age answer the AI notice asks) | App Functionality | Yes | No |
| Diagnostics → Other Diagnostic Data | Yes (one server log line per sign-in step: time, kind of device, the step; server error messages, which now and then can include part of what was being saved or read; logs deleted after 90 days) | App Functionality | No (no account ID, email or internet address in the log) | No |
| Location → Precise Location | **FOR THE OWNER TO DECIDE** (below) | | | No |
| Identifiers → Device ID | No: the sign-in session cookie is a random token for her sign-in, not a device-level identifier; no advertising identifier | | | |
| Search History | No: the words of a note or annotation search are used for that search and not stored | | | |
| Audio Data | No: dictation uses Apple's Speech framework; the app receives text only | | | |
| Name, phone, address, contacts, health, fitness, financial info, purchases, browsing history, sensitive info, customer support, crash data, performance data | No | | | |

**Where Google Play's answers differ, and why.** The data is the same; the two forms sort it
differently.

- **Types Apple does not have.** Play's Files and docs and Calendar events are under Other User
  Content here; Play's Other info is Other Data here; Play's App interactions and Other actions
  are both Product Interaction here.
- **Diagnostics.** Play: Yes, purpose Analytics (Google's purpose covers how the app performs).
  Here: App Functionality, which Apple's definition gives for keeping the server up and fixing
  faults; Apple's Analytics is about evaluating user behaviour, which the log lines are not.
- **Device or other IDs.** Play: Yes, for the session ID in the sign-in cookie (Google's type
  includes browser or app identifiers). Apple's Device ID means a device-level identifier such as
  the advertising identifier, so No here. The owner confirms.
- **Search history.** Play: Yes, with "Ephemeral" answered No while Cloudflare's logging of the
  address is not known. Apple counts data as collected only when it is kept longer than the
  request needs, so No here, on the same condition: if Cloudflare keeps such logs, answer Yes
  here too.
- **Audio.** Play: Yes, because the Android app starts Android's speech recognizer, which may send
  her voice to Google. The iPhone app uses Apple's Speech framework, and the app gets text only.

**Precise Location, the owner's decision.** Either declare it as "App Functionality, not linked to
the user, not used for tracking: only when she opens walking directions, her position goes from
the device into the Google Maps embed (a third party), never to our server"; or do not declare it,
with a short note on why (Termtrail's own server never receives it, and Google receives it only
inside the map she opened). Play answers Yes (`PLAY_CONSOLE.md`, section 11, "Location and the App
Store answer"); if it is not declared here, that is the one deliberate difference, and its reason
is the note above.

## Export compliance

`native/ios/App/App/Info.plist` already answers it: `ITSAppUsesNonExemptEncryption` is `false`
(the app uses only the system's HTTPS), so App Store Connect does not ask at each build.

## Screenshots

Needed in both localisations: **iPhone 6.9"** and **iPad 13"** (App Store Connect scales them to
the smaller sizes). Take them from a TestFlight build on a local copy of the site with a made-up
student (as `scripts/landing-shots.mjs` does for the front page), never from a real student's
account, and show the Thai screens in `th` and the English ones in `en-GB`. Not made yet.

## The owner's App Store Connect checklist

From the store launch spec's owner steps (section 5), the ones that touch App Store Connect:

1. The privacy policy version that describes Sign in with Apple, the review login and AI reports is
   in force (`docs/APPLE_SIGN_IN.md`, section 0).
2. The Apple settings and `AI_REPORTS=on` are set and checked (`docs/APPLE_SIGN_IN.md`, section 5).
3. The review login is set; its email and password are typed only into App Review Information →
   Sign-in required (`docs/APPLE_SIGN_IN.md`, section 9).
4. Required before submitting: Google's OAuth consent screen published "In production"; new
   accounts open to everyone while the build is in review (or the alternate sentence above, and
   the rejection risk accepted).
5. The Apple button's logo drawing checked against Apple's Human Interface Guidelines resources.
   The Thai label is done: "ลงชื่อเข้าด้วย Apple", iOS 27.2's own string (review fix 2026-12-03).
6. The signing check after merging (`docs/IOS_APP.md`, "Signing").
7. `bash native/scripts/testflight.sh --app-store`, then from TestFlight on an iPhone and an iPad:
   every sign-in path, Delete account, delete-then-sign-in-again with Apple, PencilKit, dictation,
   busy times, the compact sign-in, the hidden and reworded controls, a "Report this AI result".
8. Cloudflare lets Apple and App Review through (`docs/APPLE_SIGN_IN.md`, section 13).
9. In App Store Connect: the texts above, the four addresses, App Privacy, age rating, Thailand
   only, free, screenshots, the review notes and Sign-In Information; then submit.
10. After approval: keep or turn off the review login (`docs/APPLE_SIGN_IN.md`, section 9), and set
    `APP_STORE_URL` in `client/src/native.ts` to `https://apps.apple.com/app/id6835044878` so the
    front page's App Store button stops saying "coming soon".
