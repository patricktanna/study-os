# StudyOS materials: reconciliation review

Reviewed 4 December 2026. This package contains staged corrections, example curriculum tables, source evidence and review queues. Application code, migrations and databases have not been changed.

## Results

| Area | Result | Remaining work |
|---|---|---|
| Blank credits | 98 of 99 recovered and verified against credit-column coordinates in the original official 2569 PDFs | GAS2701 is genuinely blank in the current PDF. Older sources suggest 2 credits; that remains unapproved. |
| Missing Thai names | 124 of 705 staged with high-confidence exact-code evidence; 28 further candidates retained | 553 still have no defensible candidate. Candidates and unresolved entries remain in the manual queue. Historical names retain their source year and the current offering's cohort conditions. |
| Central offering parsing | 750 structural English-name cleanups staged across the 2,762 offerings | 77 rows need PDF-row or source-title review. Their original staged names are retained. |
| Curriculum tables | Central HRD requirements and a complete regional Law example constructed and checked | Broader conversion still needs program/track identification, version/cohort rules, and resolution of interleaved PDF columns. |
| Regional information | e-Testing, summer-term availability/dates, and the actual 2/2569 lecture timetable sources reconciled | Full image-table transcription, current amendments and summer course-specific offerings still need incorporation. |

## Curriculum tables can be built

The nine central text files contain 449 pages and 74 candidate first-year plan-start pages. That is not a verified count of distinct programs: tracks and options can share or repeat plan pages.

The two constructed examples demonstrate the required structure:

- **Central Human Resource Development:** 126 credits; 20 mandatory major courses; 15 elective options from which students choose four; general-education choice groups; 18 minor credits and 6 free-elective credits. Recommended semester assignments that are ambiguous in the flattened text remain unresolved.
- **Regional Law:** 54 named courses and two free-elective slots, totaling 140 credits over eight semesters. Course credits, semester totals and exam slots match the supplied regional catalog and exam schedule. Entry-cohort applicability still needs confirmation.

Do not flatten choice groups into compulsory courses, treat recommended order as prerequisites, or turn free-elective slots into invented course codes. The current application models also need minor requirements and program/version-scoped choices before the broader curricula can be incorporated reliably.

See `curriculum/` for row-level examples, source excerpts, validation results and review reasons. These are internal consistency checks on the supplied material, not a claim that every original curriculum page has received visual verification.

## Exams with no dates

The staged central exam records distinguish:

| Status | Count | Meaning |
|---|---:|---|
| scheduled | 1,303 | Official date and period are provided |
| faculty_arranged | 1,458 | The faculty arranges the exam; date still needs confirmation |
| not_listed | 1 | ACC3255 has no published exam detail |
| none_confirmed | 0 | Only appropriate when an explicit source confirms no exam |

Display undated records in a **Dates to confirm / วันสอบที่ต้องยืนยัน** section, outside the calendar day grid. Allow students to record their own dates while keeping personal and official sources distinct. Clash checks should qualify their conclusion: “No clashes among known dates · N dates to confirm.” Undated courses should remain visible as work awaiting a scheduling date.

The current app already has useful support for faculty-arranged exams and personal dates. It still treats a blank date plus a blank note as `noFinal` in its term preview and omits that unknown record from the Exams list. See `exam-representation.md` for the concrete model and affected files. No app change is included here.

## Regional findings

- **e-Testing is available to regional students in 2/2569.** The current EASI source agrees with the project's recorded registration window, five regional centers and 22 regional exam dates. Regional dates begin 9 January 2027, before Hua Mak's 12 January opening. The current page does not independently re-establish the complete course list or Hua Mak blackout dates shown in earlier source images.
- **A regional summer/2569 term is officially scheduled.** Internet/app registration is 26–31 March 2027; broadcast teaching is 27 April–25 May; finals are 29–30 May and 5–6 June. Summer course offerings and individual exam assignments still need their term-specific documents.
- **Both 2/2569 lecture timetables have been retrieved:** the two-page weekday schedule and seven-page weekend summary schedule. They are image-only PDFs, so full row extraction requires OCR or manual transcription followed by grid validation. Nine sample rows were visually checked; this is not a completed full-timetable conversion.
- **Instructor amendments are present:** eight weekday courses and weekend POL3302. Their source documents and effective dates are recorded; instructor names still need checked transcription.
- **A mislabeled supplement is excluded.** Although the linking page calls it 2/2569, the actual PDF covers 1/2569 and October 2026. It must not enter the current-term schedule.

Primary sources:

- [EASI current e-Testing news](https://sites.google.com/rumail.ru.ac.th/easi/ขาวประชาสมพนธ-e-testing)
- [Official regional summer calendar](https://ram.ru.ac.th/calendar/?campus=campus&semester=campus_40)
- [Official regional lecture timetable page](https://sites.google.com/rumail.ru.ac.th/ramkhamhaengamnatcharoen/สารสนเทศนกศกษา/ตารางบรรยายสรป-22569)

The detailed source manifest, actual PDF hashes, sample timetable rows and unresolved items are in `regional/`.

## Parsing cleanup and confidence

Every proposed correction keeps the original value, proposed value, source, page/evidence, confidence and review reason. Credit verification and title verification are separate: a confirmed credit does not validate a questionable title.

The central name cleanup separates lecture/lab labels and code-only former-code prefixes using PDF columns, retaining genuine title numbers and words such as LABORATORY. The newly fetched official PDF matches the archive and existing application source by SHA-256. Fifteen explicit PR/CR notes were extracted as notes; seven associated title separations were accepted and eight remain under review. Their prerequisite meaning was not inferred.

The 77 parsing review records preserve truncation/recovery differences and source-character problems. Source spelling errors, substantive title differences and uncertain Thai tone marks are not silently corrected. The 124 staged Thai names require exact primary-course-code evidence, compatible English context and credits; no replacement-code or translation guesses were accepted.

All 1,535 original catalog warnings are retained in `catalogue-original-review-flags.csv`. Of the 343 English-name discrepancies, 54 are resolved by accepted structural cleanup plus case/whitespace normalization. The remaining 289 discrepancies and 1,192 single-source flags remain tracked. These flags overlap other review queues and do not invalidate independently verified fields on the same course.

`manual-review.csv` consolidates 2,172 issue records, not 2,172 distinct courses. It includes field-level metadata issues, the original catalog flags, curriculum ambiguities and regional status records (including resolved exclusions). The detailed files retain the complete evidence.

## Files and validation

- `credits/credit-audit.csv`: every one of the 99 missing-credit records; 98 verified, one unresolved.
- `names/name-audit.csv`: every one of the 705 missing-name records; 124 staged, 28 candidates, 553 unresolved.
- `parsing/central-offerings-staged.csv`: original offering columns plus original/proposed/staged English names and flags.
- `parsing/central-exam-statuses.csv`: all 2,762 central exam states.
- `curriculum/`: the two structured curriculum examples and validations.
- `regional/`: reconciled source facts, samples and manual work.
- `manual-review.csv`: consolidated review queue.
- `archive-manifest.json`: original ZIP identity and SHA-256.

Checks cover unique codes, complete coverage of the identified gaps, credit-column matches, exam-status totals, curriculum credit totals and preservation of unapproved values. Application build/tests were not run because application code was not changed.

The build scripts accept explicit input folders. The original ZIP remains the source package; source PDFs can be downloaded from the manifests for reruns. Large original PDFs are not duplicated here. Some evidence paths record the temporary extraction snapshot; the original filenames, page references, hashes and URLs identify those sources independently.
