import os
"""Build Education runtime data from the audited 2569 primary sources.
Only this generator's output and Education validation evidence are written.
"""
from pathlib import Path
from collections import defaultdict
import csv,json,re,copy,hashlib
ROOT=Path(__file__).resolve().parents[2]
SOURCE=Path(os.environ.get('RU_SOURCE_ROOT', str(Path.home()/'Downloads/ข้อมูลราม-ส่วนกลางและภูมิภาค')))/'ส่วนกลาง'
PDF=Path(os.environ.get('RU_DOWNLOADS', str(Path.home()/'Downloads')))/'ศึกษาศาสตร์.pdf'
URL='https://www.ru.ac.th/th/Center_study_plan/21/1774407882_07_69_v2.pdf'
MR='http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf'
# The supplied text preserves page boundaries and repairs the PDF's Thai font encoding.
raw=(SOURCE/'2 ข้อความหลักสูตรเต็ม (แก้ภาษาไทยแล้ว)/หลักสูตร-ศึกษาศาสตร์.txt').read_text()
# Use the inspected page extraction, with page count/content cross-check below.
parts=re.split(r'=== PAGE (\d+) ===',raw)
P={int(parts[i]):parts[i+1] for i in range(1,len(parts),2)}
assert len(P)==124
assert hashlib.sha256(PDF.read_bytes()).hexdigest()=='8c9b1f11899eeb181061a843d0cbf2ae67398b69a2e5bbfdba3be834ec35d0bb'
AUDIT=json.load(open(ROOT/'docs/research/programme-readiness-2026-12-04/parts/education.json'))
cat={r['รหัสวิชา']:r for r in csv.DictReader(open(SOURCE/'1 รายวิชาแต่ละคณะ/รายวิชา-รวมทุกคณะ.csv',encoding='utf-8-sig'))}
C={c:{'code':c,'name_th':r['ชื่อวิชา (ไทย)'],'name_en':r['ชื่อวิชา (อังกฤษ)'] or None,'credits':int(r['หน่วยกิต']) if r['หน่วยกิต'].isdigit() else None} for c,r in cat.items()}
for r in csv.DictReader(open(ROOT/'docs/research/ru-2569-gap-review/credits/credit-audit.csv',encoding='utf-8-sig')):
 if r['proposed_credit'] and r['course_code'] in C:C[r['course_code']]['credits']=int(r['proposed_credit'])
for r in csv.DictReader(open(ROOT/'docs/research/ru-2569-gap-review/names/name-audit.csv',encoding='utf-8-sig')):
 if r['name_th_staged'] and r['course_code'] in C:C[r['course_code']]['name_th']=r['name_th_staged']
def src(pages,note=None,url=URL):
 r={'url':url,'pages':list(pages) if not isinstance(pages,int) else [pages]}
 if note:r['note']=note
 return r
def txt(a,b=None):return '\n'.join(P[i] for i in range(a,(b or a)+1))
def codes(t):return list(dict.fromkeys(re.findall(r'(?m)^\s*[.*]*\s*([A-Z]{3}\d{4})\b',t)))
def between(a,b,start,end=None):
 t=txt(a,b);i=t.index(start);t=t[i+len(start):]
 if end:t=t[:t.index(end)]
 return codes(t)
def source_course(c,th,en,cr,page): C[c]={'code':c,'name_th':th,'name_en':en,'credits':cr,'source':src(page)}
# Exact missing rows and special credit values recovered from inspected primary layouts.
cor=json.load(open(ROOT/'docs/research/programme-readiness-2026-12-04/parts/education-source-corrections.json'))
for r in cor['corrections']:
 if 'fields' in r:
  f=r['fields'];source_course(r['course_code'],f['name_th'],f['name_en'],f['credits'],r['pdf_pages'])
  if r['course_code']=='DTL3408':C['DTL3408']['source']=src([51],'Credit 3 in current 2/2569 registrar; Thai title in curriculum PDF89.',MR)
source_course('CCH3105','ภาษาจีนเพื่อการทดสอบวัดระดับความรู้ภาษาจีน (HSK)','HSK Training for Chinese Testing',3,39)
# Add names/credits already accepted by the name audit even where the base consolidated CSV lacks a row.
for r in csv.DictReader(open(ROOT/'docs/research/ru-2569-gap-review/names/name-audit.csv',encoding='utf-8-sig')):
 if r['course_code'] not in C and r['name_th_staged'] and r['credits'].isdigit():
  C[r['course_code']]={'code':r['course_code'],'name_th':r['name_th_staged'],'name_en':r['official_offering_name_en'] or None,'credits':int(r['credits']),'source':src([int(r['source_pdf_page'])] if r['source_pdf_page'].isdigit() else [],url=r['source_url'])}
def R(id,th,en,category,credits,kind,codes_=None,pages=(),**kw):
 r={'id':id,'name_th':th,'name_en':en,'category':category,'credits':credits,'kind':kind,'source':src(pages)}
 if codes_ is not None:r['codes']=codes_
 r.update(kw);return r
def req(id,th,en,cat,codes_,pages,credits=None):
 unknown=[c for c in codes_ if c not in C]
 assert not unknown,(id,unknown)
 n=sum(C[c]['credits'] for c in codes_)
 assert credits is None or n==credits,(id,n,credits,codes_)
 return R(id,th,en,cat,n,'required',codes_,pages)
def pool(id,th,en,cat,cr,codes_,pages,**kw):
 assert len(codes_)==len(set(codes_)),id
 assert all(c in C for c in codes_),(id,[c for c in codes_ if c not in C])
 assert sum(C[c]['credits'] for c in codes_)>=cr,(id,cr)
 return R(id,th,en,cat,cr,'pool',codes_,pages,**kw)
def all_(id,th,en,cat,children,pages):return R(id,th,en,cat,sum(c['credits'] for c in children),'all',pages=pages,children=children)
def free(pages,exclude=None):return R('free','วิชาเลือกเสรี','Free electives','FREE',6,'pool',pages=pages,filter={'campus':'central',**({'exclude':exclude} if exclude else {})})
def ge24(pages):
 return all_('ge','วิชาศึกษาทั่วไป','General education','GE',[
 req('ge-english','ภาษาอังกฤษ','English','GE',['RAM1111'],pages,3),req('ge-morality','คุณธรรมคู่ความรู้','Morality and knowledge','GE',['RAM1301'],pages,3),
 pool('ge-thai','ภาษาไทย','Thai language','GE',3,['RAM1101','RAM1103'],pages,minCourses=1,maxCourses=1),
 pool('ge-language','ภาษาทางเลือก','Alternative language','GE',3,['RAM1112','RAM1113','RAM1122','RAM1124','RAM1126','RAM1127'],pages,minCourses=1,maxCourses=1),
 pool('ge-technology','ทักษะการใช้เทคโนโลยี','Technology skills','GE',3,['RAM1131','RAM1132'],pages,minCourses=1,maxCourses=1),
 pool('ge-thinking','ทักษะการคิด','Thinking skills','GE',3,['RAM1201','RAM1203'],pages,minCourses=1,maxCourses=1),
 pool('ge-civic-values','คุณค่าวิทยาศาสตร์ ศิลปะ วัฒนธรรมและกฎหมาย','Science, culture and law','GE',3,['RAM1213','RAM1302','RAM1303','RAM1312'],pages,minCourses=1,maxCourses=1),
 pool('ge-personal','การปรับตัวและลักษณะบุคคล','Personal development','GE',3,['RAM1141','RAM1211'],pages,minCourses=1,maxCourses=1)],pages)
