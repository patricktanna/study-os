# Central offering cleanup and exam-status staging

These files are review data. They do not update the app or a database.

- `central-offerings-staged.csv` preserves every original column and adds original, proposed and staged English names, review status, confidence and source page.
- `offering-name-audit.csv` records all 2,762 rows, including unchanged rows.
- `offering-name-review-queue.csv` contains 77 rows that need review. Their staged names remain the original values.
- `central-exam-statuses.csv` distinguishes 1,303 scheduled, 1,458 faculty-arranged and one not-listed exam (ACC3255). No missing date is classified as no exam.
- `coordinate-parsed-mr30.json` is the page/column-aware extraction snapshot used for this audit.

750 structural title cleanups are staged. The cleanup separates class labels and code-only former-code prefixes; it preserves genuine title numerals and words such as LABORATORY. The original PDF was fetched from the registrar on 2026-12-04 and its SHA-256 exactly matched both the archive and migration 032: `f2172de54b8c5c7e144e192458ec0a780e2f73a41c87ffa0b0545c920dc124dd`.

Fifteen explicit PR/CR notes were extracted as raw notes, without inferring prerequisite rules. Seven associated title separations are accepted structural cleanups; eight remain within manual-review rows. A proposed title may equal the original even when another extraction discrepancy makes that row worth reviewing, so counts of changed titles and review rows are not interchangeable.

Source: http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf

## Confidence

- `high`: a structural separation supported by PDF columns and comparison with the incoming value. This does not certify that the university's spelling is correct.
- `medium`: a proposed recovery, truncation repair or suspicious source character requiring review.
- `inherited_source`: unchanged; not a claim that the record received independent verification.

Original and proposed values, source URL/page/hash, raw name lines, extracted former codes and review reasons remain in the audit. Do not use an unreviewed proposal as an automatic overwrite.

## Rebuild

With the original ZIP extracted to a folder whose children are `ส่วนกลาง` and `ส่วนภูมิภาค`:

```sh
python3 build_audit.py --source-root /path/to/extracted-folder --output-dir /path/to/output --parsed-json coordinate-parsed-mr30.json
```

The extraction snapshot was produced by the project's `readMr30` function in `scripts/lib/mr30.mjs`, reading the original PDF. The supplied names are flattened separately from class labels, former codes and notes; the remaining unsupported differences stay in the review queue.
