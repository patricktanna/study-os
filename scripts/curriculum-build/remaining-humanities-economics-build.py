"""Build Japanese and Economics from the cited official curricula, without DB writes.

The separately published Japanese full curriculum resolves the handbook's one
elective-credit typo. ECO4331 remains explicitly blocked: transfer equivalence
is not treated as prerequisite equivalence. Existing bundles are read-only.
"""
from pathlib import Path
import copy, hashlib, json, os, re
from display_labels import apply_display_labels

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'server/data/curricula'
DOCS = ROOT / 'docs/research/remaining-programmes-2026-12-04'
ZIP = Path(os.environ.get('RU_SOURCE_ROOT', str(Path.home() / 'Downloads/ข้อมูลราม-ส่วนกลางและภูมิภาค'))) / 'ส่วนกลาง/2 ข้อความหลักสูตรเต็ม (แก้ภาษาไทยแล้ว)'
base = json.loads((DATA / 'humanities-other.json').read_text())
catalogue = {c['code']: c for c in json.loads((DATA / 'catalogue.json').read_text())['courses']}
for c in base['courses']:
    catalogue[c['code']] = c
manifest = json.loads((ROOT / 'docs/research/programme-readiness-2026-12-04/parts/humanities-other-evidence/source-manifest.json').read_text())
manifest = {x['faculty']: x for x in manifest}
JPN_FULL = 'https://drive.google.com/file/d/17rVqTXEBKILbwvcOofkNRAhM6u7nctP2/view'
JPN_HASH = '74dfaadfe1b51ef2b937052050da41f96c58f03fd7c2308930aab9ef2385fb61'

def source(fac, pages, note=''):
    m = manifest[fac]
    return {'url': m['source_url'], 'pages': pages, 'note': 'SHA256 ' + m['sha256'] + ('; ' + note if note else '')}

def full_source(pages, note=''):
    return {'url': JPN_FULL, 'pages': pages, 'note': 'Faculty-linked approved2565 full curriculum; SHA256 ' + JPN_HASH + ('; ' + note if note else '')}

def codes(s):
    # Aliases in parentheses are never independently selectable current codes.
    s = re.sub(r'\([^)]*\b[A-Z]{3}\s*\d{4}[^)]*\)', '', s)
    return list(dict.fromkeys(re.sub(r'\s', '', x) for x in re.findall(r'\b[A-Z]{3}\s*\d{4}\b', s)))

def between(s, start, end=None):
    i = s.index(start)
    return s[i:s.index(end, i)] if end else s[i:]

def pages_for(fac, th):
    text = (ZIP / ('หลักสูตร-' + th + '.txt')).read_text()
    a = re.split(r'=== PAGE (\d+) ===', text)
    return {int(a[i]): a[i + 1] for i in range(1, len(a), 2)}

def requirement(id, th, en, credits, kind, category, src, **kwargs):
    return dict(id=id, name_th=th, name_en=en, credits=credits, kind=kind, category=category, source=src, **kwargs)

def fixed(id, cs, category, src):
    return requirement(id, 'วิชาบังคับ', 'Required courses', sum(catalogue[c]['credits'] for c in cs), 'required', category, src, codes=cs)

def pool(id, cs, credits, category, src, th='วิชาเลือก', en='Elective courses', **kw):
    return requirement(id, th, en, credits, 'pool', category, src, codes=cs, **kw)

def ge(fac, pages):
    r = copy.deepcopy(base['programmes'][0]['tracks'][0]['requirements'][0])
    # The English degree narrows its language slot; Japanese/Economics use the full published GE list.
    language = next(x for x in r['children'] if x['id'] == 'ge-language')
    language['codes'] = ['RAM' + str(x) for x in [*range(1112, 1120), *range(1121, 1129)]]
    language['kind'] = 'pool'
    r['source'] = source(fac, pages)
    for child in r['children']:
        child['source'] = source(fac, pages)
    return r

def minor(id, floor, src, excluded):
    return requirement(id, 'วิชาโทหนึ่งสาขา', 'One minor subject', floor, 'minor', 'MINOR', src, excludedMinorIds=excluded)

def free(src, exclusions=None):
    return requirement('free', 'วิชาเลือกเสรี', 'Free electives', 6, 'pool', 'FREE', src, filter={'campus': 'central', 'exclude': exclusions or []})

