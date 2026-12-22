import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createTrailRouter, trailPayload } from "../src/trailRoutes.js";
import { createPlannerRouter, gradesFor } from "../src/planner.js";
import { clearResults, courseResults, passedCourses, resultRecords, setPassedList, setResult } from "../src/results.js";
import { courseHistory, lockedPassedCourseCodes, type HistoryEntry } from "../src/courseHistory.js";
import { setSetting } from "../src/api.js";
import { createProfileCatalogRouter } from "../src/profileCatalog.js";
import type { CurriculumProgram } from "../src/curriculum/types.js";

let db: DB, server: Server, base = "", serial = 0;
const NOW = "2/69";
beforeAll(async () => {
  db = openDb(":memory:"); seedDatabase(db, { reset: false });
  setSetting(db, "current_term_id", NOW);
  for (const term of ["2/68", "1/69", "1/70"]) db.prepare("INSERT OR IGNORE INTO plan_terms (term_id,ord,max_credits) VALUES (?, ?, 22)").run(term, 100 + serial++);
  db.prepare("INSERT INTO courses (code,name_th,name_en,credits,category) VALUES ('HST0000','วิชาไม่มีหน่วยกิต','Zero-credit history',0,'FREE')").run();
  const programme: CurriculumProgram = {
    id:"history-verified",facultyId:"fac-bus",facultyName_th:"ทดสอบ",facultyName_en:"Test",name_th:"ทดสอบ",name_en:"Test",degree:"BA",campus:"central",totalCredits:6,
    cohort:{entryFrom:2569,entryTo:2569},sources:[],tracks:[{id:"standard",name_th:"ปกติ",name_en:"Standard",rules:[],
      requirements:[{id:"required",name_th:"บังคับ",name_en:"Required",kind:"required",category:"MAJOR_REQ",credits:6,codes:["ACC1103","RAM1111"]}],
      plan:[{year:1,semester:"1",code:"ACC1103"},{year:1,semester:"2",code:"RAM1111"}]}],
  };
  db.prepare("INSERT INTO programs (id,faculty_id,code,name_th,name_en,degree,total_credits,campus) VALUES (?,?,'HISTORY','ทดสอบ','Test','BA',6,'central')").run(programme.id,programme.facultyId);
  db.prepare("INSERT INTO curriculum_programs (program_id,definition_json) VALUES (?,?)").run(programme.id,JSON.stringify(programme));
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: String(req.headers["x-student"]) }; next(); });
  app.use("/api", createTrailRouter(db)); app.use("/api", createPlannerRouter(db)); app.use("/api", createProfileCatalogRouter(db));
  server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db?.close(); });
function student(university = "ru") {
  const id = findOrCreateUser(db, { email: `history-${++serial}@test` });
  db.prepare("UPDATE user_profiles SET university_id=?, program_id='bus-mkt',entry_year='65',entry_term='1',onboarded=1 WHERE user_id=?").run(university,id);
  setSetting(db,"grade_scale",JSON.stringify([{grade:"A",points:4},{grade:"B",points:3},{grade:"C",points:2}]),id);
  return id;
}

it('returns the saved admission period and server academic term for the history flow', async () => {
  const id = student();
  for (const [year, term] of [['67', '1'], ['2569', '2'], ['2026', 'S']] as const) {
    db.prepare('UPDATE user_profiles SET entry_year=?,entry_term=? WHERE user_id=?').run(year, term, id);
    const summary = (await request(id, 'trail/history/summary')).body;
    expect(summary).toMatchObject({ count: 0, entryYear: year === '67' ? 2567 : 2569, entryTerm: term, currentTerm: NOW });
  }
});
async function request(id: string, path = "trail/history", body?: unknown, method = "PUT") {
  const response = await fetch(`${base}/${path}`, { method: body === undefined ? "GET" : method, headers: {"content-type":"application/json", "x-student":id}, ...(body === undefined ? {} : {body:JSON.stringify(body)}) });
  return { status: response.status, body: await response.json() as any };
}
async function save(id: string, entries: HistoryEntry[], revision = courseHistory(db,id).revision) { return request(id,"trail/history",{entries,revision}); }
function attempt(id: string, code: string, term: string, status = "PASSED", grade: string | null = "A") {
  db.prepare("INSERT INTO enrollments (user_id,course_code,term_id,status,grade) VALUES (?,?,?,?,?)").run(id,code,term,status,grade);
}

