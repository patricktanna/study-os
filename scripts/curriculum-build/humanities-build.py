import os
"""Build audited source-defined curricula; extraction is reproducible, never writes the database."""
from pathlib import Path
import re,json,csv,copy,hashlib
from display_labels import apply_display_labels
from historical_humanities import apply_historical_humanities
ROOT=Path(__file__).resolve().parents[2]
ZIP=Path(os.environ.get('RU_SOURCE_ROOT', str(Path.home()/'Downloads/ข้อมูลราม-ส่วนกลางและภูมิภาค')))/'ส่วนกลาง'
AUDIT=ROOT/'docs/research'
AUD=json.loads((AUDIT/'programme-readiness-2026-12-04/parts/humanities-other.json').read_text())
MAN=json.loads((AUDIT/'programme-readiness-2026-12-04/parts/humanities-other-evidence/source-manifest.json').read_text())
FAC={x['faculty']:x for x in MAN};TEXT={};PAGES={}
for k,m in FAC.items():
 t=(ZIP/'2 ข้อความหลักสูตรเต็ม (แก้ภาษาไทยแล้ว)'/Path(m['text_path']).name).read_text();TEXT[k]=t;a=re.split(r'=== PAGE (\d+) ===',t);PAGES[k]={int(a[i]):a[i+1] for i in range(1,len(a),2)}
def part(s,a,b=None):
 i=s.index(a);return s[i:s.index(b,i)] if b else s[i:]
def cs(s):
 # Parenthesised legacy aliases are evidence, not independently selectable current courses.
 s=re.sub(r'\([^)]*\b[A-Z]{3}\s*\d{4}[^)]*\)','',s)
 return list(dict.fromkeys(re.sub(r'\s','',x) for x in re.findall(r'\b[A-Z]{3}\s*\d{4}\b',s)))
def c(s):return s.split() if isinstance(s,str) else s
catalog={r['รหัสวิชา']:r for r in csv.DictReader((ZIP/'1 รายวิชาแต่ละคณะ/รายวิชา-รวมทุกคณะ.csv').open(encoding='utf-8-sig'))}
# Accepted prior online recovery is part of the baseline; it is not reopened as missing.
creditfix={r['course_code']:float(r['proposed_credit']) for r in csv.DictReader((AUDIT/'ru-2569-gap-review/credits/credit-audit.csv').open(encoding='utf-8-sig')) if r['credit_needs_manual_review']=='False' and r['proposed_credit']}
print('catalogue columns',next(iter(catalog.values())).keys())
def source(f,pages,note=None):
 m=FAC[f];d={'url':m['source_url'],'pages':list(pages),'note':'Official2569 source SHA256 '+m['sha256']}
 if note:d['note']+='; '+note
 return d
S=source('humanities',[20,21,22]);BUNDLE={'programmes':[],'courses':[],'minors':[]}
def req(id,th,en,credits,kind='pool',codes=None,category='MAJOR_ELEC',filter=None,children=None,options=None,pages=None,fac='humanities',**kw):
 r={'id':id,'name_th':th,'name_en':en,'category':category,'credits':credits,'kind':kind}
 for k,v in [('codes',c(codes) if codes is not None else None),('filter',filter),('children',children),('options',options)]:
  if v is not None:r[k]=v
 r.update(kw)
 if pages:r['source']=source(fac,pages)
 return r
def fixed(id,codes,credits=None,th='วิชาบังคับ',en='Required courses',category='MAJOR_REQ',**kw):
 codes=c(codes);return req(id,th,en,credits if credits is not None else 3*len(codes),'required',codes,category,**kw)
def pool(id,codes,credits,th='วิชาเลือก',en='Elective courses',category='MAJOR_ELEC',**kw):return req(id,th,en,credits,codes=codes,category=category,**kw)
def allr(id,th,en,children,category='MAJOR_REQ',**kw):return req(id,th,en,sum(x['credits'] for x in children),'all',category=category,children=children,**kw)
def select(id,th,en,credits,options,category='MAJOR_REQ',**kw):return req(id,th,en,credits,'select',category=category,options=options,**kw)
def option(id,th,en,requirements):return {'id':id,'name_th':th,'name_en':en,'requirements':requirements}
def filt(prefixes,**kw):return {'prefixes':c(prefixes),'campus':'central',**kw}
GE_GROUPS=[('thai','ภาษาไทย','Thai',c('RAM1101 RAM1102 RAM1103')),('english','ภาษาอังกฤษ','English',['RAM1111']),('language','ภาษาและวัฒนธรรมต่างประเทศ','Foreign language and culture',[f'RAM{x}' for x in list(range(1112,1120))+list(range(1121,1129))]),('digital','ทักษะดิจิทัล','Digital skills',c('RAM1131 RAM1132')),('adaptation','การปรับตัว','Adaptation',c('RAM1141 RAM1142')),('thinking','ทักษะการคิด','Thinking',c('RAM1201 RAM1202 RAM1203 RAM1204')),('entrepreneur','ผู้ประกอบการ','Entrepreneurship',c('RAM1211 RAM1212 RAM1213 RAM1214')),('morality','คุณธรรมคู่ความรู้','Morality and Knowledge',['RAM1301']),('citizen','พลเมืองและจิตอาสา','Citizenship',c('RAM1302 RAM1303')),('culture','ศิลปะและวัฒนธรรม','Art and culture',c('RAM1311 RAM1312'))]
def ge(english=False,hrd=False,fac='humanities',pages=[20,21,22]):
 ch=[]
 for id,th,en,codes in GE_GROUPS:
  codes=copy.copy(codes)
  if english and id=='language':codes=['RAM1112']
  if hrd and id=='adaptation':codes+=['RAM1143']
  if hrd and id=='entrepreneur':codes+=['RAM1215']
  ch.append(req('ge-'+id,th,en,3,'required' if len(codes)==1 else 'pool',codes,category='GE',minCourses=1,maxCourses=1,fac=fac,pages=pages))
 return allr('ge','วิชาศึกษาทั่วไป','General education',ch,category='GE',fac=fac,pages=pages)
