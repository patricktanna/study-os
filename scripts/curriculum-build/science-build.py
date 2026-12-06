import os
"""Build audited 2569 Science curricula from the supplied corrected source.
No course or prerequisite is inferred from an example semester order.
Run with python3 scripts/curriculum-build/science-build.py. Output is self-contained JSON.
"""
import copy,csv,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
SRC=Path(os.environ.get('RU_SOURCE_ROOT', str(Path.home()/'Downloads/ข้อมูลราม-ส่วนกลางและภูมิภาค')))/'ส่วนกลาง'
raw=(SRC/'2 ข้อความหลักสูตรเต็ม (แก้ภาษาไทยแล้ว)/หลักสูตร-วิทยาศาสตร์.txt').read_text()
split=re.split(r'=== PAGE (\d+) ===',raw); P={int(split[i]):split[i+1] for i in range(1,len(split),2)}
URL='https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf'
MR30_169='https://www.ru.ac.th/th/images/Mr30/1772764837.pdf'
COS3110_REGISTRAR_RULE={'code':'COS3110','prerequisite':{'earnedCredits':100},'source':{'url':MR30_169,'pages':[37],'note':'1/2569 regular-term offering; at least 100 accumulated credits. Guide pp10/54 recommends summer after year 3 and requires the zero-credit internship; it does not prohibit regular-term registration.'}}
CAT={r['รหัสวิชา']:r for r in csv.DictReader((SRC/'1 รายวิชาแต่ละคณะ/รายวิชา-รวมทุกคณะ.csv').open(encoding='utf-8-sig'))}
CRED={c:int(r['หน่วยกิต']) for c,r in CAT.items() if r['หน่วยกิต'].isdigit()}
CRED.update({'BIO3801':3,'BID4901':1,'BOT4901':1,'MIC4901':1,'ZOO4901':1,'BID4902':3,'BOT4902':3,'MIC4902':3,'ZOO4902':3,'COS2209':3,'ELT3204':3,'ELT4409':4,'ENV3812':3,'ENV4717':1,'COS3110':0})
def src(*pages,note=None):
 d={'url':URL,'pages':list(pages)}
 if note:d['note']=note
 return d

def codes(s):return list(dict.fromkeys(re.findall(r'^[*\s]*([A-Z]{3}\d{4})\b',s,re.M)))
def span(pages,start=None,end=None):
 t='\n'.join(P[p] for p in pages)
 if start:t=t[t.index(start):]
 if end:t=t[:t.index(end)]
 return t

def req(id,th,en,cat,credits,kind='required',cs=None,pages=None,**kwargs):
 d=dict(id=id,name_th=th,name_en=en,category=cat,credits=credits,kind=kind,**kwargs)
 if cs is not None:d['codes']=cs.split() if isinstance(cs,str) else cs
 if pages:d['source']=src(*pages)
 return d

def fixed(id,th,en,cat,cs,pages):
 cs=cs.split() if isinstance(cs,str) else cs
 return req(id,th,en,cat,sum(CRED[c] for c in cs),cs=cs,pages=pages)
def pool(id,th,en,cat,n,cs,pages,**kw):return req(id,th,en,cat,n,'pool',cs,pages,**kw)
def allreq(id,th,en,cat,children,pages):return req(id,th,en,cat,sum(x['credits'] for x in children),'all',pages=pages,children=children)
def ge(pages,environment=False):
 t=span(pages); ram=[c for c in codes(t) if c.startswith('RAM')]
 choice=lambda id,th,en,cs:pool('ge-'+id,th,en,'GE',3,cs,pages,minCourses=1,maxCourses=1)
 groups=[choice('thai','ภาษาไทย','Thai language',[c for c in ram if c in ['RAM1101','RAM1102','RAM1103']]),fixed('ge-english','ภาษาอังกฤษ','English','GE','RAM1111'+(' RAM1112' if environment else ''),pages),choice('foreign','ภาษาและวัฒนธรรมต่างประเทศ','Foreign language and culture',[c for c in ram if 1112<=int(c[3:])<=1128 and (not environment or c!='RAM1112')]),choice('technology','ทักษะการใช้เทคโนโลยี','Technology skills',[c for c in ram if c in ['RAM1131','RAM1132']]),choice('adaptation','ทักษะการปรับตัว','Adaptability',[c for c in ram if c in ['RAM1141','RAM1142']])]
 groups += [fixed('ge-thinking','ทักษะการคิด','Thinking skills','GE','RAM1204',pages) if environment else choice('thinking','ทักษะการคิด','Thinking skills',[c for c in ram if 1201<=int(c[3:])<=1204]),choice('entrepreneur','ทักษะการเป็นผู้ประกอบการ','Entrepreneurship',[c for c in ram if 1211<=int(c[3:])<=1214]),fixed('ge-morality','คุณธรรมคู่ความรู้','Morality and Knowledge','GE','RAM1301',pages),choice('civic','การเป็นพลเมืองและจิตอาสา','Citizenship and volunteering',['RAM1302','RAM1303']),choice('culture','ศิลปะและวัฒนธรรม','Arts and culture',['RAM1311','RAM1312'])]
 return allreq('ge','วิชาศึกษาทั่วไป','General education','GE',groups,pages)
def free(pages,exclude=None):return pool('free','วิชาเลือกเสรี','Free electives','FREE',6,None,pages,filter={'campus':'central',**({'exclude':exclude} if exclude else {})})
def programme(key,en,th,total,pages,tracks):
 return dict(id='central-science-'+key,facultyId='fac-sci',facultyName_th='คณะวิทยาศาสตร์',facultyName_en='Faculty of Science',name_th=th,name_en=en,degree='B.Sc.',campus='central',totalCredits=total,cohort={'entryFrom':2569,'entryTo':2569,'note':'New entrants under the official 2569 guide; no automatic transfer-credit equivalence.'},sources=[src(*pages)],tracks=tracks)
def track(id,th,en,requirements):return dict(id=id,name_th=th,name_en=en,requirements=requirements,rules=[],plan=[],notes=[])
PROGRAMMES=[]

# Statistics: explicit combined elective pool; a single current-issues course at most.
sta_fixed=codes(span([31],'(2.1.1)'))
sdm_fixed=codes(span([32],'(2.1.2)','(2.2)'))
stat_electives=codes(span([32,33],'(2.2)','(3)'))
# The source's select-one current-issues group sits inside the four-course elective pool.
# Use explicit alternative pools so zero or one current-issues course can satisfy the 12 credits.
issues=['SDM4902','SDM4903','SDM4904']
other=[c for c in stat_electives if c not in issues]
sta_tracks=[]
for id,th,en,mandatory in [('statistics','สถิติศาสตร์','Statistics',sta_fixed),('data-management','วิทยาการจัดการข้อมูล','Data Science Management',sdm_fixed)]:
 allowed=[c for c in other if c not in mandatory]
 electives=req('major-elective','วิชาบังคับเลือก','Major electives','MAJOR_ELEC',12,'select',pages=[32,33],options=[{'id':'regular','name_th':'วิชาเลือกทั่วไป 4 วิชา','name_en':'Four regular elective courses','requirements':[pool('major-regular','วิชาเลือก','Electives','MAJOR_ELEC',12,allowed,[32,33],minCourses=4,maxCourses=4)]},{'id':'current-issues','name_th':'ประเด็นปัจจุบัน 1 วิชาและวิชาเลือก 3 วิชา','name_en':'One current-issues course and three regular electives','requirements':[pool('current-issue','ประเด็นปัจจุบัน','Current issues','MAJOR_ELEC',3,issues,[33],minCourses=1,maxCourses=1),pool('major-regular-with-issue','วิชาเลือกอื่น','Other electives','MAJOR_ELEC',9,allowed,[32,33],minCourses=3,maxCourses=3)]}])
 sta_tracks.append(track(id,th,en,[ge([30,31]),fixed('major-required','วิชาบังคับ','Required major courses','MAJOR_REQ',mandatory,[31,32]),electives,req('minor','วิชาโท','Minor','MINOR',15,'minor',pages=[33],excludedMinorIds=['sci-statistics']),free([33])]))
PROGRAMMES.append(programme('statistics','Statistics and Data Science Management','สถิติศาสตร์และวิทยาการจัดการข้อมูล',121,[5,6,30,31,32,33,34,87],sta_tracks))

