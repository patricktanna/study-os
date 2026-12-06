import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { courseHistory, courseHistorySummary, saveCourseHistory } from '../src/courseHistory.js';
import { courseResults, plannedCredits } from '../src/results.js';
import { gradesFor } from '../src/planner.js';
import { curriculumInput, curriculumState, curriculumSupport, programmeDefinition } from '../src/curriculum/service.js';
import { buildCurriculumTrail } from '../src/curriculum/engine.js';
import type { CurriculumProgram, CourseDefinition } from '../src/curriculum/types.js';

const evidence=JSON.parse(readFileSync(new URL('../../docs/research/education-older-physical-industrial-variants.json',import.meta.url),'utf8')) as {programmes:CurriculumProgram[];courses:CourseDefinition[]};
let db:DB, serial=0;
beforeAll(()=>{ db=openDb(':memory:'); seedDatabase(db,{reset:false}); });
afterAll(()=>db.close());
function student(programme:string,year:number){
  const user=findOrCreateUser(db,{email:`old-education-${++serial}@test.invalid`});
  const definition=programmeDefinition(db,programme,year)!;
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year=?,entry_term='1',curriculum_track=?,trail_summers=1,trail_max=22,trail_target='2/80',onboarded=1 WHERE user_id=?").run(programme,String(year),definition.tracks[0].id,user);
  return user;
}

describe('original Physical, Health and Industrial Education admission requirements',()=>{
  it.each(evidence.programmes.flatMap(p=>[18,21,22].map(max=>[p.id,p.cohort.entryFrom,p.totalCredits,max] as const)))('%s entry%i retains its original%i-credit degree at cap%i', (programme,year,total,max)=>{
    expect(curriculumSupport(db,{program_id:programme,entry_year:String(year)}).status).toBe('verified');
    const user=student(programme,year),state=curriculumState(db,user)!;
    db.prepare('UPDATE user_profiles SET trail_max=? WHERE user_id=?').run(max,user);
    expect(state.programme.totalCredits).toBe(total);
    expect(state.track!.requirements.reduce((n,r)=>n+r.credits,0)).toBe(total);
    for(const r of state.resolved!.leaves.filter(r=>r.kind==='required')) {
      expect((r.codes??[]).reduce((n,c)=>n+(state.courses.get(c)?.credits??0),0),`${programme}/${year}/${r.id}`).toBe(r.credits);
    }
    const history=courseHistory(db,user);
    const oldGe=year<=2566?'ENG1001':'RAM1111';
    expect(history.courses.find(c=>c.code===oldGe)).toMatchObject({required:true,inProgramme:true,credits:3});
    saveCourseHistory(db,user,{entries:[{code:oldGe,term_id:'S/65'}],revision:history.revision});
    const plan=buildCurriculumTrail(curriculumInput(db,user)!);
    expect(plan.credits).toMatchObject({total,done:3,left:total-3});
    expect(plan.unplaced).toEqual([]);
    expect(plan.terms.reduce((n,t)=>n+t.credits,0)).toBe(total-3);
    expect(plan.terms.every(t=>t.credits<=t.max)).toBe(true);
    expect(plan.terms.flatMap(t=>t.items).some(i=>i.code===oldGe)).toBe(false);
  });

  it('uses four VEM3011 credits only for the original Industrial degree, without rewriting the catalogue',()=>{
    const programme='central-education-industrial-agriculture';
    expect(db.prepare("SELECT credits FROM courses WHERE code='VEM3011'").get()).toEqual({credits:3});
    for(const year of [2565,2566]) {
      const user=student(programme,year),history=courseHistory(db,user);
      expect(history.courses.find(c=>c.code==='VEM3011')).toMatchObject({credits:4,inProgramme:true,required:true});
      const saved=saveCourseHistory(db,user,{entries:[{code:'VEM3011',term_id:'S/66'}],revision:history.revision});
      expect(saved.summary).toMatchObject({count:1,credits:4});
      expect(courseHistorySummary(db,user)).toMatchObject({count:1,credits:4});
      expect(courseResults(db,user).find(c=>c.course_code==='VEM3011')?.credits).toBe(4);
      expect(buildCurriculumTrail(curriculumInput(db,user)!).credits).toMatchObject({total:157,done:4,left:153});
      db.prepare("UPDATE passed_courses SET grade='A' WHERE user_id=? AND course_code='VEM3011'").run(user);
      expect(gradesFor(db,user).gpa).toMatchObject({totalCredits:4,gpa:4});
      expect(gradesFor(db,user).terms.find(t=>t.term_id==='S/66')?.credits).toBe(4);
      db.prepare("INSERT INTO plan_items(user_id,course_code,term_id) VALUES (?,'VEM3011','2/69')").run(user);
      expect(plannedCredits(db,user)).toBe(4);
    }
    const current=student(programme,2569);
    expect(courseHistory(db,current).courses.find(c=>c.code==='VEM3011')?.credits).toBe(3);
    db.prepare("INSERT INTO plan_items(user_id,course_code,term_id) VALUES (?,'VEM3011','2/69')").run(current);
    expect(plannedCredits(db,current)).toBe(3);
    expect(db.prepare("SELECT credits FROM courses WHERE code='VEM3011'").get()).toEqual({credits:3});
  });

  it('retains the original seminar-code change and the broader2567 language choice without inferring missing programmes',()=>{
    for(const programme of ['central-education-physical','central-education-health-physical']) {
      const old=programmeDefinition(db,programme,2565)!,next=programmeDefinition(db,programme,2566)!;
      expect(old.tracks[0].requirements.find(r=>r.id==='professional')!.codes).toContain('EDU4202');
      expect(next.tracks[0].requirements.find(r=>r.id==='professional')!.codes).toContain('EDU4702');
    }
    const physical=curriculumState(db,student('central-education-physical',2567))!;
    expect(physical.resolved!.leaves.find(r=>r.id.endsWith('ge-language'))!.codes).toEqual(['RAM1112','RAM1113','RAM1122','RAM1124','RAM1126','RAM1127']);
    for(const programme of ['central-education-health-physical','central-education-industrial-agriculture']) expect(curriculumSupport(db,{program_id:programme,entry_year:'2564'}).status).toBe('unsupported_cohort');
  });
});
