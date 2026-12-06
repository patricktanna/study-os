"""Extract audited 2565–67 physical/health/industrial Education variants.
Reads official archived PDFs and an exported current definition; never writes databases.
"""
from pathlib import Path
import copy, json, re, os
import fitz
ROOT = Path(__file__).resolve().parents[2]
ARC = Path(os.environ.get('RU_COHORT_ARCHIVE', '/private/tmp/curriculum-archive-2565-69'))
META = json.loads((ARC/'pdf-checks.json').read_text())
DEFS = {p['program_id']:json.loads(p['definition_json']) for p in json.loads((ARC/'business-politics-regional-audit/current-definitions.json').read_text())}
KNOWN = {c['code']:c for c in json.loads((ARC/'science-education-audit/known-courses.json').read_text())}
PAGES = {y:fitz.open(ARC/f'center-{y}-{5 if y==2565 else 3}.pdf') for y in [2565,2566,2567]}

def source(y, pages, note=''):
 m=next(x for x in META if Path(x['file']).name==f'center-{y}-{5 if y==2565 else 3}.pdf')
 return {'url':m['url'],'pages':pages,'note':f'Official {y} admission handbook; PDF pages. SHA-256 '+m['sha256']+('. '+note if note else '.')}
PUA = {0xf700:'ฐ',0xf701:'ิ',0xf702:'ี',0xf703:'ึ',0xf704:'ื',0xf705:'่',0xf706:'้',0xf707:'๊',0xf708:'๋',0xf709:'์',0xf70a:'่',0xf70b:'้',0xf70c:'๊',0xf70d:'๋',0xf70e:'์',0xf70f:'ญ',0xf710:'ั',0xf711:'ํ',0xf712:'็',0xf713:'่',0xf714:'้',0xf715:'๊',0xf716:'๋',0xf717:'์',0xf718:'ุ',0xf719:'ู',0xf71a:'ฺ'}
def normalize_thai(s):return ''.join(PUA.get(ord(c),c) for c in s).replace('ํา','ำ')
def cs(s):return list(dict.fromkeys(re.findall(r'[A-Z]{3}\d{4}',s)))
def text(y,pg):return '\n'.join(PAGES[y][p-1].get_text() for p in pg)
def between(s,start,end=None):
 i=s.index(start);return s[i:s.index(end,i)] if end else s[i:]
def r(id,credits,codes,kind='required',cat='MAJOR_REQ',th=None,en=None,**kw):
 return dict(id=id,credits=credits,codes=codes,kind=kind,category=cat,name_th=th or id,name_en=en or id,**kw)
def allr(id,children,cat,th,en):return dict(id=id,credits=sum(x['credits'] for x in children),children=children,kind='all',category=cat,name_th=th,name_en=en)
def free(exclude=None):return dict(id='free',credits=6,kind='pool',category='FREE',name_th='วิชาเลือกเสรี',name_en='Free electives',filter={'campus':'central','exclude':exclude or []})
def leaves(rs):
 for x in rs:
  if x['kind']=='all':yield from leaves(x['children'])
  else:yield x

def old_ge(industrial):
 fixed=cs('RAM1000 PSY1001 LIS1001 THA1001 ENG1001 ENG1002')+(['PHI1003'] if industrial else cs('LAW1104 HED1101 RED1002 SCI1002'))
 children=[r('ge-fixed',sum(KNOWN[c]['credits'] for c in fixed),fixed,cat='GE',th='วิชาศึกษาทั่วไปบังคับตามปีเข้า',en='Required general education for entry year'),r('ge-art',2,cs('ART1003 MSA1003'),'pool','GE','ศิลปะหรือดนตรี','Art or music',minCourses=1,maxCourses=1)]
 if industrial:
  for id,cr,codes,th,en in [('social',3,'LAW1104 POL1101','กฎหมายหรือการเมือง','Law or politics'),('health',2,'HED1101 GAS1001','สุขภาพหรือกีฬา','Health or sport'),('science',3,'CTL1001 SCI1002','คอมพิวเตอร์หรือวิทยาศาสตร์','Computing or science')]:children.append(r('ge-'+id,cr,cs(codes),'pool','GE',th,en,minCourses=1,maxCourses=1))
 result=allr('ge',children,'GE','วิชาศึกษาทั่วไป','General education');assert result['credits']==30;return result