chem_core=codes(span([36],'3.2.1','3.2.2'))
chem_languages=['ENS3101','SCI3001','ENS4101','SCI4001']
chem_fixed=codes(span([36,37],'3.2.2','เคมีสหวิทยาการ'))
chem_guided=codes(span([37],'เคมีสหวิทยาการ','3.2.3'))
chem_elective=codes(span([37,38],'3.2.3','3.3'))
chem_req=[ge([35,36]),allreq('core','วิชาแกน','Core subjects','CORE',[fixed('core-fixed','วิชาแกนบังคับ','Required core','CORE',[c for c in chem_core if c not in chem_languages],[36]),pool('science-language','ภาษาต่างประเทศสำหรับวิทยาศาสตร์','Science language','CORE',3,chem_languages,[36],minCourses=1,maxCourses=1)],[36]),allreq('major-required','วิชาเฉพาะด้านบังคับ','Required major subjects','MAJOR_REQ',[fixed('major-fixed','วิชาบังคับ','Compulsory courses','MAJOR_REQ',chem_fixed,[36,37]),pool('chemistry-guided','เคมีสหวิทยาการ','Chemistry guided electives','MAJOR_REQ',6,chem_guided,[37])],[36,37]),pool('major-elective','วิชาเฉพาะด้านเลือก','Major electives','MAJOR_ELEC',12,chem_elective,[37,38]),free([38])]
PROGRAMMES.append(programme('chemistry','Chemistry','เคมี',132,[7,35,36,37,38,39],[track('standard','เคมี','Chemistry',chem_req)]))

bio_core=codes(span([47],'2.1','2.2'))
bio_fixed=codes(span([47,48],'2.2','2.3'))
bio_choices=['BIO3801','STA2003','BID4901','BOT4901','MIC4901','ZOO4901','BID4902','BOT4902','MIC4902','ZOO4902']
bio_guided=codes(span([48],'2.3','2.4'))
bio_elective=codes(span([48,49,50],'2.4','3. หมวด'))
bio_req=[ge([46,47]),allreq('core','วิชาแกน','Core subjects','CORE',[fixed('core-fixed','วิชาแกนบังคับ','Required core','CORE',[c for c in bio_core if c not in chem_languages],[47]),pool('science-language-1','ภาษาวิทยาศาสตร์ 1','Science language 1','CORE',3,'ENS3101 SCI3001',[47],minCourses=1,maxCourses=1),pool('science-language-2','ภาษาวิทยาศาสตร์ 2','Science language 2','CORE',3,'ENS4101 SCI4001',[47],minCourses=1,maxCourses=1)],[47]),allreq('major-required','วิชาบังคับ','Required major','MAJOR_REQ',[fixed('major-fixed','วิชาบังคับร่วม','Common required courses','MAJOR_REQ',[c for c in bio_fixed if c not in bio_choices],[47,48]),pool('biostatistics','ชีวสถิติหรือหลักสถิติ','Biostatistics or statistics','MAJOR_REQ',3,'BIO3801 STA2003',[48],minCourses=1,maxCourses=1),pool('seminar','สัมมนา','Seminar','MAJOR_REQ',1,'BID4901 BOT4901 MIC4901 ZOO4901',[48],minCourses=1,maxCourses=1),pool('special-problem','ปัญหาพิเศษ','Special problem','MAJOR_REQ',3,'BID4902 BOT4902 MIC4902 ZOO4902',[48],minCourses=1,maxCourses=1)],[47,48]),pool('guided','วิชาบังคับเลือก','Guided electives','MAJOR_ELEC',6,bio_guided,[48]),pool('major-elective','วิชาเลือกทางชีววิทยา','Biology electives','MAJOR_ELEC',18,bio_elective,[48,49,50]),free([50])]
PROGRAMMES.append(programme('biology','Biology','ชีววิทยา',135,[9,46,47,48,49,50,51],[track('standard','ชีววิทยา','Biology',bio_req)]))

cs_core=codes(span([53],'วิชาแกน 15','วิชาเฉพาะด้าน 67'))
cs_groups=[('infrastructure','โครงสร้างพื้นฐานของระบบ','System infrastructure','COS1101 COS2103 COS2105 COS3104 COS3105 COS3109'),('software','เทคโนโลยีและวิธีการทางซอฟต์แวร์','Software technology and methods','COS1103 COS2101 COS2102 COS2204 COS4101 COS4311'),('applications','เทคโนโลยีเพื่องานประยุกต์','Application technology','COS2107 COS3401 COS4104 COS4105'),('hardware','ฮาร์ดแวร์และสถาปัตยกรรมคอมพิวเตอร์','Hardware and architecture','COS2108 COS3106'),('information','องค์การและระบบสารสนเทศ','Organisation and information systems','COS3103 COS3107 COS3108 COS3302 COS4106')]
cs_electives=codes(span([54],'วิชาเลือกเฉพาะหลักสูตร','6.3'))
cs_req=[ge([52,53]),fixed('core','คณิตศาสตร์และสถิติสำหรับวิทยาการคอมพิวเตอร์','Mathematics and statistics for computing','CORE',cs_core,[53]),allreq('major-required','วิชาเฉพาะด้าน','Specialist subjects','MAJOR_REQ',[fixed(*g[:3],'MAJOR_REQ',g[3],[53,54]) for g in cs_groups],[53,54]),fixed('internship','ฝึกงานภาคฤดูร้อน','Summer job training','NON_CREDIT','COS3110',[10,54]),pool('major-elective','วิชาเลือกเฉพาะหลักสูตร','Computer science electives','MAJOR_ELEC',9,cs_electives,[54]),free([54,55])]
PROGRAMMES.append(programme('computerscience','Computer Science','วิทยาการคอมพิวเตอร์',127,[10,52,53,54,55],[track('standard','วิทยาการคอมพิวเตอร์','Computer Science',cs_req)]))

mat_core=codes(span([57],'7.2.1','7.2.2'))
mat_fixed=codes(span([57,58],'- วิชาเอกบังคับ','- วิชาเอกเลือก'))
mat_ele=codes(span([58],'- วิชาเอกเลือก','7.3'))
PROGRAMMES.append(programme('materials','Materials Technology','เทคโนโลยีวัสดุ',121,[11,56,57,58,59],[track('standard','เทคโนโลยีวัสดุ','Materials Technology',[ge([56,57]),fixed('core','วิชาแกน','Core subjects','CORE',mat_core,[57]),fixed('major-required','วิชาเอกบังคับ','Required major','MAJOR_REQ',mat_fixed,[57,58]),pool('major-elective','วิชาเอกเลือก เซรามิก โลหะ หรือพอลิเมอร์','Ceramic, metal or polymer electives','MAJOR_ELEC',12,mat_ele,[58]),free([58])])]))

elt_core=codes(span([65],'9.2.1','9.2.2'))
elt_choices=['STA2003','SDM2002','ENS3101','SCI3001','ENG2002']
elt_fixed=codes(span([65,66],'9.2.2.1','9.2.2.2'))
elt_ele=codes(span([66],'9.2.2.2','9.3'))
PROGRAMMES.append(programme('electronics','Electronics Technology','เทคโนโลยีอิเล็กทรอนิกส์',123,[13,64,65,66,67],[track('standard','เทคโนโลยีอิเล็กทรอนิกส์','Electronics Technology',[ge([64,65]),allreq('core','วิชาแกน','Core subjects','CORE',[fixed('core-fixed','วิชาแกนบังคับ','Required core','CORE',[c for c in elt_core if c not in elt_choices],[65]),pool('statistics-choice','วิชาสถิติ','Statistics','CORE',3,'STA2003 SDM2002',[65],minCourses=1,maxCourses=1),pool('science-language','ภาษาวิทยาศาสตร์','Science language','CORE',3,'ENS3101 SCI3001 ENG2002',[65],minCourses=1,maxCourses=1)],[65]),fixed('major-required','วิชาเอกบังคับ','Required major','MAJOR_REQ',elt_fixed,[65,66]),pool('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',21,elt_ele,[66]),free([66])])]))

bit_core=codes(span([69],'2.1 กลุ่ม','2.2 กลุ่ม'))
bit_foundation=codes(span([69],'2.2.1','2.2.2 กลุ่ม'))
bit_fixed=codes(span([69,70],'2.2.2.1','2.2.2.2 กลุ่มวิชาเอกเลือก'))
bit_ele=codes(span([70,71],'2.2.2.2 กลุ่มวิชาเอกเลือก','3. หมวด'))
PROGRAMMES.append(programme('biotech','Biotechnology','เทคโนโลยีชีวภาพ',124,[14,68,69,70,71],[track('standard','เทคโนโลยีชีวภาพ','Biotechnology',[ge([68,69]),fixed('core','วิชาแกน','Core subjects','CORE',bit_core,[69]),fixed('foundation','วิชาพื้นฐานเฉพาะด้าน','Specialist foundations','CORE',bit_foundation,[69]),fixed('major-required','วิชาเอกบังคับ','Required major','MAJOR_REQ',bit_fixed,[69,70]),pool('major-elective','วิชาเอกเลือกจากกลุ่มเดียวหรือหลายกลุ่ม','Electives from one or more biotechnology groups','MAJOR_ELEC',15,bit_ele,[70,71]),free([71])])]))

