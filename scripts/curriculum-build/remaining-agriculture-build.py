"""Build verified Plant/Pest Agriculture paths; hold Animal's mandatory PR conflict.
Sources are public university documents, never student records. See research manifest.
"""
import copy,json,os,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
SRC=Path(os.environ.get('RU_SOURCE_ROOT',str(Path.home()/'Downloads/ข้อมูลราม-ส่วนกลางและภูมิภาค')))/'ส่วนกลาง/2 ข้อความหลักสูตรเต็ม (แก้ภาษาไทยแล้ว)/หลักสูตร-วิทยาศาสตร์.txt'
split=re.split(r'=== PAGE (\d+) ===',SRC.read_text());P={int(split[i]):split[i+1] for i in range(1,len(split),2)}
URL='https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf'
MR='http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf'
CAT={c['code']:c for c in json.loads((ROOT/'server/data/curricula/catalogue.json').read_text())['courses']}
SCIENCE_EXCLUDED='AGR1003 BIO1001 CMS1003 CMS1004 GLY1001 GLY1003 INT1004 MET1001 MET1003 MTH1103 MTH1104 PHY1001 PHY1002 PHY1003 PHY1004 PHY1005 PHY1006 PHY1008 SCI1001 SCI1002 SCI1003 STA1003'.split()
UNRESOLVED_PHYSICS=['PHY3308','PHY4401']
def src(*pages,note=None):return {'url':URL,'pages':list(pages),**({'note':note} if note else {})}
def codes(t):return list(dict.fromkeys(re.findall(r'^\s*([A-Z]{3}\d{4})\b',t,re.M)))
def section(ns,start,end=None):
 t='\n'.join(P[n] for n in ns);t=t[t.index(start):];return t[:t.index(end)] if end else t
def req(id,th,en,category,credits,kind='pool',cs=None,pages=(78,),**kw):return dict(id=id,name_th=th,name_en=en,category=category,credits=credits,kind=kind,source=src(*pages),**({'codes':cs.split() if isinstance(cs,str) else cs} if cs is not None else {}),**kw)
def fixed(id,th,en,category,cs,pages=(78,)):
 cs=cs.split() if isinstance(cs,str) else cs
 return req(id,th,en,category,sum(CAT[c]['credits'] for c in cs),'required',cs,pages)
def group(id,th,en,category,children,pages=(78,)):return req(id,th,en,category,sum(r['credits'] for r in children),'all',pages=pages,children=children)
def rule(code,pr=None,cr=None,page=82):return dict(code=code,source=src(page),**({'prerequisite':pr} if pr else {}),**({'corequisite':cr} if cr else {}))
def expr(s):
 cs=s.split();return {'course':cs[0]} if len(cs)==1 else {'all':[{'course':c} for c in cs]}
