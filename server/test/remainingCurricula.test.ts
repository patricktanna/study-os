import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { studentData, SHARED } from './helpers/studentData.js';
import { allocate, allowedCodes, creditsOf } from '../src/curriculum/requirements.js';
import { buildCurriculumTrail, checkEligibility, type RuleContext } from '../src/curriculum/engine.js';
import { curriculumInput, curriculumState, curriculumView, programmeDefinition } from '../src/curriculum/service.js';
import type { CurriculumBundle, CourseRule, MinorDefinition } from '../src/curriculum/types.js';

const migrationDir = new URL('../migrations/', import.meta.url);
const migrationFiles = readdirSync(migrationDir).filter(f=>f.endsWith('.sql')).sort();
const dataDir = new URL('../data/curricula/', import.meta.url);
const additions = readdirSync(dataDir).filter(f=>f.startsWith('remaining-')&&f.endsWith('.json'))
  .flatMap(f=>(JSON.parse(readFileSync(new URL(f,dataDir),'utf8')) as CurriculumBundle).programmes);
const ids = additions.map(p=>p.id).sort();
let db: DB;
beforeAll(()=>{ db=openDb(':memory:'); seedDatabase(db,{reset:false}); });
afterAll(()=>db?.close());

function apply(target:DB, files:string[]) {
  target.pragma('foreign_keys=OFF');
  for(const file of files)target.transaction(()=>target.exec(readFileSync(new URL(file,migrationDir),'utf8')))();
  target.pragma('foreign_keys=ON');
}
function profile(programmeId:string, trackId:string, selections:Record<string,string>={}, suffix='') {
  const p=programmeDefinition(db,programmeId)!;
  expect(p,programmeId).toBeTruthy();
  const user=findOrCreateUser(db,{email:`remaining-${programmeId}-${trackId}-${suffix}@test`});
  db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id=?,program_id=?,entry_year='69',curriculum_track=?,curriculum_selections=?,curriculum_approvals='[]',curriculum_preferences='[]',trail_summers=1,trail_max=22,trail_target='2/80' WHERE user_id=?")
    .run(p.facultyId,p.id,trackId,JSON.stringify(selections),user);
  return user;
}
function resolveChoices(user:string) {
  const selections={...curriculumState(db,user)!.selections};
  for(let step=0;step<15;step++) {
    const pending=curriculumState(db,user)!.resolved!.choices.filter(c=>!c.selected);
    if(!pending.length)break;
    for(const choice of pending) {
      const option=choice.options.find(o=>o.id==='hum-minor-history')??choice.options[0];
      expect(option,choice.id).toBeTruthy(); selections[choice.id]=option.id;
    }
    db.prepare('UPDATE user_profiles SET curriculum_selections=? WHERE user_id=?').run(JSON.stringify(selections),user);
  }
  expect(curriculumState(db,user)!.resolved!.pending).toEqual([]);
}
function context(user:string, overrides:Partial<RuleContext>={}):RuleContext {
  const s=curriculumState(db,user)!;
  return {passed:new Set(),registered:new Set(),concurrent:new Set(),approvals:new Set(),courses:s.courses,resolved:s.resolved!,future:false,...overrides};
}
function check(user:string, code:string, overrides:Partial<RuleContext>={}) {
  const s=curriculumState(db,user)!;
  return checkEligibility(code,s.resolved!.rules,context(user,overrides),'2/69');
}
function plan(user:string) {
  resolveChoices(user);
  const input=curriculumInput(db,user)!;
  expect(input).toBeTruthy();
  const trail=buildCurriculumTrail(input), s=curriculumState(db,user)!;
  expect(trail.finishTerm).not.toBeNull();
  expect(trail.unplaced).toEqual([]);
  const codes=trail.terms.flatMap(t=>t.items.flatMap(i=>i.code?[i.code]:[]));
  expect(new Set(codes).size).toBe(codes.length);
  expect(trail.terms.every(t=>t.credits<=(t.kind==='S'?9:22))).toBe(true);
  const completed=allocate(s.resolved!,new Set(codes),s.courses);
  expect(completed.complete).toBe(true);
  // A published minor can exceed the degree's stated minimum.
  expect(completed.credits).toBe(s.resolved!.leaves.reduce((n,r)=>n+r.credits,0));
  expect(completed.credits).toBeGreaterThanOrEqual(input.programme.totalCredits);
  return {input,trail,state:s,codes,completed};
}