env_core1=codes(span([73],'2.1.1','2.1.2'))
env_core2=codes(span([73],'2.1.2','2.2 กลุ่ม'))
env_major=codes(span([73,74],'2.2 กลุ่ม','\n2.3 กลุ่ม'))
env_ele1=codes(span([74],'2.3.1','2.3.2'))
env_ele2=codes(span([74],'2.3.2','3. หมวด'))
PROGRAMMES.append(programme('environment','Environmental Science','วิทยาศาสตร์สิ่งแวดล้อม',137,[15,72,73,74,75],[track('standard','วิทยาศาสตร์สิ่งแวดล้อม','Environmental Science',[ge([72,73],True),allreq('core','วิชาแกน','Core subjects','CORE',[fixed('science-core','วิทยาศาสตร์และคณิตศาสตร์','Science and mathematics','CORE',env_core1,[73]),fixed('specialist-science','วิทยาศาสตร์เฉพาะด้าน','Specialist science','CORE',env_core2,[73])],[73]),fixed('major-required','วิชาเฉพาะด้านบังคับ','Required specialist subjects','MAJOR_REQ',env_major,[73,74]),allreq('major-elective','วิชาบังคับเลือก','Guided electives','MAJOR_ELEC',[pool('science-elective','วิทยาศาสตร์และเทคโนโลยีสิ่งแวดล้อม','Environmental science and technology','MAJOR_ELEC',9,env_ele1,[74]),pool('management-elective','การจัดการสิ่งแวดล้อม','Environmental management','MAJOR_ELEC',3,env_ele2,[74])],[74]),fixed('fieldwork','ประสบการณ์ภาคสนามอย่างน้อย 150 ชั่วโมง','Fieldwork of at least 150 hours','PROFESSIONAL','ENV3901',[74]),free([74])])]))

ccs_core=codes(span([84],'(2.1)','(2.2)'))
ccs_fixed=codes(span([84,85],'(2.2)','(2.3)'))
ccs_ele=codes(span([85],'(2.3)','(2.4)'))
PROGRAMMES.append(programme('cosmetics','Cosmetic Chemistry and Natural Products','เคมีเครื่องสำอางและผลิตภัณฑ์ธรรมชาติ',127,[19,83,84,85,86],[track('standard','เคมีเครื่องสำอางและผลิตภัณฑ์ธรรมชาติ','Cosmetic Chemistry and Natural Products',[ge([83,84]),allreq('core','วิชาแกน','Core subjects','CORE',[fixed('core-fixed','วิชาแกนบังคับ','Required core','CORE',[c for c in ccs_core if c not in ['ENS3101','SCI3001']],[84]),pool('science-language','ภาษาวิทยาศาสตร์','Science language','CORE',3,'ENS3101 SCI3001',[84],minCourses=1,maxCourses=1)],[84]),fixed('major-required','วิชาเฉพาะด้านบังคับ','Required major','MAJOR_REQ',ccs_fixed,[84,85]),pool('major-elective','วิชาเฉพาะด้านเลือก','Major electives','MAJOR_ELEC',12,ccs_ele,[85]),fixed('professional-practicum','การฝึกประสบการณ์วิชาชีพ','Occupational practicum','PROFESSIONAL','CCS4802',[85]),free([85])])]))

# Published prerequisites, with the page and track scope retained.
def approval(id,th,en):return {'approval':dict(id=id,name_th=th,name_en=en)}
def expr(s):
 if isinstance(s,dict):return s
 if '|' in s:return {'any':[expr(v.strip()) for v in s.split('|')]}
 cs=s.split()
 return {'course':cs[0]} if len(cs)==1 else {'all':[{'course':c} for c in cs]}
def rules(table,page):
 out=[]
 for line in table.strip().splitlines():
  line=line.strip()
  if not line:continue
  cs,rest=line.split(':',1); d={'code':cs,'source':src(page)}
  pr,_,cr=rest.partition(';')
  if pr.strip():d['prerequisite']=expr(pr.strip())
  if cr.strip():d['corequisite']=expr(cr.strip())
  out.append(d)
 return out

def consent(code,page,th='ได้รับอนุญาตจากผู้สอน',en='Instructor approval'):
 return {'code':code,'consent':{'id':'ci-'+code.lower(),'name_th':th,'name_en':en},'source':src(page)}

STA_RULES=rules('''
STA3005:STA2004|STA2016
STA3102:STA3101
STA3301:STA2004
STA3302:STA2004
STA3303:STA2004|STA2016
STA4101:STA3102
STA4102:STA4101
STA4303:STA3101
STA4305:STA2004|STA2016
STA4307:STA3301
STA4309:STA3301
STA4407:STA2003
STA4502:STA3501
STA4909:STA3301 STA3302 STA3303 STA4307 STA4407
SDM2402:STA2004
SDM3101:STA2004 STA2103
SDM3103:SDM2001
SDM3105:STA2004
SDM3403:SDM3402
SDM3501:STA3101
SDM3502:SDM3501
''',34)
CMS_RULES=rules('''
CMS1102:CMS1101
CMS1107:CMS1101
CMS1108:CMS1102 CMS1107
CMS2201:CMS1102
CMS2202:CMS2201
CMS2207:CMS1108 CMS2201;CMS2202
CMS2303:CMS1102
CMS2307:CMS2303 CMS1108
CMS2401:CMS1102 MTH1102;CMS1108
CMS2402:;CMS2401
CMS3103:CMS2402
CMS3107:CMS2307 CMS3103
CMS3203:CMS2202
CMS3204:CMS2202
CMS3207:CMS2202 CMS2207
CMS3208:CMS3207 CMS3203
CMS3303:CMS2303
CMS3307:CMS2307 CMS3303
CMS3403:MTH1102
CMS3407:CMS2401
CMS3408:CMS2402
CMS3501:CMS2202
CMS3502:CMS3501
CMS4103:CMS3103 CMS3107
CMS4104:CMS3103 CMS3203
CMS4105:CMS3103
CMS4203:CMS3203
CMS4204:CMS3203
CMS4207:CMS3204 CMS3208
CMS4303:CMS3303
CMS4307:CMS3307 CMS4303
CMS4403:CMS3403
CMS4501:CMS3501;CMS3502
CMS4609:CMS3501;CMS3502
CMS4700:CMS2401
CMS4701:CMS2201 CMS2401
CMS4702:CMS2402 CMS3204
CMS4703:CMS2202
CMS4704:CMS2201
CMS4706:CMS3204
CMS4708:CMS2202
CMS4711:CMS2201
CMS4712:CMS2202
CMS4714:CMS2303;CMS3303
CMS4715:MTH1102 CMS2401
CMS4717:CMS3502
CMS4718:CMS2201
CMS4800:CMS2202 CMS2203 CMS3501
CMS4802:CMS2303 CMS3501
CMS4805:MTH1102
CMS4808:CMS2401 CMS3103 CMS3303 CMS3501
CMS4900:CMS2402 CMS3103 CMS3204 CMS3303 CMS3502
CMS4903:CMS4900
CMS5101:CMS4103
CMS5102:CMS4900
CMS5103:CMS2401 CMS2307 CMS2402 CMS3204 CMS4103
CMS5502:CMS3501
''',39)
CMS_RULES += [{'code':'CMS3507','prerequisite':{'all':[{'any':[{'course':'CMS2207'},{'course':'CMS2208'}]},{'course':'CMS3501'}]},'source':src(39)},consent('CMS3900',39)]
for r in CMS_RULES:
 if r['code']=='CMS5502':r['consent']={'id':'ci-cms5502-cms3507','name_th':'ผู้สอนอนุญาตตามเงื่อนไข CMS3507','name_en':'Instructor consent concerning CMS3507'}

