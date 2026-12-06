"""Build the newly verified 2569 Mathematics and Physics paths.
The current registrar confirms MTH3610 -> MTH2206. Two disputed optional maths
courses remain visible but unavailable for new registration; no waiver is invented.
"""
import copy,json,re,os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
SRC=Path(os.environ.get('RU_SOURCE_ROOT',str(Path.home()/'Downloads/ข้อมูลราม-ส่วนกลางและภูมิภาค')))/'ส่วนกลาง/2 ข้อความหลักสูตรเต็ม (แก้ภาษาไทยแล้ว)/หลักสูตร-วิทยาศาสตร์.txt'
split=re.split(r'=== PAGE (\d+) ===',SRC.read_text());P={int(split[i]):split[i+1] for i in range(1,len(split),2)}
URL='https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf'
MR30='http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf'
MR169='https://www.ru.ac.th/th/images/Mr30/1772764837.pdf'
FULL_PHYSICS='http://www.physics.sci.ru.ac.th/files/0619202208262762aeddb34876b.pdf'
OLD_MR='https://www.ru.ac.th/th/download/MR-30-157.pdf'
old=json.loads((ROOT/'server/data/curricula/science.json').read_text())
cat={c['code']:c for c in json.loads((ROOT/'server/data/curricula/catalogue.json').read_text())['courses']}
def source(*pages,url=URL,note=None):return {'url':url,'pages':list(pages),**({'note':note} if note else {})}
def codes(text):return list(dict.fromkeys(re.findall(r'^[*\s]*([A-Z]{3}\d{4})\b',text,re.M)))
def span(pages,start,end=None):
 t='\n'.join(P[n] for n in pages);t=t[t.index(start):]
 return t[:t.index(end)] if end else t

def r(id,th,en,category,credits,kind='required',cs=None,pages=None,**kw):
 return {'id':id,'name_th':th,'name_en':en,'category':category,'credits':credits,'kind':kind,**({'codes':cs.split() if isinstance(cs,str) else cs} if cs is not None else {}),**({'source':source(*pages)} if pages else {}),**kw}
def fixed(id,th,en,category,cs,pages):
 cs=cs.split() if isinstance(cs,str) else cs
 return r(id,th,en,category,sum(cat[c]['credits'] for c in cs),cs=cs,pages=pages)
def pool(id,th,en,category,credits,cs,pages,**kw):return r(id,th,en,category,credits,'pool',cs,pages,**kw)
def allgroup(id,th,en,category,children,pages):return r(id,th,en,category,sum(c['credits'] for c in children),'all',pages=pages,children=children)
def setsource(node,pages):
 node['source']=source(*pages)
 for child in node.get('children',[]):setsource(child,pages)
 for option in node.get('options',[]):
  for child in option['requirements']:setsource(child,pages)
 return node
ge=setsource(copy.deepcopy(old['programmes'][0]['tracks'][0]['requirements'][0]),[21,22])
core=allgroup('core','วิชาแกน','Core subjects','CORE',[
 fixed('core-fixed','วิชาแกนบังคับ','Required core courses','CORE','BIO1105 BIO1106 CMS1103 CMS1104 MTH1101 MTH1102 PHY1105 PHY1106 STA2003',[22]),
 pool('science-language','ภาษาสำหรับวิทยาศาสตร์','Science language','CORE',3,'ENS3101 SCI3001 ENS4101 SCI4001',[22],minCourses=1,maxCourses=1)], [22])
