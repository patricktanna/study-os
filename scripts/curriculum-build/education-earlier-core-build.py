"""Rebuild the independently verified 2565/2566 main B.Ed. variants.

Requires the already-audited official annual PDF cache in
/private/tmp/curriculum-archive-2565-69. It never writes the live database.
Source differences are scoped to admission cohorts, not invented equivalences.
"""
from pathlib import Path
import json,re,copy,fitz
root=Path(__file__).resolve().parents[2]
PUA={0xf700:'ฐ',0xf701:'ิ',0xf702:'ี',0xf703:'ึ',0xf704:'ื',0xf705:'่',0xf706:'้',0xf707:'๊',0xf708:'๋',0xf709:'์',0xf70a:'่',0xf70b:'้',0xf70c:'๊',0xf70d:'๋',0xf70e:'์',0xf70f:'ญ',0xf710:'ั',0xf711:'ํ',0xf712:'็',0xf713:'่',0xf714:'้',0xf715:'๊',0xf716:'๋',0xf717:'์',0xf718:'ุ',0xf719:'ู',0xf71a:'ฺ'}
def norm(t):return ''.join(PUA.get(ord(c),c) for c in t).replace('ํา','ำ')

base=next(p for p in json.loads((root/'server/data/curricula/education.json').read_text())['programmes'] if p['id']=='central-education-education');base=copy.deepcopy(base);base.pop('cohortVariants',None)
archive=json.loads(Path('/private/tmp/curriculum-archive-2565-69/pdf-checks.json').read_text())
rows={y:next(r for r in archive if r.get('campus')=='center' and r['year']==y and r['title']=='คณะศึกษาศาสตร์') for y in [2565,2566]}
def src(y,pages,note=''):return {'url':rows[y]['url'],'pages':pages,'note':f'Official {y} admission handbook, 2562 B.Ed. revision. '+note+' SHA256 '+rows[y]['sha256']}
def req(id,th,en,category,credits,kind,codes=None,source=None,**extra):
 r={'id':id,'name_th':th,'name_en':en,'category':category,'credits':credits,'kind':kind,'source':source}
 if codes is not None:r['codes']=codes
 return {**r,**extra}