COS_RULES=rules('''
COS1103:;COS1101
COS2101:COS1103
COS2102:COS2101
COS2103:COS2101
COS2105:COS1102
COS2107:COS1102
COS2108:COS1103
COS2204:COS2102
COS2208:COS2102
COS2209:COS2102
COS2210:COS2102
COS2212:COS2102
COS2213:COS1103
COS2214:COS2102
COS2215:COS2102
COS3101:COS1102
COS3103:COS2103
COS3104:COS2105
COS3105:COS2108
COS3106:COS1103
COS3107:COS3103
COS3108:COS3103
COS3109:COS2103
COS3301:COS2102
COS3302:COS3103
COS3303:COS3103
COS3304:COS2103
COS3401:COS2103
COS3402:COS2103
COS3502:COS2103
COS3603:COS2108
COS3604:COS3106
COS3605:COS3106
COS4101:COS3108
COS4102:COS2103
COS4103:COS3101 COS3109
COS4106:;COS4105
COS4305:COS4101
COS4306:COS4101
COS4307:COS4101
COS4310:COS3103
COS4311:COS2102 COS3108
COS4312:COS2103
COS4502:COS2103
COS4504:COS3104
COS4602:COS3106
COS4604:COS2108
COS4610:COS2102 COS3106
''',55)
MAT_RULES=rules('''
MTT2101:;MTH1101
MTT2102:;CMS1103
MTT2103:MTT2102
MTT2104:;CMS1103
MTT2201:CMS1103
MTT3109:MTH1101 CMS1103
MTT3110:MTT2102
MTT3203:MTT2201
MTT3204:MTT3203
MTT3208:;MTT3203
MTT3209:;MTT3204
MTT3301:MTT2102
MTT3302:MTT3301
MTT3304:;MTT3301
MTT3305:;MTT3302
MTT3401:;MTT2104
MTT3402:;MTT3401
MTT3403:;MTT2104
MTT3404:;MTT3401
MTT3405:;MTT3402
MTT3406:;MTT3403
MTT4901:MTT3203 MTT3301 MTT3401
MTT4902:MTT3203 MTT3301 MTT3401
MTT4903:MTT3203 MTT3301 MTT3401 MTT4901 MTT4902
MTT4601:MTT3203
MTT4603:MTT3203
MTT4702:MTT3301
MTT4703:MTT3301
MTT4705:MTT3301
MTT4706:MTT3301
MTT4707:MTT3301
MTT4806:MTT3401
MTT4807:MTT3401
MTT4808:MTT3401
MTT4809:MTT3401
''',59)+[consent('MTT3901',59)]
ELT_RULES=rules('''
ELT2101:MTH1101
ELT2105:ELT2101
ELT2106:ELT2105
ELT2108:ELT2101
ELT2109:ELT2108
ELT2110:ELT2101
ELT3103:ELT2105
ELT3105:ELT2101
ELT3107:ELT2105
ELT3108:ELT2108
ELT3109:ELT3103
ELT3201:ELT2105
ELT3204:ELT2105
ELT3205:ELT3204
ELT3303:ELT2110
ELT3311:ELT2105
ELT3312:ELT3311
ELT3313:ELT2105
ELT3314:ELT2105
ELT4103:ELT2105
ELT4203:ELT3204
ELT4204:ELT3204
ELT4309:ELT3311
ELT4405:ELT3311
ELT4406:ELT3204
ELT4409:ELT3204
ELT4410:ELT3204
ELT4411:ELT4410
ELT4603:ELT4409 ELT4410
ELT4605:ELT3204
ELT4606:ELT3105
ELT4607:ELT2105
ELT4608:ELT2105
ELT4609:ELT2105
''',67)+[consent('ELT4900',67),consent('ELT4901',67)]
for r in ELT_RULES:
 if r['code']=='ELT3303':r['source']=src(65,67,note='PR table uses ELT2107; p65 explicitly identifies current ELT2110 (ELT2107).')
BIT_RULES=rules('''
BIT3100:MIC2101
BIT2101:BIT2001 MIC2101 CMS3505
BIT2102:BIT2001 MIC2101 CMS3505
BIT3103:CMS3505
BIT3104:BIT3103
BIT3105:BIT2001
BIT3106:BIT2101 BIT2102
BIT3301:MIC2101
BIT3303:CMS3505
BIT3304:BIT3303
BIT3701:MIC2101
BIT4201:BIT2101
BIT4202:BIT2101 BIT4201
BIT4203:MIC2101 BIT2101
BIT4204:BIT2101
BIT4205:CMS3505 BIT3103
BIT4207:BIT3107
BIT4208:CMS3505 BIT3103
BIT4209:BIT2101
BIT4403:BIT2101
BIT4404:CMS3505 BIT2101
BIT4405:BIT2101
BIT4500:BIT2101
BIT4503:CMS3505 BIT3103
BIT4504:CMS3505 BIT2101
BIT4505:CMS3505
BIT4506:BIT2101
BIT4507:FDT2201 FDT2202
BIT4600:BIT3107
BIT4603:BIT3107
BIT4605:BIT3107
BIT4606:BIT3100 BIT3107
BIT4607:BIT3107
BIT4608:BIT3107
BIT4609:MIC2101
BIT4618:BIT3107 BIT4608
BIT4619:BIT4609
BIT4800:BIT2101 BIT3303
BIT4900:BIT2101 BIT2102 BIT4209
BIT4901:BIT2101 BIT2102 BIT3103 BIT3104
BIT4902:BIT2101 BIT2102 BIT3103 BIT3104
BIT4908:BIT3103 BIT3104 BIT3303 BIT4209
''',71)
ENV_RULES=rules('''
ENV2103:CMS1103
ENV2104:CMS1103
ENV2107:ENV2103
ENV2204:BIO1105 BIO1106;ENV2208
ENV2208:BIO1105 BIO1106;ENV2204
ENV2503:BIO1105 CMS1103
ENV2604:BIO1105 CMS1103
ENV3104:CMS2203
ENV3105:ENV2103
ENV3107:ENV3105
ENV3301:ENV2104
ENV3302:ENV2103 ENV2204
ENV3405:ENV3301 PHY1105
ENV3406:CMS2203
ENV3604:ENV2604
ENV4104:ENV2103
ENV4404:ENV3405
ENV4604:ENV2204 ENV3104 ENV3301 ENV3302 MTH1102 ENV3406
ENV4900:ENV3104 ENV3302 ENV3405 ENV3406
ENV4908:ENV2204 ENV2208 ENV3107 ENV3302 ENV3405 ENV3406
''',75)
CCS_RULES=rules('''
CCS1101:CMS1103
CCS2101:CCS1101
CCS2102:CCS1101
CCS2103:CCS1101
CCS2104:CMS1104
CCS2105:CCS2104;CCS2112
CCS2106:;CCS2102
CCS2107:CCS1101
CCS2108:CCS2107;CCS2101
CCS2109:CCS2102
CCS2112:CCS1101
CCS3105:CCS2102
CCS3106:CCS2102
CCS4101:CCS2102
CCS4509:;CCS4508
''',86)+[consent('CCS4501',86)]

# Biology's three-column table is transcribed row-wise from the original image.
BIO_RULES=rules('''
BID3202:BOT2101
BID3301:BIO2201
BID4201:BIO2201
BID4501:BIO2201 BOT3201
BID4801:BIO3401
BID4803:BOT2101 ZOO2101
BID4804:BIO2201
BIO1106:BIO1105
BIO2201:BOT2101;ZOO2101
BIO2402:BIO1106
BIO2701:BOT2101 ZOO2101
BIO2702:;BIO2701
BIO3201:BIO2201
BIO3202:BIO1106
BIO3401:BOT2101 MIC2101 ZOO2101
BIO3602:;BIO2701
BIO3703:BOT2101 ZOO2101
BIO3704:BIO2701
BIO4201:BIO2201
BIO4202:BOT2101 ZOO2101
BIO4204:BIO2201
BIO4301:BOT2101 ZOO2101
BIO4504:BIO1001|BIO1105
BIO4701:BIO2701
BIO4803:BOT2101 MIC2101 ZOO2101
BIO4804:MIC2101
BIO4805:BOT2101 MIC2101 ZOO2101
BOT2101:BIO1106
BOT2801:BOT2101
BOT3101:BOT2101
BOT3201:BIO2201
BOT3301:BOT2101
BOT3401:BOT2101
BOT3402:BIO3401 BOT2101
BOT3501:BOT2101
BOT3502:BOT2101
BOT3802:BOT2101
BOT3804:BOT2101
BOT3805:BOT2101
BOT4101:BOT2101
BOT4201:BIO2201
BOT4301:BOT2101
BOT4303:BOT2101
BOT4305:BOT2101
BOT4402:BOT2101
BOT4403:BOT2101
BOT4701:BIO2701
BOT4702:BIO2701
BOT4801:BOT2101
BOT4802:BOT3401 CMS1102
BOT4805:BOT2101
MIC2101:BIO1106
MIC3101:MIC2101
MIC3201:MIC2101
MIC3301:MIC2101
MIC3302:BOT2101
MIC3701:MIC3301 BIO2701
MIC3702:MIC2101;MIC3701
MIC3801:MIC2101
MIC3802:MIC2101 MIC3301
MIC3803:MIC2101
MIC3805:MIC2101
MIC3806:BOT2101 MIC3302
MIC4101:MIC3301 ZOO2101
MIC4504:MIC2101
MIC4505:MIC2101
MIC4801:MIC2101 CMS3501
MIC4804:MIC2101
MIC4805:MIC4804
MIC4807:MIC2101
MIC4808:MIC2101
ZOO2101:BIO1106
ZOO3201:BIO2201
ZOO3301:ZOO2101
ZOO3401:ZOO2101
ZOO3402:ZOO2101
ZOO3403:ZOO2101
ZOO3802:BIO2201
ZOO3803:ZOO2101
ZOO3804:;BIO2201
ZOO3805:;BIO2201
ZOO3806:ZOO2101
ZOO3807:ZOO2101
ZOO4201:BIO2201
ZOO4202:BIO2201
ZOO4206:BIO2201
ZOO4207:ZOO3802
ZOO4301:ZOO2101
ZOO4302:ZOO2101
ZOO4401:ZOO2101
ZOO4402:ZOO2101
ZOO4407:ZOO2101
ZOO4408:ZOO4401
ZOO4409:ZOO2101
ZOO4501:ZOO2101
ZOO4502:ZOO4501
ZOO4801:BIO2201 ZOO3401
ZOO4802:BIO2201
ZOO4804:ZOO3402
ZOO4806:ZOO3802|ZOO4501
ZOO4807:ZOO2101
''',51)
senior=approval('senior-standing','มีสถานะนักศึกษาชั้นปีสุดท้ายตามที่คณะรับรอง','Faculty-confirmed senior standing')
for c in 'BID4901 BID4902 BIO4203 BOT4901 BOT4902 MIC4901 MIC4902 ZOO4805 ZOO4901 ZOO4902'.split():
 BIO_RULES.append({'code':c,'prerequisite':{'any':[copy.deepcopy(senior),approval('ci-'+c.lower(),'ได้รับอนุญาตจากผู้สอน','Instructor approval')]},'source':src(51)})