assert core['credits']==24
# Explicit source course rosters; all electives remain visible, including the two blocked options.
mandatory={
 'A':codes(span([22,23],'1.2.2.1','1.2.2.2')),
 'B':codes(span([25],'1.2.2.1','1.2.2.2')),
 'C':codes(span([27],'1.2.2.1','1.2.2.2')),
}
electives={
 'A':codes(span([23,24],'1.2.2.2','1.2.3')),
 'B':codes(span([25,26],'1.2.2.2','1.3')),
 'C':codes(span([27,28],'1.2.2.2','1.3')),
}
# Current-cohort restrictions: current MR30 pp126-127/138-139 and the 2569 guide p44.
excluded='AGR1003 BIO1001 CMS1003 CMS1004 INT1004 SCI1001 SCI1002 SCI1003 STA1003 GLY1001 GLY1003 MET1001 MET1003 PHY1001 PHY1002 PHY1003 PHY1004 PHY1005 PHY1006 PHY1008 MTH1003 MTH1103 MTH1104 MTH1201 MTH2002 MTH2601 PHY2301 PHY2407 PHY3308 PHY4401'.split()
free=pool('free','วิชาเลือกเสรี','Free electives','FREE',6,None,[24,26,28,44],filter={'campus':'central','exclude':excluded})
free['source']=source(2,7,32,97,126,137,138,139,158,163,url=MR30,note='Current registrar faculty/cohort restrictions; also the 2569 degree guide p44 lists GLY/MET/PHY exclusions.')
minor=r('minor','วิชาโท','Minor','MINOR',15,'minor',pages=[24],excludedMinorIds=['sci-mathematics'])
# Additional current registrar facts plus the inline 2569 requirement omitted by its PR appendix.
new_rules=[
 {'code':'MTH3610','prerequisite':{'course':'MTH2206'},'source':source(127,url=MR30,note='Current 2/2569 registration table, printed 26-AUG-26; agrees with 2569 guide pp26/29. Supersedes the disputed Plan A inline MTH2106 entry.')},
 {'code':'MTH2106','prerequisite':{'course':'MTH1102'},'source':source(126,url=MR30)},
 {'code':'MTH3206','prerequisite':{'course':'MTH2001'},'source':source(127,url=MR30)},
 {'code':'MTH4203','prerequisite':{'course':'MTH3206'},'source':source(127,url=MR30)},
 {'code':'MTH4507','prerequisite':{'course':'MTH3507'},'source':source(23,26,28)},
 {'code':'PHY1106','prerequisite':{'course':'PHY1105'},'source':source(138,url=MR30,note='Require the current registration prerequisite; an earlier PHY1105 also satisfies the guide p44 corequisite.')},
 {'code':'CMS1104','prerequisite':{'course':'CMS1103'},'source':source(32,url=MR30,note='Current registration table explicitly applies to Science students except Chemistry majors; Mathematics is within this scope.')},
]
lab_replacements=[{'code':lab,'prerequisite':{'course':lecture},'source':source(138,url=MR30,note=f'Current 2569 entrants: require prior {lecture}. Approved 2565 Physics curriculum {FULL_PHYSICS} PDF44–45 explicitly names only PHY1101/PHY1102 for these labs (CR); official 1/2557 register {OLD_MR} PDF112–113 proves the comma-list old codes apply to mutually exclusive cohorts49–51/52–54. Prior completion satisfies both the current registrar PR timing and curriculum CR. No legacy credit-transfer equivalence is inferred.')} for lab,lecture in [('PHY1103','PHY1101'),('PHY1104','PHY1102')]]
# Do not mutate the published Science bundle. The integration migration must replace its obsolete
# MTH3610 block in both the global registry and sci-mathematics minor, as recorded in the audit.
base_rules={r['code']:copy.deepcopy(r) for r in old['globalRules']}
base_rules.update({r['code']:r for r in new_rules})
base_rules.update({r['code']:r for r in lab_replacements})
def refs(e):
 if not e:return set()
 if 'course' in e:return {e['course']}
 return set().union(*(refs(v) for key in ['all','any'] for v in e.get(key,[])))
def walk(rs):
 for q in rs:
  yield q
  yield from walk(q.get('children',[]))
  for o in q.get('options',[]):yield from walk(o['requirements'])
def closure(requirements):
 todo={c for q in walk(requirements) for c in q.get('codes',[])};found={}
 while todo:
  code=todo.pop()
  if code in found or code not in base_rules:continue
  rule=copy.deepcopy(base_rules[code]);found[code]=rule
  todo|=(refs(rule.get('prerequisite'))|refs(rule.get('corequisite')))-set(found)
 return sorted(found.values(),key=lambda x:x['code'])
