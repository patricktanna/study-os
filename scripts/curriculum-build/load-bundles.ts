/** Public source records with chronological additive corrections, matching the migrations. */
import { readFileSync, readdirSync } from 'node:fs';
import type { CurriculumBundle, CourseDefinition, CourseRule } from '../../server/src/curriculum/types.js';
export function loadCurriculumSources() {
  const dir = new URL('../../server/data/curricula/', import.meta.url);
  const bundles = readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'catalogue.json').sort((a,b) => Number(a.startsWith('remaining-'))-Number(b.startsWith('remaining-')) || a.localeCompare(b))
    .map(f => JSON.parse(readFileSync(new URL(f,dir),'utf8')) as CurriculumBundle & { globalRuleReplacements?: CourseRule[] });
  const programmes = bundles.flatMap(b => b.programmes);
  const courseMap = new Map<string,CourseDefinition>(JSON.parse(readFileSync(new URL('catalogue.json',dir),'utf8')).courses.map((c:CourseDefinition) => [c.code,c]));
  for (const b of bundles) for (const c of b.courses) courseMap.set(c.code,c);
  const replacements = new Map(bundles.flatMap(b => b.globalRuleReplacements ?? []).map(r => [r.code,r]));
  const globalRules = [...bundles.flatMap(b => b.globalRules ?? []).filter(r => !replacements.has(r.code)), ...replacements.values()];
  const minors = bundles.flatMap(b => b.minors ?? []).map(m => ({...m,rules:m.rules?.map(r => replacements.get(r.code) ?? r)}));
  return { bundles, programmes, courses:[...courseMap.values()], courseMap, globalRules, minors };
}
