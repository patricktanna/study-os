#!/usr/bin/env python3
"""Build review-only curriculum examples from the supplied extracted archive.

Usage:
  python3 build_examples.py --source-root /path/to/extracted/archive/root \
    --output-dir /path/to/review-output

The source root must contain the ส่วนกลาง and ส่วนภูมิภาค directories.
This script writes only review artifacts under --output-dir; it never imports app data.
"""
from pathlib import Path
import argparse,csv,re,json,hashlib,collections
parser=argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument('--source-root', type=Path, default=Path('/tmp/study-os-material-review-73irx2x3/ข้อมูลราม-ส่วนกลางและภูมิภาค'), help='Extracted archive root containing ส่วนกลาง and ส่วนภูมิภาค')
parser.add_argument('--output-dir', type=Path, default=Path('/tmp/study-os-gap-review/curriculum'), help='Directory for generated review JSON and CSV artifacts')
args=parser.parse_args()
ROOT=args.source_root.expanduser().resolve()
OUT=args.output_dir.expanduser().resolve()
if not (ROOT/'ส่วนกลาง').is_dir() or not (ROOT/'ส่วนภูมิภาค').is_dir():
 parser.error('--source-root must contain both ส่วนกลาง and ส่วนภูมิภาค directories')
OUT.mkdir(parents=True,exist_ok=True)
def readcsv(p):
 with p.open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
def page_map(p):
 p=p.read_text(encoding='utf-8-sig'); bits=re.split(r'=== PAGE (\d+) ===',p)
 return {int(bits[i]):bits[i+1] for i in range(1,len(bits),2)}