describe("historical passed courses", () => {
  it("returns every catalogue course, narrow degree suggestions and past 1/2/S terms without an offering archive", async () => {
    const id=student(); const {status,body}=await request(id);
    expect(status).toBe(200); expect(body.entryYear).toBe(2565); expect(body.currentTerm).toBe(NOW);
    expect(body.courses).toHaveLength((db.prepare("SELECT COUNT(*) n FROM courses").get() as {n:number}).n);
    expect(body.courses.find((c:any)=>c.code==="ACC1103")).toMatchObject({inProgramme:true,credits:3});
    expect(body.courses.find((c:any)=>c.code==="HST0000")).toMatchObject({inProgramme:false,credits:0});
    expect(body.terms.map((t:any)=>t.id)).toEqual(["1/62","2/62","S/62","1/63","2/63","S/63","1/64","2/64","S/64","1/65","2/65","S/65","1/66","2/66","S/66","1/67","2/67","S/67","1/68","2/68","S/68","1/69"]);
    expect(body.entries).toEqual([]); expect(body.lockedEntries).toEqual([]);
  });
  it("does not present another cohort's required courses, and resolves guidance after a supported profile edit without changing history", async () => {
    const id=student();
    db.prepare("UPDATE user_profiles SET program_id='history-verified',faculty_id='fac-bus' WHERE user_id=?").run(id);
    const history=(await request(id)).body;
    expect(history.courses.every((course:any)=>!course.inProgramme&&!course.required)).toBe(true);
    expect((await request(id,"trail/passed")).body.courses.every((course:any)=>!course.required&&course.category==="OTHER")).toBe(true);
    expect((await request(id,"trail")).body).toMatchObject({available:false,reason:"UNSUPPORTED_COHORT"});
    expect((await save(id,[{code:"ACC1103",term_id:"1/65"}])).status).toBe(200);
    const records=resultRecords(db,id);
    expect((await request(id,"profile",{entry_year:"2569"})).status).toBe(200);
    const supported=(await request(id,"trail")).body;
    expect(supported.available).toBe(true); expect(supported.trail.credits.done).toBe(3);
    expect((await request(id)).body.courses.find((course:any)=>course.code==="ACC1103")).toMatchObject({inProgramme:true,required:true});
    expect(resultRecords(db,id)).toEqual(records);
    expect((await request(id,"profile",{entry_year:"2565"})).status).toBe(200);
    expect((await request(id,"trail")).body).toMatchObject({available:false,reason:"UNSUPPORTED_COHORT"});
    expect((await request(id,"trail/history/summary")).body).toMatchObject({count:1,credits:3});
    expect(resultRecords(db,id)).toEqual(records); expect(gradesFor(db,id).gpa).toMatchObject({gpa:null,totalCredits:0});
  });
  it("persists, moves and removes a pass with no old plan term; the shared planner and grade ledger agree", async () => {
    const id=student();
    expect(db.prepare("SELECT 1 FROM plan_terms WHERE term_id='S/65'").get()).toBeUndefined();
    const initial=(await request(id,"trail")).body;
    expect(initial.trail.terms.flatMap((t:any)=>t.items.map((i:any)=>i.code))).toContain("ACC1103");
    let saved=await save(id,[{code:"ACC1103",term_id:"S/65"},{code:"HST0000",term_id:"1/66"}]);
    expect(saved.status).toBe(200); expect(saved.body.summary).toMatchObject({count:2,credits:3,undatedCount:0});
    expect(saved.body.entries).toContainEqual({code:"ACC1103",term_id:"S/65"});
    expect(passedCourses(db,id).sort()).toEqual(["ACC1103","HST0000"]);
    const passed=(await request(id,"trail")).body;
    expect(passed.trail.credits.done).toBe(initial.trail.credits.done+3);
    expect(passed.trail.terms.flatMap((t:any)=>t.items.map((i:any)=>i.code))).not.toContain("ACC1103");
    expect((await request(id,"trail/suggested")).body.codes).not.toContain("ACC1103");
    expect((await request(id,"plan")).body.terms.find((t:any)=>t.term_id==="S/65").items[0]).toMatchObject({course_code:"ACC1103",grade:null,status:"PASSED"});
    expect(gradesFor(db,id).gpa).toMatchObject({gpa:null,totalCredits:0});
    saved=await save(id,[{code:"ACC1103",term_id:"2/66"},{code:"HST0000",term_id:null}],saved.body.revision);
    expect(saved.status).toBe(200); expect(saved.body.summary.undatedCount).toBe(1);
    expect(courseResults(db,id).find(r=>r.course_code==="ACC1103")?.term_id).toBe("2/66");
    expect((await save(id,[],saved.body.revision)).status).toBe(200);
    const removed=(await request(id,"trail")).body;
    expect(removed.trail.credits.done).toBe(initial.trail.credits.done);
    expect(removed.trail.terms.flatMap((t:any)=>t.items.map((i:any)=>i.code))).toContain("ACC1103");
    expect(db.prepare("SELECT 1 FROM plan_terms WHERE term_id='S/65'").get()).toBeUndefined();
  });
  it("reconciles edited old enrollment passes while preserving their grades, failed attempts, current/future results and another student", async () => {
    const id=student(), other=student();
    attempt(id,"ACC1103","2/68","FAILED",null); attempt(id,"ACC1103","1/69","PASSED","B");
    attempt(id,"RAM1111",NOW,"PASSED","A"); attempt(id,"ECO1121","1/70","PASSED","C");
    attempt(other,"ACC1103","1/69","PASSED","C");
    db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,?,?)").run(id,NOW,"RAM1101");
    setResult(db,id,"RAM1101","FAILED");
    const otherBefore=resultRecords(db,other), gpa=gradesFor(db,id).gpa, registered=db.prepare("SELECT * FROM plan_items WHERE user_id=?").all(id);
    const original=await request(id);
    expect(original.body.entries).toEqual([{code:"ACC1103",term_id:"1/69"}]);
    expect(original.body.lockedEntries.map((e:any)=>e.code).sort()).toEqual(["ECO1121","RAM1111"]);
    expect((await save(id,[{code:"ACC1103",term_id:"S/65"}],original.body.revision)).status).toBe(200);
    expect(gradesFor(db,id).gpa).toEqual(gpa); expect(resultRecords(db,other)).toEqual(otherBefore);
    expect(resultRecords(db,id).passed_courses).toEqual([{user_id:id,course_code:"ACC1103",grade:"B",term_id:"S/65"}]);
    expect(resultRecords(db,id).enrollments).toEqual(expect.arrayContaining([
      expect.objectContaining({course_code:"ACC1103",term_id:"2/68",status:"FAILED"}),
      expect.objectContaining({course_code:"RAM1111",term_id:NOW,status:"PASSED",grade:"A"}),
      expect.objectContaining({course_code:"ECO1121",term_id:"1/70",status:"PASSED",grade:"C"}),
      expect.objectContaining({course_code:"RAM1101",term_id:NOW,status:"FAILED"}),
    ]));
    expect(db.prepare("SELECT * FROM plan_items WHERE user_id=?").all(id)).toEqual(registered);
    expect((await request(id,"trail/history/summary")).body).toEqual({count:1,credits:3,undatedCount:0,terms:[{term_id:"S/65",count:1,credits:3}],entryYear:2565,entryTerm:'1',currentTerm:NOW});
    expect((await save(id,[])).status).toBe(200);
    expect(courseResults(db,id).filter(r=>r.course_code==="ACC1103")).toEqual([{course_code:"ACC1103",term_id:"2/68",status:"FAILED",grade:null,credits:3}]);
    expect(passedCourses(db,id).sort()).toEqual(["ECO1121","RAM1111"]);
  });
  it("keeps undated and older records, accepts truthful pre-entry passes, and never assigns a new course an out-of-window term", async () => {
    const id=student(); db.prepare("UPDATE user_profiles SET entry_year='68' WHERE user_id=?").run(id);
    setResult(db,id,"ACC1103","PASSED","A");
    db.prepare("INSERT INTO passed_courses (user_id,course_code,grade,term_id) VALUES (?,'RAM1111','B','2/61')").run(id);
    const original=resultRecords(db,id);
    const saved=await save(id,[{code:"ACC1103",term_id:null},{code:"RAM1111",term_id:"2/61"},{code:"ECO1121",term_id:"1/62"}]);
    expect(saved.status).toBe(200); expect(saved.body.terms).toContainEqual({id:"2/61",academicYear:2561,term:"2"});
    expect(resultRecords(db,id).passed_courses).toEqual(expect.arrayContaining(original.passed_courses));
    const invalid=await save(id,[...saved.body.entries,{code:"RAM1101",term_id:"2/61"}],saved.body.revision);
    expect(invalid.status).toBe(400); expect(invalid.body.code).toBe("TERM_OUT_OF_RANGE");
    expect(courseHistory(db,id).entries).toEqual(saved.body.entries);
  });
  it("keeps an unscaled grade, prior failed attempt and current registration when the same course is dated in history", async () => {
    const id=student();
    setResult(db,id,"ACC1103","PASSED","S");
    attempt(id,"ACC1103","S/65","FAILED",null);
    attempt(id,"ACC1103",NOW,"ENROLLED",null);
    db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,?,?)").run(id,NOW,"ACC1103");
    const saved=await save(id,[{code:"ACC1103",term_id:"S/65"}]);
    expect(saved.status).toBe(200); expect(saved.body.summary.credits).toBe(3);
    const gradePage=gradesFor(db,id);
    expect(gradePage.gpa).toMatchObject({gpa:null,totalCredits:0,courseCount:0});
    expect(gradePage.terms.find(t=>t.term_id==="S/65")?.items).toEqual([expect.objectContaining({course_code:"ACC1103",status:"PASSED",grade:"S"})]);
    expect(resultRecords(db,id).enrollments).toEqual(expect.arrayContaining([
      expect.objectContaining({course_code:"ACC1103",term_id:"S/65",status:"FAILED"}),
      expect.objectContaining({course_code:"ACC1103",term_id:NOW,status:"ENROLLED"}),
    ]));
    expect((await request(id,"trail")).body.trail.credits.done).toBe(3);
    expect((db.prepare("SELECT COUNT(*) n FROM plan_items WHERE user_id=? AND term_id=?").get(id,NOW) as {n:number}).n).toBe(1);
  });
  it("shows a historical grade when the term already exists, with or without a matching plan item", async () => {
    const id=student(); await save(id,[{code:"ACC1103",term_id:"1/69"}]);
    setResult(db,id,"ACC1103","PASSED","A","1/69");
    const expectTerm = () => {
      const term=gradesFor(db,id).terms.find(t=>t.term_id==="1/69");
      expect(term?.items.filter(item=>item.course_code==="ACC1103")).toEqual([expect.objectContaining({status:"PASSED",grade:"A",credits:3})]);
      expect(term?.gpa).toBe(4);
    };
    expectTerm();
    db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,'1/69','ACC1103')").run(id);
    expectTerm(); expect(gradesFor(db,id).gpa).toMatchObject({gpa:4,totalCredits:3,courseCount:1});
  });
  it("rejects malformed, unknown, duplicate, current/future and protected inputs atomically", async () => {
    const id=student(); setResult(db,id,"ACC1103","PASSED","A"); attempt(id,"RAM1111",NOW);
    const before=resultRecords(db,id), revision=courseHistory(db,id).revision;
    for (const entries of [
      [{code:"ZZZ9999",term_id:"1/65"}],
      [{code:"ECO1121",term_id:"1/65"},{code:"ECO1121",term_id:null}],
      [{code:"ECO1121",term_id:"S/2565"}],
      [{code:"ECO1121",term_id:NOW}],
      [{code:"ECO1121",term_id:"S/69"}],
      [{code:"RAM1111",term_id:"1/65"}],
    ]) {
      expect((await request(id,"trail/history",{entries,revision})).status).toBe(400);
      expect(resultRecords(db,id)).toEqual(before);
    }
    const nonRu=student("other");
    expect((await request(nonRu)).status).toBe(403); expect((await request(nonRu,"trail/history/summary")).status).toBe(403);
    expect((await save(nonRu,[])).status).toBe(403);
  });
  it("detects concurrent grade, entry/profile, current-term and history changes without partial writes", async () => {
    const id=student(); const original=courseHistory(db,id);
    expect((await save(id,[{code:"ACC1103",term_id:"1/65"}],original.revision)).status).toBe(200);
    expect((await save(id,[],original.revision)).status).toBe(409);
    let stale=courseHistory(db,id).revision; setResult(db,id,"ACC1103","PASSED","B");
    expect((await save(id,[],stale)).status).toBe(409);
    stale=courseHistory(db,id).revision; db.prepare("UPDATE user_profiles SET entry_year='66' WHERE user_id=?").run(id);
    expect((await save(id,[],stale)).status).toBe(409);
    stale=courseHistory(db,id).revision; setSetting(db,"current_term_id","1/70");
    expect((await save(id,[],stale)).status).toBe(409); setSetting(db,"current_term_id",NOW);
    expect(courseResults(db,id)).toEqual([{course_code:"ACC1103",term_id:"1/65",status:"PASSED",grade:"B",credits:3}]);
  });
  it("counts legacy duplicate passes once, leaves unchanged original rows intact and keeps old /passed compatible", async () => {
    const id=student(); attempt(id,"ACC1103","2/68","PASSED","C"); attempt(id,"ACC1103","1/69","PASSED","B");
    db.prepare("INSERT INTO passed_courses (user_id,course_code,grade) VALUES (?,'ACC1103','A')").run(id);
    const before=resultRecords(db,id), history=courseHistory(db,id);
    expect(history.entries).toEqual([{code:"ACC1103",term_id:"1/69"}]); expect(history.summary.credits).toBe(3);
    expect(gradesFor(db,id).gpa).toMatchObject({gpa:3,totalCredits:3,courseCount:1});
    expect((await save(id,history.entries,history.revision)).status).toBe(200); expect(resultRecords(db,id)).toEqual(before);
    expect((await request(id,"trail/passed",{codes:["ACC1103","RAM1111"]})).status).toBe(200);
    expect(courseResults(db,id).find(r=>r.course_code==="ACC1103")).toMatchObject({term_id:"1/69",grade:"B"});
    expect((await request(id,"trail/passed")).body.passed.sort()).toEqual(["ACC1103","RAM1111"]);
    setPassedList(db,id,[]); expect(passedCourses(db,id)).toEqual([]);
  });
  it("allows grade/status edits in an actual history term while rejecting invented term writes; export/reset includes associations", async () => {
    const id=student(); await save(id,[{code:"ACC1103",term_id:"S/65"}]);
    expect((await request(id,"enrollments",{course_code:"ACC1103",term_id:"S/65",status:"PASSED",grade:"A"},"POST")).status).toBe(200);
    expect(gradesFor(db,id).gpa).toMatchObject({gpa:4,totalCredits:3});
    const before=resultRecords(db,id);
    for(const term_id of ["S/90","S/2565","S/64"]) expect((await request(id,"enrollments",{course_code:"ACC1103",term_id,status:"PASSED"},"POST")).status).toBe(400);
    expect(resultRecords(db,id)).toEqual(before);
    expect((await request(id,"enrollments",{course_code:"ACC1103",term_id:"S/65",status:"FAILED"},"POST")).status).toBe(200);
    expect(courseResults(db,id)).toEqual([{course_code:"ACC1103",term_id:"S/65",status:"FAILED",grade:null,credits:3}]);
    expect((await request(id,"enrollments",{course_code:"ACC1103",term_id:"S/65",status:"PASSED",grade:"B"},"POST")).status).toBe(200);
    expect(courseHistory(db,id).entries).toEqual([{code:"ACC1103",term_id:"S/65"}]);
    expect(resultRecords(db,id).enrollments[0]).toMatchObject({term_id:"S/65",grade:"B"});
    clearResults(db,id); expect(resultRecords(db,id)).toEqual({enrollments:[],passed_courses:[]});
  });
  it("keeps a dated pass and its GPA when a different attempt is failed or cleared", async () => {
    const id=student(); await save(id,[{code:"ACC1103",term_id:"S/65"}]);
    setResult(db,id,"ACC1103","PASSED","A","S/65");
    attempt(id,"ACC1103","1/66","FAILED",null);
    for(const status of ["FAILED","PLANNED"]) {
      expect((await request(id,"enrollments",{course_code:"ACC1103",term_id:"1/66",status},"POST")).status).toBe(200);
      expect(courseHistory(db,id).entries).toEqual([{code:"ACC1103",term_id:"S/65"}]);
      expect(gradesFor(db,id).gpa).toMatchObject({gpa:4,totalCredits:3,courseCount:1});
      expect(resultRecords(db,id).passed_courses).toEqual([{user_id:id,course_code:"ACC1103",term_id:"S/65",grade:"A"}]);
    }
    // A later pass is the single counted result, but both actual stored grades survive.
    setResult(db,id,"ACC1103","PASSED","B",NOW);
    expect(courseHistory(db,id).entries).toEqual([]);
    expect(courseHistory(db,id).lockedEntries).toEqual([{code:"ACC1103",term_id:NOW}]);
    expect(gradesFor(db,id).gpa).toMatchObject({gpa:3,totalCredits:3,courseCount:1});
    expect(resultRecords(db,id).passed_courses[0]).toMatchObject({term_id:"S/65",grade:"A"});
    setResult(db,id,"ACC1103","PASSED",undefined,"S/65");
    expect(resultRecords(db,id).passed_courses[0]).toMatchObject({term_id:"S/65",grade:"A"});
    expect(gradesFor(db,id).gpa).toMatchObject({gpa:3,totalCredits:3,courseCount:1});
  });

  it("exposes lockedPassedCodes in trailPayload when a current/later-term pass exists and omits it otherwise", () => {
    const id = student();
    const emptyTrail = trailPayload(db, id);
    expect(emptyTrail.available).toBe(true);
    expect("lockedPassedCodes" in emptyTrail).toBe(false);
    expect(lockedPassedCourseCodes(db, id)).toEqual([]);

    attempt(id, "RAM1111", NOW, "PASSED", "A");
    expect(lockedPassedCourseCodes(db, id)).toEqual(["RAM1111"]);
    const withLocked = trailPayload(db, id);
    expect(withLocked.available).toBe(true);
    if (withLocked.available) {
      expect(withLocked.lockedPassedCodes).toEqual(["RAM1111"]);
    }
  });
});

