# Remaining eight RU programmes: official-source follow-up

Checked 4 December 2026. This follows the 59-programme audit and the 41-programme release in migration 071. Existing ZIP extracts, downloaded PDFs and earlier internet findings were cross-checked against official department curricula and current registrar publications. Original pages were inspected where columns or cohort wording mattered.

Six more programmes have verified completion paths. Agriculture currently includes Plant Production and Pest Management. Two whole programmes and Agriculture's Animal Production track remain held. Source conflicts are never turned into student-confirmed waivers.

| Programme | Release decision | What changed / remains limited |
|---|---|---|
| Japanese | Add | The faculty-linked full 2565 curriculum prints two separate 3-credit elective rows, resolving the handbook's single erroneous cell. Required 51 + elective 27 major credits are retained. |
| Economics | Add all 6 tracks | Full degree paths with an external minor or additional Economics are supported. Optional ECO4331 remains unavailable: its ACC1130 prerequisite is restricted to older cohorts, and one-way credit transfer does not prove reverse prerequisite equivalence. |
| Mathematics | Add all 3 tracks | Current registrar and dedicated prerequisite table confirm MTH3610 requires MTH2206. Corrected both global rules and the existing Mathematics minor. Optional MTH3506 and MTH4607 remain unavailable because published rules conflict. |
| Sport Science | Add both tracks | Official 1/2569 registrar verifies GAS2701 as 2 credits and instructor consultation. GAS2621 corrected to 2 credits. Optional SRM2306, GAS2702 and GAS3602 remain unavailable because their credits/prerequisites conflict or cannot be resolved. |
| Agricultural Technology | Add Plant/Pest tracks | Current requirements and registrar corroborate ATM4909 despite the sample plan typo. Project/practicum choices, allowed elective families, paired placements, consultation and the 80-credit condition for the free-elective apprenticeship route are enforced. Animal Production remains held over mandatory ATH4201. |
| Physics | Add | Department-approved 2565 curriculum and historic cohort restrictions explain the introductory laboratory codes. Plan lectures before labs to satisfy the stricter current registration timing. The full curriculum explicitly maps PHY4508 to PHY3508 and gives PHY4900's current prerequisite. Unresolved/restricted optional courses remain unavailable. |
| Psychology | Hold both tracks | Counselling: compulsory PSY4299 names PSY4298 in current registration, while the current degree guide specifies different requirements and omits PSY4298. Industrial: internship requires 3 from an unidentified 7-course elective subset, but the current pool has 10. |
| Food Technology | Hold | Compulsory FDT4905 still requires FDT3302 in the current registrar, handbook and department plan. The registrar restricts FDT3302 to older entrants and separately lists FDT3308 for 65+. No official substitution/waiver was found. |

## Remaining clarification needed

- **Psychology:** current-cohort PSY4299 prerequisite statement; exact seven eligible Industrial internship electives.
- **Food Technology:** current-cohort FDT4905 prerequisite correction or an explicit FDT3302/FDT3308 substitution statement.
- **Agriculture, Animal Production:** department 2565 description and 2569 guide require ATH2203 + ATS2301 for ATH4201, while current registration requires ATH2203 + ATS3101. The newly found department document strengthens the current-curriculum evidence but does not resolve the registrar conflict.
- **Optional course restrictions:** see the individual manifests and on-screen programme notes. A blocked optional course does not prevent a verified complete path using other allowed choices.

No student data, signed-in university content or private lecture material was used. No faculty was contacted. Historical course labels are not treated as automatic transfer credit. The Physics old/new mapping is used only where the official current curriculum explicitly publishes it.

## Sources and reproducibility

- [Japanese and Economics evidence](humanities-economics.json), including the newly found [official Humanities curriculum index](http://www.human.ru.ac.th/about/student-info/curri1/major65).
- [Education evidence](education.json): current guide and official 1/2569 + 2/2569 registrar pages.
- [Mathematics and Physics evidence](science-maths-physics.json), plus [introductory lab resolution](physics-lab-resolution.json). The [department's full Physics 2565 curriculum](http://www.physics.sci.ru.ac.th/files/0619202208262762aeddb34876b.pdf) provides the decisive current course descriptions.
- [Agriculture and Food evidence](agriculture-food.json), [independent Agriculture review](agriculture-independent-review.json), [Animal Production follow-up](animal-followup.json), and the Food department's [own 2565 prerequisite table](http://www.foodtech.sci.ru.ac.th/images/document1/Outline65.pdf#page=6).
- Original page images, extracted excerpts and SHA256 hashes are retained beside these manifests.

The four `remaining-*-build.py` scripts produce isolated public data bundles. `build-remaining-import.py` generates additive migration 072. Deployed 070/071 remain unchanged. `load-bundles.ts` applies the same course and prerequisite corrections for source-based checks. The import retains all original 41 programme definitions, existing ten Business degrees, and student records.

Planner changes also apply conditional rules only to the selected requirement branch, and remove redundant automatic electives only after rechecking completion and every later registration condition. Required preparation, student preferences and existing work remain intact.

## Validation

- Build and client/server typechecks passed.
- 1,305 tests passed across115 files, including071→072 preservation of populated student records and all original programme definitions.
- All73 published tracks produce complete plans; every scheduled prerequisite/co-requisite and term credit cap is checked.
- All50 minors complete without double counting.
- All six Agriculture track/route combinations pass: normal and major-apprenticeship routes take125 credits; the fixed free-apprenticeship route transparently needs an additional3-creditMTH1101 preparation course.
- Desktop and390px mobile checks cover programme/track choices, conditional approvals, choice switching, sources and overflow.
