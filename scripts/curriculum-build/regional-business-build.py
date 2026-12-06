import os
"""Reproducible current regional degree and central Business-minor data from audited PDFs."""
import pathlib,json,fitz,collections,csv
ROOT=pathlib.Path(__file__).resolve().parents[2]
AUDIT=ROOT/'docs/research/programme-readiness-2026-12-04'
BASE=pathlib.Path(os.environ.get('RU_DOWNLOADS', str(pathlib.Path.home()/'Downloads')))
pdf=fitz.open(BASE/'ภูมิภาค.pdf')
url='https://drive.google.com/file/d/1kP8QkGAyc_zSlfKJwSKF-HwsjpGt23b9/view?usp=sharing'
burl='https://www.ru.ac.th/th/Center_study_plan/21/05_69.pdf'
validation=json.loads((AUDIT/'regional-plan-validation.json').read_text())
rows=json.loads((AUDIT/'parts/business-regional.json').read_text())
regional=[r for r in rows if r['campus']=='regional']
labels={'GE':('ศึกษาทั่วไป','General education'),'CORE':('วิชาแกน','Core'),'MAJOR_REQ':('เอกบังคับ','Major required'),'MAJOR_ELEC':('เอกเลือก','Major elective'),'FACULTY_ELEC':('เลือกในคณะ','Faculty electives'),'FREE':('เลือกเสรี','Free electives'),'MINOR':('วิชาโท','Minor')}
faculty={'Law':('fac-law','นิติศาสตร์'),'Business Administration':('fac-bus','บริหารธุรกิจ'),'Political Science':('fac-pol','รัฐศาสตร์'),'Mass Communication':('fac-mass','สื่อสารมวลชน')}
def req(id,cat,credits,kind='pool',codes=None,filter=None,source=None,**kw):
 th,en=labels[cat];r=dict(id=id,name_th=th,name_en=en,category=cat,credits=credits,kind=kind,**kw)
 if codes is not None:r['codes']=codes
 if filter is not None:r['filter']=filter
 if source:r['source']=source
 return r