describe('072 preserves the existing release and private work',()=>{
  it('adds six programmes without changing any original 41 programme definitions or populated student tables',()=>{
    const old=new Database(':memory:'), uploads=mkdtempSync(join(tmpdir(),'remaining-curricula-'));
    try {
      apply(old,migrationFiles.filter(f=>f<'072_')); seedDatabase(old,{reset:false});
      const original=old.prepare('SELECT * FROM curriculum_programs ORDER BY program_id').all() as {program_id:string;definition_json:string}[];
      expect(original).toHaveLength(41);
      const user=findOrCreateUser(old,{email:'remaining-preservation@test'}), data=studentData(old,uploads);
      data.shared(); data.fill(user,'preserve-072');
      old.prepare("UPDATE user_profiles SET faculty_id='fac-edu',program_id='central-education-geography',curriculum_track='standard',curriculum_selections='{}',curriculum_approvals='[]',curriculum_preferences='[\"ENG2001\"]' WHERE user_id=?").run(user);
      const snapshot=()=>Object.fromEntries(data.tables().filter(t=>!SHARED.has(t)||t==='users').map(t=>[t,old.prepare(`SELECT * FROM "${t}"`).all()]));
      const privateBefore=snapshot();
      const bbaBefore=old.prepare("SELECT * FROM program_courses WHERE program_id LIKE 'bus-%' ORDER BY program_id,course_code").all();
      apply(old,migrationFiles.filter(f=>f.startsWith('072_')));
      expect(snapshot()).toEqual(privateBefore);
      expect(old.prepare("SELECT * FROM program_courses WHERE program_id LIKE 'bus-%' ORDER BY program_id,course_code").all()).toEqual(bbaBefore);
      for(const row of original)expect(old.prepare('SELECT * FROM curriculum_programs WHERE program_id=?').get(row.program_id)).toEqual(row);
      expect((old.prepare('SELECT count(*) n FROM curriculum_programs').get() as {n:number}).n).toBe(47);
      expect(old.pragma('foreign_key_check')).toEqual([]);
    } finally {old.close(); rmSync(uploads,{recursive:true,force:true});}
  });
  it('publishes exactly the six approved programmes and fifteen tracks, with held subjects absent',()=>{
    expect(ids).toEqual(['central-education-sport-science','central-science-agriculture','central-science-mathematics','central-science-physics','economics','hum-japanese']);
    expect(additions.flatMap(p=>p.tracks)).toHaveLength(15);
    for(const p of additions)expect(programmeDefinition(db,p.id)).toEqual(p);
    for(const id of ['central-science-food','central-science-food-science']) {
      expect(programmeDefinition(db,id)).toBeNull();
      expect(db.prepare('SELECT id FROM programs WHERE id=?').get(id)).toBeUndefined();
    }
    // Psychology (central-education-psychology) was subsequently published in migration 092
    // with cohort-versioned 2562–2569 curricula (Counseling & I/O Psychology).
    expect(programmeDefinition(db,'central-education-psychology')!.tracks.map(t=>t.id)).toEqual(['counselling','industrial']);
    expect(programmeDefinition(db,'central-science-agriculture')!.tracks.map(t=>t.id)).toEqual(['plant','pests']);
  });
  it('builds a complete source-backed plan for every added track through database profiles and services',()=>{
    let tracks=0;
    for(const p of additions)for(const t of p.tracks) {
      const user=profile(p.id,t.id,{},'all-tracks');
      const view=curriculumView(db,user)!;
      expect(view.cohortSupported).toBe(true);expect(view.trackId).toBe(t.id);
      plan(user);tracks++;
    }
    expect(tracks).toBe(15);
  },90_000);
});