def make_plan(y,page,requirements,industrial=False):
 p=PAGES[y][page-1];width=p.rect.width
 txt='\n'.join(p.get_text(clip=fitz.Rect(a,0,b,p.rect.height)) for a,b in [(0,width/2),(width/2,width)])
 segments={};year=None;sem=None
 for line in txt.splitlines():
  line=line.strip();m=re.match(r'^(First|Second|Third|Fourth) Year',line)
  if m:year={'First':1,'Second':2,'Third':3,'Fourth':4}[m[1]];sem=None;continue
  m=re.match(r'^(First|Second|Third|Summer) Semester',line)
  if m:sem={'First':'1','Second':'2','Third':'S','Summer':'S'}[m[1]];continue
  if year and sem:segments.setdefault((year,sem),[]).append(line)
 reqs=list(leaves(requirements));plan=[];seen=set();notes=[]
 for (year,sem),lines in segments.items():
  body='\n'.join(lines);seen_choices=set()
  for code in cs(body):
   matches=[q for q in reqs if code in q.get('codes',[])];assert matches,(y,page,code)
   req=next((q for q in matches if q['kind']=='required'),matches[0])
   if req['kind']=='required':
    if code in seen:notes.append('Duplicate '+code+' in printed recommended plan was not counted twice.');continue
    seen.add(code);plan.append({'year':year,'semester':sem,'code':code})
   elif req['id'] not in seen_choices:
    seen_choices.add(req['id']);plan.append({'year':year,'semester':sem,'requirementId':req['id'],'credits':req['credits']})
  for m in re.finditer(r'(Major \(Guided Electives\)|Major Electives? \(Health Education\)|Major Electives? \(Sports?\)|Major Electives? \(Theory\)|Physical Education\s*Electives?|Health Education Electives?|Thai Sports Electives|Acadamic Group as Trainer and Referee|Free Elective)\s*\n([23469])',body,re.I):
   label=m[1].lower();cr=int(m[2]);rid='free' if label.startswith('free') else 'major-elective' if 'guided' in label else 'health-elective' if 'health' in label else 'physical-theory' if 'theory' in label else 'thai-sports' if 'thai' in label else 'coaching' if 'trainer' in label else 'physical-sports'
   plan.append({'year':year,'semester':sem,'requirementId':rid,'credits':cr})
 return plan,notes

