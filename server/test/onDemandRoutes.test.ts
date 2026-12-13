import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createLecturesRouter } from "../src/lectures.js";
import { importOnDemandSnapshot, type OnDemandEntry, type OnDemandSnapshot } from "../src/onDemand.js";

const examples = ["ECO1121", "MGT2101", "RAM1101", "RAM1111", "RAM1131", "RAM1301"];
let db: DB, server: Server, base: string, user: string;
const previousShared = process.env.SHARED_LECTURE_USERS;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const entry = (code: string, n: number, overrides: Partial<OnDemandEntry> = {}): OnDemandEntry => ({
  code, offeringId: uuid(n), url: `https://ondemand.ru.ac.th/course-offerings/${uuid(n)}/`,
  label: code, title: `Public course ${code}`, term: "2/69", campus: "central", briefing: false, lectureCount: 3, ...overrides,
});
const snapshot = (): OnDemandSnapshot => ({
  version: 1, attemptedAt: new Date().toISOString(), capturedAt: new Date().toISOString(),
  terms: [{ term: "2/69", totalOfferings: 8, pages: 1 }, { term: "1/69", totalOfferings: 1, pages: 1 }],
  entries: [...examples.map((code,i) => entry(code,i+1)),
    entry("MGT2101",7,{campus:"regional",briefing:true,label:"BRIEFING_MGT2101",lectureCount:10}),
    entry("ACC1102",8,{lectureCount:0}), entry("COS1101",9,{term:"1/69",lectureCount:12})],
} as OnDemandSnapshot);

