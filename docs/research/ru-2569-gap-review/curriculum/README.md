# Curriculum text feasibility review

This is a read-only feasibility audit with example tables. These files are NOT app imports and have not changed app data.

## Answer

The supplied texts can support structured degree-requirement tables and many semester-plan rows. They contain 449 central-faculty text pages and 74 pages beginning first-year plans across 9 faculties. Those 74 starts are not a verified number of programs: tracks/options may be separate plans, and some plans continue onto subsequent pages.

A generic sequential-text parser is not sufficient. PDF columns sometimes interleave; course codes can become detached from the correct course name. Preserve uncertain fields until the original page layout is checked.

## Constructed examples and checks

- `central-hrd-requirements-example.json`: Human Resource Development, 126 credits. General education 30, required major 60 (20 courses), major elective 12 (choose 4 of 15), minor 18, free 6. General education is two fixed courses plus eight 3-credit choice groups. All 35 specialized-course credit values match the supplied faculty catalog. Semester assignments have not been guessed from the mixed-column plan.
- `regional-law-plan-example.csv`: 54 named courses (134 credits) and two free-elective slots (6 credits). Total 140. Eight semester totals 17, 20, 19, 18, 17, 18, 15, 16 match the printed plan. All 54 codes/credits match the supplied regional course catalog and all 54 exam-slot codes match semester 2 finals. Four named major-elective courses are recommended selections; keep them distinct from mandatory courses.
- `regional-law-plan-validation.json`: validation counts, source page, free-elective exclusions. Law entry-cohort applicability is unverified; do not apply Management's cohort threshold to Law.
- `manual-review-examples.json`: exact raw text and page references for detached RAM1203 course code, interleaved HRD semesters, and the Law cohort gap.
- `central-text-inventory.json`: all nine faculties and detected plan-start page numbers.

These are internal consistency checks of supplied source files, not independent visual verification of original PDFs.

## Suggested structured representation

Keep curriculum version, campus, applicable entry cohorts and program/track separate. Use distinct records for degree-credit requirements, nested choice groups, allowed group members, fixed course placements, elective/minor slots, prerequisites/co-requisites, exclusions and non-course conditions. A year/semester recommendation is not a prerequisite. An old code in parentheses is not a prerequisite.

For each field, preserve: original value/raw excerpt, normalized value, source file/hash/URL if found, PDF page and printed page, extraction/normalization action, verification evidence, confidence, review status and review reason. Examples label structural certainty separately from source-faithful but not independently corrected course names. Do not silently repair source spelling, fabricate a course for an elective placeholder, or infer missing credits from a degree total.

Validation should require category totals to equal degree totals; required courses to equal required credit totals; choice pools to offer at least their required credits; recommended semester totals to match printed totals; course codes to exist in the relevant catalog; repeated courses to be explained; and campus/cohort rules to agree. Flag remaining contradictions for manual review.

## Existing-code fit

`scripts/import-ru-curriculum.mjs` is specific to the ten Business Administration programs and uses PDF coordinates to preserve columns. Its validation approach is useful, but its hardcoded pages, section matching and handling of 3-credit elective slots must not be applied wholesale to the other faculties.

`program_courses` currently allows GE/CORE/MAJOR_REQ/MAJOR_ELEC/FREE but not MINOR. `program_plan_slots` allows MAJOR_ELEC/FREE only. `courses.choose_group` is global and singular; expanded curricula need program/version-specific choice groups and membership. Existing models do not yet capture all requirements illustrated by Human Resource Development.

## Reproduce the review artifacts

Use Python 3 and the extracted archive; no third-party modules are required. The source root is the directory containing `ส่วนกลาง` and `ส่วนภูมิภาค`.

```sh
python3 build_examples.py \
  --source-root '/path/to/ข้อมูลราม-ส่วนกลางและภูมิภาค' \
  --output-dir '/path/to/review-output'
```

Both options also have session-specific `/tmp` defaults, but use explicit paths for future runs. The output directory is created if needed. The script writes six generated JSON/CSV files; this README and the builder itself are not copied into the chosen output directory. Structural assertions fail rather than infer an unsupported value when source contents change.