output={'programmes':[],'courses':[],'audit':[]}
for suffix,pg,planpage,total in [('physical',[61,62,63,64],18,152),('health-physical',[65,66,67,68],19,160),('industrial-agriculture',[57,58,59,60],17,157)]:
 pid='central-education-'+suffix;industrial=suffix=='industrial-agriculture'
 for y in [2565,2566]:
  p=copy.deepcopy(DEFS[pid]);p.pop('cohortVariants',None);p['totalCredits']=total;p['cohort']={'entryFrom':y,'entryTo':y,'curriculumYear':2562,'note':f'Complete original {y} handbook degree, not the revised 2567 curriculum. Actual transfer/substitution approval remains separate.'};src=source(y,pg);p['sources']=[src,source(y,[planpage]),source(y,[2,3,48,49])];s=text(y,pg)
  professional=cs('EDU1401 EDU1202 EDU2103 EDU2505 EDU2604 EDU2606 EDU3308 EDU3607 EDU4309')+(cs('EDU4601 EDU4602 EDU4603 VEM3011') if industrial else cs('EDU4101 EDU4201 '+('EDU4202' if y==2565 else 'EDU4702')+(' RPE3510' if suffix=='physical' else ' RHE3501')))
  rr=[old_ge(industrial),r('professional',41,professional,cat='PROFESSIONAL',th='วิชาชีพครูตามปีเข้า',en='Teaching profession for entry year')]
  if industrial:
   # The original handbook allows any combination reaching13 in each pool, not the later required VEM pairs.
   ag=cs(between(s,' 1) วิชาเอกบังคับ 27','2) วิชาเอกเลือก'))
   agel=cs(between(s,'2) วิชาเอกเลือก','2.2.1 วิชาเอกอุตสาหกรรม'))
   indsec=between(s,'2.2.1 วิชาเอกอุตสาหกรรม');ind=cs(between(indsec,' 1) วิชาเอกบังคับ 27','  2) วิชาเอกเลือก'));indel=cs(between(indsec,'  2) วิชาเอกเลือก','3. หมวดวิชาเลือกเสรี'))
   rr += [r('agriculture-required',27,ag,th='วิชาเอกเกษตรศึกษาบังคับ',en='Required agricultural education'),r('industrial-required',27,ind,th='วิชาเอกอุตสาหกรรมศึกษาบังคับ',en='Required industrial education'),allr('major-elective',[r('agriculture-elective',13,agel,'pool','MAJOR_ELEC','วิชาเอกเกษตรศึกษาเลือก','Agricultural education electives'),r('industrial-elective',13,indel,'pool','MAJOR_ELEC','วิชาเอกอุตสาหกรรมศึกษาเลือก','Industrial education electives')],'MAJOR_ELEC','วิชาเอกเลือกสองสาขา','Electives in both majors'),free()]
   p['courseOverrides']=[{'code':'VEM3011','name_th':'การจัดประสบการณ์การเรียนรู้ในชั้นเรียน','name_en':'Teaching Behavior in Industrial Education and Agricultural Education','credits':4,'source':source(y,[17,58],'Both the recommended plan and professional requirement assign4credits. Current global catalogue credit3is not overwritten.')}]
  elif suffix=='physical':
   # First occurrence is the overview; target the detailed heading after professional courses.
   start=s.index('2.2 วิชาเอกพลศึกษา  75');part=s[start:];fixed=cs(between(part,'2.2.1 วิชาเอกบังคับ','กลุมกีฬาไทย'));thai=cs(between(part,'กลุมกีฬาไทย','เลือกเรียน 4 หน'));coaching=cs(between(part,'เลือกเรียน 4 หน','2.2.2 วิชาเอกเลือก'))
   ele=between(part,'2.2.2 วิชาเอกเลือก');health=cs(between(ele,'ก. เลือกเรียน','ข. เลือกเรียน'));theory=cs(between(ele,'ข. เลือกเรียน','ค. เลือกเรียน'));sports=cs(between(ele,'ค. เลือกเรียน','3. หมวดวิชาเลือกเสรี'))
   rr += [allr('major-required',[r('physical-required',47,fixed,th='วิชาเอกพลศึกษาบังคับ',en='Required physical education'),r('thai-sports',4,thai,'pool','MAJOR_REQ','กีฬาไทย','Thai sports',minCourses=2,maxCourses=2),r('coaching',4,coaching,'pool','MAJOR_REQ','ผู้ฝึกสอนและผู้ตัดสิน','Coaching and refereeing',minCourses=2,maxCourses=2)],'MAJOR_REQ','วิชาเอกบังคับ','Major requirements'),allr('major-elective',[r('health-elective',3,health,'pool','MAJOR_ELEC','วิชาเลือกสุขศึกษา','Health electives'),r('physical-theory',3,theory,'pool','MAJOR_ELEC','วิชาเลือกทฤษฎีพลศึกษา','Physical education theory'),r('physical-sports',14,sports,'pool','MAJOR_ELEC','วิชาเลือกกีฬา','Sports electives')],'MAJOR_ELEC','วิชาเอกเลือก','Major electives'),free(['HPR1001','GAS1001'])]
  else:
   part=between(s,' 1.1 วิขาเอกบังคับ');health=cs(between(part,' 1.1 วิขาเอกบังคับ','1.2 เอกเลือก'));he=cs(between(part,'1.2 เอกเลือก','2) กลุมวิชาพลศึกษา'));physical=cs(between(part,'2.1) เอกบังคับ','กลุมวิชาหลักการ'));coach=cs(between(part,'กลุมวิชาหลักการ','2.2) เอกเลือก'));sports=cs(between(part,'2.2) เอกเลือก','3. หมวดวิชาเลือกเสรี'))
   rr += [r('health-required',39,health,th='วิชาเอกสุขศึกษาบังคับ',en='Required health education'),r('health-elective',3,he,'pool','MAJOR_ELEC','วิชาเลือกสุขศึกษา','Health electives'),allr('physical-required',[r('physical-fixed',35,physical,th='วิชาเอกพลศึกษาบังคับ',en='Required physical education'),r('coaching',2,coach,'pool','MAJOR_REQ','ผู้ฝึกสอนและผู้ตัดสิน','Coaching and refereeing',minCourses=1,maxCourses=1)],'MAJOR_REQ','วิชาเอกพลศึกษาบังคับ','Physical education requirements'),r('physical-sports',4,sports,'pool','MAJOR_ELEC','วิชาเลือกพลศึกษา','Physical education electives'),free(['HPR1001','GAS1001'])]
  assert sum(x['credits'] for x in rr)==total,(pid,y)
  for q in leaves(rr):q['source']=src
  plan,notes=make_plan(y,planpage,rr,industrial)
  track=copy.deepcopy(p['tracks'][0]);track['requirements']=rr;track['plan']=plan
  eligible=set(c for q in leaves(rr) if q['category'] not in ['GE','FREE'] for c in q.get('codes',[]))
  admission={'approval':{'id':'education-bed-admission','name_th':'ผ่านการทดสอบวัดแววความเป็นครูและการสัมภาษณ์ตามเกณฑ์รับเข้า ศษ.บ.','name_en':'B.Ed. teaching-aptitude assessment and admission interview completed'}}
  track['rules']=[{'code':c,'prerequisite':admission,'source':source(y,[2,3])} for c in sorted(eligible)]
  track['notes']=[{'th':'ใช้รายวิชาและหน่วยกิตตามคู่มือปีเข้าเดิม การเทียบโอนหรือแทนวิชาต้องได้รับการอนุมัติจากคณะ','en':'Uses original entry-year courses and credits. Transfers and substitutions require faculty approval.'}]
  if notes:track['notes'].append({'th':'แผนตัวอย่างในคู่มือระบุ EDU2606 ซ้ำ ระบบนับเพียงครั้งเดียวและยึดจำนวนหน่วยกิตในโครงสร้างหลักสูตร','en':'The example plan repeats EDU2606. It is counted once; degree credit requirements remain authoritative.'})
  p['tracks']=[track];output['programmes'].append(p);output['audit'].append({'id':pid,'year':y,'total':total,'sourcePages':pg,'recommendedPlanPage':planpage,'notes':notes,'requiredCourses':{q['id']:q.get('codes',[]) for q in leaves(rr) if q['kind']=='required'}})
