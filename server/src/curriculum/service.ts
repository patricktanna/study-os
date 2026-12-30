import type { DB } from '../db.js';
import type { Campus, CourseDefinition, CourseRule, CurriculumProgram, CurriculumTrack, MinorDefinition, Requirement, RuleExpression } from './types.js';
import { buildCurriculumTrail, checkEligibility, type CurriculumInput, type RuleContext } from './engine.js';
import { allocate, resolveRequirements, allowedCodes, ruleAppliesToRequirements } from './requirements.js';
import { nextTerm, parseTerm, termIndex, CREDIT_LIMITS } from '../trail.js';
import { readTermLimits } from '../termLimits.js';
import { readTermPlans } from '../termPlans.js';
import { conflictCodesFor, findEquivalentInSet } from '../courseEquivalencies.js';
import { loadPublishedTerms, type PublishedTermRecord } from '../termSchedule.js';

type Profile = { university_id?: string|null; program_id: string; entry_year: string|null; entry_term?: string|null; curriculum_track: string|null; curriculum_selections: string; curriculum_approvals: string; curriculum_preferences: string; trail_target: string|null; trail_summers: number; trail_max: number|null; trail_term_limits: string; trail_term_plans?: string };
const hasSchema = (db: DB) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='curriculum_programs'").get();
const hasStructuresTable = (db: DB) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='program_structures'").get();
const hasExemptionTable = (db: DB) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='credit_exemptions'").get();

export type ProgramStructure = {
  totalCredits: number;
  coursePrefix?: string;
  separateSchedule?: boolean;
  revisionNote?: { th: string; en: string };
  scheduleNote?: { th: string; en: string };
  examNote?: { th: string; en: string };
  graduationConditions?: { th: string; en: string }[];
  categories: {
    id: string;
    name_th: string;
    name_en: string;
    credits: number;
    subgroups?: { name_th: string; name_en: string; credits: number }[];
  }[];
  contactNote?: { th: string; en: string };
  sources?: { url: string; pages: number[]; note?: string }[];
};