def plan(semesters):
    result = []
    for i, entries in enumerate(semesters):
        for e in entries:
            result.append({'year': i // 2 + 1, 'semester': str(i % 2 + 1), **({'code': e} if isinstance(e, str) else {'requirementId': e[0], 'credits': e[1]})})
    return result

def program(id, fac, fac_th, fac_en, th, en, degree, total, sources, tracks):
    return {'id': id, 'facultyId': fac, 'facultyName_th': fac_th, 'facultyName_en': fac_en, 'name_th': th, 'name_en': en, 'degree': degree, 'campus': 'central', 'totalCredits': total,
            'cohort': {'entryFrom': 2565, 'entryTo': 2569, 'curriculumYear': 2565, 'note': 'Official65+ curriculum, verified against the2569 handbook. Individual transfer decisions remain separate.'}, 'sources': sources, 'tracks': tracks}

hp = pages_for('humanities', 'มนุษยศาสตร์')
jpn_text = between(hp[43] + hp[44], '2.10 วิชาเอกภาษาญี่ปุ่น', '2.11 วิชาเอกภาษาและวัฒนธรรมตะวันออก')
jpn_required = codes(between(jpn_text, '1. วิชาเอกบังคับ', '2. วิชาเอกเลือก'))
jpn_electives = codes(between(jpn_text, '2. วิชาเอกเลือก'))
assert len(jpn_required) == 17 and len(jpn_electives) == 18
assert all(catalogue[c]['credits'] == 3 for c in jpn_required + jpn_electives)
jpn_requirements = [ge('humanities', [20, 21, 22]), fixed('major-required', jpn_required, 'MAJOR_REQ', source('humanities', [43])),
                    pool('major-elective', jpn_electives, 27, 'MAJOR_ELEC', source('humanities', [43, 44]), minCourses=9),
                    minor('minor', 18, full_source([21, 22]), ['hum-minor-japanese']), free(full_source([22]))]
g1 = [('ge-english', 3), ('ge-thai', 3), ('ge-digital', 3), ('ge-adaptation', 3), ('ge-thinking', 3)]
g2 = [('ge-language', 3), ('ge-entrepreneur', 3), ('ge-morality', 3), ('ge-citizen', 3), ('ge-culture', 3)]
jpn_semesters = [g1 + ['JPN1011', 'JPN1201'], g2 + ['JPN1012', ('minor', 3)],
                 ['JPN2011', 'JPN2111', 'JPN2211', ('minor', 3), ('free', 3)],
                 ['JPN2012', 'JPN2131', 'JPN2141', ('major-elective', 3), ('minor', 3)],
                 ['JPN3111', 'JPN3121', 'JPN3131', ('major-elective', 6)],
                 ['JPN3112', 'JPN3141', ('major-elective', 6), ('minor', 3)],
                 ['JPN4111', 'JPN4121', 'JPN4131', ('major-elective', 6)],
                 [('major-elective', 6), ('minor', 6), ('free', 3)]]
jpn_track = {'id': 'standard', 'name_th': 'หลักสูตรปกติ', 'name_en': 'Standard', 'requirements': jpn_requirements, 'rules': [], 'plan': plan(jpn_semesters),
             'notes': [{'th': 'แผนปี4 ภาค1 ใช้วิชาเอกเลือก2วิชา วิชาละ3หน่วยกิต ตามเล่มหลักสูตรฉบับเต็มหน้า24 (PDF26) ซึ่งแสดงสองรายการแยกกัน', 'en': 'Year4 semester1 uses two3-credit major electives, each explicitly listed in the faculty’s full curriculum, printed page24/PDF26.'},
                       {'th': 'แผนลำดับวิชาภาษาเป็นคำแนะนำ ไม่ใช้เลขลำดับวิชาแทนเงื่อนไขวิชาบังคับก่อน; คำอธิบาย JPN4214 แนะนำให้เรียน JPN2211 มาก่อน', 'en': 'The language sequence is a recommended plan, not an invented prerequisite chain. JPN4214’s description recommends prior JPN2211 study.'}]}
japanese = program('hum-japanese', 'fac-hum', 'มนุษยศาสตร์', 'Humanities', 'ภาษาญี่ปุ่น', 'Japanese', 'B.A.', 132,
                   [source('humanities', [18, 20, 21, 22, 43, 44, 49, 73]), full_source([5, 19, 20, 21, 22, 23, 24, 25, 26, 27, 45])], [jpn_track])

ep = pages_for('economics', 'เศรษฐศาสตร์')
eco_text = ''.join(ep[i] for i in range(4, 8))
core = codes(between(eco_text, '2.1 กลุ่มวิชาพื้นฐานวิชาชีพ', '2.2 กลุ่มวิชาชีพ'))
assert len(core) == 13
descriptors = [
    ('theoretical-quantitative', 'เศรษฐศาสตร์ทฤษฎีและเชิงปริมาณ', 'Theoretical and Quantitative Economics', [5]),
    ('business-industrial', 'เศรษฐศาสตร์ธุรกิจและอุตสาหกรรม', 'Business and Industrial Economics', [5]),
    ('monetary-risk', 'เศรษฐศาสตร์การเงินและการบริหารความเสี่ยง', 'Monetary Economics and Risk Management', [6]),
    ('public-finance-development', 'เศรษฐศาสตร์การคลังและการพัฒนา', 'Public Finance and Economic Development', [6]),
    ('international-globalization', 'เศรษฐศาสตร์ระหว่างประเทศและโลกาภิวัตน์ศึกษา', 'International Economics and Globalization Studies', [6, 7]),
    ('agricultural', 'เศรษฐศาสตร์การเกษตร', 'Agricultural Economics', [7]),
]
segments = []
for i, (_, th, _, pages) in enumerate(descriptors):
    start = ('(1)' if i == 0 else str(i + 1) + '.') + ' กลุ่มวิชา' + th + ' 18 หน่วยกิต'
    end = str(i + 2) + '. กลุ่มวิชา' + descriptors[i + 1][1] if i < 5 else '2.2.2 เลือกวิชาจากกลุ่มวิชาอื่นๆ'
    s = between(eco_text, start, end)
    required = codes(between(s, 'ก. วิชาบังคับ', 'ข. วิชาเลือก'))
    electives = codes(between(s, 'ข. วิชาเลือก'))
    assert len(required) == (2 if i == 3 else 3)
    segments.append((required, electives))
all_economics = list(dict.fromkeys([c for c in core if c.startswith('ECO')] + [c for required, electives in segments for c in required + electives]))
eco_rules = copy.deepcopy([r for r in base['globalRules'] if r['code'].startswith('ECO') or r['code'] == 'ACC1130'])
assert next(r for r in eco_rules if r['code'] == 'ECO4331')['blockedReason']
# Free electives exclude every Economics code, not merely the current specialisation pool.
eco_free_exclusions = [c for c in catalogue if c.startswith('ECO')] + ['ACC1101']
tracks = []
for i, (id, th, en, pages) in enumerate(descriptors):
    required, electives = segments[i]
    specialisation = requirement('specialisation', 'กลุ่มวิชาเพื่อความเชี่ยวชาญ', 'Chosen specialisation', 18, 'all', 'MAJOR_REQ', source('economics', pages), children=[
        fixed('specialisation-required', required, 'MAJOR_REQ', source('economics', pages)),
        pool('specialisation-elective', electives, 18 - 3 * len(required), 'MAJOR_ELEC', source('economics', pages), minCourses=6 - len(required))])
    other_codes = list(dict.fromkeys(c for j, (rs, es) in enumerate(segments) if j != i for c in rs + es))
    minor_choice = requirement('minor-route', 'วิชาโทหรือวิชาเศรษฐศาสตร์เพิ่มเติม', 'External minor or additional Economics', 15, 'select', 'MINOR', source('economics', [7]), options=[
        {'id': 'external-minor', 'name_th': 'วิชาโทคณะอื่น', 'name_en': 'Minor from another faculty', 'requirements': [minor('minor-route/external-minor', 15, source('economics', [7]), ['eco-minor-economics'])]},
        {'id': 'additional-economics', 'name_th': 'วิชาอื่นในคณะเศรษฐศาสตร์', 'name_en': 'Additional Economics courses', 'requirements': [pool('minor-route/additional-economics', all_economics, 15, 'MINOR', source('economics', [4, 5, 6, 7], 'Current curriculum courses; no course may also count toward core, specialisation or other-field requirements.'), minCourses=5)]},
    ])
    requirements = [ge('economics', [3, 4]), fixed('core', core, 'CORE', source('economics', [4, 5])), specialisation,
                    pool('other-economics', other_codes, 12, 'MAJOR_ELEC', source('economics', [7]), th='เศรษฐศาสตร์จากกลุ่มวิชาอื่น', en='Economics from other specialisations', minCourses=4), minor_choice, free(source('economics', [8]), eco_free_exclusions)]
    semesters = [
        ['ACC1103', 'ECO1121', ('ge-adaptation', 3), ('ge-thai', 3), ('ge-english', 3)],
        ['ECO1122', 'ECO1123', ('ge-morality', 3), ('ge-entrepreneur', 3), ('ge-language', 3)],
        ['ECO2121', 'ECO2122', 'ECO2125', ('ge-digital', 3), ('ge-thinking', 3)],
        ['ECO2123', 'ECO2124', 'ECO2126', ('ge-citizen', 3), ('ge-culture', 3)],
        ['ECO2128', 'ECO2129', 'ECO2130', ('specialisation', 6)],
        [('specialisation', 6), ('minor-route', 6), ('other-economics', 3)],
        [('specialisation', 6), ('other-economics', 3), ('minor-route', 6)],
        [('other-economics', 6), ('minor-route', 3), ('free', 6)],
    ]
    tracks.append({'id': id, 'name_th': th, 'name_en': en, 'requirements': requirements, 'rules': copy.deepcopy(eco_rules), 'plan': plan(semesters), 'notes': [
        {'th': 'ECO4331 ยังไม่แนะนำหรือให้ยืนยันผ่านแผนอัตโนมัติ เพราะหลักสูตรระบุบุรพวิชา ACC1130 ที่จำกัดรหัส62–64 และยังไม่มีหลักฐานให้ใช้ ACC1103 แทน เลือกวิชาอื่นที่ยืนยันแล้วให้ครบได้ทุกกลุ่ม', 'en': 'ECO4331 stays blocked because its ACC1130 prerequisite is restricted to older cohorts; ACC1103 prerequisite equivalence is unverified. Every specialisation can be completed using verified alternatives.'},
        {'th': 'วิชาโทคณะอื่นต้องเรียนครบเกณฑ์ของสาขานั้น แม้เกินขั้นต่ำ15หน่วยกิต; วิชาที่เรียนซ้ำไม่คิดหน่วยกิตสองหมวด', 'en': 'An external minor must satisfy its own full requirements even above the15-credit home minimum. Courses never count in two requirement groups.'},
    ]})
economics = program('economics', 'fac-eco', 'เศรษฐศาสตร์', 'Economics', 'เศรษฐศาสตร์', 'Economics', 'B.Econ.', 120,
                    [source('economics', [2, 3, 4, 5, 6, 7, 8, 9, 14, 24])], tracks)
japanese['sources'].extend(json.loads((ROOT/'docs/research/japanese-cohort-sources-2565-2568.json').read_text()))
economics_evidence = json.loads((ROOT/'docs/research/economics-cohorts-2565-2569.json').read_text())
economics['cohort'] = economics_evidence['cohort']
economics['sources'].extend(economics_evidence['sources'])
bundle = {'programmes': [japanese, economics], 'courses': [], 'minors': []}

def all_requirements(rs):
    for r in rs:
        yield r
        yield from all_requirements(r.get('children', []))
        for option in r.get('options', []):
            yield from all_requirements(option['requirements'])

validation = []
for p in bundle['programmes']:
    for t in p['tracks']:
        assert sum(r['credits'] for r in t['requirements']) == p['totalCredits']
        assert sum(catalogue[e['code']]['credits'] if 'code' in e else e['credits'] for e in t['plan']) == p['totalCredits']
        refs = set()
        for r in all_requirements(t['requirements']):
            refs.update(r.get('codes', []))
            assert all(c in catalogue for c in r.get('codes', []))
            if r['kind'] == 'required':
                assert sum(catalogue[c]['credits'] for c in r['codes']) == r['credits']
            if r['kind'] == 'all':
                assert sum(c['credits'] for c in r['children']) == r['credits']
            if r['kind'] == 'select':
                assert all(sum(c['credits'] for c in o['requirements']) == r['credits'] for o in r['options'])
        validation.append({'programme': p['id'], 'track': t['id'], 'total': p['totalCredits'], 'explicitCourseReferences': len(refs), 'allExplicitCoursesPresent': True, 'degreeRequirementAndPlanSumsMatch': True})

DOCS.mkdir(parents=True, exist_ok=True)
apply_display_labels(bundle)
(DATA / 'remaining-humanities-economics.json').write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + '\n')
(DOCS / 'humanities-economics-build-validation.json').write_text(json.dumps(validation, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'programmes': 2, 'tracks': 7, 'validation': validation}, ensure_ascii=False))