describe("migration 073", () => {
  it("retains every old result and constraint while decoupling result terms from an incomplete timetable", () => {
    const old = new Database(":memory:");
    old.exec(`CREATE TABLE users (id TEXT PRIMARY KEY); CREATE TABLE courses (code TEXT PRIMARY KEY);
      CREATE TABLE plan_terms (term_id TEXT PRIMARY KEY);
      CREATE TABLE passed_courses (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,course_code TEXT NOT NULL REFERENCES courses(code),grade TEXT,PRIMARY KEY(user_id,course_code)) WITHOUT ROWID;
      CREATE TABLE enrollments (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,course_code TEXT NOT NULL REFERENCES courses(code),term_id TEXT NOT NULL REFERENCES plan_terms(term_id),status TEXT NOT NULL DEFAULT 'PLANNED' CHECK(status IN ('PLANNED','ENROLLED','PASSED','FAILED','WITHDRAWN')),grade TEXT,PRIMARY KEY(user_id,course_code,term_id));
      CREATE INDEX idx_enrollments_user ON enrollments(user_id);
      INSERT INTO users VALUES ('a'),('b'); INSERT INTO courses VALUES ('ACC1103'),('RAM1111'); INSERT INTO plan_terms VALUES ('1/69');
      INSERT INTO passed_courses VALUES ('a','RAM1111','A');
      INSERT INTO enrollments VALUES ('a','ACC1103','1/69','PASSED','B'),('b','ACC1103','1/69','FAILED',NULL);`);
    const before=old.prepare("SELECT * FROM enrollments ORDER BY user_id").all();
    old.exec(readFileSync(new URL("../migrations/073_past_course_history.sql",import.meta.url),"utf8"));
    old.pragma("foreign_keys=ON");
    expect(old.prepare("SELECT * FROM enrollments ORDER BY user_id").all()).toEqual(before);
    expect(old.prepare("SELECT * FROM passed_courses").all()).toEqual([{user_id:"a",course_code:"RAM1111",grade:"A",term_id:null}]);
    expect(old.pragma("foreign_key_check")).toEqual([]);
    expect((old.pragma("foreign_key_list(enrollments)") as {table:string}[]).map(r=>r.table).sort()).toEqual(["courses","users"]);
    old.prepare("INSERT INTO enrollments VALUES ('a','ACC1103','S/65','FAILED',NULL)").run();
    expect(()=>old.prepare("INSERT INTO enrollments VALUES ('missing','ACC1103','S/65','PASSED',NULL)").run()).toThrow();
    expect(()=>old.prepare("INSERT INTO enrollments VALUES ('a','missing','S/65','PASSED',NULL)").run()).toThrow();
    expect(()=>old.prepare("INSERT INTO enrollments VALUES ('a','RAM1111','S/65','invented',NULL)").run()).toThrow();
    expect(()=>old.prepare("INSERT INTO passed_courses (user_id,course_code,term_id) VALUES ('b','RAM1111','S/2565')").run()).toThrow();
    old.prepare("DELETE FROM users WHERE id='a'").run(); expect(old.prepare("SELECT * FROM passed_courses").all()).toEqual([]);
    expect(old.prepare("SELECT user_id FROM enrollments").all()).toEqual([{user_id:"b"}]); old.close();
  });
});