def ge30(pages):
 groups=[('thai','ภาษาไทย','Thai language',['RAM1101','RAM1102','RAM1103']),('language','ภาษาทางเลือก','Alternative language',[f'RAM{i}' for i in [1112,1113,1114,1115,1116,1117,1118,1119,1121,1122,1123,1124,1125,1126,1127,1128]]),('technology','ทักษะการใช้เทคโนโลยี','Technology skills',['RAM1131','RAM1132']),('personal','การปรับตัวและลักษณะบุคคล','Personal development',['RAM1141','RAM1142']),('thinking','ทักษะการคิด','Thinking skills',[f'RAM{x}' for x in range(1201,1205)]),('entrepreneur','ทักษะผู้ประกอบการ','Entrepreneurship',[f'RAM{x}' for x in range(1211,1215)]),('citizenship','การเป็นพลเมือง','Citizenship',['RAM1302','RAM1303']),('culture','ศิลปะและวัฒนธรรม','Arts and culture',['RAM1311','RAM1312'])]
 return all_('ge','วิชาศึกษาทั่วไป','General education','GE',[req('ge-english','ภาษาอังกฤษ','English','GE',['RAM1111'],pages,3),req('ge-morality','คุณธรรมคู่ความรู้','Morality and knowledge','GE',['RAM1301'],pages,3)]+[pool('ge-'+id,th,en,'GE',3,cc,pages,minCourses=1,maxCourses=1) for id,th,en,cc in groups],pages)
PROFBASE='EDU1202 EDU1401 EDU2103 EDU2505 EDU2604 EDU2606 EDU3308 EDU3607 EDU4309'.split()
def professional(pair,pages,placement='400',extra=None):
 family={'400':['EDU4000','EDU4001','EDU4002','EDU4003'],'441':['EDU4410','EDU4411','EDU4412','EDU4413'],'460':['EDU4600','EDU4601','EDU4602','EDU4603'],'470':['EDU4705','EDU4706','EDU4707','EDU4708'],'471':['EDU4711','EDU4712','EDU4713','EDU4714']}[placement]
 return req('professional','วิชาชีพครู','Teaching profession','PROFESSIONAL',PROFBASE+family+pair,pages,42)
PROGRAMMES=[]
def add_program(key,tracks,degree='B.Ed.'):
 a=next(a for a in AUDIT if a['id']=='central-education-'+key)
 assert a['source_readiness']=='ready'
 for t in tracks:assert sum(r['credits'] for r in t['requirements'])==a['total_credits'],(key,t['id'],sum(r['credits'] for r in t['requirements']))
 PROGRAMMES.append({'id':a['id'],'facultyId':'fac-edu','facultyName_th':'ศึกษาศาสตร์','facultyName_en':'Education','name_th':a['name_th'],'name_en':a['name_en'],'degree':degree,'campus':'central','totalCredits':a['total_credits'],'cohort':{'entryFrom':2569,**({'curriculumYear':a['cohort']['curriculum_revision_be']} if a['cohort']['curriculum_revision_be'] else {}),'note':'Current 2569 entrant guide; no historical cohort equivalence inferred.'},'sources':[src(a['plan_pages']+a['requirements_pages'])],'tracks':tracks})
def track(id,th,en,requirements,pages):return {'id':id,'name_th':th,'name_en':en,'requirements':requirements,'rules':[],'plan':[],'_planPages':pages}
# B.Ed. common structure; course membership is extracted only inside exact programme headings.
def std_major(a,b,required_credits,elective_credits,required_marker='2.2.1 วิชาเอกบังคับ',elective_marker='2.2.2 วิชาเอกเลือก'):
 t=txt(a,b);start=t.index(required_marker);end=t.index(elective_marker,start)
 rc=codes(t[start:end]);ec=codes(t[end:t.index('3. หมวดวิชาเลือกเสรี',end)])
 return req('major-required','วิชาเอกบังคับ','Required major courses','MAJOR_REQ',rc,list(range(a,b+1)),required_credits),pool('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',elective_credits,ec,list(range(a,b+1)))
ed=[]
for id,th,en,a,b,pair,plan in [
 ('elementary','การประถมศึกษา','Elementary Education',30,33,['CEE3000','CEE3210'],4),('english','ภาษาอังกฤษ','English',34,36,['CEN3000','CEN3312'],5),('chinese','ภาษาจีน','Chinese',37,39,['CCH3000','CCH3302'],6),('social','สังคมศึกษา','Social Studies',40,43,['CSO3000','CSO3302'],7),('mathematics','คณิตศาสตร์','Mathematics',44,47,['CMA3000','CMA3311'],8),('computer','คอมพิวเตอร์ศึกษา','Computer Education',48,51,['CCE3000','CCE3209'],9)]:
 major,elec=std_major(a,b,48,21)
 if id=='social':
  e1=between(42,43,'1) กลุ่มที่ 1 เลือกเรียนจำนวน 12 หน่วยกิต','2) กลุ่มที่ 2 เลือกเรียนจำนวน 9 หน่วยกิต')
  e2=between(43,43,'2) กลุ่มที่ 2 เลือกเรียนจำนวน 9 หน่วยกิต','3. หมวดวิชาเลือกเสรี')
  elec=all_('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',[pool('major-elective-1','กลุ่มที่ 1','Group 1','MAJOR_ELEC',12,e1,[42]),pool('major-elective-2','กลุ่มที่ 2','Group 2','MAJOR_ELEC',9,e2,[43])],[42,43])
 ed.append(track(id,th,en,[ge24([a,a+1]),professional(pair,list(range(a,b+1))),major,elec,free([b])],[plan]))
add_program('education',ed)
for key,th,en,a,b,cr,ec,pair,plan,rm,em in [
 ('early-childhood','การศึกษาปฐมวัย','Early Childhood Education',52,55,57,9,['CEC3000','CEC3002'],10,'วิชาเอกบังคับ 57 หน่วยกิต หน่วยกิต','วิชาเอกเลือก 9 หน่วยกิต หน่วยกิต'),
 ('art','ศิลปศึกษา','Art Education',56,58,51,18,['CAE3000','CAE3243'],11,'2.2.1 วิชาเอกบังคับ','2.2.2 วิชาเอกเลือก'),
 ('thai','ภาษาไทย','Thai Education',59,62,51,18,['CTH3000','CTH3130'],12,'2.2.1 วิชาเอกบังคับ','2.2.2 วิชาเอกเลือก')]:
 major,elec=std_major(a,b,cr,ec,rm,em)
 add_program(key,[track('standard',th,en,[ge24([a,a+1]),professional(pair,list(range(a,b+1))),major,elec,free([b])],[plan])])
# General science electives have five independent credit requirements, including a fixed 8-credit set.
major,_=std_major(63,66,48,20)
sci=[]
for id,th,en,start,end,cr in [
 ('math-tech','คณิตศาสตร์และเทคโนโลยี','Mathematics and technology','กลุ่มวิชาคณิตศาสตร์และเทคโนโลยี เลือก 3 หน่วยกิต','กลุ่มวิชาเคมี',3),
 ('chemistry','เคมี','Chemistry','กลุ่มวิชาเคมี เลือก 3 หน่วยกิต','กลุ่มวิชาชีววิทยา',3),
 ('biology','ชีววิทยา','Biology','กลุ่มวิชาชีววิทยา เลือก 3 หน่วยกิต','กลุ่มวิชาฟิสิกส์',3),
 ('physics','ฟิสิกส์','Physics','กลุ่มวิชาฟิสิกส์ เลือก 3 หน่วยกิต','กลุ่มวิชาวิทยาศาสตร์ทั่วไป',3),
 ('general','วิทยาศาสตร์ทั่วไป','General science','กลุ่มวิชาวิทยาศาสตร์ทั่วไป เลือก 8 หน่วยกิต','3. หมวดวิชาเลือกเสรี',8)]:
 cc=between(65,66,start,end)
 sci.append((req if id=='general' else pool)('major-elective-'+id,th,en,'MAJOR_ELEC',cc,[65,66],cr) if id=='general' else pool('major-elective-'+id,th,en,'MAJOR_ELEC',cr,cc,[65,66]))