export function programStructure(db: DB, programId: string): ProgramStructure | null {
  if (!hasStructuresTable(db)) return null;
  const row = db.prepare("SELECT structure_json FROM program_structures WHERE program_id = ?").get(programId) as { structure_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.structure_json) as ProgramStructure;
  } catch {
    return null;
  }
}
export function usesSeparateSchedule(db: DB, userId: string): boolean {
  if (!hasStructuresTable(db)) return false;
  const profile = db.prepare("SELECT university_id, program_id FROM user_profiles WHERE user_id = ?").get(userId) as { university_id: string | null; program_id: string | null } | undefined;
  if (!profile?.program_id || (profile.university_id && profile.university_id !== 'ru')) return false;
  return Boolean(programStructure(db, profile.program_id)?.separateSchedule);
}
const CLOSED_REGISTRATION_FACULTIES = new Set(['fac-eng', 'fac-nurs', 'fac-iis', 'fac-finearts', 'fac-opto']);
/** True when a Ramkhamhaeng student follows the open-admission registrar calendar (central/regional ม.ร.30), rather than closed-faculty registration. */
export function usesOpenRegistrarCalendar(db: DB, userId: string): boolean {
  const profile = db.prepare(
    `SELECT up.university_id, up.program_id, p.faculty_id
     FROM user_profiles up LEFT JOIN programs p ON p.id = up.program_id
     WHERE up.user_id = ?`,
  ).get(userId) as { university_id: string | null; program_id: string | null; faculty_id: string | null } | undefined;
  if (!profile || (profile.university_id && profile.university_id !== 'ru')) return false;
  if (profile.faculty_id && CLOSED_REGISTRATION_FACULTIES.has(profile.faculty_id)) return false;
  if (profile.program_id && programStructure(db, profile.program_id)?.separateSchedule) return false;
  return true;
}
const hasCreditTransfersTable = (db: DB) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='credit_transfers'").get();
function passedCourseCodes(db: DB, userId: string): string[] {
  const sql = hasCreditTransfersTable(db)
    ? "SELECT course_code FROM passed_courses WHERE user_id=? UNION SELECT course_code FROM enrollments WHERE user_id=? AND status='PASSED' UNION SELECT course_code FROM credit_transfers WHERE user_id=?"
    : "SELECT course_code FROM passed_courses WHERE user_id=? UNION SELECT course_code FROM enrollments WHERE user_id=? AND status='PASSED'";
  const rows = hasCreditTransfersTable(db)
    ? (db.prepare(sql).all(userId, userId, userId) as { course_code: string }[])
    : (db.prepare(sql).all(userId, userId) as { course_code: string }[]);
  return rows.map(r => r.course_code);
}
export function creditExemptionsByCategory(db: DB, userId: string): Record<string, number> {
  if (!hasExemptionTable(db)) return {};
  const rows = db.prepare("SELECT category, SUM(credits) AS credits FROM credit_exemptions WHERE user_id = ? GROUP BY category").all(userId) as { category: string; credits: number }[];
  return Object.fromEntries(rows.filter(r => r.credits > 0).map(r => [r.category, r.credits]));
}
/** A programme present in `programs` (so students can choose it) without verified degree rules yet (e.g. Psychology pending faculty clarification). */
export function isPendingVerificationProgramme(db: DB, programId: string | null | undefined): boolean {
  if (!programId) return false;
  if (programmeDefinition(db, programId)) return false;
  const exists = !!db.prepare("SELECT 1 FROM programs WHERE id = ?").get(programId);
  if (!exists) return false;
  const hasLegacy = !!db.prepare("SELECT 1 FROM program_credit_requirements WHERE program_id = ? LIMIT 1").get(programId);
  return !hasLegacy;
}
export function campusOf(db: DB,userId:string):Campus {
  if(!hasSchema(db))return 'central';
  const p=db.prepare('SELECT p.campus FROM user_profiles u JOIN programs p ON p.id=u.program_id WHERE u.user_id=?').get(userId) as {campus:Campus}|undefined;
  return p?.campus??'central';
}
const TRAIL_CACHE_MAX = 4096;
const RESOLVED_CACHE_MAX = 512;
const CATALOGUE_CACHE_MAX = 256;
export type CachedCatalogue = {
  groups: { id: string; name_th: string; name_en: string; category: string }[];
  courses: (CourseDefinition & {
    category: string;
    choose_group: null;
    group_id: string;
    group_name_th: string;
    group_name_en: string;
    curriculum_groups: { id: string; name_th: string; name_en: string; category: string }[];
  })[];
};
type CatalogueCache = {
  programmes: Map<string, CurriculumProgram | null>;
  minors: MinorDefinition[] | null;
  baseCourses: (CourseDefinition & { catalogue_only: number })[] | null;
  globalRules: { id: string; rule: CourseRule }[] | null;
  programmeCourses: Map<string, { courseRows: CourseDefinition[]; courses: Map<string, CourseDefinition> }>;
  programmeMinors: Map<string, MinorDefinition[]>;
  tracksWithGlobal: Map<string, CurriculumTrack>;
  resolved: Map<string, ReturnType<typeof resolveRequirements>>;
  history: Partial<Record<Campus, Record<string, string[]>>>;
  published: Map<string, PublishedTermRecord | undefined>;
  publishedTerms: Map<string, Record<string, PublishedTermRecord>>;
  regionalOfferingCodes: string[] | null;
  regionalCodesByTrack: Map<string, string[]>;
  trails: Map<string, ReturnType<typeof buildCurriculumTrail>>;
  catalogues: Map<string, CachedCatalogue>;
};
const dbCatalogueCaches = new WeakMap<DB, CatalogueCache>();
function catalogueCacheFor(db: DB): CatalogueCache | null {
  if (db.name === ':memory:') return null;
  let c = dbCatalogueCaches.get(db);
  if (!c) {
    c = {
      programmes: new Map(),
      minors: null,
      baseCourses: null,
      globalRules: null,
      programmeCourses: new Map(),
      programmeMinors: new Map(),
      tracksWithGlobal: new Map(),
      resolved: new Map(),
      history: {},
      published: new Map(),
      publishedTerms: new Map(),
      regionalOfferingCodes: null,
      regionalCodesByTrack: new Map(),
      trails: new Map(),
      catalogues: new Map(),
    };
    dbCatalogueCaches.set(db, c);
  }
  return c;
}
function stableSelectionsKey(selections: Record<string, string>): string {
  const keys = Object.keys(selections);
  if (!keys.length) return '';
  keys.sort();
  return keys.map(k => `${k}=${selections[k]}`).join('&');
}
export function clearCurriculumCache(db: DB): void {
  dbCatalogueCaches.delete(db);
}
export function regionalOfferedCodes(db: DB): string[] {
  const cache = catalogueCacheFor(db);
  if (cache?.regionalOfferingCodes) return cache.regionalOfferingCodes;
  const rows = (db.prepare('SELECT DISTINCT course_code FROM regional_term_offerings').all() as { course_code: string }[]).map(r => r.course_code);
  if (cache) cache.regionalOfferingCodes = rows;
  return rows;
}
export function cachedCurriculumCatalogue(db: DB, key: string, compute: () => CachedCatalogue): CachedCatalogue {
  const cache = catalogueCacheFor(db);
  if (!cache) return compute();
  const hit = cache.catalogues.get(key);
  if (hit) {
    cache.catalogues.delete(key);
    cache.catalogues.set(key, hit);
    return hit;
  }
  const built = compute();
  if (cache.catalogues.size >= CATALOGUE_CACHE_MAX) {
    const oldest = cache.catalogues.keys().next().value;
    if (oldest !== undefined) cache.catalogues.delete(oldest);
  }
  cache.catalogues.set(key, built);
  return built;
}
export function buildCurriculumTrailCached(db: DB, input: CurriculumInput): ReturnType<typeof buildCurriculumTrail> {
  const cache = catalogueCacheFor(db);
  if (!cache) return buildCurriculumTrail(input);
  const key = JSON.stringify({
    p: input.programme.id,
    cf: input.programme.cohort.entryFrom,
    ct: input.programme.cohort.entryTo ?? null,
    t: input.track.id,
    s: input.selections,
    a: input.approvals,
    pr: input.preferences,
    ey: input.entryYear ?? null,
    pa: input.passed,
    cu: input.current,
    re: input.registered,
    cur: input.currentTerm,
    ft: input.firstTerm,
    su: input.summers,
    mx: input.maxPerTerm,
    tl: input.termLimits ?? null,
    tp: input.termPlans ?? null,
    ex: input.exemptions ?? null,
  });
  const hit = cache.trails.get(key);
  if (hit) {
    // Refresh LRU order. `targetTerm` only affects `target` and `achievable`.
    cache.trails.delete(key);
    cache.trails.set(key, hit);
    return {
      ...hit,
      target: input.targetTerm,
      achievable: !!hit.finishTerm && termIndex(hit.finishTerm) <= termIndex(input.targetTerm),
    };
  }
  const built = buildCurriculumTrail(input);
  if (cache.trails.size >= TRAIL_CACHE_MAX) {
    const oldest = cache.trails.keys().next().value;
    if (oldest !== undefined) cache.trails.delete(oldest);
  }
  cache.trails.set(key, built);
  return built;
}