cohort_evidence={p['id']:p for p in json.loads((ROOT/'docs/research/regional-cohorts-2565-2569.json').read_text())['programmes']}
programmes=[]
for row,v in zip(regional,validation):
 page=v['pdf_page'];src={'url':url,'pages':[page]};groups=collections.defaultdict(list);pl=[]
 for c in v['rows']:
  x=pdf[page-1].search_for(c['code'])[0].x0;y=pdf[page-1].search_for(c['code'])[0].y0
  if page==56:cat='GE' if x<130 else 'MAJOR_REQ' if x<310 else 'MAJOR_ELEC'
  elif page==66:cat='GE' if x<130 else 'CORE' if x<220 else 'MAJOR_REQ' if x<310 else 'MAJOR_ELEC' if x<400 else 'FREE'
  elif page==74:cat='GE' if x<130 else 'CORE' if x<220 else ('MAJOR_REQ' if y<390 else 'MAJOR_ELEC') if x<310 else 'FACULTY_ELEC'
  else:cat='GE' if x<130 else 'MAJOR_REQ' if x<220 else 'MAJOR_ELEC'
  groups[cat].append(c['code']);year,sem=c['semester'].split('/')
  pl.append({'year':int(year),'semester':sem,'code':c['code']})
 requirements=[]
 for cat,credits in row['checks']['category_credits'].items():
  cat={'REQUIRED':'MAJOR_REQ','ELECTIVE':'MAJOR_ELEC'}.get(cat,cat)
  if cat=='FREE':requirements.append(req('free','FREE',credits,filter={'campus':'regional',**({'credits':[3],'exclude':['LAW1104','LAW1105','LAW2114','LAW2115','LAW2116','LAW3113','LAW3114','LAW3115','LAW3116']} if page==56 else {})},source=src,**({'minCourses':2,'maxCourses':2} if page==56 else {})))
  elif cat=='MINOR':requirements.append(req('minor','MINOR',15,kind='minor',allowedMinorIds=['reg-minor-law','reg-minor-mgt','reg-minor-pol'],source=src))
  else:
   kind='required' if cat in ['GE','CORE','MAJOR_REQ'] else 'pool'
   requirements.append(req(cat.lower(),cat,credits,kind,groups[cat],source=src))
 if page==56:pl += [{'year':2,'semester':'1','requirementId':'free','credits':3},{'year':4,'semester':'1','requirementId':'free','credits':3}]
 if page==74:pl += [{'year':3,'semester':'1','requirementId':'free','credits':3},{'year':3,'semester':'2','requirementId':'free','credits':6},{'year':4,'semester':'1','requirementId':'free','credits':3}]
 if page==82:pl += [{'year':3,'semester':'1','requirementId':'minor','credits':6},{'year':3,'semester':'2','requirementId':'minor','credits':6},{'year':4,'semester':'1','requirementId':'minor','credits':3},{'year':4,'semester':'1','requirementId':'free','credits':6}]
 fid,fth=faculty[row['faculty']]
 programme={'id':row['id'],'facultyId':fid,'facultyName_th':fth,'facultyName_en':row['faculty'],'name_th':row['name_th'],'name_en':row['name_en'],'degree':'LLB' if page==56 else 'BBA' if page==66 else 'BPolSc' if page==74 else 'BA','campus':'regional','totalCredits':row['total_credits'],'cohort':{'entryFrom':2569,'entryTo':2569,'note':'Verified regional 2569 entry guide; earlier-entry transfer rules need individual faculty approval.'},'sources':[{'url':url,'pages':[page,*row['plan_pages']]}],'tracks':[{'id':'standard','name_th':row['name_th'],'name_en':row['name_en'],'requirements':requirements,'rules':[],'plan':pl,'notes':[{'th':'แผนสำหรับนักศึกษาเข้าใหม่ 2569 การเทียบโอนต้องได้รับการอนุมัติจากคณะ ตารางบรรยายกำลังตรวจสอบ','en':'For new 2569 entrants. Transfer credit requires faculty approval. Lecture timetable verification is pending.'}]}]}
 evidence=cohort_evidence[programme['id']]
 programme['cohort']=evidence['cohort']
 programme['sources']+=evidence['sources']
 programme['tracks'][0]['notes']=evidence['notes']
 if programme['id']=='reg-cdm':programme['cohortVariants']=json.loads((ROOT/'docs/research/regional-cdm-cohort-variants.json').read_text())
 assert sum(r['credits'] for r in requirements)==programme['totalCredits']
 programmes.append(programme)
minors=[]
def minor(id,th,en,required,prefix,elec,total,page=58,codes=None):
 source={'url':burl,'pages':[page]};rs=[]
 if required:rs.append(req('required','MINOR',3*len(required),'required',required,source=source))
 rs.append(req('elective','MINOR',elec,codes=codes,filter=None if codes else {'prefixes':[prefix]},source=source))
 m={'id':id,'name_th':th,'name_en':en,'facultyId':'fac-bus','campuses':['central'],'excludedFacultyIds':['fac-bus'],'requirements':rs,'topUp':{'filter':{'prefixes':[prefix]}},'source':source}
 assert sum(r['credits'] for r in rs)==total
 minors.append(m)