add_program('general-science',[track('standard','วิทยาศาสตร์ทั่วไป','General Science Education',[ge24([63,64]),professional(['CSC3903','CSC3904'],[64]),major,all_('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',sci,[65,66]),free([66])],[13])])
def sports_ge(page,health=False):
 g=ge24([page]);g['children']=[req('ge-language','ภาษาและวัฒนธรรมอังกฤษ','English language and culture','GE',['RAM1112'],[page],3) if c['id']=='ge-language' else c for c in g['children']]
 if health:next(c for c in g['children'] if c['id']=='ge-civic-values')['codes'].remove('RAM1213')
 return g
pbase=between(72,73,'2.2.1 วิชาเอกบังคับ 58 หน่วยกิต หน่วยกิต','กลุ่มกีฬาไทย 4 หน่วยกิต')
phymajor=all_('major-required','วิชาเอกบังคับ','Required major courses','MAJOR_REQ',[
 req('major-fixed','วิชาเอกบังคับรายวิชา','Required courses','MAJOR_REQ',pbase,[72,73],50),
 pool('thai-sports','กีฬาไทย','Thai sports','MAJOR_REQ',4,['PED2401','PED2402','PED2403'],[73],minCourses=2,maxCourses=2),
 pool('coaching','ผู้ฝึกสอนและผู้ตัดสิน','Coaching and refereeing','MAJOR_REQ',4,['PED2505','PED2507','PED2509','PED2511'],[73],minCourses=2,maxCourses=2)], [72,73])
phyelec=all_('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',[
 pool('physical-theory','วิชาเลือกทฤษฎี','Theory electives','MAJOR_ELEC',3,between(73,73,'ก. เลือกเรียน 3 หน่วยกิต','ข. เลือกเรียน 12 หน่วยกิต'),[73]),
 pool('physical-sports','วิชาเลือกกีฬา','Sports electives','MAJOR_ELEC',12,codes(txt(73).split('ข. เลือกเรียน 12 หน่วยกิต')[1]),[73])],[73])
add_program('physical',[track('standard','พลศึกษา','Physical Education',[sports_ge(71),professional(['PED3701','PED3702'],[72],placement='470'),phymajor,phyelec,free([74])],[14])])
hreq=between(77,77,'วิชาเอกบังคับ 33 หน่วยกิต หน่วยกิต','วิชาเอกเลือก 6 หน่วยกิต')+['HED3505']
healthmajor=req('health-required','วิชาเอกสุขศึกษาบังคับ','Required health education','MAJOR_REQ',hreq,[15,73,77],33)
healthmajor['source']['note']='The 33-credit heading on PDF77 omits HED3505 from its rows; the own-track plan PDF15 explicitly includes HED3505(3), whose course definition is on PDF73.'
healthreq=[sports_ge(76,True),professional(['HED3701','HED3702'],[77],placement='471'),healthmajor,
 pool('health-elective','วิชาเอกสุขศึกษาเลือก','Health education electives','MAJOR_ELEC',6,between(77,78,'วิชาเอกเลือก 6 หน่วยกิต หน่วยกิต','2.2.2 กลุ่มวิชาพลศึกษา'),[77,78]),
 req('physical-required','วิชาเอกพลศึกษาบังคับ','Required physical education','MAJOR_REQ',between(78,78,'วิชาเอกบังคับ 30 หน่วยกิต หน่วยกิต','วิชาเอกเลือก 10 หน่วยกิต'),[78],30),
 all_('physical-elective','วิชาเอกพลศึกษาเลือก','Physical education electives','MAJOR_ELEC',[
 pool('coaching','ผู้ฝึกสอนและผู้ตัดสิน','Coaching and refereeing','MAJOR_ELEC',4,['PED2505','PED2507','PED2509','PED2511'],[78],minCourses=2,maxCourses=2),
 pool('physical-sports','วิชาพลศึกษาเลือก','Physical education choices','MAJOR_ELEC',6,between(78,79,'กลุ่มวิชาพลศึกษาเลือก 6 หน่วยกิต หน่วยกิต','3. หมวดวิชาเลือกเสรี'),[78,79])],[78,79]),free([79])]
add_program('health-physical',[track('standard','สุขศึกษาและพลศึกษา','Health and Physical Education',healthreq,[15])])
# Measurement: a 6-credit practicum/research choice plus an explicit student-selected minor.
merbase=between(85,86,'2.2.1 วิชาเอกบังคับ 27 หน่วยกิต','2.2.2 วิชาเอกเลือก')
mermajor=all_('major-required','วิชาเอกบังคับ','Required major courses','MAJOR_REQ',[
 req('major-fixed','วิชาเอกบังคับรายวิชา','Required courses','MAJOR_REQ',[c for c in merbase if c not in ['MER4404','MER4903']],[85,86],21),
 pool('placement-project','ฝึกงานหรือโครงการวิจัย','Practicum or research project','MAJOR_REQ',6,['MER4404','MER4903'],[18,86],minCourses=1,maxCourses=1)],[85,86])
add_program('measurement',[track('standard','การวัดผล การประเมินผล และการวิจัยทางการศึกษา','Measurement, Evaluation and Research in Education',[
 ge30([84,85]),req('foundation','วิชาชีพพื้นฐาน','Professional foundation','CORE',between(85,85,'2.1 กลุ่มวิชาชีพพื้นฐาน 30 หน่วยกิต','2.2 กลุ่มวิชาเฉพาะสาขา'),[85],30),mermajor,
 pool('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',15,between(86,86,'2.2.2 วิชาเอกเลือก 15 หน่วยกิต','2.3 กลุ่มวิชาโท'),[86]),
 R('minor','วิชาโท','Minor','MINOR',18,'minor',pages=[86],excludedMinorIds=['education-measurement']),free([86])],[18])],'B.A.')
dtlbase=between(88,89,'วิชาเอกบังคับ 60 หน่วยกิต','วิชาเอกเลือก 27 หน่วยกิต')
add_program('digital',[track('standard','เทคโนโลยีดิจิทัลและนวัตกรรมการเรียนรู้','Digital Technology and Learning Innovation',[
 ge30([87,88]),all_('major-required','วิชาเอกบังคับ','Required major courses','MAJOR_REQ',[
 req('major-fixed','วิชาเอกบังคับรายวิชา','Required courses','MAJOR_REQ',[c for c in dtlbase if c not in ['DTL4702','DTL4801']],[88,89],54),
 pool('placement-project','โครงงานหรือฝึกงาน','Project or internship','MAJOR_REQ',6,['DTL4702','DTL4801'],[89],minCourses=1,maxCourses=1)],[88,89]),
 pool('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',27,between(89,90,'วิชาเอกเลือก 27 หน่วยกิต','หมวดวิชาเลือกเสรี 6 หน่วยกิต'),[89,90],minCourses=9,maxCourses=9),free([90])],[19])],'B.A.')