def allof(codes):return {'all':[{'course':c} for c in codes]}
def cs(s):return list(dict.fromkeys(re.findall(r'(?m)^\s*[.*]*\s*([A-Z]{3}\d{4})\b',s)))
ids=['elementary','english','chinese','social','mathematics','computer'];heads=['วิชาเอกการประถมศึกษา','วิชาเอกภาษาอังกฤษ','วิชาเอกภาษาจีน','วิชาเอกสังคมศึกษา','วิชาเอกคณิตศาสตร์','วิชาเอกคอมพิวเตอร์ศึกษา'];pagesets=[[31,32],[32,33],[33,34],[34,35],[35,36],[36,37]]
profbase='EDU1202 EDU1401 EDU2103 EDU2505 EDU2604 EDU2606 EDU3308 EDU3607 EDU4309 EDU4001 EDU4002 EDU4003'.split();pairs='CEE3209 CEN3310 CCH3301 CSO3301 CMA3301 CCE3109'.split()
variants=[];newcourses={}
for y in [2565,2566]:
 d=fitz.open(rows[y]['file']);p=copy.deepcopy(base);p['totalCredits']=149;p['cohort']={'entryFrom':y,'entryTo':y,'curriculumYear':2562,'note':'Verified annual149-credit B.Ed. requirements: GE33, profession41, major48+21, free6. Count actual passed records without automatic code substitutions.'};p['sources']=[src(y,list(range(5,11))+list(range(30,38))+[48,49,95 if y==2565 else 100])];p['tracks']=[]
 text=norm('\n'.join(page.get_text(sort=True) for page in d[29:37]));starts=[re.search(r'(?m)^\s*'+h,text).start() for h in heads]
 ge_source=src(y,[30,31]);ge=[]
 for id,th,en,cr,codes in [('ge-law-politics','กฎหมายหรือการเมือง','Law or politics',3,['LAW1104','POL1101']),('ge-art','ศิลปะหรือดนตรี','Art or music',2,['ART1003','MSA1003']),('ge-health','สุขภาพหรือกีฬา','Health or sport',2,['HED1101','GAS1001']),('ge-science','คณิตศาสตร์และวิทยาศาสตร์','Mathematics and science',3,['CTL1001','SCI1002'])]:ge.append(req(id,th,en,'GE',cr,'pool',codes,ge_source,minCourses=1,maxCourses=1))
 ge.append(req('ge-fixed','วิชาศึกษาทั่วไปบังคับ','Required general education','GE',23,'required','PSY1001 RAM1000 LIS1001 THA1001 ENG1001 ENG1002 ENG2001 ENG2002'.split(),ge_source))
 # Those fixed GE courses sum to23 (seven3-credit courses plusLIS1001 two).
 assert sum(r['credits'] for r in ge)==33
 ge_all=req('ge','วิชาศึกษาทั่วไป','General education','GE',33,'all',source=ge_source,children=ge)
 ge_expr={'all':[{'any':[{'course':c} for c in r['codes']]} if r['kind']=='pool' else allof(r['codes']) for r in ge]}
 oldrules={}
 def rule(code,pr=None,**kw):oldrules[code]={'code':code,'source':src(y,[48,49]),**({'prerequisite':pr} if pr else {}),**kw}
 rule('EDU4001',{'curriculumCompleteExcept':['EDU4001','EDU4002','EDU4003']});rule('EDU4002',{'course':'EDU4001'});rule('EDU4003',{'course':'EDU4001'})
 for c in 'CEE2304 CEE2305 CEE2306 CEE2307 CEE3301 CEE3302 CEE3303 CEE3304 CEE3305 CEE3401'.split():rule(c,{'course':'CEE2301'})
 rule('CEE3209',allof('EDU1202 EDU1401 EDU2103 EDU2505 EDU2604 CEE2301 CEE2302 CEE2304 CEE2305 CEE2306 CEE2307'.split()))
 rule('CEN3310',{'all':[ge_expr,allof('CEN2301 CEN2302 CEN3301 CEN3303 CEN3304 CEN3305'.split())]})
 rule('CEN2301',allof('ENG1001 ENG1002 ENG2001'.split()))
 two_eng={'atLeast':{'count':2,'of':[{'course':c} for c in 'ENG2401 ENG3301 ENG3401'.split()]}}
 rule('CEN3304',{'all':[{'course':'CEN2302'},two_eng]});rule('CEN3305',{'all':[{'course':'EDU1202'},two_eng]});rule('CEN4302',allof(['CEN3309','CEN3310']))
 rule('CCH3301',allof('EDU1202 EDU2103 EDU2505 EDU2604 CHI1001 CHI1002 CHI2001 CHI3101 CCH3401 CCH4401'.split()))
 rule('CCH2102',allof('CHI1001 CHI1002 CHI2001 CHI2002 CHI3101 CHI3102 CHI3103'.split()));rule('CCH2401',allof('CHI1001 CHI1002 CHI2001 CHI2002 CHI3101 CCH2101'.split()));rule('CCH4403',allof('CHI1001 CHI1002 CHI2001 CHI2002 CHI3101 CHI3102 CHI3103 CCH3102 CCH3401 CCH4401'.split()))
 rule('CSO3301',allof('EDU1202 EDU2103 EDU2505 EDU2604 CSO3103 CSO3213'.split()));rule('CSO3213',{'course':'EDU2604'});rule('CSO3214',{'course':'EDU2604'});rule('CSO4112',{'course':'CSO3301'})
 rule('CMA3301',allof('EDU1202 EDU2103 EDU2505 EDU2604 CMA2104 CMA2105 CMA2106 CMA2107'.split()))
 for code,pr in {'CCE2107':'CCE2106 CCE2104','CCE3104':'EDU2604','CCE3108':'CCE2104','CCE3109':'EDU1202 EDU2103 EDU2505 EDU2604 CCE3104','CCE4205':'CCE3109','CCE4107':'CCE2104 CCE2106 CCE2107 CCE3101 CCE3102','CCE4108':'CCE2104 CCE3108'}.items():rule(code,allof(pr.split()))
 for code in ['ENG1001','ENG1002']:rule(code)
 for i,id in enumerate(ids):
  oldtrack=next(t for t in base['tracks'] if t['id']==id);s=text[starts[i]:starts[i+1] if i<5 else text.index('3. หมวดวิชาเลือกเสรี',starts[i])];a=s.index('วิชาเอกบังคับ');b=s.index('วิชาเอกเลือก',a);required=cs(s[a:b]);elective=cs(s[b:]);assert len(required)==16,(id,required)
  major_source=src(y,pagesets[i]);major=req('major-required','วิชาเอกบังคับ','Required major courses','MAJOR_REQ',48,'required',required,major_source)
  if id=='social':
   split=s.index('2) กลุ่มที่ 2',b);e1=cs(s[b:split]);e2=cs(s[split:]);ele=req('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',21,'all',source=major_source,children=[req('social-elective-1','วิชาเลือกสังคมศึกษากลุ่ม1','Social Studies elective group1','MAJOR_ELEC',12,'pool',e1,major_source,minCourses=4,maxCourses=4),req('social-elective-2','วิชาเลือกสังคมศึกษากลุ่ม2','Social Studies elective group2','MAJOR_ELEC',9,'pool',e2,major_source,minCourses=3,maxCourses=3)])
  else:ele=req('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',21,'pool',elective,major_source,minCourses=7,maxCourses=7)
  professional=req('professional','วิชาชีพครู','Teaching profession','PROFESSIONAL',41,'required',profbase+[pairs[i]],src(y,[31]))
  free=req('free','วิชาเลือกเสรี','Free electives','FREE',6,'pool',source=src(y,[37]),filter={'campus':'central'})
  track={**copy.deepcopy(oldtrack),'requirements':[copy.deepcopy(ge_all),professional,major,ele,free],'rules':[],'plan':[],'notes':[{'th':'ใช้โครงสร้างหลักสูตรตามปีที่เข้าเรียน รวม149หน่วยกิต','en':'Use the verified entry-year requirements, totaling149credits.'}]}
  # Read the original two-column plan in the actual reading order.
  page=d[4+i];lines=[]
  split = 300 if i % 2 == 0 else 292
  for clip in [fitz.Rect(0,155,split-1,720),fitz.Rect(split+1,155,595,720)]:lines+=page.get_text('text',clip=clip,sort=True).splitlines()
  year=1;semester='1';seen=set();pool_by_code={code:r for r in ge if r['kind']=='pool' for code in r['codes']};known=set(required+elective+profbase+[pairs[i]]+[code for r in ge for code in r['codes']])
  for line in lines:
   ym=re.search(r'\b(First|Second|Third|Fourth)\s+Year',line)
   if ym:year=['First','Second','Third','Fourth'].index(ym[1])+1
   sm=re.search(r'\b(First|Second|Third)\s+Semester',line)
   if sm:semester={'First':'1','Second':'2','Third':'S'}[sm[1]]
   cm=re.match(r'\s*[.*]*\s*([A-Z]{3}\d{4})\b',line)
   if cm:
    code=cm[1]
    if code not in known:continue
    if code in pool_by_code:
     group=pool_by_code[code];key=(year,semester,group['id'])
     if key not in seen:track['plan'].append({'year':year,'semester':semester,'requirementId':group['id'],'credits':group['credits']});seen.add(key)
    elif code not in seen:track['plan'].append({'year':year,'semester':semester,'code':code});seen.add(code)
   elif 'Major' in line and ('Elective' in line or 'Guided' in line):track['plan'].append({'year':year,'semester':semester,'requirementId':'major-elective','credits':3})
   elif 'Free' in line and 'Elective' in line:track['plan'].append({'year':year,'semester':semester,'requirementId':'free','credits':3})
  p['tracks'].append(track)
 p['globalRuleOverrides']=list(oldrules.values())
 variants.append(p)
