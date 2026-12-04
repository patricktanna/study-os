import os
"""Independent bipartite allocation check for all source track/choice combinations.
Fixed courses are reserved once. Every3-credit choice slot must obtain a distinct
eligible course; this catches overlapping pools that pass simple credit arithmetic.
"""
from pathlib import Path
import json,csv,itertools
root=Path(__file__).resolve().parents[2];b=json.loads((root/'server/data/curricula/humanities-other.json').read_text())
ziproot=Path(os.environ.get('RU_SOURCE_ROOT', str(Path.home()/'Downloads/ข้อมูลราม-ส่วนกลางและภูมิภาค')))/'ส่วนกลาง'
rows=list(csv.DictReader((ziproot/'1 รายวิชาแต่ละคณะ/รายวิชา-รวมทุกคณะ.csv').open(encoding='utf-8-sig')));cr={}
for r in rows:
 try:cr[r['รหัสวิชา']]=float(r['หน่วยกิต'])
 except ValueError:pass
for r in csv.DictReader((root/'docs/research/ru-2569-gap-review/credits/credit-audit.csv').open(encoding='utf-8-sig')):
 if r['credit_needs_manual_review']=='False' and r['proposed_credit']:cr[r['course_code']]=float(r['proposed_credit'])
for r in b['courses']:cr[r['code']]=r['credits']
def candidates(r):
 if r.get('codes') is not None:return r['codes']
 f=r.get('filter',{});return [c for c in cr if (not f.get('prefixes') or c[:3] in f['prefixes']) and f.get('minLevel',0)<=int(c[3:])<=f.get('maxLevel',9999) and c not in f.get('exclude',[])]
def variants(rs):
 if not rs:return [[]]
 r,*rest=rs
 if r['kind']=='all':front=variants(r['children'])
 elif r['kind']=='select':front=[v for o in r['options'] for v in variants(o['requirements'])]
 else:front=[[r]]
 return [a+z for a in front for z in variants(rest)]
def check(rs):
 # Degree minors/free choices are independently selected; matching covers all other mandatory categories.
 fixed=[];slots=[]
 for r in rs:
  if r['category'] in ['MINOR','FREE'] or r['kind']=='minor':continue
  if r['kind']=='required':fixed+=r['codes']
  elif r['kind']=='pool':
   assert r['credits']%3==0,r
   slots += [(r['id'],[c for c in candidates(r) if cr.get(c)==3]) for _ in range(int(r['credits']//3))]
 if len(set(fixed))!=len(fixed):return {'duplicate_fixed':[c for c in set(fixed) if fixed.count(c)>1]}
 used=set(fixed);slots.sort(key=lambda x:len(x[1]));owner={}
 def place(i,seen):
  for c in slots[i][1]:
   if c in seen or c in used:continue
   seen.add(c)
   if c not in owner or place(owner[c],seen):owner[c]=i;return True
  return False
 for i,slot in enumerate(slots):
  if not place(i,set()):return {'unfillable_pool':slot[0],'slot_index':i,'options':len(slot[1])}
 return None
results=[]
for p in b['programmes']:
 for t in p['tracks']:
  vs=variants(t['requirements']);errors=[]
  for i,v in enumerate(vs):
   error=check(v)
   if error:errors.append({'variant':i,**error})
  results.append({'programme':p['id'],'track':t['id'],'choice_combinations_checked':len(vs),'issues':errors})
out={'method':__doc__,'tracks':len(results),'choice_combinations_checked':sum(x['choice_combinations_checked'] for x in results),'all_have_distinct_course_allocation':not any(x['issues'] for x in results),'results':results}
(root/'scripts/curriculum-build/humanities-allocation-validation.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in out.items() if k!='results'},ensure_ascii=False));print([r for r in results if r['issues']])
if not out['all_have_distinct_course_allocation']:raise SystemExit(1)