for key,th,en,a,b,cr,pair,plan,rm,em in [
 ('lifelong','การศึกษาตลอดชีวิต','Lifelong Education',91,93,45,['EDL3000','EDL3118'],20,'วิชาเอกบังคับ 45 หน่วยกิต หน่วยกิต','วิชาเอกเลือก 18 หน่วยกิต หน่วยกิต'),
 ('special','การศึกษาพิเศษ','Special Education',94,96,48,['EDS3000','EDS3118'],21,'2.2.1 วิชาเอกบังคับ','2.2.2 วิชาเอกเลือก')]:
 major,elec=std_major(a,b,cr,18,rm,em)
 add_program(key,[track('standard',th,en,[ge24([a,a+1]),professional(pair,[a+1],placement='441'),major,elec,free([b])],[plan])])
agr=between(98,99,'1) วิชาเอกบังคับ 27 หน่วยกิต','2) วิชาเอกเลือก')
ind=between(99,100,'1) วิชาเอกบังคับ 27 หน่วยกิต','2) วิชาเอกเลือก')
agrel=between(99,99,'2) วิชาเอกเลือกให้เลือกเรียนไม่น้อยกว่า 13 หน่วยกิต','2.2.2 วิชาเอกอุตสาหกรรมศึกษา')
indel=between(100,100,'2) วิชาเอกเลือกให้เลือกเรียนไม่น้อยกว่า 13 หน่วยกิต','หมายเหต')
add_program('industrial-agriculture',[track('dual','เทคโนโลยีอุตสาหกรรมและเกษตรศึกษา','Industrial Technology and Agricultural Education',[
 ge24([97,98]),professional(['VEM3600','VEM3010'],[98],placement='460'),
 req('agriculture-required','วิชาเอกเกษตรศึกษาบังคับ','Required agricultural education','MAJOR_REQ',agr,[98,99],27),
 all_('agriculture-elective','วิชาเอกเกษตรศึกษาเลือก','Agricultural education electives','MAJOR_ELEC',[
 pool('agriculture-choice','ปรัชญาอาชีพหรือเทคนิคฝึกอบรม','Career philosophy or training','MAJOR_ELEC',2,['VEM1002','VEM3302'],[99,100],minCourses=1,maxCourses=1),
 req('agriculture-guidance','การแนะแนวการประกอบอาชีพ','Career guidance','MAJOR_ELEC',['VEM3304'],[100],2),
 pool('agriculture-other','วิชาเลือกเกษตรศึกษาอื่น','Other agricultural electives','MAJOR_ELEC',9,[c for c in agrel if c not in ['VEM1002','VEM3302','VEM3304']],[99,100])],[99,100]),
 req('industrial-required','วิชาเอกอุตสาหกรรมศึกษาบังคับ','Required industrial education','MAJOR_REQ',ind,[99],27),
 all_('industrial-elective','วิชาเอกอุตสาหกรรมศึกษาเลือก','Industrial education electives','MAJOR_ELEC',[
 req('industrial-specified','จริยธรรมและการสอนยุคดิจิทัล','Ethics and digital instruction','MAJOR_ELEC',['VEM3306','VEM3308'],[100],4),
 pool('industrial-other','วิชาเลือกอุตสาหกรรมศึกษาอื่น','Other industrial electives','MAJOR_ELEC',9,[c for c in indel if c not in ['VEM3306','VEM3308']],[100])],[100]),free([100])],[22,23])])
# All 45 Home Economics elective credits must come from ONE named pool.
homeoptions=[]
for id,th,en,start,end in [
 ('cooking','การประกอบอาหาร','Cooking','1) กลุ่มวิชาการประกอบอาหาร','2) กลุ่มวิชาอาหารและโภชนาการ'),
 ('nutrition','อาหารและโภชนาการ','Food and Nutrition','2) กลุ่มวิชาอาหารและโภชนาการ','3) กลุ่มวิชาสิ่งทอและเครื่องนุ่งห่ม'),
 ('textiles','สิ่งทอและเครื่องนุ่งห่ม','Textiles and Clothing','3) กลุ่มวิชาสิ่งทอและเครื่องนุ่งห่ม','4) กลุ่มวิชาคหกรรมศาสตร์ทั่วไป'),
 ('general','คหกรรมศาสตร์ทั่วไป','General Home Economics','4) กลุ่มวิชาคหกรรมศาสตร์ทั่วไป','2.4 วิชาฝึกประสบการณ์วิชาชีพ')]:
 homeoptions.append({'id':id,'name_th':th,'name_en':en,'requirements':[pool('home-electives-'+id,th,en,'MAJOR_ELEC',45,between(103,105,start,end),[103,104,105],minCourses=15)]})
homereq=[ge30([101,102]),req('foundation','วิชาชีพพื้นฐานทางคหกรรมศาสตร์','Home economics foundation','CORE',between(102,102,'2.1 วิชาพื้นฐานทางคหกรรมศาสตร์ 18 หน่วยกิต','2.2 วิชาเอกบังคับ'),[102],18),
 req('major-required','วิชาเอกบังคับ','Required major courses','MAJOR_REQ',between(102,103,'2.2 วิชาเอกบังคับ 27 หน่วยกิต','2.3 วิชาเอกเลือก'),[102,103],27),
 R('major-elective','กลุ่มวิชาเอกเลือก','Choose one elective subject group','MAJOR_ELEC',45,'select',pages=[103,104,105],options=homeoptions),
 req('placement','ฝึกประสบการณ์วิชาชีพ','Professional training','PROFESSIONAL',['HEC4007'],[105],6),free([105])]
add_program('home',[track('standard','คหกรรมศาสตร์','Home Economics',homereq,[24])],'B.A.')
geocore=between(115,116,'2. วิชาแกน 66 หน่วยกิต','3. วิชาเอก 27 หน่วยกิต')
add_program('geography',[track('standard','ภูมิศาสตร์','Geography',[
 ge30([114,115]),all_('foundation','วิชาพื้นฐานเฉพาะด้าน','Subject foundation','CORE',[
 req('foundation-english','ภาษาอังกฤษพื้นฐาน','English foundation','CORE',['ENG2001'],[115],3),
 pool('foundation-science','พื้นฐานวิทยาศาสตร์และคณิตศาสตร์','Science and mathematics foundation','CORE',3,['BIO1105','CMS1103','MTH1101','PHY1001'],[115],minCourses=1,maxCourses=1)],[115]),
 req('major-required','วิชาแกน','Core geography courses','MAJOR_REQ',[c for c in geocore if c!='GEO4900'],[115,116],66),
 req('noncredit-internship','ฝึกงานภาคบังคับไม่นับหน่วยกิต','Compulsory non-credit internship','NON_CREDIT',['GEO4900'],[27,116],0),
 pool('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',27,between(116,116,'3. วิชาเอก 27 หน่วยกิต','3. หมวดวิชาเลือกเสรี'),[116]),free([116],['GEO2401'])],[27])],'B.S.')
assert len(PROGRAMMES)==14
# Shared published minors (PDF117–121). No source-defined subject choice is silently selected.
MINORS=[]
def minor(id,th,en,requirements,pages,**kw):
 m={'id':id,'name_th':th,'name_en':en,'facultyId':'fac-edu','campuses':['central'],'requirements':requirements,'source':src(pages),'rules':[]};m.update(kw);MINORS.append(m);return m
