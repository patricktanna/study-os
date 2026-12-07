import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createProfileCatalogRouter } from "../src/profileCatalog.js";
import { createCurriculumRouter } from "../src/curriculum/routes.js";
import { curriculumPayload } from "../src/curriculum/payload.js";
import type { Campus, CurriculumProgram } from "../src/curriculum/types.js";

let db: DB, server: Server, base = "", userId = "";
let seq = 0;
const centralId = "fixture-central-science", regionalId = "fixture-regional-business";
function programme(id: string, campus: Campus, facultyId: string): CurriculumProgram {
  return { id, campus, facultyId, facultyName_th: "คณะทดสอบ", facultyName_en: "Test faculty", name_th: "หลักสูตรทดสอบ", name_en: "Test programme", degree: "BSc", totalCredits: 5,
    cohort: { entryFrom: 2569, entryTo: 2569 }, sources: [], tracks: [{ id: "standard", name_th: "แผนทดสอบ", name_en: "Standard", rules: [], plan: [],
      requirements: [{ id: "required", name_th: "วิชาบังคับ", name_en: "Required", category: "MAJOR_REQ", kind: "required", codes: ["ACC1101"], credits: 3 },
        { id: "free", name_th: "เลือกเสรี", name_en: "Free", category: "FREE", kind: "pool", codes: ["ZZZ1001"], credits: 2 },
        { id: "placement", name_th: "ฝึกงาน", name_en: "Placement", category: "NON_CREDIT", kind: "required", codes: ["ZZZ3001"], credits: 0 }] }] };
}
beforeAll(async () => {
  db = openDb(":memory:"); seedDatabase(db, { reset: false });
  db.prepare("INSERT OR IGNORE INTO faculties(id,code,name_th,name_en) VALUES('fixture-fac-sci','FIXSCI','วิทยาศาสตร์ทดสอบ','Science fixture')").run();
  for (const p of [programme(centralId, "central", "fixture-fac-sci"), programme(regionalId, "regional", "fac-bus")]) {
    db.prepare("INSERT INTO programs(id,faculty_id,code,name_th,name_en,degree,total_credits,campus) VALUES(?,?,?,?,?,?,?,?)")
      .run(p.id,p.facultyId,p.id,p.name_th,p.name_en,p.degree,p.totalCredits,p.campus);
    db.prepare("INSERT INTO curriculum_programs(program_id,definition_json) VALUES(?,?)").run(p.id,JSON.stringify(p));
  }
  db.prepare("INSERT INTO courses(code,name_th,name_en,credits,category) VALUES('ZZZ1001','วิชาเลือกทดสอบ','Cross-faculty fixture',2,'FREE'),('ZZZ3001','ฝึกงานทดสอบ','Zero-credit fixture',0,'FREE')").run();
  db.prepare("INSERT INTO etesting_courses(course_code,term_id) VALUES('ZZZ1001','2/69'),('ZZZ3001','2/69')").run();
  db.prepare("INSERT INTO term_offerings(term_id,course_code,credits,name_en,sessions) VALUES('2/69','ZZZ1001',2,'Free/minor fixture','[]'),('2/69','ZZZ3001',0,'Central-only fixture','[]')").run();
  db.prepare("INSERT INTO regional_term_offerings(term_id,course_code,credits,name_en,sessions) VALUES('2/69','ZZZ1001',2,'Free/minor fixture','[]')").run();
  const app = express(); app.use(express.json());
  app.use((req,_res,next) => { (req as unknown as {user:{id:string}}).user={id:userId}; next(); });
  app.use("/api",createProfileCatalogRouter(db)); app.use("/api",createCurriculumRouter(db));
  server = app.listen(0,"127.0.0.1"); await new Promise(resolve=>server.once("listening",resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(()=>{server?.close();db?.close();});
function freshUser() {
  userId = findOrCreateUser(db,{email:`profile-fixture-${++seq}@test`});
  db.prepare("UPDATE user_profiles SET university_id='ru', faculty_id='fac-bus', program_id='bus-acc', entry_year='68' WHERE user_id=?").run(userId);
  return userId;
}
const get = async(path:string) => { const r=await fetch(base+path);expect(r.status).toBe(200);return r.json() as Promise<any>; };
const put = async(body:unknown) => fetch(base+"/api/profile",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
const stored = () => db.prepare("SELECT * FROM user_profiles WHERE user_id=?").get(userId) as any;

describe("published campus catalogues",()=>{
  it("derives the eight entry years from the configured academic term, including summer (IDs 62–69 in 2/69)",async()=>{
    freshUser();
    expect(await get("/api/catalog/entry-years")).toEqual({years:[2569,2568,2567,2566,2565,2564,2563,2562],currentTerm:"2/69"});
    try {
      db.prepare("UPDATE settings SET value='S/69' WHERE key='current_term_id'").run();
      expect(await get("/api/catalog/entry-years")).toEqual({years:[2569,2568,2567,2566,2565,2564,2563,2562],currentTerm:"S/69"});
      db.prepare("UPDATE settings SET value='1/70' WHERE key='current_term_id'").run();
      expect(await get("/api/catalog/entry-years")).toEqual({years:[2570,2569,2568,2567,2566,2565,2564,2563],currentTerm:"1/70"});
      expect((await put({entry_year:"2570"})).status).toBe(200);
      expect((await put({entry_year:"2562"})).status).toBe(400);
    } finally { db.prepare("UPDATE settings SET value='2/69' WHERE key='current_term_id'").run(); }
  });
  it("filters faculties/programmes by campus and faculty while exposing cohort metadata",async()=>{
    freshUser();
    const all = await get("/api/catalog/programs");
    expect(all.find((p:any)=>p.id===centralId)).toMatchObject({campus:"central",entry_from:2569,entry_to:2569});
    expect(all.find((p:any)=>p.id==="bus-acc")).toMatchObject({campus:"central",entry_from:null,entry_to:null});
    const regional = await get("/api/catalog/programs?campus=regional&faculty_id=fac-bus");
    expect(regional.some((p:any)=>p.id===regionalId)).toBe(true);
    expect(regional.every((p:any)=>p.campus==="regional"&&p.faculty_id==="fac-bus")).toBe(true);
    const faculties = await get("/api/catalog/faculties?campus=regional");
    expect(faculties.some((f:any)=>f.id==="fac-bus")).toBe(true);
    expect(faculties.some((f:any)=>f.id==="fixture-fac-sci")).toBe(false);
    expect((await fetch(base+"/api/catalog/programs?campus=unknown")).status).toBe(400);
  });
  it("exposes cross-faculty and zero-credit choices for versioned curricula, retaining legacy memberships",async()=>{
    freshUser();
    const published = await get(`/api/catalog/courses?program_id=${centralId}`);
    expect(published.find((c:any)=>c.code==="ZZZ1001")).toMatchObject({name_th:"วิชาเลือกทดสอบ",name_en:"Cross-faculty fixture",credits:2,category:"FREE",choose_group:null});
    expect(published.find((c:any)=>c.code==="ZZZ3001").credits).toBe(0);
    expect(published.find((c:any)=>c.code==="ACC1101").category).toBe("MAJOR_REQ");
    expect(published.some((c:any)=>c.code==="MKT2101")).toBe(false);
    const legacy = await get("/api/catalog/courses");
    expect(legacy.some((c:any)=>c.code==="ACC1101")).toBe(true);
    expect(legacy.some((c:any)=>c.code==="ZZZ1001")).toBe(false);
    expect(await get("/api/catalog/courses?program_id=not-published")).toEqual([]);
  });
});

it("offers e-Testing for minor/free courses outside flat membership and uses only the student's campus offerings and dates",async()=>{
  freshUser();expect((await put({program_id:centralId,entry_year:"2569"})).status).toBe(200);
  const central=await get("/api/etesting");
  expect(central.courses.some((c:any)=>c.course_code==="ZZZ1001")).toBe(true);
  expect(central.courses.some((c:any)=>c.course_code==="ZZZ3001")).toBe(true);
  expect(central.schedule.exam_start).toBe("2027-01-12");
  expect((await put({program_id:regionalId,entry_year:"2569"})).status).toBe(200);
  const regional=await get("/api/etesting");
  expect(regional.courses.some((c:any)=>c.course_code==="ZZZ1001")).toBe(true);
  expect(regional.courses.some((c:any)=>c.course_code==="ZZZ3001")).toBe(false);
  expect(regional).toMatchObject({campus:"regional",schedule:{campus:"regional",exam_start:"2027-01-09"}});
  expect(regional.schedule.exam_dates).toHaveLength(22);expect(regional.schedule.exam_dates).not.toContain("2027-01-12");
  expect((await put({program_id:"bus-acc",entry_year:"2568"})).status).toBe(200);
  expect((await get("/api/etesting")).courses.some((c:any)=>c.course_code==="ZZZ1001")).toBe(false);
});

describe("programme profile changes",()=>{
  it("returns the programme’s campus and exposes the mounted curriculum route",async()=>{
    freshUser();
    expect((await put({program_id:regionalId,faculty_id:"fac-bus",campus:"regional",entry_year:"2569"})).status).toBe(200);
    expect(await get("/api/profile")).toMatchObject({program_id:regionalId,campus:"regional",entry_year:"69"});
    expect(await get("/api/curriculum")).toMatchObject({programme:{id:regionalId,campus:"regional"},cohortSupported:true,trackId:"standard"});
  });
  it("resets only curriculum choices, preserving grades, passed courses, registrations, notes and planning preferences",async()=>{
    const own = freshUser();
    const other = findOrCreateUser(db,{email:"profile-other@test"});
    db.prepare("UPDATE user_profiles SET curriculum_track='old-track',curriculum_selections='{\"minor\":\"old-minor\"}',curriculum_approvals='[\"old-consent\"]',curriculum_preferences='[\"ACC1101\"]',trail_target='2/72',trail_summers=1,trail_max=18,target_years=5 WHERE user_id=?").run(own);
    db.prepare("INSERT INTO passed_courses(user_id,course_code,grade) VALUES(?,'ACC1101','A')").run(own);
    db.prepare("INSERT INTO enrollments(user_id,course_code,term_id,status,grade) VALUES(?,'MKT2101','2/69','FAILED','F')").run(own);
    db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES(?,'2/69','MKT2101')").run(own);
    db.prepare("INSERT INTO notes(user_id,course_code,created_at,title,raw_text) VALUES(?,'ACC1101','2026-12-04','Keep me','Student note')").run(own);
    const otherBefore=db.prepare("SELECT * FROM user_profiles WHERE user_id=?").get(other);
    const records = () => Object.fromEntries(["passed_courses","enrollments","plan_items","notes"].map(t=>[t,db.prepare(`SELECT * FROM ${t} WHERE user_id=?`).all(own)]));
    const before=records();
    expect((await put({program_id:centralId,campus:"central",entry_year:"69"})).status).toBe(200);
    expect(stored()).toMatchObject({faculty_id:"fixture-fac-sci",program_id:centralId,curriculum_track:null,curriculum_selections:"{}",curriculum_approvals:"[]",curriculum_preferences:"[]",trail_target:"2/72",trail_summers:1,trail_max:18,target_years:5});
    expect(records()).toEqual(before);
    expect(db.prepare("SELECT * FROM user_profiles WHERE user_id=?").get(other)).toEqual(otherBefore);
  });
  it("keeps choices when the programme is unchanged and normalizes supported entry years",async()=>{
    freshUser();expect((await put({program_id:centralId,entry_year:"2569"})).status).toBe(200);
    db.prepare("UPDATE user_profiles SET curriculum_track='standard',curriculum_selections='{\"choice\":\"saved\"}',curriculum_approvals='[\"saved\"]',curriculum_preferences='[\"ACC1101\"]' WHERE user_id=?").run(userId);
    for (const year of ["69","2569","๒๕๖๙","2026"]) {
      expect((await put({program_id:centralId,entry_year:year,entry_term:"2"})).status).toBe(200);
      expect(stored()).toMatchObject({entry_year:"69",curriculum_track:"standard",curriculum_selections:'{"choice":"saved"}',curriculum_approvals:'["saved"]',curriculum_preferences:'["ACC1101"]'});
    }
  });
  it("rejects invalid/out-of-window years, campus/faculty mismatches and unknown programmes without changing the profile",async()=>{
    freshUser();const before=stored();
    for(const body of [
      {program_id:centralId,entry_year:"2561"}, {program_id:centralId,entry_year:"2570"},
      {program_id:centralId,entry_year:""}, {finish_onboarding:"false"},
      {program_id:centralId,entry_year:"2569",campus:"regional"},
      {program_id:centralId,entry_year:"2569",faculty_id:"fac-bus"},
      {program_id:"unpublished-programme",entry_year:"2569"}, {program_id:centralId,entry_year:"bad"},
    ]) { expect((await put(body)).status).toBe(400);expect(stored()).toEqual(before); }
  });
  it("accepts all eight entry years (IDs 62–69) without claiming an unverified curriculum applies",async()=>{
    freshUser();
    db.prepare("INSERT INTO passed_courses(user_id,course_code,grade) VALUES(?,'ACC1101','A')").run(userId);
    for(const year of [2562,2563,2564,2565,2566,2567,2568,2569]) {
      const response=await put({program_id:centralId,entry_year:String(year)});
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ok:true,curriculum_support:{status:year===2569?"verified":"unsupported_cohort",entryYear:year,entryFrom:2569,entryTo:2569}});
      expect(stored()).toMatchObject({entry_year:String(year).slice(2),onboarded:1});
      const view=await get("/api/curriculum");
      expect(view.cohortSupported).toBe(year===2569);
      if(year!==2569) {
        expect(view).toMatchObject({entryYear:year,trackId:null,tracks:[],choices:[],approvalOptions:[],groups:[],notes:[]});
        expect(curriculumPayload(db,userId)).toMatchObject({available:false,reason:"UNSUPPORTED_COHORT"});
        expect(curriculumPayload(db,userId)).not.toHaveProperty("trail");
      }
    }
    expect(db.prepare("SELECT course_code,grade FROM passed_courses WHERE user_id=?").all(userId)).toEqual([{course_code:"ACC1101",grade:"A"}]);
    expect((await get("/api/profile")).curriculum_support.status).toBe("verified");
  });
  it("saves an unverified profile draft before history and completes onboarding only when requested",async()=>{
    userId=findOrCreateUser(db,{email:`onboard-draft-${++seq}@test`});
    expect((await put({university_id:"ru",program_id:centralId,entry_year:"2565",finish_onboarding:false})).status).toBe(200);
    expect(stored()).toMatchObject({entry_year:"65",program_id:centralId,onboarded:0});
    expect((await get("/api/profile")).curriculum_support).toMatchObject({status:"unsupported_cohort",entryYear:2565});
    expect((await put({finish_onboarding:true})).status).toBe(200);
    expect(stored().onboarded).toBe(1);
    expect((await put({finish_onboarding:false})).status).toBe(200);
    expect(stored().onboarded).toBe(1);
  });
  it("preserves an existing older year but does not accept a different older year",async()=>{
    freshUser();db.prepare("UPDATE user_profiles SET entry_year='61' WHERE user_id=?").run(userId);
    expect((await put({program_id:centralId,entry_year:"2561"})).status).toBe(200);
    expect((await put({entry_term:"2"})).status).toBe(200);
    expect(stored()).toMatchObject({entry_year:"61",entry_term:"2"});
    const before=stored();
    expect((await put({entry_year:"2560"})).status).toBe(400);
    expect(stored()).toEqual(before);
  });
  it("stops serving a previous RU curriculum and implicit course catalogue after changing university",async()=>{
    freshUser();expect((await put({program_id:centralId,entry_year:"2569"})).status).toBe(200);
    expect((await get("/api/curriculum")).programme.id).toBe(centralId);
    expect((await put({university_id:"cu",entry_year:"2568"})).status).toBe(200);
    expect(await get("/api/curriculum")).toBeNull();
    expect(await get("/api/catalog/courses")).toEqual([]);
    expect(await get("/api/etesting")).toEqual({schedule:null,courses:[]});
    expect(stored().program_id).toBe(centralId);
  });
  it("keeps legacy cohorts and onboarding without a university catalogue available",async()=>{
    freshUser();expect((await put({program_id:"bus-acc",entry_year:"2566",campus:"central"})).status).toBe(200);
    expect(stored().entry_year).toBe("66");
    userId=findOrCreateUser(db,{email:"no-catalogue-profile@test"});
    expect((await put({university_id:"cu",entry_year:"2568",entry_term:"1"})).status).toBe(200);
    expect(stored()).toMatchObject({university_id:"cu",entry_year:"68",onboarded:1});
  });
  it("keeps non-RU entry years optional and does not impose the RU five-year window",async()=>{
    userId=findOrCreateUser(db,{email:`non-ru-entry-${++seq}@test`});
    db.prepare("UPDATE user_profiles SET entry_year=NULL WHERE user_id=?").run(userId);
    expect((await put({university_id:"cu"})).status).toBe(200);
    expect(stored()).toMatchObject({university_id:"cu",entry_year:null,onboarded:1});
    expect((await put({entry_year:""})).status).toBe(200);
    expect((await put({entry_year:"2560"})).status).toBe(200);
    const blank=await put({entry_year:""});
    expect(blank.status).toBe(200);
    expect(await blank.json()).toMatchObject({curriculum_support:{status:"not_applicable",entryYear:2560}});
    expect(stored().entry_year).toBe("60");
    const before=stored();
    expect((await put({entry_year:"bad"})).status).toBe(400);expect(stored()).toEqual(before);
  });
  it("requires a real RU entry year to finish but allows an incomplete profile draft",async()=>{
    userId=findOrCreateUser(db,{email:`ru-missing-entry-${++seq}@test`});
    db.prepare("UPDATE user_profiles SET entry_year=NULL WHERE user_id=?").run(userId);
    expect((await put({university_id:"ru",program_id:centralId,finish_onboarding:false})).status).toBe(200);
    expect(stored()).toMatchObject({program_id:centralId,entry_year:null,onboarded:0});
    expect((await put({finish_onboarding:true})).status).toBe(400);
    expect(stored().onboarded).toBe(0);
  });
});