describe('current source corrections reach real stored rules',()=>{
  it('replaces the MTH3610 conflict globally and inside existing Mathematics minors',()=>{
    const global=(db.prepare("SELECT definition_json FROM curriculum_global_rules WHERE json_extract(definition_json,'$.code')='MTH3610'").all() as {definition_json:string}[]).map(r=>JSON.parse(r.definition_json) as CourseRule);
    expect(global).toHaveLength(1);
    expect(global[0].prerequisite).toEqual({course:'MTH2206'});expect(global[0].blockedReason).toBeUndefined();
    const minors=(db.prepare('SELECT definition_json FROM curriculum_minors').all() as {definition_json:string}[]).map(r=>JSON.parse(r.definition_json) as MinorDefinition);
    const affected=minors.flatMap(m=>(m.rules??[]).filter(r=>r.code==='MTH3610'));
    expect(affected.length).toBeGreaterThan(0);
    for(const r of affected){expect(r.prerequisite).toEqual({course:'MTH2206'});expect(r.blockedReason).toBeUndefined();}
    const user=profile('central-science-mathematics','B',{},'corrected-rule');resolveChoices(user);
    expect(check(user,'MTH3610',{passed:new Set(['MTH2106'])}).eligible).toBe(false);
    expect(check(user,'MTH3610',{passed:new Set(['MTH2206'])}).eligible).toBe(true);
  });
  it('blocks old-cohort registrations through other versioned degrees too',()=>{
    const user=profile('central-science-mathematics','B',{},'old-cohort-free');resolveChoices(user);
    for(const code of ['ENG1001','ENG1002','PHY4503'])expect(check(user,code,{future:true}).eligible).toBe(false);
    const all=(db.prepare('SELECT definition_json FROM curriculum_programs').all() as {definition_json:string}[]).map(r=>JSON.parse(r.definition_json));
    // A future import of an eligible older cohort must introduce explicitly scoped rules.
    for(const p of all)expect(p.cohort.entryFrom).toBeGreaterThanOrEqual(p.facultyId==='fac-edu'?2567:2565);
  });
  it('uses verified Sport credits, enforces real instructor consent and keeps optional source conflicts blocked',()=>{
    expect(db.prepare("SELECT code,credits FROM courses WHERE code IN ('GAS2701','GAS2621','KSM2206','KSM3200') ORDER BY code").all()).toEqual([
      {code:'GAS2621',credits:2},{code:'GAS2701',credits:2},{code:'KSM2206',credits:3},{code:'KSM3200',credits:3}
    ]);
    for(const track of ['applied','management']) {
      const user=profile('central-education-sport-science',track,{},'source-rules');
      expect(check(user,'GAS2701').eligible).toBe(false);
      expect(check(user,'GAS2701',{approvals:new Set(['gas2701-instructor-consent'])}).eligible).toBe(true);
      const future=check(user,'GAS2701',{future:true});expect(future.eligible).toBe(true);expect(future.conditions.length).toBeGreaterThan(0);
      for(const code of ['SRM2306','GAS2702','GAS3602'])expect(check(user,code,{future:true,approvals:new Set(['source-override'])}).eligible).toBe(false);
      const result=plan(user);expect(result.completed.credits).toBe(130);
      expect(result.codes.some(c=>['SRM2306','GAS2702','GAS3602'].includes(c))).toBe(false);
    }
  });
  it('never treats ECO4331 as available merely because a future term or approval was selected',()=>{
    const user=profile('economics','theoretical-quantitative',{},'blocked-economics');resolveChoices(user);
    expect(check(user,'ECO4331',{future:true,approvals:new Set(['source-override'])}).eligible).toBe(false);
    const s=curriculumState(db,user)!;
    expect(s.resolved!.rules.some(r=>r.code==='ECO4331'&&r.blockedReason)).toBe(true);
    expect(plan(user).codes).not.toContain('ECO4331');
  });
});

