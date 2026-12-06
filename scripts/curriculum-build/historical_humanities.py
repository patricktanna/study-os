"""Apply source-audited cohort differences after current curriculum fixes are built.

The annual handbooks are evidence, not an instruction to reuse today's pools for
all entrants. Full variants preserve the current planner's rules and display fixes
while replacing only audited historical requirement pools and minor definitions.
"""
import copy
import json
from pathlib import Path


def requirements(nodes):
    for node in nodes:
        yield node
        yield from requirements(node.get('children', []))
        for option in node.get('options', []):
            yield from requirements(option['requirements'])


def apply_historical_humanities(bundle, extra_programmes=None):
    evidence = json.loads((Path(__file__).resolve().parents[2] / 'docs/research/humanities-cohort-audit-2026-12-06.json').read_text())
    existing_courses = {course['code'] for course in bundle['courses']}
    bundle['courses'].extend(copy.deepcopy(course) for course in evidence.get('historicalCourses', []) if course['code'] not in existing_courses)
    minors = {minor['id']: minor for minor in bundle['minors']}
    for minor_id, specs in evidence.get('minorVariants', {}).items():
        minor = minors[minor_id]
        minor.pop('cohortVariants', None)
        variants = []
        for spec in specs:
            definition = copy.deepcopy(minor)
            for patch in spec['patches']:
                for requirement in requirements(definition['requirements']):
                    if patch.get('requirementId') and requirement['id'] != patch['requirementId']:
                        continue
                    if 'removeCodes' in patch and 'codes' in requirement:
                        requirement['codes'] = [code for code in requirement['codes'] if code not in patch['removeCodes']]
                    requirement.update(copy.deepcopy(patch.get('set', {})))
                    requirement['source'] = copy.deepcopy(spec['source'])
                if not patch.get('requirementId') and 'codes' in definition.get('topUp', {}):
                    definition['topUp']['codes'] = [code for code in definition['topUp']['codes'] if code not in patch.get('removeCodes', [])]
            definition['source'] = copy.deepcopy(spec['source'])
            variants.append({'cohort': spec['cohort'], 'definition': definition})
        minor['cohortVariants'] = variants
    for programme in bundle['programmes'] + (extra_programmes or []):
        config = evidence['programmes'].get(programme['id'])
        if not config:
            continue
        programme.pop('cohortVariants', None)
        if config.get('baseCohort'):
            programme['cohort'].update(config['baseCohort'])
        for source in config['sources']:
            if not any(existing['url'] == source['url'] for existing in programme['sources']):
                programme['sources'].append(copy.deepcopy(source))
        variants = []
        for spec in config.get('variants', []):
            variant = copy.deepcopy(programme)
            variant['cohort'] = {**programme['cohort'], **spec['cohort'], 'note': spec['note']}
            variant['sources'] = copy.deepcopy(spec['sources'])
            for patch in spec.get('patches', []):
                matched = 0
                for track in variant['tracks']:
                    if patch.get('track') and patch['track'] != track['id']:
                        continue
                    for requirement in requirements(track['requirements']):
                        if requirement['id'] != patch['requirementId']:
                            continue
                        matched += 1
                        if 'removeCodes' in patch:
                            for leaf in requirements([requirement]):
                                if 'codes' in leaf:
                                    leaf['codes'] = [code for code in leaf['codes'] if code not in patch['removeCodes']]
                                    leaf['source'] = copy.deepcopy(patch['source'])
                        requirement.update(copy.deepcopy(patch.get('set', {})))
                        for key in patch.get('delete', []):
                            requirement.pop(key, None)
                        requirement['source'] = copy.deepcopy(patch['source'])
                if not matched:
                    raise ValueError(f"Unmatched historical requirement: {programme['id']} / {patch}")
            overrides = []
            for patch in spec.get('minorPatches', []):
                minor = copy.deepcopy(minors[patch['id']])
                for requirement in requirements(minor['requirements']):
                    if 'codes' in requirement:
                        requirement['codes'] = [code for code in requirement['codes'] if code not in patch['removeCodes']]
                        requirement['source'] = copy.deepcopy(patch['source'])
                if 'codes' in minor.get('topUp', {}):
                    minor['topUp']['codes'] = [code for code in minor['topUp']['codes'] if code not in patch['removeCodes']]
                minor['source'] = copy.deepcopy(patch['source'])
                overrides.append(minor)
            if overrides:
                variant['minorOverrides'] = overrides
            variants.append(variant)
        if variants:
            programme['cohortVariants'] = variants
