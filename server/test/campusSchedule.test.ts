import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { createApiRouter, termExams, weekClasses } from '../src/api.js';
import { createMyExamsRouter, myExams } from '../src/myExams.js';
import { courseExams, termExamWindows } from '../src/termExams.js';
import { offering } from '../src/termSchedule.js';
import type { CurriculumProgram } from '../src/curriculum/types.js';

let db: DB, server: Server, base = '', as = '', central = '', regional = '';
beforeAll(async () => {
  db = openDb(':memory:');
  seedDatabase(db, { reset: false });
  // Explicit campus fixtures isolate leakage checks from the growing imported regional catalogue.
  db.prepare("DELETE FROM regional_term_offerings WHERE term_id='2/69'").run();
  db.prepare("INSERT OR IGNORE INTO courses(code,name_th,name_en,credits,category) VALUES('ACC3255','ACC3255','Unknown-date fixture',3,'FREE')").run();
  db.prepare("INSERT INTO programs(id,faculty_id,code,name_th,name_en,campus) VALUES('test-regional','fac-bus','TESTREG','ทดสอบ','Regional fixture','regional')").run();
  db.prepare("INSERT OR REPLACE INTO regional_terms(term_id,start_date,lecture_status,source_url) VALUES('2/69','2026-11-21','unverified','https://example.test/fixture')").run();
  db.prepare("INSERT OR REPLACE INTO regional_term_offerings(term_id,course_code,credits,name_en,sessions,exam_date,exam_slot,exam_start,exam_end) VALUES('2/69','ACC1101',3,'Regional fixture','[]','2027-03-28','B','13:00','15:30')").run();
  db.prepare("INSERT OR REPLACE INTO regional_term_offerings(term_id,course_code,credits,name_en,sessions) VALUES('2/69','ACC3255',3,'Unknown-date fixture','[]')").run();
  central = findOrCreateUser(db, { email: 'central-campus@test' });
  regional = findOrCreateUser(db, { email: 'regional-campus@test' });
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id='bus-acc',onboarded=1 WHERE user_id=?").run(central);
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id='test-regional',onboarded=1 WHERE user_id=?").run(regional);
  for (const u of [central, regional]) for (const c of ['ACC1101','ACC3255','MKT2101']) db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES(?,'2/69',?)").run(u,c);
  const app = express();app.use(express.json());
  app.use((req,_res,next) => { (req as unknown as {user:{id:string}}).user={id:as};next(); });
  app.use('/api',createApiRouter(db));app.use('/api',createMyExamsRouter(db));
  server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(()=>{server?.close();db?.close();});

const get=async(path:string,user=regional)=>{as=user;const r=await fetch(base+path);expect(r.status).toBe(200);return r.json() as Promise<any>;};

describe('campus isolation',()=>{
  it('uses the same course’s own campus date and real clock times',()=>{
    expect(courseExams(db,'2/69',['ACC1101']).ACC1101).toMatchObject({exam_date:'2027-03-15',exam_start:'09:30',exam_end:'12:00',campus:'central'});
    expect(courseExams(db,'2/69',['ACC1101'],'regional').ACC1101).toMatchObject({exam_date:'2027-03-28',exam_start:'13:00',exam_end:'15:30',campus:'regional'});
    expect(termExams(db,'2/69',regional).find(e=>e.course_code==='ACC1101')?.datetime_start).toBe('2027-03-28T13:00:00+07:00');
    expect(myExams(db,regional,'2/69','2027-01-01').find(e=>e.course_code==='ACC1101')?.final).toMatchObject({date:'2027-03-28',start:'13:00',end:'15:30'});
  });
  it('never borrows a central exam or lecture for a regional student',()=>{
    expect(weekClasses(db,'2/69',central).length).toBeGreaterThan(0);
    expect(weekClasses(db,'2/69',regional)).toEqual([]);
    expect(myExams(db,regional,'2/69').find(e=>e.course_code==='MKT2101')?.final).toBeNull();
    expect(offering(db,'2/69','MKT2101','regional')).toBeUndefined();
  });
  it('uses regional offerings and retains unlisted saved courses without borrowing central lectures or exams',async()=>{
    const week=await get('/api/schedule/week');expect(week).toMatchObject({campus:'regional',lectureStatus:'unverified',classes:[]});
    const picker=await get('/api/term-courses');
    expect(picker.options.find((x:any)=>x.code==='ACC1101')).toMatchObject({classes:null,class_status:'unverified',exam_start:'13:00'});
    expect(picker.options.find((x:any)=>x.code==='MKT2101')).toMatchObject({offering_status:'not_listed',category:'UNLISTED',classes:null,exam_date:null,exam_slot:null});
    expect(picker.options.filter((x:any)=>x.offering_status==='listed').map((x:any)=>x.code)).toEqual(['ACC1101','ACC3255']);
    expect(picker.windows.term_start).toBe('2026-11-21');
    expect((await get('/api/today')).lectureStatus).toBe('unverified');
  });
  it('keeps calendar finals and the 22 exact regional e-Testing days separate from central days',async()=>{
    const w=termExamWindows(db,'2/69','regional');
    expect(w.etesting?.exam_start).toBe('2027-01-09');expect(w.etesting?.exam_dates).toHaveLength(22);
    expect(w.etesting?.exam_dates).not.toContain('2027-01-12');
    const jan=await get('/api/calendar?month=2027-01');
    expect(jan.events['2027-01-09'].some((e:any)=>e.etesting_kind==='testing')).toBe(true);
    expect((jan.events['2027-01-12']??[]).some((e:any)=>e.etesting_kind==='testing')).toBe(false);
    const march=await get('/api/calendar?month=2027-03');
    expect(march.events['2027-03-28'].some((e:any)=>e.type==='exam'&&e.course_code==='ACC1101'&&e.start_time==='13:00')).toBe(true);
    expect((march.events['2027-03-15']??[]).some((e:any)=>e.type==='exam'&&e.course_code==='ACC1101')).toBe(false);
    expect(march.lectureStatus).toBe('unverified');
  });
});

describe('unannounced exams',()=>{
  it('does not turn ACC3255’s blank official row into no exam',()=>{
    expect(courseExams(db,'2/69',['ACC3255']).ACC3255).toMatchObject({exam_date:null,exam_note:null,exam_status:'unconfirmed'});
  });
  it('allows a student-confirmed date when the official date is unknown, and protects a dated official final',async()=>{
    as=central;
    const save=await fetch(base+'/api/my-exams/ACC3255',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({exam_date:'2027-03-30',start_time:'09:00',end_time:'11:00'})});
    expect(save.status).toBe(200);
    expect(myExams(db,central,'2/69','2027-01-01').find(e=>e.course_code==='ACC3255')?.own?.date).toBe('2027-03-30');
    const official=await fetch(base+'/api/my-exams/ACC1101',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({exam_date:'2027-03-30'})});
    expect(official.status).toBe(400);
  });
});

