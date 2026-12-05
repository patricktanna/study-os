"""Add current registrar eligibility clauses without replacing curriculum-guide rules.
Primary source: official central MR30 2/2569, dated 26 August 2026.
All rows below were checked against their complete rendered PDF page.
"""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
URL='http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf'
NOTE='Current 2/2569 registrar restriction, checked 2026-12-05. Additive: existing guide prerequisites, co-requisites and faculty conditions remain binding. Registration does not imply a pass.'
rules=[]
def add(code,page,**clause):
    rules.append(dict(code=code,**clause,source=dict(url=URL,pages=[page],note=NOTE)))
def pr(code,page,refs):
    items=[dict(course=c) for c in refs.split()]
    add(code,page,prerequisite=items[0] if len(items)==1 else dict(all=items))
for code,page,n in [('COS4105',38,120),('HOT4201',91,100),('INT4106',98,120),('INT4107',98,100)]:
    add(code,page,prerequisite=dict(earnedCredits=n))
for code in ['CSC3905','CSC3907']:
    add(code,41,prerequisite=dict(registeredCredits=dict(credits=65)))
# Literal source prerequisites are preserved; no current-code equivalence is inferred.
add('CTH3114',43,prerequisite=dict(all=[dict(earnedCredits=80),*[dict(course=c) for c in ['CTH2102','CTH3106','CTH3109']]]))
for code in ['MCS4901','MCS4902']:
    add(code,121,prerequisite=dict(earnedCredits=100),consent=dict(id=f'registrar-faculty-contact-{code.lower()}',name_th=f'ติดต่อคณะก่อนลงทะเบียน {code}',name_en=f'Contact the faculty before registering {code}'))
for code,page,refs in [
 ('ANT3013',2,'ANT2013'),('BIO3801',8,'STA2003'),('BIO4202',8,'BIO2201'),('CCS2111',18,'CCS2107'),
 ('CMS4701',35,'CMS2401 CMS3203'),('CMS4715',35,'CMS2401 CMS3501'),
 ('COS3106',38,'COS2108'),('COS3401',38,'COS3101'),('COS4101',38,'COS3104 COS3108'),
 ('CSC3233',40,'PHY1102'),('ELT4203',67,'ELT3201'),('ELT4406',68,'ELT3201'),('ELT4605',68,'ELT3201'),
 ('ENV3704',71,'CMS1103 ENV3301'),('ENV3710',72,'PHY1105 CMS1103'),('ENV3711',72,'ENV2104'),
 ('ENV3712',72,'BIO1105 CMS1103 PHY1105'),('ENV3811',72,'CMS1103'),('ENV4703',72,'ENV3302'),('ENV4704',72,'CMS1103 ENV3104'),
 ('ENV4716',73,'BIO1105 ENV3104 ENV2204'),('ENV4719',73,'ENV2204 ENV2208 ENV2503'),('ENV4811',73,'ENV2604 ENV3104'),('ENV4812',73,'CMS1103'),
 ('GEO4105',83,'GEO2101'),('HEC4005',86,'HEC3005'),('HOT2402',91,'HOT2401'),
 ('MIC3802',124,'MIC3301 ZOO2101'),('ZOO4402',169,'ZOO2101 ZOO3401'),
]: pr(code,page,refs)
rules.sort(key=lambda r:r['code'])
bundle=dict(programmes=[],courses=[],globalRules=rules)
(ROOT/'server/data/curricula/registrar-constraints.json').write_text(json.dumps(bundle,ensure_ascii=False,indent=2)+'\n')
sql=['-- Current central MR30 2/2569 eligibility clauses, not study-plan assumptions.',
     '-- Additive globals preserve all existing guide/faculty restrictions and student records.',
     '-- No course credits, exam dates, class times, programme requirements or registrations change.',
     '-- Evidence: docs/research/launch-readiness-2026-12-05/prerequisite-note-audit.json.']
for rule in rules:
    ident='registrar-269-'+rule['code'].lower()
    data=json.dumps(rule,ensure_ascii=False,separators=(',',':')).replace("'","''")
    sql.append(f"INSERT OR IGNORE INTO curriculum_global_rules (id,definition_json) VALUES ('{ident}','{data}');")
(ROOT/'server/migrations/079_registrar_eligibility.sql').write_text('\n'.join(sql)+'\n')
print(f'{len(rules)} additive rules')