BIO_RULES.append({'code':'BID4802','prerequisite':senior,'source':src(51)})
BIO_RULES.append({'code':'ZOO4406','prerequisite':{'any':[{'course':'ZOO2101'},approval('ci-zoo4406','ได้รับอนุญาตจากผู้สอน','Instructor approval')]},'source':src(51)})

# Programme-scoped rule sets, supplemented only with unambiguous shared foundation rules.
FOUNDATION_RULES=rules('''
MTH1102:MTH1101
PHY1102:PHY1101
PHY1103:;PHY1101
PHY1104:;PHY1102
PHY1106:;PHY1105
''',44)+[r for r in BIO_RULES if r['code'] in ['BIO1106','MIC2101']]
RULESETS={'statistics':STA_RULES+COS_RULES,'chemistry':CMS_RULES,'biology':BIO_RULES,'computerscience':COS_RULES,'materials':MAT_RULES,'electronics':ELT_RULES,'biotech':BIT_RULES,'environment':ENV_RULES,'cosmetics':CCS_RULES}
def walk_requirements(rs):
 for r in rs:
  yield r
  yield from walk_requirements(r.get('children',[]))
  for o in r.get('options',[]):yield from walk_requirements(o['requirements'])
def member_codes(t):return {c for r in walk_requirements(t['requirements']) for c in r.get('codes',[])}
for p in PROGRAMMES:
 key=p['id'].removeprefix('central-science-')
 for t in p['tracks']:
  members=member_codes(t)
  rr={r['code']:copy.deepcopy(r) for r in FOUNDATION_RULES+RULESETS[key] if r['code'] in members}
  if key=='statistics' and t['id']=='data-management':
   rr.update({c:consent(c,34,'ปรึกษาภาควิชาหรือผู้สอนสำหรับกลุ่มวิทยาการจัดการข้อมูล','Department or instructor approval for Data Science Management students') for c in ['SDM2403','SDM3303']})
  if key=='computerscience':rr['COS3110']=copy.deepcopy(COS3110_REGISTRAR_RULE)
  # MTT3901 is offered in regular term 1/2569 (MR30 p131), with CI.
  # Preserve summer in automatic plans without restricting manual registrations.
  if key=='materials':
   rr['MTT3901']['plannedTerms']=['S']
   rr['MTT3901']['source']['note']='Summer placement follows the Materials study plan, between Junior and Senior years. Existing cohort PR/CI retained.'
  if key=='environment':rr['ENV3901']={'code':'ENV3901','offeredTerms':['S'],'consent':{'id':'env3901-150h-placement','name_th':'ยืนยันสถานที่ฝึกงานและระยะเวลาอย่างน้อย 150 ชั่วโมง','name_en':'Confirm the placement and at least 150 fieldwork hours'},'source':src(74)}
  if key=='cosmetics':rr['CCS4802']={'code':'CCS4802','finalTermOnly':True,'source':src(19,85,note='Final semester in the recommended plan; six-credit occupational practicum.')}
  t['rules']=list(rr.values())

# Shared department rules are attached with prerequisite closure, not discarded
# merely because an enabling course is outside a degree's compulsory list.
FOUNDATION_RULES += rules('PHY1101:;MTH1101\nPHY1105:;MTH1101',44)
for r in FOUNDATION_RULES:
 if r['code']=='MTH1102':r['source']=src(29)
FDT_FOUNDATION=rules('FDT2201:PHY1105\nFDT2202:;FDT2201',63)
def references(e):
 if not e:return set()
 if 'course' in e:return {e['course']}
 return set().union(*(references(v) for k in ['all','any'] for v in e.get(k,[])))
def rule_closure(members,table):
 found={};pending=set(members)
 while pending:
  c=pending.pop()
  if c in found or c not in table:continue
  r=copy.deepcopy(table[c]);found[c]=r
  pending |= (references(r.get('prerequisite'))|references(r.get('corequisite')))-set(found)
 return list(found.values())
SCIENCE_EXCLUDED='GLY1001 GLY1003 MET1001 MET1003 PHY1001 PHY1002 PHY1003 PHY1004 PHY1005 PHY1006 PHY1008'.split()
for p in PROGRAMMES:
 key=p['id'].removeprefix('central-science-')
 for t in p['tracks']:
  generic={r['code']:r for r in FOUNDATION_RULES+CMS_RULES+COS_RULES+FDT_FOUNDATION}
  if key!='chemistry':generic['CMS2401']={'code':'CMS2401','prerequisite':expr('CMS1103 MTH1101'),'corequisite':expr('CMS1104'),'source':src(39,note='Explicit non-Chemistry-major branch.')}
  generic.update({r['code']:r for r in t['rules']})
  t['rules']=rule_closure(member_codes(t),generic)
  for r in t['requirements']:
   if r['id']=='free':r['filter']['exclude']=SCIENCE_EXCLUDED
  t['notes'].append({'th':'วิชาเลือกและวิชาโทต้องเลือกเอง แผนนี้จัดตามเงื่อนไขรายวิชาและยังต้องตรวจสอบการเปิดสอนแต่ละภาค','en':'Choose elective and minor options explicitly. This template follows published course rules; actual term availability still requires checking.'})