foundreq=between(117,117,'1) วิชาโทบังคับ 9 หน่วยกิต หน่วยกิต','2) วิชาโทเลือก')
foundelec=codes(txt(117).split('2) วิชาโทเลือกไม่น้อยกว่า 9 หน่วยกิต สามารถเลือก')[1])
minor('education-foundation','พื้นฐานการศึกษา','Foundations of Education',[
 req('minor-foundation-required','วิชาโทบังคับ','Required minor courses','MINOR',foundreq,[117],9),pool('minor-foundation-elective','วิชาโทเลือก','Minor electives','MINOR',9,foundelec,[117])],[117],topUp={'codes':foundelec})
adminreq=between(118,118,'1.วิชาโทบังคับ 15 หน่วยกิต หน่วยกิต','2.วิชาโทเลือก')
adminelec=between(118,118,'2.วิชาโทเลือก','วิชาโทเทคโนโลยีดิจิทัล')
minor('education-administration','การบริหารการศึกษา','Educational Administration',[
 req('minor-admin-required','วิชาโทบังคับ','Required minor courses','MINOR',adminreq,[118],15),pool('minor-admin-elective','วิชาโทเลือก','Minor electives','MINOR',3,adminelec,[118])],[118],topUp={'codes':adminelec})
for size,start,end in [(24,'แผน ก. วิชาโท 24 หน่วยกิต','แผน ข. วิชาโท 21 หน่วยกิต'),(21,'แผน ข. วิชาโท 21 หน่วยกิต','แผน ค. วิชาโท 18 หน่วยกิต'),(18,'แผน ค. วิชาโท 18 หน่วยกิต','* หมายถึง รายวิชาใหม่')]:
 cc=between(118,119,start,end)
 minor('education-digital-'+str(size),'เทคโนโลยีดิจิทัลและนวัตกรรมการเรียนรู้ '+str(size)+' หน่วยกิต','Digital Technology and Learning Innovation ('+str(size)+' credits)',[req('minor-digital-required','วิชาโทบังคับ','Required minor courses','MINOR',cc,[118,119],size)],[118,119],excludedProgramIds=['central-education-digital'])
psychcodes=between(119,120,'วิชาโทจิตวิทยาที่เปิดให้นักศึกษาคณะอื่นเรียน','หมายเหตุ')
psychminor=minor('education-psychology','จิตวิทยา','Psychology',[pool('minor-psychology','วิชาโทจิตวิทยา','Psychology minor','MINOR',18,psychcodes,[119,120],minCourses=6)],[119,120],topUp={'codes':psychcodes},excludedFacultyIds=['fac-edu'])
geominreq=['GEO2101','GEO2301','GEO2401','GEO2601'];geominpool=sorted(set(geocore+[c for c in codes(txt(116)) if c.startswith('GEO')])-set(geominreq+['GEO4900']))
minor('education-geography','ภูมิศาสตร์','Geography',[
 req('minor-geography-required','วิชาโทบังคับ','Required minor courses','MINOR',geominreq,[120],12),pool('minor-geography-elective','วิชาโทเลือก','Minor electives','MINOR',3,geominpool,[115,116,120])],[120],topUp={'codes':geominpool},excludedProgramIds=['central-education-geography'])
homeel=between(120,121,'1.3.1.2 เลือกไม่น้อยกว่า 12 หน่วยกิต','หลักสูตรวิชาโทการวัดผล')
minor('education-home','คหกรรมศาสตร์ทั่วไป','General Home Economics',[
 req('minor-home-required','วิชาโทบังคับ','Required minor courses','MINOR',['HEC2012','HEC2207'],[120],6),pool('minor-home-elective','วิชาโทเลือก','Minor electives','MINOR',12,homeel,[120,121])],[120,121],topUp={'codes':homeel},excludedProgramIds=['central-education-home'])
merminreq=between(121,121,'1) วิชาบังคับ 15 หน่วยกิต\n','หมายเหตุ')
merfilter={'prefixes':['MER'],'minLevel':3000,'exclude':merminreq,'campus':'central'}
minor('education-measurement','การวัดผล การประเมินผล และการวิจัยทางการศึกษา','Measurement, Evaluation and Research in Education',[
 req('minor-measurement-required','วิชาโทบังคับ','Required minor courses','MINOR',merminreq,[121],15),R('minor-measurement-elective','วิชาโทเลือก','Minor electives','MINOR',3,'pool',pages=[121],filter=merfilter)],[121],topUp={'filter':merfilter},excludedProgramIds=['central-education-measurement'])
assert len(MINORS)==9
# Rules are taken from explicit PR/CR/admission text, never inferred from a suggested plan.
def leafs(rs):
 for r in rs:
  if r.get('children'):yield from leafs(r['children'])
  elif r.get('options'):
   for o in r['options']:yield from leafs(o['requirements'])
  else:yield r
def courseexpr(cc):
 if isinstance(cc,str):cc=cc.split()
 z=[{'course':c} for c in cc]
 return z[0] if len(z)==1 else {'all':z}
def add_rule(t,c,pr=None,cr=None,pages=(67,),**kw):
 r=next((r for r in t['rules'] if r['code']==c),None)
 if r is None:r={'code':c,'source':src(pages)};t['rules'].append(r)
 if pr:r['prerequisite']=pr
 if cr:r['corequisite']=cr
 r.update(kw)
def paired(t,a,b,pages):
 add_rule(t,a,cr={'course':b},pages=pages);add_rule(t,b,cr={'course':a},pages=pages)
def maintrack(key):return next(p for p in PROGRAMMES if p['id']=='central-education-'+key)['tracks'][0]
for t in ed+[maintrack(k) for k in ['early-childhood','art','thai','general-science']]:
 for c in ['EDU4000','EDU4001']:
  add_rule(t,c,{'curriculumCompleteExcept':['EDU4000','EDU4001','EDU4002','EDU4003']},pages=[67])
 for c in ['EDU4002','EDU4003']:add_rule(t,c,courseexpr('EDU4000 EDU4001'),pages=[67])
 paired(t,'EDU4000','EDU4001',[67]);paired(t,'EDU4002','EDU4003',[67])
