"""Reproduce the remaining Education release from inspected official 2569 sources.

Only Sport Science is released. Psychology's compulsory placement source conflicts
are recorded in the accompanying research record, never replaced by a user waiver.
"""
from pathlib import Path
import copy, hashlib, json, os, re

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(os.environ.get('RU_SOURCE_ROOT', str(Path.home() / 'Downloads/ข้อมูลราม-ส่วนกลางและภูมิภาค'))) / 'ส่วนกลาง'
PDF = Path(os.environ.get('RU_DOWNLOADS', str(Path.home() / 'Downloads'))) / 'ศึกษาศาสตร์.pdf'
URL = 'https://www.ru.ac.th/th/Center_study_plan/21/1774407882_07_69_v2.pdf'
MR1 = 'https://www.ru.ac.th/th/images/Mr30/1772764837.pdf'
MR2 = 'http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf'
assert hashlib.sha256(PDF.read_bytes()).hexdigest() == '8c9b1f11899eeb181061a843d0cbf2ae67398b69a2e5bbfdba3be834ec35d0bb'
raw = (SOURCE / '2 ข้อความหลักสูตรเต็ม (แก้ภาษาไทยแล้ว)/หลักสูตร-ศึกษาศาสตร์.txt').read_text()
parts = re.split(r'=== PAGE (\d+) ===', raw)
P = {int(parts[i]): parts[i+1] for i in range(1, len(parts), 2)}
assert len(P) == 124
base = json.loads((ROOT / 'server/data/curricula/catalogue.json').read_text())
existing = json.loads((ROOT / 'server/data/curricula/education.json').read_text())
C = {c['code']: copy.deepcopy(c) for c in base['courses'] + existing['courses']}
def source(pages, url=URL, note=None):
    s = {'url': url, 'pages': pages}
    if note: s['note'] = note
    return s
def text(a, b=None): return '\n'.join(P[i] for i in range(a, (b or a)+1))
def codes(t): return list(dict.fromkeys(re.findall(r'(?m)^\s*[.*]*\s*([A-Z]{3}\d{4})\b', t)))
def between(a, b, start, end): return codes(text(a,b).split(start,1)[1].split(end,1)[0])
def corrected(code, th, en, credits, pages, url=URL):
    C[code] = {'code': code, 'name_th': th, 'name_en': en, 'credits': credits, 'source': source(pages,url)}
# Football's formerly blank credit is now corroborated in the CURRENT first-term register.
corrected('GAS2701','ฟุตบอล 1','Football 1',2,[80],MR1)
# The consolidated ZIP accidentally read the title's numeral as this course's credit.
corrected('GAS2621','ยิมนาสติก','Gymnastic 1',2,[83])
corrected('KSM2206','การบริหารจัดการกีฬา','Sport Management',3,[82])
corrected('KSM3200','การจัดองค์การกีฬา','Management of Sport Organization',3,[82])
def R(id, th, en, category, credits, kind, pages, **kw):
    return dict(id=id,name_th=th,name_en=en,category=category,credits=credits,kind=kind,source=source(pages),**kw)
def required(id, th, en, category, cc, credits, pages):
    assert sum(C[c]['credits'] for c in cc) == credits, (id, cc)
    return R(id,th,en,category,credits,'required',pages,codes=cc)
def pool(id,th,en,category,cc,credits,pages,**kw):
    assert sum(C[c]['credits'] for c in cc) >= credits, id
    return R(id,th,en,category,credits,'pool',pages,codes=cc,**kw)
def all_(id,th,en,category,children,pages):
    return R(id,th,en,category,sum(c['credits'] for c in children),'all',pages,children=children)
def ge():
    # The ten current general-education groups are identical to the inspected
    # Measurement degree's groups; change every evidence pointer to Sport pages80–81.
    r = copy.deepcopy(next(p for p in existing['programmes'] if p['id']=='central-education-measurement')['tracks'][0]['requirements'][0])
    def reset(n):
        n['id']=n['id'].split('/')[-1]
        n['source']=source([80,81])
        for c in n.get('children',[]):reset(c)
    reset(r)
    return r
