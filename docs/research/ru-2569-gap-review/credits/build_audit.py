from pathlib import Path
import csv, re, json, collections, argparse, hashlib
import fitz

parser=argparse.ArgumentParser(description='Rebuild staged credit audit from supplied source text and original official PDFs. No app/database writes.')
parser.add_argument('--source-root',required=True,type=Path,help='Extracted ส่วนกลาง directory containing the course CSV and curriculum TXT folders')
parser.add_argument('--pdf-dir',required=True,type=Path,help='Directory containing {humanities,education,economics,science,law}-2569.pdf')
parser.add_argument('--output-dir',required=True,type=Path)
args=parser.parse_args()
ROOT=args.source_root
OUT=args.output_dir
CAT=ROOT/'1 รายวิชาแต่ละคณะ'/'รายวิชา-รวมทุกคณะ.csv'
URL='https://www.ru.ac.th/th/Center_study_plan/21/'
FACULTIES={'มนุษยศาสตร์':('06_69.pdf',140), 'ศึกษาศาสตร์':('1774407882_07_69_v2.pdf',228), 'เศรษฐศาสตร์':('10_69.pdf',471), 'วิทยาศาสตร์':('08_69.pdf',352), 'นิติศาสตร์':('04_69.pdf',62)}
PDF_NAMES={'มนุษยศาสตร์':'humanities','ศึกษาศาสตร์':'education','เศรษฐศาสตร์':'economics','วิทยาศาสตร์':'science','นิติศาสตร์':'law'}
PDF_DOCS={k:fitz.open(args.pdf_dir/f'{v}-2569.pdf') for k,v in PDF_NAMES.items()}
PDF_HASHES={k:hashlib.sha256((args.pdf_dir/f'{v}-2569.pdf').read_bytes()).hexdigest() for k,v in PDF_NAMES.items()}

# These exact course rows were separately returned by the web source, in the
# official 2569 Education guide. Do not equate search-engine retrieval with a
# fresh page-image check, or with an independent second document.
ONLINE={
 'CSO4201':(43,'turn253736015view0'),
 'CTH4116':(62,'turn169556791view2'),
 'EDU4411':(21,'turn253736015view3'), 'EDU4413':(21,'turn253736015view3'),
 'EDU4601':(23,'turn169556791view1'), 'EDU4603':(23,'turn169556791view1'),
 'EDU4705':(14,'turn253736015view1'), 'EDU4707':(14,'turn253736015view1'),
 'EDU4711':(15,'turn385536999search3'), 'EDU4713':(15,'turn385536999search3'),
 'GAS2601':(83,'turn169556791view0'), 'GAS2611':(82,'turn253736015view2'),
 'GAS2721':(83,'turn169556791view0'), 'GAS3601':(83,'turn169556791view0'),
 'HEC3407':(104,'turn169556791view3'), 'HEC4407':(104,'turn169556791view3'),
}
TITLE_DIGIT_ARTIFACTS={'CTH4116':('th','en'), 'ENV3812':('th','en'), 'HIS3306':('en',), 'HIT3501':('th','en')}