it('saves real registrations with unmet prerequisites as non-blocking warnings without changing legacy registration behavior',async()=>{
  const id='test-current-curriculum';
  db.prepare("INSERT INTO programs(id,faculty_id,code,name_th,name_en,campus) VALUES(?,'fac-bus','TESTCURR','ทดสอบ','Curriculum fixture','central')").run(id);
  const definition:CurriculumProgram={id,facultyId:'fac-bus',facultyName_th:'ทดสอบ',facultyName_en:'Test',name_th:'ทดสอบ',name_en:'Test',degree:'BBA',campus:'central',totalCredits:6,cohort:{entryFrom:2569},sources:[],tracks:[{id:'standard',name_th:'ทดสอบ',name_en:'Test',requirements:[{id:'required',name_th:'วิชาบังคับ',name_en:'Required',category:'MAJOR_REQ',credits:6,kind:'required',codes:['ACC1101','MKT2101']}],rules:[{code:'MKT2101',prerequisite:{course:'ACC1101'}}],plan:[]}]};
  db.prepare('INSERT INTO curriculum_programs(program_id,definition_json) VALUES(?,?)').run(id,JSON.stringify(definition));
  const user=findOrCreateUser(db,{email:'prerequisite-fixture@test'});
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year='69',curriculum_track='standard' WHERE user_id=?").run(id,user);as=user;
  const r=await fetch(base+'/api/term-courses',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({codes:['MKT2101']})});
  expect(r.status).toBe(200);
  const body = await r.json() as any;
  expect(body.chosen).toEqual(['MKT2101']);
  expect(body.warnings).toEqual([{code:'MKT2101',reasons:['ACC1101'],kind:'eligibility'}]);
  expect(db.prepare('SELECT course_code FROM plan_items WHERE user_id=?').all(user)).toEqual([{course_code:'MKT2101'}]);
  as=central;
  const legacy=await fetch(base+'/api/term-courses',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({codes:['MKT2101']})});
  expect(legacy.status).toBe(200);
  expect((await legacy.json() as any).warnings).toEqual([]);
});