ram=[c for c in codes(P[77]+P[78]) if c.startswith('RAM')]
GE=[]
for id,th,en,cs in [('thai','ภาษาไทย','Thai',[c for c in ram if c in ['RAM1101','RAM1102','RAM1103']]),('foreign','ภาษาและวัฒนธรรมต่างประเทศ','Foreign language and culture',[c for c in ram if 1112<=int(c[3:])<=1128]),('technology','เทคโนโลยี','Technology',[c for c in ram if c in ['RAM1131','RAM1132']]),('adaptation','การปรับตัว','Adaptability',[c for c in ram if c in ['RAM1141','RAM1142']]),('thinking','ทักษะการคิด','Thinking',[c for c in ram if 1201<=int(c[3:])<=1204]),('entrepreneur','การเป็นผู้ประกอบการ','Entrepreneurship',[c for c in ram if 1211<=int(c[3:])<=1214]),('civic','พลเมืองและจิตอาสา','Citizenship',['RAM1302','RAM1303']),('culture','ศิลปะและวัฒนธรรม','Arts and culture',['RAM1311','RAM1312'])]:GE.append(req('ge-'+id,th,en,'GE',3,cs=cs,pages=(77,78),minCourses=1,maxCourses=1))
GE.extend([fixed('ge-english','ภาษาอังกฤษ','English','GE','RAM1111',(77,)),fixed('ge-morality','คุณธรรมคู่ความรู้','Morality and Knowledge','GE','RAM1301',(78,))])
science=codes(section([78],'(2.2)','(2.3)'))
core=codes(section([78,79],'(2.3)','(2.4)'))
electives=codes(section([80,81],'(2.5)','(3) หมวด'))
plant=codes(section([79],'- กลุ่มการผลิตพืช','- กลุ่มวิชาการผลิตสัตว์'))
pests=codes(section([79],'- กลุ่มวิชาการจัดการศัตรูพืช'))
common_rules=[{'code':'ATS4804','prerequisite':expr('ATF2003'),'source':{'url':'https://www.ru.ac.th/th/images/Mr30/1772764837.pdf','pages':[5]}}]
for c,pr in {'ATH3205':'ATH2203','ATH3208':'ATH2203','ATH4202':'ATH4201','ATH4304':'ATH2203 ATH4201',**{c:'ATM3601' for c in ['ATM3604','ATM3603','ATM3605','ATM3606','ATM3607','ATM4603','ATM4605','ATM4606','ATM4609']}}.items():common_rules.append(rule(c,expr(pr)))
for a,b in [('ATS4901','ATS4902'),('ATS4902','ATS4901'),('ATS4911','ATS4912'),('ATS4912','ATS4911')]:common_rules.append(rule(a,cr=expr(b)))
# Current registrar requirements supplement the degree guide, never create equivalences.
for c,pr,page in [('ATF3504','ATF2503',3),('ATF3506','ATF2503',3),('ATF3507','ATF2503',3),('ATF4507','ATF2503',3),('ATM4303','ATF2003',4),('ATS1005','BIO1105',5),('ATS3303','ATS3103',5),('PHY1106','PHY1105',138),('CMS1104','CMS1103',32)]:common_rules.append({'code':c,'prerequisite':expr(pr),'source':{'url':MR,'pages':[page]}})
for c in ['ATS4901','ATS4902','ATS4911','ATS4912']:
 common_rules.append({'code':c,'consent':{'id':'ci-'+c.lower(),'name_th':'ปรึกษาสาขาวิชาหรือผู้สอนก่อนลงทะเบียน '+c,'name_en':'Consult department or instructor before registering for '+c},'source':src(82)})
# The80-credit rule applies only to the explicitly selected free-elective route.
for c in ['ATS4901','ATS4902']:
 common_rules.append({'code':c,'whenRequirement':'free-apprenticeship','prerequisite':{'any':[{'earnedCredits':80},{'approval':{'id':'agriculture-apprenticeship-credit-waiver','name_th':'สาขาวิชาเทคโนโลยีการเกษตรเห็นชอบให้ฝึกงานก่อนสะสมครบ 80 หน่วยกิต','name_en':'Agricultural Technology department approved apprenticeship before80 earned credits'}}]},'source':src(81)})
