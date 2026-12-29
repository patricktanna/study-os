import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { readdirSync, readFileSync } from "node:fs";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { buildCurriculumTrail, checkEligibility } from "../src/curriculum/engine.js";
import { createStagePolicy, stageContext } from "../src/curriculum/stagePolicy.js";
import { allocate } from "../src/curriculum/requirements.js";
import { curriculumInput, curriculumState, curriculumView, validateRegistration } from "../src/curriculum/service.js";
import type { CurriculumBundle, CurriculumProgram } from "../src/curriculum/types.js";

const migrations = new URL("../migrations/", import.meta.url);
const data = new URL("../data/curricula/", import.meta.url);
const migrationFiles = readdirSync(migrations).filter(f=>f.endsWith(".sql")).sort();
const bundles = readdirSync(data).filter(f=>f.endsWith(".json")&&f!=="catalogue.json").map(f=>JSON.parse(readFileSync(new URL(f,data),"utf8")) as CurriculumBundle);
const programmes = bundles.flatMap(b=>b.programmes);
const count = (db:DB,sql:string) => (db.prepare(sql).get() as {n:number}).n;
let fresh: DB;
beforeAll(()=>{fresh=openDb(":memory:");seedDatabase(fresh,{reset:false});});
afterAll(()=>fresh?.close());

function apply(db:DB, files:string[]) {
  db.pragma("foreign_keys=OFF");
  for(const file of files) db.transaction(()=>db.exec(readFileSync(new URL(file,migrations),"utf8")))();
  db.pragma("foreign_keys=ON");
}
const business = (db:DB) => ({
  programmes:db.prepare("SELECT id,faculty_id,code,name_th,name_en,degree,total_credits FROM programs WHERE id LIKE 'bus-%' ORDER BY id").all(),
  membership:db.prepare("SELECT * FROM program_courses WHERE program_id LIKE 'bus-%' ORDER BY program_id,course_code").all(),
  credits:db.prepare("SELECT * FROM program_credit_requirements WHERE program_id LIKE 'bus-%' ORDER BY program_id,category").all(),
});

