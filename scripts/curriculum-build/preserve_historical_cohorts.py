"""Keep separately audited historical imports when regenerating current faculty data."""
import copy
import json


def preserve_historical_cohorts(bundle, output):
    if not output.exists():
        return bundle
    previous = json.loads(output.read_text())
    history = {p['id']: p['cohortVariants'] for p in previous.get('programmes', []) if p.get('cohortVariants')}
    for programme in bundle.get('programmes', []):
        if programme['id'] in history:
            programme['cohortVariants'] = copy.deepcopy(history[programme['id']])
    codes = {c['code'] for c in bundle.get('courses', [])}
    historical_courses = [c for c in previous.get('courses', []) if c.get('catalogueOnly') and c['code'] not in codes]
    if historical_courses:
        bundle.setdefault('courses', []).extend(copy.deepcopy(historical_courses))
    return bundle