# Exact source plans, encoded as course entries or real requirement slots.
# @group:credits is a source choice slot, never an invented course code.
PLANS={
('statistics','statistics'):[
'RAM1111 @ge-thai:3 @ge-technology:3 @ge-adaptation:3 @ge-thinking:3',
'@ge-foreign:3 @ge-entrepreneur:3 RAM1301 @ge-civic:3 @ge-culture:3',
'SDM2004 STA2103 STA2401 SDM2001 STA2003',
'SDM2102 STA2004 STA3101 STA3302 STA3303 @major-elective:3',
'@minor:3 STA3102 STA3301 STA4303 @major-elective:3',
'@minor:3 @free:3 STA4101 STA4307 STA4309 @major-elective:3',
'@minor:6 STA4102 STA4407 @major-elective:3',
'@minor:3 @free:3 STA4901 STA4909'],
('statistics','data-management'):[
'RAM1111 @ge-thai:3 @ge-technology:3 @ge-adaptation:3 @ge-thinking:3',
'@ge-foreign:3 @ge-entrepreneur:3 RAM1301 @ge-civic:3 @ge-culture:3',
'SDM2004 STA2103 STA2401 COS1101 COS1103',
'SDM2102 STA2004 SDM2001 SDM2003 SDM2101 @major-elective:3',
'@minor:3 SDM3101 SDM3301 SDM3401 @major-elective:3',
'@minor:3 @free:3 SDM3102 SDM3104 SDM3303 @major-elective:3',
'@minor:6 SDM4101 SDM4301 @major-elective:3',
'@minor:3 @free:3 SDM4901 SDM4905'],
('chemistry','standard'):[
'CMS1101 MTH1101 PHY1101 RAM1111 @ge-thai:3 @ge-technology:3 @ge-adaptation:3',
'BIO1105 CMS1102 CMS1107 MTH1102 PHY1102 PHY1103 RAM1301 @ge-foreign:3 @ge-entrepreneur:3',
'BIO1106 CMS1108 CMS2201 CMS2303 CMS2401 PHY1104 @science-language:3 @ge-thinking:3',
'CMS2202 CMS2207 CMS2307 CMS2402 CMS3407 @ge-civic:3 @ge-culture:3',
'CMS3103 CMS3204 CMS3207 CMS3303 CMS3408 CMS3501 @major-elective:3',
'CMS3107 CMS3307 CMS3502 CMS3507 CMS4103 @major-elective:3 @free:3',
'CMS4806 CMS4808 CMS4900 @chemistry-guided:3 @major-elective:3',
'CMS4903 @chemistry-guided:3 @major-elective:3 @free:3'],
('biology','standard'):[
'BIO1105 CMS1101 MTH1101 RAM1111 @ge-thai:3 @ge-thinking:3 @ge-adaptation:3',
'BIO1106 CMS1102 CMS1107 MTH1102 PHY1101 RAM1301 @ge-foreign:3 @ge-entrepreneur:3',
'BOT2101 CMS1108 CMS2203 PHY1102 PHY1103 ZOO2101 @ge-culture:3 @ge-technology:3',
'BIO2201 BIO2701 CMS2208 MIC2101 PHY1104 @biostatistics:3 @science-language-1:3',
'BIO3401 BIO2702 CMS3501 BIO3704 @guided:3 @ge-civic:3 @science-language-2:3',
'BIO3602 CMS3507 @guided:3 @major-elective:6 @free:3',
'@seminar:1 @major-elective:6 @free:3',
'@special-problem:3 @major-elective:6'],
('computerscience','standard'):[
'COS1101 COS1103 MTH1101 RAM1111 @ge-thai:3 @ge-technology:3',
'COS1102 COS2101 MTH1201 RAM1301 @ge-foreign:3 @ge-adaptation:3',
'COS2102 COS2103 COS3106 STA2003 @ge-thinking:3 @ge-entrepreneur:3',
'COS2105 COS2107 COS2108 COS2204 @ge-civic:3 @ge-culture:3',
'COS3101 COS3103 COS3104 COS3105 @major-elective:3 @free:3',
'COS3107 COS3108 COS3109 COS3401 @major-elective:3 @free:3',
'COS3302 COS4101 COS4104 COS4311 @major-elective:3',
'COS4105 COS4106'],
('materials','standard'):[
'MTT2102 BIO1105 RAM1111 @ge-thai:3 @ge-technology:3 @ge-adaptation:3 @ge-thinking:3',
'CMS1103 MTT2103 @ge-foreign:3 @ge-entrepreneur:3 RAM1301 @ge-civic:3 @ge-culture:3',
'BIO1106 CMS1104 MTH1101 MTT2101 MTT2104 PHY1105 PHY1106 SDM2002',
'MTT2201 MTT3109 MTT3301 MTT3304 MTT3401 MTT3404',
'MTT3110 MTT3203 MTT3208 MTT3302 MTT3305 MTT3403 MTT3406',
'MTT3204 MTT3209 MTT3402 MTT3405 MTT4901 MTT4902',
'@major-elective:9 @free:3',
'MTT4903 @major-elective:3 @free:3'],
('electronics','standard'):[
'@ge-thai:3 RAM1111 RAM1301 MTH1101 ELT2108 ELT2111',
'@ge-foreign:3 @ge-technology:3 @ge-adaptation:3 ELT2101 ELT2109 @science-language:3',
'@ge-thinking:3 @ge-entrepreneur:3 CMS1103 ELT2105 PHY1105 @free:3',
'@ge-civic:3 @ge-culture:3 CMS1104 PHY1106 ELT2106 ELT2110 @free:3',
'@statistics-choice:3 ELT3103 ELT3204 ELT3311 ELT3313',
'ELT3105 ELT3205 ELT3303 ELT4103 @major-elective:6',
'ELT4409 ELT4410 ELT4411 ELT4900 @major-elective:6',
'ELT4901 @major-elective:9'],
('biotech','standard'):[
'BIT2001 BIO1105 CMS1103 RAM1111 @ge-thai:3 @ge-technology:3 @ge-adaptation:3 @ge-thinking:3',
'BIO1106 CMS1104 MTH1101 RAM1301 @ge-foreign:3 @ge-entrepreneur:3 @ge-civic:3 @ge-culture:3',
'CMS2203 CMS2305 MIC2101 PHY1105 SDM2002',
'BIT3100 CMS2208 CMS2308 CMS3505 FDT2201 FDT2202 PHY1106',
'BIT2101 BIT3301 BIT3107 CMS3508 @free:3',
'BIT2102 BIT3103 BIT3104 BIT3106 BIT3303 @major-elective:3',
'BIT4201 BIT4209 @major-elective:9',
'BIT4900 BIT4908 @major-elective:3 @free:3'],
('environment','standard'):[
'BIO1105 CMS1103 MTH1101 RAM1111 RAM1301 @ge-adaptation:3',
'BIO1106 CMS1104 MTH1102 PHY1105 RAM1112 RAM1204 @ge-entrepreneur:3',
'CMS2203 ENV2103 ENV2503 MIC2101 PHY1106 @ge-technology:3',
'CMS2208 ENV2104 ENV2107 ENV2204 ENV2208 ENV2604 SDM2002 @ge-culture:3',
'CMS3505 ENV3104 ENV3105 ENV3301 ENV3302 @ge-thai:3',
'CMS3508 ENV3107 ENV3405 ENV3406 ENV3604 @ge-civic:3 @ge-foreign:3',
'ENV4104 ENV4604 ENV4900 @science-elective:6 @free:3',
'ENV4404 ENV4908 @science-elective:3 @management-elective:3 @free:3'],
('cosmetics','standard'):[
'BIO1105 CMS1103 MTH1101 PHY1105 RAM1111 RAM1301 @ge-thai:3',
'BIO1106 CCS1101 CMS1104 PHY1106 @ge-foreign:3 @ge-civic:3 @ge-culture:3',
'CCS2101 CCS2102 CCS2104 CCS2106 CCS2107 @ge-thinking:3 @ge-entrepreneur:3 @ge-technology:3',
'CCS2103 CCS2105 CCS2108 CCS2109 CCS2111 CCS2112',
'CCS3101 CCS3105 CCS3107 @major-elective:4 MIC2101 @ge-adaptation:3',
'CCS3106 CCS3115 CCS4508 @major-elective:8 @science-language:3',
'CCS4101 CCS4509 @free:6',
'CCS4802']}