describe("additive curriculum import",()=>{
  it("upgrades the previous live schema without changing any of the ten Business degrees or student work",()=>{
    const old=new Database(":memory:");
    try {
      apply(old,migrationFiles.filter(f=>f<"070_"));seedDatabase(old,{reset:false});
      const user=findOrCreateUser(old,{email:"import-preservation@test"});
      old.prepare("UPDATE user_profiles SET university_id='ru',faculty_id='fac-bus',program_id='bus-acc',entry_year='68',onboarded=1,trail_target='2/72',trail_max=18 WHERE user_id=?").run(user);
      old.prepare("INSERT INTO passed_courses(user_id,course_code,grade) VALUES(?,'ACC1101','A')").run(user);
      old.prepare("INSERT INTO enrollments(user_id,course_code,term_id,status,grade) VALUES(?,'MKT2101','2/69','FAILED','F')").run(user);
      old.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES(?,'2/69','MKT2101')").run(user);
      old.prepare("INSERT INTO notes(user_id,course_code,created_at,title,raw_text) VALUES(?,'ACC1101','2026-12-04','Private fixture','Preserve this note')").run(user);
      const records=()=>Object.fromEntries(["passed_courses","enrollments","plan_items","notes"].map(t=>[t,old.prepare(`SELECT * FROM ${t} WHERE user_id=?`).all(user)]));
      const before=records(),beforeBusiness=business(old),beforeProfile=old.prepare("SELECT * FROM user_profiles WHERE user_id=?").get(user) as Record<string,unknown>;
      expect(beforeBusiness.programmes).toHaveLength(10);expect(beforeBusiness.membership).toHaveLength(819);
      apply(old,migrationFiles.filter(f=>f>="070_"));
      expect(business(old)).toEqual(beforeBusiness);
      expect(records()).toEqual({
        ...before,
        passed_courses: before.passed_courses.map(row => ({ ...(row as Record<string, unknown>), term_id: null })),
        plan_items: before.plan_items.map(row => ({ ...(row as Record<string, unknown>), section: null })),
      });
      expect(old.prepare("SELECT * FROM user_profiles WHERE user_id=?").get(user)).toMatchObject(beforeProfile);
      expect(old.pragma("foreign_key_check")).toEqual([]);
      expect(count(old,"SELECT count(*) n FROM curriculum_programs")).toBe(64);
      expect(curriculumInput(old,user)).toBeNull();
    } finally {old.close();}
  });
  it("loads exactly the approved 64 programmes, 97 tracks and 50 source-defined minors",()=>{
    expect(programmes).toHaveLength(64);expect(programmes.flatMap(p=>p.tracks)).toHaveLength(97);
    expect(bundles.flatMap(b=>b.minors??[])).toHaveLength(50);
    const stored=(fresh.prepare("SELECT definition_json FROM curriculum_programs ORDER BY program_id").all() as {definition_json:string}[]).map(r=>JSON.parse(r.definition_json) as CurriculumProgram);
    expect(stored).toEqual([...programmes].sort((a,b)=>a.id.localeCompare(b.id)));
    expect(stored.filter(p=>p.campus==="central")).toHaveLength(60);expect(stored.filter(p=>p.campus==="regional")).toHaveLength(4);
    expect(count(fresh,"SELECT count(*) n FROM curriculum_minors")).toBe(50);
    // 64 versioned curricula (incl. 7 Engineering, 1 Nursing B.N.S., 3 IIS-RU, 3 Fine & Applied Arts, and 1 Optometry O.D. programmes) + 10 legacy BBA + 4 structure-only pending (Thai Traditional Medicine, Pol Sci Government Special, Central & Regional Law Special).
    expect(count(fresh,"SELECT count(*) n FROM programs")).toBe(78);
    for(const p of stored) {
      expect(p.sources.length,p.id).toBeGreaterThan(0);
      for(const source of p.sources){expect(source.url,p.id).toMatch(/^https?:\/\//);expect(source.pages.length,p.id).toBeGreaterThan(0);}
      for(const t of p.tracks) expect(t.requirements.reduce((n,r)=>n+r.credits,0),`${p.id}/${t.id}`).toBe(p.totalCredits);
    }
    for(const held of ["food"]) expect(stored.some(p=>p.id===`central-science-${held}`)).toBe(false);
  });
  it("keeps fresh and demo-reset databases referentially intact, retaining imported curricula and exact course credits",()=>{
    expect(fresh.pragma("foreign_key_check")).toEqual([]);
    const reset=new Database(fresh.serialize());
    try {
      const definitions=reset.prepare("SELECT * FROM curriculum_programs ORDER BY program_id").all();
      const memberships=business(reset),catalogue=reset.prepare("SELECT code,credits FROM courses ORDER BY code").all();
      seedDatabase(reset);
      expect(reset.pragma("foreign_key_check")).toEqual([]);
      expect(reset.prepare("SELECT * FROM curriculum_programs ORDER BY program_id").all()).toEqual(definitions);
      expect(business(reset)).toEqual(memberships);
      expect(reset.prepare("SELECT code,credits FROM courses ORDER BY code").all()).toEqual(catalogue);
      expect(reset.prepare("SELECT credits FROM courses WHERE code='COS3110'").get()).toEqual({credits:0});
      expect(reset.prepare("SELECT credits FROM courses WHERE code='ELT4409'").get()).toEqual({credits:4});
    } finally {reset.close();}
  });
});

describe("all imported tracks through the real profile and curriculum service",()=>{
  it("resolves explicit coherent choices and builds complete plans with campus availability and source rules",()=>{
    const user=findOrCreateUser(fresh,{email:"all-published-tracks@test"});
    const problems:{programme:string;track:string;detail:unknown}[]=[];
    let checked=0;
    for(const programme of programmes) for(const track of programme.tracks) {
      fresh.prepare("UPDATE user_profiles SET university_id='ru',faculty_id=?,program_id=?,entry_year='69',curriculum_track=?,curriculum_selections='{}',curriculum_approvals='[]',curriculum_preferences='[]',trail_summers=1,trail_max=22,trail_target='2/80' WHERE user_id=?")
        .run(programme.facultyId,programme.id,track.id,user);
      const selections:Record<string,string>={};
      // Fixture choices are explicit: choose a viable published History/Law minor where offered,
      // then the first source-defined alternative, including newly revealed nested questions.
      for(let step=0;step<15;step++) {
        const state=curriculumState(fresh,user)!;
        const pending=state.resolved!.choices.filter(c=>!c.selected);if(!pending.length)break;
        for(const choice of pending) {
          const option=choice.options.find(o=>o.id==="hum-minor-history"||o.id==="reg-minor-law")??choice.options[0];
          if(option)selections[choice.id]=option.id;
        }
        fresh.prepare("UPDATE user_profiles SET curriculum_selections=? WHERE user_id=?").run(JSON.stringify(selections),user);
      }
      const state=curriculumState(fresh,user)!, input=curriculumInput(fresh,user), view=curriculumView(fresh,user)!;
      if(!input||state.resolved!.pending.length) {problems.push({programme:programme.id,track:track.id,detail:{pending:state.resolved!.pending.map(r=>r.id),input:!!input}});continue;}
      expect(view.cohortSupported).toBe(true);expect(view.trackId).toBe(track.id);
      expect(input.programme.campus).toBe(programme.campus);
      if(programme.campus==="regional")expect(input.regionalCodes?.length).toBe(206);
      const trail=buildCurriculumTrail(input);
      if(!trail.finishTerm||trail.unplaced.length) problems.push({programme:programme.id,track:track.id,detail:trail.unplaced});
      const codes=trail.terms.flatMap(t=>t.items.flatMap(i=>i.code?[i.code]:[]));
      expect(new Set(codes).size,`${programme.id}/${track.id} duplicates`).toBe(codes.length);
      const earlierPassed=new Set(input.passed),registered=new Set(input.registered);
      const policy=createStagePolicy(input,state.resolved!,state.courses),regional=input.regionalCodes?new Set(input.regionalCodes):undefined;
      for(const term of trail.terms) {
        expect(term.credits,`${programme.id}/${track.id}/${term.term}`).toBeLessThanOrEqual(term.kind==="S"?9:22);
        const concurrent=new Set(term.items.flatMap(i=>i.code?[i.code]:[]));
        const planningStage=stageContext(policy,earlierPassed,state.resolved!,state.courses,term.term,regional);
        for(const code of concurrent) {
          const eligibility=checkEligibility(code,state.resolved!.rules,{passed:earlierPassed,concurrent,
            registered:new Set(registered),approvals:new Set(input.approvals),
            courses:state.courses,resolved:state.resolved!,future:term.term!==input.currentTerm,planningStage},term.term);
          if(!eligibility.eligible)problems.push({programme:programme.id,track:track.id,detail:{term:term.term,code,reasons:eligibility.reasons}});
        }
        for(const code of concurrent){earlierPassed.add(code);registered.add(code);}
      }
      const completed=allocate(state.resolved!,new Set(codes),state.courses,input.regionalCodes?new Set(input.regionalCodes):undefined);
      if(!completed.complete)problems.push({programme:programme.id,track:track.id,detail:completed.groups.filter(g=>!g.complete).map(g=>({id:g.id,left:g.required-g.earned,missing:g.missingCodes}))});
      const now=trail.terms.find(t=>t.term===input.currentTerm);
      if(now)expect(validateRegistration(fresh,user,now.items.flatMap(i=>i.code?[i.code]:[])),`${programme.id}/${track.id} current registration`).toEqual([]);
      checked++;
    }
    expect(problems).toEqual([]);expect(checked).toBe(97);
  },90_000);
});
