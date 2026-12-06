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

Keywords never name a university, Apple, iPhone, Google or another app (guideline 2.3.7).
Public copy describes the release available to students; it does not promise access to every
cohort or lecture. Provider-specific sign-in claims are confined to the review notes below,
which must be verified before submission.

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
ใส่วิชาที่ผ่านแล้ว ปรับหน่วยกิตแต่ละเทอม และดูวิชาที่ยังเหลือ พร้อมตารางเรียน วันสอบ โน้ต และควิซในที่เดียว
```

<!-- store:th:keywords -->
```text
ตารางเรียน,ตารางสอบ,ปริญญา,วางแผน
```

<!-- store:th:description -->
```text
Termtrail ช่วยนักศึกษารามคำแหงวางแผนแต่ละเทอม จัดเวลาอ่าน และเก็บโน้ตไว้ในที่เดียว

เป็นแอปอิสระที่ Patrick Tanna จัดทำ ไม่มีส่วนเกี่ยวข้องกับมหาวิทยาลัยรามคำแหง และมหาวิทยาลัยไม่ได้จัดทำหรือรับรองแอปนี้

วางเส้นทางสู่ปริญญา
มีข้อมูล 57 หลักสูตร ทั้งส่วนกลางและส่วนภูมิภาค เลือกหลักสูตร วิชาเอกหรือแผนการเรียน และปีที่เข้าเรียน เพื่อดูแผนที่ตรงกับข้อมูลที่ระบบรองรับ การวางแผนจบขึ้นกับหลักสูตร แขนง และปีที่เข้าเรียน หากยังไม่มีแผนสำหรับรุ่นของคุณ ยังเลือกวิชาที่เปิดในเทอมเพื่อดูตารางเรียนและตารางสอบได้

เริ่มจากสิ่งที่เรียนผ่านมาแล้ว
เพิ่มวิชาที่สอบผ่านพร้อมระบุปีและภาคเรียน รวมถึงภาคฤดูร้อน กลับมาแก้ไขและบันทึกใหม่ได้ ระบบนำหน่วยกิตที่นับเข้าหลักสูตรไปช่วยคำนวณวิชาที่ยังเหลือ

ปรับแผนให้เข้ากับแต่ละเทอม
ตั้งเป้าหมายภาคเรียนที่อยากจบ เลือกว่าจะเรียนภาคฤดูร้อนหรือไม่ และกำหนดหน่วยกิตแต่ละเทอมแยกกัน เมื่อยืนยันและบันทึก ระบบจะคำนวณวิชาแนะนำที่เหลือใหม่ แผนเป็นแนวทาง ไม่ใช่การรับประกันวันจบ โปรดตรวจระเบียบและประกาศของมหาวิทยาลัยก่อนลงทะเบียน

รู้ตารางเรียนและวันสอบ
เลือกวิชาของเทอมนี้เพื่อดูเวลาเรียน ห้องเรียน และวันสอบตามข้อมูลที่มหาวิทยาลัยประกาศ ดูเวลาที่ชนกันก่อนตัดสินใจ และแยกวิชาที่ยังรอประกาศวันสอบไว้ให้เห็น

จัดเวลาอ่านก่อนสอบ
แบ่งการอ่าน ควิซ และการทบทวนเป็นงานรายวัน ตามวันสอบและเวลาที่คุณตั้งไว้ ปรับแผนให้เข้ากับวันทำงานและวันที่อยากพัก

โน้ตเลกเชอร์ของคุณ
พิมพ์ พูด หรือเขียนโน้ตด้วยนิ้วหรือ Apple Pencil แนบรูปและค้นหาโน้ตแยกตามวิชาได้ ขอให้ AI ช่วยสรุปเนื้อหาจากโน้ตของคุณเมื่อคุณเลือกใช้