def minor(credits=18,exclude=None,fac='humanities',pages=[49]):return req('minor','วิชาโทสาขาเดียว','One minor subject',credits,'minor',category='MINOR',excludedMinorIds=exclude or [],fac=fac,pages=pages)
def free(credits=6,exclude=None,fac='humanities',pages=[49]):return req('free','วิชาเลือกเสรี','Free electives',credits,category='FREE',filter={'campus':'central','exclude':exclude or []},fac=fac,pages=pages)
def semester_plan(terms):
 out=[]
 for i,entries in enumerate(terms):
  for e in entries:
   if isinstance(e,str):out.append({'year':i//2+1,'semester':str(i%2+1),'code':e})
   else:out.append({'year':i//2+1,'semester':str(i%2+1),'requirementId':e[0],'credits':e[1]})
 return out
G1=[('ge-english',3),('ge-thai',3),('ge-digital',3),('ge-adaptation',3),('ge-thinking',3)]
G2=[('ge-language',3),('ge-entrepreneur',3),('ge-morality',3),('ge-citizen',3),('ge-culture',3)]
def tr(id,th,en,requirements,terms,rules=None,notes=None):return {'id':id,'name_th':th,'name_en':en,'requirements':requirements,'plan':semester_plan(terms),'rules':rules or [],'notes':notes or []}
def program(id,tracks):
 a=next(x for x in AUD if x['id']==id);fac=a['faculty']['name_en'];fromyear=2568 if id=='hum-sociology-anthropology' else 2565 if id.startswith('hum-') or id=='hrd' else 2569
 p={'id':id,'facultyId':fac,'facultyName_th':a['faculty']['name_th'],'facultyName_en':{'humanities':'Humanities','law':'Law','political-science':'Political Science','mass-communication':'Mass Communication','hrd':'Human Resource Development'}[fac],'name_th':a['name_th'],'name_en':a['name_en'],'degree':'LL.B.' if id=='law' else 'B.Pol.Sc.' if id=='political-science' else 'B.A.','campus':'central','totalCredits':a['total_credits'],'cohort':{'entryFrom':fromyear,'entryTo':2569,'curriculumYear':2565,'note':'Validated through official2569 guide; historical/transfer equivalences must be reviewed separately.'},'sources':[source(fac,sorted(set(a['plan_pages']+a['requirements_pages']+a['checks'].get('worksheet_pages',[]))))],'tracks':tracks}
 if id.startswith('hum-') or id in ['political-science','hrd']:p['cohort'].pop('curriculumYear')
 if id=='hum-sociology-anthropology':p['cohort']['note']='Original worksheet69 explicitly identifies student IDs68–69.'
 if id=='law':
  evidence=json.loads((AUDIT/'law-cohorts-2567-2569.json').read_text())
  p['cohort'].update(evidence['cohort'])
  p['sources'].extend(evidence['historicalSources'])
 if id=='political-science':p['cohortVariants']=json.loads((AUDIT/'political-science-cohort-variants.json').read_text())
 BUNDLE['programmes'].append(p);return p
H=TEXT['humanities']
anchors=['2.1 วิชาเอกภาษาอังกฤษ','2.2 สาขาวิชาภาษาไทย','2.3 วิชาเอกประวัติศาสตร','2.4 สาขาวิชาภาษาตะวันตก','2.5 สาขาวิชาปรัชญา','2.6 วิชาเอกสังคมวิทยา','2.7 วิชาเอกสารสนเทศศาสตร์','2.8 วิชาเอกภาษาจีน','2.9 สาขาวิชาประวัติศาสตร์เพื่อการท่องเที่ยว','2.10 วิชาเอกภาษาญี่ปุ่น','2.11 วิชาเอกภาษาและวัฒนธรรมตะวันออก','3. หมวดวิชาโท 18 หน่วยกิต']
HS={i+1:part(H,anchors[i],anchors[i+1]) for i in range(11)}
# English: separately enforce specialisation choices and upper-level electives.
engcore=c('ENG2001 ENG2101 ENG2102 ENG2401 ENG2601 ENL2001 ENS3302')
engskills=c('ENG2002 ENG2402 ENG3101 ENG3201 ENG3301 ENG3401 ENG4201 ENG4401')
englit=c('ENG3602 ENG3604 ENG3605 ENG3611 ENG3711 ENG3811 ENG3904 ENG4812 ENG4901 ENG4906')
engtrans=c('ENS4301 ENS4302 ENS4304 ENS4305')
engreq=[ge(True),fixed('core',engcore,category='CORE',pages=[22]),fixed('skills',engskills,pages=[22]),fixed('linguistics-fixed','ENL2003 ENL3104',pages=[22]),pool('linguistics-choice','ENL2101 ENL3103 ENL3108',6,category='MAJOR_REQ',minCourses=2,maxCourses=2,pages=[22]),fixed('literature-fixed','ENG2901',pages=[22]),pool('literature-choice',englit,9,category='MAJOR_REQ',minCourses=3,maxCourses=3,pages=[22]),pool('translation-choice',engtrans,9,category='MAJOR_REQ',minCourses=3,maxCourses=3,pages=[22,23]),req('major-elective','วิชาเอกเลือกระดับ3000–4999','Upper-level major electives',18,filter=filt('ENG ENL ENS',minLevel=3000,maxLevel=4999),pages=[23]),free()]
engterms=[G1+['ENG2001'],G2+['ENG2101'],c('ENG2002 ENG2102 ENG2401 ENL2001 ENL2003 ENG2601'),c('ENG2402 ENG3101 ENG3301 ENL3104 ENG2901 ENS3302'),['ENG3201',('linguistics-choice',3),('literature-choice',3),('major-elective',6)],['ENG3401',('literature-choice',3),('translation-choice',3),('major-elective',6)],['ENG4201',('linguistics-choice',3),('translation-choice',3),('major-elective',3),('free',3)],['ENG4401',('literature-choice',3),('translation-choice',3),('major-elective',3),('free',3)]]
program('hum-english',[tr('standard','หลักสูตรปกติ','Standard',engreq,engterms)])
# Thai and History explicit current-code pools.
thai_req=cs(part(HS[2],'ให้นักศึกษาเรียนวิชาเอกบังคับ 12','1.2 วิชาเอกเลือก'));thai_ele=cs(HS[2].rsplit('1.2 วิชาเอกเลือก 42 หน่วยกิต',1)[1])
thaiterms=[G1+['THA2101'],G2+['THA2105'],c('THA2107 THA2108 THA3212')+[('major-elective',9)],c('THA3102 THA3211')+[('major-elective',9),('minor',3)],c('THA4102 THA4106')+[('major-elective',9),('minor',3)],c('THA4107 THA4201')+[('major-elective',6),('minor',6)],['THA4210',('major-elective',9),('minor',3)],[('minor',3),('free',6)]]
program('hum-thai',[tr('standard','หลักสูตรปกติ','Standard',[ge(),fixed('major-required',thai_req,pages=[25,26]),pool('major-elective',thai_ele,42,minCourses=14,pages=[25,26]),minor(exclude=['minor-thai']),free()],thaiterms)])
his_req=cs(part(HS[3],'วิชาเอกบังคับ','วิชาเอกเลือก'));his_ele=cs(part(HS[3],'วิชาเอกเลือก'))
histerms=[G1,G2,c('HIS1003 HIS1201 HIS2010')+[('major-elective',3),('minor',3)],c('HIS2202 HIS3300 HIS3509')+[('major-elective',3),('minor',3)],c('HIS3105 HIS3200 HIS4601')+[('major-elective',3),('minor',3)],c('HIS3010 HIS3020 HIS4803')+[('major-elective',3),('minor',3)],c('HIS4005 HIS4104')+[('major-elective',3),('minor',3),('free',3)],[('major-elective',9),('minor',3),('free',3)]]
program('hum-history',[tr('standard','หลักสูตรปกติ','Standard',[ge(),fixed('major-required',his_req,pages=[26,27]),pool('major-elective',his_ele,24,pages=[27,28]),minor(exclude=['minor-history']),free()],histerms)])
# Western Languages: retain all four child tracks and their different choice/quota rules.
wparts={}
for i,lang in enumerate(['French','German','Spanish','Russian']):
 st=['2.4.1','2.4.2','2.4.3','2.4.4'][i];en=['2.4.2','2.4.3','2.4.4',None][i];wparts[lang]=part(HS[4],st,en)
west=[];western_pools={}
for lang,th,pre,pp,reqpages in [('French','ภาษาฝรั่งเศส','FRE',6,[28,29]),('German','ภาษาเยอรมัน','GER',7,[30,31]),('Spanish','ภาษาสเปน','SPN',8,[31,32,33]),('Russian','ภาษารัสเซีย','RUS',9,[33,34])]:
 s=wparts[lang];rseg=part(s,'2. วิชาเอกบังคับ','3. วิชาเอกเลือก');els=cs(part(s,'3. วิชาเอกเลือก'));rs=cs(rseg);choices=[]
 if lang=='German':choices=c('GER2101 GER2102 GER2103 GER2401 GER2501 GER2601 GER3505')
 if lang=='Spanish':choices=c('SPN2111 SPN2121 SPN2131 SPN2901 SPN3141 SPN3301 SPN3501 SPN3601')
 rs=[x for x in rs if x not in choices];els=list(dict.fromkeys(els+choices));western_pools[pre]={'required':rs,'elective':els,'choice':choices}
 major=[fixed('western-core','WES2301 WES2501 WES2502',category='CORE',pages=reqpages),fixed('major-required',rs,pages=reqpages)]
 if choices:major.append(pool('required-choice',choices,12,category='MAJOR_REQ',minCourses=4,maxCourses=4,pages=reqpages))
 target={'French':30,'German':33,'Spanish':33,'Russian':36}[lang]
 if lang in ['French','German']:
  upper=24 if lang=='French' else 18
  major.append(allr('major-elective','วิชาเอกเลือก','Major electives',[pool('major-elective-upper',[x for x in els if int(x[3:])>=3000],upper,pages=reqpages),pool('major-elective-other',els,target-upper,pages=reqpages)],category='MAJOR_ELEC',pages=reqpages))
 else:major.append(pool('major-elective',els,target,pages=reqpages))
 rr=[ge()]+major+[minor(exclude=['hum-minor-'+lang.lower()]),free()]
 if lang=='French':terms=[G1+['FRE1011'],G2+['FRE1012'],c('FRE2011 WES2501 FRE2101 FRE2711')+[('minor',3)],c('FRE2012 WES2301 WES2502 FRE2102 FRE2501')+[('minor',3)],c('FRE3011 FRE3207')+[('major-elective',6),('minor',3)],['FRE3012',('major-elective',9),('minor',3)],['FRE4011',('major-elective',9),('minor',3),('free',3)],['FRE4012',('major-elective',6),('minor',3),('free',3)]]
 elif lang=='German':terms=[G1+['GER1011'],G2+['GER1012'],c('GER2011 WES2501')+[('major-elective',6),('minor',3),('free',3)],c('GER2012 WES2301 WES2502')+[('major-elective',3),('minor',3),('free',3)],['GER3011',('required-choice',9),('minor',3)],['GER3012',('required-choice',3),('major-elective',6),('minor',3)],['GER4011',('major-elective',9),('minor',3)],['GER4012',('major-elective',9),('minor',3)]]
 elif lang=='Spanish':terms=[G1+['SPN1011'],G2+['SPN1012'],c('SPN2011 WES2501')+[('required-choice',6),('minor',3),('free',3)],c('SPN2012 WES2301 WES2502')+[('required-choice',3),('minor',3),('free',3)],['SPN3011',('required-choice',3),('major-elective',6),('minor',3)],['SPN3012',('major-elective',9),('minor',3)],['SPN4011',('major-elective',9),('minor',3)],['SPN4012',('major-elective',9),('minor',3)]]
 else:terms=[G1+['RUS1011'],G2+['RUS1012'],c('RUS2011 RUS2103 RUS2105 WES2501')+[('major-elective',3),('minor',3)],c('RUS2012 WES2301 WES2502')+[('major-elective',6),('minor',3)],c('RUS3011 RUS3103')+[('major-elective',9),('minor',3)],['RUS3012',('major-elective',9),('minor',3)],['RUS4011',('major-elective',6),('minor',6)],['RUS4012',('major-elective',3),('free',6)]]
 west.append(tr(lang.lower(),th,lang,rr,terms,notes=[{'th':'วิชาเลือกในแผนเป็นคำแนะนำ ต้องเลือกให้ครบตามเกณฑ์วิชาเอกและไม่ซ้ำวิชาอื่น','en':'The plan recommends elective placement; complete the source-defined major pools without double counting.'}]))
program('hum-western-languages',west)
# Philosophy/Buddhist Studies. PDF68 explicitly says choose13 courses for Plan2.
ph1fixed=c('PHI2005 PHI2203 PHI2303 PHI2305 PHI3103 PHI3301 PHI3306 PHI3307 PHI4204 PHI4304 PHI4309')
ph2choices=c('PHI2103 PHI3103 BDS2100 BDS2101 BDS2102 BDS3201 BDS3202 BDS3203 BDS3204 BDS4102 BDS4103 BDS4201 BDS4202')
ph1ele=cs(part(HS[5],'1. กลุ่มวิชาปรัชญา หน่วยกิต','2. กลุ่มวิชาพุทธศาสน์ศึกษา'))
ph2ele=cs(part(HS[5],'2. กลุ่มวิชาพุทธศาสน์ศึกษา'))
phtracks=[]
for i,en,th,els in [(1,'Philosophy','ปรัชญา',ph1ele),(2,'Buddhist Studies','พุทธศาสน์ศึกษา',ph2ele)]:
 choices=[pool('ph-life','PHI2000 PHI2001',3,category='MAJOR_REQ',minCourses=1,maxCourses=1,pages=[34,35]),pool('ph-reason','PHI2002 PHI2003 PHI2007',3,category='MAJOR_REQ',minCourses=1,maxCourses=1,pages=[34,35])]
 choices+=[fixed('ph-fixed',ph1fixed,pages=[34,35])] if i==1 else [pool('ph-buddhist-choice',ph2choices,33,category='MAJOR_REQ',minCourses=11,maxCourses=11,pages=[35,68])]
 mr=allr('major-required','วิชาเอกตามแผน','Plan-specific major',choices,pages=[34,35,68])
 me=allr('major-elective','วิชาเอกเลือก','Major electives',[pool('ph-upper',[x for x in els if 3000<=int(x[3:])<=4909],18,pages=[35,36,37]),pool('ph-other',els,21,pages=[35,36,37])],category='MAJOR_ELEC')
 if i==1:terms=[G1,G2,[('ph-life',3),('ph-reason',3),'PHI2203','PHI2303',('major-elective',3),('minor',3)],c('PHI2005 PHI2305 PHI3103 PHI3301 PHI4204')+[('minor',3)],c('PHI3307 PHI4304')+[('major-elective',6),('minor',6)],c('PHI3306 PHI4309')+[('major-elective',6),('minor',6)],[('major-elective',18)],[('major-elective',6),('free',6)]]
 else:terms=[G1,G2,[('major-required',12),('major-elective',3),('minor',3)],[('major-required',15),('minor',3)],[('major-required',6),('major-elective',6),('minor',6)],[('major-required',6),('major-elective',6),('minor',6)],[('major-elective',18)],[('major-elective',6),('free',6)]]
 phtracks.append(tr('plan-'+str(i),th,en,[ge(),mr,me,minor(exclude=['hum-minor-philosophy']),free()],terms))
program('hum-philosophy',phtracks)
# Sociology: separate68–69 track pools, shared45-credit required component.
socreq=cs(part(HS[6],'วิชาเอกบังคับ 45 หน่วยกิต','วิชาเอกบังคับแผน'))
socpool1=cs(part(HS[6],'วิชาเอกบังคับแผน 27 หน่วยกิต','แผนที่ 2 สังคมวิทยาประยุกต์ หน่วยกิต'))
socpool2=cs(part(HS[6],'แผนที่ 2 สังคมวิทยาประยุกต์ หน่วยกิต','วิชาเอกเลือก 6 หน่วยกิต'))
soctracks=[]
for i,th,en,pc in [(1,'สังคมวิทยาและมานุษยวิทยาทั่วไป','General Sociology and Anthropology',socpool1),(2,'สังคมวิทยาประยุกต์','Applied Sociology',socpool2)]:
 terms=[G1+['SOC1013'],G2+['ANT1013'],c('SOC2043 SOC2065 SOC2066')+[('major-track',3),('minor',3),('free',3)],c('ANT2029 ANT2078 SOC2033 SOC2067')+[('minor',3),('free',3)],c('SOC3083 SOC3091')+[('major-track',6 if i==1 else 9),('minor',3)]+([('major-elective',3)] if i==1 else []),c('ANT3050 ANT3057')+[('major-track',9 if i==1 else 6),('minor',3)]+([('major-elective',3)] if i==2 else []),['SOC4083',('major-track',6 if i==1 else 3),('minor',3)]+([('major-elective',3)] if i==2 else []),['ANT4053',('major-track',3 if i==1 else 6),('minor',3)]+([('major-elective',3)] if i==1 else [])]
 rr=[ge(),fixed('major-required',socreq,pages=[37]),pool('major-track',pc,27,category='MAJOR_REQ',minCourses=9,maxCourses=9,pages=[37,38]),req('major-elective','วิชาเอกเลือก ANT/SOC','ANT/SOC electives',6,filter=filt('ANT SOC'),pages=[38]),minor(exclude=['hum-minor-sociology']),free()]
 soctracks.append(tr('plan-'+str(i),th,en,rr,terms))
program('hum-sociology-anthropology',soctracks)
# Library Science includes6-credit practicum; Chinese requires exact2/9/5 level quotas.
lisreq=cs(part(HS[7],'วิชาเอกบังคับ','=== PAGE 39 ==='));lisele=['LIS2113']+cs(part(HS[7],'วิชาเอกเลือก'))
listerms=[G1+['LIS2100'],G2+['LIS2101'],c('LIS2103 LIS2202 LIS2207')+[('major-elective',3),('minor',6)],c('LIS2104 LIS2206')+[('major-elective',6),('minor',6)],c('LIS3102 LIS3108')+[('major-elective',6),('minor',6)],['LIS3103',('major-elective',12),('free',3)],['LIS4106',('major-elective',12),('free',3)],['LIS4209']]
program('hum-information-library-science',[tr('standard','หลักสูตรปกติ','Standard',[ge(),fixed('major-required',lisreq,39,pages=[38]),pool('major-elective',lisele,39,pages=[39,40]),minor(exclude=['hum-minor-library']),free()],listerms)])
chireq=cs(part(HS[8],'วิชาเอกบังคับ','วิชาเอกเลือก'));chiele=cs(part(HS[8],'วิชาเอกเลือก'))
chich=[pool('chinese-'+str(n),[x for x in chiele if int(x[3])==n],cr,minCourses=cr//3,maxCourses=cr//3,pages=[40,41]) for n,cr in [(2,6),(3,27),(4,15)]]
chiterms=[G1+['CHI1001'],G2+['CHI1002'],c('CHI2001 CHI2101')+[('chinese-2',6),('minor',6)],c('CHI2002 CHI3113')+[('chinese-3',6),('minor',3),('free',3)],['CHI3101',('chinese-3',12),('minor',3)],['CHI3102',('chinese-3',9),('minor',3),('free',3)],['CHI4101',('chinese-4',9),('minor',3)],['CHI4102',('chinese-4',6)]]
program('hum-chinese',[tr('standard','หลักสูตรปกติ','Standard',[ge(),fixed('major-required',chireq,pages=[40]),allr('major-elective','วิชาเอกเลือกตามระดับ','Major electives by level',chich,category='MAJOR_ELEC'),minor(exclude=['hum-minor-chinese']),free()],chiterms)])
# History for Tourism has a required15-credit single-language sequence.
hitreq=cs(part(HS[9],'ก. วิชาเอกบังคับประวัติศาสตร์','ข. วิชาเอกบังคับภาษาต่างประเทศ'))
hitele=cs(part(HS[9],'วิชาเอกเลือก 27 หน่วยกิต'))
hitlangs=[('english','ภาษาอังกฤษ','English','ENG2001 ENG2101 ENS3402 ENS3403 ENS4402'),('french','ภาษาฝรั่งเศส','French','FRE1011 FRE1012 FRE2011 FRE2012 FRE4410'),('german','ภาษาเยอรมัน','German','GER1011 GER1012 GER2011 GER2012 GER3303'),('russian','ภาษารัสเซีย','Russian','RUS1011 RUS1012 RUS2011 RUS2012 RUS3414'),('chinese','ภาษาจีน','Chinese','CHI1001 CHI1002 CHI2001 CHI2002 CHI3406')]
hitlanguage=select('tourism-language','ภาษาต่างประเทศเพื่อการท่องเที่ยวหนึ่งภาษา','One tourism language',15,[option(id,th,en,[fixed('tourism-'+id,codes,pages=[41,42])]) for id,th,en,codes in hitlangs],pages=[41,42])
hitterms=[G1+['HIS1201'],G2+['HIS1003'],c('HIT2101 HIT2201 HIT2301')+[('tourism-language',3),('major-elective',3),('minor',3)],['HIT2401',('tourism-language',3),('major-elective',6),('minor',3)],c('HIT2402 HIT3203')+[('tourism-language',3),('major-elective',3),('minor',3)],c('HIT3304 HIT3402')+[('tourism-language',3),('major-elective',3),('minor',6)],['HIT4403',('tourism-language',3),('major-elective',6),('minor',3)],['HIT3103',('major-elective',6),('free',6)]]
program('hum-history-tourism',[tr('standard','หลักสูตรปกติ','Standard',[ge(),fixed('major-required',hitreq,pages=[41]),hitlanguage,pool('major-elective',hitele,27,pages=[42,43]),minor(exclude=['hum-minor-history-tourism']),free()],hitterms)])
# Oriental Languages and Cultures: three shared quotas and five coherent language streams.
olc=HS[11]
olc_general=cs(part(olc,'กลุ่มความรู้ทั่วไป','กลุ่มความรู้ด้านสังคมศาสตร์'))
olc_social=cs(part(olc,'กลุ่มความรู้ด้านสังคมศาสตร์','กลุ่มความรู้ด้านภาษาและวัฒนธรรม'))
olc_culture=cs(part(olc,'กลุ่มความรู้ด้านภาษาและวัฒนธรรม','วิชาเอกเลือก (21 หน่วยกิต'))
olcmajor=allr('major-required','กลุ่มวิชาแกน 5/6/8 วิชา','Core groups: 5/6/8 courses',[pool('olc-general',olc_general,15,category='MAJOR_REQ',minCourses=5,maxCourses=5,pages=[44]),pool('olc-social',olc_social,18,category='MAJOR_REQ',minCourses=6,maxCourses=6,pages=[45]),pool('olc-culture',olc_culture,24,category='MAJOR_REQ',minCourses=8,maxCourses=8,pages=[45,46])],pages=[44,45,46])
olcstarts=['1. ภาษาอาหรับ','2. ภาษามลายู','3. ภาษาเมียนมา','4. ภาษาเวียดนาม','5. ภาษาไทย'];olcparts=[part(olc,st,olcstarts[i+1] if i<4 else None) for i,st in enumerate(olcstarts)]
olc_tracks=[]
for i,(id,th,en,pre) in enumerate([('arabic','ภาษาอาหรับ','Arabic','ARA'),('malay','ภาษามลายู','Malay','MAL'),('myanmar','ภาษาเมียนมา','Myanmar','MMR'),('vietnamese','ภาษาเวียดนาม','Vietnamese','VNM'),('thai','ภาษาไทย','Thai','THA')]):
 s=olcparts[i];codes=cs(s)
 if i<4:
  foundation=codes[:4]
  choices=cs(part(s,'กลุ่มการใช้ภาษา','กลุ่มวรรณกรรมและวัฒนธรรม')) if i==0 else codes[4:]
  ele=allr('major-elective','ภาษาเดียวกัน21หน่วยกิต','21 credits in one language',[fixed('language-foundation',foundation,category='MAJOR_ELEC',pages=[46+i//2]),pool('language-advanced',choices,9,minCourses=3,maxCourses=3,pages=[46,47,48])],category='MAJOR_ELEC')
 else:ele=pool('major-elective',codes,21,minCourses=7,maxCourses=7,pages=[49])
 terms=[G1,G2,[('major-required',15),('major-elective',3)],[('major-required',12),('major-elective',3),('minor',3)],[('major-required',12),('major-elective',3),('minor',3)],[('major-required',12),('major-elective',3),('minor',6)],[('major-required',6),('major-elective',6),('minor',3)],[('major-elective',3),('minor',3),('free',6)]]
 olc_tracks.append(tr(id,th,en,[ge(),copy.deepcopy(olcmajor),ele,minor(exclude=['hum-minor-'+id]),free()],terms))
program('hum-oriental-languages-cultures',olc_tracks)
# Law:40 fixed courses,92 credits; the guide leaves six elective placements unlabelled.
L=TEXT['law'];lawfixed=cs(part(L,'กลุ่มวิชาบังคับ 92 หน่วยกิต','กลุ่มวิชาเลือก')) if 'กลุ่มวิชาบังคับ 92 หน่วยกิต' in L else []
# The complete LL.B. table lies on originalPDF8; avoid associate-degree repetitions.
lawfixed=c('LAW1101 LAW1102 LAW1103 LAW1106 LAW2101 LAW2102 LAW2103 LAW2104 LAW2105 LAW2106 LAW2107 LAW2108 LAW2109 LAW2110 LAW2111 LAW2112 LAW2113 LAW3101 LAW3102 LAW3103 LAW3104 LAW3105 LAW3106 LAW3107 LAW3108 LAW3109 LAW3110 LAW3111 LAW3112 LAW3117 LAW4101 LAW4102 LAW4103 LAW4104 LAW4105 LAW4106 LAW4107 LAW4108 LAW4109 LAW4110')
lawelesec='\n'.join(PAGES['law'][n] for n in [9,10,11]);lawelesec=lawelesec[:lawelesec.index('หมวดวิชาเลือกเสรี')]
lawel=[x for x in cs(lawelesec) if x not in lawfixed]
lawexcluded=c('LAW1104 LAW1105 LAW2114 LAW2115 LAW2116 LAW3113 LAW3114 LAW3115 LAW3116')
lawchoice=allr('elective-plan','วิชาเลือกกฎหมายและเลือกเสรี','Law electives and free electives',[pool('law-elective',lawel,12,minCourses=4,maxCourses=4,fac='law',pages=[9,10,11]),free(6,lawexcluded,'law',[11])],category='MAJOR_ELEC',fac='law',pages=[2,3,11])
lawterms=[G1+c('LAW1101 LAW1102'),G2+c('LAW1103 LAW1106'),c('LAW2101 LAW2102 LAW2103 LAW2104 LAW2105 LAW2106')+[('elective-plan',3)],c('LAW2107 LAW2108 LAW2109 LAW2110 LAW2111 LAW2112 LAW2113')+[('elective-plan',3)],c('LAW3101 LAW3102 LAW3103 LAW3104 LAW3105 LAW3106 LAW3112'),c('LAW3107 LAW3108 LAW3109 LAW3110 LAW3111 LAW3117')+[('elective-plan',3)],c('LAW4101 LAW4102 LAW4103 LAW4104 LAW4105')+[('elective-plan',6)],c('LAW4106 LAW4107 LAW4108 LAW4109 LAW4110')+[('elective-plan',3)]]
program('law',[tr('standard','หลักสูตรนิติศาสตรบัณฑิต','Bachelor of Laws',[ge(fac='law',pages=[6,7]),fixed('law-required',lawfixed,92,fac='law',pages=[7,8,9]),lawchoice],lawterms,notes=[{'th':'ช่องวิชาเลือกในแผนไม่ได้ระบุว่าเป็นวิชาเลือกกฎหมายหรือเลือกเสรี ต้องจัดให้รวมเป็นวิชาเลือกกฎหมาย12และเลือกเสรี6หน่วยกิต','en':'The plan labels six slots Elective; allocate12 law-elective and6 free-elective credits without inventing a prescribed semester for either category.'}])])
# Political Science three tracks, each126 credits with distinct category allocations.
P=TEXT['political-science'];polcore=c('POL1101 POL2106 POL2107 POL2200 POL2300 POL4100')
polsections=[part(P,'กลุ่มวิชาเอกการปกครอง 48 หน่วยกิต','กลุ่มวิชาเอกความสัมพันธ์ระหว่างประเทศ 60 หน่วยกิต'),part(P,'กลุ่มวิชาเอกความสัมพันธ์ระหว่างประเทศ 60 หน่วยกิต','กลุ่มวิชาเอกบริหารรัฐกิจ 48 หน่วยกิต'),part(P,'กลุ่มวิชาเอกบริหารรัฐกิจ 48 หน่วยกิต','2.4 วิชาเลือกในคณะรัฐศาสตร์')]
poltracks=[]
# Every option is a published complete1–4 series in the audited Humanities chapter, not invented course numbering.
langseries=[('arabic','ภาษาอาหรับ','Arabic','ARA1001 ARA1002 ARA2001 ARA2002',[46]),('chinese','ภาษาจีน','Chinese','CHI1001 CHI1002 CHI2001 CHI2002',[40]),('french','ภาษาฝรั่งเศส','French','FRE1011 FRE1012 FRE2011 FRE2012',[28]),('german','ภาษาเยอรมัน','German','GER1011 GER1012 GER2011 GER2012',[30]),('greek','ภาษากรีก','Greek','GRK1011 GRK1012 GRK2011 GRK2012',[55]),('hindi','ภาษาฮินดี','Hindi','HIN1001 HIN1002 HIN2001 HIN2002',[50,51]),('japanese','ภาษาญี่ปุ่น','Japanese','JPN1011 JPN1012 JPN2011 JPN2012',[43]),('malay','ภาษามลายู','Malay','MAL1001 MAL1002 MAL2001 MAL2002',[47]),('myanmar','ภาษาเมียนมา','Myanmar','MMR1011 MMR1012 MMR2011 MMR2012',[47]),('russian','ภาษารัสเซีย','Russian','RUS1011 RUS1012 RUS2011 RUS2012',[33]),('sanskrit','ภาษาสันสกฤต','Sanskrit','SKT1001 SKT1002 SKT2001 SKT2002',[50]),('spanish','ภาษาสเปน','Spanish','SPN1011 SPN1012 SPN2011 SPN2012',[32]),('vietnamese','ภาษาเวียดนาม','Vietnamese','VNM1001 VNM1002 VNM2001 VNM2002',[48])]
pol_language=select('foreign-language','ภาษาต่างประเทศพื้นฐาน1–4หนึ่งภาษา','One foreign-language 1–4 sequence',12,[option(id,th,en,[fixed('language-'+id,codes,pages=pg)]) for id,th,en,codes,pg in langseries],fac='political-science',pages=[9])
for i,id,th,en in [(0,'government','การปกครอง','Government'),(1,'international-relations','ความสัมพันธ์ระหว่างประเทศ','International Relations'),(2,'public-administration','บริหารรัฐกิจ','Public Administration')]:
 s=polsections[i];required=cs(part(s,'2.2 วิชาเอกบังคับ','2.3 วิชาเอกเลือก'));ele=cs(part(s,'2.3 วิชาเอกเลือก'))
 rr=[ge(fac='political-science',pages=[5,6]),fixed('core',polcore,category='CORE',fac='political-science',pages=[6]),fixed('major-required',required,fac='political-science',pages=[7+i,8+i,9+i]),pool('major-elective',ele,21 if i==1 else 24,fac='political-science',pages=list(range(9,11)) if i==1 else [7,8,9] if i==0 else [10,11,12]),req('faculty-elective','วิชาเลือกในคณะรัฐศาสตร์','Political Science faculty electives',12 if i==1 else 18,category='FACULTY_ELEC',filter=filt('POL'),fac='political-science',pages=[13]),free(6 if i==1 else 12,fac='political-science',pages=[13])]
 if i==1:rr.insert(3,copy.deepcopy(pol_language))
 if i==0:terms=[G1+['POL1101'],G2+['POL2106'],c('POL2100 POL2101 POL2102 POL2104 POL2107 POL2200'),c('POL2105 POL2108 POL2109 POL2300')+[('major-elective',6)],['POL3128',('major-elective',6),('faculty-elective',3),('free',3)],[('major-elective',9),('faculty-elective',3),('free',3)],['POL4100',('major-elective',3),('faculty-elective',6),('free',3)],[('faculty-elective',6),('free',3)]]
 elif i==1:terms=[G1+['POL1101'],G2+['POL2200'],c('POL2106 POL2107 POL2201 POL2202 POL2203')+[('foreign-language',3)],c('POL2300 POL2204 POL2205 POL2210 POL2211')+[('foreign-language',3)],['POL3210',('major-elective',6),('faculty-elective',3),('foreign-language',3)],[('major-elective',6),('faculty-elective',6),('foreign-language',3)],['POL4100',('major-elective',9),('free',3)],['LAW4103',('faculty-elective',3),('free',3)]]
 else:terms=[G1+['POL1101'],G2+['POL2300'],c('POL2106 POL2107 POL2108 POL2200 POL2301 POL2302'),c('POL2303 POL3300')+[('major-elective',6),('faculty-elective',6)],c('POL3301 POL3302')+[('major-elective',6),('faculty-elective',3)],['POL3311',('major-elective',6),('free',6)],['POL4100',('major-elective',6),('faculty-elective',6)],[('faculty-elective',3),('free',6)]]
 rules=[]
 if i==1:
  for lid,lth,len_,codes,pg in langseries:
   cc=c(codes)
   for j in range(1,4):rules.append({'code':cc[j],'prerequisite':{'course':cc[j-1]},'source':source('political-science',[9],'The IR requirement explicitly requires consecutive basic levels1–4; this is scoped to the IR language requirement, not assumed university-wide.')})
 poltracks.append(tr(id,th,en,rr,terms,rules))
program('political-science',poltracks)
# Mass Communication: preserve the9-credit capstone choice and100-earned-credit gate.
M=TEXT['mass-communication'];mcore=c('CDM1101 CDM2102 CDM2103 CDM2104 CDM2105 CDM3106')
mpool=[x for x in cs('\n'.join(PAGES['mass-communication'][n] for n in [4,5,6])) if x.startswith('CDM') and x not in mcore and x not in c('CDM4501 CDM4502 CDM4503')]
capstone=select('capstone','วิชาเลือก9หน่วยกิตสุดท้าย','Final 9-credit pathway',9,[option('regular','วิชาเอกเลือกทั่วไป','Regular major electives',[pool('capstone-regular',mpool,9,minCourses=3,maxCourses=3,fac='mass-communication',pages=[6])]),option('internship','การฝึกงาน','Internship',[fixed('capstone-internship','CDM4501',9,category='MAJOR_ELEC',fac='mass-communication',pages=[6])]),option('project-seminar','โครงงานและสัมมนา','Project and seminar',[fixed('capstone-project','CDM4502 CDM4503',9,category='MAJOR_ELEC',fac='mass-communication',pages=[6])])],category='MAJOR_ELEC',fac='mass-communication',pages=[6])
mterms=[G1,G2,c('CDM1101 CDM2102 CDM2103')+[('major-elective',9)],c('CDM2104 CDM2105')+[('major-elective',12)],[('major-elective',12),('minor',6)],['CDM3106',('major-elective',9),('minor',6)],[('major-elective',6),('minor',3),('free',6)],[('capstone',9)]]
mrules=[{'code':x,'prerequisite':{'earnedCredits':100},'consent':{'id':'mass-practice-contact','name_th':'ติดต่อคณะก่อนลงทะเบียนฝึกงาน/โครงงาน/สัมมนา','name_en':'Contact the faculty before registering for internship/project/seminar'},'source':source('mass-communication',[6])} for x in c('CDM4501 CDM4502 CDM4503')]
program('mass-communication',[tr('standard','หลักสูตรปกติ','Standard',[ge(fac='mass-communication',pages=[3,4]),fixed('core',mcore,category='CORE',fac='mass-communication',pages=[4]),pool('major-elective',mpool,48,fac='mass-communication',pages=[5,6]),capstone,minor(15,['mass-minor-communication'],'mass-communication',[6]),free(6,c('CDM4501 CDM4502 CDM4503'),'mass-communication',[6])],mterms,mrules)])
# Human Resource Development: original columns resolve all20 mandatory placements.
D=TEXT['hrd'];drequired=cs(part(D,'2.1 กลุ่มวิชาเอกบังคับ','2.2 กลุ่มวิชาเอกเลือก'));delective=cs(part(D,'2.2 กลุ่มวิชาเอกเลือก','3. วิชาโท 18 หน่วยกิต'))
dterms=[G1,G2,c('HRD2101 HRD2102 HRD2140 HRD2141 HRD2142 HRD2143'),c('HRD2144 HRD2145 HRD2146 HRD2147 HRD2148 HRD2149'),c('HRD3150 HRD3151 HRD3152')+[('major-elective',6),('minor',3)],c('HRD3153 HRD3154')+[('major-elective',6),('minor',3)],c('HRD4155 HRD4156')+[('minor',9)],['HRD4122',('minor',3),('free',6)]]
program('hrd',[tr('standard','หลักสูตรปกติ','Standard',[ge(hrd=True,fac='hrd',pages=[3,4]),fixed('major-required',drequired,60,fac='hrd',pages=[4,5]),pool('major-elective',delective,12,minCourses=4,maxCourses=4,fac='hrd',pages=[5]),minor(18,['hrd-minor-development'],'hrd',[6]),free(fac='hrd',pages=[6])],dterms)])
# Shared minor registry: all20 source-defined Humanities minors, plus four other faculty rules.
minor_sections={}
for i in range(1,21):
 pat=r'3\.'+str(i)+r'\.?\s+วิชาโท';m=re.search(pat,H)
 if m:
  end=re.search(r'3\.'+str(i+1)+r'\.?\s+วิชาโท',H[m.end():]) if i<20 else None
  minor_sections[i]=H[m.start():m.end()+end.start()] if end else H[m.start():H.index('=== PAGE 60 ===',m.end())]
def addminor(id,th,en,requirements,pages,topUp=None,exclude=None,fac='humanities',**kw):
 for r in requirements:
  def cat(n):
   n['category']='MINOR'
   for x in n.get('children',[]):cat(x)
   for o in n.get('options',[]):
    for x in o['requirements']:cat(x)
  cat(r)
 d={'id':id,'name_th':th,'name_en':en,'facultyId':fac,'campuses':['central'],'requirements':requirements,'source':source(fac,pages),'excludedProgramIds':exclude or []}
 if topUp:d['topUp']=topUp
 d.update(kw);BUNDLE['minors'].append(d);return d
addminor('hum-minor-english','ภาษาอังกฤษ','English',[fixed('english-fixed','ENG2001 ENG2401',pages=[50]),pool('english-speaking','ENG2101 ENG2102 ENG2402',3,minCourses=1,maxCourses=1,pages=[50]),pool('english-foundation','ENG2601 ENL2001 ENS3302',3,minCourses=1,maxCourses=1,pages=[50]),req('english-elective','วิชาเลือกระดับ3000–4999','Upper-level English electives',6,filter=filt('ENG ENL ENS',minLevel=3000,maxLevel=4999),pages=[50])],[50],topUp={'filter':filt('ENG ENL ENS')},exclude=['hum-english'])
addminor('hum-minor-thai','ภาษาไทย','Thai',[fixed('thai-fixed','THA2105 THA2108 THA3211',pages=[50]),pool('thai-elective',list(dict.fromkeys(thai_req+thai_ele)),9,pages=[50])],[50],topUp={'filter':filt('THA FOL')},exclude=['hum-thai'])
palpool=cs(part(minor_sections[3],'หมวดวิชาพื้นฐาน'))
addminor('hum-minor-pali-sanskrit-hindi','ภาษาบาลี สันสกฤตและฮินดี','Pali,Sanskrit and Hindi',[fixed('indic-fixed','PAL1001 SKT1001 HIN1001',pages=[50]),pool('indic-elective',palpool,9,minCourses=3,maxCourses=3,pages=[50,51])],[50,51],topUp={'filter':filt('PAL SKT HIN')})
# Simple four-foundation-course minors; their advanced pools remain independently scoped.
for num,id,th,en,pre,fixedcodes,pg in [(4,'malay','ภาษามลายู','Malay','MAL','MAL1001 MAL1002 MAL2001 MAL2002',[51]),(5,'japanese','ภาษาญี่ปุ่น','Japanese','JPN','JPN1011 JPN1012 JPN2011 JPN2012',[51,52]),(7,'arabic','ภาษาอาหรับ','Arabic','ARA','ARA1001 ARA1002 ARA2001 ARA2002',[53]),(9,'french','ภาษาฝรั่งเศส','French','FRE','FRE1011 FRE1012 FRE2011 FRE2012',[54,55]),(10,'german','ภาษาเยอรมัน','German','GER','GER1011 GER1012 GER2011 GER2012',[55]),(11,'spanish','ภาษาสเปน','Spanish','SPN','SPN1011 SPN1012 SPN2011 SPN2012',[55]),(12,'russian','ภาษารัสเซีย','Russian','RUS','RUS1011 RUS1012 RUS2011 RUS2012',[55]),(13,'greek','ภาษากรีก','Greek','GRK','GRK1011 GRK1012 GRK2011 GRK2012',[55,56])]:
 if num==5:er=pool(id+'-elective','JPN1201 JPN2111 JPN2131 JPN2141 JPN2211 JPN3111',6,minCourses=2,maxCourses=2,pages=pg)
 else:er=req(id+'-elective','วิชาโทเลือก','Minor electives',6,filter=filt(pre,**({'minLevel':3000} if num==10 else {})),pages=pg)
 ex=['hum-japanese'] if num==5 else []
 addminor('hum-minor-'+id,th,en,[fixed(id+'-foundation',fixedcodes,pages=pg),er],pg,topUp={'filter':filt(pre)},exclude=ex)
addminor('hum-minor-chinese','ภาษาจีน','Chinese',[req('chinese-2','วิชาภาษาจีนระดับ2หนึ่งวิชา','One level2 Chinese course',3,filter=filt('CHI',minLevel=2000,maxLevel=2999),minCourses=1,maxCourses=1,pages=[52]),req('chinese-3','วิชาภาษาจีนระดับ3สองวิชา','Two level3 Chinese courses',6,filter=filt('CHI',minLevel=3000,maxLevel=3999),minCourses=2,maxCourses=2,pages=[52]),req('chinese-elective','วิชาโทเลือกภาษาจีน','Chinese minor electives',9,filter=filt('CHI',minLevel=1000,maxLevel=4999),pages=[52,53])],[52,53],topUp={'filter':filt('CHI')},exclude=['hum-chinese'])
addminor('hum-minor-folklore','คติชนวิทยา','Folklore',[fixed('folklore-fixed','FOL3102 FOL3106 FOL3201 FOL4208',pages=[53]),req('folklore-elective','วิชาโทเลือกคติชนวิทยา','Folklore electives',6,filter=filt('FOL'),pages=[54])],[53,54],topUp={'filter':filt('FOL')})
addminor('hum-minor-library','สารสนเทศศาสตร์และบรรณารักษศาสตร์','Information and Library Science',[pool('library-foundation',[x for x in lisreq if x!='LIS4209'],9,minCourses=3,maxCourses=3,pages=[56]),req('library-elective','วิชาโทเลือก LIS ยกเว้นฝึกงาน','LIS electives excluding practicum',9,filter=filt('LIS',exclude=['LIS4209']),pages=[56])],[56],topUp={'filter':filt('LIS',exclude=['LIS4209'])},exclude=['hum-information-library-science'])
addminor('hum-minor-philosophy','ปรัชญา','Philosophy',[req('philosophy-any','วิชาที่ภาควิชาปรัชญาเปิดสอน','Courses offered by Philosophy department',18,filter=filt('PHI BDS'),pages=[56,57])],[56,57],topUp={'filter':filt('PHI BDS')},exclude=['hum-philosophy'])
addminor('hum-minor-history','ประวัติศาสตร์','History',[fixed('history-fixed','HIS1003 HIS1201 HIS2202 HIS3300',pages=[57]),pool('history-elective',list(dict.fromkeys(his_req+his_ele)),6,pages=[57])],[57],topUp={'filter':filt('HIS')},exclude=['hum-history'])
hitminorpool=cs(part(minor_sections[17],'วิชาโทเลือก'))
addminor('hum-minor-history-tourism','ประวัติศาสตร์เพื่อการท่องเที่ยว','History for Tourism',[fixed('tourism-fixed','HIT2101 HIT2201 HIT2301',pages=[57]),pool('tourism-elective',hitminorpool,9,pages=[57,58])],[57,58],topUp={'filter':filt('HIT')},exclude=['hum-history-tourism'])
addminor('hum-minor-sociology','สังคมวิทยาและมานุษยวิทยา','Sociology and Anthropology',[req('sociology-any','วิชา ANT/SOC','ANT/SOC courses',18,filter=filt('ANT SOC'),minCourses=6,maxCourses=6,pages=[58])],[58],topUp={'filter':filt('ANT SOC')},exclude=['hum-sociology-anthropology'])
crtpool=cs(part(minor_sections[19],'วิชาโทเลือก'))
addminor('hum-minor-culture-tourism','วัฒนธรรมเพื่อการท่องเที่ยว','Culture for Tourism',[fixed('culture-fixed','CRT1003 CRT2002 CRT2009',pages=[58]),pool('culture-elective',crtpool,9,pages=[58])],[58],topUp={'filter':filt('CRT')})
mmrpool=cs(part(minor_sections[20],'วิชาโทเลือก'))
addminor('hum-minor-myanmar','ภาษาเมียนมา','Myanmar',[fixed('myanmar-fixed','MMR1011 MMR1012 MMR2011',pages=[58,59]),pool('myanmar-elective',mmrpool,9,pages=[59])],[58,59],topUp={'filter':filt('MMR')})
addminor('hrd-minor-development','การพัฒนาทรัพยากรมนุษย์','Human Resource Development',[fixed('hrd-fixed','HRD2101 HRD2140 HRD2143 HRD2145 HRD3152',fac='hrd',pages=[6]),pool('hrd-elective',list(dict.fromkeys(drequired+delective)),3,fac='hrd',pages=[6])],[6],fac='hrd',topUp={'codes':list(dict.fromkeys(drequired+delective))},exclude=['hrd'])
addminor('mass-minor-communication','นิเทศศาสตร์และสื่อดิจิทัล','Communication Arts and Digital Media',[fixed('communication-fixed','CDM1101',fac='mass-communication',pages=[6]),pool('communication-elective',[x for x in mcore+mpool if int(x[3:])>=2000],12,fac='mass-communication',pages=[6])],[6],fac='mass-communication',topUp={'codes':[x for x in mcore+mpool if int(x[3:])>=2000]},exclude=['mass-communication'])
addminor('pol-minor-political-science','รัฐศาสตร์','Political Science',[fixed('political-foundation','POL2106 POL2200 POL2300',fac='political-science',pages=[13])],[13],fac='political-science',topUp={'filter':filt('POL',minLevel=3000,maxLevel=4999)},exclude=['political-science'])
addminor('eco-minor-economics','เศรษฐศาสตร์','Economics',[fixed('economics-foundation','ECO1121 ECO1122',fac='economics',pages=[8]),pool('economics-theory','ECO2121 ECO2122',3,minCourses=1,maxCourses=1,fac='economics',pages=[8]),req('economics-elective','วิชาเศรษฐศาสตร์ระดับ2000ขึ้นไป','Economics at level2000+',6,filter=filt('ECO',minLevel=2000),fac='economics',pages=[8])],[8],fac='economics',topUp={'filter':filt('ECO',minLevel=2000)},exclude=['economics'],overlapSubstitution={'filter':filt('ECO')})
# No Law minor rules appear in its chapter. Humanities explicitly authorises same-field study in such faculties.
addminor('law-minor-humanities-fallback','กฎหมาย','Law',[],[49],fac='humanities',topUp={'filter':filt('LAW')},exclude=['law'],allowedFacultyIds=['fac-hum'])
BUNDLE['minors'][-1]['facultyId']='law';BUNDLE['minors'][-1]['source']['note']+='; Only for Humanities home programmes under PDF49 rule3; no independent university-wide Law minor is asserted.'
# Faculty IDs are shared with the live model; source provenance retains full faculty labels.
fid={'humanities':'fac-hum','law':'fac-law','political-science':'fac-pol','economics':'fac-eco','mass-communication':'fac-mass','hrd':'fac-hrd'}
for x in BUNDLE['programmes']+BUNDLE['minors']:x['facultyId']=fid[x['facultyId']]
for p in BUNDLE['programmes']:
 for t in p['tracks']:
  for r in t['requirements']:
   if r['kind']=='minor':r['excludedMinorIds']=['hum-'+x if x.startswith('minor-') else x for x in r.get('excludedMinorIds',[])]
# Term-only restrictions in current Chinese requirements; apply wherever those courses are eligible.
chiterms_rules={'CHI3110':['2'],'CHI3112':['1'],'CHI3303':['2'],'CHI3401':['1'],'CHI3402':['2'],'CHI3405':['2'],'CHI3406':['1'],'CHI3407':['2'],'CHI3408':['1'],'CHI4302':['1'],'CHI4401':['1']}
chi_rules=[{'code':code,'offeredTerms':terms,'source':source('humanities',[40,41])} for code,terms in chiterms_rules.items()]
polrule={'code':'POL4284','prerequisite':{'all':[{'course':'POL2200'},{'course':'POL2202'}]},'consent':{'id':'pol4284-faculty-contact','name_th':'ติดต่อคณะรัฐศาสตร์ก่อนลงทะเบียน POL4284','name_en':'Contact Political Science faculty before registering POL4284'},'source':{'url':'http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf','pages':[147],'note':'Exact current offering note: pass POL2200 and POL2202 and contact faculty before registration.'}}
for p in BUNDLE['programmes']:
 for t in p['tracks']:
  # Never manufacture pass-course prerequisites from an ordinary numbered language sequence.
  t['rules']=copy.deepcopy([polrule]+chi_rules+mrules)
for m in BUNDLE['minors']:
 if m['id']=='hum-minor-chinese':m['rules']=copy.deepcopy(chi_rules)
 if m['id']=='pol-minor-political-science':m['rules']=[copy.deepcopy(polrule)]
# Nonstandard credits from original published tables, independently of the catalogue parser.
verified_credits={'LIS4209':6,'CDM4501':9,'CDM4502':6,'CDM4503':3}
def coursecredits(code):
 if code in verified_credits:return verified_credits[code]
 if code in creditfix:return creditfix[code]
 s=catalog.get(code,{}).get('หน่วยกิต','')
 try:return float(s)
 except:return None
# Only verified source corrections/missing rows belong here; the main importer owns the entire catalogue.
for code,credits in verified_credits.items():
 row=catalog.get(code)
 if row and row.get('หน่วยกิต')!=str(credits):
  fac='humanities' if code.startswith('LIS') else 'mass-communication';pg=[38] if code.startswith('LIS') else [6]
  BUNDLE['courses'].append({'code':code,'name_th':row['ชื่อวิชา (ไทย)'],'name_en':row['ชื่อวิชา (อังกฤษ)'] or None,'credits':credits,'source':source(fac,pg)})
MISSING_SOURCE_ROWS=[
 ('BDS4201','พุทธปรัชญาในพระอภิธรรมปิฎก 1','Buddhist Philosophy in Abhidhamma Pitaka 1',3,'humanities',35),
 ('CDM4501','การฝึกงานด้านนิเทศศาสตร์และสื่อดิจิทัล','Field Work in Communication Arts and Digital Media',9,'mass-communication',6),
 ('CDM4502','โครงงานด้านนิเทศศาสตร์และสื่อดิจิทัล','Project in Communication Arts and Digital Media',6,'mass-communication',6),
 ('CDM4503','สัมมนาด้านนิเทศศาสตร์และสื่อดิจิทัล','Seminar in Communication Arts and Digital Media',3,'mass-communication',6),
 ('FRE3108','ความเข้าใจในการฟังสื่อภาพและเสียงภาษาฝรั่งเศส','Listening Comprehension in French Audiovisuals',3,'humanities',28),
 ('FRE3208','การอ่านและการเขียนภาษาฝรั่งเศส 2','French Reading and Writing 2',3,'humanities',28),
 ('FRE4301','การแปลภาษาฝรั่งเศสเป็นไทย 1','Translation from French into Thai 1',3,'humanities',28),
 ('FRE4722','สังคมและวัฒนธรรมของประเทศผู้ใช้ภาษาฝรั่งเศส','Francophone Society and Culture',3,'humanities',29),
 ('GER2401','ความรู้เบื้องต้นเกี่ยวกับวรรณคดีภาษาเยอรมัน','Introduction to German Literature',3,'humanities',30),
 ('GER4407','เปรียบเทียบวรรณกรรมไทย - เยอรมัน','Comparative Literature:Thai-German',3,'humanities',31),
 ('HIS3107','ประวัติศาสตร์บริโภคนิยม','History of Consumerism',3,'humanities',27),
 ('JPN1201','วัฒนธรรมและสังคมญี่ปุ่น','Japanese Culture and Society',3,'humanities',43),
 ('OLC2101','เทศกาล งานประเพณี และพิธีกรรมอาหรับ','Arab Festivals,Traditional Ceremonies and Formalities',3,'humanities',45),
 ('PHI2000','ชีวิต : ความหมายและคุณค่า','Life:Meaning and Value',3,'humanities',34),
 ('PHI2001','วัฒนธรรมและความหลากหลายของศาสนา','Culture and Diversity of Religions',3,'humanities',34),
 ('PHI2002','ตรรกศาสตร์','Logic',3,'humanities',34),
 ('PHI2003','ปรัชญาทั่วไป','General Philosophy',3,'humanities',34),
 ('PHI2007','หลักการใช้เหตุผล','Principles of Reasoning',3,'humanities',34),
 ('POL4213','บทบาทไทยกับการเมืองโลกในศตวรรษที่ 21','The Role of Thailand and World Politics in the 21st Century',3,'political-science',9),
 ('POL4358','นโยบายและบริการสาธารณะสำหรับศตวรรษที่ 21','Policy and Public Service for the 21st Century',3,'political-science',12),
 ('RAM1143','ศาสตร์แห่งทรัพยากรมนุษย์และองค์การ','Science of Human Resource and Organization',3,'hrd',4),
 ('RAM1215','ชีวิต','Life',3,'hrd',4),
 ('RUS2107','ประมวลคำศัพท์ภาษารัสเซียในชีวิตประจำวัน','Russian Terminology for Everyday Life',3,'humanities',33),
 ('RUS3413','ภาษารัสเซียธุรกิจ','Business Russian',3,'humanities',34),
 ('RUS3414','ภาษารัสเซียสำหรับมัคคุเทศก์','Russian for Tour Guides',3,'humanities',34),
 ('RUS3415','ภาษารัสเซียด้านการโรงแรม','Russian for Hotel Work',3,'humanities',34),
 ('RUS4105','การแปลภาษารัสเซียเป็นไทย','Translation:Russian-Thai',3,'humanities',34),
 ('SPN4313','วรรณคดีสเปนศตวรรษที่ 20','20th Century Spanish Literature',3,'humanities',32),
 ('SPN4401','วรรณคดีลาตินอเมริกันศตวรรษที่ 20','20th Century Latin American Literature',3,'humanities',32),
]
for code,th,en,credits,fac,page in MISSING_SOURCE_ROWS:
 BUNDLE['courses'].append({'code':code,'name_th':th,'name_en':en,'credits':credits,'source':source(fac,[page],'Missing row in supplied combined CSV; recovered from exact current source code and its table/choice brace. Not a legacy-code substitution.')})
# Economics minor prerequisites remain binding even though the parent degree is withheld.
# The official table distinguishes passed prerequisites from alternatives permitting co-registration.
eco_rules=[]
for match in re.finditer(r'(?m)^(ECO\d{4})\s+PR\s+([\s\S]*?)(?=^ECO\d{4}\s+PR|\Z)',PAGES['economics'][9]):
 code,body=match.groups();refs=cs(body)
 expr={'course':refs[0]} if len(refs)==1 else {'all':[{'course':x} for x in refs]}
 r={'code':code,'source':source('economics',[9])}
 if code=='ECO2125':r['prerequisite']={'any':[{'course':'ECO1123'},{'concurrent':{'all':[{'course':'ECO2121'},{'course':'ECO2122'}]}}]}
 elif code in ['ECO3220','ECO4225']:r['corequisite']=expr
 else:r['prerequisite']=expr
 if code=='ECO4331':r['blockedReason']={'th':'ยังไม่ยืนยันการใช้ ACC1103 แทนบุรพวิชา ACC1130 สำหรับนักศึกษารหัส65ขึ้นไป','en':'The ACC1130 prerequisite is restricted to older cohorts; ACC1103 equivalence for65+ entrants is not verified.'}
 eco_rules.append(r)
# A legacy dependency referenced by the current table: preserve its identity, never invent equivalence.
BUNDLE['courses'].append({'code':'ACC1130','name_th':'การบัญชีทั่วไป','name_en':'General Accounting','credits':3,'source':{'url':'https://www.ru.ac.th/th/Center_study_plan/16/04_64.pdf','pages':[19],'note':'Accepted exact-code Thai-name recovery from prior name-audit.csv;3 credits and62–64-only eligibility independently stated by current2/2569 MR30 PDF1. This is not ACC1103 equivalence.'}})
eco_rules.append({'code':'ACC1130','blockedReason':{'th':'ประกาศปัจจุบันให้ลงทะเบียนเฉพาะนักศึกษารหัส62–64 ไม่ใช่หลักสูตรรหัส65ขึ้นไป','en':'The current offering restricts ACC1130 to62–64 entrants; the current curricula use65+ entry scopes.'},'source':{'url':'http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf','pages':[1]}})
# Course-wide eligibility remains binding through any programme, minor or free-elective route.
BUNDLE['globalRules']=copy.deepcopy([polrule]+chi_rules+mrules+eco_rules)
minor_ids={m['id'] for m in BUNDLE['minors']}
for p in BUNDLE['programmes']:
 for t in p['tracks']:
  t['rules']=[]
  for r in t['requirements']:
   if r['kind']=='minor':r['excludedMinorIds']=[x for x in r.get('excludedMinorIds',[]) if x in minor_ids]
   if p['id']=='law' and r['id']=='elective-plan':
    fr=next(x for x in r['children'] if x['id']=='free');fr['filter']['credits']=[3];fr['minCourses']=2;fr['maxCourses']=2
for m in BUNDLE['minors']:m.pop('rules',None)
apply_display_labels(BUNDLE)
apply_historical_humanities(BUNDLE)
OUT=ROOT/'server/data/curricula/humanities-other.json';OUT.write_text(json.dumps(BUNDLE,ensure_ascii=False,indent=2)+'\n')
print('Wrote',OUT,len(BUNDLE['programmes']),'programmes',len(BUNDLE['minors']),'minors')
