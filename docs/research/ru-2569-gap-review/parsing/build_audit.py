"""Prepare reviewable name cleanup; never write to the application database."""
from pathlib import Path
import csv
import json
import re
import hashlib
import argparse
from collections import Counter

args_parser = argparse.ArgumentParser(description=__doc__)
args_parser.add_argument('--source-root', type=Path, required=True, help='Extracted folder containing ส่วนกลาง and ส่วนภูมิภาค')
args_parser.add_argument('--output-dir', type=Path, default=Path(__file__).parent)
args_parser.add_argument('--parsed-json', type=Path, help='Column-aware output of scripts/lib/mr30.mjs')
args = args_parser.parse_args()
ROOT = args.source_root
OUT = args.output_dir
OUT.mkdir(parents=True, exist_ok=True)
SOURCE = ROOT / 'ส่วนกลาง/3 ภาค 2-2569 (มร.30 และตารางสอบ)'
PDF_URL = 'http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf'
parsed_path = args.parsed_json or (OUT / 'coordinate-parsed-mr30.json')
parsed = {r['code']: r for r in json.loads(parsed_path.read_text())}
original = list(csv.DictReader((SOURCE / 'วิชาที่เปิดสอน-ภาค2-2569.csv').open(encoding='utf-8-sig', newline='')))
pdf_hash = hashlib.sha256((SOURCE / 'มร30-ภาค2-2569.pdf').read_bytes()).hexdigest()

def metadata_normalized(s):
    # Only used to classify a change after comparison with independent column-aware extraction.
    # LABORATORY and title numerals are deliberately untouched.
    s = re.sub(r'\b(?:LEC\.|LAB\.|SEC\.?\s*\d+)', ' ', s)
    s = re.sub(r'\(\s*(?:[A-Z]{2,4}\s*\d{3,4}\s*[,/]?\s*)+\)', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()

def split_requisite(title):
    m = re.search(r'\s+PR\s*/\s*CR\s*:', title)
    return (title[:m.start()].strip(), title[m.start():].strip()) if m else (title, '')

audit, candidates, reviews, exams = [], [], [], []
for raw in original:
    code = raw['รหัสวิชา']
    p = parsed[code]
    before = raw['ชื่อวิชา (อังกฤษ ตาม มร.30)']
    coordinate_title = p['name_en']
    former_codes = [p['old_code']] if p.get('old_code') else []
    # A few courses print several adjacent former-code groups, not one.
    # Only consume groups entirely made of code tokens; never strip ordinary title parentheses.
    while True:
        prefix = re.match(r'^\(\s*((?:[A-Z]{2,4}\s*\d{3,4}\s*[,/]?\s*)+)\)\s*', coordinate_title)
        if not prefix:
            break
        former_codes.append(prefix.group(1).strip())
        coordinate_title = coordinate_title[prefix.end():]
    after, requisite = split_requisite(coordinate_title)
    reasons = []
    operations = []
    if before != coordinate_title:
        if metadata_normalized(before) == metadata_normalized(coordinate_title):
            operations.append('separate_class_labels_and_former_codes_using_PDF_columns')
        else:
            operations.append('proposed_column_aware_title_recovery')
            reasons.append('Title differs beyond recognized metadata; verify full row on original PDF.')
    if requisite:
        operations.append('separate_explicit_PR_CR_note_preserving_original')
    if re.search(r'[\[\]\ufffd\ue000-\uf8ff]', after):
        reasons.append('Suspicious character in source title; do not silently spell-correct.')
    if re.search(r'[\u0e00-\u0e7f]', after):
        reasons.append('Mixed Thai/English source title needs inspection.')
    needs_review = bool(reasons)
    changed = before != after
    confidence = 'medium' if needs_review else 'high' if changed else 'inherited_source'
    status = 'manual_review' if needs_review else 'verified_structural_cleanup' if changed else 'unchanged'
    row = dict(course_code=code, field='name_en', original_value=before, proposed_value=after,
               staged_value=before if needs_review else after, change_type='; '.join(operations),
               confidence=confidence, review_required=needs_review, review_status=status,
               review_reason=' '.join(reasons), source_url=PDF_URL, source_page=p['page'],
               source_sha256=pdf_hash, raw_name_lines=' | '.join(p['name']),
               extracted_old_code=' | '.join(former_codes), separated_requisite_note=requisite,
               reviewed_at='2026-12-04', source_spelling_policy='preserve unless independently verified')
    audit.append(row)
    if needs_review: reviews.append(row)
    candidate = dict(raw)
    candidate.update(name_en_original=before, name_en_proposed=after,
                     name_en_staged=before if needs_review else after,
                     name_review_status=status, name_confidence=confidence,
                     separated_requisite_note=requisite,
                     source_pdf_page=p['page'])
    candidates.append(candidate)
    ex = p.get('exam') or {}
    exam_status = 'scheduled' if ex.get('date') else 'faculty_arranged' if ex.get('note') == 'คณะจัดสอบเอง' else 'not_listed'
    exams.append(dict(campus='central', term='2/2569', sitting='regular', course_code=code,
                      official_status=exam_status, official_date=ex.get('date') or '',
                      official_slot=ex.get('slot') or '', raw_source_note=ex.get('note') or '',
                      source_url=PDF_URL, source_page=p['page']))

def save(name, rows):
    with (OUT / name).open('w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)

save('offering-name-audit.csv', audit)
save('offering-name-review-queue.csv', reviews)
save('central-offerings-staged.csv', candidates)
save('central-exam-statuses.csv', exams)
stats = dict(total_offerings=len(audit), candidate_changes=sum(r['original_value'] != r['proposed_value'] for r in audit),
             verified_structural_cleanups=sum(r['review_status'] == 'verified_structural_cleanup' for r in audit),
             manual_review_rows=len(reviews), explicit_PR_CR_notes_separated=sum(bool(r['separated_requisite_note']) for r in audit),
             PR_CR_title_separations_accepted=sum(bool(r['separated_requisite_note']) and not r['review_required'] for r in audit),
             PR_CR_title_separations_pending=sum(bool(r['separated_requisite_note']) and r['review_required'] for r in audit),
             exam_statuses=dict(Counter(r['official_status'] for r in exams)), source_pdf_sha256=pdf_hash)
assert len(audit) == len({r['course_code'] for r in audit}) == 2762
assert sum(stats['exam_statuses'].values()) == 2762
assert all(r['staged_value'] == r['original_value'] for r in reviews)
assert all(r['official_date'] == '' for r in exams if r['official_status'] != 'scheduled')
(OUT / 'summary.json').write_text(json.dumps(stats, indent=2) + '\n')
print(json.dumps(stats, indent=2))
