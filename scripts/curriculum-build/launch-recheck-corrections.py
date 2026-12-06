"""Build additive rule corrections; never rewrite released migrations or student history."""
import sqlite3,json,copy
from pathlib import Path
root=Path(__file__).resolve().parents[2]
def _memory_only_guard(action, _arg1, _arg2, _database, _source):
 return sqlite3.SQLITE_DENY if action == sqlite3.SQLITE_ATTACH else sqlite3.SQLITE_OK
db=sqlite3.connect(':memory:')
db.set_authorizer(_memory_only_guard)
db.execute('PRAGMA foreign_keys=OFF')
for p in sorted((root/'server/migrations').glob('*.sql')):
 if p.name>='089_':break
 db.executescript(p.read_text())
statements=['-- 6 December recheck: documented code errata and mandatory Materials summer.']
evidence=[]
for pid,raw in db.execute('SELECT program_id,definition_json FROM curriculum_programs'):
 p=json.loads(raw);current={r['code']:r for t in p['tracks'] for r in t['rules']}
 for vi,v in enumerate([p]+p.get('cohortVariants',[])):
  base='$' if vi==0 else f'$.cohortVariants[{vi-1}]';year=v['cohort']['entryFrom']
  lists=[(f'{base}.tracks[{i}].rules',t['rules']) for i,t in enumerate(v['tracks'])]+[(base+'.globalRuleOverrides',v.get('globalRuleOverrides',[]))]
  for path,rules in lists:
   for i,r in enumerate(rules):
    n=copy.deepcopy(r);code=r['code'];replacement=None
    if code=='MTT3901':
     n['plannedTerms']=['S'];n.setdefault('source',{})['note']='Summer placement follows the Materials study plan, between Junior and Senior years. Existing cohort PR/CI retained.'
    if year<=2568 and code=='MTT3401' and r.get('blockedReason'):replacement=current.get(code)
    if year<=2566 and code=='CCS2104' and r.get('blockedReason'):replacement=current.get(code)
    if year==2565 and code=='CMS3203' and r.get('blockedReason'):replacement=current.get(code)
    if year==2567 and pid=='central-education-education' and code in ['CCH4403','CMA2201','CMA3311'] and r.get('blockedReason'):replacement=current.get(code)
    if replacement:
     n=copy.deepcopy(replacement);n['source']=copy.deepcopy(r['source']);n['source']['note']='Code erratum checked against the same handbook course list and 2569 prerequisite table (6 December 2026). Original printed typo is retained in the audit. No course-history substitution or automatic credit transfer.'
    if code=='CMS3207' and year==2565 and r.get('blockedReason'):
     n={'code':code,'prerequisite':{'all':[{'course':'CMS2202'},{'course':'CMS2207'}]},'source':{'url':'http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf','pages':[33],'note':'Current 2/2569 registration requirements, visually verified 6 December 2026, corroborated by the 2569 Science guide p39 and 1/2569 MR30 p33. These explicit current requirements supersede the ambiguous 2565 appendix CR CMS3304 for planning; the historical discrepancy is preserved in the audit. No pass-equivalence substitution.'}}
    if n!=r:
     value=json.dumps(n,ensure_ascii=False,separators=(',',':')).replace("'","''")
     statements.append(f"UPDATE curriculum_programs SET definition_json=json_set(definition_json,'{path}[{i}]',json('{value}')) WHERE program_id='{pid}';")
     evidence.append({'programme':pid,'entryYear':year,'code':code,'before':r,'after':n})
# Keep canonical bundles identical to the additive database result, including historical variants.
db.executescript('\n'.join(statements))
updated={pid:json.loads(raw) for pid,raw in db.execute('SELECT program_id,definition_json FROM curriculum_programs')}
changed={e['programme'] for e in evidence}
def ordered(old,new):
 if isinstance(old,dict) and isinstance(new,dict):return {k:ordered(old.get(k),new[k]) for k in list(old)+[k for k in new if k not in old] if k in new}
 if isinstance(old,list) and isinstance(new,list):return [ordered(old[i] if i<len(old) else None,v) for i,v in enumerate(new)]
 return new
for f in (root/'server/data/curricula').glob('*.json'):
 bundle=json.loads(f.read_text())
 if not isinstance(bundle,dict) or 'programmes' not in bundle:continue
 touched=False
 for i,p in enumerate(bundle['programmes']):
  if p['id'] in changed:bundle['programmes'][i]=ordered(p,updated[p['id']]);touched=True
 if touched:f.write_text(json.dumps(bundle,ensure_ascii=False,indent=2)+'\n')
(root/'server/migrations/089_launch_recheck_rules.sql').write_text('\n'.join(statements)+'\n')
(root/'docs/research/launch-recheck-rule-corrections.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n')
print(len(evidence),'rule updates')