ลิงก์วิดีโอ RU On Demand
เมื่อมีวิดีโอของวิชา แอปแสดงลิงก์ไปยัง RU On Demand พร้อมภาคเรียนของวิดีโอ คุณเข้าสู่ระบบของมหาวิทยาลัยบนเว็บไซต์นั้นเอง วิดีโอที่มีให้ดูแตกต่างกันตามวิชาและภาคเรียน

ฝึกและติดตามความคืบหน้า
ทำควิซจากโน้ตหรือเอกสาร ทบทวนด้วยบัตรทวน ฝึกข้อสอบจำลอง และดูผลการฝึกเพื่อเลือกหัวข้อที่ควรกลับไปอ่าน เพิ่มเกรดเพื่อดู GPA และจัดสิ่งที่ต้องทำในหน้าวันนี้

AI เป็นทางเลือกและใช้ DeepSeek ระบบขอความยินยอมก่อนส่งเนื้อหาของคุณไปช่วยสรุปหรือสร้างคำถาม ปิด AI ได้ในการตั้งค่า คำตอบอาจผิดได้ ควรตรวจเทียบกับตำราและเอกสารการเรียน

ใช้ภาษาไทยเป็นค่าเริ่มต้นและสลับเป็นภาษาอังกฤษได้ ใช้ข้อมูลที่บันทึกไว้ต่อในบัญชีเดียวกันได้ทั้งในแอปและบน termtrail.com
```

<!-- store:th:whatsnew -->
```text
Termtrail รุ่นแรก: แผนการเรียนตามหลักสูตรที่รองรับ ประวัติวิชาที่ผ่าน หน่วยกิตแยกแต่ละเทอม ตารางเรียนและสอบ โน้ต ควิซ และลิงก์ RU On Demand
```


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
Add passed courses, adjust credits for each term and see what remains. Keep your timetable, exams, notes and practice together.
```

<!-- store:en-GB:keywords -->
```text
study planner,timetable,exam,degree,student,university,flashcards,quiz,notes,semester,thai
```

<!-- store:en-GB:description -->
```text
Termtrail helps Ramkhamhaeng students plan each term, organise study time and keep their notes together.

It is an independent app made by Patrick Tanna, not affiliated with Ramkhamhaeng University. The university does not make or endorse it.

Plan your path to a degree
Explore data for 57 programmes across the central and regional campuses. Choose your programme, track and entry year to see the plans supported by the available curriculum data. Degree planning depends on your programme, track and entry year. If your cohort is not yet supported, you can still choose courses offered this term and use their timetable and exam schedule.

Start with the courses you have passed
Add passed courses to their academic year and term, including summer terms. Edit and save your history whenever needed. Credits that count towards your curriculum help determine what remains.

Set a different load for each term
Choose a target graduation term, decide whether to include summers and set the credit limit for each term independently. Confirm and save your changes to recalculate the remaining course suggestions. Plans are guidance, not a guarantee of graduation. Check the university's requirements and announcements before registering.

See classes and exams together
Choose this term's courses to see class times, rooms and exams from the university's published information. Check for clashes before deciding, and see which courses are still awaiting exam announcements.

Make time to study
Break reading, quizzes and revision into daily tasks around your exam dates and the time you set aside. Adjust your study plan around work and days off.

Keep your own lecture notes
Type, dictate or handwrite notes with a finger or Apple Pencil, attach photos and find notes by course. Ask AI to help summarise your own notes when you choose to use it.

Find RU On Demand videos
When a matching course has videos, follow its RU On Demand link and see which term the recordings are from. You sign in on the university's own website. Availability varies by course and term.

Practise and follow your progress
Take quizzes based on notes or documents, revise with flashcards and practise with mock exams. Use your results to find topics to revisit. Add grades to see your GPA and organise to-dos on the Today page.

AI help is optional and uses DeepSeek. The app asks for consent before sending your content for summaries or practice questions. Turn AI off in Settings whenever you want. AI can make mistakes, so check its answers against your textbooks and course materials.

Thai is the default language, with English available. Continue with the same saved study data through your account in the app and on termtrail.com.
```

