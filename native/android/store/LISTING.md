# Termtrail on Google Play: the store listing

The text for the Android app's Play Console store listing, for the first **internal testing**
release. Thai is the default language; English (United States) is the translation. Paste each
block as it is. Nothing here is uploaded or published by anyone but the owner.

Lengths are counted in node as `[...text].length`: Unicode code points, so each Thai vowel and
tone mark counts as one, and each line break inside a block counts as one. Google's limits, from
the pages read on 2026-12-02:

- App name 30, short description 80, full description 4,000 ("Create and set up your app",
  https://support.google.com/googleplay/android-developer/answer/9859152). The title limit is
  also in the [metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842),
  the short description's in the [preview assets help](https://support.google.com/googleplay/android-developer/answer/9866151).
- Release notes: "up to 500 Unicode characters per language"
  ([release help](https://support.google.com/googleplay/android-developer/answer/9859348)).
- Language codes: Thai is `th`, English (United States) is `en-US`
  ([translations help](https://support.google.com/googleplay/android-developer/answer/9844778)).

## App details

| Field | Value |
|---|---|
| App name | Termtrail (the same in both languages, as under the icon: `native/android/app/src/main/res/values/strings.xml:4`) |
| Default language | Thai (`th`) |
| Translation | English (United States) (`en-US`) |
| Suggested category | **Education**. Google's examples for it include "Exam preparations, study-aids" ([categories](https://support.google.com/googleplay/android-developer/answer/9859673)). Productivity (its examples include notepad, to-do list, calendar) is the second choice. |
| App or game, free or paid | App, free (as planned in `docs/ANDROID_APP.md:157`) |
| Developer name | **Patrick Tanna**: the delete-account page says "Termtrail is made by Patrick Tanna", and Google asks that the account-deletion page name the app or developer as on the listing. Never a name that suggests the university: Google's [impersonation policy](https://support.google.com/googleplay/android-developer/answer/9888374) gives a developer name that "suggests an official relationship" as its first example of a violation. |
| Contact website (support) | https://termtrail.com/support/en/ (the help and support page, English, linking to the Thai one at https://termtrail.com/support/; built from `client/src/support/support.*.md`, live with the store launch deploy). Play Console's store settings have one "Website" under contact details: this is it. Until that deploy, https://termtrail.com. |
| Contact email | hello@termtrail.com (Cloudflare Email Routing, forwards to the owner's Gmail; set up 2026-12-02) |
| Privacy policy | https://termtrail.com/privacy/en/ (English, so Google's reviewers land on English; it links to the Thai page at /privacy/, which is where https://termtrail.com/privacy goes). Final text in `client/src/legal/privacy.th.md` and `privacy.en.md` on the `privacy` branch; it goes live when the owner sets `POLICY_STATUS = "final"` and deploys (`native/android/store/PLAY_CONSOLE.md`, section 1). Play Console asks for one before the first release, even to internal testers (`docs/ANDROID_APP.md:192-194`). |
| Account deletion (Data safety) | https://termtrail.com/delete-account/en/ (English, linking to the Thai page at /delete-account/), from `client/src/legal/delete-account.*.md`; live with the same deploy (`PLAY_CONSOLE.md`, section 12). |

## Thai, the default (th)

### App name
```text
Termtrail
```
Length: **9** of 30 (`[...text].length` in node).

### Short description
```text
วางแผนเรียนจนจบและเวลาอ่านรายวัน สำหรับนักศึกษารามคำแหง ไม่ใช่แอปของมหาวิทยาลัย
```
Length: **79** of 80 (`[...text].length` in node).

### Full description
```text
Termtrail ช่วยวางแผนการเรียนให้เข้ากับชีวิตคุณ ทั้งระยะยาวและระยะใกล้ ตั้งแต่วิชาที่ต้องเรียนแต่ละเทอมจนเรียนจบ ไปจนถึงสิ่งที่ต้องอ่านในแต่ละวัน สร้างมาเพื่อนักศึกษามหาวิทยาลัยรามคำแหง ตอนนี้รองรับหลักสูตรของคณะบริหารธุรกิจ

Termtrail เป็นแอปอิสระ ไม่มีส่วนเกี่ยวข้องกับมหาวิทยาลัยรามคำแหง และมหาวิทยาลัยไม่ได้จัดทำหรือรับรองแอปนี้

เส้นทางสู่ปริญญา
บอกว่าอยากจบเทอมไหน แล้ว Termtrail จะจัดวิชาให้ทีละเทอมจนครบหน่วยกิตที่ต้องใช้จบ โดยดูว่ามหาวิทยาลัยเคยเปิดแต่ละวิชาในภาคไหน (ภาค 1 ภาค 2 หรือภาคฤดูร้อน) และไม่เกินหน่วยกิตที่ระเบียบของมหาวิทยาลัยกำหนด แล้วบอกว่าจบทันหรือไม่ เมื่อคุณลงทะเบียน เปลี่ยนวิชา หรือสอบวิชาไหนไม่ผ่าน แผนจะปรับตาม

แผนอ่านหนังสือ
แบ่งการอ่าน ควิซ และข้อสอบจำลองเป็นงานรายวันก่อนวันสอบแต่ละวิชา (หรือวันสอบ e-Testing ที่จองไว้) ตามจำนวนชั่วโมงที่คุณตั้งไว้ในแต่ละวัน วันที่นัดหมายของคุณรวมกัน 6 ชั่วโมงขึ้นไป เช่น วันที่เข้ากะทำงาน จะอ่านน้อยลง ส่วนวันที่คุณเลือกหยุดอ่านจะไม่มีงานเลย ถ้ามีอะไรเปลี่ยน แผนจะบอกให้อัปเดต

ตารางเรียนและตารางสอบ
เลือกวิชาที่ลงทะเบียนไว้ แล้ววันเวลาเรียนและห้องเรียนจะขึ้นให้เอง ตามเอกสารที่มหาวิทยาลัยประกาศ ดูวันสอบ คาบสอบ และจำนวนวันที่เหลือก่อนสอบของแต่ละวิชา พร้อมคำเตือนถ้ามีสองวิชาสอบชนกัน

ตัวอย่างภาคเรียน
ก่อนตัดสินใจเลือกวิชา ดูได้ว่าวิชาที่เลือกเข้ากับเวลาอื่น ๆ ในสัปดาห์ของคุณหรือไม่ ถ้าคุณอนุญาต แอปจะแสดงเวลาที่คุณไม่ว่างจากปฏิทินในโทรศัพท์ด้วย เช่น เวลาทำงาน โดยอ่านบนเครื่องนี้เฉพาะเวลาเริ่มและเวลาสิ้นสุดของแต่ละนัด และรายละเอียดไม่กี่อย่างที่บอกว่านัดนั้นทำให้คุณไม่ว่างหรือไม่ ไม่อ่านชื่อนัด สถานที่ หรือบันทึก ไม่บันทึก และไม่ส่งไปยังเซิร์ฟเวอร์

แผนที่มหาวิทยาลัย
ดูว่าแต่ละวิชาเรียนที่ตึกไหน ทั้งที่หัวหมากและบางนา แตะครั้งเดียวก็ได้เส้นทางเดินจาก Google Maps

โน้ตของคุณ
พิมพ์ พูด หรือเขียนโน้ตด้วยลายมือ แนบรูปถ่าย และค้นหาโน้ตทั้งหมดของคุณได้

ฝึกก่อนสอบ
AI ช่วยสร้างควิซจากโน้ตหรือเอกสารของคุณ จะใช้ AI หรือไม่ คุณเลือกเอง ไม่มีอะไรของคุณถูกส่งไปให้ AI จนกว่าคุณจะตอบตกลง เฉลยจะยังไม่ขึ้นจนกว่าคุณจะตอบเอง ข้อที่ตอบผิดจะกลับมาเป็นบัตรทวน ตั้งแต่ 21 วันก่อนสอบแต่ละวิชา จะทำข้อสอบจำลองได้ โดยใช้คำถามจากควิซที่คุณเคยทำ หน้าความคืบหน้าบอกว่าคุณยังอ่อนหัวข้อไหน

เกรดและสิ่งที่ต้องทำ
ใส่เกรดแต่ละวิชา แล้วดูเกรดเฉลี่ยสะสม (GPA) ได้ สิ่งที่ต้องทำจะขึ้นในหน้าวันนี้และในปฏิทิน

ใช้ได้ทั้งภาษาไทยและภาษาอังกฤษ เข้าสู่ระบบด้วยบัญชี Google หรือ Apple ไม่ต้องตั้งรหัสผ่านใหม่ และใช้บัญชีเดียวกันได้ทั้งในแอปและบนเว็บ termtrail.com

AI อาจผิดได้ ยึดตำรารามฯ เป็นหลัก
```
Length: **2339** of 4000 (`[...text].length` in node).

### Release notes, first internal test
```text
รุ่นทดสอบแรกของ Termtrail บน Android ใช้งานได้เหมือนเว็บ termtrail.com
- เข้าสู่ระบบด้วย Google ผ่านแท็บเบราว์เซอร์ ใช้ได้เฉพาะบัญชีที่ได้รับเชิญให้ทดสอบ
- ใช้เวลาที่ไม่ว่างจากปฏิทินในโทรศัพท์ได้ ที่หน้าตั้งค่า หัวข้อปฏิทิน
- ปุ่มพูดใช้ระบบแปลงเสียงพูดเป็นข้อความของ Android ซึ่งอาจส่งเสียงของคุณไปให้ Google แปลง
- แอปยังแจ้งเตือนตอนปิดอยู่ไม่ได้ ตอนนี้รับการแจ้งเตือนได้จาก termtrail.com ใน Chrome
- ตอนนี้บันทึกโน้ตเป็นไฟล์ข้อความและสั่งพิมพ์ได้เฉพาะใน Chrome
```
Length: **462** of 500 (`[...text].length` in node).

## English (United States) (en-US)

### App name
```text
Termtrail
```
Length: **9** of 30 (`[...text].length` in node).

### Short description
```text
Plan your degree and daily study. An unofficial app for Ramkhamhaeng students.
```
Length: **78** of 80 (`[...text].length` in node).

### Full description
```text
Termtrail plans your degree around your life, in the long term and the near term: every term's courses until you graduate, down to what to read each day. It is made for Ramkhamhaeng University students. For now it covers the Faculty of Business Administration's programs.

Termtrail is an independent app. It is not affiliated with Ramkhamhaeng University, which does not make or endorse it.

Trail to your degree
Choose the term you want to graduate in. Termtrail lays out your courses term by term until you have the credits you need. It goes by the terms the university has run each course in before (first term, second term or summer) and stays within the credit limits in the university's regulations. It tells you whether you can finish in time. When you register, change a course or fail one, the plan changes to match.

Study plan
Spreads your reading, quizzes and mock exams over the days before each exam (or your booked e-Testing day), in the hours you set for each day. Days with 6 hours or more of your own events, such as a work shift, get less. Days off you choose get nothing. When something changes, the plan tells you to update it.

Timetable and exams
Choose the courses you registered for, and your class days, times and rooms appear, from the university's published documents. Each exam shows its date, slot and days left, with a warning if two clash.

Term preview
Before you settle on your courses, see how they fit around the rest of your week. If you allow it, the app also shows when you are busy, such as at work, from your phone's calendars. On the phone it reads only when each event starts and ends, and the few details that show whether it makes you busy: never titles, places or notes. Nothing is stored or sent to the server.

Campus map
See which building each class is in, at Hua Mak or Bang Na. One tap gets walking directions from Google Maps.

Your notes
Type, speak or handwrite notes, add photos, and search all your notes.

Practice
AI writes quizzes from your notes or documents. AI is your choice: nothing of yours is sent to it until you say yes. The answer stays hidden until you give your own. What you get wrong comes back as flashcards. From 21 days before each exam, you can take a mock exam made from your quiz questions. Progress shows your weak topics.

Grades and to-dos
Enter each course's grade to see your cumulative GPA. Your to-dos show on the Today page and in the calendar.

In Thai or English. Sign in with Google or Apple, with no new password, and use one account in the app and on termtrail.com.

AI can be wrong. The Ramkhamhaeng textbook comes first.
```
Length: **2616** of 4000 (`[...text].length` in node).

### Release notes, first internal test
```text
First test build of Termtrail for Android. It works like termtrail.com.
- Google sign-in opens in a browser tab. Only accounts invited to the test can sign in.
- Busy times can come from your phone's calendars, in Settings under Calendars.
- Speak uses Android's speech recognition, which may send your voice to Google to turn into text.
- No notifications while the app is closed yet. They work on termtrail.com in Chrome.
- Saving a note as a text file and printing work only in Chrome for now.
```
Length: **496** of 500 (`[...text].length` in node).

## Release notes as one paste

Play Console takes the release notes for every language in one box, each language between its
own tags, the tags on lines of their own (format from Google's [release help](https://support.google.com/googleplay/android-developer/answer/9859348)).
Play Console puts the tags for the app's languages into the box itself; if its tags differ from
these, keep its tags and paste only the text between them.

```text
<th>
รุ่นทดสอบแรกของ Termtrail บน Android ใช้งานได้เหมือนเว็บ termtrail.com
- เข้าสู่ระบบด้วย Google ผ่านแท็บเบราว์เซอร์ ใช้ได้เฉพาะบัญชีที่ได้รับเชิญให้ทดสอบ
- ใช้เวลาที่ไม่ว่างจากปฏิทินในโทรศัพท์ได้ ที่หน้าตั้งค่า หัวข้อปฏิทิน
- ปุ่มพูดใช้ระบบแปลงเสียงพูดเป็นข้อความของ Android ซึ่งอาจส่งเสียงของคุณไปให้ Google แปลง
- แอปยังแจ้งเตือนตอนปิดอยู่ไม่ได้ ตอนนี้รับการแจ้งเตือนได้จาก termtrail.com ใน Chrome
- ตอนนี้บันทึกโน้ตเป็นไฟล์ข้อความและสั่งพิมพ์ได้เฉพาะใน Chrome
</th>
<en-US>
First test build of Termtrail for Android. It works like termtrail.com.
- Google sign-in opens in a browser tab. Only accounts invited to the test can sign in.
- Busy times can come from your phone's calendars, in Settings under Calendars.
- Speak uses Android's speech recognition, which may send your voice to Google to turn into text.
- No notifications while the app is closed yet. They work on termtrail.com in Chrome.
- Saving a note as a text file and printing work only in Chrome for now.
</en-US>
```

"Invited to the test" means two things the owner sets up for each tester, apart from adding
them to the internal test in Play Console: until sign-ups open on 7 December 2026 they need a
Termtrail account already, and while `ALLOWED_EMAILS` is set on the server they must be on it.
Google sign-in itself does not hold them back: the Google project says Testing, but by
2026-12-02 it had let in over 800 accounts that are not test users.

## Checked against Google Play's rules

Pages read on 2026-12-02: the [metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842),
the [preview assets help](https://support.google.com/googleplay/android-developer/answer/9866151)
(rules for the short description), the [release help](https://support.google.com/googleplay/android-developer/answer/9859348)
and the [impersonation policy](https://support.google.com/googleplay/android-developer/answer/9888374).

- **Title**: the brand name only, 9 characters. No emoji, no special characters, no capitals for
  show, no "free", "new", "best" or "#1".
- **Short descriptions**: say what the app does in plain words. No "Best", "#1", "Top", "New",
  "Discount" or "Sale", no call to action ("download now", "try now"), no symbols or line breaks.
  The English has two sentences, so it ends with a period, as the help asks; the Thai has none,
  as Thai is written.
- **No ranking, award or store-performance claims**, no testimonials, no comparison with other apps.
- **No price or promotion.** AI features cost nothing for now (`CLAUDE.md:31`), but price is not
  allowed in metadata, so it is not mentioned.
- **No keyword lists or word blocks.** Each part is plain sentences under a short heading. The
  headings use the app's own screen and section names where there is one ("Trail to your
  degree" / "เส้นทางสู่ปริญญา", "Term preview" / "ตัวอย่างภาคเรียน", "Campus map" /
  "แผนที่มหาวิทยาลัย"), so a tester can find each screen.
- **Release notes** say what this build is and what does not work yet. They do not promote, and
  they do not ask the reader to do anything (the release help: "Do not use release notes for
  promotional purposes or to solicit user actions"); where something does not work in the app,
  they say where it does.
- **No dates.** The beta date on the front page (`client/src/i18n.tsx:168`) is left out: the
  preview assets help asks to avoid "time-sensitive copy".
- **Other companies' names** (Google, Google Maps, Chrome, Android) appear only to say what the
  app uses. No logos are in the text.
- **No suggestion that the university makes, authorizes or endorses the app.** The impersonation
  policy: "Don't imply that your app is related to or authorized by someone that it isn't." So
  both short descriptions say it is not the university's app ("An unofficial app",
  "ไม่ใช่แอปของมหาวิทยาลัย"), because the short description can be shown on its own, away from
  the rest of the page. Both full descriptions say it is independent in their second paragraph,
  not at the end. The university's name is used only to say who the app is for and where its
  data comes from (the university's published documents, its textbooks). On the `privacy` branch
  the app says it too, in the owner's words (decision 15): "Termtrail is an independent app.
  Ramkhamhaeng University does not make, run or endorse it." (`legal.independent` in
  `client/src/i18n.tsx`, in the front page's footer and on the privacy and delete-account pages).

## Left out on purpose (the owner's call)

1. **Lecture summaries, writing on a summary, merging your notes into a summary, and lecture
   quizzes.** The front page leads with them (`client/src/components/Landing.tsx:38-40`), but
   `server/src/savedLectures.ts:12` limits the university's preloaded lecture content to the
   owner's trial "while permission for wider release is pending". A store page reaches people
   outside the trial, so these are not promised. When permission is settled, the front page's
   wording is ready: `client/src/i18n.tsx:136-141` (Thai) and `:1299-1304` (English).
2. **Reminders that arrive as notifications** (to-dos when due, an exam the evening before, four
   weeks ahead to ask for time off). The Android app cannot notify while it is closed
   (`docs/ANDROID_APP.md:62`, `client/src/i18n.tsx:311` and `:1473`), so the listing only says
   to-dos show on the Today page and in the calendar.
3. **Apple Pencil.** The front page names it (`client/src/i18n.tsx:139`, `:1302`); Android uses
   the web drawing pad instead (`docs/ANDROID_APP.md:71`), so the listing says "handwrite".
4. **Smaller screens**, for length: the cost calculator (`client/src/i18n.tsx:1145`), e-Testing
   bookings, the calendar link for Google Calendar (`client/src/i18n.tsx:403`, `:1565`).
5. **The independence line** is the owner's decision 15 and is in the app's footer and legal pages
   on the `privacy` branch. Since the store launch fixes both full descriptions also say, in so
   many words, that the app is not affiliated with the university ("not affiliated with
   Ramkhamhaeng University", "ไม่มีส่วนเกี่ยวข้องกับมหาวิทยาลัยรามคำแหง"), as the support page and the
   App Store texts do (`native/ios/store/APP_STORE.md`); the short descriptions keep "unofficial"
   and "ไม่ใช่แอปของมหาวิทยาลัย" for length. They can be changed to the app's exact line if wanted
   (the lengths above would need counting again).
6. **Sign in with Apple in the release notes.** The first internal test's notes name Google only.
   If the build that goes out carries the store launch fixes and the server has Apple switched on,
   the first line can say "Google or Apple" (the English notes are at 496 of 500: shorten
   elsewhere). Never "beta" or "trial" in any Play text (decision D28 of the store launch spec).

## Where each claim comes from

Paths are from the repository root. Each feature is a screen in the app's list of screens,
`client/src/destinations.tsx:63-79`.

| Claim in the listing | Where it comes from |
|---|---|
| Plans the long term and the near term: every term's courses down to each day's reading | `client/src/i18n.tsx:121-122`, `:1284-1285`; screens `trail` and `studyplan` (below) |
| Made for Ramkhamhaeng University students; for now, the Faculty of Business Administration's programs | `client/src/i18n.tsx:122`, `:1285`; footer `:171`, `:1330`; the only faculty in the catalogue, `server/migrations/014_catalog.sql:34-35` |
| Trail: choose the term to graduate in, term by term until the credits are met, tells you whether you can finish in time | screen `trail`, `client/src/screens/Trail.tsx:261` (goal), `:273` (credits per term), `:287` (summers); `client/src/i18n.tsx:132-133`, `:1295-1296`; `CLAUDE.md:139` |
| Trail: goes by the terms the university has run each course in before (first, second, summer) | `server/src/trail.ts:247-251` ("A course goes in a kind of term it has run in before"; a course with no record at all goes in a regular term, which is why the listing says "goes by" and not "only"); `client/src/i18n.tsx:526`, `:535` |
| Trail: within the credit limits in the university's regulations | `server/src/trail.ts:47` (22 a regular term, 9 a summer); `CLAUDE.md:151` (Regulation B.E. 2560, clause 13.4) |
| Trail: the plan changes when you register, change a course or fail one | `CLAUDE.md:150` (Phase 68: ticking a course re-plans the later terms), `CLAUDE.md:141` (Phase 59: the new-term question), `CLAUDE.md:155` (Phase 73: after a fail) |
| Study plan: reading, quizzes and mock exams before each exam or booked e-Testing day | screen `studyplan`; task kinds `server/src/studyplan.ts:50`; `client/src/i18n.tsx:134-135`, `:1297-1298`, `:872`, `:2022` |
| Study plan: hours you set per day; days with 6 hours or more of your own events get less; days off get nothing; tells you to update | `client/src/screens/StudyPlan.tsx:157` (hours), `:187` (long days), `:201` (days off), `:384` (out of date); `client/src/i18n.tsx:867-869`, `:2017-2019`, `:2027` |
| Timetable: choose registered courses; days, times and rooms from the university's published documents | screen `timetable`, `client/src/screens/Week.tsx:41` and `client/src/components/ClassRows.tsx:20` (room); picker `client/src/components/TermCourses.tsx`; `client/src/i18n.tsx:129`, `:1292`; `CLAUDE.md:136` |
| Exams: date, slot, days left, warning if two clash | screen `exams`, `client/src/screens/Exams.tsx:140-143` (clash), `:169` (slot), `:174` (days left); `client/src/i18n.tsx:1114-1117`, `:2261-2264` |
| Term preview: before you settle on your courses, how they fit your week | `client/src/components/TermPreview.tsx`, opened from the course picker (`client/src/components/TermCourses.tsx:558`) and the trail (`client/src/screens/Trail.tsx:554`); `client/src/i18n.tsx:456-457`, `:1618-1619`; `CLAUDE.md:153` |
| Busy times from the phone's calendars, with permission; on the phone, only start and end and the few details that show whether an event makes her busy, never titles, places or notes; nothing stored or sent to the server (the same as privacy policy section 3 and the in-app `busy.*` text, `server/test/busyTimesWording.test.ts`) | Settings, `client/src/screens/Settings.tsx:218` → `client/src/components/CalendarLinks.tsx:56`, `:61`; `client/src/busyTimes.ts:6`, `:19` (only the choice of source is kept on the device); `client/src/i18n.tsx:380`, `:392`, `:1542`, `:1554`; `docs/ANDROID_APP.md:70`, `:100` |
| Campus map: each class's building, Hua Mak and Bang Na, walking directions from Google Maps with one tap | screen `map`, `client/src/screens/CampusMap.tsx:241`; a class's room, `client/src/components/ClassRows.tsx:20` (`RoomLink`); `client/src/i18n.tsx:325-326`, `:1487`; `CLAUDE.md:140`, `:142-143`; `docs/ANDROID_APP.md:42` |
| Notes: type, speak or handwrite, add photos, search | screen `notes`, `client/src/components/NoteInputBar.tsx:195-199` (Speak, Pen), `:226-227` (camera, gallery); search `client/src/screens/Notes.tsx:211`; `client/src/i18n.tsx:969-972`, `:2119-2122`; `docs/ANDROID_APP.md:71-72` |
| AI is your choice: nothing is sent until she says yes | `client/src/components/AiConsent.tsx` (the AI notice, version 2), enforced on the server at every AI call (`server/src/aiConsent.ts`, `server/test/aiConsent.test.ts`, `server/test/aiGateway.test.ts`); privacy policy section 4 |
| AI writes quizzes from your notes or documents | screen `quiz`, `client/src/screens/Quiz.tsx:209` (from documents), `:240` (from a note); `server/src/quiz.ts:90`, `:158` |
| The answer stays hidden until you give your own | `server/src/quiz.ts:290` ("Reveals the model answer only after submitting"); `client/src/screens/Quiz.tsx:463-464`; `CLAUDE.md:22` |
| What you get wrong comes back as flashcards | `server/src/quiz.ts:331-332`; `client/src/screens/Quiz.tsx:479`; screen `review` |
| From 21 days before each exam, a mock exam made from your quiz questions | screen `mock`, `client/src/screens/Mock.tsx:393-395`; `server/src/mock.ts:12-16` (the window), `:89-101` (her own question bank); `client/src/i18n.tsx:608`, `:611`, `:1768`, `:1771` ("Take a quiz on this course first") |
| Progress shows your weak topics | screen `stats`, `client/src/screens/Progress.tsx:1-8`, `:105`; `client/src/i18n.tsx:834` |
| Enter grades to see your cumulative GPA | screen `planner`, `client/src/screens/Planner.tsx:87`; `client/src/i18n.tsx:754`, `:1913` |
| To-dos show on the Today page and in the calendar | `client/src/screens/Today.tsx:17-38`; `client/src/components/Calendar.tsx:34`; screen `reminders`; `CLAUDE.md:113` |
| Thai or English | `client/src/App.tsx:337` (`LanguageToggle`); `CLAUDE.md:34-35` |
| Sign in with Google or Apple, no new password; one account in the app and on the website | Google: `client/src/screens/Login.tsx` (the Google button); Apple (store launch): `client/src/components/AppleSignInButton.tsx` under the Google button, in the Android app through the same Custom Tab as Google (`client/src/appleSignIn.ts`, `appleMode`; `docs/ANDROID_APP.md`, "Signing in with Apple"), shown only while the server has Apple's web sign-in on. Every sign-in ends in the same account lookup (`signIn` in `server/src/auth.ts`). |
| AI can be wrong; the Ramkhamhaeng textbook comes first | `client/src/screens/Quiz.tsx:338`; `client/src/i18n.tsx:939`, `:2090`; `CLAUDE.md:25` |
| Independent, not affiliated with Ramkhamhaeng University, not made or endorsed by it; "unofficial" | Owner's decision 15; `legal.independent` in `client/src/i18n.tsx` (front page footer, `client/src/legal/*.md`) on the `privacy` branch; the support page's own sentence (`client/src/support/support.*.md`, store launch). |
| Release notes: works like termtrail.com | `docs/ANDROID_APP.md:40` |
| Release notes: Google sign-in in a browser tab; only invited accounts | `docs/ANDROID_APP.md:69`, `:79`, `:94-96`; `client/src/i18n.tsx:115`, `:1278` |
| Release notes: busy times in Settings, under Calendars | `client/src/screens/Settings.tsx:218`; `docs/ANDROID_APP.md:100`; `client/src/i18n.tsx:396`, `:401`, `:1558`, `:1563` |
| Release notes: Speak uses Android's speech recognition, which may send the voice to Google | `docs/ANDROID_APP.md:72` |
| Release notes: no notifications while the app is closed; Chrome can | `docs/ANDROID_APP.md:62`; `client/src/i18n.tsx:311`, `:1473` |
| Release notes: no saving a note as a text file, no printing; both work in Chrome | `docs/ANDROID_APP.md:53-55`; `native/android/app/src/main/res/values/strings.xml:10` |
| Category: Education | Google's [categories](https://support.google.com/googleplay/android-developer/answer/9859673) |