# Elementary
t=ed[0]
for c in 'CEE2302 CEE2304 CEE2305 CEE2307 CEE2309 CEE3301 CEE3302 CEE3303 CEE3304 CEE3305'.split():add_rule(t,c,courseexpr('CEE2301'))
add_rule(t,'CEE3210',courseexpr('EDU1202 EDU2103 EDU2505 EDU2604 CEE2301 CEE2302 CEE2304 CEE2305 CEE2307 CEE3301 CEE3302 CEE3303 CEE3304 CEE3305'))
paired(t,'CEE3000','CEE3210',[32])
# English uses exact named courses from the plans explicitly referenced by the prerequisite appendix.
t=ed[1];firsteng='ENG2102 ENG2401 ENG3201 ENG3301'.split()
for c in ['CEN2301','CEN2302']:add_rule(t,c,{'all':[courseexpr('RAM1111 RAM1112'),{'atLeast':{'count':3,'of':[{'course':x} for x in firsteng]}}]})
for c in ['CEN3301','CEN3303','CEN3304']:add_rule(t,c,courseexpr(['RAM1111','RAM1112']+firsteng+['CEN2301','CEN2302']))
add_rule(t,'CEN3305',courseexpr(['EDU1202']+firsteng+['CEN2302']))
add_rule(t,'CEN3306',courseexpr(firsteng+['ENG3401','CEN2301','CEN2302','CEN3301','CEN3303','CEN3304','CEN3305']))
geexpr={'all':[courseexpr(r['codes']) if r['kind']=='required' else {'any':[{'course':c} for c in r['codes']]} for r in leafs([t['requirements'][0]])]}
add_rule(t,'CEN3312',{'all':[geexpr,courseexpr('CEN2301 CEN2302 CEN3301 CEN3303 CEN3304 CEN3305 CEN3306 CEN3307')]})
paired(t,'CEN3000','CEN3312',[67])
# Chinese, social studies, mathematics, computer.
t=ed[2];add_rule(t,'CCH3302',courseexpr('EDU1202 EDU2103 EDU2505 EDU2604 CHI1001 CHI1002 CHI2001 CHI2002 CHI3101 CCH2105 CCH3401'));add_rule(t,'CCH4403',courseexpr('CHI1001 CHI1002 CHI2001 CHI2002 CHI3101 CHI3102 CHI3113 CCH2105 CCH3401'));paired(t,'CCH3000','CCH3302',[38])
t=ed[3];add_rule(t,'CSO3302',courseexpr('EDU1202 EDU2103 EDU2505 EDU2604 CSO3103 CSO3213'),pages=[68]);add_rule(t,'CSO4112',courseexpr('CSO3302'),pages=[68])
for c in ['CSO3213','CSO3214']:add_rule(t,c,courseexpr('EDU2604'),pages=[68])
paired(t,'CSO3000','CSO3302',[68])
t=ed[4]
for c,pr in [('MTH1102','MTH1101'),('MTH2103','MTH1102'),('MTH3206','MTH2001'),('CMA2201','CMA1201 CMA2104 CMA2105 CMA2106'),('CMA3311','EDU1202 EDU2103 EDU2505 EDU2604 CMA1201 CMA2104 CMA2105 CMA2106 CMA2107 CMA2201')]:add_rule(t,c,courseexpr(pr),pages=[68])
# The common professional-course list explicitly instructs same-semester registration for these two.
paired(t,'CMA3000','CMA3311',[45,46])
t=ed[5]
for c in ['CCE3000','CCE3209']:add_rule(t,c,courseexpr('EDU1202 EDU2505 EDU2604'),pages=[68])
add_rule(t,'CCE4205',courseexpr('CCE3000 CCE3209'),pages=[68]);paired(t,'CCE3000','CCE3209',[68])
t=maintrack('art');paired(t,'CAE3000','CAE3243',[68])
for c,pr in [('CAE3212','CAE1306'),('CAE3227','CAE1306 CAE3212'),('CAE3436','CAE1306')]:add_rule(t,c,courseexpr(pr),pages=[68])
t=maintrack('thai')
for c,pr in [('CTH3000','CTH3127 CTH3128 CTH3129'),('CTH3130','CTH3127 CTH3128 CTH3129'),('CTH3127','CTH2102'),('CTH3129','CTH2124')]:add_rule(t,c,courseexpr(pr),pages=[68])
paired(t,'CTH3000','CTH3130',[68])
t=maintrack('general-science');add_rule(t,'CSC3903',{'registeredCredits':{'credits':65}},pages=[68]);paired(t,'CSC3903','CSC3904',[68])
add_rule(t,'CSC3203',{'registeredCredits':{'credits':15,'prefixes':['EDU']}},pages=[69])
for c,pr in [('BIO1106','BIO1105'),('CMS1107','CMS1101'),('ZOO2101','BIO1106'),('CSC3204','CSC3203'),('CSC3902','CSC3903 CSC3904'),('MTH1102','MTH1101'),('CSC3254','CSC2603'),('BOT2101','BIO1106'),('BOT3501','BOT2101'),('BIO2201','BOT2101 ZOO2101'),('MIC3201','MIC2101'),('ZOO3201','BIO2201'),('ZOO3401','ZOO2101'),('ZOO3402','ZOO2101'),('ZOO3802','BIO2201'),('PHY1102','PHY1101'),('PHY3406','PHY1101'),('CSC3233','PHY1101')]:add_rule(t,c,courseexpr(pr),pages=[69])
add_rule(t,'PHY1101',cr=courseexpr('MTH1101'),pages=[69])
paired(maintrack('physical'),'PED3701','PED3702',[72]);paired(maintrack('health-physical'),'HED3701','HED3702',[77]);paired(maintrack('special'),'EDS3000','EDS3118',[95])
# Psychology minor dependencies, including prerequisites that may lie outside the minor pool.
psychprs={'PSY2007':'PSY1002','PSY2008':'RAM1204','PSY2009':'PSY1002','PSY2010':'PSY1002','PSY3001':'PSY1002 PSY2001 PSY2007','PSY3002':'PSY2006 PSY2008','PSY3003':'RAM1204 PSY2008','PSY2201':'PSY1002 PSY2006','PSY2204':'PSY2005 PSY2201','PSY3201':'PSY2201','PSY3202':'PSY2201','PSY3210':'PSY3217','PSY3217':'PSY2002 PSY2201 PSY3201 PSY3202','PSY3304':'PSY2002','PSY3208':'PSY2006','PSY3213':'PSY3217','PSY4203':'PSY2008 PSY3003 PSY3004','PSY2402':'PSY2401','PSY3408':'PSY1002 PSY2001 PSY2401 PSY2402','PSY4401':'PSY2008 PSY3002 PSY3003'}
# Include the transitive dependencies needed by an offered minor choice, rather than unrelated major placement gates.
needed=set(psychcodes)
for _ in range(5):needed.update(c for k in list(needed) for c in psychprs.get(k,'').split())
for c in sorted(needed):
 if c in psychprs:add_rule(psychminor,c,courseexpr(psychprs[c]),pages=[107,108,111])
# Teacher-major admission condition is university text, not a new planner-created prerequisite.
admission={'approval':{'id':'education-bed-admission','name_th':'ผ่านการทดสอบวัดแววความเป็นครูและการสัมภาษณ์ตามเกณฑ์รับเข้า ศษ.บ.','name_en':'B.Ed. teaching-aptitude assessment and admission interview completed'}}
for p in PROGRAMMES:
 if p['degree']!='B.Ed.':continue
 p['sources'].append(src([2,3],'B.Ed. admission eligibility; pre-degree students may register only general education and free electives.'))
 for t in p['tracks']:
  eligible={c for r in leafs(t['requirements']) if r['category'] not in ['GE','FREE'] for c in r.get('codes',[])}
  for c in sorted(eligible):
   r=next((r for r in t['rules'] if r['code']==c),None)
   if r:r['prerequisite']={'all':[r['prerequisite'],copy.deepcopy(admission)]} if r.get('prerequisite') else copy.deepcopy(admission)
   else:add_rule(t,c,copy.deepcopy(admission),pages=[2,3])
