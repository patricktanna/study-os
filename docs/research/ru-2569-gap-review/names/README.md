# Thai course-name gap review — 4 December 2026

All **705** central 2/2569 offerings with an empty Thai name are represented in `name-audit.csv` and `name-audit.json`.

- **124** exact-code, source-backed Thai names are staged at high confidence.
- **28** have a candidate title but still require review.
- **553** have no defensible title from the sources reviewed and remain empty.
- `manual-review.csv` contains all **581** rows that still need work.
- Nothing was imported into the application or its database.

## What was checked

The downloaded official Business Administration 2564 and Law 2559 guides, the downloaded official 2569 Humanities, Education, Science, Economics and Law guides, and all nine supplied faculty text extracts were checked. The Law extraction contributed 73 high-confidence exact-code matches and seven review candidates, reviewed separately in `law-2559-candidates.json`.

High confidence normally requires a direct primary course-code row, a Thai title, a normalized English-title match to the current official offering, matching credits, and no conflicting Thai-title variants. The three CDM4501–4503 titles were recovered from explicit code/title/credit prose in the 2569 Mass Communication text. ACC1130 and ACC3255 were manually read in explicit code/title statements in the downloaded BBA2564 PDF.

The audit preserves each original blank, proposed title, staged title, raw source evidence, URL, PDF page, source year, confidence, review reason, and current offering cohort condition. Only high-confidence titles populate `name_th_staged`; candidates remain separate. Historical exact-code names do not establish current degree requirements, eligibility, or equivalence to newer codes.

## Parsing and review rules

- Legacy Thai font codes are mapped one-to-one to Unicode; whitespace is normalized.
- Existing source spellings such as ดิจิตัล are preserved. Possible source typos are not silently rewritten.
- A title's real sequence number must not be consumed as a credit. MTH1104 and SCI1002 retain their title's “2” and stay in review.
- Parenthesized acronyms such as `(HSK)` remain part of the Thai name; former-course codes are retained in source evidence rather than attached to the title.
- A similar English title or a code mentioned only in a prohibition/transfer list is not enough to infer a name or replacement-course mapping.
- English spelling differences, divergent Thai forms, incomplete source rows, and unresolved entries are all reviewable.

Representative review cases include BUS2101 (two Thai title forms), BAP4113/BAP4116 (singular/plural English differences), LOG4302/LOG4304 (English source/offering spelling differences), and the seven historical LAW matches with English context differences. The remaining 553 rows need additional official historical faculty guides or exact-code registrar/faculty records; they were not individually searched across every year.

ACC3255 is documented as `การฝึกหัดงานทางการบัญชี` / Accounting Internship in BBA2564 PDF page 35, with a requirement annotation saying it is compulsory but does not count for credits. Its current offering credit remains 0; the parenthesized `(3)` in that old guide is not used to overwrite it. This helps explain why an ordinary centrally scheduled exam date may not exist, but is not proof that no assessment is required.

## Reproduction

Requires Python and PyMuPDF. Extract the original ZIP and download the PDFs named in `source-manifest.json`. Large source PDFs are not duplicated in this package. The included `law-2559-candidates.json` preserves the separately reviewed historical LAW extraction.

```sh
python3 build_name_audit.py --source-root /path/to/extracted-folder --pdf-dir /path/to/pdfs --parsing-audit ../parsing/central-offerings-staged.csv --output-dir .
python3 finalize_name_audit.py --pdf-dir /path/to/pdfs --output-dir .
```

The source root contains `ส่วนกลาง` and `ส่วนภูมิภาค`. For a different output folder, copy `law-2559-candidates.json` there before finalizing. These scripts write staging outputs only.