def free(): return R('free','วิชาเลือกเสรี','Free electives','FREE',6,'pool',[83],filter={'campus':'central','exclude':['SRM2306','GAS2702','GAS3602']})
core_codes = between(81,81,'วิชาแกน 33 หน่วยกิต (บังคับทุกวิชาเอก)','วิชาเอกวิทยาศาสตร์การกีฬาประยุกต์')
core = required('core','วิชาแกน','Core courses','CORE',core_codes,33,[81])
applied_codes = between(81,82,'วิชาเอกวิทยาศาสตร์การกีฬาประยุกต์ วิชาบังคับ 33 หน่วยกิต','วิชาบังคับเลือก 3 หน่วยกิต')
applied_required = all_('major-required','วิชาเอกบังคับ','Required major courses','MAJOR_REQ',[
    required('major-fixed','วิชาเอกบังคับรายวิชา','Required courses','MAJOR_REQ',applied_codes,30,[81,82]),
    pool('sport-management-choice','การบริหารหรือการจัดองค์การกีฬา','Sport management or organization','MAJOR_REQ',['KSM2206','KSM3200'],3,[82],minCourses=1,maxCourses=1)
],[81,82])
applied_elective = R('major-elective','วิชาเอกเลือก GAS','GAS major electives','MAJOR_ELEC',28,'pool',[82],filter={'campus':'central','prefixes':['GAS'],'exclude':['GAS2702','GAS3602']})
management_codes = between(82,82,'วิชาบังคับ 39 หน่วยกิต','วิชาเอกเลือก 22 หน่วยกิต')
management_required = required('major-required','วิชาเอกบังคับ','Required major courses','MAJOR_REQ',management_codes,39,[82])
management_choices = between(82,83,'1. เลือกกระบวนวิชาทางด้านการจัดการกีฬาและนันทนาการต่อไปนี้ไม่น้อยกว่า 12 หน่วยกิต','2. เลือกวิชาทักษะไม่น้อยกว่า 10 หน่วยกิต')
skill_choices = between(83,83,'2.1 เลือกกระบวนวิชาต่อไปนี้ไม่น้อยกว่า 6 หน่วยกิต','2.2 เลือกกระบวนวิชาต่อไปนี้ไม่น้อยกว่า 4 หน่วยกิต')
recreation_choices = between(83,83,'2.2 เลือกกระบวนวิชาต่อไปนี้ไม่น้อยกว่า 4 หน่วยกิต','3. หมวดวิชาเลือกเสรี')
recreation_choices.remove('SRM2306')  # Guide2 vs current first/second-term registers3; optional, not guessed.
management_elective = all_('major-elective','วิชาเอกเลือก','Major electives','MAJOR_ELEC',[
    pool('management-elective','การจัดการกีฬาและนันทนาการ','Sport and recreation management','MAJOR_ELEC',management_choices,12,[82,83]),
    pool('sport-skills','ทักษะกีฬา','Sport skills','MAJOR_ELEC',skill_choices,6,[83]),
    pool('recreation-skills','ทักษะนันทนาการ','Recreation skills','MAJOR_ELEC',recreation_choices,4,[83])
],[82,83])
notes = [{
    'th':'GAS2701 ยืนยัน 2 หน่วยกิตจาก มร.30 ภาค 1/2569 และต้องได้รับความยินยอมจากผู้สอนตาม CI; SRM2306 ยังไม่ให้เลือก เนื่องจากหลักสูตรระบุ 2 แต่ มร.30 ระบุ 3 หน่วยกิต',
    'en':'GAS2701 is verified as 2 credits in the 1/2569 register and requires instructor consent (CI). SRM2306 remains unavailable because the guide gives 2 credits but both current registers give 3.'
},{
    'th':'แผนตัวอย่างจัด SPR4111 ไว้ปี 4 ภาค 2; มร.30 ให้ติดต่อผู้สอนเพื่อจัดการฝึกประสบการณ์ ไม่ได้ระบุเงื่อนไขรายวิชาหรือจำนวนหน่วยกิตก่อนเรียนเพิ่มเติม',
    'en':'The recommended plan places SPR4111 in year 4, semester 2. The current register says to contact the instructor for placement arrangements; it states no additional course or earned-credit prerequisite.'
},{
    'th':'GAS2702 และ GAS3602 ยังไม่ให้เลือก เนื่องจาก มร.30 ระบุวิชาบังคับก่อนที่ยังยืนยันไม่ได้ (PE211 และการอ้างถึง GAS3602 เอง)',
    'en':'GAS2702 and GAS3602 remain unavailable because the current register gives unresolved prerequisites (PE211 and a self-reference to GAS3602).'
}]
def track(id,th,en,major,elective):
    return {'id':id,'name_th':th,'name_en':en,'requirements':[ge(),copy.deepcopy(core),major,elective,free()],'rules':[],'plan':[],'notes':copy.deepcopy(notes)}