paired(maintrack('early-childhood'),'CEC3000','CEC3002',[53])
# Preserve the inspected plan's chronology, including two-column continuations.
YEAR={'First':1,'Freshman':1,'Second':2,'Sophomore':2,'Third':3,'Junior':3,'Fourth':4,'Senior':4}
PLAN_EVIDENCE=[]
def plan_segments(pages):
 result=defaultdict(list);year=None;sem=None
 for page in pages:
  text=P[page]
  if page==11:
   # PDF11's overprinted left-column text interleaves the right-column year2/semester2 block.
   hits=list(re.finditer(r'(?m)^Second Semester',text));a,b=hits[0].start(),hits[1].start()
   block=text[a:b];block=block[:block.index('Total 21')+len('Total 21')]+'\n'
   text=text[:a]+'Total 21\n'+text[b:]
   pos=text.index('Third Year');text=text[:pos]+block+text[pos:]
  if page==7:
   # The right column begins with year2/semester2 while the year2 heading lies at the bottom of the left column.
   hits=list(re.finditer(r'(?m)^Second Semester',text));pos=hits[1].start();text=text[:pos]+'Second Year\n'+text[pos:]
  for line in text.splitlines():
   m=re.match(r'^(First|Second|Third|Fourth|Freshman|Sophomore|Junior|Senior) Year',line)
   if m:year=YEAR[m[1]];sem=None;continue
   m=re.match(r'^(First|Second|Third|Summer) Semester',line)
   if m:sem={'First':'1','Second':'2','Third':'S','Summer':'S'}[m[1]];continue
   if year and sem:result[(year,sem)].append(line)
 if 24 in pages:
  # PDF24 repeats these two top-right rows in text extraction. Visual review places each once in sophomore/first semester.
  result[(2,'1')]+=['HEC3110 Family, Housing and Community Management 3','HEC3216 Food Sanitation, Safety and Quality Control 3']
 if 15 in pages:
  # Source gives either three2-credit physical choices OR two3-credit health choices in summer.
  # Regular semesters already contain the full6 health-elective credits in this displayed path.
  lines=result[(2,'S')]
  if 'or' in lines:result[(2,'S')]=lines[:lines.index('or')]+['Total 6']
 return {k:'\n'.join(v) for k,v in result.items()}
def fill_plan(p,t):
 leaves=list(leafs(t['requirements']));member=defaultdict(list)
 for r in leaves:
  for c in r.get('codes',[]):member[c].append(r)
 plan=[];termproof=[]
 for (y,s),text in sorted(plan_segments(t['_planPages']).items(),key=lambda x:(x[0][0],{'1':1,'2':2,'S':3}[x[0][1]])):
  entries=[];seen=set()
  def entry(code=None,rid=None,cr=None,once=False):
   tag=code or rid
   if once and tag in seen:return
   if once:seen.add(tag)
   v={'year':y,'semester':s}
   if code:v['code']=code;v['credits']=C[code]['credits']
   else:v['requirementId']=rid;v['credits']=cr
   entries.append(v)
  for c in re.findall(r'\b[A-Z]{3}\d{4}\b',text):
   if c=='RAM1000':continue
   rr=member.get(c)
   assert rr,(p['id'],t['id'],y,s,'unmapped plan code',c)
   r=next((r for r in rr if r['kind']=='required'),rr[0])
   if r['kind']=='required':entry(code=c,once=True)
   else:entry(rid=r['id'],cr=r['credits'] if r['id']=='placement-project' else 3,once=True)
  # Explicit source placeholder rows (including aggregate9/12/15-credit Home Economics rows).
  for line in text.splitlines():
   m=re.search(r'\b(\d+)\s*$',line)
   if not m:continue
   cr=int(m[1]);low=line.lower()
   if not any(z in low for z in ['electiv','thai sport','trainer and referee','major theory','foundation)','ram110x','ram113x','ram114x','ram120x','ram121x','ram130x','ram11xx','ram131x']):continue
   if re.search(r'\b[A-Z]{3}\d{4}\b',line):continue # explicit GE ranges/courses handled above
   if low.strip().startswith('total'):continue
   if 'free electiv' in low:rid='free'
   elif 'minor electiv' in low:rid='minor'
   elif 'thai sport' in low:rid='thai-sports'
   elif 'trainer and referee' in low:rid='coaching'
   elif 'major theory' in low:rid='physical-theory'
   elif 'health education electiv' in low:rid='health-elective'
   elif 'physical education electiv' in low:rid='physical-sports'
   elif 'agri-major' in low:rid='agriculture-elective'
   elif 'indus-major' in low:rid='industrial-elective'
   elif 'scientific and mathematics foundation' in low:rid='foundation-science'
   elif 'ram110x' in low:rid='ge-thai'
   elif 'ram113x' in low:rid='ge-technology'
   elif 'ram114x' in low:rid='ge-personal'
   elif 'ram120x' in low:rid='ge-thinking'
   elif 'ram121x' in low:rid='ge-entrepreneur'
   elif 'ram130x' in low:rid='ge-citizenship'
   elif 'ram11xx' in low:rid='ge-language'
   elif 'ram131x' in low:rid='ge-culture'
   elif 'electiv' in low:rid='major-elective'
   else:raise AssertionError(('unhandled slot',line))
   entry(rid=rid,cr=cr)
  total=sum(e['credits'] for e in entries)
  printed=[int(x) for x in re.findall(r'(?m)^Total\s+(\d+)\s*$',text)]
  assert len(printed)==1,(p['id'],t['id'],y,s,'printed totals',printed,text)
  assert total==printed[0],(p['id'],t['id'],y,s,total,printed,entries)
  plan+=entries;termproof.append({'year':y,'semester':s,'credits':total,'printedCredits':printed[0]})
 assert sum(e['credits'] for e in plan)==p['totalCredits'],(p['id'],'plan total')
 fixed={c for r in leaves if r['kind']=='required' for c in r.get('codes',[])}
 pc={e['code'] for e in plan if 'code' in e}
 # Required courses inside a constrained elective subgroup may remain a parent elective slot in the printed plan.
 covered={c for r in leaves if r['category']=='MAJOR_ELEC' for c in r.get('codes',[]) if any('requirementId' in e and 'elective' in e['requirementId'] for e in plan)}
 assert not fixed-pc-covered,(p['id'],t['id'],'fixed courses not in plan',fixed-pc-covered)
 t['plan']=plan
 PLAN_EVIDENCE.append({'programme':p['id'],'track':t['id'],'pdfPages':t.pop('_planPages'),'terms':termproof,'totalCredits':sum(e['credits'] for e in plan)})
for p in PROGRAMMES:
 for t in p['tracks']:fill_plan(p,t)
# Namespace descendants so a plan placeholder for an all/select group ranks every eligible child.
for p in PROGRAMMES:
 for t in p['tracks']:
  remap={}
  def scoped(r,parent=''):
   old=r['id'];new=(parent+'/'+old) if parent else old;remap[old]=new;r['id']=new
   for c in r.get('children',[]):scoped(c,new)
   for o in r.get('options',[]):
    for c in o['requirements']:scoped(c,new)
  for r in t['requirements']:scoped(r)
  for e in t['plan']:
   if 'requirementId' in e:e['requirementId']=remap[e['requirementId']]
# Validate every concrete rule/course link, credit amount, choice pool and printed term total.
def rulecodes(x):
 if isinstance(x,dict):
  if 'course' in x:yield x['course']
  for k,v in x.items():
   if k in ['codes','curriculumCompleteExcept'] and isinstance(v,list):yield from v
   elif isinstance(v,(dict,list)):yield from rulecodes(v)
 elif isinstance(x,list):
  for v in x:yield from rulecodes(v)
