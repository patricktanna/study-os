"""Descriptive labels for existing requirements; never changes course pools or credit rules."""
LABELS = {
    'hum-english': {
        'core': ('วิชาแกนภาษาอังกฤษ', 'English core'),
        'skills': ('วิชาบังคับทักษะภาษาอังกฤษ', 'Required English skills'),
        'linguistics-fixed': ('วิชาบังคับภาษาศาสตร์', 'Required linguistics'),
        'linguistics-choice': ('วิชาเลือกภาษาศาสตร์', 'Linguistics choices'),
        'literature-fixed': ('วิชาบังคับวรรณคดี', 'Required literature'),
        'literature-choice': ('วิชาเลือกวรรณคดี', 'Literature choices'),
        'translation-choice': ('วิชาเลือกการแปล', 'Translation choices'),
    },
    'hum-western-languages': {
        'western-core': ('วิชาแกนภาษาตะวันตก', 'Western languages core'),
        'major-required': ('วิชาบังคับ{track}', 'Required {track_en}'),
        'required-choice': ('วิชาบังคับเลือก{track}', 'Required {track_en} choices'),
        'major-elective-upper': ('วิชาเลือก{track}ระดับ 3000 ขึ้นไป', 'Upper-level {track_en} electives'),
        'major-elective-other': ('วิชาเลือก{track}เพิ่มเติม', 'Additional {track_en} electives'),
        'major-elective': ('วิชาเลือก{track}', '{track_en} electives'),
    },
    'hum-philosophy': {
        'ph-life': ('วิชาบังคับเลือกด้านชีวิตและวัฒนธรรม', 'Required life and culture choices'),
        'ph-reason': ('วิชาบังคับเลือกด้านปรัชญาและเหตุผล', 'Required philosophy and reasoning choices'),
        'ph-buddhist-choice': ('วิชาบังคับเลือกพุทธศาสน์ศึกษา', 'Required Buddhist Studies choices'),
        'ph-upper': ('วิชาเลือก{track}ระดับ 3000–4909', 'Upper-level {track_en} electives'),
        'ph-other': ('วิชาเลือก{track}เพิ่มเติม', 'Additional {track_en} electives'),
    },
    'hum-chinese': {
        **{f'chinese-{level}': (f'วิชาเลือกภาษาจีนระดับ {level}000', f'Chinese level {level}000 electives') for level in (2, 3, 4)},
    },
    'hum-history-tourism': {
        'major-required': ('วิชาบังคับประวัติศาสตร์เพื่อการท่องเที่ยว', 'Required history for tourism'),
        **{f'tourism-{code}': (f'วิชาบังคับ{th}เพื่อการท่องเที่ยว', f'Required {en} for tourism')
           for code, th, en in [('english', 'ภาษาอังกฤษ', 'English'), ('french', 'ภาษาฝรั่งเศส', 'French'),
                               ('german', 'ภาษาเยอรมัน', 'German'), ('russian', 'ภาษารัสเซีย', 'Russian'),
                               ('chinese', 'ภาษาจีน', 'Chinese')]},
    },
    'hum-oriental-languages-cultures': {
        'olc-general': ('วิชาบังคับเลือกด้านความรู้ทั่วไป', 'Required general knowledge choices'),
        'olc-social': ('วิชาบังคับเลือกด้านสังคมศาสตร์และประวัติศาสตร์', 'Required social sciences and history choices'),
        'olc-culture': ('วิชาบังคับเลือกด้านภาษาและวัฒนธรรม', 'Required language and culture choices'),
        'language-advanced': ('วิชาเลือก{track}ขั้นสูง', 'Advanced {track_en} electives'),
        'major-elective': ('วิชาเลือก{track}', '{track_en} electives'),
    },
    'political-science': {
        'core': ('วิชาแกนรัฐศาสตร์', 'Political Science core'),
        'major-required': ('วิชาบังคับ{track}', 'Required {track_en}'),
    },
    'economics': {
        'core': ('วิชาพื้นฐานวิชาชีพเศรษฐศาสตร์', 'Economics professional foundations'),
        'specialisation-required': ('วิชาบังคับ{track}', 'Required {track_en}'),
    },
    'mass-communication': {
        'major-elective': ('วิชาเอกเลือกสื่อสารมวลชน', 'Mass Communication major electives'),
        'capstone-regular': ('วิชาเอกเลือกเพิ่มเติม 9 หน่วยกิต', 'Additional 9-credit major electives'),
    },
}
MINOR_LABELS = {
    'hum-minor-english': {
        'english-speaking': ('วิชาเลือกทักษะการพูดหรือการเขียนภาษาอังกฤษ', 'English speaking or writing choices'),
        'english-foundation': ('วิชาเลือกพื้นฐานวรรณคดี ภาษาศาสตร์ หรือการแปล', 'Literature, linguistics or translation foundations'),
    },
}


