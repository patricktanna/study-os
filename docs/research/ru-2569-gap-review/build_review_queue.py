"""Consolidate field-specific review items without treating a whole course as unverified."""
from pathlib import Path
from collections import Counter
import argparse,csv,json

ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('--audit-root',type=Path,default=Path(__file__).parent)
root=ap.parse_args().audit_root
out=[]
def read_csv(p):
    return list(csv.DictReader((root/p).open(encoding='utf-8-sig',newline='')))
def add(category,key,field='',original='',proposed='',confidence='low',reason='',source='',page='',status='pending_review',detail_file=''):
    out.append(dict(review_id=f'{category}:{key}:{field}',category=category,record_key=key,field=field,
                    original_value=original,proposed_value=proposed,confidence=confidence,status=status,
                    review_reason=reason,source_url=source,source_page=page,detail_file=detail_file,
                    reviewed_at='2026-12-04'))
for r in read_csv('parsing/offering-name-review-queue.csv'):
    add('offering_title',r['course_code'],'name_en',r['original_value'],r['proposed_value'],r['confidence'],r['review_reason'],r['source_url'],r['source_page'],detail_file='parsing/offering-name-audit.csv')
for r in json.loads((root/'credits/credit-audit.json').read_text()):
    if r['credit_needs_manual_review']:
        add('credit',r['course_code'],'credits',r['original_credit'],r.get('candidate_credit_unapproved') or '',reason=r['credit_review_reason'],source=r['source_url'],page=r['source_pdf_pages'],detail_file='credits/credit-audit.csv')
    if r['title_needs_manual_review']:
        add('catalogue_title',r['course_code'],'name_en',r['original_name_en'],r['proposed_name_en'],'medium',r['title_note'],r['source_url'],r['source_pdf_pages'],detail_file='credits/credit-audit.csv')
for r in json.loads((root/'names/name-audit.json').read_text()):
    if r['needs_manual_review']:
        add('missing_thai_name',r['course_code'],'name_th',r['original_name_th'],r['proposed_name_th'],r['confidence'],r['review_reason'],r['source_url'],r['source_pdf_page'],status=r['review_status'],detail_file='names/name-audit.csv')
for r in read_csv('catalogue-original-review-flags.csv'):
    if r['review_required']=='True':
        add('source_catalogue_flag',r['course_code'],'source_status',r['original_status'],'',r['confidence'],r['reason'],r['source_url'],status=r['review_status'],detail_file='catalogue-original-review-flags.csv')
for r in json.loads((root/'curriculum/manual-review-examples.json').read_text()):
    add('curriculum',r['record_id'],r['field'],r.get('raw_text','')[:500],'',r['confidence'],r['reason'],page=r.get('source_pdf_page',''),status=r['status'],detail_file='curriculum/manual-review-examples.json')
for r in read_csv('regional/manual-review.csv'):
    add('regional',r['id'],r['scope'],r['issue'],'','medium',r['required_action'],status=r['status'],detail_file='regional/manual-review.csv')
assert len(out)==len({r['review_id'] for r in out})
with (root/'manual-review.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(out[0]));w.writeheader();w.writerows(out)
summary=dict(issue_records=len(out),categories=dict(Counter(r['category'] for r in out)),
             note='Counts are issues, not distinct courses. Field queues and original catalogue flags overlap; regional includes resolved exclusions for audit history.')
(root/'manual-review-summary.json').write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps(summary,indent=2))
