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
  db.prepare("UPDATE user_profiles SET entry_year='64' WHERE user_id=?").run(user);
  const historical=await estimate("?courses=4&etesting=1&retake=1");
  expect(historical.projection).toBeNull();
  expect(historical.projection_unavailable_reason).toBe("UNSUPPORTED_COHORT");
  expect(historical.semester).toEqual(verified.semester);
});
it("calculates official RU Pre-degree rates for both Central and Regional campuses",async()=>{
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id='central-education-measurement',entry_year='69',curriculum_track='standard',curriculum_selections='{}',target_years=4 WHERE user_id=?").run(user);
  const centralPd=await estimate("?campus=central&predegree=1&courses=7&credits_per_course=3&retake=1");
  expect(centralPd).toMatchObject({
    campus:"central",
    predegree:true,
    rates:{credit_fee:50,exam_fee:0,etesting_fee:200,retake_maintenance:200,retake_credit_fee:50,retake_exam_fee:0},
    semester:{courses:7,credits:21,credit_fee:1050,maintenance:500,it_fee:100,exam_fee:0,retake_fee:350,total:2000},
    projection:{enrollment_fees:1400,term_fees_total:4800,total_estimate:6200},
  });
  const regionalPd=await estimate("?campus=regional&predegree=1&courses=7&credits_per_course=3&retake=1");
  expect(regionalPd).toMatchObject({
    campus:"regional",
    predegree:true,
    rates:{credit_fee:50,exam_fee:60,etesting_fee:300,retake_maintenance:0,retake_credit_fee:25,retake_exam_fee:60},
    semester:{courses:7,credits:21,credit_fee:1050,maintenance:300,it_fee:100,exam_fee:420,retake_fee:135,total:2005},
    projection:{enrollment_fees:1300,term_fees_total:3200,total_estimate:4500},
  });
});
it("renders the Pre-degree toggle, InfoTip, and 50 THB/credit breakdown labels in Thai and English",async()=>{
  const [{ createElement }, { renderToStaticMarkup }, { LanguageScope }, costsMod] = await Promise.all([
    import("react"),
    import("react-dom/server"),
    import(new URL("../../client/src/i18n.tsx", import.meta.url).href),
    import(new URL("../../client/src/screens/Costs.tsx", import.meta.url).href),
  ]);
  const sample = await estimate("?campus=central&predegree=1&courses=5&credits_per_course=3&retake=1");
  const render = (lang: "th" | "en") => renderToStaticMarkup(createElement(
    LanguageScope,
    { initialLang: lang },
    createElement(costsMod.StudentTypeToggle, { predegree: true, onChange: () => {} }),
    createElement(costsMod.CostBreakdownCard, { data: sample, courses: 5, etesting: 0, retake: 1, creditsPerCourse: 3 }),
  ));
  const thHtml = render("th");
  expect(thHtml).toContain("พรีดีกรี (Pre-degree)");
  expect(thHtml).toContain("คำแนะนำอัตราค่าธรรมเนียมพรีดีกรี");
  expect(thHtml).toContain("15 หน่วยกิต × ฿50");
  expect(thHtml).toContain("฿200 + 3 หน่วยกิต × ฿50");
  const enHtml = render("en");
  expect(enHtml).toContain("Pre-degree");
  expect(enHtml).toContain("Pre-degree tuition and fee rates");
  expect(enHtml).toContain("15 credits × ฿50");
  expect(enHtml).toContain("฿200 + 3 credits × ฿50");
});
