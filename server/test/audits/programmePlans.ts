/**
 * Reproducible, read-only-to-the-app audit. Uses a fresh in-memory migrated database.
 * Run: npx tsx server/test/audits/programmePlans.ts [--output /private/tmp/report.json]
 * Optional iteration filters: --programme ID --track ID. No student/production DB is opened.
 * Planning covers one recorded, coherent choice configuration per track at 18/21/22,
 * with and without summers. Static floor checks enumerate every named choice branch.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createHash } from "node:crypto";
import { openDb } from "../../src/db.js";
import { seedDatabase } from "../../src/seed.js";
import { findOrCreateUser } from "../../src/auth.js";
import { buildTrail, termCreditLimit, termIndex } from "../../src/trail.js";
import { loadTrailInput } from "../../src/trailRoutes.js";
import { buildCurriculumTrail, checkEligibility } from "../../src/curriculum/engine.js";
import { createStagePolicy, stageContext } from "../../src/curriculum/stagePolicy.js";
import { allocate, allowedCodes, creditsOf, resolveRequirements } from "../../src/curriculum/requirements.js";
import { curriculumInput, curriculumState, curriculumView } from "../../src/curriculum/service.js";
import { curriculumCatalogue } from "../../src/curriculum/catalogue.js";
import type { CurriculumProgram } from "../../src/curriculum/types.js";

const args = process.argv.slice(2);
function argument(flag: string) { const i=args.indexOf(flag); return i<0?undefined:args[i+1]; }
const output = resolve(argument("--output") ?? "/private/tmp/termtrail-programme-plan-audit.json");
const onlyProgramme=argument("--programme"), onlyTrack=argument("--track");
const mixedTermLimits = args.includes("--mixed-term-limits");
const started=new Date().toISOString();
const repoRoot = new URL("../../../", import.meta.url);
const sourceFiles=["server/src/trail.ts","server/src/trailRoutes.ts","server/src/planningStage.ts",...readdirSync(new URL("server/src/curriculum/",repoRoot)).filter(f=>f.endsWith(".ts")).map(f=>`server/src/curriculum/${f}`),...readdirSync(new URL("server/migrations/",repoRoot)).filter(f=>f.endsWith(".sql")).map(f=>`server/migrations/${f}`)];
const sourceHashes=Object.fromEntries(sourceFiles.map(file=>[file,createHash("sha256").update(readFileSync(new URL(file,repoRoot))).digest("hex")]));
const log=console.log;
console.log=()=>{};
const db=openDb(":memory:");seedDatabase(db,{reset:false});
console.log=log;
const user=findOrCreateUser(db,{email:"programme-plan-matrix@audit.invalid"});
const currentTerm=(db.prepare("SELECT value FROM settings WHERE key='current_term_id'").get() as {value:string}).value;
const currentYear=2500+Number(currentTerm.split("/")[1]);
const year = Number(currentTerm.split("/")[1]);
const termLimits: Record<string, number> = mixedTermLimits ? {
  [currentTerm]: 12, [`S/${year}`]: 0, [`1/${year+1}`]: 15, [`2/${year+1}`]: 22,
  [`S/${year+1}`]: 3, [`1/${year+2}`]: 10, [`2/${year+2}`]: 21, [`S/${year+2}`]: 6,
} : {};
type ProgrammeRow={id:string;faculty_id:string;campus:string;total_credits:number;definition_json:string|null};
const programmes=db.prepare("SELECT p.id,p.faculty_id,p.campus,p.total_credits,c.definition_json FROM programs p LEFT JOIN curriculum_programs c ON c.program_id=p.id ORDER BY p.id").all() as ProgrammeRow[];
const allTracks=programmes.flatMap(p=>p.definition_json?(JSON.parse(p.definition_json) as CurriculumProgram).tracks.map(t=>({programme:p,trackId:t.id})):[{programme:p,trackId:"legacy"}]);
const selectedTracks=allTracks.filter(x=>(!onlyProgramme||x.programme.id===onlyProgramme)&&(!onlyTrack||x.trackId===onlyTrack));
if(!selectedTracks.length)throw new Error("No programme/track matches the supplied filters");
type Finding={code:string;detail?:unknown};
type CaseResult={programme:string;track:string;cap:number;summers:boolean;engine:string;errors:Finding[];warnings:Finding[];[key:string]:unknown};
const cases:CaseResult[]=[], tracks:Record<string,unknown>[]=[];
const scope={programmeCount:new Set(selectedTracks.map(t=>t.programme.id)).size,trackCount:selectedTracks.length,expectedCases:selectedTracks.length*6,
  wholeCatalogueProgrammeCount:programmes.length,wholeCatalogueTrackCount:allTracks.length,caps:[18,21,22],summerModes:[false,true],currentTerm,currentYear,termLimits,
  selectionPolicy:"Enumerate coherent named choices and prefer a configuration whose resolved floor equals the official total. Within that set prefer History/regional Law, then source order. If none matches, use the smallest published floor at least the official minimum and flag it. No requirements, approvals or passed/current courses are invented.",
  planningChoiceCoverage:"One coherent named choice configuration per track; individual elective combinations are not exhaustive.",
  filters:{programme:onlyProgramme??null,track:onlyTrack??null}};
function save(status:string) {
  const report={started,updated:new Date().toISOString(),status,scope,sourceHashes,
    summary:{cases:cases.length,errors:cases.filter(c=>c.errors.length).length,warnings:cases.filter(c=>c.warnings.length).length,
      unfinished:cases.filter(c=>c.finishTerm===null).length,catalogueMismatches:tracks.filter(t=>(t.catalogue as {errors:Finding[]}).errors.length).length},tracks,cases};
  mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(report,null,2)+"\n");return report;
}
function groupIdentity(g:{id:string;name_th:string;name_en:string;category:string}) { return {id:g.id,name_th:g.name_th,name_en:g.name_en,category:g.category}; }
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const total=(values:number[])=>values.reduce((n,v)=>n+v,0);

try {
for(const {programme,trackId} of selectedTracks) {
  const definition=programme.definition_json?JSON.parse(programme.definition_json) as CurriculumProgram:null;
  const entryYear=definition?Math.min(currentYear,definition.cohort.entryTo??currentYear):currentYear;
  db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id=?,program_id=?,entry_year=?,entry_term='2',curriculum_track=?,curriculum_selections='{}',curriculum_approvals='[]',curriculum_preferences='[]',trail_target='2/80',trail_max=22,trail_summers=0,onboarded=1 WHERE user_id=?")
    .run(programme.faculty_id,programme.id,String(entryYear-2500),definition?trackId:null,user);
  db.prepare("UPDATE user_profiles SET trail_term_limits=? WHERE user_id=?").run(JSON.stringify(termLimits),user);
  const selections:Record<string,string>={};
  let staticChoices:Record<string,unknown>|null=null;
  const initial=curriculumState(db,user);
  if(definition&&initial?.track) {
    const variants:{floor:number;selections:Record<string,string>}[]=[], unresolved:string[][]=[];let nodes=0,limited=false;
    const enumerate=(choice:Record<string,string>):void=>{
      if(++nodes>100000){limited=true;return;}
      const r=resolveRequirements(initial.programme,initial.track!,choice,initial.minors,initial.courses);
      const pending=r.choices.find(c=>!c.selected);
      if(pending){if(!pending.options.length)unresolved.push([pending.id]);for(const option of pending.options)enumerate({...choice,[pending.id]:option.id});return;}
      if(r.pending.length){unresolved.push(r.pending.map(r=>r.id));return;}
      variants.push({floor:total(r.leaves.map(r=>r.credits)),selections:choice});
    };
    enumerate({});
    const exact=variants.filter(v=>v.floor===programme.total_credits);
    const fallbackFloor=Math.min(...variants.filter(v=>v.floor>=programme.total_credits).map(v=>v.floor));
    const candidates=exact.length?exact:variants.filter(v=>v.floor===fallbackFloor);
    const chosen=candidates.find(v=>Object.values(v.selections).some(id=>id==="hum-minor-history"||id==="reg-minor-law"))??candidates[0]??variants[0];
    if(chosen)Object.assign(selections,chosen.selections);
    staticChoices={configurations:variants.length,requiredFloors:[...new Set(variants.map(v=>v.floor))].sort((a,b)=>a-b),officialTotalConfigurationCount:exact.length,
      aboveOfficialCount:variants.filter(v=>v.floor>programme.total_credits).length,belowOfficialCount:variants.filter(v=>v.floor<programme.total_credits).length,
      aboveOfficialExample:variants.find(v=>v.floor>programme.total_credits)??null,belowOfficialExample:variants.find(v=>v.floor<programme.total_credits)??null,unresolved,limited};
    db.prepare("UPDATE user_profiles SET curriculum_selections=? WHERE user_id=?").run(JSON.stringify(selections),user);
  }
  const state=curriculumState(db,user), view=curriculumView(db,user);
  const catalogue={mode:definition?"curriculumCatalogue versus curriculumView":"legacy programme-owned categories",groups:0,courses:0,errors:[] as Finding[]};
  const staticWarnings:Finding[]=[];
  if(definition&&state?.resolved&&state.track&&view) {
    const listed=curriculumCatalogue(db,user);
    const expectedGroups=view.groups.map(groupIdentity);
    catalogue.groups=listed?.groups.length??0;catalogue.courses=listed?.courses.length??0;
    if(!same(listed?.groups,expectedGroups))catalogue.errors.push({code:"CATALOGUE_GROUP_MISMATCH",detail:{expected:expectedGroups,actual:listed?.groups}});
    const expectedCodes=new Set(view.groups.flatMap(g=>g.allowed));
    if(!same([...expectedCodes].sort(),(listed?.courses??[]).map(c=>c.code).sort()))catalogue.errors.push({code:"CATALOGUE_COURSE_SET_MISMATCH"});
    for(const course of listed?.courses??[]) {
      const memberships=view.groups.filter(g=>g.allowed.includes(course.code)).map(groupIdentity);
      if(!same(course.curriculum_groups,memberships)||course.group_id!==memberships[0]?.id||course.category!==memberships[0]?.category) {
        catalogue.errors.push({code:"CATALOGUE_MEMBERSHIP_MISMATCH",detail:course.code});
      }
    }
    for(const leaf of state.resolved.leaves) {
      const pool=allowedCodes(leaf,state.courses,programme.campus==="regional"?new Set((db.prepare("SELECT DISTINCT course_code FROM regional_term_offerings").all() as {course_code:string}[]).map(r=>r.course_code)):undefined);
      if(leaf.kind==="required"&&creditsOf(leaf.codes??[],state.courses)!==leaf.credits)staticWarnings.push({code:"REQUIRED_ROW_CREDIT_DIFFERENCE",detail:{id:leaf.id,declared:leaf.credits,courseCredits:creditsOf(leaf.codes??[],state.courses),codes:leaf.codes}});
      if(creditsOf(pool,state.courses)<leaf.credits)staticWarnings.push({code:"POOL_TOO_SMALL",detail:{id:leaf.id,required:leaf.credits,poolCredits:creditsOf(pool,state.courses)}});
    }
  } else if(!definition) {
    const rows=db.prepare("SELECT course_code,category FROM program_courses WHERE program_id=?").all(programme.id) as {course_code:string;category:string}[];
    catalogue.courses=rows.length;catalogue.groups=new Set(rows.map(r=>r.category)).size;
    const input=loadTrailInput(db,user);
    if(!input||rows.some(r=>input.courses.find(c=>c.code===r.course_code)?.category!==r.category))catalogue.errors.push({code:"LEGACY_CATEGORY_MISMATCH"});
  } else catalogue.errors.push({code:"MISSING_SUPPORTED_CURRICULUM",detail:{entryYear,pending:state?.resolved?.pending.map(r=>r.id)}});
  const trackReport={programme:programme.id,track:trackId,campus:programme.campus,entryYear,officialMinimum:programme.total_credits,selections,staticChoices,staticWarnings,catalogue};
  tracks.push(trackReport);

  for(const cap of [18,21,22])for(const summers of [false,true]) {
    db.prepare("UPDATE user_profiles SET trail_max=?,trail_summers=? WHERE user_id=?").run(cap,Number(summers),user);
    const errors:Finding[]=[...catalogue.errors], warnings:Finding[]=[...staticWarnings];
    const began=Date.now();
    const result:CaseResult={programme:programme.id,track:trackId,cap,summers,engine:definition?"versioned":"legacy",selections,officialMinimum:programme.total_credits,errors,warnings};
    try {
      const versionedInput=definition?curriculumInput(db,user):null;
      const legacyInput=definition?null:loadTrailInput(db,user);
      if(definition&&!versionedInput||!definition&&!legacyInput)throw new Error("No supported planner input");
      const trail=versionedInput?buildCurriculumTrail(versionedInput):buildTrail(legacyInput!);
      const itemCodes=trail.terms.flatMap(t=>t.items.flatMap(i=>i.code?[i.code]:[]));
      if(new Set(itemCodes).size!==itemCodes.length)errors.push({code:"DUPLICATE_PLANNED_COURSE"});
      if(trail.pace!==cap)errors.push({code:"REQUESTED_CAP_IGNORED",detail:{requested:cap,pace:trail.pace}});
      for(const term of trail.terms) {
        const limit=termCreditLimit(term.term,cap,termLimits);
        const actual=total(term.items.map(i=>i.credits));
        if(term.max!==limit||term.credits>limit)errors.push({code:"TERM_CAP",detail:{term:term.term,cap:limit,reportedMax:term.max,credits:term.credits}});
        if(actual!==term.credits)errors.push({code:"TERM_SUM",detail:{term:term.term,actual,credits:term.credits}});
        for(const item of term.items)if(item.code) {
          const stored=db.prepare("SELECT credits FROM courses WHERE code=?").get(item.code) as {credits:number}|undefined;
          if(!stored||stored.credits!==item.credits)errors.push({code:"COURSE_CREDITS",detail:{term:term.term,course:item.code,planned:item.credits,catalogue:stored?.credits}});
        }
        if(!summers&&term.kind==="S")errors.push({code:"SUMMER_DISABLED"});
      }
      const plannedCredits=total(trail.terms.map(t=>t.credits));
      result.effectiveRequiredCredits=trail.credits.total;result.plannedCredits=plannedCredits;
      result.finishTerm=trail.finishTerm;result.unplaced=trail.unplaced;
      result.terms=trail.terms.map(t=>({term:t.term,credits:t.credits,max:t.max,items:t.items.map(i=>({code:i.code,credits:i.credits,category:i.category,...("requirementId"in i?{requirementId:i.requirementId}:{}),...("extra"in i?{extra:i.extra}:{})}))}));
      if(trail.credits.total>programme.total_credits)warnings.push({code:"SELECTED_REQUIREMENTS_EXCEED_OFFICIAL_MINIMUM",detail:{official:programme.total_credits,selected:trail.credits.total}});
      if(trail.credits.total<programme.total_credits)warnings.push({code:"SELECTED_REQUIREMENTS_BELOW_OFFICIAL_MINIMUM",detail:{official:programme.total_credits,selected:trail.credits.total}});
      if(versionedInput&&state?.resolved) {
        const regional=versionedInput.regionalCodes?new Set(versionedInput.regionalCodes):undefined;
        const completed=allocate(state.resolved,new Set(itemCodes),state.courses,regional);
        result.allocatedCredits=completed.credits;result.completedRequirements=completed.complete;
        const projected=trail as ReturnType<typeof buildCurriculumTrail>;
        result.mandatorySummer=projected.mandatorySummer;result.conditional=projected.conditional;result.extraCourses=projected.extraCourses;
        const leftovers=completed.unallocated;
        if(!same([...leftovers].sort(),[...projected.extraCourses].sort()))errors.push({code:"UNEXPLAINED_EXTRA_COURSES",detail:{leftovers,declared:projected.extraCourses}});
        const actualAllocated=total(completed.groups.map(g=>g.allocatedCredits)),extraCredits=creditsOf(leftovers,state.courses);
        result.allocatedCourseCredits=actualAllocated;result.extraCredits=extraCredits;result.allocationRoundingCredits=actualAllocated-trail.credits.total;
        // Completion uses capped earned credits, so it cannot establish that a plan has
        // no unnecessary overfill. Keep unexplained excess an error until justified or
        // fixed; a larger explicitly selected minor floor is reported separately above.
        if(completed.complete&&actualAllocated>trail.credits.total)errors.push({code:"REQUIREMENT_OVERFILL",detail:{selectedFloor:trail.credits.total,allocatedCourseCredits:actualAllocated,
          groups:completed.groups.filter(g=>g.allocatedCredits>g.required).map(g=>({id:g.id,required:g.required,allocated:g.allocatedCredits,codes:g.codes})),necessity:"No source or minimum-combination proof of unavoidable excess; requires review."}});
        if(plannedCredits!==actualAllocated+extraCredits)errors.push({code:"ALLOCATION_CREDIT_RECONCILIATION",detail:{plannedCredits,actualAllocated,extraCredits}});
        if(projected.finishTerm&&!completed.complete)errors.push({code:"FALSE_COMPLETION",detail:completed.groups.filter(g=>!g.complete)});
        const passed=new Set(versionedInput.passed),registered=new Set(versionedInput.registered),stagePolicy=createStagePolicy(versionedInput,state.resolved,state.courses);
        for(const term of projected.terms) {
          const concurrent=new Set(term.items.flatMap(i=>i.code?[i.code]:[])),examKeys=new Set<string>();
          for(const code of concurrent) {
            const check=checkEligibility(code,state.resolved.rules,{passed,concurrent,registered:new Set(registered),approvals:new Set(versionedInput.approvals),courses:state.courses,resolved:state.resolved,future:term.term!==currentTerm,planningStage:stageContext(stagePolicy,passed,state.resolved,state.courses,term.term,regional)},term.term);
            if(!check.eligible)errors.push({code:"COURSE_RULE",detail:{term:term.term,course:code,reasons:check.reasons}});
            if(versionedInput.published?.term===term.term) {
              if(!versionedInput.published.offered.includes(code))errors.push({code:"UNPUBLISHED_CURRENT_COURSE",detail:code});
              const exam=versionedInput.published.exams[code];
              if(exam&&examKeys.has(exam))errors.push({code:"CURRENT_EXAM_CLASH",detail:{term:term.term,course:code,exam}});
              if(exam)examKeys.add(exam);
            }
          }
          concurrent.forEach(code=>{passed.add(code);registered.add(code);});
        }
        for(const extra of leftovers) {
          const remainingCodes=new Set(itemCodes.filter(code=>code!==extra));
          if(!allocate(state.resolved,remainingCodes,state.courses,regional).complete)continue;
          const prior=new Set(versionedInput.passed),registeredWithout=new Set(versionedInput.registered);
          let needed=false;
          for(const term of projected.terms) {
            const together=new Set(term.items.flatMap(i=>i.code&&i.code!==extra?[i.code]:[]));
            for(const code of together)if(!checkEligibility(code,state.resolved.rules,{passed:prior,concurrent:together,registered:new Set(registeredWithout),approvals:new Set(versionedInput.approvals),courses:state.courses,resolved:state.resolved,future:term.term!==currentTerm,planningStage:stageContext(stagePolicy,prior,state.resolved,state.courses,term.term,regional)},term.term).eligible)needed=true;
            together.forEach(code=>{prior.add(code);registeredWithout.add(code);});
          }
          if(!needed)errors.push({code:"UNNECESSARY_EXTRA_COURSE",detail:extra});
        }
        if(!completed.complete) {
          const finding={code:!summers&&projected.mandatorySummer?"SUMMER_REQUIRED_FOR_COMPLETION":"INCOMPLETE_PLAN",detail:projected.unplaced};
          (!summers&&projected.mandatorySummer?warnings:errors).push(finding);
        }
      } else {
        result.completedRequirements=trail.unplaced.length===0&&plannedCredits===trail.credits.left;
        if(!result.completedRequirements)errors.push({code:"LEGACY_INCOMPLETE_OR_CREDIT_MISMATCH"});
      }
      if(trail.finishTerm&&termIndex(trail.finishTerm)>termIndex(trail.target))warnings.push({code:"PAST_TEST_HORIZON_TARGET"});
    }catch(error){errors.push({code:"EXCEPTION",detail:error instanceof Error?error.message:String(error)});result.finishTerm=null;}
    result.ms=Date.now()-began;cases.push(result);
  }
  save("running");
  console.log(`${cases.length}/${scope.expectedCases} ${programme.id}/${trackId}: ${cases.slice(-6).filter(c=>c.errors.length).length} cases with errors`);
}
const report=save("complete");console.log(JSON.stringify({output,...report.summary}));
process.exitCode=report.summary.errors||report.summary.catalogueMismatches?1:0;
}finally{db.close();}