common=[
 'BIO1105 CMS1103 RAM1111 RAM1301 MTH1101 @ge-thai:3',
 'BIO1106 CMS1104 MTH1102 PHY1105 @ge-adaptation:3 @ge-foreign:3 @ge-thinking:3',
 'PHY1106 MTH2001 MTH2103 @science-language:3 @ge-technology:3 @ge-civic:3',
]
plans={
 'A':common+[
  'MTH2104 MTH2106 MTH2205 MTH2206 @ge-culture:3 STA2003',
  '@ge-entrepreneur:3 MTH3204 MTH3206 @major-elective:3 @minor:3',
  'STA2004 MTH3403 @major-elective:3 @minor:6',
  'MTH3407 MTH4403 @major-elective:3 @minor:3 @free:6',
  'MTH4404 MTH4903 MTH4904 @major-elective:3 @minor:3'],
 'B':common+[
  'MTH2104 MTH2106 MTH2201 MTH2206 @ge-culture:3 STA2003',
  'MTH2205 @ge-entrepreneur:3 MTH3204 MTH3206 @major-elective:3',
  'STA2004 MTH3105 MTH3304 MTH3403 @major-elective:3',
  'MTH3107 MTH3407 MTH4203 @major-elective:3 @free:6',
  'MTH4403 MTH4404 MTH4903 MTH4904 @major-elective:3'],
 'C':common+[
  'MTH2106 MTH2206 MTH2604 MTH2205 @ge-culture:3 @ge-entrepreneur:3',
  'STA2003 MTH2104 MTH2605 MTH3604 @major-elective:3',
  'STA2004 MTH3606 MTH3608 MTH3610 @major-elective:3',
  'MTH3204 MTH3206 MTH3611 @major-elective:3 @free:6',
  'MTH3407 MTH4403 MTH4404 MTH4903 MTH4904'],
}
def plan(rows):
 entries=[]
 for ix,row in enumerate(rows):
  for token in row.split():
   e={'year':ix//2+1,'semester':str(ix%2+1)}
   if token.startswith('@'):
    id,credits=token[1:].split(':');e.update(requirementId=id,credits=int(credits))
   else:e.update(code=token,credits=cat[token]['credits'])
   entries.append(e)
 return entries
tracks=[]
for id,fixed_total,choice_total,pages in [('A',42,12,[22,23,24]),('B',57,12,[25,26]),('C',60,9,[27,28])]:
 required=fixed('major-required','วิชาบังคับ','Required major courses','MAJOR_REQ',mandatory[id],pages)
 assert required['credits']==fixed_total,(id,required['credits'])
 requirements=[copy.deepcopy(ge),copy.deepcopy(core),required,pool('major-elective','วิชาบังคับเลือก','Major electives','MAJOR_ELEC',choice_total,electives[id],pages)]
 if id=='A':requirements.append(copy.deepcopy(minor))
 requirements.append(copy.deepcopy(free))
 notes=[
  {'th':'MTH3506 และ MTH4607 ยังไม่แนะนำให้ลงทะเบียน เพราะเอกสารทางการระบุบุพวิชาไม่ตรงกัน วิชาเลือกอื่นยังเพียงพอสำหรับแผนนี้','en':'MTH3506 and MTH4607 are unavailable for new registration while official prerequisites conflict. Other verified electives can complete this track.'},
  {'th':'ยังไม่แนะนำ PHY3308 และ PHY4401 เป็นวิชาเลือกเสรี ระหว่างรอคำชี้แจงบุพวิชาจากคณะ ส่วน PHY1103 และ PHY1104 ต้องผ่าน PHY1101 และ PHY1102 ตามลำดับก่อนลงทะเบียน','en':'PHY3308 and PHY4401 remain unavailable as free electives pending prerequisite clarification. PHY1103 and PHY1104 require prior PHY1101 and PHY1102 respectively.'},
  {'th':'MTH3610 ต้องผ่าน MTH2206 ตามประกาศเปิดสอนภาค 2/2569 และตารางบุพวิชาในคู่มือ 2569','en':'MTH3610 requires MTH2206 under the current 2/2569 registrar table and the 2569 prerequisite appendix.'},
  {'th':'จัด MTH4903 หลังสะสมครบ 100 หน่วยกิต และต้องปรึกษาภาควิชาหรือผู้สอนก่อนลงทะเบียน MTH4904 ต้องได้รับความเห็นชอบจากภาควิชา','en':'MTH4903 is placed after 100 earned credits and requires department/instructor consultation. MTH4904 also requires department approval.'},
 ]
 if id=='A':notes.append({'th':'เลือกวิชาโทสาขาเดียวอย่างน้อย 15 หน่วยกิต ยกเว้นวิชา MTH หากวิชาโทที่เลือกกำหนดมากกว่า 15 หน่วยกิต ต้องเรียนให้ครบตามนั้น','en':'Choose one subject minor of at least 15 credits, excluding MTH courses. A larger published minor must be completed in full.'})
 if id=='C':notes.append({'th':'จัด MTH2605 หลัง MTH2206 ตามบุพวิชา แทนการเรียนภาคเดียวกันในแผนตัวอย่าง','en':'MTH2605 follows MTH2206 rather than sharing its semester in the printed example.'})
 t={'id':id,'name_th':'แผน '+{'A':'ก (มีวิชาโท)','B':'ข (ไม่มีวิชาโท)','C':'ค (ไม่มีวิชาโท)'}[id],'name_en':'Plan '+id+(' — with a minor' if id=='A' else ' — without a minor'),'requirements':requirements,'rules':closure(requirements),'plan':plan(plans[id]),'notes':notes}
 assert sum(r['credits'] for r in requirements)==129
 assert sum(e['credits'] for e in t['plan'])==129
 listed={e['code'] for e in t['plan'] if 'code'in e}
 compulsory={c for q in walk(requirements) if q['kind']=='required' for c in q.get('codes',[])}
 assert compulsory<=listed,(id,compulsory-listed)
 assert not(set(mandatory[id])&{'MTH3506','MTH4607','PHY1103','PHY1104'})
 assert sum(cat[c]['credits'] for c in electives[id] if c not in ['MTH3506','MTH4607'])>=choice_total
 tracks.append(t)
programme={'id':'central-science-mathematics','facultyId':'fac-sci','facultyName_th':'คณะวิทยาศาสตร์','facultyName_en':'Faculty of Science','name_th':'คณิตศาสตร์','name_en':'Mathematics','degree':'B.Sc.','campus':'central','totalCredits':129,'cohort':{'entryFrom':2569,'entryTo':2569,'note':'Verified for 2569 entrants. Two unresolved optional courses are held; no old-cohort equivalence is inferred.'},'sources':[source(2,3,4,21,22,23,24,25,26,27,28,29),source(2,7,32,97,126,127,128,137,138,139,158,163,url=MR30)],'tracks':tracks}
# Physics keeps every published choice, with explicit holds for current-cohort conflicts.
added_courses=[
 {'code':'ENG1001','credits':3,'name_th':'ประโยคภาษาอังกฤษพื้นฐานและศัพท์จำเป็นในชีวิตประจำวัน','name_en':'Basic English Sentences and Essential Vocabulary in Daily Life','source':source(41,note='Credits and title corroborated by current 2/2569 MR30 PDF68; registration is restricted to older cohorts.')},
 {'code':'ENG1002','credits':3,'name_th':'ประโยคภาษาอังกฤษและศัพท์ทั่วไป','name_en':'English Sentences and Vocabulary in General Use','source':source(41,note='Credits and title corroborated by current 2/2569 MR30 PDF68; registration is restricted to older cohorts.')},
]
cat.update({c['code']:c for c in added_courses})
physics_ge=setsource(copy.deepcopy(ge),[40,41])
physics_core=allgroup('core','วิชาแกน','Core subjects','CORE',[
 fixed('core-fixed','วิชาแกนบังคับ','Required core courses','CORE','BIO1105 BIO1106 CMS1103 CMS1104 MTH1101 MTH1102 MTH2103 PHY1101 PHY1102 PHY1103 PHY1104',[41]),
 pool('science-language','ภาษาสำหรับวิทยาศาสตร์','Science language','CORE',3,'ENG1001 ENG1002 ENS3101 SCI3001 ENS4101 SCI4001',[41],minCourses=1,maxCourses=1)], [41])
physics_required=codes(span([41,42],'กลุ่มวิชาบังคับ 38','4.2.3'))
physics_electives=codes(span([42,43],'4.2.3'))
physics_excluded=sorted((set(excluded)-{'MTH1003','MTH2601'})|{'ENG1001','ENG1002','PHY1105','PHY1106','PHY2306','PHY3406','PHY3202','PHY3302','PHY3900','PHY4501','PHY4503','PHY4508'})
physics_free=pool('free','วิชาเลือกเสรี','Free electives','FREE',6,None,[44],filter={'campus':'central','exclude':physics_excluded})
physics_free['source']=source(2,7,32,68,97,126,137,138,139,140,141,158,163,url=MR30,note='Current faculty/cohort restrictions, plus the Physics and Science exclusions in guide p44–45.')
physics_requirements=[physics_ge,physics_core,fixed('major-required','วิชาบังคับ','Required major courses','MAJOR_REQ',physics_required,[41,42]),pool('major-elective','วิชาบังคับเลือก','Major electives','MAJOR_ELEC',27,physics_electives,[42,43]),physics_free]
physics_rules=[]
def pre(code,pr,page=44,url=URL,note=None):
 cs=pr.split();e={'course':cs[0]} if len(cs)==1 else {'all':[{'course':c} for c in cs]}
 return {'code':code,'prerequisite':e,'source':source(page,url=url,note=note)}
for code,pr in {
 'PHY2101':'PHY1101 PHY1102 STA2003','PHY2201':'PHY1101','PHY2302':'PHY1102','PHY2303':'PHY2302','PHY2308':'PHY2303',
 'PHY2401':'MTH1102 PHY1102','PHY2402':'PHY2401','PHY2404':'PHY1102','PHY2601':'MTH1102 PHY1101','PHY2701':'PHY1102','PHY2702':'PHY1102',
 'PHY3204':'PHY2201 MTH2106','PHY3209':'PHY1102 MTH2103','PHY3306':'PHY3305',
}.items():physics_rules.append(pre(code,pr))
for code,pr in {
 'PHY3407':'PHY1101','PHY3501':'PHY2201 PHY2401','PHY3502':'PHY1102','PHY3503':'GLY1103','PHY3508':'PHY3501',
 'PHY3601':'MTH1102 PHY1102','PHY3801':'PHY3501','PHY3901':'PHY3407 PHY3501','PHY4201':'PHY2201 MTH2106',
 'PHY4302':'PHY2303','PHY4304':'PHY4302','PHY4504':'PHY3501','PHY4803':'PHY3508',
}.items():physics_rules.append(pre(code,pr,45))
physics_rules.append({'code':'PHY2304','corequisite':{'course':'PHY2302'},'source':source(44)})
for code,page in [('PHY4402',57),('PHY4509',58),('PHY4603',59),('PHY4801',59),('PHY4900',60)]:
 physics_rules.append(pre(code,'PHY3508',page,FULL_PHYSICS,f'Approved curriculum effective1/2565, council10January2565. Current course description explicitly gives PHY3508; PDF54 identifies PHY3508 (PHY4508). The current registrar retains the former code. For2569 entrants use the explicit current course requirement, not a credit-transfer equivalence.'))
for code in ['PHY4906','PHY4907']:
 physics_rules.append({'code':code,'consent':{'id':'physics-instructor-'+code.lower(),'name_th':'อาจารย์เห็นชอบให้ลงทะเบียน '+code,'name_en':'Instructor approved registration for '+code},'source':source(61,url=FULL_PHYSICS)})
physics_optional_blocks=[]
for code in ['PHY3308','PHY4401']:
 physics_optional_blocks.append({'code':code,'blockedReason':{'th':'เอกสารหลักสูตรยังระบุบุพวิชา PHY2301 ซึ่งสงวนให้ผู้เข้าเรียนรุ่นเก่า จึงรอคำชี้แจงก่อนแนะนำสำหรับรุ่น 2569','en':'The published prerequisite still names PHY2301, restricted to older entrants. Current-cohort prerequisite clarification is required.'},'source':source(52 if code=='PHY3308' else 57,url=FULL_PHYSICS,note='PHY2307 is explicitly labelled (PHY2301) on PDF48, but the prerequisite in this course description still names PHY2301. No automatic substitution is made.')})
physics_local_blocks=[{'code':code,'blockedReason':{'th':'มร.30 ปัจจุบันจำกัดรายวิชานี้สำหรับนักศึกษารุ่นเก่า ยังไม่ให้เลือกสำหรับผู้เข้าเรียน 2569','en':'The current registrar explicitly limits this course to older entrants; it is unavailable for2569 entrants.'},'source':source(page,url=MR30)} for code,page in [('ENG1001',68),('ENG1002',68),('PHY4503',140)]]
for code in ['PHY1105','PHY1106','PHY2306','PHY3406']:
 physics_local_blocks.append({'code':code,'blockedReason':{'th':'รายวิชานี้ไม่เปิดให้ผู้เรียนวิชาเอกฟิสิกส์','en':'This course is not open to Physics majors.'},'source':source(44 if code!='PHY3406' else 45)})
base_rules.update({r['code']:r for r in physics_rules+physics_optional_blocks+physics_local_blocks})
physics_plan=plan([
 'RAM1111 RAM1301 MTH1101 PHY1101 @ge-thai:3 @ge-adaptation:3',
 'CMS1103 MTH1102 PHY1102 @ge-foreign:3 @ge-thinking:3 @ge-technology:3',
 'BIO1105 CMS1104 MTH2103 PHY1103 PHY2201 PHY2401 @ge-civic:3',
 'BIO1106 MTH2106 PHY1104 PHY2302 PHY2307 PHY2601 @ge-culture:3',
 'PHY2304 PHY3209 PHY3407 PHY3501 @ge-entrepreneur:3 @science-language:3',
 'PHY3508 PHY3901 @major-elective:12',
 'PHY4900 PHY4907 @major-elective:12',
 'PHY4906 @major-elective:3 @free:6',
])
physics_track={'id':'standard','name_th':'หลักสูตรฟิสิกส์','name_en':'Physics programme','requirements':physics_requirements,'rules':closure(physics_requirements),'plan':physics_plan,'notes':[
 {'th':'PHY1103 และ PHY1104 ต้องผ่าน PHY1101 และ PHY1102 ตามลำดับก่อนลงทะเบียน รหัสบรรยายเก่าใน มร.30 เป็นเงื่อนไขคนละรุ่นเข้าเรียน','en':'PHY1103 and PHY1104 follow PHY1101 and PHY1102 respectively. Legacy lecture codes retained in the registrar refer to separate older entry cohorts.'},
 {'th':'PHY4900 และวิชาที่กำหนดกลศาสตร์ควอนตัม 1 ใช้ PHY3508 ตามคำอธิบายรายวิชาหลักสูตร 2565 ซึ่งระบุรหัสเดิม PHY4508 ไว้อย่างชัดเจน','en':'PHY4900 and the verified quantum-theory prerequisites use PHY3508 under the approved2565 course descriptions, which explicitly identify its former code PHY4508.'},
 {'th':'ยังไม่แนะนำ PHY3308, PHY4401 และ PHY4503 เนื่องจากเงื่อนไขรุ่นเข้าเรียนหรือบุพวิชายังขัดแย้งกัน วิชาเลือกอื่นยังเพียงพอครบ 27 หน่วยกิต','en':'PHY3308, PHY4401 and PHY4503 remain unavailable because of unresolved current-cohort prerequisites or eligibility. Other verified choices can meet all27 elective credits.'},
 {'th':'ENG1001 และ ENG1002 ในรายการภาษาเดิมสงวนให้ผู้เข้าเรียนรุ่นเก่าตาม มร.30 จึงให้เลือก ENS3101, SCI3001, ENS4101 หรือ SCI4001 แทน','en':'ENG1001 and ENG1002 are restricted to older entrants in the current registrar. Choose ENS3101, SCI3001, ENS4101 or SCI4001 for the language requirement.'},
 {'th':'PHY4906 และ PHY4907 ต้องได้รับความเห็นชอบจากอาจารย์ก่อนลงทะเบียน','en':'PHY4906 and PHY4907 require instructor approval before registration.'},
]}
assert physics_core['credits']==28
assert sum(r['credits'] for r in physics_requirements)==129
assert sum(e['credits'] for e in physics_plan)==129
assert physics_requirements[2]['credits']==38
assert len(physics_electives)==43
assert sum(cat[c]['credits'] for c in physics_electives if c not in ['PHY3308','PHY4401','PHY4503'])>=27
assert {c for q in walk(physics_requirements) if q['kind']=='required' for c in q.get('codes',[])}<={e['code'] for e in physics_plan if 'code'in e}
physics={'id':'central-science-physics','facultyId':'fac-sci','facultyName_th':'คณะวิทยาศาสตร์','facultyName_en':'Faculty of Science','name_th':'ฟิสิกส์','name_en':'Physics','degree':'B.Sc.','campus':'central','totalCredits':129,'cohort':{'entryFrom':2569,'entryTo':2569,'curriculumYear':2565,'note':'Verified2569 entrants using the approved2565 curriculum. Current-cohort course descriptions and conservative after-lecture lab timing are applied; no legacy credit-transfer equivalence is inferred.'},'sources':[source(8,40,41,42,43,44,45),source(4,26,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,url=FULL_PHYSICS),source(112,113,url=OLD_MR,note='Historical evidence of mutually exclusive cohort applicability only.'),source(2,7,32,68,97,126,137,138,139,140,141,158,163,url=MR30)],'tracks':[physics_track]}
# None of the supported versioned cohorts can use these old-cohort registrations,
# including through another degree's free pool. Physics-major exclusions stay local.
bundle={'programmes':[programme,physics],'courses':added_courses,'globalRules':physics_rules+physics_optional_blocks+[r for r in physics_local_blocks if r['code'] in ['ENG1001','ENG1002','PHY4503']],'globalRuleReplacements':[new_rules[0],*lab_replacements]}
output=ROOT/'server/data/curricula/remaining-maths-physics.json'
from preserve_historical_cohorts import preserve_historical_cohorts
preserve_historical_cohorts(bundle,output)
output.write_text(json.dumps(bundle,ensure_ascii=False,indent=2)+'\n')
summary={'programmes':2,'tracks':4,'total_credits_each':129,'held_programmes':[],'blocked_optional_courses':{'mathematics':['MTH3506','MTH4607'],'physics':['PHY3308','PHY4401','PHY4503','ENG1001','ENG1002']},'resolved_prerequisite':{'MTH3610':'MTH2206','PHY1103':'PHY1101','PHY1104':'PHY1102','PHY4900':'PHY3508'},'elective_pool_counts':{**{k:len(v) for k,v in electives.items()},'physics':len(physics_electives)},'mandatory_counts':{k:len(v) for k,v in mandatory.items()},'integration_required':'Apply MTH3610 and PHY1103/PHY1104 global/minor rule replacements; retain other explicit option blocks.'}
(ROOT/'scripts/curriculum-build/remaining-maths-physics-validation.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n');print(json.dumps(summary,ensure_ascii=False,indent=2))
