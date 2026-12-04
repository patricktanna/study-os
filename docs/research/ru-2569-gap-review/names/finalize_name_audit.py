from pathlib import Path
import json,csv,collections,hashlib,argparse
ap=argparse.ArgumentParser(description='Merge reviewed exact-code candidates, retaining all unresolved records.')
ap.add_argument('--output-dir',type=Path,default=Path(__file__).parent)
ap.add_argument('--pdf-dir',type=Path,required=True)
args=ap.parse_args()
OUT=args.output_dir
rows=json.loads((OUT/'name-audit-base.json').read_text())
by_code={r['course_code']:r for r in rows}
law=json.loads((OUT/'law-2559-candidates.json').read_text())
for c in law:
 r=by_code[c['course_code']]
 assert not r['proposed_name_th'],c['course_code']
 high=not c['review_required']
 r.update(proposed_name_th=c['name_th'],name_th_staged=c['name_th'] if high else '',review_status='source_backed_exact_match' if high else 'manual_review_candidate',confidence='high' if high else 'medium',needs_manual_review=not high,review_reason=c['review_reason'],source_url=c['source_url'],source_pdf_page=c['source_pdf_page'],source_year_be=c['source_year_be'],source_file=c['source_file'],evidence=c['raw_evidence'],all_candidates=[c])

# Two exact-code names explicitly inspected in the downloaded BBA2564 PDF.
# These are title-only changes, not assertions about current degree requirements.
for code,title,page,excerpt,why in [
 ('ACC1130','การบัญชีทั่วไป',19,'ACC1130 (การบัญชีทั่วไป), ACC2130 (การบัญชีเพื่อการตัดสินใจ)','Exact code and Thai title in official restriction paragraph; no alias inference.'),
 ('ACC3255','การฝึกหัดงานทางการบัญชี',35,'ACC3255\nการฝึกหัดงานทางการบัญชี (บังคับไม่นับหน่วยกิต) Accounting Internship\n(3)','Exact code, Thai title and English Accounting Internship. Requirement annotation separated from title; current offering credit 0 is preserved, not replaced by parenthesised 3.')]:
 r=by_code[code]
 assert not r['proposed_name_th'],code
 c={'name_th':title,'source_file':str(args.pdf_dir/'bba-2564.pdf'),'source_url':'https://www.ru.ac.th/th/Center_study_plan/16/04_64.pdf','source_pdf_page':page,'source_year_be':2564,'evidence':excerpt,'verification_note':why}
 r.update(proposed_name_th=title,name_th_staged=title,review_status='source_backed_exact_match',confidence='high',needs_manual_review=False,review_reason='',source_url=c['source_url'],source_pdf_page=page,source_year_be=2564,source_file=c['source_file'],evidence=excerpt,all_candidates=[c])

for r in rows:
 r['field']='name_th'
 r['checked_on']='2026-12-04'
 r['scope_note']='Exact course-code title recovery only. Historical evidence does not establish current programme eligibility or course equivalence; retain semester/cohort conditions.'
 r['normalization']='One-to-one Thai font PUA recovery and whitespace normalization only. English matching ignores punctuation/case. Genuine sequence numbers and acronyms are retained. No automatic spelling rewrite or translation.'

assert len(rows)==705 and len(by_code)==705
assert all(not r['name_th_staged'] or not r['needs_manual_review'] for r in rows)
assert all(r['name_th_staged'].count('(')==r['name_th_staged'].count(')') for r in rows)
assert all(not any(0xe000<=ord(c)<=0xf8ff for c in r['name_th_staged']) for r in rows)
(OUT/'name-audit.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
def write_csv(path,data):
 with path.open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=rows[0].keys());w.writeheader()
  for r in data:w.writerow({**r,'all_candidates':json.dumps(r['all_candidates'],ensure_ascii=False)})
write_csv(OUT/'name-audit.csv',rows)
review=[r for r in rows if r['needs_manual_review']]
write_csv(OUT/'manual-review.csv',review)
summary={'total_missing_names':len(rows),'high_confidence_staged':sum(bool(r['name_th_staged']) for r in rows),'candidate_names_for_review':sum(r['review_status']=='manual_review_candidate' for r in rows),'unresolved_without_candidate':sum(r['review_status']=='unresolved' for r in rows),'manual_review_total':len(review),'all_missing_codes_tracked':True,'app_changes':False,'historical_law_high_confidence':sum(not r['review_required'] for r in law),'source_scope':'Downloaded official BBA2564 and Law2559 plus five faculty2569 PDFs, nine supplied faculty2569 texts; exact primary codes only; no inferred replacement-code matches.'}
(OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(summary,ensure_ascii=False,indent=2))