minor('bus-minor-management','การจัดการ','Management',['MGT1001','MGT2101'],'MGT',12,18)
minor('bus-minor-finance','การเงินและการธนาคาร','Finance and Banking',['FIN2101'],'FIN',15,18)
minor('bus-minor-marketing','การตลาด','Marketing',['MKT2101'],'MKT',15,18)
minor('bus-minor-digital','การสื่อสารธุรกิจยุคดิจิทัล','Digital Business Communication',['DBC3103','DBC3105','DBC4119'],'DBC',9,18)
minor('bus-minor-tourism','อุตสาหกรรมบริการและการท่องเที่ยว','Hospitality Industry and Tourism',['HOT1101','HOT2104'],'HOT',12,18)
minor('bus-minor-hrm','การบริหารทรัพยากรมนุษย์','Human Resource Management',['MGT1001','HRM2101','HRM3206','HRM3208'],'HRM',3,15,59)
minor('bus-minor-international','ธุรกิจระหว่างประเทศ','International Business',['MGT1001','INB3101'],'INB',12,18,59)
minor('bus-minor-logistics','การจัดการโลจิสติกส์และโซ่อุปทาน','Logistics and Supply Chain Management',['LOG2201','LOG2203'],'LOG',12,18,59)
bba=json.loads((AUDIT/'bba-live-comparison.json').read_text());acc=next(r for r in bba if r['program_id']=='bus-acc');accfin=next(r for r in bba if r['program_id']=='bus-accfin')
accpool=sorted(set(acc['course_lists']['MAJOR_REQ']+acc['course_lists']['MAJOR_ELEC']+accfin['course_lists']['MAJOR_REQ']+accfin['course_lists']['MAJOR_ELEC']))
minor('bus-minor-accounting','การบัญชีและการเงิน','Accounting and Finance',['ACC1101','ACC1102'],'ACC',12,18,59,codes=[c for c in accpool if c.startswith('ACC')])
src={'url':url,'pages':[82]}
minors += [
 {'id':'reg-minor-law','name_th':'กฎหมาย','name_en':'Law','facultyId':'fac-law','campuses':['regional'],'requirements':[req('law','MINOR',15,filter={'prefixes':['LAW'],'campus':'regional'},source=src)],'topUp':{'filter':{'prefixes':['LAW'],'campus':'regional'}},'source':src},
 {'id':'reg-minor-mgt','name_th':'การจัดการ','name_en':'Management','facultyId':'fac-bus','campuses':['regional'],'requirements':[req('required','MINOR',3,'required',['MGT2101'],source=src),req('electives','MINOR',12,filter={'prefixes':['MGT'],'campus':'regional'},source=src)],'source':src},
 {'id':'reg-minor-pol','name_th':'รัฐศาสตร์','name_en':'Political Science','facultyId':'fac-pol','campuses':['regional'],'requirements':[req('required','MINOR',9,'required',['POL2106','POL2200','POL2300'],source=src),req('electives','MINOR',6,filter={'prefixes':['POL'],'minLevel':3000,'maxLevel':4999,'campus':'regional'},source=src)],'source':src}
]
tour=next(r for r in bba if r['program_id']=='bus-tour')
globalRules=[{'code':'LOG5000','subjectCredits':{'prefixes':['LOG'],'credits':18},'consent':{'id':'log5000-placement','name_th':'ภาควิชาอนุมัติให้ลงทะเบียนฝึกงาน LOG5000 แล้ว','name_en':'The department has approved registration for LOG5000 placement'},'source':{'url':burl,'pages':[41]}},{'code':'HOT4500','subjectCredits':{'codes':tour['course_lists']['MAJOR_REQ'],'credits':15},'consent':{'id':'hot4500-placement','name_th':'หลักสูตรอนุมัติสถานที่และการลงทะเบียนฝึกงาน HOT4500 แล้ว','name_en':'The programme has approved the placement and HOT4500 registration'},'source':{'url':burl,'pages':[30,31]}}]
result={'programmes':programmes,'courses':[{'code':'MGT1001','name_th':'ความรู้เบื้องต้นเกี่ยวกับธุรกิจ','name_en':None,'credits':3,'source':{'url':burl,'pages':[58]}},{'code':'LAW1104','name_th':'ความรู้เบื้องต้นเกี่ยวกับกฎหมายทั่วไป','name_en':'Introduction to Law','credits':3,'source':{'url':url,'pages':[122]}}],'minors':minors,'globalRules':globalRules}
(ROOT/'server/data/curricula/regional-business.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print('4 regional programmes; 9 central Business minors and3 regional minors; all degree totals verified')