applied=track('applied','วิทยาศาสตร์การกีฬาประยุกต์','Applied Sport Science',applied_required,applied_elective)
management=track('management','การจัดการกีฬาและนันทนาการ','Sport and Recreation Management',management_required,management_elective)
def term(t,y,s,entries):
    for v in entries:
        if isinstance(v,str): t['plan'].append({'year':y,'semester':s,'code':v,'credits':C[v]['credits']})
        else:t['plan'].append({'year':y,'semester':s,'requirementId':v[0],'credits':v[1]})
for t in [applied,management]:
    term(t,1,'1',['RAM1111',('ge-thai',3),('ge-technology',3),('ge-personal',3),('ge-thinking',3)])
    term(t,1,'2',[('ge-language',3),('ge-entrepreneur',3),'RAM1301',('ge-citizenship',3),('ge-culture',3)])
term(applied,2,'1',['SPR2101','SPR2103','SPR2104','SPR2106','SPR2107',('major-elective',2)])
term(applied,2,'2',['SPR2102','KAS3201','KAS4301','RPE2301','KED4303','SPR2105'])
term(applied,3,'1',['SPR3201','RPE3301','KED4302',('sport-management-choice',3),('major-elective',10)])
term(applied,3,'2',['KAS4201','SPR3202','KSM2204',('major-elective',10)])
term(applied,4,'1',['SPR4101','KAS4203',('major-elective',6),('free',6)])
term(applied,4,'2',['SPR4111'])
term(management,2,'1',['GAS2611','GAS2802','SPR2101','SPR2103','SPR2104','SPR2106','SPR2107',('sport-skills',2)])
term(management,2,'2',['RPE2301','SPR2102','SRM2201','SRM2202','SRM2203','SPR2105',('sport-skills',2)])
term(management,3,'1',['SRM2204','SRM2205','SRM3201','SPR3201',('management-elective',6),('sport-skills',2)])
term(management,3,'2',['SRM3203','SRM3204','SPR3202',('management-elective',6),('recreation-skills',4)])
term(management,4,'1',['SRM3202','SRM3205','SPR4101',('free',6)])
term(management,4,'2',['SPR4111'])
# Real registrar CI conditions, not user-created waivers of unknown requirements.
global_rules=[]
for c in ['GAS2601','GAS2621','GAS2701','GAS2711','GAS2721','GAS3503','GAS4605']:
    global_rules.append({'code':c,'consent':{'id':c.lower()+'-instructor-consent','name_th':f'ได้รับความยินยอมจากผู้สอนให้ลงทะเบียน {c} (CI)','name_en':f'Instructor consent obtained for {c} (CI)'},'source':source([80 if c not in ['GAS3503','GAS4605'] else 81],MR1)})
for c,pr,page,url in [('GAS2712','GAS2711',80,MR1),('GAS2722','GAS2721',81,MR2)]:
    global_rules.append({'code':c,'prerequisite':{'course':pr},'consent':{'id':c.lower()+'-instructor-consent','name_th':f'ได้รับความยินยอมจากผู้สอนให้ลงทะเบียน {c} (CI)','name_en':f'Instructor consent obtained for {c} (CI)'},'source':source([page],url)})