def parse_plan(semesters):
 out=[]
 for ix,s in enumerate(semesters):
  for token in s.split():
   d={'year':ix//2+1,'semester':str(ix%2+1)}
   if token.startswith('@'):
    id,c=token[1:].split(':');d.update(requirementId=id,credits=int(c))
   else:d.update(code=token,credits=CRED[token])
   out.append(d)
 return out

def move(plan,code,year,sem):
 e=next(x for x in plan if x.get('code')==code);e['year']=year;e['semester']=sem

def move_slot(plan,id,fromyear,fromsem,toyear,tosem):
 e=next(x for x in plan if x.get('requirementId')==id and x['year']==fromyear and x['semester']==fromsem);e['year']=toyear;e['semester']=tosem

for p in PROGRAMMES:
 key=p['id'].removeprefix('central-science-')
 for t in p['tracks']:
  plan=parse_plan(PLANS[(key,t['id'])]);t['plan']=plan
  if key=='statistics' and t['id']=='statistics':
   move(plan,'STA2004',2,'1');move(plan,'STA2401',2,'2')
   t['notes'].append({'th':'ย้าย STA2004 ก่อน STA3302 และ STA3303 ตามบุพวิชา หน้า 34','en':'STA2004 is placed before STA3302 and STA3303 to satisfy p34 prerequisites.'})
  if key=='chemistry':
   move(plan,'CMS4103',4,'1');move_slot(plan,'major-elective',4,'1',3,'2')
   t['notes'].append({'th':'จัด CMS4103 หลัง CMS3107 ตามบุพวิชา หน้า 39','en':'CMS4103 is placed after CMS3107 under the p39 prerequisite table.'})
  if key=='biology':
   free_slots=[x for x in plan if x.get('requirementId')=='free']
   for e,c,y,s in zip(free_slots,['CMS2201','CMS2202'],[2,2],['1','2']):e.clear();e.update(year=y,semester=s,code=c,credits=3)
   t['notes'].append({'th':'แผนที่จัดใหม่ใช้วิชาเลือกเสรี CMS2201 และ CMS2202 เพื่อให้ครบลำดับบุพวิชาของ CMS3501 ตามตารางภาควิชาเคมี ไม่ถือว่า CMS2203 ใช้แทน CMS2202 ได้','en':'This constructed plan uses free electives CMS2201 and CMS2202 to satisfy the Chemistry department prerequisite chain for CMS3501. It does not assume CMS2203 is equivalent to CMS2202.'})
  if key=='computerscience':plan.append(dict(year=3,semester='S',code='COS3110',credits=0))
  if key=='materials':
   move(plan,'CMS1103',1,'1');move_slot(plan,'ge-thinking',1,'1',1,'2')
   plan.append(dict(year=3,semester='S',code='MTT3901',credits=1))
   t['notes'].append({'th':'จัด CMS1103 พร้อม MTT2102 ตามเงื่อนไขวิชาควบ หน้า 59','en':'CMS1103 is placed alongside MTT2102 to satisfy the p59 corequisite.'})
  if key=='electronics':
   move(plan,'ELT2108',2,'1');move_slot(plan,'ge-technology',1,'2',1,'1')
   move(plan,'ELT2109',2,'2');move(plan,'ELT4411',4,'2')
   t['notes'].append({'th':'แก้ลำดับภาคเรียนให้ MTH1101 มาก่อน ELT2101 มาก่อน ELT2108 มาก่อน ELT2109 และ ELT4410 มาก่อน ELT4411 ตามหน้า 67','en':'Semester placement follows MTH1101 → ELT2101 → ELT2108 → ELT2109 and ELT4410 → ELT4411 from p67, correcting the example order.'})
  if key=='biotech':
   move(plan,'BIT3103',3,'1');move_slot(plan,'free',3,'1',3,'2');move(plan,'BIT3106',4,'1')
   t['notes'].append({'th':'จัด BIT3103 ก่อน BIT3104 และ BIT2102 ก่อน BIT3106 ตามบุพวิชา หน้า 71','en':'BIT3103 precedes BIT3104 and BIT2102 precedes BIT3106 under p71 rules.'})
  if key=='environment':plan.append(dict(year=3,semester='S',code='ENV3901',credits=1))
  if key=='cosmetics':t['notes'].append({'th':'หลักสูตรนี้ไม่รับนักศึกษาเทียบโอนในปีการศึกษา 2569','en':'This programme does not accept credit-transfer entrants in academic year 2569.'})
  plan.sort(key=lambda e:(e['year'],{'1':0,'2':1,'S':2}[e['semester']]))

MTH_RULES=rules('''
MTH1102:MTH1101
MTH2103:MTH1102
MTH2104:MTH2103
MTH2605:MTH2206
MTH3105:MTH2104
MTH3107:MTH2106
MTH3204:MTH2206
MTH3205:MTH2205
MTH3207:MTH2001
MTH3304:MTH2001 MTH2104
MTH3306:MTH3303
MTH3403:MTH2103
MTH3407:MTH2104 MTH2206
MTH3503:MTH2106
MTH3602:MTH2604
MTH3604:MTH2604
MTH3605:MTH3604
MTH3606:MTH2206
MTH3608:MTH2206 MTH3604
MTH3611:STA2003
MTH4303:MTH3303
MTH4304:MTH2103
MTH4403:MTH2104
MTH4404:MTH2104
MTH4405:MTH4404
MTH4407:MTH3407
MTH4506:MTH3107
MTH4608:MTH3606
''',29)
for c in ['MTH3506','MTH3610','MTH4607']:
 MTH_RULES.append(consent(c,29,'คณะยืนยันคุณสมบัติตามบุพวิชาของ '+c,'Faculty confirmed '+c+' prerequisite eligibility'))
 MTH_RULES[-1]['source']=src(23,26,28,29,note='Conflicting prerequisite definitions. No prerequisite is guessed; faculty confirmation is required before recommendation.')
MTH_RULES += [{'code':'MTH4903','prerequisite':{'earnedCredits':100},'source':src(29)},{'code':'MTH4904','prerequisite':{'earnedCredits':100},'consent':{'id':'department-mth4904','name_th':'ได้รับความเห็นชอบจากภาควิชาคณิตศาสตร์','name_en':'Mathematics department approval'},'source':src(29)}]

MINORS=[
{'id':'sci-mathematics','name_th':'คณิตศาสตร์','name_en':'Mathematics','facultyId':'fac-sci','campuses':['central'],'requirements':[pool('math-minor','วิชาคณิตศาสตร์ระดับ 2000 ขึ้นไป','Mathematics at level 2000 or above','MINOR',15,None,[87],filter={'prefixes':['MTH'],'minLevel':2000})],'rules':MTH_RULES,'topUp':{'filter':{'prefixes':['MTH'],'minLevel':2000}},'excludedProgramIds':['central-science-mathematics'],'source':src(87)},
{'id':'sci-statistics','name_th':'สถิติศาสตร์และวิทยาการจัดการข้อมูล','name_en':'Statistics and Data Science Management','facultyId':'fac-sci','campuses':['central'],'requirements':[fixed('stats-minor-fixed','วิชาโทบังคับ','Required minor courses','MINOR','STA2004 SDM2001 SDM2102',[87]),req('stats-minor-elective','เลือกกลุ่มสถิติศาสตร์หรือวิทยาการจัดการข้อมูล','Choose statistics or data management','MINOR',6,'select',pages=[87],options=[{'id':'sta','name_th':'สถิติศาสตร์','name_en':'Statistics','requirements':[pool('sta-upper','สถิติศาสตร์ระดับ 3000 ขึ้นไป','Statistics level 3000 or above','MINOR',6,None,[87],filter={'prefixes':['STA'],'minLevel':3000})]},{'id':'sdm','name_th':'วิทยาการจัดการข้อมูล','name_en':'Data Science Management','requirements':[pool('sdm-upper','วิทยาการจัดการข้อมูลระดับ 3000 ขึ้นไป','Data management level 3000 or above','MINOR',6,None,[87],filter={'prefixes':['SDM'],'minLevel':3000})]}])],'rules':STA_RULES,'topUp':{'filter':{'prefixes':['STA','SDM'],'minLevel':3000}},'excludedProgramIds':['central-science-statistics'],'homeMajorOverrides':[{'allCompulsoryCodes':['STA2004','SDM2001','SDM2102'],'requirements':[pool('stats-substitute','วิชา STA หรือ SDM ระดับ 3000 ขึ้นไปแทนวิชาที่บังคับในเอก','STA or SDM level 3000+ replacing courses compulsory in the home major','MINOR',15,None,[87],filter={'prefixes':['STA','SDM'],'minLevel':3000})]}],'source':src(87,note='No duplicate/same-content or jointly taught-and-examined courses may be counted twice.')},
{'id':'sci-computer-science','name_th':'วิทยาการคอมพิวเตอร์','name_en':'Computer Science','facultyId':'fac-sci','campuses':['central'],'requirements':[fixed('cs-minor-fixed','วิชาโทบังคับ','Required minor courses','MINOR','COS1101 COS1103 COS2101 COS2102 COS3103 COS3108',[87])],'rules':COS_RULES,'topUp':{'filter':{'prefixes':['COS']}},'excludedProgramIds':['central-science-computerscience'],'source':src(87)},
{'id':'sci-agricultural-technology','name_th':'เทคโนโลยีการเกษตร','name_en':'Agricultural Technology','facultyId':'fac-sci','campuses':['central'],'requirements':[fixed('agri-minor-fixed','วิชาโทบังคับ','Required minor courses','MINOR','ATS1000 ATS2001 ATS2002',[87]),pool('agri-minor-elective','วิชาโทเลือก','Minor electives','MINOR',9,'ATS1003 ATS2003 ATS2100 ATS3104 ATS3105 ATS3304 ATS3305 ATS4804',[87],minCourses=3)],'rules':[],'topUp':{'filter':{'prefixes':['ATS','ATF','ATM','ATH']}},'excludedProgramIds':['central-science-agriculture'],'source':src(87)}]

# Keep placement facts distinct from invented approval requirements.
for p in PROGRAMMES:
 for t in p['tracks']:
  for r in t['rules']:
   if r['code']=='ENV3901':r.pop('consent',None)
   if r['code']=='CCS4802':r.pop('finalTermOnly',None)
  if p['id']=='central-science-biology':
   move_slot(t['plan'],'ge-culture',2,'1',3,'2')
   move_slot(t['plan'],'science-language-1',2,'2',4,'1')
  t['plan'].sort(key=lambda e:(e['year'],{'1':0,'2':1,'S':2}[e['semester']]))
for r in MTH_RULES:
 if r['code']=='MTH4903':r['consent']={'id':'consult-mth4903','name_th':'ปรึกษาภาควิชาคณิตศาสตร์หรือผู้สอนก่อนลงทะเบียน','name_en':'Consult the Mathematics department or instructor before registration'}

# The replacement follows the same choose-one STA-or-SDM group rule printed above it.
MINORS[1]['homeMajorOverrides'][0]['requirements']=[req('stats-substitute','เลือกกลุ่ม STA หรือ SDM ระดับ 3000 ขึ้นไป','Choose STA or SDM at level 3000 or above','MINOR',15,'select',pages=[87],options=[{'id':prefix.lower(),'name_th':'กลุ่มวิชา '+prefix,'name_en':prefix+' subject group','requirements':[pool(prefix.lower()+'-substitute','วิชา '+prefix+' ระดับ 3000 ขึ้นไป',prefix+' level 3000 or above','MINOR',15,None,[87],filter={'prefixes':[prefix],'minLevel':3000})]} for prefix in ['STA','SDM']])]

for r in MTH_RULES:
 if r['code'] in ['MTH3506','MTH3610','MTH4607']:
  r.pop('consent',None)
  r['blockedReason']={'th':'ยังยืนยันบุพวิชาไม่ได้ เนื่องจากเอกสารทางการระบุไม่ตรงกัน ต้องรอคำชี้แจงจากคณะก่อนแนะนำให้ลงทะเบียน','en':'Official prerequisite definitions conflict. Faculty clarification is needed before this course can be recommended for registration.'}

# Only original-PDF verified missing/incorrect rows. Existing catalogue import is owned centrally.
RECOVERIES=[
('MTH4607','การลำดับขั้นตอน','Scheduling',3,23),
('BIO3801','ชีวสถิติ','Biostatistics',3,48),
('BID4901','สัมมนาทางความหลากหลายทางชีววิทยา','Seminar in Biodiversity',1,48),
('BOT4901','สัมมนาทางพฤกษศาสตร์','Seminar in Botany',1,48),
('MIC4901','สัมมนาทางจุลชีววิทยา','Seminar in Microbiology',1,48),
('ZOO4901','สัมมนาทางสัตววิทยา','Seminar in Zoology',1,48),
('BID4902','ปัญหาพิเศษทางความหลากหลายทางชีวภาพ','Special Problems in Biodiversity',3,48),
('BOT4902','ปัญหาพิเศษทางพฤกษศาสตร์','Special Problems in Botany',3,48),
('MIC4902','ปัญหาพิเศษทางจุลชีววิทยา','Special Problems in Microbiology',3,48),
('ZOO4902','ปัญหาพิเศษทางสัตววิทยา','Special Problems in Zoology',3,48),
('COS2209','การเขียนโปรแกรมภาษาซีชาร์ป','C# Programming',3,54),
('ELT3204','ออกแบบวงจรดิจิตอล','Digital Circuit Design',3,66),
('ELT4409','ไมโครคอนโทรลเลอร์แอพพลิเคชั่น','Microcontroller and Applications',4,66),
('COS3110','ฝึกงาน','Job Training',0,54)]
COURSES=[dict(code=c,name_th=th,name_en=en,credits=cr,source=src(pg)) for c,th,en,cr,pg in RECOVERIES]

# Structural and evidence-integrity verification. No statement about future offerings.
def validate_requirement(r):
 if r['kind']=='required':assert sum(CRED[c] for c in r['codes'])==r['credits'],(r['id'],'required credits')
 if r['kind']=='pool' and r.get('codes'):assert sum(CRED[c] for c in r['codes'])>=r['credits'],(r['id'],'insufficient pool')
 if r['kind']=='all':assert sum(c['credits'] for c in r['children'])==r['credits'],(r['id'],'child credits')
 if r['kind']=='select':
  for o in r['options']:assert sum(c['credits'] for c in o['requirements'])>=r['credits'],(r['id'],o['id'],'option credits')
 for c in r.get('children',[]):validate_requirement(c)
 for o in r.get('options',[]):
  for c in o['requirements']:validate_requirement(c)

def position(e):return (e['year']-1)*3+{'1':0,'2':1,'S':2}[e['semester']]
def plan_satisfies(expression,target,positions,allow_same=False):
 if not expression:return True
 if 'course' in expression:
  c=expression['course']
  if c not in positions:return None  # The user must select an eligible course into a choice slot.
  return positions[c]<=target if allow_same else positions[c]<target
 if 'any' in expression:
  a=[plan_satisfies(e,target,positions,allow_same) for e in expression['any']]
  return True if True in a else None if None in a else False
 if 'all' in expression:
  a=[plan_satisfies(e,target,positions,allow_same) for e in expression['all']]
  return False if False in a else None if None in a else True
 return None # Actual student approvals/credit standing must be checked at runtime.

assert len(PROGRAMMES)==9
assert sum(len(p['tracks']) for p in PROGRAMMES)==10
assert not any(p['id'] in {'central-science-mathematics','central-science-physics','central-science-food','central-science-agriculture'} for p in PROGRAMMES)
summary=[]
for p in PROGRAMMES:
 for t in p['tracks']:
  rs=list(walk_requirements(t['requirements']));ids=[r['id'] for r in rs]
  assert len(ids)==len(set(ids)),(p['id'],t['id'],'duplicate requirement id')
  assert sum(r['credits'] for r in t['requirements'])==p['totalCredits'],(p['id'],'degree total')
  for r in t['requirements']:validate_requirement(r)
  assert sum(e['credits'] for e in t['plan'])==p['totalCredits'],(p['id'],t['id'],'plan total')
  planned=[e['code'] for e in t['plan'] if e.get('code')]
  assert len(planned)==len(set(planned)),(p['id'],'duplicate planned code')
  compulsory={c for r in rs if r['kind']=='required' for c in r['codes']}
  assert compulsory<=set(planned),(p['id'],'missing compulsory plan rows',compulsory-set(planned))
  for e in t['plan']:
   if 'requirementId' in e:assert e['requirementId'] in ids,(p['id'],'unknown plan slot',e)
  positions={e['code']:position(e) for e in t['plan'] if e.get('code')}
  for r in t['rules']:
   if r['code'] not in positions:continue
   for k,co in [('prerequisite',False),('corequisite',True)]:
    result=plan_satisfies(r.get(k),positions[r['code']],positions,co)
    assert result is not False,(p['id'],t['id'],'invalid plan order',r['code'],k,r.get(k))
  summary.append({'programme':p['id'],'track':t['id'],'totalCredits':p['totalCredits'],'requirementNodes':len(rs),'explicitCourses':len(member_codes(t)),'rules':len(t['rules']),'planRows':len(t['plan'])})
for m in MINORS:
 for r in m['requirements']:validate_requirement(r)
GLOBAL_RULES=list({r['code']:copy.deepcopy(r) for r in FOUNDATION_RULES+CMS_RULES+COS_RULES+FDT_FOUNDATION+STA_RULES+BIO_RULES+MAT_RULES+ELT_RULES+BIT_RULES+ENV_RULES+CCS_RULES+MTH_RULES if r['code']!='CMS2401'}.values())
GLOBAL_RULES.append(copy.deepcopy(COS3110_REGISTRAR_RULE))
BUNDLE={'programmes':PROGRAMMES,'courses':COURSES,'minors':MINORS,'globalRules':GLOBAL_RULES}
out=ROOT/'server/data/curricula/science.json';out.parent.mkdir(parents=True,exist_ok=True)
from preserve_historical_cohorts import preserve_historical_cohorts
preserve_historical_cohorts(BUNDLE,out)
out.write_text(json.dumps(BUNDLE,ensure_ascii=False,indent=2)+'\n')
(ROOT/'scripts/curriculum-build/science-validation.json').write_text(json.dumps({'source':URL,'verified':summary,'minorCount':len(MINORS),'courseCorrections':len(COURSES),'checks':['degree and nested group credits','explicit pool capacity','all compulsory course credits','all compulsory plan entries','all plan slot references','no duplicate course entries','fixed-course PR/CR ordering','excluded broad programmes absent']},ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'output':str(out),'programmes':len(PROGRAMMES),'tracks':len(summary),'minors':len(MINORS),'corrections':len(COURSES),'totalRules':sum(s['rules'] for s in summary)},indent=2))