def apply_display_labels(bundle):
    for minor in bundle.get('minors', []):
        for requirement in minor['requirements']:
            label = MINOR_LABELS.get(minor['id'], {}).get(requirement['id'])
            if label:
                requirement['name_th'], requirement['name_en'] = label
    for programme in bundle['programmes']:
        if programme['facultyId'] == 'fac-eco':
            programme['facultyName_th'] = 'คณะเศรษฐศาสตร์'
        labels = LABELS.get(programme['id'], {})
        for track in programme['tracks']:
            def visit(requirements):
                for requirement in requirements:
                    if requirement['id'] in labels:
                        th, en = labels[requirement['id']]
                        values = {'track': track['name_th'], 'track_en': track['name_en']}
                        requirement['name_th'] = th.format(**values)
                        requirement['name_en'] = en.format(**values)
                    visit(requirement.get('children', []))
                    for option in requirement.get('options', []):
                        visit(option['requirements'])
            visit(track['requirements'])


if __name__ == '__main__':
    import json
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    sql = ['-- Presentation-only corrections from the 2569 programme audit.',
           "UPDATE faculties SET name_th='คณะเศรษฐศาสตร์' WHERE id='fac-eco';"]
    quote = lambda value: "'" + value.replace("'", "''") + "'"
    for filename in ('humanities-other.json', 'remaining-humanities-economics.json'):
        path = root / 'server/data/curricula' / filename
        bundle = json.loads(path.read_text())
        apply_display_labels(bundle)
        for new in bundle['programmes']:
            changes = []
            def collect(node, path='$'):
                if isinstance(node, dict):
                    if 'category' in node and node.get('id') in LABELS.get(new['id'], {}):
                        for field in ('name_th', 'name_en'):
                            changes.extend([quote(path + '.' + field), quote(node[field])])
                    for key, value in node.items():
                        collect(value, path + '.' + key)
                elif isinstance(node, list):
                    for index, value in enumerate(node):
                        collect(value, f'{path}[{index}]')
            collect(new)
            if new['facultyId'] == 'fac-eco':
                changes.extend([quote('$.facultyName_th'), quote(new['facultyName_th'])])
            if changes:
                sql.append('UPDATE curriculum_programs SET definition_json=json_set(definition_json,' + ','.join(changes) + ') WHERE program_id=' + quote(new['id']) + ';')
        for minor in bundle.get('minors', []):
            changes = []
            for index, requirement in enumerate(minor['requirements']):
                if requirement['id'] in MINOR_LABELS.get(minor['id'], {}):
                    for field in ('name_th', 'name_en'):
                        changes.extend([quote(f'$.requirements[{index}].{field}'), quote(requirement[field])])
            if changes:
                sql.append('UPDATE curriculum_minors SET definition_json=json_set(definition_json,' + ','.join(changes) + ') WHERE id=' + quote(minor['id']) + ';')
        path.write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + '\n')
    (root / 'server/migrations/075_curriculum_display_labels.sql').write_text('\n'.join(sql) + '\n')