for c,th,en,pages,url in [
    ('SRM2306','หน่วยกิตขัดแย้ง: หลักสูตร 2 แต่มร.30 ปัจจุบัน 3 ต้องรอการยืนยันจากคณะ','Credit conflict: the curriculum gives 2 credits and current registers give 3; faculty clarification required.',[162],MR2),
    ('GAS2702','วิชาบังคับก่อน PE211 ใน มร.30 ยังไม่มีการยืนยันรหัสปัจจุบัน','Registrar prerequisite PE211 has no verified current-code mapping.',[81],MR2),
    ('GAS3602','มร.30 ระบุ GAS3602 เป็นวิชาบังคับก่อนของตัวเอง ต้องรอการแก้ไขจากคณะ','Registrar lists GAS3602 as its own prerequisite; official correction required.',[82],MR2)
]:global_rules.append({'code':c,'blockedReason':{'th':th,'en':en},'source':source(pages,url)})
for t in [applied,management]:t['rules']=copy.deepcopy(global_rules)
programme={'id':'central-education-sport-science','facultyId':'fac-edu','facultyName_th':'ศึกษาศาสตร์','facultyName_en':'Education','name_th':'วิทยาศาสตร์การกีฬา','name_en':'Sport Science','degree':'B.S.','campus':'central','totalCredits':130,'cohort':{'entryFrom':2569,'note':'Current 2569 entrant guide; no historical cohort equivalence inferred.'},'sources':[source([16,17,80,81,82,83]),source([80,81,100,101,157,158,164,165],MR1),source([81,82,99,100,162,163],MR2)],'tracks':[applied,management]}
def leaves(rs):
    for r in rs:
        if r['kind']=='all':yield from leaves(r['children'])
        else:yield r
proof=[]
for t,expected in [(applied,[15,15,17,18,22,19,18,6]),(management,[15,15,21,19,20,19,15,6])]:
    assert sum(r['credits'] for r in t['requirements'])==130
    groups=list(leaves(t['requirements']));ids={r['id'] for r in groups}
    compulsory=[c for r in groups if r['kind']=='required' for c in r['codes']]
    planned=[e['code'] for e in t['plan'] if 'code' in e]
    assert sorted(compulsory)==sorted(planned),(t['id'],'mandatory plan coverage')
    assert len(planned)==len(set(planned))
    assert all(e.get('requirementId') in ids for e in t['plan'] if 'requirementId' in e)
    totals=[sum(e['credits'] for e in t['plan'] if e['year']==y and e['semester']==s) for y in range(1,5) for s in ['1','2']]
    assert totals==expected and sum(totals)==130,(t['id'],totals)
    for r in groups:
        assert not ('SRM2306' in r.get('codes',[]))
        if r['kind']=='pool' and 'codes' in r:assert sum(C[c]['credits'] for c in r['codes'] if c not in compulsory)>=r['credits']
    proof.append({'track':t['id'],'requirement_total':130,'plan_total':sum(totals),'semester_totals':totals,'compulsory_courses_once':True,'available_recreation_pool_credits':6 if t is management else None})
gas=[c for c in C if c.startswith('GAS') and c not in ['GAS2702','GAS3602']]
assert sum(C[c]['credits'] for c in gas)>=28
override_codes=['GAS2701','GAS2621','KSM2206','KSM3200']
bundle={'programmes':[programme],'courses':[C[c] for c in override_codes],'globalRules':global_rules}
from preserve_historical_cohorts import preserve_historical_cohorts
output=ROOT/'server/data/curricula/remaining-education.json'
preserve_historical_cohorts(bundle,output)
output.write_text(json.dumps(bundle,ensure_ascii=False,indent=2)+'\n')
validation={'programme_count':1,'track_count':2,'withheld_programmes':['central-education-psychology'],'withheld_optional_courses':['SRM2306','GAS2702','GAS3602'],'current_guide_sha256':hashlib.sha256(PDF.read_bytes()).hexdigest(),'checks':proof,'verified_catalogue_GAS_credits':sum(C[c]['credits'] for c in gas),'course_overrides':override_codes}
(ROOT/'scripts/curriculum-build/remaining-education-validation.json').write_text(json.dumps(validation,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(validation,ensure_ascii=False))
