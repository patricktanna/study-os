# Launch-day support report — 7 December 2026

## Changes

1. The actual route is `PUT /api/term-courses`. `validateRegistration` used to return the normal regular/summer credit cap as an ordinary blocking issue, and the route rejected every issue. Credit-cap issues now have `kind: credit_limit`; the route returns them as warnings after saving all selected courses. The picker displays selected credits and the server's regular/summer advisory limit before Save. This does not raise automatic planner caps, grant faculty approval, or remove other prerequisite/unknown-course checks. Tests cover 12 courses / 24 credits, supported and unsupported Law cohorts, regional Law, reload, repeat-save, editing back below the cap, unknown-course rejection and summer registration.
2. Google web sign-in had no embedded-browser detection. LINE and TikTok webviews now receive Thai/English external-browser instructions, a clean selectable site URL and a copy button. Known embedded Google sign-in links are withheld; Capacitor's existing system-authentication flow is unchanged. `?openExternalBrowser=1` also shows help without disabling Google in a regular browser. No user-agent spoofing or unsupported claim of forcing Safari/Chrome. Physical LINE/TikTok phone tests remain necessary.

3. The public support page now explains actual-registration warnings, regular versus retake exams, approved transfer-code recording and GPA, missing cohorts, embedded-browser sign-in, current free use and store availability in Thai and English.

## Support guidance

### Counselling Psychology

Confirmed in RU's Education guide as a Psychology major, not a fabricated new programme. The earlier readiness audit explicitly says counselling is ready; the Psychology programme was held because the industrial/organisational track's internship rule referred to three electives from an unidentified seven. The app contains Psychology course metadata and a Psychology minor, but no imported full Psychology degree definition. Do not suggest selecting the Psychology minor or a different programme to obtain a counselling graduation plan. Await the student's degree level, campus, exact major and entry year/term; import the appropriate degree version, keeping unrelated industrial internship ambiguity separate.

Sources: `docs/research/programme-readiness-2026-12-04/README.md`; https://www.ru.ac.th/th/Center_study_plan/21/1774407882_07_69_v2.pdf (Psychology requirements pp. 106–113, later plans/minor).

### Retake exams — important correction to the workaround

Do not mark a course passed before the student passes. However, choosing a course in the current-term picker currently loads its regular final examination, NOT the retake examination. `myExams.ts` supports `final`, `etesting`, `own` (faculty-arranged dates), with no retake cycle. Official final dates cannot be replaced using the faculty-arranged date editor.

For a retake-only registration, do not imply that selecting the course produces a correct retake timetable, countdown or reading plan. Ask the student to use RU's retake timetable and record a clearly named personal calendar event/reminder for that actual date. The picker is appropriate if they are registering for the regular course again, not as a substitute retake-exam record.

Proper retake support remains unimplemented: it needs a separate retake exam cycle, link to the original course/term, verified campus-specific dates, pending/passed/failed results, no duplicate earned credits, and correct study-plan/reminder/GPA handling. No delivery date is promised by this audit.

Official calendar: https://www.ru.ac.th/RuCalendar/site/ . It explicitly separates retake registration from ordinary term registration. No individual retake date was inferred here.

### Transfer credits

Temporary support guidance: add only courses that RU has already approved as equivalent, using the approved RU course code, as passed. Leave the grade blank when those credits are excluded from GPA. `courseHistory.ts` creates new historical passes with a NULL grade; `planner.ts` excludes NULL grades from GPA while degree allocation can count the course. It is not a dedicated transfer-credit model: block exemptions, category-level transfers, equivalences and cohort-specific rules cannot be inferred from arbitrary checked courses.

RU's regulations distinguish credit transferred from another institution (excluded from cumulative GPA) from other transfer situations. Do not tell every transfer student to copy original grades into the GPA calculator. Follow their official credit-transfer result, including any RU-internal grades that must be retained.

Official rule 8.6: https://cs-sci.ru.ac.th/wp-content/uploads/2024/11/การเทียบโอนหน่วยกิตของสาขาวิชาวิทยาการคอมพิวเตอร์.pdf .

### Free use

`AI_IS_FREE = true`; `/api/subscription` treats users as premium while this is true. The visible payment gate is disabled (`SubscriptionGate.tsx`). Support can say “ตอนนี้ Termtrail ใช้งานฟรีค่ะ”. Do not promise free forever or invent future paid-feature dates; future pricing is an owner decision, not established by dormant subscription code.

### Stores

Do not promise a release date or claim “under review” without refreshing the actual console status. The last saved audit had iOS Ready for Review, not submitted; Play app creation was blocked by identity verification. Those historical statuses are not a live console check. Safe wording: “จะแจ้งลิงก์ดาวน์โหลดเมื่อแอปพร้อมบนสโตร์ค่ะ ระหว่างนี้ใช้งานผ่าน termtrail.com ได้”.

### IDs 62–64

`entryYearChoices` currently offers the current academic year and four prior years: 2565–2569 for term 2/69; the API rejects older submitted entry years. These students must not choose 2565/2569 just to get through onboarding. Their older curriculum must be verified before presenting a graduation plan as applicable. Do not claim the current curriculum is an accurate substitute. Earlier-cohort onboarding and curriculum coverage remain a separate gap.

### Suggested reply once the cap fix is deployed

“แก้ไขปัญหาการบันทึกเกิน 22 หน่วยกิตแล้วค่ะ กรุณาโหลดหน้า Termtrail ใหม่ แล้วเลือกวิชาที่มหาวิทยาลัยรับลงทะเบียนไว้จริงให้ครบ ระบบจะแสดงคำเตือนแต่ยังบันทึกได้ ไม่ต้องตัดวิชาออกเพื่อให้เหลือ 22 หน่วยกิตค่ะ”

Use this reply only after the production deployment is confirmed. It addresses the cap failure; any separate prerequisite error still needs investigation with the actual course list.

## Checks

- New cap and browser tests, existing campus/prerequisite tests, and term-cap validation.
- Two heavy pre-existing planner integration cases initially hit their five-second timeout while ASR was running. Re-run with a 20-second test budget passed all seven tests without changing planner code.
- Client build and both workspace typechecks passed before integration with the latest production branch.
- Live auth config was read during this audit: signupsOpen, Apple native/web, reviewer access and AI reports are all true.
- Four transcription workers were not stopped or reconfigured.

### Release verification

The first deployment attempt automatically rolled back because one older regression expected over-limit saves to be rejected and the new sign-in input label was not using i18n. The regression now checks warnings and retained registrations while still checking invalid-save atomicity; all browser-help strings use the existing translation system. The four targeted test files pass all 21 tests, and support-page tests pass all 15 tests. The production deployment still runs the full test suite and health checks before switching the live build. Confirm the deployment log and live bundle before sending the student the fixed message.
