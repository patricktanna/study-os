"""Build source-audited historical Science/Education definitions without rewriting current cohorts.

Inputs: official admission PDFs downloaded from ram.ru.ac.th/studyplans, indexed in
RU_ARCHIVE_ROOT/index.json. Historical differences below were read in the complete
requirement/PR sections, with ambiguous source codes explicitly held, never renamed.
Run after rebuilding the current faculty bundles. Existing deployed migrations remain immutable.
"""
from pathlib import Path
import copy, hashlib, json, os, re, sqlite3

ROOT = Path(__file__).resolve().parents[2]
ARCHIVE = Path(os.environ.get('RU_ARCHIVE_ROOT', '/private/tmp/curriculum-archive-2565-69'))
OUT = ROOT / 'docs/research/science-education-cohorts-2565-2569.json'
MIGRATION = ROOT / 'server/migrations/084_science_education_historical_cohorts.sql'
BUNDLES = ['science', 'education', 'remaining-maths-physics', 'remaining-agriculture', 'remaining-education']

def _memory_only_guard(action, _arg1, _arg2, _database, _source):
    # Public migrations may create tables in memory, but cannot attach a disk database.
    return sqlite3.SQLITE_DENY if action == sqlite3.SQLITE_ATTACH else sqlite3.SQLITE_OK

# Restore the exact released definitions, including later registration/label corrections.
db = sqlite3.connect(':memory:')
db.set_authorizer(_memory_only_guard)
db.execute('PRAGMA foreign_keys=OFF')
for p in sorted((ROOT / 'server/migrations').glob('*.sql')):
    if p.name >= '084_': break
    db.executescript(p.read_text())
BASE = {key: json.loads(value) for key, value in db.execute('SELECT program_id,definition_json FROM curriculum_programs')}
MINORS = {key: json.loads(value) for key, value in db.execute('SELECT id,definition_json FROM curriculum_minors')}
COURSES = {code: credits for code, credits in db.execute('SELECT code,credits FROM courses')}

