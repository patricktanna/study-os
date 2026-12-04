from pathlib import Path
import csv, json, re, collections, fitz, hashlib, argparse

ap=argparse.ArgumentParser(description='Recover exact-code Thai title candidates into a review folder.')
ap.add_argument('--source-root',type=Path,required=True)
ap.add_argument('--pdf-dir',type=Path,required=True)
ap.add_argument('--parsing-audit',type=Path,required=True)
ap.add_argument('--output-dir',type=Path,default=Path(__file__).parent)
args=ap.parse_args()
ROOT=args.source_root
OUT=args.output_dir
SOURCE=args.pdf_dir
input_rows=list(csv.DictReader(next(ROOT.rglob('วิชาที่เปิดสอน*.csv')).open(encoding='utf-8-sig')))
missing={r['รหัสวิชา']:r for r in input_rows if not r['ชื่อวิชา (ไทย จากระเบียบการ)']}
staged={r['รหัสวิชา']:r for r in csv.DictReader(args.parsing_audit.open(encoding='utf-8-sig'))}
PUA={0xf700:'ฐ',0xf701:'ิ',0xf702:'ี',0xf703:'ึ',0xf704:'ื',0xf705:'่',0xf706:'้',0xf707:'๊',0xf708:'๋',0xf709:'์',0xf70a:'่',0xf70b:'้',0xf70c:'๊',0xf70d:'๋',0xf70e:'์',0xf70f:'ญ',0xf710:'ั',0xf711:'ํ',0xf712:'็',0xf713:'่',0xf714:'้',0xf715:'๊',0xf716:'๋',0xf717:'์',0xf718:'ุ',0xf719:'ู',0xf71a:'ฺ'}
def thai(s):
 s=''.join(PUA.get(ord(c),c) for c in s).replace('ํา','ำ')
 return re.sub(r'\s+([ัิ-ฺ็-๎])',r'\1',re.sub(r'\s+',' ',s)).strip()
def norm(s):return re.sub('[^A-Z0-9]','',s.upper())
sources=[('bba-2564.pdf','https://www.ru.ac.th/th/Center_study_plan/16/04_64.pdf',2564),('science-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf',2569),('education-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/1774407882_07_69_v2.pdf',2569),('economics-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/10_69.pdf',2569),('law-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/04_69.pdf',2569),('humanities-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/06_69.pdf',2569)]
candidates=collections.defaultdict(list)

def parse_page(text,filename,url,year,page):
 lines=text.splitlines()
 for i,line in enumerate(lines):
  # Only primary row codes; never aliases or a code mentioned inside a sentence.
  m=re.match(r'^\s*\**([A-Z]{3}\d{4})\b(.*)',line)
  if not m or m[1] not in missing:continue
  code=m[1]; rest=m[2].strip()
  if rest.startswith(',') or re.match(r'^[A-Z]{3}\d{4}',rest):continue
  rest=re.sub(r'^\((?:[A-Z0-9 ,/-]+)\)\s*','',rest)
  parts=[rest] if rest else []
  for following in lines[i+1:i+6]:
   if re.match(r'^\s*\**[A-Z]{3}\d{4}\b',following):break
   if re.match(r'^\s*(?:หมวด|กลุ่มวิชา|หน่วยกิต|=== PAGE|ระเบียบการ)',thai(following)):break
   parts.append(following.strip())
   if re.fullmatch(r'[0-9-]',following.strip()):break
  block=thai(' '.join(parts))
  # Direct Thai title followed by English and explicit credit, or Thai-only title+credit.
  if not re.match(r'^[ก-๙]',block):continue
  if re.search(r'(?:ห้าม|ลงทะเบียน|นักศึกษา|วิชาเลือก|ได้แก่)',block):continue
  end=re.search(r'\s([0-9]|-)\s*$',block)
  if not end:continue
  body=block[:end.start()].strip()
  # A terminal number on a single Thai-only line can be the course sequence,
  # not a credit column. Retain it in the title and withhold a source credit.
  single_thai_line=not re.search('[A-Za-z]',body) and len(parts)==1
  if single_thai_line:body=block
  body=re.sub(r'\([A-Z]{3}\d{4}\)\s*','',body)
  # Keep a parenthesised acronym such as (HSK) as part of the Thai title.
  search_body=re.sub(r'\([^)]*\)',lambda x:' '*len(x[0]),body)
  split=re.search('[A-Za-z]',search_body)
  th=body[:split.start()].strip() if split else body
  en=body[split.start():].strip() if split else ''
  if not th or len(th)>140 or re.search(r'[;{}]|[\ue000-\uf8ff]',th):continue
  if th.count('(')!=th.count(')'):continue
  # Numeric sequence numbers can belong to the title; only final explicit column is removed.
  source_credit='' if single_thai_line else ('0' if end[1]=='-' else end[1])
  same_en=bool(en) and norm(en)==norm(staged[code]['name_en_staged'])
  credit_match=source_credit==missing[code]['หน่วยกิต']
  candidates[code].append({'name_th':th,'name_en':en,'credits':source_credit,'source_file':filename,'source_url':url,'source_pdf_page':page,'source_year_be':year,'evidence':line+'\n'+'\n'.join(lines[i+1:i+min(6,len(parts)+1)]),'english_matches_offering':same_en,'credits_match_offering':credit_match,'parse_method':'primary_code_row_thai_before_english_explicit_credit'})