common_rules.append({'code':'ATH4201','blockedReason':{'th':'บุพวิชาของ ATH4201 ในคู่มือหลักสูตรและ มร.30 ไม่ตรงกัน (ATS2301 กับ ATS3101) ยังไม่แนะนำจนกว่าคณะจะชี้แจง','en':'ATH4201 has conflicting compulsory prerequisites: ATS2301 in the degree guide versus ATS3101 in the current registrar list. Faculty clarification is needed.'},'source':src(82,note='Compare 1/2569 MR30 page4: ATH2203 and ATS3101. No equivalence inferred.')})
TRACKS=[]
for tid,th,en,cs,prefix,page in [('plant','การผลิตพืช','Plant Production',plant,'ATF',16),('pests','การจัดการศัตรูพืช','Pest Management',pests,'ATM',18)]:
 cap=[prefix+'4908',prefix+'4910'];mandatory=[c for c in cs if c not in cap]
 selected=[c for c in electives if c.startswith(('ATF','ATM','ATS')) and c not in ['ATS4901','ATS4902']]
 elective_options=[]
 for route,rth,ren in [('regular','วิชาเลือกทั่วไป ไม่เลือกคู่วิชาฝึกงาน','Regular electives without apprenticeship pair'),('major-apprenticeship','นับคู่วิชาฝึกงานเป็นวิชาเอกเลือก','Apprenticeship as major electives'),('free-apprenticeship','นับคู่วิชาฝึกงานเป็นวิชาเลือกเสรี','Apprenticeship as free electives')]:
  major=[req('major-other','วิชาเอกเลือกอื่น','Other major electives','MAJOR_ELEC',9 if route=='major-apprenticeship' else 15,cs=selected,pages=(80,81))]
  if route=='major-apprenticeship':major.append(fixed('major-apprenticeship','คู่วิชาฝึกงานทางการเกษตร','Agricultural apprenticeship pair','MAJOR_ELEC','ATS4901 ATS4902',(81,82)))
  free_req=fixed('free-apprenticeship','คู่วิชาฝึกงานทางการเกษตรเป็นวิชาเลือกเสรี','Apprenticeship pair as free electives','FREE','ATS4901 ATS4902',(81,82)) if route=='free-apprenticeship' else req('free','วิชาเลือกเสรี','Free electives','FREE',6,pages=(81,),filter={'campus':'central','exclude':['ATS4901','ATS4902',*SCIENCE_EXCLUDED,*UNRESOLVED_PHYSICS]})
  elective_options.append({'id':route,'name_th':rth,'name_en':ren,'requirements':[group('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',major,(80,81)),group('free','วิชาเลือกเสรี','Free electives','FREE',[free_req],(81,)) if route=='free-apprenticeship' else free_req]})
 capreq=req('capstone','ปัญหาพิเศษหรือฝึกงาน','Special project or practicum','MAJOR_REQ',3,cs=cap,pages=(79,),minCourses=1,maxCourses=1)
 rs=[group('ge','วิชาศึกษาทั่วไป','General education','GE',copy.deepcopy(GE),(77,78)),req('language','ภาษาต่างประเทศ','Foreign language','CORE',3,cs='ATS3010 ENG2001 ENG3101 ENS3101 ENS3201',minCourses=1,maxCourses=1),fixed('science-core','วิทยาศาสตร์และคณิตศาสตร์','Science and mathematics','CORE',science),fixed('agriculture-core','วิชาพื้นฐานเกษตร','Agricultural core','CORE',core,(78,79)),group('major-required','วิชาบังคับเฉพาะกลุ่ม','Required track subjects','MAJOR_REQ',[fixed('major-fixed','วิชาบังคับ','Compulsory courses','MAJOR_REQ',mandatory,(79,)),capreq],(79,)),req('elective-route','วิธีนับหน่วยกิตวิชาเลือกและฝึกงาน','Elective and apprenticeship route','MAJOR_ELEC',21,'select',pages=(80,81),options=elective_options)]
 rules=copy.deepcopy(common_rules)
 for family in ['ATF','ATH','ATM']:
  for suffix in ['4908','4909','4910']:
   c=family+suffix
   if family==prefix:rules.append({'code':c,'consent':{'id':'ci-'+c.lower(),'name_th':'ปรึกษาสาขาวิชาหรือผู้สอนก่อนลงทะเบียน '+c,'name_en':'Consult department or instructor before registering for '+c},'source':src(82)})
   else:rules.append({'code':c,'blockedReason':{'th':'วิชานี้กำหนดให้เรียนในกลุ่มวิชาเอกอื่น','en':'This course is restricted to its own agricultural specialisation.'},'source':src(82)})
 # Source-derived ordering; the pest seminar uses its verified requirement/CI code.
 semesters=[(1,'1','@ge-thai RAM1111 @ge-technology @ge-adaptation BIO1105 CMS1103'),(1,'2','@ge-foreign @ge-thinking RAM1301 @ge-civic @ge-culture BIO1106 CMS1104 PHY1105'),(2,'1','@ge-entrepreneur ATF2003 ATH2203 ATS2301 ATS2302 MTH1003 PHY1106'),(2,'2','ATM2301 ATF3005 ATS2103 ATS2303 ATS3804 @language SDM2002')]
 semesters += [(3,'1','ATF3006 ATF3503 ATM3601 ATS3103 ATS3104 @major-elective'),(3,'2','ATM3604 ATS3803 ATM4303 ATF4909 @free @free')] if tid=='plant' else [(3,'1','ATF3006 ATM3601 ATM3606 ATS3103 ATS3803 @major-elective'),(3,'2','ATM3604 ATM3608 ATM4303 ATM4909 @free @free')]
 semesters += [(4,'1','@capstone @major-elective @major-elective'),(4,'2','@major-elective @major-elective')]
 plan=[{'year':y,'semester':s,**({'requirementId':v[1:],'credits':3} if v.startswith('@') else {'code':v})} for y,s,items in semesters for v in items.split()]
 notes=[{'th':'วิชาเลือกเสรีไม่รวมวิชาที่ห้ามนักศึกษาคณะวิทยาศาสตร์ลงทะเบียน และ PHY3308/PHY4401 ที่ยังยืนยันบุพวิชาไม่ได้','en':'Free electives exclude courses prohibited for Science students and PHY3308/PHY4401 while their prerequisites remain unresolved.'},{'th':'รองรับกลุ่มการผลิตพืชและการจัดการศัตรูพืช กลุ่มการผลิตสัตว์ยังรอคำชี้แจงบุพวิชา ATH4201','en':'Plant Production and Pest Management are supported. Animal Production awaits clarification of ATH4201 prerequisites.'},{'th':'แผนใช้เงื่อนไข มร.30 เพิ่มเติม รวม MTH1101 สำหรับ PHY1105 และต้องผ่าน PHY1105 ก่อน PHY1106 วิชาเตรียมที่เข้าเกณฑ์นับในวิชาเลือกเสรีได้','en':'The plan also meets registrar prerequisites: MTH1101 for PHY1105, then PHY1105 before PHY1106. Eligible preparatory courses can count as free electives.'},{'th':'เลือกได้ว่าจะนับ ATS4901–ATS4902 เป็นวิชาเอกเลือกหรือวิชาเลือกเสรี ต้องเรียนคู่นี้ร่วมกันและปรึกษาผู้สอน หากนับเป็นเลือกเสรีต้องผ่านอย่างน้อย 80 หน่วยกิตหรือได้รับความเห็นชอบจากสาขาวิชา','en':'Choose whether ATS4901–ATS4902 count as major or free electives. The pair requires co-registration and instructor consultation. The free-elective route also requires80 earned credits or department approval.'}]
 if tid=='pests':notes.append({'th':'แผนใช้ ATM4909 ตามรายการวิชาบังคับและตารางอนุญาต หน้า 79 และ 82 ซึ่งตรงกับ มร.30 แทน ATF4909 ที่พิมพ์ไว้ในแผนตัวอย่างหน้า 18','en':'The plan uses ATM4909 from the compulsory-course and consent tables (pages79,82), corroborated by current MR30, instead of ATF4909 printed in the sample plan on page18.'})
 TRACKS.append({'id':tid,'name_th':th,'name_en':en,'requirements':rs,'rules':rules,'plan':plan,'notes':notes})