DOCS = {}
for entry in json.loads((ARCHIVE / 'index.json').read_text()):
    if entry['campus'] != 'center': continue
    for index, row in enumerate(entry['rows']):
        faculty = {'คณะวิทยาศาสตร์': 'science', 'คณะศึกษาศาสตร์': 'education'}.get(row['title'])
        if not faculty: continue
        path = ARCHIVE / f"center-{entry['requested_year']}-{index}.pdf"
        DOCS[faculty, entry['requested_year']] = {
            'faculty': faculty, 'year': entry['requested_year'], 'url': row['url'],
            'indexUrl': entry['index_url'], 'archiveFile': path.name,
            'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        }

def source(faculty, year, pages, note=None):
    doc = DOCS[faculty, year]
    return {'url': doc['url'], 'pages': sorted(set(pages)),
            'note': (note + ' ' if note else '') + 'Official admission handbook SHA256 ' + doc['sha256']}

def requirements(nodes):
    for node in nodes:
        yield node
        yield from requirements(node.get('children', []))
        for option in node.get('options', []): yield from requirements(option['requirements'])

def expr(codes):
    values = [{'course': code} for code in codes.split()]
    return values[0] if len(values) == 1 else {'all': values}

def hold(code, faculty, year, pages, en, th):
    return {'code': code, 'blockedReason': {'en': en, 'th': th}, 'source': source(faculty, year, pages, en)}

def old_rule(code, year, page, prerequisite=None, corequisite=None, consent=None):
    rule = {'code': code, 'source': source('science', year, [page])}
    if prerequisite: rule['prerequisite'] = expr(prerequisite)
    if corequisite: rule['corequisite'] = expr(corequisite)
    if consent: rule['consent'] = consent
    return rule

# Historical PR differences apply to the code wherever an older-cohort student uses it.
# Current-term registrar restrictions remain additive in the runtime.
def science_overrides(year):
    rules = []
    if year == 2565:
        rules += [old_rule('COS4106', year, 55, 'COS4105'),
                  old_rule('ELT4405', year, 67, 'ATM3601'),
                  old_rule('CMS3208', year, 39, 'CMS3207'),
                  old_rule('CMS3507', year, 39, 'CMS2207 CMS2208 CMS3501')]
        for code, detail in [('CMS3203', 'The 2565 PR table lists CMS3203 as its own prerequisite.'),
                             ('CMS3207', 'The 2565 PR table requires CMS3304, which is not defined in the verified catalogue.'),
                             ('CMS4303', 'The 2565 PR table requires CMS3304, which is not defined in the verified catalogue.')]:
            rules.append(hold(code, 'science', year, [39], detail + ' Faculty clarification is required before this course can be planned.',
                              'ตารางบุพวิชา พ.ศ. 2565 ระบุรหัสบุพวิชาที่ขัดแย้งหรือยังยืนยันไม่ได้ กรุณายืนยันกับคณะก่อนวางแผนวิชานี้'))
    if year <= 2568:
        rules.append(old_rule('MTT3901', year, 59, 'MTT3203 MTT3301 MTT3401'))
        rules.append(hold('MTT3401', 'science', year, [59],
                          'This entry-year handbook names CMS2104 as the corequisite; the 2569 handbook names MTT2104. CMS2104 is not defined in the verified catalogue. Faculty confirmation is required; the codes are not treated as equivalent.',
                          'คู่มือปีที่เข้าศึกษาระบุวิชาเรียนร่วม CMS2104 แต่คู่มือ 2569 ระบุ MTT2104 และยังไม่มีข้อมูลยืนยัน CMS2104 กรุณาติดต่อคณะเพื่อยืนยัน ไม่ถือว่าสองรหัสนี้เทียบแทนกันได้'))
    if year <= 2566:
        rules.append(hold('CCS2104', 'science', year, [86],
                          'The older PR table names CCS1104; the newer table names CMS1104. CCS1104 is not defined in the verified catalogue. Faculty confirmation is required.',
                          'คู่มือปีที่เข้าศึกษาระบุบุพวิชา CCS1104 แต่คู่มือใหม่ระบุ CMS1104 และยังยืนยัน CCS1104 ไม่ได้ กรุณาติดต่อคณะ'))
        rules += [old_rule('CCS2106', year, 86, 'CCS2102'), old_rule('CCS2111', year, 86, 'CCS2107'),
                  old_rule('CCS3101', year, 86, 'CCS2111'), old_rule('CCS3105', year, 86, 'CCS2103'),
                  old_rule('CCS4101', year, 86, 'CCS2104'), old_rule('CCS4508', year, 86, 'CCS2109'),
                  old_rule('CCS4509', year, 86, 'CCS4508'),
                  old_rule('CCS4802', year, 86, 'CCS4509', consent={'id': 'ci-ccs4802', 'name_th': 'ได้รับอนุญาตจากผู้สอน', 'name_en': 'Instructor approval'})]
    elif year == 2567:
        rules.append(old_rule('CCS4101', year, 86, 'CCS2103'))
    return rules

SCIENCE = {
    'mathematics': (2565, [2,3,4,*range(21,30),87]),
    'statistics': (2565, [5,6,*range(30,35),87]),
    'chemistry': (2565, [7,*range(35,40)]),
    'physics': (2565, [8,*range(40,46)]),
    'biology': (2565, [9,*range(46,52)]),
    'computerscience': (2565, [10,*range(52,56)]),
    'materials': (2565, [11,*range(56,60)]),
    'electronics': (2565, [13,*range(64,68)]),
    'biotech': (2565, [14,*range(68,72)]),
    'environment': (2565, [15,*range(72,76)]),
    'agriculture': (2565, [16,18,29,44,*range(76,83)]),
    'cosmetics': (2565, [19,*range(83,87)]),
}
EDUCATION = {
    'education': (2567, [*range(4,10),*range(30,52),67,68]),
    'early-childhood': (2567, [10,*range(52,56),67]),
    'art': (2567, [11,*range(56,59),67,68]),
    'thai': (2567, [12,*range(59,63),67,68]),
    'general-science': (2567, [13,*range(63,70)]),
    'physical': (2568, [14,*range(70,75)]),
    'health-physical': (2568, [15,*range(75,80)]),
    'sport-science': (2565, [16,17,*range(80,84)]),
    'measurement': (2566, [18,*range(84,87),*range(117,122)]),
    'digital': (2565, [19,*range(87,91)]),
    'lifelong': (2567, [20,*range(91,94)]),
    'special': (2567, [21,*range(94,97)]),
    'industrial-agriculture': (2568, [22,23,*range(97,101)]),
    'home': (2566, [24,*range(101,106)]),
    'geography': (2565, [27,*range(114,117)]),
}

def education_page(year, page):
    if year >= 2568: return page
    if page in [2,3]: return page
    if year == 2567:
        if 80 <= page <= 83: return page + 20
        if page in [16,17]: return page - 1
        if 4 <= page <= 13: return page
        if 30 <= page <= 69: return page - 3
        if 84 <= page <= 90: return page - 17
        if 91 <= page <= 96: return page - 13
        if 101 <= page <= 116: return page - 17
        if 117 <= page <= 121: return page - 13
        return {18:17,19:18,20:19,21:20,24:21,27:24}[page]
    if year == 2566:
        if 80 <= page <= 83: return page + 11
        if 101 <= page <= 105: return page - 26
        if page in [16,17]: return page + 10
        if 84 <= page <= 90: return page - 34
        if 114 <= page <= 116: return page - 26
        if 117 <= page <= 121: return page - 22
        return {18:15,19:16,24:22,27:25}[page]
    if 80 <= page <= 83: return page + 7
    if page in [16,17]: return page + 10
    if 87 <= page <= 90: return page - 34
    if 114 <= page <= 116: return page - 30
    if page == 117: return 91
    return {19:16,27:25}[page]

def remap_sources(value, faculty, year):
    if isinstance(value, list): return [remap_sources(item, faculty, year) for item in value]
    if not isinstance(value, dict): return value
    if 'url' in value and 'pages' in value:
        is_own = ('08_69.pdf' in value['url']) if faculty == 'science' else ('07_69' in value['url'])
        if is_own:
            pages = [education_page(year, page) for page in value['pages']] if faculty == 'education' else value['pages']
            return source(faculty, year, pages)
    return {key: remap_sources(item, faculty, year) for key, item in value.items()}

def replace_rule(track, replacement):
    old = next((rule for rule in track['rules'] if rule['code'] == replacement['code']), None)
    if old is not None: track['rules'][track['rules'].index(old)] = copy.deepcopy(replacement)

def verified_minors(year):
    # Do not silently use a modern outside-faculty minor in a historical degree.
    # These complete minor definitions are unchanged in the compared admission guides.
    names = ['sci-mathematics','sci-statistics','sci-computer-science','sci-agricultural-technology','education-foundation']
    if year >= 2566:
        names += ['education-administration','education-digital-24','education-digital-21','education-digital-18',
                  'education-geography','education-measurement']
    return names

def variant(base, faculty, year, pages):
    v = copy.deepcopy(base); v.pop('cohortVariants', None)
    v['cohort'] = {**v['cohort'], 'entryFrom': year, 'entryTo': year,
                   'note': f'Full requirements verified against the official {year} admission handbook. Historical PR/CR differences are retained; unresolved source contradictions are explicitly held. Current registrar restrictions remain applicable. No automatic transfer-credit equivalence.'}
    v = remap_sources(v, faculty, year)
    # Keep the current plan-template source explicitly: it is a recommendation, never
    # proof of an older cohort prerequisite. Historical rules control eligibility.
    v['sources'].append({**base['sources'][0], 'note': 'Current recommended-plan template only. Historical degree rules and historical PR/CR overrides take precedence.'})
    overrides = science_overrides(year)
    v['globalRuleOverrides'] = copy.deepcopy(overrides)
    for track in v['tracks']:
        for rule in overrides: replace_rule(track, rule)
        if faculty == 'education' and year <= 2568:
            if base['id'] == 'central-education-education' and track['id'] == 'elementary':
                for node in requirements(track['requirements']):
                    if 'CCE3112' in node.get('codes', []): node['codes'] = ['CCE3110' if c == 'CCE3112' else c for c in node['codes']]
                track['rules'].append(hold('CCE3110', faculty, year, [education_page(year,32)],
                    'This handbook prints CCE3110 for Digital Technology for Teachers, but the verified catalogue identifies that title as CCE3112 and CCE3110 as a different course. Choose another elective or obtain faculty confirmation; no equivalence is assumed.',
                    'คู่มือปีที่เข้าศึกษาระบุ CCE3110 สำหรับเทคโนโลยีดิจิทัลสำหรับครู แต่ข้อมูลรายวิชาที่ตรวจสอบแล้วใช้ CCE3112 และ CCE3110 เป็นอีกวิชาหนึ่ง กรุณาเลือกวิชาเลือกอื่นหรือยืนยันกับคณะก่อน ไม่เทียบแทนรหัสให้อัตโนมัติ'))
            if base['id'] == 'central-education-thai':
                r = next(r for r in track['rules'] if r['code'] == 'CTH3129')
                r['prerequisite'] = json.loads(json.dumps(r['prerequisite']).replace('CTH2124','CTH2125'))
                v['globalRuleOverrides'].append({'code':'CTH3129','prerequisite':{'course':'CTH2125'},'source':source(faculty,year,[education_page(year,68)])})
            if base['id'] == 'central-education-digital' and year >= 2566:
                for node in requirements(track['requirements']):
                    if node['id'].endswith('ge-language'): node['codes'] = [c for c in node['codes'] if c != 'RAM1127']
            if base['id'] == 'central-education-education' and year == 2567:
                disputed = {'chinese':['CCH4403'],'mathematics':['CMA2201','CMA3311']}.get(track['id'],[])
                for code in disputed:
                    r = hold(code, faculty, year, [64 if track['id']=='chinese' else 65],
                        'The 2567 PR appendix contains an unresolved course-code discrepancy (CHI2105/CHI3401 versus CCH2105/CCH3401, or CMA2016 versus CMA2106). Faculty clarification is required; newer codes are not substituted automatically.',
                        'ตารางบุพวิชา 2567 มีรหัสวิชาที่ยังยืนยันไม่ได้ (CHI2105/CHI3401 กับ CCH2105/CCH3401 หรือ CMA2016 กับ CMA2106) กรุณายืนยันกับคณะก่อน ระบบไม่เปลี่ยนเป็นรหัสในคู่มือใหม่ให้อัตโนมัติ')
                    replace_rule(track,r); v['globalRuleOverrides'].append(copy.deepcopy(r))
            if base['id'] == 'central-education-sport-science' and year <= 2567:
                for node in requirements(track['requirements']):
                    if node['id'].endswith('management-elective') and year <= 2566:
                        node['codes']=[{'SRM3306':'SPR3306','SRM3307':'SPR3307'}.get(code,code) for code in node['codes']]
                    if node['id'].endswith('recreation-skills') and 'SRM2306' not in node.get('codes',[]):node['codes'].append('SRM2306')
                v['globalRuleOverrides'].append({'code':'SRM2306','source':source('education',year,[education_page(year,83)],'This older handbook gives3credits, agreeing with the current register. The2569 handbook2-credit conflict is not backdated.')})
                if year <= 2566 and track['id']=='management':
                    for code in ['SPR3306','SPR3307']:
                        track['rules'].append(hold(code,'education',year,[education_page(year,82)],
                            'This older handbook prints an SPR code while the later catalogue uses SRM for this title. No equivalence has been verified. Choose another elective or ask the faculty to confirm the accepted code.',
                            'คู่มือปีเดิมระบุรหัส SPR แต่ข้อมูลใหม่ใช้ SRM สำหรับชื่อนี้ ยังไม่ยืนยันการเทียบแทน กรุณาเลือกวิชาเลือกอื่นหรือสอบถามรหัสที่คณะยอมรับ'))
                track['notes']=[note for note in track.get('notes',[]) if 'SRM2306' not in note.get('en','')]
                track['notes'].append({'th':'SRM2306 ตามคู่มือปีที่เข้าศึกษาเป็น3หน่วยกิต ตรงกับ มร.30 ปัจจุบัน; SPR4111 นับ6หน่วยกิตตามแผนตัวอย่างและยอดหมวดวิชาแกน33หน่วยกิต',
                                       'en':'SRM2306 is3credits in this entry-year handbook and the current registrar. SPR4111 is6credits as shown by the sample plan and33-credit core total.'})
        if base['id'] == 'central-science-biology' and year == 2565:
            track.setdefault('notes',[]).append({
                'th':'คู่มือผู้เข้าเรียน 2565 กำหนดให้ผ่าน CMS2207, CMS2208 และ CMS3501 ก่อน CMS3507 โดย CMS2201 และ CMS2202 ซึ่งเป็นบุพวิชาเพิ่มเติมนับรวมในวิชาเลือกเสรี 6 หน่วยกิตแล้ว จึงต้องเรียน CMS2207 อีก 1 หน่วยกิตนอกยอดหลักสูตร 135 หน่วยกิต ผู้ที่ยังไม่เคยเรียนวิชาเหล่านี้จะมีแผนรวม 136 หน่วยกิต คู่มือรุ่นหลังเปลี่ยนเงื่อนไขนี้ แต่ระบบไม่ใช้แทนรุ่น 2565 โดยไม่มีหลักฐานยืนยัน',
                'en':'The 2565 handbook requires CMS2207, CMS2208 and CMS3501 before CMS3507. The additional prerequisites CMS2201 and CMS2202 already fill all 6 free-elective credits, leaving the 1-credit CMS2207 laboratory outside the 135-credit degree allocation. A student starting without these courses therefore has 136 study credits. Later handbooks relax this prerequisite; that change is not applied retroactively without official confirmation.'})
        if base['id'] == 'central-science-cosmetics':
            for item in track['plan']:
                if item.get('code') == 'CCS4508': item.update(year=4, semester='1')
    # Complete verified minor snapshots retain historical source references and PRs.
    if any(node['kind']=='minor' for t in v['tracks'] for node in requirements(t['requirements'])):
        v['minorOverrides'] = []
        for mid in verified_minors(year):
            m = copy.deepcopy(MINORS[mid]); m.pop('cohortVariants',None)
            m = remap_sources(m, 'science' if mid.startswith('sci-') else 'education', year)
            for rule in overrides:
                old = next((r for r in m.get('rules',[]) if r['code']==rule['code']), None)
                if old: m['rules'][m['rules'].index(old)] = copy.deepcopy(rule)
            v['minorOverrides'].append(m)
    return v

GAPS = {
}

from historical_education_2565 import build as build_older_education
legacy_variants, legacy_courses, legacy_proof = build_older_education(BASE, db, ARCHIVE, source, science_overrides)
core_variants=json.loads((ROOT/'docs/research/education-2565-2566-core-variants.json').read_text())
core_courses=json.loads((ROOT/'docs/research/education-2565-2566-core-courses.json').read_text())
physical=json.loads((ROOT/'docs/research/education-older-physical-industrial-variants.json').read_text())
term2_variants=json.loads((ROOT/'docs/research/education-term2-2567-variants.json').read_text())
for v in core_variants+physical['programmes']+term2_variants:
    year=v['cohort']['entryFrom']
    combined={r['code']:r for r in science_overrides(year)}
    combined.update({r['code']:r for r in v.get('globalRuleOverrides',[])})
    v['globalRuleOverrides']=list(combined.values())
    legacy_variants.setdefault(v['id'],[]).append(v)
    legacy_proof.append({'programme':v['id'],'entryYear':year,'totalCredits':v['totalCredits'],
                         'pages':sorted({p for s in v['sources'] for p in s['pages']}),'notes':'Separate older full degree import; see dedicated Education fixture evidence.'})
legacy_courses += core_courses+physical['courses']
for code,th,en in [('SPR3306','การจัดการงานกิจกรรมพิเศษและเทศกาลทางกีฬาและนันทนาการ','Sport and Recreation Event and Festival Management'),
                   ('SPR3307','จรรยาบรรณและกฎหมายทางกีฬาและนันทนาการ','Ethic and Legal Aspect in Recreation')]:
    legacy_courses.append({'code':code,'name_th':th,'name_en':en,'credits':3,'source':source('education',2565,[89])})
legacy_courses=list({c['code']:c for c in legacy_courses}.values())
for course in legacy_courses:course['catalogueOnly']=True
legacy_lookup = {(v['id'], v['cohort']['entryFrom']): v for versions in legacy_variants.values() for v in versions}
legacy_evidence = {(p['programme'], p['entryYear']): p for p in legacy_proof}

variants, matrix = {}, []
for faculty, specs in [('science',SCIENCE),('education',EDUCATION)]:
    for key, (first, pages) in specs.items():
        pid = f'central-{faculty}-{key}'; base=BASE[pid]; variants[pid]=[]
        for year in range(2565,2570):
            checked_pages = pages if faculty=='science' or year>=2568 else None
            legacy = legacy_lookup.get((pid,year))
            ready = year >= first or legacy is not None
            row = {'programme':pid,'faculty':faculty,'entryYear':year,'tracks':[t['id'] for t in base['tracks']],
                   'totalCredits':legacy['totalCredits'] if legacy else base['totalCredits'] if ready else None,'status':'verified' if ready else 'not_enabled',
                   'source':DOCS[faculty,year]['url'],'sourceSha256':DOCS[faculty,year]['sha256']}
            if ready:
                checked_pages = legacy_evidence[pid,year]['pages'] if legacy else pages if faculty=='science' else [education_page(year,p) for p in pages]
                row['checkedPdfPages']=sorted(set(checked_pages))
                if legacy and legacy['cohort'].get('entryFromTerm'):
                    row['entryFromTerm']=legacy['cohort']['entryFromTerm']
                    row['term1Status']='unsupported_cohort'
                    row['admissionBoundary']='Official2/2567addendum opens this programme fromterm2; requirements are not backdated toterm1.'
                    row['source']=legacy['sources'][0]['url']
                    row['sourceSha256']=re.search(r'[a-f0-9]{64}',legacy['sources'][0].get('note','')).group(0)
                if year<2569:
                    v=legacy or variant(base,faculty,year,pages); variants[pid].append(v)
                    blocks={t['id']:[r['code'] for r in t['rules'] if r.get('blockedReason') and r.get('source',{}).get('url')==DOCS[faculty,year]['url']] for t in v['tracks']}
                    blocks={tid:codes for tid,codes in blocks.items() if codes}
                    if blocks: row.update(status='verified_requirements_with_prerequisite_holds',heldCoursesByTrack=blocks)
                    if pid=='central-science-biology' and year==2565:
                        row['additionalPrerequisiteCredits']={'credits':1,'course':'CMS2207','degreeCredits':135,'studyCreditsWithoutPriorPasses':136,'source':source('science',year,[39,48,50]),'reason':'The older CMS3507 prerequisite requires both CMS2207 and CMS2208. CMS2201 and CMS2202 already fill the six free-elective credits. This is necessary preparation beyond the degree allocation, not an overfilled degree group.'}
                    row['historicalRuleOverrides']=[r['code'] for r in v['globalRuleOverrides']]
                    row['minorScope']='Verified historical minor registry; Science/Education snapshots plus separately audited Humanities/Economics cohorts' if 'minorOverrides' in v else 'No compulsory minor'
            else:
                row['remaining']=GAPS.get(pid,'2565–66 use the2562 B.Ed. revision with different general-education/professional/major groups. Complete older tables exist and still require a separate audited import.')
            matrix.append(row)

# Database mutation changes only the two audited faculties; no student records or
# current definitions, course metadata, exam/lecture data, or global rules are touched.
sql=['-- Historical Science/Education full definitions, audited against official admission handbooks.',
     '-- Evidence and remaining source gaps: docs/research/science-education-cohorts-2565-2569.json.',
     '-- Current-cohort requirements and all student records are preserved.']
for course in legacy_courses:
    values=','.join(str(course[k]) if k=='credits' else "'"+str(course[k]).replace("'","''")+"'" for k in ['code','name_th','name_en','credits'])
    sql.append(f"INSERT OR IGNORE INTO courses(code,name_th,name_en,credits,category,catalogue_only) VALUES({values},'FREE',1);")
for pid, versions in variants.items():
    encoded=json.dumps(versions,ensure_ascii=False,separators=(',',':')).replace("'","''")
    sql.append(f"UPDATE curriculum_programs SET definition_json=json_set(definition_json,'$.cohortVariants',json('{encoded}')) WHERE program_id='{pid}';")
MIGRATION.write_text('\n'.join(sql)+'\n')
for filename in BUNDLES:
    path=ROOT/f'server/data/curricula/{filename}.json'; bundle=json.loads(path.read_text())
    for programme in bundle['programmes']:
        if programme['id'] in variants: programme['cohortVariants']=variants[programme['id']]
    if filename=='education':
        existing={c['code'] for c in bundle.get('courses',[])}
        bundle['courses'] += [c for c in legacy_courses if c['code'] not in existing]
    path.write_text(json.dumps(bundle,ensure_ascii=False,indent=2)+'\n')
addendum_source=term2_variants[0]['sources'][0]
addendum_document={'faculty':'education','year':2567,'term':'2','url':addendum_source['url'],
                   'sha256':re.search(r'[a-f0-9]{64}',addendum_source['note']).group(0),'archiveFile':'1730781984_nsertV3-2-67.pdf.pdf'}
evidence={'checkedOn':'2026-12-06','method':[
 'Compared complete degree structures, compulsory/choice pools, published credits and prerequisite/corequisite tables across all five official annual admission handbooks; SHA256 hashes below bind the inspected files.',
 'Whitespace/footer differences and course-title spelling changes do not create a new requirement. Actual code/PR/CR differences are preserved. Unresolved prerequisite source codes are explicitly blocked with a reason.',
 'Where unchanged full requirements are reused, current recommended-plan templates remain recommendations; older PR/CR overrides govern eligibility. Older degree revisions use their own column-inspected plans. Cosmetics seminar retains its older fourth-year placement.',
 'Current-term registrar restrictions remain additive. No automatic transfer-credit equivalence or missing degree requirements are invented.',
 'The shared historical minor registry includes separately audited Humanities/Economics definitions; Science/Education minor snapshots preserve their own verified older sources.',
 ],'documents':[*DOCS.values(),addendum_document],'matrix':matrix,
 'historicalProgrammeCohortDefinitions':sum(map(len,variants.values())),
 'remainingProgrammeCohorts':sum(r['status']=='not_enabled' for r in matrix),
 'notes':['Materials oldCMS2104, Chemistry2565 self/unknownPR, Cosmetics oldCCS1104, and Education2567 Chinese/Mathematics PR discrepancies are preserved as explicit holds rather than fabricated equivalences.',
          'Statistics2565–66 plansPDF5–6 explicitly print four3-credit slots from the cross-group union; they resolve the2566three-course typo. Home2566 has nine distinct compulsory courses and complete four45-credit elective pools. SportScience2565–67 lists both KAS4203 and KAS4301 across a page break; no course is duplicated or replaced.',
          'Digital Technology2566–68 language pool excludes RAM1127, which is absent from those faculty requirement lists; it remains allowed in the2565 source.',
          'All complete older degree revisions are separately imported. Any remaining gap or term-specific admission boundary is described in its matrix row.']}
OUT.parent.mkdir(parents=True,exist_ok=True); OUT.write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'programmes':len(variants),'historicalDefinitions':evidence['historicalProgrammeCohortDefinitions'],
                  'remainingProgrammeCohorts':evidence['remainingProgrammeCohorts'],'migration':str(MIGRATION)},indent=2))