export function programmeDefinition(db:DB,id:string,entryYear?:number|null,entryTerm?:string|null):CurriculumProgram|null {
  if(!hasSchema(db))return null;
  const cache = catalogueCacheFor(db);
  let programme: CurriculumProgram | null;
  if (cache && cache.programmes.has(id)) {
    programme = cache.programmes.get(id)!;
  } else {
    const r=db.prepare('SELECT definition_json FROM curriculum_programs WHERE program_id=?').get(id) as {definition_json:string}|undefined;
    programme = r ? JSON.parse(r.definition_json) as CurriculumProgram : null;
    cache?.programmes.set(id, programme);
  }
  if(!programme)return null;
  // A newer handbook is not a substitute for the student's original degree rules.
  return entryYear == null ? programme : programme.cohortVariants?.find(variant=>supportsCohort(variant,entryYear,entryTerm))??programme;
}
type CurriculumProfile = { program_id: string|null; university_id?: string|null; entry_year: string|null; entry_term?: string|null };
export const profileEntryYear = (profile: Pick<CurriculumProfile,'entry_year'>) => {
  if (!profile.entry_year) return null;
  const year = Number(profile.entry_year);
  return Number.isFinite(year) ? (year < 100 ? year + 2500 : year < 2100 ? year + 543 : year) : null;
};
const termOrder = (term?:string|null) => term === 'S' ? 3 : term === '2' ? 2 : 1;
const supportsCohort = ({cohort}: Pick<CurriculumProgram,'cohort'>, year: number|null, term?:string|null) => year !== null
  && year >= cohort.entryFrom && (cohort.entryTo === undefined || year <= cohort.entryTo)
  && (year !== cohort.entryFrom || termOrder(term) >= termOrder(cohort.entryFromTerm))
  && (year !== cohort.entryTo || termOrder(term) <= termOrder(cohort.entryToTerm ?? 'S'));
