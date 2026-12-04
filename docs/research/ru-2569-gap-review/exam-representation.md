# Exams without confirmed dates

This is a proposed app change, not implemented in this research pass.

| Official status | English display | Thai display | Central 2/2569 count |
|---|---|---|---:|
| scheduled | Exam scheduled | กำหนดวันสอบแล้ว | 1,303 |
| faculty_arranged | Faculty-arranged · date to confirm | คณะจัดสอบเอง · ต้องยืนยันวันสอบ | 1,458 |
| not_listed | Exam details not listed | ไม่พบรายละเอียดการสอบ | 1 |
| none_confirmed | No exam required | ไม่มีการสอบ | 0 confirmed |

ACC3255 has a blank exam field. Its internship title and zero credits do not establish that no assessment exists. It belongs in `not_listed` until an explicit source resolves it.

Keep official status, date source, date and time independently. A student's recorded date supplements their personal schedule without rewriting the official status. A confirmed absence of an exam requires affirmative evidence. A known day without a known time requires a time-to-confirm label and potential-clash handling.

Show undated exams in a “Dates to confirm / วันสอบที่ต้องยืนยัน” list for the student's selected courses, outside the calendar day grid. Offer “Record exam date / บันทึกวันสอบ” and retain the university's raw note and source. The calendar can show a compact unresolved count; it should not invent dates. Clash wording should say “No clashes among known dates · N dates to confirm.” Courses awaiting an exam date should remain visible to the study planner as unscheduled work.

The current app already lists faculty-arranged exams and supports personal exam dates, but it omits unclassified blank records, restricts personal-date entry to faculty-arranged records, and treats no date plus no note as `noFinal` in `client/src/termFit.ts`. Its clash summary can sound complete when dates are unresolved, and its term preview does not consistently use personal dates.

Implementation locations: `server/src/termSchedule.ts`, `termExams.ts`, `myExams.ts`, `studyplan.ts`, `api.ts`; `client/src/termFit.ts`, `screens/Exams.tsx`, `components/TermPreview.tsx`, `components/TermCourses.tsx`, and bilingual labels.

Before regional import, use campus + term + course + exam sitting (regular/resit) as the official record's scope. Exam center is a venue choice; e-Testing bookings are distinct events. Central A/B times are 09:30–12:00 and 14:00–16:30; regional A/B times are 09:00–11:30 and 13:00–15:30. Current term/course-only keys are insufficient for both campuses.
