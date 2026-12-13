import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createCurriculumRouter } from "../src/curriculum/routes.js";
import { curriculumPayload } from "../src/curriculum/payload.js";
import { approvalOptions, curriculumInput, curriculumState, validateRegistration } from "../src/curriculum/service.js";
import { createTrailRouter, loadTrailInput, trailGoal, failEffect } from "../src/trailRoutes.js";
import { passedCreditsByCategory, resultRecords, setPassedList } from "../src/results.js";
import { termIndex } from "../src/trail.js";
import type { CurriculumProgram, Requirement } from "../src/curriculum/types.js";

let db: DB, server: Server, base = "", as = "", serial = 0;
const NOW = "2/69";
const requirement = (id: string, category: Requirement["category"], credits: number, codes: string[], kind: "required" | "pool" = "required"): Requirement => ({ id, name_th: id, name_en: id, category, credits, codes, kind });
const programme: CurriculumProgram = {
  id: "route-central", facultyId: "fac-route", facultyName_th: "ทดสอบ", facultyName_en: "Test faculty", name_th: "หลักสูตรทดสอบ", name_en: "Test programme", degree: "BA", campus: "central", totalCredits: 11,
  cohort: { entryFrom: 2569, entryTo: 2569 }, sources: [{ url: "https://www.ru.ac.th/", pages: [1] }],
  tracks: ["a", "b"].map(id => ({ id, name_th: id, name_en: id,
    requirements: [requirement("major", "MAJOR_REQ", 2, ["TST1001"]), requirement("language", "GE", 3, ["TST1002", "TST1005"], "pool"), requirement("zero", "NON_CREDIT", 0, ["TST1003"]),
      { id: "minor", name_th: "วิชาโท", name_en: "Minor", category: "MINOR", credits: 3, kind: "minor", allowedMinorIds: ["route-minor", "route-other", "route-excluded"] },
      requirement("free", "FREE", 3, ["TST1008", "TST1009"], "pool")],
    rules: [{ code: "TST1001", consent: { id: "route-admission", name_th: "ยืนยันการรับเข้า", name_en: "Admission confirmed" } }, { code: "TST1005", corequisite: { course: "TST1002" } }, { code: "TST1009", prerequisite: { registeredCredits: { credits: 6 } } }],
    plan: [{ year: 1, semester: "1", code: "TST1001" }, { year: 1, semester: "2", code: "TST1003" }],
  })),
};
beforeAll(async () => {
  db = openDb(":memory:"); seedDatabase(db, { reset: false });
  db.prepare("INSERT INTO faculties (id,code,name_th,name_en) VALUES ('fac-route','ROUTE','ทดสอบ','Test')").run();
  for (const [suffix, credits] of [[1,2],[2,3],[3,0],[4,3],[5,3],[6,3],[7,3],[8,3],[9,3]]) db.prepare("INSERT INTO courses (code,name_th,name_en,credits,category) VALUES (?,?,?,?, 'FREE')").run(`TST100${suffix}`, `วิชา ${suffix}`, `Test ${suffix}`, credits);
  for (const campus of ["central", "regional"] as const) {
    const p = { ...programme, id: `route-${campus}`, campus };
    db.prepare("INSERT INTO programs (id,faculty_id,code,name_th,name_en,degree,total_credits,campus) VALUES (?,?,?,?,?,?,?,?)").run(p.id,p.facultyId,p.id,p.name_th,p.name_en,p.degree,p.totalCredits,p.campus);
    db.prepare("INSERT INTO curriculum_programs (program_id,definition_json) VALUES (?,?)").run(p.id,JSON.stringify(p));
  }
  for (const [id, code, excluded] of [["route-minor","TST1004",false],["route-other","TST1006",false],["route-excluded","TST1007",true]] as const) {
    const minor = { id, name_th: id, name_en: id, facultyId: "fac-route", campuses: ["central","regional"], requirements: [requirement("required", "MINOR", 3, [code])], ...(excluded ? { excludedFacultyIds: ["fac-route"] } : {}), source: programme.sources[0] };
    db.prepare("INSERT INTO curriculum_minors (id,definition_json) VALUES (?,?)").run(id,JSON.stringify(minor));
  }
  db.prepare("INSERT OR REPLACE INTO regional_terms (term_id,start_date,lecture_status,source_url) VALUES (?, '2026-11-23','unverified','https://www.ru.ac.th/')").run(NOW);
  for (let i = 1; i <= 9; i++) {
    db.prepare("INSERT INTO regional_term_offerings (term_id,course_code,credits,exam_date,exam_slot,exam_start,exam_end) VALUES (?,?,?,?,?,?,?)").run(NOW,`TST100${i}`,i===1?2:i===3?0:3,`2027-03-${String(i+10).padStart(2,'0')}`,"A","09:00","11:30");
    db.prepare("INSERT INTO term_offerings (term_id,course_code,name_en,sessions,credits,exam_date,exam_slot) VALUES (?,?,'Test','[]',?,?,?)").run(NOW,`TST100${i}`,i===1?2:i===3?0:3,`2027-03-${String(i+10).padStart(2,'0')}`,"A");
  }
  const app = express(); app.use(express.json());
  app.use((req,_res,next) => { (req as unknown as { user: { id: string } }).user={id:as}; next(); });
  app.use("/api",createCurriculumRouter(db)); app.use("/api",createTrailRouter(db));
  server=app.listen(0,"127.0.0.1"); await new Promise(resolve=>server.once("listening",resolve));
  base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server?.close(); db?.close(); });