<!-- store:en-GB:whatsnew -->
```text
First release: plans for supported curricula, passed-course history, credit limits for individual terms, timetables and exams, notes, quizzes and RU On Demand links.
```

### Notes for App Review

The **Sign-In Information** fields (user name and password) hold the review account's details:
the owner types them into App Store Connect only (`docs/APPLE_SIGN_IN.md`, section 9). They are
never written here.

**Release prerequisites for these review notes:** public sign-ups and the public Google OAuth
flow must be enabled; Sign in with Apple must be configured and tested; reviewer login and AI
reports must be live. The agreed 7 December gate does not supply missing Apple credentials or
open public sign-ups. Confirm the live settings and real-device flows before pasting these
notes. They describe the submitted release, not the currently restricted server.

<!-- store:en-GB:review-notes -->
```text
Termtrail helps university students in Thailand plan courses and study time, keep notes and practise with quizzes. It has no purchases, subscriptions or ads.

SIGNING IN FOR REVIEW
Use the email and password supplied in this submission's Sign-In Information fields.
1. The app opens in Thai. Tap "ไทย" at the top right of the sign-in screen to switch to English.
2. At the bottom of the sign-in card, tap "App Review sign-in".
3. Enter the supplied credentials and tap "Sign in".
4. The privacy notice starts in Thai independently of the app language. Tap its "ไทย" button to read it in English, then "I've read this, continue".
5. The review account has a Marketing programme, three current courses and three clearly labelled synthetic lecture notes. Open Notes for sample summaries and Review for sample questions. Settings and the course picker can be changed normally.
The review account can be deleted in Settings > Delete account. Signing in again with the supplied credentials creates fresh sample data. It never exposes another student's data or the restricted shared lecture collection.
Google and Apple sign-in also work with your own accounts for this submitted release.

SIGN IN WITH APPLE
The Apple button uses the system Apple ID sheet. The app requests email, not name, and supports Hide My Email. Account deletion requests token revocation through Apple's REST API.

DEVICE FEATURES
- Study > Notes > "+ Add note" > "Pen" opens PencilKit for a finger or Apple Pencil.
- "Speak" uses the Speech framework, on-device when supported.
- Settings > Calendars > "Use the iPhone's calendars" reads busy times locally to show clashes. It does not upload calendar entries.
- Google sign-in uses ASWebAuthenticationSession.
- Without a connection, the app shows an offline screen with "Try again".
Permissions are requested when the relevant feature is used.

AI STUDY HELP
AI is optional and uses DeepSeek. Before the first send, the app asks for consent. To test: Study > Notes > "+ Add note", enter a few lines and tap "Save note". In the AI notice, select the applicable age/guardian option and tap "Use AI". If AI was previously declined, open the note and tap "Summarise this note with AI".
Use "Report this AI result" on the summary, a quiz question or a revealed explanation. Reports contain the result reference, reason and optional comment and go to the developer. User-edited summaries are the user's own text and do not have that action. AI can be disabled in Settings.

CONTENT AND COVERAGE
Termtrail is independent of Ramkhamhaeng University. Degree planning covers supported programme/track/entry-year combinations; other cohorts can use current offered courses, timetables and exams. Recorded-lecture links open the university's own website, where students sign in themselves. Video availability varies by course and term.

Privacy: https://termtrail.com/privacy/
Support: https://termtrail.com/support/
Both pages offer English. Contact: hello@termtrail.com
```

## Addresses

| App Store Connect field | `th` | `en-GB` |
|---|---|---|
| Privacy Policy URL | https://termtrail.com/privacy/ | https://termtrail.com/privacy/en/ |
| Support URL | https://termtrail.com/support/ | https://termtrail.com/support/en/ |
| Marketing URL (optional) | https://termtrail.com/ | https://termtrail.com/ |

All four pages are plain public pages of the site (no sign-in, nothing from another site).
The policy is final. Thai URLs are the defaults; the English
localisation may use the explicit English URLs. Open each in a private window before submitting.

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