# The2567Physical course lists match current requirements except its six-language GE choice.
p=copy.deepcopy(DEFS['central-education-physical']);p.pop('cohortVariants',None);p['cohort']={'entryFrom':2567,'entryTo':2567,'curriculumYear':2567,'note':'Full2567Physical Education requirements; six published GE language choices preserved.'};src=source(2567,[17,74,75,76,77]);p['sources']=[src,source(2567,[2,3,64,65,66])]
for q in leaves(p['tracks'][0]['requirements']):
 if q['id'].endswith('ge-language'):q['codes']=cs('RAM1112 RAM1113 RAM1122 RAM1124 RAM1126 RAM1127');q['kind']='pool';q['minCourses']=1;q['maxCourses']=1
 q['source']=src
for rule in p['tracks'][0]['rules']:rule['source']=source(2567,[2,3,75])
output['programmes'].append(p);output['audit'].append({'id':p['id'],'year':2567,'total':145,'sourcePages':[17,74,75,76,77],'notes':['Six GE language choices are present in2567; current narrowed language choice is not backdated.']})
output['courses'].append({'code':'EDU4202','name_th':'สัมมนาการปฏิบัติการสอนในสถานศึกษา','name_en':'Teaching Practicum Seminar','credits':1,'source':source(2565,[18,19,62,66])})
# These old degree lists use their own historical course codes. Keep current registrar
# restrictions (the runtime retains registrar-* rules), but not other handbooks' rules.
for programme in output['programmes']:
 year=programme['cohort']['entryFrom']
 programme['globalRuleOverrides']=[{'code':code,'source':source(year,[17,18,19,57,58,59,60,61,62,63,64,65,66,67,68] if year<2567 else [17,74,75,76,77],'This explicit original-cohort code does not inherit a different curriculum revision handbook rule. Current registrar registration restrictions remain applicable.')} for code in sorted(set(code for track in programme['tracks'] for requirement in leaves(track['requirements']) for code in requirement.get('codes',[])))]