it('saves and filters chosen course sections across timetable and calendar while preserving them on legacy PUTs',async()=>{
  const user=findOrCreateUser(db,{email:'section-picker@test'});
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id='law',entry_year='69',entry_term='1',onboarded=1 WHERE user_id=?").run(user);
  as=user;
  // Save without choosing a section: both SEC. 1 and SEC. 2 appear with their section labels.
  const allRes=await fetch(base+'/api/term-courses',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({codes:['LAW1101']})});
  expect(allRes.status).toBe(200);
  const weekAll=await (await fetch(base+'/api/schedule/week')).json() as any;
  expect(weekAll.classes.map((c:any)=>c.section).sort()).toEqual(['SEC. 1','SEC. 2']);

  // Pick SEC. 1: only SEC. 1 appears on /api/schedule/week and /api/calendar.
  const sec1Res=await fetch(base+'/api/term-courses',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({codes:['LAW1101'],sections:{LAW1101:'SEC. 1'}})});
  expect(sec1Res.status).toBe(200);
  expect((await sec1Res.json() as any).chosenSections).toEqual({LAW1101:'SEC. 1'});
  const weekSec1=await (await fetch(base+'/api/schedule/week')).json() as any;
  expect(weekSec1.classes).toHaveLength(1);
  expect(weekSec1.classes[0]).toMatchObject({course_code:'LAW1101',section:'SEC. 1',weekday:3});
  const cal=await (await fetch(base+'/api/calendar?month=2026-12')).json() as any;
  const classEvents=Object.values(cal.events).flat().filter((e:any)=>e.type==='class');
  expect(classEvents.length).toBeGreaterThan(0);
  expect(classEvents.every((e:any)=>e.section==='SEC. 1')).toBe(true);

  // Saving codes without a `sections` object preserves the chosen section.
  const preserveRes=await fetch(base+'/api/term-courses',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({codes:['LAW1101','LAW1102']})});
  expect(preserveRes.status).toBe(200);
  expect((await preserveRes.json() as any).chosenSections).toEqual({LAW1101:'SEC. 1'});
});

it('returns legacy term-courses options from offerings, class_sessions fallback, and exams',async()=>{
  db.prepare("INSERT OR IGNORE INTO courses(code,name_th,name_en,credits,category) VALUES('TST8001','วิชาทดสอบ','Session Fallback',3,'FREE')").run();
  db.prepare("INSERT INTO class_sessions(course_code,term_id,weekday,start_time,end_time,room,kind) VALUES('TST8001','2/69',1,'09:30','11:20','VKB101','SEC. 1')").run();
  db.prepare("INSERT INTO class_sessions(course_code,term_id,weekday,start_time,end_time,room,kind) VALUES('TST8001','2/69',3,'13:30','15:20','VKB102','SEC. 2')").run();
  db.prepare("INSERT OR IGNORE INTO courses(code,name_th,name_en,credits,category) VALUES('TST8002','วิชาสอบอย่างเดียว','Exam Only',3,'FREE')").run();
  db.prepare("INSERT INTO exams(course_code,term_id,datetime_start,datetime_end,slot,location) VALUES('TST8002','2/69','2027-03-20T09:30:00+07:00','2027-03-20T12:00:00+07:00','A',NULL)").run();
  const picker=await get('/api/term-courses',central);
  const acc=picker.options.find((o:any)=>o.code==='ACC1101');
  expect(acc).toMatchObject({code:'ACC1101',exam_date:'2027-03-15',exam_slot:'A',class_status:'known'});
  const fallback=picker.options.find((o:any)=>o.code==='TST8001');
  expect(fallback).toMatchObject({code:'TST8001',classes:'1 09:30-11:20|SEC. 1;3 13:30-15:20|SEC. 2',class_status:'known'});
  expect(picker.options.some((o:any)=>o.code==='TST8002')).toBe(true);
});
