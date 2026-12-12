import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { createApiRouter, termCourses } from '../src/api.js';
import { createProfileCatalogRouter } from '../src/profileCatalog.js';
import { createTrailRouter } from '../src/trailRoutes.js';
import { createStudyPlanRouter } from '../src/studyplan.js';
import { createMyExamsRouter } from '../src/myExams.js';
import { curriculumView } from '../src/curriculum/service.js';

let db:DB, server:Server, base:string, serial=0;
beforeAll(async()=>{
  vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-12-05T10:00:00Z'));
  db=openDb(':memory:');seedDatabase(db,{reset:false});
  const app=express();app.use(express.json());
  app.use((req,_res,next)=>{req.user={id:String(req.headers['x-student'])} as Express.User;next();});
  for(const router of [createApiRouter(db),createProfileCatalogRouter(db),createTrailRouter(db),createStudyPlanRouter(db),createMyExamsRouter(db)])app.use('/api',router);
  server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(()=>{server?.close();db?.close();vi.useRealTimers();});
function student(programme:string,year='67',track:string|null=null){
  const id=findOrCreateUser(db,{email:`older-courses-${++serial}@example.test`});
  db.prepare('UPDATE user_profiles SET university_id=\'ru\',program_id=?,entry_year=?,curriculum_track=?,onboarded=1 WHERE user_id=?').run(programme,year,track,id);
  return id;
}
async function request(user:string,path:string,body?:unknown,method='PUT'){
  const r=await fetch(base+path,{method:body===undefined?'GET':method,headers:{'content-type':'application/json','x-student':user},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:r.status,body:await r.json() as any};
}
const personas=[['law','61',null],['political-science','64','international-relations'],['central-education-education','64','english']] as const;

describe('current-term enrollment is independent of historical degree verification',()=>{
  it.each(personas)('%s older entrant can select courses, see lectures/exams and generate a reading plan',async(programme,year,track)=>{
    const user=student(programme,year,track);
    expect((await request(user,'/profile')).body.curriculum_support.status).toBe('unsupported_cohort');
    const offerings=db.prepare("SELECT course_code FROM term_offerings WHERE term_id='2/69' ORDER BY course_code").all() as {course_code:string}[];
    const picker=(await request(user,'/term-courses')).body;
    expect(picker.planningState).toBe('UNSUPPORTED_COHORT');
    expect(picker.options.map((o:any)=>o.code)).toEqual(offerings.map(o=>o.course_code));
    expect(picker.groups).toEqual([{id:'CURRENT_OFFERINGS',category:'OFFERED',name_th:'วิชาที่เปิดสอนเทอมนี้',name_en:'Courses offered this term'}]);
    expect(picker.options.every((o:any)=>o.category==='OFFERED'&&o.curriculum_groups.length===0)).toBe(true);
    const course=picker.options.find((o:any)=>o.classes&&o.exam_date&&o.exam_slot);
    expect(course).toBeTruthy();
    expect((await request(user,'/term-courses',{codes:[course.code]})).status).toBe(200);
    expect((await request(user,'/schedule/week')).body.classes.some((c:any)=>c.course_code===course.code)).toBe(true);
    expect((await request(user,'/exams')).body.exams).toContainEqual(expect.objectContaining({course_code:course.code,date:course.exam_date,slot:course.exam_slot}));
    expect((await request(user,'/my-exams')).body.exams.some((e:any)=>e.course_code===course.code)).toBe(true);
    db.prepare("INSERT INTO chapters(user_id,course_code,name,sort_order,created_at,page_count) VALUES (?,?,'Synthetic chapter',1,'2026-12-05',20)").run(user,course.code);
    expect((await request(user,'/studyplan/courses')).body.courses.some((c:any)=>c.course_code===course.code)).toBe(true);
    const generated=await request(user,'/studyplan/generate',{},'POST');expect(generated.status).toBe(200);expect(generated.body.taskCount).toBeGreaterThan(0);
    expect((await request(user,'/trail')).body).toMatchObject({available:false,reason:'UNSUPPORTED_COHORT'});
    expect((await request(user,'/trail/suggested')).body.codes).toEqual([]);
    expect(curriculumView(db,user)).toMatchObject({cohortSupported:false,groups:[],tracks:[],trackId:null});
    expect((await request(user,'/term-courses',{codes:[]})).status).toBe(200);
    expect((await request(user,'/schedule/week')).body.classes).toEqual([]);
  });
  it.each([['reg-law','64'],['reg-mgt','61'],['reg-cdm','64'],['reg-pa','64']] as const)('%s lists only its campus offerings and preserves regional exam clocks',async (programme, unsupportedYear)=>{
    const user=student(programme, unsupportedYear);
    const offerings=db.prepare("SELECT course_code,exam_date,exam_start,exam_end FROM regional_term_offerings WHERE term_id='2/69' ORDER BY course_code").all() as any[];
    const picker=(await request(user,'/term-courses')).body;
    expect(picker.campus).toBe('regional');expect(picker.options.map((o:any)=>o.code)).toEqual(offerings.map(o=>o.course_code));
    for(const code of ['LAW2015','MCS1450','MCS3251','MCS3281','MCS4160','MCS4190'])expect(picker.options.find((o:any)=>o.code===code)).toMatchObject({credits:3,category:'OFFERED'});
    const course=offerings.find(o=>o.exam_date&&o.exam_start&&o.exam_end);
    expect((await request(user,'/term-courses',{codes:[course.course_code]})).status).toBe(200);
    const exams=(await request(user,'/exams')).body.exams;
    expect(exams).toHaveLength(1);expect(exams[0].start).toBe(`${course.exam_date}T${course.exam_start}:00+07:00`);
    expect(exams[0].end).toBe(`${course.exam_date}T${course.exam_end}:00+07:00`);
    const centralOnly=db.prepare("SELECT course_code FROM term_offerings WHERE term_id='2/69' AND course_code NOT IN (SELECT course_code FROM regional_term_offerings WHERE term_id='2/69') LIMIT 1").get() as {course_code:string};
    expect((await request(user,'/term-courses',{codes:[centralOnly.course_code]})).status).toBe(400);
    expect(termCourses(db,user,'2/69')).toEqual([course.course_code]);
  });
  it('keeps invalid saves atomic and warns without blocking approved over-limit registrations',async()=>{
    const user=student('law','61');
    expect((await request(user,'/term-courses',{codes:['RAM1101']})).status).toBe(200);
    db.prepare("INSERT INTO passed_courses(user_id,course_code,term_id) VALUES (?,'RAM1111','1/67')").run(user);
    for(const codes of [['ZZZ9999'],['RAM1111']])expect((await request(user,'/term-courses',{codes})).status).toBe(400);
    expect(termCourses(db,user,'2/69')).toEqual(['RAM1101']);
    const tooMany=(db.prepare("SELECT c.code FROM courses c JOIN term_offerings o ON o.course_code=c.code WHERE o.term_id='2/69' AND c.credits=3 LIMIT 8").all() as {code:string}[]).map(c=>c.code);
    const saved=await request(user,'/term-courses',{codes:tooMany});
    expect(saved.status).toBe(200);
    expect(saved.body.warnings).toEqual([expect.objectContaining({kind:'credit_limit'})]);
    expect(termCourses(db,user,'2/69').sort()).toEqual([...tooMany].sort());
  });
  it('keeps verified curriculum grouping and the missing-track requirement unchanged',async()=>{
    const law=student('law','69'),picker=(await request(law,'/term-courses')).body;
    expect(picker.planningState).toBe('READY');expect(picker.options.find((o:any)=>o.code==='LAW1102').category).toBe('MAJOR_REQ');
    expect(picker.groups.some((g:any)=>g.id==='CURRENT_OFFERINGS')).toBe(false);
    const politics=student('political-science','69');
    expect((await request(politics,'/term-courses')).body).toMatchObject({planningState:'CHOOSE_TRACK',options:[]});
    expect((await request(politics,'/term-courses',{codes:['RAM1101']})).status).toBe(400);
  });
  it('includes formerly uncatalogued official offerings without widening verified degree pools',async()=>{
    const older=student('law','61'),picker=(await request(older,'/term-courses')).body;
    const added=picker.options.find((o:any)=>o.code==='ANT4068');
    expect(added).toMatchObject({credits:3,name_en:'Business Anthropology',category:'OFFERED'});
    const dated=picker.options.find((o:any)=>o.classes&&o.exam_date&&db.prepare('SELECT 1 FROM courses WHERE code=? AND catalogue_only=1').get(o.code));
    expect(dated).toBeTruthy();expect((await request(older,'/term-courses',{codes:[dated.code]})).status).toBe(200);
    expect((await request(older,'/schedule/week')).body.classes.some((c:any)=>c.course_code===dated.code)).toBe(true);
    expect((await request(older,'/exams')).body.exams.some((e:any)=>e.course_code===dated.code&&e.date===dated.exam_date)).toBe(true);
    expect((await request(older,'/studyplan/courses')).body.courses.some((c:any)=>c.course_code===dated.code)).toBe(true);
    const supported=student('law','69'),catalogue=(await request(supported,'/catalog/courses')).body;
    expect(catalogue.some((c:any)=>c.code==='ANT4068')).toBe(false);
  });
});