def evidence(p,page,raw,printed=None):
 return {'source_path':str(p),'source_sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'pdf_page':page,'printed_page':printed,'raw_text':raw,'verification':'supplied_text_internal_cross_check; original PDF not visually checked'}
def dump(name,obj):
 (OUT/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
def writecsv(name,rows):
 with (OUT/name).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
# Inventory identifies candidate plan starts, not unique programs or complete parsed plans.
inventory=[]
for p in sorted(ROOT.rglob('หลักสูตร-*.txt')):
 pages=page_map(p)
 starts=[n for n,t in pages.items() if 'Freshman Year' in t or re.search(r'First Year|FIRST YEAR',t)]
 inventory.append({'file':str(p),'faculty':p.stem.replace('หลักสูตร-',''),'text_pages':len(pages),'candidate_plan_start_count':len(starts),'candidate_plan_start_pages':starts,'review_status':'inventory_only','warning':'Plans can represent tracks/options, and may continue onto later pages; count is not unique programs.'})
dump('central-text-inventory.json',inventory)
# New central example: Human Resource Development requirements, source pp. 3-6.
p=next(ROOT.rglob('หลักสูตร-พัฒนาทรัพยากรมนุษย์.txt'));pages=page_map(p)
cat={r['รหัสวิชา']:r for r in readcsv(next(ROOT.rglob('รายวิชา-พัฒนาทรัพยากรมนุษย์.csv')))}
specialized=[]
for n,section,start,end in [(4,'MAJOR_REQ','HRD2101',None),(5,'MAJOR_REQ',None,'2.2 กลุ่มวิชาเอกเลือก'),(5,'MAJOR_ELEC','HRD3257',None)]:
 text=pages[n]
 if start:text=text[text.index(start):]
 if end:text=text[:text.index(end)]
 matches=list(re.finditer(r'^HRD\d{4}\b',text,re.M))
 for i,m in enumerate(matches):
  block=text[m.start():matches[i+1].start() if i+1<len(matches) else len(text)]
  block=block.split('ระเบียบการสมัคร')[0].strip()
  code=m.group();c=cat[code]
  # Require explicit terminal credit number in text and agreement with supplied catalog.
  credit_match=re.search(r'\b([1-9])\s*(?:508\s*)?$',block)
  if not credit_match:raise ValueError((code,block))
  credits=int(credit_match.group(1));assert credits==int(c['หน่วยกิต'])
  old=re.search(r'^HRD\d{4}\s*\((HRD\d{4})\)',block)
  specialized.append({'program':'central-hrd-2569','campus':'central','course_code':code,'requirement':section,'credits':credits,'name_th':c['ชื่อวิชา (ไทย)'],'name_en':c['ชื่อวิชา (อังกฤษ)'],'old_code':old.group(1) if old else None,'name_source':'supplied faculty course CSV; no silent editorial correction','confidence_by_field':{'course_code':'high_internal','credits':'high_internal','requirement':'high_internal','name_th':'source_faithful','name_en':'source_faithful'},'review_status':'text_structure_checked','source':evidence(p,n,block,504+n)})
req=[r for r in specialized if r['requirement']=='MAJOR_REQ'];elec=[r for r in specialized if r['requirement']=='MAJOR_ELEC']
assert len(req)==20 and sum(r['credits'] for r in req)==60
assert len(elec)==15 and len(set(r['course_code'] for r in specialized))==35
choices=[
 ('GE_THAI',3,1,['RAM1101','RAM1102','RAM1103'],3),
 ('GE_FOREIGN_CULTURE',3,1,['RAM1112','RAM1113','RAM1114','RAM1115','RAM1116','RAM1117','RAM1118','RAM1119','RAM1121','RAM1122','RAM1123','RAM1124','RAM1125','RAM1126','RAM1127','RAM1128'],3),
 ('GE_TECHNOLOGY',3,1,['RAM1131','RAM1132'],4),
 ('GE_ADAPTATION',3,1,['RAM1141','RAM1142','RAM1143'],4),
 ('GE_THINKING',3,1,['RAM1201','RAM1202','RAM1203','RAM1204'],4),
 ('GE_ENTREPRENEURSHIP',3,1,['RAM1211','RAM1212','RAM1213','RAM1214','RAM1215'],4),
 ('GE_CITIZENSHIP',3,1,['RAM1302','RAM1303'],4),
 ('GE_ART_CULTURE',3,1,['RAM1311','RAM1312'],4),
 ('MAJOR_ELEC',12,4,[r['course_code'] for r in elec],5),
]
central={'scope':'Feasibility example; degree requirements constructed, full semester placement deliberately not guessed from interleaved text.','program':'central-hrd-2569','degree':'BA Human Resource Development','curriculum_year_be':2569,'entry_cohort_from':None,'total_credits':126,'requirements':{'GE':30,'MAJOR_REQ':60,'MAJOR_ELEC':12,'MINOR':18,'FREE':6},'fixed_GE_courses':['RAM1111','RAM1301'],'choice_groups':[{'group_id':g,'required_credits':cr,'choose_courses':n,'members':codes,'source_pdf_page':page,'review_status':'source_text_read','warning':'GE_THINKING course-code/name positions are interleaved in text; membership read from heading/block; names must come from independently matched catalog.' if g=='GE_THINKING' else None} for g,cr,n,codes,page in choices],'courses':specialized,'minor_constraint':{'required_credits':18,'rule':'Choose one minor offered by a faculty; follow that faculty rules; no overlap with major.','source':evidence(p,6,pages[6].split('4. หมวด')[0],510)},'free_constraint':{'required_credits':6,'rule':'No duplication with GE, major or minor.','source_pdf_page':6},'validation':{'category_sum':126,'major_required_count':20,'major_required_credits':60,'major_elective_pool_count':15,'major_elective_choose_count':4,'major_elective_required_credits':12,'GE_fixed_credits':6,'GE_choice_groups':8,'GE_choice_credits':24,'source_pdf_visual_check':False}}
dump('central-hrd-requirements-example.json',central)
# Regional Law: compact structure table explicitly repeats year/semester/slot per course.
p=next(ROOT.rglob('ข้อความเต็ม-ระเบียบการภูมิภาค-2569.txt'));pages=page_map(p)
cat={r['รหัสวิชา']:r for r in readcsv(next(ROOT.rglob('รายวิชาภูมิภาค-ทุกคณะ.csv')))}
exams={r['รหัสวิชา']:r for r in readcsv(next(ROOT.rglob('ตารางสอบไล่-ภาค2-2569-ภูมิภาค.csv')))}
regional=[]
for m in re.finditer(r'([A-Z]{3}\d{4})\s*\((\d+)\)\s*(\d)/(\d)\s*([1-4][AB])',pages[56]):
 code,cr,y,s,slot=m.groups();c=cat[code];assert cr==c['หน่วยกิต'];assert slot==exams[code]['รหัสคาบสอบ']
 category='GE' if code.startswith('RAM') else ('MAJOR_ELEC' if code in ['LAW3133','LAW3138','LAW4134','LAW4156'] else 'MAJOR_REQ')
 regional.append({'program':'regional-law-2569','campus':'regional','entry_cohort_from':'unverified','row_kind':'named_course','course_code':code,'credits':int(cr),'plan_year':int(y),'plan_sem':int(s),'requirement':category,'exam_slot':slot,'name_th':c['ชื่อวิชา (ไทย)'],'name_en':c['ชื่อวิชา (อังกฤษ)'],'source_file':str(p),'source_pdf_page':56,'source_printed_page':43,'raw_text':m.group(),'confidence':'high_internal_structure','review_status':'text_row_matches_catalog_credits_and_exam_slot','review_reason':'Named major-elective rows are recommended choices, not universal mandatory courses.' if category=='MAJOR_ELEC' else '', 'name_provenance':c['ที่มาของชื่อไทย'],'name_notes':c['หมายเหตุ']})
for y,pageno in [(2,57),(4,58)]:
 regional.append({'program':'regional-law-2569','campus':'regional','entry_cohort_from':'unverified','row_kind':'elective_slot','course_code':'','credits':3,'plan_year':y,'plan_sem':1,'requirement':'FREE','exam_slot':'','name_th':'วิชาเลือกเสรี','name_en':'Free Elective','source_file':str(p),'source_pdf_page':pageno,'source_printed_page':pageno-13,'raw_text':'................. Free Elective 3','confidence':'high_internal_structure','review_status':'text_plan_read','review_reason':'Course and exam slot depend on student choice; do not invent a code or date.','name_provenance':'plan label','name_notes':''})
regional.sort(key=lambda r:(r['plan_year'],r['plan_sem'],r['course_code']))
assert len(regional)==56 and sum(x['credits'] for x in regional)==140
termcredits={f'{y}/{s}':sum(x['credits'] for x in regional if x['plan_year']==y and x['plan_sem']==s) for y in range(1,5) for s in (1,2)}
assert list(termcredits.values())==[17,20,19,18,17,18,15,16]
writecsv('regional-law-plan-example.csv',regional)
dump('regional-law-plan-validation.json',{'status':'internally_verified_from_supplied_files','rows':56,'named_courses':54,'elective_slots':2,'named_credits':134,'free_credits':6,'total_credits':140,'term_credits':termcredits,'requirements':{'GE':30,'MAJOR_REQ':92,'MAJOR_ELEC':12,'FREE':6},'all_54_codes_present_in_regional_catalog':True,'all_54_credits_match_regional_catalog':True,'all_54_exam_slots_match_2_2569_regional_finals':True,'original_pdf_visual_check':False,'entry_cohort_applicability':'not verified','free_elective_exclusions':['LAW1104','LAW1105','LAW2114','LAW2115','LAW2116','LAW3113','LAW3114','LAW3115','LAW3116'],'source_page_56':evidence(p,56,pages[56],43)})
review=[{'record_id':'central-hrd-plan-page-2','field':'plan_year/plan_sem','status':'needs_pdf_layout_review','confidence':'low','source_file':str(next(ROOT.rglob('หลักสูตร-พัฒนาทรัพยากรมนุษย์.txt'))),'source_pdf_page':2,'raw_text':page_map(next(ROOT.rglob('หลักสูตร-พัฒนาทรัพยากรมนุษย์.txt')))[2],'reason':'Two PDF columns interleave. A Second Semester block with HRD2144 occurs before Sophomore Year heading; sequential text parsing would assign wrong year. Preserve as unresolved until coordinate PDF extraction/visual check.'},{'record_id':'central-hrd-RAM1203-name','field':'name/course binding','status':'needs_pdf_layout_review','confidence':'low','source_file':str(next(ROOT.rglob('หลักสูตร-พัฒนาทรัพยากรมนุษย์.txt'))),'source_pdf_page':4,'raw_text':'RAM1202 ศิลป์สร้างสรรค์ Creativity Arts\nศาสตร์การคิดเปลี่ยนโลก Thinking Science that Changes the World\nRAM1204 คณิตศาสตร์และสถิติเพื่อการดำรงชีวิตในโลกสมัยใหม่\nเรียน\nRAM1203 Mathematics and Statistics for Daily Life in the Modern World','reason':'RAM1203 code is detached and appears below RAM1204; course-name pairing cannot be trusted from linear order.'},{'record_id':'regional-law-cohort','field':'entry_cohort_from','status':'needs_source_scope_review','confidence':'unknown','source_file':str(p),'source_pdf_page':56,'raw_text':'โครงสร้างหลักสูตรคณะน ิ ติศาสตร์ (ส่วนภูมิภาค)','reason':'2569 publication identified, but start cohort is not stated on this plan page; do not copy Management cohort threshold.'}]
dump('manual-review-examples.json',review)
dump('validation-summary.json',{'central_faculties':len(inventory),'central_text_pages':sum(x['text_pages'] for x in inventory),'central_candidate_plan_start_pages':sum(x['candidate_plan_start_count'] for x in inventory),'warning':'74 plan starts are not 74 verified distinct programs.','central_hrd_total':126,'regional_law_total':140,'app_modified':False})
print(json.dumps({'output':str(OUT),'files':[p.name for p in sorted(OUT.iterdir())],'validation':json.loads((OUT/'validation-summary.json').read_text())},ensure_ascii=False))