# Missing historical code identities; all3credits on the original tables. No aliases inferred.
newrows=[('CHI3103','หลักภาษาจีนสมัยปัจจุบัน','Modern Mandarin Chinese Structure',33),('CHI3403','คอมพิวเตอร์ภาษาจีน','Computers in Chinese',33),('CCH2401','การสอนทักษะการฟังการพูดภาษาจีน','Teaching Listening and Speaking of Chinese',33),('CHI3107','การอ่านหนังสือพิมพ์จีน','Reading Chinese Newspaper',34),('CCH3404','วรรกรรมจีนสำหรับครู','Chinese Literature for Teachers',34),('CCH2103','ภาษาจีนสำหรับครูปฐมวัย','Chinese for Early Childhood Teachers',34),('CCH3101','ศิลปะการเขียนภาษาจีนสำหรับครู','Chinese Writing for Teacher',34),('CCH3103','ภาษาจีนเพื่อการสื่อสารสำหรับครูประถมศึกษา','Chinese for Communication for Elementary Teachers',34),('CCH3104','กิจกรรมภาษาจีนสำหรับเด็กประถมศึกษา','Chinese Language Activities for Elementary Children',34),('CCH4404','สื่อการศึกษาการจัดแหล่งการเรียนรู้และสิ่งแวดล้อมเพื่อการเรียนรู้ภาษาจีน','Educational Media, Learning Resources and Learning Chinese Environment Management',34),('CCH4405','การสอนภาษาจีนเพื่อการสื่อสารข้ามวัฒนธรรม','Teaching Chinese - Thai Cross-Cultural Communication',34),('ECT3206','การผลิตภาพแอนิเมชั่น','Animation Production',37)]
courses=[{'code':c,'name_th':th,'name_en':en,'credits':3,'catalogueOnly':True,'source':src(2565,[page],'Historical requirement; do not infer equivalence to a newer code.')} for c,th,en,page in newrows]
out=root/'docs/research/education-2565-2566-core-variants.json';out.write_text(json.dumps(variants,ensure_ascii=False,indent=2)+'\n')
(root/'docs/research/education-2565-2566-core-courses.json').write_text(json.dumps(courses,ensure_ascii=False,indent=2)+'\n')
for p in variants:
 print(p['cohort']['entryFrom'],[(t['id'],sum(r['credits'] for r in t['requirements']),len(t['plan'])) for t in p['tracks']])
 print('Year4',[(t['id'],[(e.get('code'),e['year'],e['semester']) for e in t['plan'] if e.get('code','').startswith('EDU400')]) for t in p['tracks']])
