import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { createProfileCatalogRouter } from '../src/profileCatalog.js';
import { curriculumInput, curriculumState, curriculumSupport, curriculumView, programmeDefinition } from '../src/curriculum/service.js';
import { curriculumCatalogue } from '../src/curriculum/catalogue.js';
import type { CurriculumProgram } from '../src/curriculum/types.js';
import { courseChoiceGroups } from '../src/courseChoices.js';

let db:DB,server:Server,base:string,user:string;
const id='fixture-cohort-version';
beforeAll(async()=>{
  db=openDb(':memory:');seedDatabase(db,{reset:false});
  const p:CurriculumProgram={id,facultyId:'fac-law',facultyName_th:'ทดสอบ',facultyName_en:'Test',name_th:'ทดสอบ',name_en:'Test',degree:'LLB',campus:'central',totalCredits:3,cohort:{entryFrom:2569,entryTo:2569},sources:[],tracks:[{id:'new',name_th:'ใหม่',name_en:'New',requirements:[{id:'required',name_th:'บังคับ',name_en:'Required',category:'MAJOR_REQ',credits:3,kind:'required',codes:['LAW1103']}],rules:[],plan:[]}]};
  const old={...structuredClone(p),totalCredits:2,cohort:{entryFrom:2567,entryTo:2568},tracks:p.tracks.map(t=>({...structuredClone(t),id:'old',requirements:t.requirements.map(r=>({...r,credits:2,codes:['LAW1102']}))})),globalRuleOverrides:[{code:'LAW1102',prerequisite:{course:'LAW1101'}}],minorOverrides:[{id:'fixture-old-minor',name_th:'โทเก่า',name_en:'Old minor',facultyId:'fac-law',campuses:['central' as const],requirements:[],source:{url:'https://example.invalid/old-handbook',pages:[1]}}]};
  p.cohortVariants=[old];
  db.prepare('INSERT INTO programs(id,faculty_id,code,name_th,name_en,degree,total_credits,campus) VALUES(?,?,?,?,?,?,?,?)').run(id,p.facultyId,id,p.name_th,p.name_en,p.degree,p.totalCredits,p.campus);
  db.prepare('INSERT INTO curriculum_programs(program_id,definition_json) VALUES(?,?)').run(id,JSON.stringify(p));
  db.prepare('INSERT OR REPLACE INTO curriculum_global_rules(id,definition_json) VALUES(?,?)').run('fixture-law-rule',JSON.stringify({code:'LAW1102',corequisite:{course:'LAW1103'}}));
  user=findOrCreateUser(db,{email:'cohort-versions@test.invalid'});
  db.prepare("UPDATE user_profiles SET program_id=?,faculty_id='fac-law',entry_year='67',curriculum_track='old' WHERE user_id=?").run(id,user);
  const app=express();app.use(express.json());app.use((req,_res,next)=>{req.user={id:user} as Express.User;next();});app.use('/api',createProfileCatalogRouter(db));
  server=await new Promise<Server>(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async()=>{if(server)await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));db?.close();});