function programmeMinors(db: DB, programme: CurriculumProgram, entryYear: number | null, cache: CatalogueCache | null): MinorDefinition[] {
  const cohortKey = `${programme.id}:${programme.cohort.entryFrom}:${programme.cohort.entryTo ?? ''}`;
  const minorsKey = `${cohortKey}:${entryYear ?? ''}`;
  let minors = cache?.programmeMinors.get(minorsKey);
  if (!minors) {
    const minorRegistry = cache?.minors ?? (() => {
      const rows = (db.prepare('SELECT definition_json FROM curriculum_minors ORDER BY id').all() as { definition_json: string }[]).map(r => JSON.parse(r.definition_json) as MinorDefinition);
      if (cache) cache.minors = rows;
      return rows;
    })();
    const versionedMinors = minorRegistry.map(minor => minor.cohortVariants?.find(variant => supportsCohort(variant, entryYear))?.definition ?? minor);
    minors = [...new Map([...versionedMinors, ...(programme.minorOverrides ?? [])].map(minor => [minor.id, minor])).values()];
    cache?.programmeMinors.set(minorsKey, minors);
  }
  return minors;
}
function selectedMinorsFor(programme: CurriculumProgram, track: CurriculumTrack | null, selections: Record<string, string>, minors: MinorDefinition[]): MinorDefinition[] {
  if (!track) return [];
  const chosen: MinorDefinition[] = [];
  const byId = new Map(minors.map(m => [m.id, m]));
  const visit = (r: Requirement): void => {
    if (r.kind === 'all') {
      for (const child of r.children ?? []) visit(child);
      return;
    }
    if (r.kind === 'select') {
      const selected = r.options?.find(o => o.id === selections[r.id]);
      if (selected) selected.requirements.forEach(visit);
      return;
    }
    if (r.kind === 'minor') {
      const id = selections[r.id];
      const m = id ? byId.get(id) : undefined;
      if (
        m
        && m.campuses.includes(programme.campus)
        && (!r.allowedMinorIds || r.allowedMinorIds.includes(m.id))
        && !r.excludedMinorIds?.includes(m.id)
        && !m.excludedProgramIds?.includes(programme.id)
        && (!m.allowedFacultyIds || m.allowedFacultyIds.includes(programme.facultyId))
        && !m.excludedFacultyIds?.includes(programme.facultyId)
      ) {
        chosen.push(m);
      }
    }
  };
  track.requirements.forEach(visit);
  return chosen;
}
export function courseOverridesForUser(db:DB,userId:string):Map<string,CourseDefinition> {
  if(!hasSchema(db))return new Map();
  const profile=db.prepare('SELECT university_id,program_id,entry_year,entry_term,curriculum_track,curriculum_selections FROM user_profiles WHERE user_id=?').get(userId) as (CurriculumProfile & {curriculum_track:string|null;curriculum_selections:string})|undefined;
  if(!profile?.program_id||(profile.university_id&&profile.university_id!=='ru'))return new Map();
  const year=profileEntryYear(profile),programme=programmeDefinition(db,profile.program_id,year,profile.entry_term);
  if(!programme||!supportsCohort(programme,year,profile.entry_term))return new Map();
  const overrides=new Map(programme.courseOverrides?.map(course=>[course.code,course])??[]);
  const track=programme.tracks.find(t=>t.id===profile.curriculum_track)??(programme.tracks.length===1?programme.tracks[0]:null);
  if(track){
    const selections=JSON.parse(profile.curriculum_selections||'{}') as Record<string,string>;
    const minors=programmeMinors(db,programme,year,catalogueCacheFor(db));
    for(const minor of selectedMinorsFor(programme,track,selections,minors)){
      for(const course of minor.courseOverrides??[])overrides.set(course.code,course);
    }
  }
  return overrides;
}
export function curriculumSupport(db: DB, profile: CurriculumProfile) {
  const entryYear = profileEntryYear(profile);
  if (profile.university_id && profile.university_id !== 'ru') return { status: 'not_applicable' as const, entryYear };
  const programme = profile.program_id ? programmeDefinition(db, profile.program_id, entryYear, profile.entry_term) : null;
  if (!programme) {
    if (isPendingVerificationProgramme(db, profile.program_id)) {
      return { status: 'unsupported_cohort' as const, entryYear, entryFrom: null, entryTo: null, verificationPending: true as const };
    }
    return { status: 'unversioned' as const, entryYear };
  }
  return { status: supportsCohort(programme, entryYear, profile.entry_term) ? 'verified' as const : 'unsupported_cohort' as const,
    entryYear, entryFrom: programme.cohort.entryFrom, entryTo: programme.cohort.entryTo ?? null,
    ...(programme.cohort.entryFromTerm ? {entryFromTerm:programme.cohort.entryFromTerm} : {}) };
}
export function curriculumState(db:DB,userId:string,previewProgrammeId?:string) {
  if(!hasSchema(db))return null;
  const stored=db.prepare('SELECT * FROM user_profiles WHERE user_id=?').get(userId) as Profile|undefined;
  const preview=previewProgrammeId&&previewProgrammeId!==stored?.program_id?programmeDefinition(db,previewProgrammeId):null;
  // An explicit catalogue preview must not inherit another degree's track or minor.
  const profile=preview?{...stored,university_id:'ru',program_id:preview.id,entry_year:String(preview.cohort.entryFrom),entry_term:preview.cohort.entryFromTerm??'1',curriculum_track:null,curriculum_selections:'{}',curriculum_approvals:'[]',curriculum_preferences:'[]'} as Profile:stored;
  if(!profile?.program_id||(profile.university_id&&profile.university_id!=='ru'))return null;
  const programme=programmeDefinition(db,profile.program_id,profileEntryYear(profile),profile.entry_term);if(!programme)return null;
  const tracks=programme.tracks;
  const track=tracks.find(t=>t.id===profile.curriculum_track)??(tracks.length===1?tracks[0]:null);
  const cache = catalogueCacheFor(db);
  const entryYear=profileEntryYear(profile);
  const cohortSupported=supportsCohort(programme,entryYear,profile.entry_term);
  const cohortKey=`${programme.id}:${programme.cohort.entryFrom}:${programme.cohort.entryTo??''}`;
  const minors=programmeMinors(db,programme,entryYear,cache);
  const selections=JSON.parse(profile.curriculum_selections||'{}') as Record<string,string>;
  const approvals=JSON.parse(profile.curriculum_approvals||'[]') as string[];
  const preferences=JSON.parse(profile.curriculum_preferences||'[]') as string[];
  const selectedMinorOverrides = cohortSupported
    ? selectedMinorsFor(programme, track, selections, minors).filter(m => m.courseOverrides?.length)
    : [];
  const minorOverrideKey = selectedMinorOverrides.map(m => m.id).sort().join(',');
  const coursesKey=`${cohortKey}:${cohortSupported?1:0}:${minorOverrideKey}`;
  let cachedCourses=cache?.programmeCourses.get(coursesKey);
  if(!cachedCourses){
    const courseOverrides=new Map(cohortSupported?programme.courseOverrides?.map(course=>[course.code,course]):[]);
    for (const minor of selectedMinorOverrides) {
      for (const course of minor.courseOverrides ?? []) courseOverrides.set(course.code, course);
    }
    const baseCourses = cache?.baseCourses ?? (() => {
      const rows = db.prepare('SELECT code,name_th,name_en,credits,catalogue_only FROM courses').all() as (CourseDefinition & {catalogue_only:number})[];
      if (cache) cache.baseCourses = rows;
      return rows;
    })();
    const courseRows:CourseDefinition[]=baseCourses
      .map(({catalogue_only,...course})=>({...course,catalogueOnly:catalogue_only===1,...courseOverrides.get(course.code)}));
    const courses=new Map(courseRows.map(c=>[c.code,c]));
    cachedCourses={courseRows,courses};
    cache?.programmeCourses.set(coursesKey,cachedCourses);
  }
  const {courseRows,courses}=cachedCourses;
  let withGlobal: CurriculumTrack | null = null;
  if(track){
    const trackKey=`${cohortKey}:${track.id}`;
    withGlobal=cache?.tracksWithGlobal.get(trackKey)??null;
    if(!withGlobal){
      const globalRules = cache?.globalRules ?? (() => {
        const rows = (db.prepare('SELECT id,definition_json FROM curriculum_global_rules').all() as {id:string;definition_json:string}[]).map(r=>({id:r.id,rule:JSON.parse(r.definition_json) as CourseRule}));
        if (cache) cache.globalRules = rows;
        return rows;
      })();
      const overriddenCodes=new Set(programme.globalRuleOverrides?.map(rule=>rule.code));
      // Current registrar conditions remain binding even when an older handbook differs.
      const applicableRules=[...globalRules.filter(({id,rule})=>id.startsWith('registrar-')||!overriddenCodes.has(rule.code)).map(({rule})=>rule),...(programme.globalRuleOverrides??[])];
      withGlobal={...track,rules:[...track.rules,...applicableRules]};
      cache?.tracksWithGlobal.set(trackKey,withGlobal);
    }
  }
  let resolved: ReturnType<typeof resolveRequirements> | null = null;
  if(withGlobal){
    const resKey=`${cohortKey}:${withGlobal.id}:${entryYear??''}:${cohortSupported?1:0}:${stableSelectionsKey(selections)}`;
    resolved=cache?.resolved.get(resKey)??null;
    if(resolved&&cache){
      cache.resolved.delete(resKey);
      cache.resolved.set(resKey,resolved);
    }else{
      resolved=resolveRequirements(programme,withGlobal,selections,minors,courses);
      if(cache){
        if(cache.resolved.size>=RESOLVED_CACHE_MAX){
          const oldest=cache.resolved.keys().next().value;
          if(oldest!==undefined)cache.resolved.delete(oldest);
        }
        cache.resolved.set(resKey,resolved);
      }
    }
  }
  return {profile,programme,track:withGlobal,minors,courseRows,courses,selections,approvals,preferences,resolved,cohortSupported};
}
export const offeringTable = (campus:Campus) => campus==='regional'?'regional_term_offerings':'term_offerings';
export function curriculumInput(db:DB,userId:string,ignoreChosen=false,precomputedState?:ReturnType<typeof curriculumState>):CurriculumInput|null {
  const state=precomputedState!==undefined?precomputedState:curriculumState(db,userId);if(!state?.track||!state.cohortSupported)return null;
  const {profile,programme,track}=state;
  const currentTerm=(db.prepare("SELECT value FROM settings WHERE key='current_term_id'").get() as {value:string}|undefined)?.value??'2/69';
  const passed=passedCourseCodes(db,userId);
  const current=ignoreChosen?[]:(db.prepare('SELECT DISTINCT course_code FROM plan_items WHERE user_id=? AND term_id=? AND course_code IS NOT NULL').all(userId,currentTerm) as {course_code:string}[]).map(r=>r.course_code).filter(c=>!passed.includes(c));
  const registrationHistory=(db.prepare("SELECT course_code FROM enrollments WHERE user_id=? AND status IN ('ENROLLED','PASSED','FAILED','WITHDRAWN')").all(userId) as {course_code:string}[]).map(r=>r.course_code);
  const registeredPlans=(db.prepare('SELECT course_code,term_id FROM plan_items WHERE user_id=? AND course_code IS NOT NULL').all(userId) as {course_code:string;term_id:string}[]).filter(r=>termIndex(r.term_id)<=termIndex(currentTerm)).map(r=>r.course_code);
  // A passed record is also evidence of registration, including imported history with no enrollment row.
  const registered=[...new Set([...passed,...registrationHistory,...registeredPlans])];
  const table = offeringTable(programme.campus);
  const cache = catalogueCacheFor(db);
  const pubKey = `${programme.campus}:${currentTerm}`;
  const basePublishedTerms = cache && cache.publishedTerms.has(pubKey)
    ? cache.publishedTerms.get(pubKey)!
    : (() => {
        const value = loadPublishedTerms(db, currentTerm, programme.campus, termIndex);
        cache?.publishedTerms.set(pubKey, value);
        return value;
      })();
  const facultyManagedCodes = CLOSED_REGISTRATION_FACULTIES.has(programme.facultyId) && state.resolved
    ? state.resolved.leaves.filter(l => l.category !== 'FREE').flatMap(l => l.codes ?? [])
    : [];
  const allPublishedTerms = facultyManagedCodes.length
    ? Object.fromEntries(
        Object.entries(basePublishedTerms).map(([t, entry]) => [
          t,
          { ...entry, offered: [...new Set([...entry.offered, ...facultyManagedCodes])] },
        ]),
      )
    : basePublishedTerms;
  const published = allPublishedTerms[currentTerm];
  const publishedTerms = Object.fromEntries(
    Object.entries(allPublishedTerms).filter(([t]) => t !== currentTerm),
  );
  const history = cache?.history[programme.campus] ?? (() => {
    const h:Record<string,string[]>={};
    const historySql=programme.campus==='central'
      ? 'SELECT course_code,term_id FROM term_offerings UNION SELECT course_code,term_id FROM course_offering_history'
      : 'SELECT course_code,term_id FROM regional_term_offerings';
    for(const r of db.prepare(historySql).all() as {course_code:string;term_id:string}[])(h[r.course_code]??=[]).push(r.term_id);
    if (cache) cache.history[programme.campus] = h;
    return h;
  })();
  const regionalOfferingCodes = programme.campus==='regional'
    ? (cache?.regionalOfferingCodes ?? (() => {
        const rows = (db.prepare('SELECT DISTINCT course_code FROM regional_term_offerings').all() as {course_code:string}[]).map(r=>r.course_code);
        if (cache) cache.regionalOfferingCodes = rows;
        return rows;
      })())
    : null;
  let defaultTarget=currentTerm;for(let i=0;i<7;i++)defaultTarget=nextTerm(defaultTarget,false);
  const storedMax=profile.trail_max??Math.min(22,Math.ceil(programme.totalCredits/8/3)*3);
  const maxPerTerm=storedMax>=22?22:Math.max(9,Math.floor(storedMax/3)*3);
  const exemptions = creditExemptionsByCategory(db, userId);
  let regionalCodes: string[] | undefined;
  if (programme.campus === 'regional') {
    const regKey = `${programme.id}:${programme.cohort.entryFrom}:${programme.cohort.entryTo ?? ''}:${track.id}`;
    regionalCodes = cache?.regionalCodesByTrack.get(regKey);
    if (!regionalCodes) {
      regionalCodes = [...new Set([...regionalOfferingCodes!, ...track.requirements.flatMap(explicitRegionalCodes)])];
      cache?.regionalCodesByTrack.set(regKey, regionalCodes);
    }
  }
  const termPlans = readTermPlans(profile.trail_term_plans, currentTerm, [...passed, ...current]);
  return {programme,track,courses:state.courseRows,minors:state.minors,selections:state.selections,approvals:state.approvals,preferences:state.preferences,
    entryYear:profileEntryYear(profile),
    ...(Object.keys(exemptions).length ? { exemptions } : {}),
    passed,current,registered,currentTerm,firstTerm:current.length?nextTerm(currentTerm,!!profile.trail_summers):currentTerm,targetTerm:profile.trail_target??defaultTarget,summers:!!profile.trail_summers,maxPerTerm,termLimits:readTermLimits(profile.trail_term_limits,currentTerm),...(Object.keys(termPlans).length ? { termPlans } : {}),published,...(Object.keys(publishedTerms).length ? { publishedTerms } : {}),history,
    ...(regionalCodes ? { regionalCodes } : {})};
}
export function approvalOptions(state:NonNullable<ReturnType<typeof curriculumState>>) {
  if(!state.cohortSupported)return [];
  const all=new Map<string,{id:string;name_th:string;name_en:string}>();
  const rules=(state.resolved?.rules??[]).filter(r=>state.resolved&&ruleAppliesToRequirements(r,state.resolved));
  const walk=(e?:RuleExpression):void=>{if(!e)return;if('approval'in e)all.set(e.approval.id,e.approval);else if('concurrent'in e)walk(e.concurrent);else if('all'in e)e.all.forEach(walk);else if('any'in e)e.any.forEach(walk);else if('atLeast'in e)e.atLeast.of.forEach(walk);};
  // A deliberately selected free-elective branch may carry its own approval gate.
  const relevant=new Set([...(state.resolved?.leaves.filter(r=>r.category!=='FREE'||r.kind==='required').flatMap(r=>allowedCodes(r,state.courses))??[]),...state.preferences,...rules.filter(r=>r.whenRequirement).map(r=>r.code)]);
  const referenced=(e?:RuleExpression):string[]=>!e?[]:'course'in e?[e.course]:'concurrent'in e?referenced(e.concurrent):'all'in e?e.all.flatMap(referenced):'any'in e?e.any.flatMap(referenced):'atLeast'in e?e.atLeast.of.flatMap(referenced):[];
  const byCode=new Map<string,CourseRule[]>();for(const rule of rules){const rs=byCode.get(rule.code)??[];rs.push(rule);byCode.set(rule.code,rs);}
  // Preparatory courses outside the degree can also require a recorded faculty approval.
  const queue=[...relevant];
  for(let i=0;i<queue.length;i++)for(const rule of byCode.get(queue[i])??[]){
    if(rule.consent)all.set(rule.consent.id,rule.consent);walk(rule.prerequisite);walk(rule.corequisite);
    for(const code of [...referenced(rule.prerequisite),...referenced(rule.corequisite)])if(!relevant.has(code)){relevant.add(code);queue.push(code);}
  }
  return [...all.values()];
}
export function curriculumProgress(db:DB,userId:string,precomputedState?:ReturnType<typeof curriculumState>,precomputedInput?:CurriculumInput|null) {
  const state=precomputedState!==undefined?precomputedState:curriculumState(db,userId);if(!state)return null;
  const input=precomputedInput!==undefined?precomputedInput:curriculumInput(db,userId,false,state);if(!input)return null;
  return allocate(state.resolved!,new Set(input.passed),state.courses,input.regionalCodes?new Set(input.regionalCodes):undefined,input.exemptions);
}
export function pendingCurriculumView(db: DB, userId: string) {
  if (!hasSchema(db)) return null;
  const profile = db.prepare("SELECT university_id, program_id, entry_year, entry_term FROM user_profiles WHERE user_id = ?").get(userId) as CurriculumProfile | undefined;
  if (!profile?.program_id || (profile.university_id && profile.university_id !== "ru")) return null;
  if (!isPendingVerificationProgramme(db, profile.program_id)) return null;
  const prog = db.prepare("SELECT id, name_th, name_en, campus, total_credits FROM programs WHERE id = ?").get(profile.program_id) as {
    id: string; name_th: string; name_en: string | null; campus: Campus; total_credits: number;
  } | undefined;
  if (!prog) return null;
  const structure = programStructure(db, prog.id);
  return {
    programme: {
      id: prog.id,
      name_th: prog.name_th,
      name_en: prog.name_en,
      campus: prog.campus,
      totalCredits: structure?.totalCredits ?? prog.total_credits,
      cohort: { entryFrom: 0 },
      sources: structure?.sources ?? [],
    },
    tracks: [],
    trackId: null,
    cohortSupported: false,
    verificationPending: true,
    entryYear: profileEntryYear(profile),
    entryTerm: profile.entry_term ?? "1",
    selections: {},
    choices: [],
    approvals: [],
    approvalOptions: [],
    preferences: [],
    groups: [],
    courseMeta: {},
    notes: [],
    unallocatedPassed: [],
    ...(structure ? { structure } : {}),
  };
}