beforeAll(async () => {
  db = openDb(":memory:"); seedDatabase(db,{reset:false});
  user = findOrCreateUser(db,{email:"ondemand-links@example.test"});
  process.env.SHARED_LECTURE_USERS = user;
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id='bus-mkt',entry_year='69',onboarded=1 WHERE user_id=?").run(user);
  for (const code of [...examples,"ACC1103"]) db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES (?,'2/69',?)").run(user,code);
  const lectures = db.prepare("SELECT id,session_no,url FROM course_lectures WHERE course_code='ACC1103' ORDER BY session_no").all() as {id:number;session_no:number;url:string}[];
  expect(lectures).toHaveLength(10);
  for (const lecture of lectures) {
    db.prepare("INSERT INTO shared_lecture_transcripts(id,course_code,session_no,source_url,cues,cue_count,duration_ms,collected_at) VALUES (?,'ACC1103',?,?,?,1,5000,?)")
      .run(lecture.id,lecture.session_no,lecture.url,JSON.stringify([{startMs:0,endMs:5000,text:"Synthetic existing transcript"}]),new Date().toISOString());
    db.prepare("UPDATE course_lectures SET shared_transcript_id=? WHERE url=?").run(lecture.id,lecture.url);
    db.prepare("INSERT INTO shared_lecture_summaries(transcript_id,summary_md,model,prompt_version,created_at) VALUES (?,'Synthetic existing summary','fixture','fixture',?)")
      .run(lecture.id,new Date().toISOString());
  }
  const app=express(); app.use(express.json());
  app.use((req,_res,next)=>{ req.user={id:user} as Express.User; next(); });
  app.use("/api",createLecturesRouter(db));
  server=app.listen(0,"127.0.0.1"); await new Promise(resolve=>server.once("listening",resolve));
  base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(()=>{server?.close();db?.close();if(previousShared===undefined)delete process.env.SHARED_LECTURE_USERS;else process.env.SHARED_LECTURE_USERS=previousShared;});
const get = async (path: string) => { const response=await fetch(base+path);return {status:response.status,body:await response.json() as any}; };

describe("On Demand links are separate from saved lecture content",()=>{
  it("does not claim videos are absent before an index has been checked",async()=>{
    const r=await get("/ondemand?codes=ECO1121");expect(r.status).toBe(200);
    expect(r.body.courses[0]).toMatchObject({status:"unverified",links:[],currentTermVerified:false});
  });
  it("adds all six current-term links while preserving ACC1103's ten transcripts and summaries",async()=>{
    const before=(await get("/lectures")).body.courses.find((c:any)=>c.code==="ACC1103");
    expect(before.lectures).toHaveLength(10);
    expect(before.lectures.every((l:any)=>l.transcript&&l.has_summary)).toBe(true);
    const transcriptRows=db.prepare("SELECT * FROM shared_lecture_transcripts ORDER BY id").all();
    const summaries=db.prepare("SELECT * FROM shared_lecture_summaries ORDER BY transcript_id").all();
    importOnDemandSnapshot(db,snapshot());
    const result=await get("/lectures");expect(result.status).toBe(200);
    const all=[...result.body.courses,...result.body.unrecorded];
    for(const code of examples){const course=all.find((c:any)=>c.code===code);expect(course,code).toBeTruthy();
      expect(course.onDemand).toMatchObject({status:"current",currentTerm:"2/69",currentTermVerified:true,indexState:"fresh"});
      expect(course.onDemand.links[0]).toMatchObject({lectureCount:3,term:"2/69",campus:"central"});
      expect(course.onDemand.links[0].url).toMatch(/^https:\/\/ondemand\.ru\.ac\.th\/course-offerings\/[\da-f-]+\/$/);
    }
    expect(result.body.courses.find((c:any)=>c.code==="ACC1103").lectures).toEqual(before.lectures);
    expect(db.prepare("SELECT * FROM shared_lecture_transcripts ORDER BY id").all()).toEqual(transcriptRows);
    expect(db.prepare("SELECT * FROM shared_lecture_summaries ORDER BY transcript_id").all()).toEqual(summaries);
    expect((await get("/lectures/summaries/ACC1103/1")).body.summary_md).toBe("Synthetic existing summary");
    expect((await get("/lectures/transcripts/ACC1103/1")).body.cues[0].text).toBe("Synthetic existing transcript");
  });
  it("labels the previous term, excludes zero-lecture entries, and orders regional briefing first",async()=>{
    const previous=await get("/ondemand?codes=COS1101,ACC1102,ZZZ9999");
    expect(previous.body.courses[0]).toMatchObject({status:"previous",links:[{term:"1/69",lectureCount:12}]});
    for(const course of previous.body.courses.slice(1))expect(course).toMatchObject({status:"not_found",links:[]});
    db.prepare("UPDATE user_profiles SET program_id='reg-mgt' WHERE user_id=?").run(user);
    const regional=(await get("/ondemand?codes=MGT2101")).body.courses[0];
    expect(regional.links.map((l:any)=>[l.campus,l.briefing])).toEqual([["regional",true],["central",false]]);
    db.prepare("UPDATE user_profiles SET program_id='bus-mkt' WHERE user_id=?").run(user);
  });
  it("surfaces 1/69 RU On Demand links in unrecorded for a pending retake_exams course", async () => {
    const retakeUser = findOrCreateUser(db, { email: "retake-ondemand@example.test" });
    db.prepare("UPDATE user_profiles SET university_id='ru',program_id='bus-mkt',entry_year='69',onboarded=1 WHERE user_id=?").run(retakeUser);
    db.prepare("INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, status) VALUES (?, 'COS1101', '1/69', 'ซ่อม 1/69', 'central', 'PENDING')").run(retakeUser);
    const app = express();
    app.use((req, _res, next) => { req.user = { id: retakeUser } as Express.User; next(); });
    app.use("/api", createLecturesRouter(db));
    const localServer = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => localServer.once("listening", resolve));
    try {
      const url = `http://127.0.0.1:${(localServer.address() as AddressInfo).port}/api/lectures`;
      const body = await (await fetch(url)).json() as any;
      const cos = body.unrecorded.find((c: any) => c.code === "COS1101");
      expect(cos).toBeTruthy();
      expect(cos.onDemand).toMatchObject({ status: "previous", links: [{ term: "1/69", lectureCount: 12 }] });
    } finally {
      localServer.close();
    }
  });
  it("surfaces 1/69 RU On Demand links alongside 2/69 for pending retakes in /ondemand and /lectures across both campuses", async () => {
    const snap = snapshot();
    snap.terms = [{ term: "2/69", totalOfferings: 10, pages: 1 }, { term: "1/69", totalOfferings: 3, pages: 1 }];
    snap.entries.push(
      entry("LAW2101", 10, { term: "2/69", campus: "central", lectureCount: 4 }),
      entry("LAW2101", 11, { term: "1/69", campus: "central", lectureCount: 15 }),
      entry("LAW2101", 12, { term: "2/69", campus: "regional", briefing: true, label: "BRIEFING_LAW2101", lectureCount: 2 }),
      entry("LAW2101", 13, { term: "1/69", campus: "regional", briefing: true, label: "BRIEFING_LAW2101", lectureCount: 8 }),
    );
    importOnDemandSnapshot(db, snap);

    // Non-retake user sees only 2/69 for LAW2101.
    const regular = (await get("/ondemand?codes=LAW2101")).body.courses[0];
    expect(regular.retakeTerm).toBeUndefined();
    expect(regular.links.map((l: any) => `${l.term}:${l.campus}:${l.lectureCount}`)).toEqual(["2/69:central:4", "2/69:regional:2"]);

    // Central & regional retake users see 1/69 prioritized before 2/69 in both /ondemand and /lectures.
    for (const [program, expectedCampus, expectedCounts] of [
      ["law-llb", "central", ["1/69:central:15", "2/69:central:4", "1/69:regional:8", "2/69:regional:2"]],
      ["reg-law", "regional", ["1/69:regional:8", "2/69:regional:2", "1/69:central:15", "2/69:central:4"]],
    ] as const) {
      const retakeUser = findOrCreateUser(db, { email: `retake-${expectedCampus}@example.test` });
      db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year='69',onboarded=1 WHERE user_id=?").run(program, retakeUser);
      db.prepare("INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, status) VALUES (?, 'LAW2101', '1/69', 'ซ่อม 1/69', ?, 'PENDING')").run(retakeUser, expectedCampus);
      const app = express();
      app.use((req, _res, next) => { req.user = { id: retakeUser } as Express.User; next(); });
      app.use("/api", createLecturesRouter(db));
      const localServer = app.listen(0, "127.0.0.1");
      await new Promise<void>((resolve) => localServer.once("listening", resolve));
      try {
        const port = (localServer.address() as AddressInfo).port;
        const odBody = await (await fetch(`http://127.0.0.1:${port}/api/ondemand?codes=LAW2101`)).json() as any;
        expect(odBody.courses[0].retakeTerm).toBe("1/69");
        expect(odBody.courses[0].links.map((l: any) => `${l.term}:${l.campus}:${l.lectureCount}`)).toEqual(expectedCounts);

        const lecBody = await (await fetch(`http://127.0.0.1:${port}/api/lectures`)).json() as any;
        const law = [...lecBody.courses, ...lecBody.unrecorded].find((c: any) => c.code === "LAW2101");
        expect(law.onDemand.retakeTerm).toBe("1/69");
        expect(law.onDemand.links.map((l: any) => `${l.term}:${l.campus}:${l.lectureCount}`)).toEqual(expectedCounts);
      } finally {
        localServer.close();
      }
    }
  });
  it("only accepts course codes, never a user-supplied URL or credentials",async()=>{
    for(const query of ["", "?codes=https%3A%2F%2Fexample.com", "?codes=RAM1101,password", "?codes=RAM1101&codes=RAM1111"]){
      expect((await get("/ondemand"+query)).status).toBe(400);
    }
  });
});