p={'id':'central-science-agriculture','facultyId':'fac-sci','facultyName_th':'คณะวิทยาศาสตร์','facultyName_en':'Faculty of Science','name_th':'เทคโนโลยีการเกษตร','name_en':'Agricultural Technology','degree':'B.Sc.','campus':'central','totalCredits':125,'cohort':{'entryFrom':2569,'entryTo':2569,'curriculumYear':2565,'note':'2569 entrants; verified Plant/Pest tracks only. Animal Production is withheld.'},'sources':[src(16,18,29,44,76,77,78,79,80,81,82),{'url':MR,'pages':[2,3,4,5,7,32,97,138,158,163],'note':'Current registrar corroboration and additional registration prerequisites.'}],'tracks':TRACKS}
for t in TRACKS:
 assert sum(r['credits'] for r in t['requirements'])==125
 assert sum(e.get('credits',CAT.get(e.get('code'),{}).get('credits',0)) for e in t['plan'])==125
 def walk(rs):
  for r in rs:
   assert all(c in CAT for c in r.get('codes',[])),(r['id'],set(r.get('codes',[]))-set(CAT))
   walk(r.get('children',[]))
   for o in r.get('options',[]):walk(o['requirements'])
 walk(t['requirements'])
from preserve_historical_cohorts import preserve_historical_cohorts
output=ROOT/'server/data/curricula/remaining-agriculture.json'
bundle=preserve_historical_cohorts({'programmes':[p],'courses':[]},output)
output.write_text(json.dumps(bundle,ensure_ascii=False,indent=2)+'\n')
print('Agriculture: 2 verified tracks, 125 credits each; Animal withheld.')
