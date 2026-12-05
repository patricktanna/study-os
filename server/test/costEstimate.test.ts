import { afterAll, beforeAll, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createApiRouter } from "../src/api.js";
import { createCurriculumRouter } from "../src/curriculum/routes.js";

let db:DB,server:Server,base="",user="";
beforeAll(async()=>{
  db=openDb(":memory:");seedDatabase(db,{reset:false});
  user=findOrCreateUser(db,{email:"cost-profile-fixture@test"});
  const app=express();app.use(express.json());
  app.use((req,_res,next)=>{(req as unknown as {user:{id:string}}).user={id:user};next();});
  app.use("/api",createApiRouter(db));app.use("/api",createCurriculumRouter(db));
  server=app.listen(0,"127.0.0.1");await new Promise(resolve=>server.once("listening",resolve));
  base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(()=>{server?.close();db?.close();});
const estimate=async(query="")=>{const r=await fetch(`${base}/api/cost-estimate${query}`);expect(r.status).toBe(200);return r.json() as Promise<any>;};
it("defaults to the student's regional campus while allowing an explicit comparison campus",async()=>{
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id='reg-mgt',entry_year='69',curriculum_track=NULL,curriculum_selections='{}' WHERE user_id=?").run(user);
  const regional=await estimate();
  expect(regional).toMatchObject({campus:"regional",semester:{courses:7,credits:21,credit_fee:1050,maintenance:600,exam_fee:420}});
  const comparison=await estimate("?campus=central");
  expect(comparison).toMatchObject({campus:"central",semester:{credit_fee:525,maintenance:800,exam_fee:0}});
});
it("uses the selected 24-credit minor's actual 132 credits instead of MER's 126-credit minimum",async()=>{
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id='central-education-measurement',entry_year='69',curriculum_track='standard',curriculum_selections='{}' WHERE user_id=?").run(user);
  expect((await estimate()).projection.required_credits).toBe(126);
  const save=await fetch(base+"/api/curriculum",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({trackId:"standard",selections:{minor:"education-digital-24"},approvals:[],preferences:[]})});
  expect(save.status).toBe(200);
  expect((await estimate()).projection.required_credits).toBe(132);
  expect(db.prepare("SELECT total_credits FROM programs WHERE id='central-education-measurement'").get()).toEqual({total_credits:126});
});
it("retains the legacy degree total and accepts zero- and nine-credit calculation assumptions",async()=>{
  db.prepare("UPDATE user_profiles SET program_id='bus-acc',curriculum_track=NULL,curriculum_selections='{}' WHERE user_id=?").run(user);
  expect((await estimate()).projection.required_credits).toBe(129);
  expect((await estimate("?courses=1&credits_per_course=0")).semester).toMatchObject({credits:0,credit_fee:0});
  expect((await estimate("?courses=1&credits_per_course=9")).semester).toMatchObject({credits:9,credit_fee:225});
});
it("withholds only the graduation projection for an unverified entry cohort, preserving semester fee estimates",async()=>{
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id='central-education-measurement',entry_year='69',curriculum_track='standard',curriculum_selections='{}' WHERE user_id=?").run(user);
  const verified=await estimate("?courses=4&etesting=1&retake=1");
  expect(verified.projection).not.toBeNull();
  db.prepare("UPDATE user_profiles SET entry_year='65' WHERE user_id=?").run(user);
  const historical=await estimate("?courses=4&etesting=1&retake=1");
  expect(historical.projection).toBeNull();
  expect(historical.projection_unavailable_reason).toBe("UNSUPPORTED_COHORT");
  expect(historical.semester).toEqual(verified.semester);
});