USED=set();REQUIREMENT_EVIDENCE=[]
def validate_requirements(rs,owner):
 ids=[]
 def walk(r):
  ids.append(r['id'])
  if r['kind']=='all':assert sum(x['credits'] for x in r['children'])==r['credits'],(owner,r['id'])
  if r['kind']=='select':
   for o in r['options']:assert sum(x['credits'] for x in o['requirements'])==r['credits'],(owner,r['id'],o['id'])
  cc=r.get('codes',[]);USED.update(cc)
  for c in cc:assert c in C and isinstance(C[c]['credits'],int) and C[c]['credits']>=0,(owner,c)
  if r['kind']=='required':assert sum(C[c]['credits'] for c in cc)==r['credits'],(owner,r['id'])
  if r['kind']=='pool' and cc:
   reachable={(0,0)}
   for c in cc:
    reachable|={(v+C[c]['credits'],n+1) for v,n in list(reachable) if v+C[c]['credits']<=r.get('maxCredits',r['credits'])}
   assert any(v>=r['credits'] and n>=r.get('minCourses',0) and n<=r.get('maxCourses',len(cc)) for v,n in reachable),(owner,r['id'],'no valid credit combination')
  REQUIREMENT_EVIDENCE.append({'owner':owner,'requirement':r['id'],'kind':r['kind'],'credits':r['credits'],'explicitCourseCount':len(cc),'sourcePages':r['source']['pages']})
  for child in r.get('children',[]):walk(child)
  for o in r.get('options',[]):
   for child in o['requirements']:walk(child)
 for r in rs:walk(r)
 assert len(ids)==len(set(ids)),(owner,'duplicate requirement ids')
 return set(ids)
for p in PROGRAMMES:
 for t in p['tracks']:
  owner=p['id']+'/'+t['id'];ids=validate_requirements(t['requirements'],owner)
  for e in t['plan']:
   if 'requirementId' in e:assert e['requirementId'] in ids,(owner,e)
  required=[c for r in leafs(t['requirements']) if r['kind']=='required' for c in r['codes']]
  assert len(required)==len(set(required)),(owner,'duplicate required course')
  for r in t['rules']:
   USED.add(r['code']);USED.update(rulecodes(r));assert r['code'] in C,(owner,r['code'])
for m in MINORS:
 validate_requirements(m['requirements'],m['id'])
 USED.update(m.get('topUp',{}).get('codes',[]))
 for r in m['rules']:USED.add(r['code']);USED.update(rulecodes(r))
for c in sorted(USED):assert c in C and isinstance(C[c]['credits'],int),(c,'missing credit')
# Keep the source plan as a template. Choice slots remain choices, never arbitrary course selections.
maintrack('health-physical').setdefault('notes',[]).append({'th':'แผนนี้วางวิชาเลือกพลศึกษา 6 หน่วยกิตในภาคฤดูร้อนปี 2 ตามทางเลือกในแผนทางการ วิชาเลือกสุขศึกษาอยู่ในภาคปกติ สามารถสลับเวลาตามแผนและวิชาที่เปิดสอนได้','en':'This template uses the official 6-credit physical-elective summer path in year 2; health electives are in the regular terms. The guide permits exchanging their timing.'})
maintrack('general-science').setdefault('notes',[]).append({'th':'ต้องเลือกวิชาให้ครบแต่ละกลุ่มและผ่านบุพวิชา โดยเฉพาะ CSC3203 ก่อน CSC3204','en':'Fill elective slots within each separate group and observe prerequisites, including CSC3203 before CSC3204.'})
# Only verified additions or corrected rows are supplied here; the shared importer owns the full catalogue.
overrides=[]
for c in sorted(USED):
 v=C[c];base=cat.get(c)
 if v.get('source') or base is None:
  overrides.append(v)
 elif base['หน่วยกิต'].isdigit() and int(base['หน่วยกิต'])!=v['credits']:
  # These are previously accepted original-PDF fixes; include provenance if re-emitted.
  row=next(r for r in csv.DictReader(open(ROOT/'docs/research/ru-2569-gap-review/credits/credit-audit.csv',encoding='utf-8-sig')) if r['course_code']==c)
  overrides.append({**v,'source':src([int(row['source_pdf_page'])] if row.get('source_pdf_page','').isdigit() else [],'Previously accepted credit recovery; see credit-audit.csv.',row.get('source_url') or URL)})
# Reusable exact-course rules also apply when the same course is selected outside its home major.
def global_expression(e):
 if not e or 'approval' in e or 'curriculumCompleteExcept' in e:return None
 if 'all' in e or 'any' in e:
  key='all' if 'all' in e else 'any';parts=[x for v in e[key] if (x:=global_expression(v))]
  return {key:parts} if parts else None
 return copy.deepcopy(e)
globalRules=[];globalSeen=set()
for container in [t for p in PROGRAMMES for t in p['tracks']]+MINORS:
 for rule in container.get('rules',[]):
  # CEN3312's GE-completion expression belongs to its source English-track curriculum.
  if rule['code']=='CEN3312':continue
  r={'code':rule['code'],'source':rule['source']}
  for field in ['prerequisite','corequisite']:
   value=global_expression(rule.get(field))
   if value:r[field]=value
  if not any(k in r for k in ['prerequisite','corequisite']):continue
  key=json.dumps({k:v for k,v in r.items() if k!='source'},sort_keys=True)
  if key not in globalSeen:globalSeen.add(key);globalRules.append(r)
bundle={'programmes':PROGRAMMES,'courses':overrides,'minors':MINORS,'globalRules':globalRules}
out=ROOT/'server/data/curricula/education.json';
from preserve_historical_cohorts import preserve_historical_cohorts
preserve_historical_cohorts(bundle,out)
out.write_text(json.dumps(bundle,ensure_ascii=False,indent=2)+'\n')
proof={'checkedOn':'2026-12-04','sourcePdf':str(PDF),'sourceUrl':URL,'sourceSha256':hashlib.sha256(PDF.read_bytes()).hexdigest(),'programmes':len(PROGRAMMES),'tracks':sum(len(p['tracks']) for p in PROGRAMMES),'minorDefinitions':len(MINORS),'referencedCourses':len(USED),'courseOverrides':len(overrides),'scope':'14 source-ready Education programmes only. Sport Science and Psychology degree programmes excluded. Published Psychology minor retained with other-faculty restriction.','checks':{'everyProgrammeTotalReconciles':True,'everyPrintedTermReconciles':True,'everyRequiredCourseHasVerifiedCredit':True,'everyExplicitChoicePoolHasSufficientCredits':True,'noDuplicatedRequiredCourses':True,'allRuleCourseReferencesResolve':True,'nonCreditGeographyInternshipRequired':True,'summerTermsPreserved':True},'plans':PLAN_EVIDENCE,'requirements':REQUIREMENT_EVIDENCE,'sourceInterpretations':[{'pages':[15,73,77],'detail':'HED3505 is explicit in the own-track plan and its 3-credit course definition; it fills the omitted row in the published 33-credit health-required category.'},{'pages':[5,35,67],'detail':'CEN3312 follows exact English-track sources; repeated CEN3310 text in other-track boilerplate is not imported.'},{'pages':[7,11,12,24],'detail':'Two-column/overprinted source-plan extraction corrected only according to the prior visual page inspection; totals independently reconcile.'},{'pages':[67,68,69],'detail':'Explicit prerequisites/corequisites and registered-credit predicates encoded. Example semester order never creates a prerequisite.'},{'pages':[119],'detail':'Psychology minor is for other faculties. DTL minor source presents three 18/21/24-credit plans without a faculty-specific assignment.'}], 'limitations':['Study-plan slots do not guarantee future semester offerings.','No historical cohort equivalences or unprinted prerequisite rules inferred.','Source examples remain templates; planner must enforce the chosen elective prerequisites and nested requirements.']}
(ROOT/'scripts/curriculum-build/education-validation.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:proof[k] for k in ['programmes','tracks','minorDefinitions','referencedCourses','courseOverrides']},ensure_ascii=False))
