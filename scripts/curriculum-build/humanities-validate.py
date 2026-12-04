import os
"""Validate every emitted requirement tree and recommended semester, without touching runtime state."""
from pathlib import Path
import json,csv,collections
ROOT=Path(__file__).resolve().parents[2];DATA=ROOT/'server/data/curricula/humanities-other.json';b=json.loads(DATA.read_text())
ZIP=Path(os.environ.get('RU_SOURCE_ROOT', str(Path.home()/'Downloads/ข้อมูลราม-ส่วนกลางและภูมิภาค')))/'ส่วนกลาง'
AUDIT=ROOT/'docs/research/ru-2569-gap-review'
cat={r['รหัสวิชา']:r for r in csv.DictReader((ZIP/'1 รายวิชาแต่ละคณะ/รายวิชา-รวมทุกคณะ.csv').open(encoding='utf-8-sig'))}
cr={}
for code,row in cat.items():
 try:cr[code]=float(row['หน่วยกิต'])
 except ValueError:pass
for r in csv.DictReader((AUDIT/'credits/credit-audit.csv').open(encoding='utf-8-sig')):
 if r['credit_needs_manual_review']=='False' and r['proposed_credit']:cr[r['course_code']]=float(r['proposed_credit'])
for r in b['courses']:cr[r['code']]=r['credits']
issues=[];checks=[];needed=set();unknown=set()
def filtmatch(code,f):
 return (not f.get('prefixes') or any(code.startswith(x) for x in f['prefixes'])) and int(code[3:])>=f.get('minLevel',0) and int(code[3:])<=f.get('maxLevel',9999) and code not in f.get('exclude',[])
def walk(r,path,ids):
 if r['id'] in ids:issues.append([path,'duplicate requirement ID',r['id']])
 ids[r['id']]=r
 needed.update(r.get('codes',[]))
 if r['kind']=='required':
  missing=[c for c in r['codes'] if c not in cr]
  if missing:issues.append([path,'missing credit',missing]);unknown.update(missing)
  total=sum(cr.get(c,0) for c in r['codes'])
  if total!=r['credits']:issues.append([path,'fixed sum differs',total,r['credits'],r['codes']])
 elif r['kind']=='pool':
  pool=r.get('codes',[]) or [c for c in cat if filtmatch(c,r.get('filter',{}))]
  missing=[c for c in pool if c not in cr];unknown.update(missing)
  if r.get('codes') and missing:issues.append([path,'explicit pool missing credit',missing])
  total=sum(cr.get(c,0) for c in set(pool))
  if total<r['credits']:issues.append([path,'pool too small',total,r['credits']])
  if len(pool)<r.get('minCourses',0):issues.append([path,'pool course count too small'])
 elif r['kind']=='all':
  if sum(x['credits'] for x in r['children'])!=r['credits']:issues.append([path,'child credits differ'])
  for x in r['children']:walk(x,path+'/'+x['id'],ids)
 elif r['kind']=='select':
  for o in r['options']:
   if sum(x['credits'] for x in o['requirements'])!=r['credits']:issues.append([path,'option credits differ',o['id']])
   for x in o['requirements']:walk(x,path+'/'+o['id']+'/'+x['id'],ids)
for p in b['programmes']:
 assert p['id'] not in ['hum-japanese','economics']
 for t in p['tracks']:
  path=p['id']+'/'+t['id'];ids={}
  for r in t['requirements']:walk(r,path+'/'+r['id'],ids)
  total=sum(x['credits'] for x in t['requirements'])
  if total!=p['totalCredits']:issues.append([path,'degree sum differs',total,p['totalCredits']])
  terms=collections.Counter();fixed_plan=collections.Counter();planned_slots=collections.Counter()
  for e in t['plan']:
   if e.get('code'):
    code=e['code'];needed.add(code)
    if code not in cr:issues.append([path,'plan code missing credit',code])
    terms[str(e['year'])+'/'+e['semester']]+=cr.get(code,0);fixed_plan[code]+=1
   else:
    if e['requirementId'] not in ids:issues.append([path,'plan slot has no requirement',e['requirementId']])
    terms[str(e['year'])+'/'+e['semester']]+=e['credits'];planned_slots[e['requirementId']]+=e['credits']
  if sum(terms.values())!=p['totalCredits']:issues.append([path,'plan total differs',sum(terms.values()),p['totalCredits']])
  if any(v>1 for v in fixed_plan.values()):issues.append([path,'duplicate planned codes',[x for x,n in fixed_plan.items() if n>1]])
  # All fixed courses must appear in plan or have a source-defined parent slot capable of placing them.
  def verify_placement(r,has_parent_slot=False):
   covered=has_parent_slot or planned_slots[r['id']]>0
   if r['kind']=='required' and not covered:
    for code in r['codes']:
     if code not in fixed_plan:issues.append([path,'fixed course lacks placement',code,r['id']])
   for x in r.get('children',[]):verify_placement(x,covered)
   # Selected option fixed courses are placed through their parent choice slot.
   for o in r.get('options',[]):
    for x in o['requirements']:verify_placement(x,covered)
  for r in t['requirements']:verify_placement(r)
  checks.append({'programme':p['id'],'track':t['id'],'degree_total':total,'plan_total':sum(terms.values()),'semester_totals':dict(sorted(terms.items())),'explicit_plan_codes':len(fixed_plan),'requirements':len(ids)})
for m in b['minors']:
 ids={}
 for r in m['requirements']:walk(r,m['id']+'/'+r['id'],ids)
missing=sorted(c for c in needed if c not in cr)
summary={'programmes':len(b['programmes']),'tracks':sum(len(p['tracks']) for p in b['programmes']),'minors':len(b['minors']),'verified_course_refs':len(needed),'missing_explicit_course_credits':missing,'held_programmes_included':False,'issues':issues,'checks':checks}
(ROOT/'scripts/curriculum-build/humanities-validation.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:v for k,v in summary.items() if k!='checks'},ensure_ascii=False,indent=2))
if issues:raise SystemExit(1)