output['audit'].append({'year':2567,'mainHandbookGaps':['central-education-health-physical','central-education-industrial-agriculture'],'reason':'No complete separate degree sections or old RHE3501/VEM3011/VAG2001 degree rows in the main official2567admission guide. Separate official addenda must be audited independently; no equivalence inferred from2565/66or2568.'})
# Recover missing catalogue rows from the original requirement pages, never inventing course names/credits.
needed=set(c for p in output['programmes'] for t in p['tracks'] for q in leaves(t['requirements']) for c in q.get('codes',[]))
recovered={c['code']:c for c in output['courses']}
for code in sorted(needed-set(KNOWN)-set(recovered)):
 found=None
 for p in output['programmes']:
  year=p['cohort']['entryFrom']
  for pg in p['sources'][0]['pages']:
   body=PAGES[year][pg-1].get_text()
   for match in re.finditer(code+r'\b',body):
    tail=body[match.end():];next_code=re.search(r'[A-Z]{3}\d{4}',tail)
    if next_code:tail=tail[:next_code.start()]
    value=re.search(r'(?:^|\n)([0-9]{1,2})\s*(?=\n|$)',tail)
    if not value:continue
    desc=' '.join(tail[:value.start()].split());eng=re.search(r'[A-Za-z]',desc)
    if not eng:continue
    found={'code':code,'name_th':normalize_thai(desc[:eng.start()].strip()),'name_en':desc[eng.start():].strip(),'credits':int(value[1]),'source':source(year,[pg])};break
   if found:break
  if found:break
 assert found,code
 recovered[code]=found
output['courses']=list(recovered.values())
# Verify required credit sums with cohort overrides before handing data to the importer.
for p in output['programmes']:
 catalogue={**KNOWN,**{c['code']:c for c in output['courses']},**{c['code']:c for c in p.get('courseOverrides',[])}}
 for t in p['tracks']:
  for q in leaves(t['requirements']):
   missing=[c for c in q.get('codes',[]) if c not in catalogue];assert not missing,(p['id'],p['cohort'],q['id'],missing)
   if q['kind']=='required':assert sum(catalogue[c]['credits'] for c in q['codes'])==q['credits'],(p['id'],p['cohort'],q['id'],q['credits'],[(c,catalogue[c]['credits']) for c in q['codes']])
(ROOT/'docs/research/education-older-physical-industrial-variants.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
print('Verified',len(output['programmes']),'older degree definitions; main-handbook2567gaps recorded separately.')
