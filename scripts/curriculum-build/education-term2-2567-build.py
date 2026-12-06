"""Verified two additional B.Ed. programmes admitted from term 2/2567.

The annual 2567 faculty book predates these programmes. Do not extend these
variants to term 1: the official addendum explicitly limits admission to 2/2567.
"""
from pathlib import Path
import copy, hashlib, json, re
import fitz

ROOT = Path(__file__).resolve().parents[2]
ARCHIVE = Path('/private/tmp/curriculum-archive-2565-69')
URL = 'https://www.ru.ac.th/th/Center_study_plan/19/1730781984_nsertV3-2-67.pdf.pdf'
PDF = ARCHIVE / 'center-2567-term2-addendum.pdf'
SHA = '7e2b5a55d92d37fa4921287d3669d5875a79f0c5348476f79cbac334cc25d434'
MAIN_URL = 'https://ram.ru.ac.th/media/studyplans/pdfs/2026/studyplans/pdfs/2567/07.pdf'
assert hashlib.sha256(PDF.read_bytes()).hexdigest() == SHA
addendum = fitz.open(PDF)
next_year = fitz.open(ARCHIVE / 'center-2568-3.pdf')
bundle = json.loads((ROOT / 'server/data/curricula/education.json').read_text())
programmes = {p['id']: p for p in bundle['programmes']}
common_67 = next(v for v in programmes['central-education-early-childhood']['cohortVariants'] if v['cohort']['entryFrom'] == 2567)['globalRuleOverrides']

def source(pages, note=''):
    return {'url': URL, 'pages': pages, 'note': f'Official term-2/2567 admission addendum; PDF pages. SHA-256 {SHA}. ' + note}

def flat_codes(nodes):
    return set().union(*(set(n.get('codes', [])) | flat_codes(n.get('children', [])) for n in nodes)) if nodes else set()

variants, evidence = [], []
for pid, page_map, chapter in [
    ('central-education-health-physical', {15:17,75:18,76:19,77:20,78:21,79:22}, list(range(18,23))),
    ('central-education-industrial-agriculture', {22:23,23:24,97:25,98:26,99:27,100:28}, list(range(25,29))),
]:
    v = copy.deepcopy(next(v for v in programmes[pid]['cohortVariants'] if v['cohort']['entryFrom'] == 2568))
    v['cohort'] = {'entryFrom':2567, 'entryFromTerm':'2', 'entryTo':2567, 'curriculumYear':2567,
        'note':'Verified from the official term-2/2567 admission addendum (pages 4 and 16). These two programmes open for admission in term 2/2567; entry term 1 is not inferred or enabled. The published full requirements and plans match the subsequent 2568 curriculum.'}
    v['globalRuleOverrides'] = copy.deepcopy(common_67)
    def rewrite(obj):
        if isinstance(obj, list):
            for x in obj: rewrite(x)
        elif isinstance(obj, dict):
            if 'source' in obj:
                old = obj['source']; pages = old.get('pages', [])
                if pages == [2,3]:
                    obj['source'] = {'url':MAIN_URL,'pages':[2,3], 'note':'General B.Ed. aptitude/admission requirements in the official main 2567 faculty handbook; the term-2 addendum adds programmes, not an exemption.'}
                else:
                    mapped = sorted(set(page_map[p] for p in pages if p in page_map))
                    if not mapped: raise ValueError((pid,old))
                    obj['source'] = source(mapped)
            for key, val in list(obj.items()):
                if key != 'source': rewrite(val)
    rewrite(v['tracks'])
    if pid.endswith('health-physical'):
        health = next(n for n in v['tracks'][0]['requirements'] if n['id']=='health-required')
        health['source'] = source([20], 'All eleven required health courses, including HED3505, are explicitly listed and total 33 credits. The later 2568 row omission does not apply to this addendum.')
    v['sources'] = [source([4,16]+sorted(set(page_map.values())), 'The scope is admission from term 2/2567.'),
        {'url':MAIN_URL,'pages':[2,3], 'note':'General B.Ed. aptitude/admission requirements.'}]
    add_codes = set(re.findall(r'\b[A-Z]{3}\d{4}\b', '\n'.join(addendum[p-1].get_text() for p in chapter)))
    model_codes = flat_codes(v['tracks'][0]['requirements'])
    assert add_codes == model_codes, (pid, add_codes-model_codes, model_codes-add_codes)
    old_chapter = [p for p in page_map if page_map[p] in chapter]
    next_codes = set(re.findall(r'\b[A-Z]{3}\d{4}\b', '\n'.join(next_year[p-1].get_text() for p in old_chapter)))
    expected_extra = {'HED3505'} if pid.endswith('health-physical') else set()
    assert add_codes-next_codes == expected_extra and not next_codes-add_codes
    variants.append(v)
    evidence.append({'programmeId':pid,'cohort':v['cohort'],'totalCredits':v['totalCredits'],
        'publishedRequirementPages':chapter,'publishedPlanPages':[17] if pid.endswith('health-physical') else [23,24],
        'uniquePublishedCourseCodes':len(add_codes),'allPublishedCodesExactlyMatchDefinition':True,
        'differenceFrom2568':'HED3505 is explicitly present in the 2567 required list; 2568 omits its row but includes it in the recommended plan. All requirements/quotas/course credits are otherwise identical.' if expected_extra else 'All degree requirements, course codes, credits, pools and plan placements are identical; only wording/typesetting corrections differ.',
        'visualChecks':'Addendum pages 16,20,26–28 visually inspected: admission scope, explicit health required course, Industrial professional/major rows, elective footnote. Corequisite HED3701/HED3702 preserved.',
        'source':source([4,16]+sorted(set(page_map.values()))),
        'mainHandbookAdmissionEvidence': {
            'url':MAIN_URL, 'pdfPage':25, 'printedPage':252,
            'sha256':'465a14a9b88896f575bc0c7e84047db62d8f9846dbd1d6882cd773936cfac229',
            'visuallyVerified':True,
            'finding':'The main 2567 admission handbook explicitly marks both programmes as not open in 2567. This is affirmative intake evidence, not a conclusion drawn from an absent chapter. The subsequent official term-2/2567 addendum reopens them under the revised 2567 curricula.',
            'decision':'Do not apply the older 2562 curriculum to a new term-1/2567 entrant. No official term-1 admission exception has been established.',
            'text_th':'สาขาวิชาสุขศึกษาและพลศึกษา (ไม่เปิดปี 2567)' if pid.endswith('health-physical') else 'สาขาวิชาเทคโนโลยีอุตสาหกรรมและเกษตรศึกษา (ไม่เปิดปี 2567)',
        },
        'earlierEntrants': {'entryYears':[2565,2566], 'curriculumYear':2562,
            'totalCredits':160 if pid.endswith('health-physical') else 157, 'alreadyEnabled':True,
            'note':'Students admitted in 2565/2566 keep their complete original requirements; the 2567 intake closure does not remove their curriculum support.'}})
(ROOT/'docs/research/education-term2-2567-variants.json').write_text(json.dumps(variants,ensure_ascii=False,indent=2)+'\n')
(ROOT/'docs/research/education-term2-2567-evidence.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n')
print('Wrote 2 verified term-2/2567 variants; all published course codes match.')