for filename,url,year in sources:
 doc=fitz.open(SOURCE/filename)
 for i,page in enumerate(doc):parse_page(page.get_text(),filename,url,year,i+1)

# Exact primary-code rows from supplied 2569 text, including tables omitted by the original catalogue extractor.
faculty_urls={'นิติศาสตร์':'04_69.pdf','บริหารธุรกิจ':'05_69.pdf','มนุษยศาสตร์':'06_69.pdf','ศึกษาศาสตร์':'1774407882_07_69_v2.pdf','วิทยาศาสตร์':'08_69.pdf','รัฐศาสตร์':'09_69.pdf','เศรษฐศาสตร์':'10_69.pdf','สื่อสารมวลชน':'11_69.pdf','พัฒนาทรัพยากรมนุษย์':'12_69.pdf'}
for p in ROOT.rglob('หลักสูตร-*.txt'):
 faculty=p.stem.removeprefix('หลักสูตร-')
 parts=re.split(r'=== PAGE (\d+) ===',p.read_text())
 for i in range(1,len(parts),2):parse_page(parts[i+1],str(p),'https://www.ru.ac.th/th/Center_study_plan/21/'+faculty_urls[faculty],2569,int(parts[i]))

# Text explicitly identifies CDM internship/project/seminar titles and credits, but they are prose rows.
p=next(ROOT.rglob('หลักสูตร-สื่อสารมวลชน.txt'));parts=re.split(r'=== PAGE (\d+) ===',p.read_text())
for i in range(1,len(parts),2):
 for m in re.finditer(r'\b(CDM450[123])\s+([ก-๙\s]+?)\s+([369])\s+หน่วยกิต',parts[i+1]):
  code=m[1]; candidates[code].append({'name_th':thai(m[2]),'name_en':'','credits':m[3],'source_file':str(p),'source_url':'https://www.ru.ac.th/th/Center_study_plan/21/11_69.pdf','source_pdf_page':int(parts[i]),'source_year_be':2569,'evidence':m[0],'english_matches_offering':False,'credits_match_offering':m[3]==missing[code]['หน่วยกิต'],'parse_method':'explicit_code_title_credit_prose'})

audit=[]
for code,r in missing.items():
 cs=candidates[code]
 # Prefer a row whose exact English title and credit match the current official offering.
 cs.sort(key=lambda c:(c['english_matches_offering'] and c['credits_match_offering'],c['credits_match_offering'],c['source_year_be'],c['english_matches_offering']),reverse=True)
 best=cs[0] if cs else None
 names={re.sub(r'\s+','',c['name_th']) for c in cs}
 high=bool(best and best['english_matches_offering'] and best['credits_match_offering'] and len(names)==1)
 if best and best['parse_method']=='explicit_code_title_credit_prose' and best['credits_match_offering'] and len(names)==1:high=True
 audit.append({'course_code':code,'original_name_th':'','proposed_name_th':best['name_th'] if best else '', 'name_th_staged':best['name_th'] if high else '', 'official_offering_name_en':staged[code]['name_en_staged'],'credits':r['หน่วยกิต'],'review_status':'source_backed_exact_match' if high else ('manual_review_candidate' if best else 'unresolved'),'confidence':'high' if high else ('medium' if best else 'low'),'needs_manual_review':not high,'review_reason':('' if high else ('Conflicting Thai spellings among source rows; inspect source images.' if len(names)>1 else 'Exact code/title found, but English title and credit are not both independently matched.' if best else 'No direct exact-code Thai title found in sources reviewed; do not infer from a similarly named or replacement course.')),'source_url':best['source_url'] if best else '', 'source_pdf_page':best['source_pdf_page'] if best else '', 'source_year_be':best['source_year_be'] if best else '', 'source_file':best['source_file'] if best else '', 'evidence':best['evidence'] if best else '', 'cohort_condition':r['เงื่อนไข / หมายเหตุ'],'all_candidates':cs,'import_status':'staged_only_not_applied'})

OUT.mkdir(parents=True,exist_ok=True)
(OUT/'name-candidates-base.json').write_text(json.dumps(dict(candidates),ensure_ascii=False,indent=2)+'\n')
(OUT/'name-audit-base.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
summary=collections.Counter(r['review_status'] for r in audit)
print(json.dumps(summary,ensure_ascii=False))
print('CANDIDATES',[(r['course_code'],r['proposed_name_th'],r['confidence']) for r in audit if r['proposed_name_th']])
