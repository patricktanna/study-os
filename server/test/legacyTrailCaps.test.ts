import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createTrailRouter, loadTrailInput, trailPayload } from "../src/trailRoutes.js";
import { resultRecords } from "../src/results.js";
import { CREDIT_LIMITS, termIndex } from "../src/trail.js";

const programmes = ["bus-mkt","bus-mgt","bus-fin","bus-ib","bus-adpr","bus-sbm","bus-tour","bus-acc","bus-accfin","bus-hrm"];
const cases = programmes.flatMap(programme => [18,21,22].map(cap => ({programme,cap})));
let db: DB, server: Server, base="", serial=0;
beforeAll(async()=>{
  db=openDb(":memory:");seedDatabase(db,{reset:false});
  const app=express();app.use(express.json());
  app.use((req,_res,next)=>{(req as unknown as {user:{id:string}}).user={id:String(req.headers["x-student"])};next();});
  app.use("/api",createTrailRouter(db));server=app.listen(0,"127.0.0.1");await new Promise(resolve=>server.once("listening",resolve));
  base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(()=>{server?.close();db?.close();});
function student(programme:string) {
  const user=findOrCreateUser(db,{email:`legacy-cap-${++serial}@test`});
  db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id='fac-bus',program_id=?,entry_year='69',entry_term='2',trail_target=NULL,trail_max=NULL,trail_summers=0,onboarded=1 WHERE user_id=?").run(programme,user);
  return user;
}
async function goal(user:string,cap:number,summers=false,target:string|null=null) {
  const response=await fetch(`${base}/trail/goal`,{method:"PUT",headers:{"content-type":"application/json","x-student":user},body:JSON.stringify({target,summers,maxPerTerm:cap})});
  expect(response.status).toBe(200);return await response.json() as any;
}
function expectCaps(payload:any,cap:number,summers:boolean) {
  expect(payload.available).toBe(true);expect(payload.trail.unplaced).toEqual([]);expect(payload.trail.pace).toBe(cap);
  for(const term of payload.trail.terms) {
    expect(term.max).toBe(term.kind==="S"?Math.min(cap,CREDIT_LIMITS.summer):cap);
    expect(term.credits).toBe(term.items.reduce((sum:number,item:any)=>sum+item.credits,0));
    expect(term.credits).toBeLessThanOrEqual(term.max);
    if(!summers)expect(term.kind).not.toBe("S");
  }
  const codes=payload.trail.terms.flatMap((term:any)=>term.items.map((item:any)=>item.code).filter(Boolean));
  expect(new Set(codes).size).toBe(codes.length);
}

describe("saved credit limits across all ten legacy Business programmes",()=>{
  it.each(cases)("$programme honours $cap through PUT /trail/goal and preserves earned/current work",async({programme,cap})=>{
    const user=student(programme),before=trailPayload(db,user);
    expect(before.available).toBe(true);
    if(!before.available)return;
    expect(before.trail.pace).toBe(18);expect(before.trail.finishTerm).toBe("1/73");
    expect(loadTrailInput(db,user)?.paceToTarget).toBe(true);
    const saved=await goal(user,cap);
    expectCaps(saved,cap,false);
    expect(saved.goal).toMatchObject({target:"1/73",maxPerTerm:cap,isDefault:true});
    expect(loadTrailInput(db,user)?.paceToTarget).toBe(false);
    expect(saved.trail.finishTerm).toBe(cap===18?"1/73":"2/72");
    expect(Math.max(...saved.trail.terms.map((term:any)=>term.credits))).toBe(cap===18?18:21);
    expect(saved.trail.terms.reduce((sum:number,term:any)=>sum+term.credits,0)).toBe(saved.trail.credits.total);
    const reloaded=await fetch(`${base}/trail`,{headers:{"x-student":user}}).then(r=>r.json()) as any;
    expect(reloaded.trail).toEqual(saved.trail);

    db.prepare("INSERT INTO passed_courses (user_id,course_code,term_id,grade) VALUES (?,'RAM1111','S/65','A')").run(user);
    db.prepare("INSERT INTO plan_items (user_id,term_id,course_code) VALUES (?,'2/69','MKT2101')").run(user);
    const results=resultRecords(db,user),registered=db.prepare("SELECT * FROM plan_items WHERE user_id=?").all(user);
    const withProgress=await goal(user,cap,false,"2/74");
    expectCaps(withProgress,cap,false);expect(withProgress.trail.credits).toMatchObject({done:3,thisTerm:3,left:withProgress.trail.credits.total-6});
    expect(withProgress.trail.terms[0].term).toBe("1/70");
    const planned=withProgress.trail.terms.flatMap((term:any)=>term.items.map((item:any)=>item.code));
    expect(planned).not.toContain("RAM1111");expect(planned).not.toContain("MKT2101");
    expect(withProgress.goal.target).toBe("2/74");
    expect(resultRecords(db,user)).toEqual(results);expect(db.prepare("SELECT * FROM plan_items WHERE user_id=?").all(user)).toEqual(registered);
  });
  it.each(cases)("$programme keeps summer and regular terms within their limits at $cap",async({programme,cap})=>{
    const saved=await goal(student(programme),cap,true,"2/74");expectCaps(saved,cap,true);
    expect(saved.trail.terms.some((term:any)=>term.kind==="S")).toBe(true);
    expect(termIndex(saved.trail.finishTerm)).toBeLessThanOrEqual(termIndex(saved.goal.target));
  });
});
