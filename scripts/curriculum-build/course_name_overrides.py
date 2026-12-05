"""Apply approved Thai display names without changing any other course metadata."""
import json
from pathlib import Path

AUDIT = Path(__file__).resolve().parents[2] / 'docs/research/course-name-audit-2026-12-05.json'


def apply_verified_thai_names(courses):
    for row in json.loads(AUDIT.read_text())['courses']:
        if row['apply'] and row['code'] in courses:
            courses[row['code']]['name_th'] = row['canonical_name_th']