describe('entry-year-specific requirements',()=>{
  it('does not count Law compulsory and GE selections against the free-elective fallback pool',()=>{
    const lawUser=findOrCreateUser(db,{email:'law-free-fallback@test.invalid'});
    db.prepare("UPDATE user_profiles SET program_id='law',entry_year='67' WHERE user_id=?").run(lawUser);
    db.prepare("INSERT INTO passed_courses(user_id,course_code,grade,term_id) VALUES(?,'LAW1103','A','1/67')").run(lawUser);
    const groups=courseChoiceGroups(db,lawUser);
    expect(groups.some(group=>group.id==='free')).toBe(false);
    expect(groups.some(group=>group.codes.includes('LAW1103'))).toBe(false);
    expect(groups.find(group=>group.codes.includes('RAM1101'))?.maxCourses).toBe(1);
  });
  it('selects historical requirements for short, Buddhist and Gregorian entry years without changing the current definition',()=>{
    for(const entry_year of ['67','2567','2024']){
      expect(curriculumSupport(db,{program_id:id,entry_year}).status).toBe('verified');
      db.prepare('UPDATE user_profiles SET entry_year=? WHERE user_id=?').run(entry_year,user);
      expect(curriculumView(db,user)).toMatchObject({cohortSupported:true,programme:{totalCredits:2},trackId:'old'});
      const codes=curriculumCatalogue(db,user)!.courses.map(c=>c.code);
      expect(codes).toContain('LAW1102');expect(codes).not.toContain('LAW1103');
    }
    expect(programmeDefinition(db,id,2569)!.tracks[0].id).toBe('new');
    expect(programmeDefinition(db,id)!.totalCredits).toBe(3);
    for(const entry_year of ['66','2570'])expect(curriculumSupport(db,{program_id:id,entry_year}).status).toBe('unsupported_cohort');
  });
  it('replaces historical global rules and minor entries rather than requiring both editions',()=>{
    const state=curriculumState(db,user)!;
    expect(state.track!.rules.filter(r=>r.code==='LAW1102')).toEqual([{code:'LAW1102',prerequisite:{course:'LAW1101'}}]);
    expect(state.minors.find(m=>m.id==='fixture-old-minor')?.name_en).toBe('Old minor');
  });
  it('preserves current registrar restrictions alongside historical handbook prerequisites',()=>{
    const registrar={code:'LAW1102',consent:{id:'fixture-registration-consent',name_th:'อนุมัติ',name_en:'Approval'}};
    db.prepare('INSERT INTO curriculum_global_rules(id,definition_json) VALUES(?,?)').run('registrar-fixture',JSON.stringify(registrar));
    try{expect(curriculumState(db,user)!.track!.rules.filter(r=>r.code==='LAW1102')).toEqual([registrar,{code:'LAW1102',prerequisite:{course:'LAW1101'}}]);}
    finally{db.prepare("DELETE FROM curriculum_global_rules WHERE id='registrar-fixture'").run();}
  });
  it('uses every imported central offering term once without leaking central history to regional degrees',()=>{
    const central=findOrCreateUser(db,{email:'all-imported-history@test.invalid'});
    db.prepare("UPDATE user_profiles SET program_id='law',entry_year='67' WHERE user_id=?").run(central);
    const centralInput=curriculumInput(db,central)!;
    const expected=db.prepare('SELECT course_code,term_id FROM course_offering_history UNION SELECT course_code,term_id FROM term_offerings').all() as {course_code:string;term_id:string}[];
    for(const row of expected)expect(centralInput.history?.[row.course_code]).toContain(row.term_id);
    for(const terms of Object.values(centralInput.history??{}))expect(new Set(terms).size).toBe(terms.length);
    db.prepare("UPDATE user_profiles SET program_id='reg-law',entry_year='69' WHERE user_id=?").run(central);
    expect(new Set(Object.values(curriculumInput(db,central)!.history??{}).flat())).toEqual(new Set(['2/69']));
  });
  it('returns small cohort/track summaries and validates the chosen track against the submitted year',async()=>{
    const list=await (await fetch(`${base}/api/catalog/programs`)).json() as any[];
    const p=list.find(p=>p.id===id);
    expect(p.cohort_variants).toEqual([{entry_from:2567,entry_to:2568,total_credits:2,tracks:[{id:'old',name_th:'ใหม่',name_en:'New'}]}]);
    expect(p.definition_json).toBeUndefined();
    const put=(body:unknown)=>fetch(`${base}/api/profile`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    expect((await put({program_id:id,entry_year:'2567',curriculum_track:'old'})).status).toBe(200);
    expect((await put({program_id:id,entry_year:'2567',curriculum_track:'new'})).status).toBe(400);
    expect((await put({program_id:id,entry_year:'2569',curriculum_track:'new'})).status).toBe(200);
    expect(curriculumView(db,user)).toMatchObject({programme:{totalCredits:3},trackId:'new'});
  });
});

const trackHelpers=await import(new URL('../../client/src/trackSelection.ts',import.meta.url).href) as any;
it('onboarding and Settings require and display tracks from the selected entry year',()=>{
  const p={tracks:[{id:'current'}],entry_from:2569,entry_to:2569,cohort_variants:[{entry_from:2567,entry_to:2568,tracks:[{id:'old-a'},{id:'old-b'}]}]};
  expect(trackHelpers.requiresProgrammeTrack(p,2567)).toBe(true);
  expect(trackHelpers.validProgrammeTrack(p,2567,'')).toBe(false);
  expect(trackHelpers.validProgrammeTrack(p,2567,'current')).toBe(false);
  expect(trackHelpers.validProgrammeTrack(p,2567,'old-b')).toBe(true);
  expect(trackHelpers.programmeForYear(p,2567).tracks.map((t:any)=>t.id)).toEqual(['old-a','old-b']);
  expect(trackHelpers.requiresProgrammeTrack(p,2569)).toBe(false);
  expect(trackHelpers.requiresProgrammeTrack(p,2566)).toBe(false);
});