function student(campus = "central", track: string | null = "a", entry = "69") {
  const id = findOrCreateUser(db,{email:`curriculum-route-${++serial}@test`});
  db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id='fac-route',program_id=?,entry_year=?,curriculum_track=?,curriculum_selections=?,curriculum_approvals=?,trail_max=9,onboarded=1 WHERE user_id=?")
    .run(`route-${campus}`,entry,track,JSON.stringify({minor:"route-minor"}),JSON.stringify(["route-admission"]),id);
  return id;
}
const profile = (id:string) => db.prepare("SELECT curriculum_track,curriculum_selections,curriculum_approvals,curriculum_preferences FROM user_profiles WHERE user_id=?").get(id);
const valid = { trackId:"a", selections:{minor:"route-minor"}, approvals:["route-admission"], preferences:["TST1002"] };
async function request(id:string,path:string,body?:unknown) {
  as=id; const response=await fetch(`${base}/api/${path}`,body===undefined?undefined:{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
  return {status:response.status,body:await response.json() as any};
}

describe("curriculum choices and preserved student work", () => {
  it("counts a historical passed record as registered-credit evidence without requiring an enrollment row", () => {
    const id=student();
    db.prepare("INSERT INTO passed_courses(user_id,course_code,grade) VALUES(?,'TST1002','A')").run(id);
    expect(db.prepare("SELECT 1 FROM enrollments WHERE user_id=?").get(id)).toBeUndefined();
    expect(curriculumInput(db,id)!.registered).toContain("TST1002");
    expect(validateRegistration(db,id,["TST1009"])).toEqual([{code:"TST1009",reasons:["ต้องมีประวัติลงทะเบียน 6 หน่วยกิต"]}]);
    db.prepare("INSERT INTO passed_courses(user_id,course_code,grade) VALUES(?,'TST1004','A')").run(id);
    expect(db.prepare("SELECT 1 FROM enrollments WHERE user_id=?").get(id)).toBeUndefined();
    expect(validateRegistration(db,id,["TST1009"])).toEqual([]);
  });
  it("hides choices from another entry cohort and rejects saving them without changing stored study choices", async () => {
    const id=student("central","a","65"), before=profile(id);
    const view=(await request(id,"curriculum")).body;
    expect(view).toMatchObject({entryYear:2565,cohortSupported:false,tracks:[],trackId:null,choices:[],approvalOptions:[],approvals:[],groups:[],notes:[]});
    const result=await request(id,"curriculum",valid);
    expect(result.status).toBe(400);expect(result.body.code).toBe("UNSUPPORTED_COHORT");
    expect(profile(id)).toEqual(before);
  });
  it("does not use a future planned course to satisfy a current registered-credit gate", () => {
    const id=student();
    db.prepare("INSERT OR IGNORE INTO plan_terms (term_id,ord,max_credits,start_date) VALUES ('1/70',99,22,'2027-06-01')").run();
    db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,?,?)").run(id,"1/70","TST1002");
    expect(curriculumInput(db,id)!.registered).not.toContain("TST1002");
    expect(validateRegistration(db,id,["TST1009"])).toEqual([{code:"TST1009",reasons:["ต้องมีประวัติลงทะเบียน 6 หน่วยกิต"]}]);
    expect(validateRegistration(db,id,["TST1004","TST1009"])).toEqual([{code:"TST1009",reasons:["ต้องมีประวัติลงทะเบียน 6 หน่วยกิต"]}]);
  });
  it("exposes approval for an outside-degree prerequisite chain without listing every free-elective consent", () => {
    const state=curriculumState(db,student())!;
    state.resolved!.rules.push(
      {code:"TST1001",prerequisite:{concurrent:{course:"TST1007"}}},
      {code:"TST1007",corequisite:{course:"TST1006"}},
      {code:"TST1006",consent:{id:"preparatory-approval",name_th:"คณะอนุมัติวิชาเตรียม",name_en:"Preparatory approval"}},
      {code:"TST1008",consent:{id:"unrelated-free-approval",name_th:"วิชาเลือกอื่น",name_en:"Unrelated free elective"}},
    );
    const options=approvalOptions(state).map(a=>a.id);
    expect(options).toContain("preparatory-approval");expect(options).not.toContain("unrelated-free-approval");
  });
  it("rechecks a retained course when its co-requisite is removed from the replacement registration", () => {
    const id=student();
    for(const code of ["TST1002","TST1005"]) db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,?,?)").run(id,NOW,code);
    expect(validateRegistration(db,id,["TST1002","TST1005"])).toEqual([]);
    expect(validateRegistration(db,id,["TST1005"])).toEqual([{code:"TST1005",reasons:["TST1002"]}]);
    expect(validateRegistration(db,id,[])).toEqual([]);
  });
  it("preserves an existing registration on consent changes but refuses to save it without that consent", async () => {
    const id=student();db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,?,?)").run(id,NOW,"TST1001");
    expect(validateRegistration(db,id,["TST1001"])).toEqual([]);
    expect((await request(id,"curriculum",{...valid,approvals:[]})).status).toBe(200);
    expect(db.prepare("SELECT course_code FROM plan_items WHERE user_id=?").all(id)).toEqual([{course_code:"TST1001"}]);
    expect(validateRegistration(db,id,["TST1001"])).toEqual([{code:"TST1001",reasons:["ยืนยันการรับเข้า"]}]);
    expect(validateRegistration(db,id,[])).toEqual([]);
  });
  it("saves valid track/minor/preferences without changing grades or registrations", async () => {
    const id=student(); setPassedList(db,id,["TST1001"]);
    db.prepare("UPDATE passed_courses SET grade='A' WHERE user_id=?").run(id);
    db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,?,?)").run(id,NOW,"TST1002");
    const results=resultRecords(db,id), registration=db.prepare("SELECT * FROM plan_items WHERE user_id=?").all(id);
    const response=await request(id,"curriculum",{...valid,trackId:"b",selections:{minor:"route-other"}});
    expect(response.status).toBe(200); expect(response.body.trackId).toBe("b"); expect(response.body.selections).toEqual({minor:"route-other"});
    expect(resultRecords(db,id)).toEqual(results); expect(db.prepare("SELECT * FROM plan_items WHERE user_id=?").all(id)).toEqual(registration);
  });
  it("rejects unknown tracks, stale nested options, excluded minors, approvals and courses without partial writes", async () => {
    const id=student(); expect((await request(id,"curriculum",valid)).status).toBe(200); const before=profile(id);
    for (const invalid of [{...valid,trackId:"wrong"},{...valid,selections:{minor:"route-excluded"}},{...valid,selections:{minor:"route-other","minor/route-minor/stale":"x"}},{...valid,approvals:["invented-waiver"]},{...valid,preferences:["TST1007"]},{...valid,preferences:["TST1002","TST1002"]}]) {
      expect((await request(id,"curriculum",invalid)).status).toBe(400); expect(profile(id)).toEqual(before);
    }
  });
  it("keeps legacy programmes on their existing path and requires an explicit track/current cohort", async () => {
    const legacy=findOrCreateUser(db,{email:`curriculum-legacy-${++serial}@test`});
    db.prepare("UPDATE user_profiles SET program_id='bus-mkt',entry_year='69',university_id='ru' WHERE user_id=?").run(legacy);
    expect((await request(legacy,"curriculum")).body).toBeNull(); expect(curriculumPayload(db,legacy)).toBeNull();
    expect((await request(student("central",null),"trail")).body).toMatchObject({available:false,curriculum:{trackId:null}});
    expect((await request(student("central","a","68"),"trail")).body).toMatchObject({available:false,curriculum:{cohortSupported:false}});
    expect(loadTrailInput(db,student())).toBeNull();
  });
});

