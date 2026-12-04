"""Preserve the source catalogue's review flags and record narrowly supported resolutions."""
from pathlib import Path
from collections import Counter
import argparse, csv, json, re

ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument('--source-root', type=Path, required=True)
ap.add_argument('--audit-root', type=Path, default=Path(__file__).parent)
args = ap.parse_args()
root = args.audit_root
source = args.source_root / 'ส่วนกลาง/1 รายวิชาแต่ละคณะ/รายวิชา-รวมทุกคณะ.csv'
rows = list(csv.DictReader(source.open(encoding='utf-8-sig', newline='')))
names = {r['course_code']: r for r in csv.DictReader((root/'parsing/offering-name-audit.csv').open(encoding='utf-8-sig', newline=''))}
credits = {r['course_code']: r for r in json.loads((root/'credits/credit-audit.json').read_text())}
normalize = lambda s: re.sub(r'\s+', ' ', s).strip().upper()
records = []
for r in rows:
    if r['สถานะ'] == 'ตรวจแล้ว':
        continue
    code = r['รหัสวิชา']
    n = names.get(code)
    c = credits.get(code)
    clear_match = (n and n['review_required'] == 'False' and normalize(n['staged_value']) == normalize(r['ชื่อวิชา (อังกฤษ)']))
    resolved = r['สถานะ'] == 'ดูหมายเหตุ' and clear_match
    reason = ('Original catalogue marked this course as single-source and not offered in 2/2569; '
              'retain provenance and separately verify titles/credits before global acceptance.') if r['สถานะ'] == 'ต้องตรวจกับ PDF' else (
              'English title discrepancy resolved by accepted structural cleanup, case and whitespace normalization only.' if resolved else
              'Catalogue and term English titles still differ, or proposed title recovery awaits PDF-row review; do not overwrite automatically.')
    records.append(dict(course_code=code, original_status=r['สถานะ'], original_name_th=r['ชื่อวิชา (ไทย)'],
                        original_name_en=r['ชื่อวิชา (อังกฤษ)'], original_credit=r['หน่วยกิต'],
                        proposed_credit=c['proposed_credit'] if c else '',
                        credit_evidence=c['external_verification'] if c else r['ที่มาของหน่วยกิต'],
                        offered_name_en_staged=n['staged_value'] if n else '',
                        review_status='resolved_structural_name_difference' if resolved else 'pending_reference_review',
                        review_required=not resolved, confidence='high' if resolved else 'medium',
                        reason=reason, original_note=r['หมายเหตุ'], faculty=r['พบในคณะ'],
                        source_catalogue=str(source.relative_to(args.source_root)),
                        source_url=c['source_url'] if c else n['source_url'] if n else '',
                        reviewed_at='2026-12-04'))

with (root/'catalogue-original-review-flags.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(records[0])); w.writeheader(); w.writerows(records)
summary=dict(original_flagged_rows=len(records), original_status_counts=dict(Counter(r['original_status'] for r in records)),
             resolved_structural_name_differences=sum(not r['review_required'] for r in records),
             pending_reference_review=sum(r['review_required'] for r in records),
             scope='These are original catalogue flags; counts overlap the dedicated credit and parsing queues.')
(root/'catalogue-review-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
assert len(records)==1535
print(json.dumps(summary,ensure_ascii=False,indent=2))
