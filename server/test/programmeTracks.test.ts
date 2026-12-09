import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { createProfileCatalogRouter } from '../src/profileCatalog.js';
import { createCurriculumRouter } from '../src/curriculum/routes.js';
import { createApiRouter } from '../src/api.js';
import type { CurriculumProgram } from '../src/curriculum/types.js';

let db: DB, server: Server, base='', userId='', serial=0;
let multi: CurriculumProgram[];
beforeAll(async()=>{
  db=openDb(':memory:');seedDatabase(db,{reset:false});
  multi=(db.prepare('SELECT definition_json FROM curriculum_programs').all() as {definition_json:string}[]).map(r=>JSON.parse(r.definition_json) as CurriculumProgram).filter(p=>p.tracks.length>1);
  const app=express();app.use(express.json());
  app.use((req,_res,next)=>{(req as unknown as {user:{id:string}}).user={id:userId};next();});
  app.use('/api',createProfileCatalogRouter(db));app.use('/api',createCurriculumRouter(db));app.use('/api',createApiRouter(db));
  server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(()=>{server?.close();db?.close();});
function student(){userId=findOrCreateUser(db,{email:`tracks-${++serial}@test`});db.prepare("UPDATE user_profiles SET university_id='ru',program_id='bus-mkt',faculty_id='fac-bus',entry_year='69',onboarded=0 WHERE user_id=?").run(userId);return userId;}
const stored=()=>db.prepare('SELECT * FROM user_profiles WHERE user_id=?').get(userId) as any;
async function request(path:string,body?:unknown){const r=await fetch(base+path,body===undefined?{}:{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json() as any};}
const details=(p:CurriculumProgram)=>({university_id:'ru',faculty_id:p.facultyId,program_id:p.id,campus:p.campus,entry_year:'2569',finish_onboarding:true});

describe('every published multi-track programme requires one coherent profile choice',()=>{
  it('exposes the exact 16 published track lists without copying requirements into catalogue metadata',async()=>{
    student();expect(multi).toHaveLength(16);
    const catalog=(await request('/catalog/programs')).body;
    expect(catalog.filter((p:any)=>p.tracks.length>1)).toHaveLength(16);
    for(const p of multi)expect(catalog.find((row:any)=>row.id===p.id).tracks).toEqual(p.tracks.map(({id,name_th,name_en})=>({id,name_th,name_en})));
  });
  it('rejects missing/foreign tracks atomically, then saves programme and track together for all 16',async()=>{
    for(const p of multi){
      student();const before=stored();
      const missing=await request('/profile',details(p));expect(missing.status,p.id).toBe(400);expect(missing.body.code).toBe('TRACK_REQUIRED');expect(stored()).toEqual(before);
      const invalid=await request('/profile',{...details(p),curriculum_track:'not-this-programme'});expect(invalid.status,p.id).toBe(400);expect(invalid.body.code).toBe('BAD_TRACK');expect(stored()).toEqual(before);
      const saved=await request('/profile',{...details(p),curriculum_track:p.tracks[0].id});expect(saved.status,p.id).toBe(200);
      expect(stored()).toMatchObject({program_id:p.id,faculty_id:p.facultyId,curriculum_track:p.tracks[0].id,onboarded:1});
      expect((await request('/profile')).body.curriculum_track).toBe(p.tracks[0].id);
      const picker=(await request('/term-courses')).body;expect(picker.planningState,p.id).toBe('READY');expect(picker.trackId).toBe(p.tracks[0].id);expect(picker.options.length,p.id).toBeGreaterThan(0);
    }
  });
  it('reports a recoverable missing-track state for existing accounts and refreshes options immediately after choosing',async()=>{
    student();const p=multi.find(p=>p.id==='central-science-agriculture')!;
    db.prepare('UPDATE user_profiles SET program_id=?,faculty_id=?,curriculum_track=NULL,onboarded=1 WHERE user_id=?').run(p.id,p.facultyId,userId);
    db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES (?,'2/69','RAM1101')").run(userId);
    const missing=(await request('/term-courses')).body;
    expect(missing).toMatchObject({planningState:'CHOOSE_TRACK',programmeId:p.id,trackId:null,options:[],chosen:['RAM1101']});
    expect((await request('/term-courses',{codes:[]})).status).toBe(400);
    expect((await request('/curriculum',{trackId:p.tracks[1].id,selections:{},approvals:[],preferences:[]})).status).toBe(200);
    const ready=(await request('/term-courses')).body;
    expect(ready.planningState).toBe('READY');expect(ready.trackId).toBe(p.tracks[1].id);expect(ready.options.length).toBeGreaterThan(0);expect(ready.chosen).toEqual(['RAM1101']);
  });
  it('permits a draft but does not finish verified multi-track onboarding before a track is selected',async()=>{
    student();const p=multi[0];
    expect((await request('/profile',{...details(p),finish_onboarding:false})).status).toBe(200);
    expect(stored()).toMatchObject({onboarded:0,curriculum_track:null});
    expect((await request('/profile',{finish_onboarding:true})).body.code).toBe('TRACK_REQUIRED');
    expect(stored().onboarded).toBe(0);
  });
  it('keeps older unsupported cohorts usable for history without applying a current track',async()=>{
    student();const p=multi.find(p=>p.id==='central-science-mathematics')!;
    // 2565 is now verified. Retain a genuine existing 2564 admission year instead.
    db.prepare("UPDATE user_profiles SET entry_year='64' WHERE user_id=?").run(userId);
    expect((await request('/profile',{...details(p),entry_year:'2564'})).status).toBe(200);
    expect(stored()).toMatchObject({onboarded:1,curriculum_track:null,entry_year:'64'});
    expect((await request('/profile')).body.curriculum_support.status).toBe('unsupported_cohort');
    expect((await request('/curriculum')).body).toMatchObject({cohortSupported:false,tracks:[],trackId:null});
    const picker=(await request('/term-courses')).body;
    expect(picker.planningState).toBe('UNSUPPORTED_COHORT');
    expect(picker.options.length).toBeGreaterThan(0);
    expect(picker.options.every((o:any)=>o.category==='OFFERED'&&o.curriculum_groups.length===0)).toBe(true);
    const before=stored();expect((await request('/profile',{curriculum_track:p.tracks[0].id})).body.code).toBe('UNSUPPORTED_COHORT');expect(stored()).toEqual(before);
  });
  it('leaves single-track and legacy programmes usable without an extra required choice',async()=>{
    for(const program of ['central-science-biology','bus-mkt']){
      student();expect((await request('/profile',{program_id:program,entry_year:'2569'})).status).toBe(200);
      expect((await request('/term-courses')).body.planningState).not.toBe('CHOOSE_TRACK');
    }
  });
  it('resets dependent choices when changing tracks, while keeping results, notes and current selections',async()=>{
    student();const p=multi.find(p=>p.id==='central-science-agriculture')!;
    expect((await request('/profile',{...details(p),curriculum_track:p.tracks[0].id})).status).toBe(200);
    db.prepare("UPDATE user_profiles SET curriculum_selections='{}',curriculum_approvals='[\"old-approval\"]',curriculum_preferences='[\"RAM1101\"]' WHERE user_id=?").run(userId);
    db.prepare("INSERT INTO passed_courses(user_id,course_code,term_id,grade) VALUES (?,'RAM1102','1/69','A')").run(userId);
    db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES (?,'2/69','RAM1101')").run(userId);
    db.prepare("INSERT INTO notes(user_id,course_code,created_at,title,raw_text) VALUES (?,'RAM1102','2026-12-05','Keep this note','Student note')").run(userId);
    const beforePassed=db.prepare('SELECT * FROM passed_courses WHERE user_id=?').all(userId),beforePlan=db.prepare('SELECT * FROM plan_items WHERE user_id=?').all(userId),beforeNotes=db.prepare('SELECT * FROM notes WHERE user_id=?').all(userId);
    expect((await request('/profile',{curriculum_track:p.tracks[1].id})).status).toBe(200);
    expect(stored()).toMatchObject({curriculum_track:p.tracks[1].id,curriculum_selections:'{}',curriculum_approvals:'[]',curriculum_preferences:'[]'});
    expect(db.prepare('SELECT * FROM passed_courses WHERE user_id=?').all(userId)).toEqual(beforePassed);expect(db.prepare('SELECT * FROM plan_items WHERE user_id=?').all(userId)).toEqual(beforePlan);
    expect(db.prepare('SELECT * FROM notes WHERE user_id=?').all(userId)).toEqual(beforeNotes);
  });
});