rows=list(csv.DictReader(CAT.open(encoding='utf-8-sig')))
audit=[]
coordinate_checks=[]
for r in rows:
 if r['หน่วยกิต']: continue
 code=r['รหัสวิชา'];faculty=r['พบในคณะ']; filename,offset=FACULTIES[faculty]
 text_path=ROOT/'2 ข้อความหลักสูตรเต็ม (แก้ภาษาไทยแล้ว)'/f'หลักสูตร-{faculty}.txt'
 t=text_path.read_text()
 evidence=[]
 for m in re.finditer(r'(?m)^\**'+re.escape(code)+r'\b[^\n]*',t):
  line=m.group(0)
  if not re.search('[ก-๙]',line):continue
  page=int(re.findall(r'=== PAGE (\d+) ===',t[:m.start()])[-1])
  # The catalogue repeats some fields in two-language rows. Retain enough of
  # the next line to read the English title/credit without consuming next row.
  after_code=re.sub(r'^\**'+code+r'\s*(?:\([^)]*\)\s*)?','',line)
  block=line
  if not re.search(r'[A-Za-z]{3}',after_code):
   next_line=t[m.end():].lstrip('\n').splitlines()[0]
   if not re.match(r'\**[A-Z]{3}\d{4}',next_line):block+='\n'+next_line
  credit_match=re.search(r'\s([1-9])\s*$',block)
  evidence.append({'pdf_page':page,'printed_page':page+offset,'excerpt':block,'parsed_credit':int(credit_match[1]) if credit_match else None})
 assert evidence,code
 # GAS2701 ends in the title's '1' and has no credit; a blanket last-number
 # parser would invent a one-credit course here.
 credit=None if code=='GAS2701' else evidence[0]['parsed_credit']
 if code!='GAS2701':
  assert credit is not None, code
  assert all(e['parsed_credit']==credit for e in evidence), (code,evidence)
 # Check the original PDF's right-side credit column, not the final digit in
 # a flattened text string. All five source chapters use full-width course
 # lists with credit digits beyond x=480pt on 595pt pages. Keep bounding boxes
 # as evidence and fail closed when layout/values differ.
 coord_evidence=[]
 for ev in evidence:
  pdf_page=PDF_DOCS[faculty][ev['pdf_page']-1]
  assert 590 <= pdf_page.rect.width <= 600, (code,'unexpected PDF width')
  words=pdf_page.get_text('words')
  code_words=[w for w in words if re.fullmatch(r'\**[A-Z]{3}\d{4}',w[4])]
  for word in code_words:
   if word[4].lstrip('*')!=code:continue
   next_y=[w[1] for w in code_words if w[1]>word[1]+2 and abs(w[0]-word[0])<35]
   row_end=min(next_y) if next_y else word[1]+35
   credit_words=[w for w in words if re.fullmatch(r'\d',w[4]) and w[0]>480 and w[1]>=word[1]-2 and w[1]<min(row_end-2,word[1]+35)]
   coord_evidence.append({'pdf_page':ev['pdf_page'],'code_bbox':list(word[:4]),'credit_values':[int(w[4]) for w in credit_words],'credit_bboxes':[list(w[:4]) for w in credit_words]})
 coord_verified=credit is not None and bool(coord_evidence) and all(e['credit_values'] and all(v==credit for v in e['credit_values']) for e in coord_evidence)
 if credit is not None:assert coord_verified,(code,'PDF column does not corroborate text',coord_evidence)
 else:assert coord_evidence and all(not e['credit_values'] for e in coord_evidence),(code,'unexpected credit appeared')
 coordinate_checks.append({'course_code':code,'verified':coord_verified,'source_sha256':PDF_HASHES[faculty],'evidence':coord_evidence})
 proposed_th=r['ชื่อวิชา (ไทย)'];proposed_en=r['ชื่อวิชา (อังกฤษ)']
 title_note=''
 if code in TITLE_DIGIT_ARTIFACTS:
  for lang in TITLE_DIGIT_ARTIFACTS[code]:
   if lang=='th':proposed_th=re.sub(r' 3$','',proposed_th)
   else:proposed_en=re.sub(r' 3$','',proposed_en)
  title_note='Separate the terminal credit value from the title. Preserve genuine sequence numbers; HIS3306 Thai title correctly ends with century 13.'
 if code=='EDU4705':
  proposed_en='Teaching Practicum 1'
  title_note='Supplied catalogue has Teching; same-year official study-plan row spells Teaching Practicum 1.'
 title_review=code in ('LAW3171','ECO4328','ECO4329','ENV3812')
 if code=='LAW3171':title_note='Source itself disagrees: Moot Court 2 on PDF page 11, Moot Court 1 on page 15; Thai ศาสจำลอง may be a source typo. Do not silently repair.'
 if code in ('ECO4328','ECO4329'):title_note='Source spells Monetry. Keep original; possible source typo requires confirmation rather than parsing cleanup.'
 if code=='ENV3812':title_note+=' Source spelling Enviroment is retained pending verification.'
 ext=ONLINE.get(code)
 ext_url=(URL+'1774407882_07_69_v2.pdf'+f'#page={ext[0]}') if ext else ''
 review_reason=''
 if code=='GAS2701':review_reason='Current 2569 guide table omits credit; older official guides state 2 credits, but current applicability must be confirmed. Accepted proposed value stays empty.'
 audit.append({
  'course_code':code,'faculty':faculty,'campus':'central','catalogue_year_be':2569,
  'original_credit':r['หน่วยกิต'],'proposed_credit':credit,
  'candidate_credit_unapproved':2 if code=='GAS2701' else None,
  'original_name_th':r['ชื่อวิชา (ไทย)'],'proposed_name_th':proposed_th,
  'original_name_en':r['ชื่อวิชา (อังกฤษ)'],'proposed_name_en':proposed_en,
  'credit_recovery_status':'manual_review' if credit is None else 'recovered_from_supplied_text',
  'credit_parse_confidence':'low' if credit is None else 'high',
  'external_verification':'original_official_pdf_credit_column_verified' if coord_verified else 'original_official_pdf_credit_column_blank',
  'official_pdf_sha256':PDF_HASHES[faculty],
  'official_pdf_filename':f'{PDF_NAMES[faculty]}-2569.pdf',
  'pdf_coordinate_verification':json.dumps(coord_evidence,ensure_ascii=False),
  'credit_needs_manual_review':credit is None,'credit_review_reason':review_reason,
  'title_needs_manual_review':title_review,'title_note':title_note,
  'source_file':str(text_path.relative_to(ROOT)),'source_url':URL+filename,
  'source_pdf_pages':';'.join(str(e['pdf_page']) for e in evidence),
  'source_printed_pages':';'.join(str(e['printed_page']) for e in evidence),
  'source_excerpt': '\n---\n'.join(e['excerpt'] for e in evidence),
  'online_corroborating_url':ext_url,'online_reference':ext[1] if ext else '',
  'reviewed_on':'2026-12-04','import_status':'staged_only_not_applied'
 })

