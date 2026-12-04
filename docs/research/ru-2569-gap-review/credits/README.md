# Missing-credit reconciliation, 4 December 2026

All 99 rows that lacked credits in the supplied consolidated course CSV have an audit record in `credit-audit.csv` and `credit-audit.json`. These files are proposals, not app changes.

- **98 credits recovered explicitly from the supplied 2569 curriculum text and verified against the right-side credit columns of the original official 2569 PDFs.** Most were omitted because the course title already ended in a sequence number, followed by a distinct credit value. Examples: ARA3103 ends `Translation: Arabic - Thai 1 3`; EDU4411 ends `Teaching Practicum 1 6`.
- Five original faculty PDFs were downloaded from their university URLs. Each audit row records the source SHA-256, exact page, and course/credit bounding boxes. `pdf-coordinate-check.json` retains the full verification evidence; `source-manifest.json` records URL, hash, byte count and page count. Source binaries are not required in the final research package.
- **16 Education-course credits were additionally corroborated in retrieved web text of the official 2569 Education guide v2.** These are all included within the 98 original-PDF verifications, not extra rows or independent publications.
- **1 credit remains unapproved: GAS2701.** The 2569 Education table really omits its credit, in supplied text, web text, the original PDF credit column, and a visually inspected rendering. Older official 2556/2560 guides state 2 credits for the matching football course. The audit retains 2 only as an unapproved candidate and leaves `proposed_credit` empty.
- Recovered credit distribution: 85 courses at 3 credits; eight teaching-practicum courses at 6; four sports courses at 2; ENV4717 at 1.

## Parsing and title review

Four records contain credit digits in their titles: CTH4116, ENV3812, HIT3501, and the English title of HIS3306. Proposed clean values remove the credit suffix; genuine course sequence numbers are retained. The Thai HIS3306 title's `13` is a century, not a credit artifact.

EDU4705 `Teching Practicum 1` is proposed as `Teaching Practicum 1`, supported by the same-year official degree-plan row.

Four title records retain manual-review flags independently of their resolved credit:

- LAW3171: source pages conflict between `Moot Court 2` and `Moot Court 1`; Thai `ศาสจำลอง` may itself be a source typo. Not silently repaired.
- ECO4328/ECO4329: source spelling `Monetry` retained pending confirmation.
- ENV3812: source spelling `Enviroment` retained pending confirmation, separately from the clear trailing-credit cleanup.

Thus `credit-and-title-manual-review.csv` has five records: one credit issue plus four title issues. Credit confidence and title confidence are intentionally independent. Every one of the 98 accepted proposed credit values is now corroborated against the original official PDF.

## Reproducing the audit

Requires Python and PyMuPDF (`fitz`). Supply paths explicitly:

```sh
python3 build_audit.py --source-root '<extracted ส่วนกลาง directory>' --pdf-dir '<original PDF directory>' --output-dir '<audit output directory>'
```

The PDF directory must contain `humanities-2569.pdf`, `education-2569.pdf`, `economics-2569.pdf`, `science-2569.pdf`, and `law-2569.pdf` from the URLs below. The verifier is scoped to these full-width source tables, uses their separate credit columns, checks every occurrence cited by the supplied text, and fails closed if a recovered credit differs or its column cannot be identified. It is not a generic PDF parser.

## Official source URLs

- Current 2569 faculty index: https://www.ru.ac.th/th/articleStudyplan/index?qa=21
- Education v2: https://www.ru.ac.th/th/Center_study_plan/21/1774407882_07_69_v2.pdf
- Humanities: https://www.ru.ac.th/th/Center_study_plan/21/06_69.pdf
- Economics: https://www.ru.ac.th/th/Center_study_plan/21/10_69.pdf
- Science: https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf
- Law: https://www.ru.ac.th/th/Center_study_plan/21/04_69.pdf
- Older GAS2701 support (2556): https://www.ru.ac.th/th/Center_study_plan/8/1382583387_04_BEd.pdf#page=61
- Older GAS2701 support (2560): https://www.ru.ac.th/th/Center_study_plan/12/1489635310_10_%E0%B8%84%E0%B8%93%E0%B8%B0%E0%B8%AA%E0%B8%B7%E0%B9%88%E0%B8%AD%E0%B8%AA%E0%B8%B2%E0%B8%A3%E0%B8%A1%E0%B8%A7%E0%B8%A5%E0%B8%8A%E0%B8%99_60.pdf#page=4

Do not use the missing-credit import as an automatic name overwrite. The per-field credit and title review flags are intentionally separate.