describe('Agriculture routes preserve category credits and placement conditions',()=>{
  const routes=['regular','major-apprenticeship','free-apprenticeship'];
  it.each(['plant','pests'].flatMap(track=>routes.map(route=>({track,route}))))('completes $track / $route without double-counting the apprenticeship pair',({track,route})=>{
      const user=profile('central-science-agriculture',track,{'elective-route':route},`route-${route}`);
      const result=plan(user), pair=['ATS4901','ATS4902'];
      expect(result.state.resolved!.leaves.reduce((n,r)=>n+r.credits,0)).toBe(125);
      const allocated=result.completed.groups.flatMap(g=>g.codes);
      expect(new Set(allocated).size).toBe(allocated.length);
      const major=result.completed.groups.filter(g=>g.category==='MAJOR_ELEC').reduce((n,g)=>n+g.earned,0);
      const free=result.completed.groups.filter(g=>g.category==='FREE').reduce((n,g)=>n+g.earned,0);
      expect(major).toBe(15);expect(free).toBe(6);
      if(route==='regular')expect(result.codes.some(c=>pair.includes(c))).toBe(false);
      else {
        for(const c of pair)expect(allocated.filter(x=>x===c)).toHaveLength(1);
        const pairGroups=result.completed.groups.filter(g=>g.codes.some(c=>pair.includes(c)));
        expect(pairGroups.every(g=>g.category===(route==='free-apprenticeship'?'FREE':'MAJOR_ELEC'))).toBe(true);
        const terms=result.trail.terms.filter(t=>t.items.some(i=>pair.includes(i.code??'')));
        expect(terms).toHaveLength(1);expect(terms[0].items.filter(i=>pair.includes(i.code??''))).toHaveLength(2);
      }
      const totalTaken=creditsOf(result.codes,result.state.courses);
      if(route==='free-apprenticeship') {
        expect(result.codes).toContain('MTH1101');
        expect(result.completed.unallocated).toContain('MTH1101');
        expect(totalTaken).toBe(125+result.state.courses.get('MTH1101')!.credits);
      } else expect(totalTaken,JSON.stringify({track,route,unallocated:result.completed.unallocated,overfilled:result.completed.groups.filter(g=>g.allocatedCredits>g.required),extras:result.trail.terms.flatMap(t=>t.items.filter(i=>i.extra))})).toBe(125);
  },60_000);
  it('requires source prerequisites and simultaneous registration for the real paired subjects',()=>{
    const user=profile('central-science-agriculture','plant',{'elective-route':'major-apprenticeship'},'prerequisites');resolveChoices(user);
    expect(check(user,'ATM3604').eligible).toBe(false);
    expect(check(user,'ATM3604',{passed:new Set(['ATM3601'])}).eligible).toBe(true);
    const approvals=new Set(['ci-ats4901','ci-ats4902']);
    expect(check(user,'ATS4901',{approvals}).eligible).toBe(false);
    expect(check(user,'ATS4901',{approvals,concurrent:new Set(['ATS4901','ATS4902'])}).eligible).toBe(true);
    expect(check(user,'ATS4902',{approvals,concurrent:new Set(['ATS4901','ATS4902'])}).eligible).toBe(true);
    expect(check(user,'ATS4901',{concurrent:new Set(['ATS4901','ATS4902'])}).eligible).toBe(false);
  });
  it('applies the 80-earned-credit condition only when apprenticeship is selected as free electives',()=>{
    const user=profile('central-science-agriculture','plant',{'elective-route':'free-apprenticeship'},'80-credits');resolveChoices(user);
    const s=curriculumState(db,user)!, approvals=new Set(['ci-ats4901','ci-ats4902']), concurrent=new Set(['ATS4901','ATS4902']);
    function earned(target:number) {
      const codes=new Set<string>();let n=0;
      for(const c of s.courses.values())if(c.credits>0&&c.credits<=target-n&&!concurrent.has(c.code)) {codes.add(c.code);n+=c.credits;if(n===target)break;}
      expect(n).toBe(target);return codes;
    }
    expect(check(user,'ATS4901',{approvals,concurrent,passed:earned(79)}).eligible).toBe(false);
    expect(check(user,'ATS4901',{approvals,concurrent,registered:earned(80)}).eligible).toBe(false);
    expect(check(user,'ATS4901',{approvals,concurrent,passed:earned(80)}).eligible).toBe(true);
    const actualDepartmentApproval=new Set([...approvals,'agriculture-apprenticeship-credit-waiver']);
    expect(check(user,'ATS4901',{approvals:actualDepartmentApproval,concurrent,passed:earned(79)}).eligible).toBe(true);
    const major=profile('central-science-agriculture','plant',{'elective-route':'major-apprenticeship'},'no-80-major');resolveChoices(major);
    expect(check(major,'ATS4901',{approvals,concurrent}).eligible).toBe(true);
    const regular=profile('central-science-agriculture','plant',{'elective-route':'regular'},'regular-pool');resolveChoices(regular);
    const regularState=curriculumState(db,regular)!;
    for(const r of regularState.resolved!.leaves.filter(r=>r.category==='FREE'||r.category==='MAJOR_ELEC')) {
      expect(allowedCodes(r,regularState.courses)).not.toContain('ATS4901');
      expect(allowedCodes(r,regularState.courses)).not.toContain('ATS4902');
    }
  });
});