OUT.mkdir(parents=True,exist_ok=True)
(OUT/'credit-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
with (OUT/'credit-audit.csv').open('w',encoding='utf-8-sig',newline='') as f:
 writer=csv.DictWriter(f,fieldnames=audit[0].keys());writer.writeheader();writer.writerows(audit)
review=[r for r in audit if r['credit_needs_manual_review'] or r['title_needs_manual_review']]
with (OUT/'credit-and-title-manual-review.csv').open('w',encoding='utf-8-sig',newline='') as f:
 writer=csv.DictWriter(f,fieldnames=audit[0].keys());writer.writeheader();writer.writerows(review)
summary={'rows':len(audit),'credits_recovered':sum(r['proposed_credit'] is not None for r in audit),'credit_manual_review':sum(r['credit_needs_manual_review'] for r in audit),'original_pdf_column_verified':sum(c['verified'] for c in coordinate_checks),'same_year_web_text_also_corroborated':len(ONLINE),'credit_distribution':dict(collections.Counter(r['proposed_credit'] for r in audit)),'title_changes':sum(r['original_name_th']!=r['proposed_name_th'] or r['original_name_en']!=r['proposed_name_en'] for r in audit),'title_manual_review':sum(r['title_needs_manual_review'] for r in audit)}
(OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
(OUT/'pdf-coordinate-check.json').write_text(json.dumps(coordinate_checks,ensure_ascii=False,indent=2)+'\n')
manifest=[{'faculty':k,'filename':f'{v}-2569.pdf','source_url':URL+FACULTIES[k][0],'sha256':PDF_HASHES[k],'bytes':(args.pdf_dir/f'{v}-2569.pdf').stat().st_size,'pages':len(PDF_DOCS[k]),'retrieved_on':'2026-12-04'} for k,v in PDF_NAMES.items()]
(OUT/'source-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(summary,ensure_ascii=False,indent=2))