describe("the versioned trail screen contract", () => {
  it("preserves actual two/zero credits and requires the compulsory zero-credit course after all credits are passed", async () => {
    const id=student(); setPassedList(db,id,["TST1001","TST1002","TST1004","TST1008"]);
    const before=(await request(id,"trail")).body;
    expect(before.available).toBe(true); expect(before.trail.credits.left).toBe(0); expect(before.trail.requirementsComplete).toBe(false);
    expect(before.curriculum.groups.find((g:any)=>g.id==="zero")).toMatchObject({required:0,complete:false,missingCodes:["TST1003"]});
    expect(passedCreditsByCategory(db,id)).toMatchObject({MAJOR_REQ:2,GE:3,MINOR:3,FREE:3,NON_CREDIT:0});
    const picker=(await request(id,"trail/passed")).body;
    expect(picker.courses.find((c:any)=>c.code==="TST1003")).toMatchObject({credits:0,required:true,category:"NON_CREDIT"});
    expect(picker.courses.find((c:any)=>c.code==="TST1004")).toMatchObject({credits:3,required:true,category:"MINOR"});
    expect(picker.courses.find((c:any)=>c.code==="TST1008")).toMatchObject({required:false,category:"FREE"});
    expect((await request(id,"trail/passed",{codes:[...picker.passed,"TST1003"]})).status).toBe(200);
    expect((await request(id,"trail")).body.trail.requirementsComplete).toBe(true);
  });
  it("keeps previous-programme passed courses visible without allocating them to an ineligible pool", async () => {
    const id=student(); setPassedList(db,id,["TST1007"]);
    const picker=(await request(id,"trail/passed")).body;
    expect(picker.passed).toEqual(["TST1007"]); expect(picker.courses.find((c:any)=>c.code==="TST1007")).toMatchObject({category:"OTHER",required:false});
    expect(passedCreditsByCategory(db,id).FREE).toBe(0);
  });
  it("uses regional exam hours and leaves lectures explicitly unverified", async () => {
    const id=student("regional"); db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,?,?)").run(id,NOW,"TST1001");
    const payload=(await request(id,"trail")).body;
    expect(payload.available).toBe(true); expect(payload.thisTerm.campus).toBe("regional");
    expect(payload.thisTerm.courses.find((c:any)=>c.code==="TST1001")).toMatchObject({credits:2,registered:true,classes:null,class_status:"unverified",exam_start:"09:00",exam_end:"11:30",campus:"regional"});
    expect(payload.examWindows).toMatchObject({campus:"regional",lecture_status:"unverified"});
  });
  it("returns the same saved goal, plans failed requirements, and reports earliest at the 22-credit ceiling", async () => {
    const id=student(); const saved=await request(id,"trail/goal",{target:"2/72",summers:false,maxPerTerm:9});
    expect(saved.status).toBe(200); expect(saved.body.goal).toMatchObject({target:"2/72",maxPerTerm:9,isDefault:false});
    expect(trailGoal(db,id)).toEqual(saved.body.goal);
    expect(saved.body.trail.earliestTerm).toBe(NOW); expect(termIndex(saved.body.trail.finishTerm)).toBeGreaterThan(termIndex(saved.body.trail.earliestTerm));
    expect(failEffect(db,id,["TST1001"])).toMatchObject({failed:["TST1001"],goal:{target:"2/72",maxPerTerm:9}});
    const suggested=(await request(id,"trail/suggested")).body;
    expect(suggested.credits).toBeLessThanOrEqual(9); expect(suggested.codes).toContain("TST1001");
  });
  it("allows current term (2/69) and current-year summer (S/69) targets in versioned curriculum trail", async () => {
    const id=student();
    setPassedList(db,id,["TST1001","TST1002","TST1003","TST1004"]);
    const initial=(await request(id,"trail")).body;
    expect(initial.targets.slice(0,3)).toEqual(["2/69","S/69","1/70"]);

    expect((await request(id,"trail/goal",{target:"1/69",summers:false,maxPerTerm:22})).status).toBe(400);

    const nowGoal=await request(id,"trail/goal",{target:"2/69",summers:false,maxPerTerm:22});
    expect(nowGoal.status).toBe(200);
    expect(nowGoal.body.goal).toMatchObject({target:"2/69",isDefault:false});
    expect(nowGoal.body.trail).toMatchObject({target:"2/69",achievable:true,finishTerm:"2/69"});

    // With something registered in 2/69 (e.g. TST1008 remaining as summer or 1/70), S/69 target is preserved & selectable.
    db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,?,?)").run(id,NOW,"TST1008");
    const summerGoal=await request(id,"trail/goal",{target:"S/69",summers:true,maxPerTerm:22});
    expect(summerGoal.status).toBe(200);
    expect(summerGoal.body.goal).toMatchObject({target:"S/69",summers:true,isDefault:false});
    expect(summerGoal.body.trail).toMatchObject({target:"S/69",achievable:true,finishTerm:"2/69"});
    expect(summerGoal.body.targets).toContain("S/70");
    expect((await request(id,"trail/term-plan?term=1/70")).status).toBe(200);
  });
});