export function curriculumView(db:DB,userId:string,precomputedState?:ReturnType<typeof curriculumState>,precomputedInput?:CurriculumInput|null) {
  const s=precomputedState!==undefined?precomputedState:curriculumState(db,userId);if(!s)return pendingCurriculumView(db,userId);
  const progress=curriculumProgress(db,userId,s,precomputedInput);
  const groups = progress?.groups ?? [];
  const unallocatedPassed = progress?.unallocated ?? [];
  const courseMeta: Record<string, { name_th: string; name_en: string | null; credits: number }> = {};
  if (s.cohortSupported) {
    for (const g of groups) {
      const list = g.allowed.length <= 120 ? g.allowed : [];
      for (const code of [...g.codes, ...g.missingCodes, ...list]) {
        if (courseMeta[code]) continue;
        const c = s.courses.get(code);
        if (c) courseMeta[code] = { name_th: c.name_th, name_en: c.name_en, credits: c.credits };
      }
    }
    for (const code of unallocatedPassed) {
      if (courseMeta[code]) continue;
      const c = s.courses.get(code);
      if (c) courseMeta[code] = { name_th: c.name_th, name_en: c.name_en, credits: c.credits };
    }
  }
  return {programme:{id:s.programme.id,name_th:s.programme.name_th,name_en:s.programme.name_en,campus:s.programme.campus,totalCredits:s.programme.totalCredits,cohort:s.programme.cohort,sources:s.programme.sources},
    tracks:s.cohortSupported?s.programme.tracks.map(({id,name_th,name_en})=>({id,name_th,name_en})):[],trackId:s.cohortSupported?s.track?.id??null:null,cohortSupported:s.cohortSupported,entryYear:profileEntryYear(s.profile),entryTerm:s.profile.entry_term??'1',
    selections:s.cohortSupported?s.selections:{},choices:s.cohortSupported?s.resolved?.choices??[]:[],approvals:s.cohortSupported?s.approvals:[],approvalOptions:approvalOptions(s),preferences:s.cohortSupported?s.preferences:[],
    groups,courseMeta,notes:s.cohortSupported?s.track?.notes??[]:[],unallocatedPassed};
}
export function curriculumSuggested(db:DB,userId:string) {
  const input=curriculumInput(db,userId,true);if(!input)return {term:'2/69',codes:[],credits:0};
  const trail=buildCurriculumTrailCached(db,input), first=trail.terms.find(t=>t.term===input.currentTerm);
  return {term:input.currentTerm,codes:first?.items.flatMap(i=>i.code?[i.code]:[])??[],credits:first?.credits??0};
}
export function validateRegistration(db:DB,userId:string,wanted:string[]):{code:string;reasons:string[];kind?:'credit_limit'}[] {
  const s=curriculumState(db,userId);
  if(!s){
    const profile=db.prepare('SELECT program_id FROM user_profiles WHERE user_id=?').get(userId) as {program_id:string|null}|undefined;
    if(!isPendingVerificationProgramme(db,profile?.program_id))return [];
    const term=(db.prepare("SELECT value FROM settings WHERE key='current_term_id'").get() as {value:string}|undefined)?.value??'2/69';
    const campus=campusOf(db,userId);
    const offered=new Set((db.prepare(`SELECT course_code FROM ${offeringTable(campus)} WHERE term_id=?`).all(term) as {course_code:string}[]).map(r=>r.course_code));
    const separate=usesSeparateSchedule(db,userId);
    const passed=new Set(passedCourseCodes(db,userId));
    const credits=new Map((db.prepare('SELECT code,credits FROM courses').all() as {code:string;credits:number}[]).map(r=>[r.code,r.credits]));
    const issues:{code:string;reasons:string[];kind?:'credit_limit'}[]=wanted.flatMap(code=>{
      const reasons=[];
      if(!separate&&!offered.has(code))reasons.push('ยังไม่มีรายวิชานี้ในประกาศเปิดสอนของส่วนที่เลือก');
      if(passed.has(code))reasons.push('บันทึกว่าผ่านวิชานี้แล้ว');
      return reasons.length?[{code,reasons}]:[];
    });
    const max=parseTerm(term).kind==='S'?CREDIT_LIMITS.summer:CREDIT_LIMITS.regular;
    if(wanted.reduce((n,c)=>n+(credits.get(c)??0),0)>max)issues.push({code:'',kind:'credit_limit',reasons:[`เกินเกณฑ์ปกติ ${max} หน่วยกิตต่อภาคเรียน หากมหาวิทยาลัยอนุมัติการลงทะเบียนแล้ว ยังบันทึกวิชาที่ลงทะเบียนจริงได้`]});
    return issues;
  }
  if(!s.cohortSupported){
    // Current campus offerings are facts independent of an unverified historical degree.
    // Do not apply another cohort's prerequisites, track, allocations or graduation requirements.
    const term=(db.prepare("SELECT value FROM settings WHERE key='current_term_id'").get() as {value:string}|undefined)?.value??'2/69';
    const offered=new Set((db.prepare(`SELECT course_code FROM ${offeringTable(s.programme.campus)} WHERE term_id=?`).all(term) as {course_code:string}[]).map(r=>r.course_code));
    const passed=new Set(passedCourseCodes(db,userId));
    const issues:{code:string;reasons:string[];kind?:'credit_limit'}[]=wanted.flatMap(code=>{
      const reasons=[];
      if(!offered.has(code))reasons.push('ยังไม่มีรายวิชานี้ในประกาศเปิดสอนของส่วนที่เลือก');
      if(passed.has(code))reasons.push('บันทึกว่าผ่านวิชานี้แล้ว');
      return reasons.length?[{code,reasons}]:[];
    });
    const max=parseTerm(term).kind==='S'?CREDIT_LIMITS.summer:CREDIT_LIMITS.regular;
    if(wanted.reduce((n,c)=>n+(s.courses.get(c)?.credits??0),0)>max)issues.push({code:'',kind:'credit_limit',reasons:[`เกินเกณฑ์ปกติ ${max} หน่วยกิตต่อภาคเรียน หากมหาวิทยาลัยอนุมัติการลงทะเบียนแล้ว ยังบันทึกวิชาที่ลงทะเบียนจริงได้`]});
    return issues;
  }
  const input=curriculumInput(db,userId,true,s);
  if(!input||!s.resolved)return [{code:'',reasons:[s.cohortSupported?'เลือกแผนการเรียนก่อน':'ยังไม่ได้ตรวจสอบข้อกำหนดหลักสูตรสำหรับปีที่คุณเข้าศึกษา ประวัติวิชาที่ผ่านยังบันทึกได้']}];
  const ctx:RuleContext={passed:new Set(input.passed),concurrent:new Set(wanted),registered:new Set(input.registered),approvals:new Set(input.approvals),courses:s.courses,resolved:s.resolved,future:false};
  const passedSet = new Set(input.passed);
  const issues:{code:string;reasons:string[];kind?:'credit_limit'}[]=wanted.flatMap(code=>{
    const check=checkEligibility(code,s.resolved!.rules,ctx,input.currentTerm);
    if(input.published&&!input.published.offered.includes(code))check.reasons.push('ยังไม่มีรายวิชานี้ในประกาศเปิดสอนของส่วนที่เลือก');
    if(passedSet.has(code))check.reasons.push('บันทึกว่าผ่านวิชานี้แล้ว');
    else {
      const eq = findEquivalentInSet(code, passedSet);
      if (eq) check.reasons.push(`บันทึกว่าผ่านวิชาเทียบเท่า (${eq}) แล้ว`);
    }
    const dup = wanted.find(other => other !== code && conflictCodesFor(code).includes(other));
    if (dup) check.reasons.push(`เลือกรหัสวิชาที่เทียบเท่ากันในภาคเดียวกัน (${dup})`);
    return check.reasons.length?[{code,reasons:check.reasons}]:[];
  });
  const max=parseTerm(input.currentTerm).kind==='S'?CREDIT_LIMITS.summer:CREDIT_LIMITS.regular;
  const load=wanted.reduce((n,c)=>n+(s.courses.get(c)?.credits??0),0);
  if(load>max)issues.push({code:'',kind:'credit_limit',reasons:[`เกินเกณฑ์ปกติ ${max} หน่วยกิตต่อภาคเรียน หากมหาวิทยาลัยอนุมัติการลงทะเบียนแล้ว ยังบันทึกวิชาที่ลงทะเบียนจริงได้`]});
  return issues;
}

function explicitRegionalCodes(r: import('./types.js').Requirement): string[] {
  // RU 2565+ GE subgroups include central-only RAM options for transfer recognition;
  // never widen regional campus offerings (e.g. FREE pools) beyond regional_term_offerings.
  if (r.category === 'GE') return [];
  return [...(r.codes??[]), ...(r.children??[]).flatMap(explicitRegionalCodes), ...(r.options??[]).flatMap(o=>o.requirements.flatMap(explicitRegionalCodes))];
}
