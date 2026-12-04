from pathlib import Path
import json,hashlib,fitz

OUT=Path('/tmp/study-os-gap-review/names')
SOURCE=Path('/tmp/study-os-gap-review/sources')
ROOT=Path('/tmp/study-os-material-review-73irx2x3/ข้อมูลราม-ส่วนกลางและภูมิภาค')
pdfs=[
 ('bba-2564.pdf','https://www.ru.ac.th/th/Center_study_plan/16/04_64.pdf',2564),
 ('law-2559.pdf','https://www.ru.ac.th/th/Center_study_plan/11/1453264194_04_%E0%B8%84%E0%B8%93%E0%B8%B0%E0%B8%99%E0%B8%B4%E0%B8%95%E0%B8%B4%E0%B8%A8%E0%B8%B2%E0%B8%AA%E0%B8%95%E0%B8%A3%E0%B9%8C_59.pdf',2559),
 ('science-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf',2569),
 ('education-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/1774407882_07_69_v2.pdf',2569),
 ('economics-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/10_69.pdf',2569),
 ('law-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/04_69.pdf',2569),
 ('humanities-2569.pdf','https://www.ru.ac.th/th/Center_study_plan/21/06_69.pdf',2569)]
manifest=[]
for filename,url,year in pdfs:
 p=SOURCE/filename
 manifest.append({'local_file':str(p),'url':url,'source_year_be':year,'kind':'downloaded_official_pdf','sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'pdf_pages':len(fitz.open(p)),'checked_on':'2026-12-04'})
for p in sorted(ROOT.rglob('หลักสูตร-*.txt')):
 manifest.append({'local_file':str(p),'url':'','source_year_be':2569,'kind':'user_supplied_corrected_pdf_text','sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'pdf_pages':p.read_text().count('=== PAGE'),'checked_on':'2026-12-04','note':'Original text supplied in ZIP. Source URLs recorded on audit rows may be locators; only URLs in downloaded_official_pdf manifest entries were fetched and parsed in this batch.'})
(OUT/'source-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(f'{len(manifest)} source records with hashes')
