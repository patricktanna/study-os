import {beforeAll,afterAll,describe,it,expect} from 'vitest';
import {openDb,type DB} from '../src/db.js';
import {seedDatabase} from '../src/seed.js';
import {findOrCreateUser} from '../src/auth.js';
import {academicYear,finalYearStanding,lateStageSignals} from '../src/planningStage.js';
import {buildCurriculumTrail,checkEligibility,type CurriculumInput,type RuleContext} from '../src/curriculum/engine.js';
import {createStagePolicy,stageContext} from '../src/curriculum/stagePolicy.js';
import {allocate,resolveRequirements} from '../src/curriculum/requirements.js';
import {curriculumInput,curriculumState,validateRegistration} from '../src/curriculum/service.js';
import type {CourseDefinition,CourseRule,CurriculumProgram,CurriculumTrack} from '../src/curriculum/types.js';

const senior={id:'senior-standing',name_th:'คณะรับรองสถานะชั้นปีสุดท้าย',name_en:'Faculty-confirmed senior standing'};
const ci={id:'ci-test4901',name_th:'ผู้สอนอนุญาต',name_en:'Instructor approval'};
function fixture(rules:CourseRule[]=[],zero=false){
 const courses:CourseDefinition[]=['BAS1001','BAS1002','BAS1003','TST4901'].map(code=>({code,name_th:code,name_en:code,credits:code==='TST4901'&&zero?0:3}));
 const track:CurriculumTrack={id:'standard',name_th:'Test',name_en:'Test',requirements:[{id:'core',name_th:'Core',name_en:'Core',kind:'required',category:'MAJOR_REQ',credits:zero?9:12,codes:courses.map(c=>c.code)}],rules,plan:[]};
 const programme:CurriculumProgram={id:'test',facultyId:'test',facultyName_th:'Test',facultyName_en:'Test',name_th:'Test',name_en:'Test',degree:'BSc',campus:'central',totalCredits:zero?9:12,cohort:{entryFrom:2569},sources:[],tracks:[track]};
 const input:CurriculumInput={programme,track,courses,minors:[],selections:{},approvals:[],preferences:[],passed:[],current:[],registered:[],entryYear:2569,currentTerm:'2/69',firstTerm:'2/69',targetTerm:'2/73',summers:true,maxPerTerm:22,history:{}};
 const map=new Map(courses.map(c=>[c.code,c])),resolved=resolveRequirements(programme,track,{},[],map);
 const context=(passed:string[]=[],approvals:string[]=[],future=true,term='1/70'):RuleContext=>{
  const p=new Set(passed),policy=createStagePolicy({...input,approvals},resolved,map);
  return {passed:p,registered:new Set(passed),concurrent:new Set(courses.map(c=>c.code)),approvals:new Set(approvals),courses:map,resolved,future,planningStage:stageContext(policy,p,resolved,map,term)};
 };
 return {input,map,resolved,context};
}

describe('automatic final-year planning policy',()=>{
 it('uses actual academic year or75% already-earned credits, including selected larger degree floors',()=>{
  expect(academicYear(69)).toBe(2569);expect(academicYear(2026)).toBe(2569);
  expect(finalYearStanding({entryYear:2569,termYear:2571,earnedCredits:89,requiredCredits:120}).eligible).toBe(false);
  expect(finalYearStanding({entryYear:2569,termYear:2571,earnedCredits:90,requiredCredits:120}).eligible).toBe(true);
  expect(finalYearStanding({entryYear:2569,termYear:2572,earnedCredits:0,requiredCredits:120}).eligible).toBe(false);
  expect(finalYearStanding({entryYear:2569,termYear:2570,earnedCredits:98,requiredCredits:132})).toMatchObject({eligible:false,minimumEarnedCredits:99});
  expect(finalYearStanding({entryYear:null,termYear:2572,earnedCredits:0,requiredCredits:120}).eligible).toBe(false);
 });
 it('recognises source year4, senior standing and advanced practical work without treating all4xxx theories as capstones',()=>{
  expect(lateStageSignals({code:'CMS4806',name_en:'Chemical Safety',planYear:4})).toEqual(['source_plan_year4']);
  expect(lateStageSignals({code:'CCS4508',name_en:'Seminar in Cosmetic Chemistry',planYear:3})).toContain('advanced_capstone');
  expect(lateStageSignals({code:'GEO4900',name_en:'Internship in Geography',planYear:3})).toContain('advanced_49xx');
  expect(lateStageSignals({code:'BIO4203',seniorStanding:true})).toContain('source_senior_standing');
  expect(lateStageSignals({code:'MGT4201',name_en:'Project Management'})).toEqual([]);
  expect(lateStageSignals({code:'EDU2101',name_en:'Practicum1',planYear:1})).toEqual([]);
  expect(lateStageSignals({code:'CAE3000',name_en:'Teaching Practicum in Art Education',planYear:3})).toEqual([]);
  expect(lateStageSignals({code:'CMA3112',name_en:'Mathematical Activities and Projects',name_th:'กิจกรรมและโครงงานคณิตศาสตร์',planYear:3})).toEqual([]);
  expect(lateStageSignals({code:'VEM3302',name_en:'Technology for Training and Seminars',planYear:3})).toEqual([]);
  expect(lateStageSignals({code:'MTT3901',name_en:'Materials Industrial Training',planYear:3})).toEqual(['source_industrial_training']);
  expect(lateStageSignals({code:'CAE3000',name_en:'Teaching Practicum in Art Education',planYear:4})).toEqual(['source_plan_year4']);
 });
 it('does not use concurrent proposals or unrelated earned credits for accelerated standing',()=>{
  const {context,map,resolved,input}=fixture();
  const ctx=context(['BAS1001','BAS1002']);
  expect(checkEligibility('TST4901',[],ctx,'1/70').eligible).toBe(false);
  expect(checkEligibility('TST4901',[],context(['BAS1001','BAS1002','BAS1003']),'1/70').eligible).toBe(true);
  map.set('EXT1001',{code:'EXT1001',name_th:'Other degree',name_en:null,credits:30});
  const policy=createStagePolicy(input,resolved,map);
  expect(stageContext(policy,new Set(['EXT1001']),resolved,map,'1/70').earnedCredits).toBe(0);
 });
 it('does not treat possible future CI or Senior Standing as an early waiver, but preserves actual source-permitted CI',()=>{
  const rules:CourseRule[]=[{code:'TST4901',prerequisite:{any:[{approval:senior},{approval:ci}]}}];
  const {context}=fixture(rules);
  expect(checkEligibility('TST4901',rules,context(),'1/70').eligible).toBe(false);
  expect(checkEligibility('TST4901',rules,context([],[ci.id]),'1/70').eligible).toBe(true);
  expect(checkEligibility('TST4901',rules,context([],[senior.id]),'1/70').eligible).toBe(true);
  const andRules:CourseRule[]=[{code:'TST4901',prerequisite:{all:[{approval:senior},{approval:ci}]}}];
  expect(checkEligibility('TST4901',andRules,fixture(andRules).context([],[ci.id]),'1/70').eligible).toBe(false);
  const lab={id:'lab-safety',name_th:'ผ่านการอบรมห้องปฏิบัติการ',name_en:'Laboratory safety training'};
  const generic:CourseRule[]=[{code:'TST4901',consent:lab}];
  expect(checkEligibility('TST4901',generic,fixture(generic).context([],[lab.id]),'1/70').eligible).toBe(false);
  const mature=context(['BAS1001','BAS1002','BAS1003']);
  expect(checkEligibility('TST4901',rules,mature,'1/70')).toMatchObject({eligible:true,conditions:[senior.name_th]});
  expect(checkEligibility('TST4901',rules,{...mature,future:false,planningStage:undefined},'2/69').eligible).toBe(false);
 });
 it('keeps zero-credit late work after prior maturity and does not alter actual registrations',()=>{
  const {input}=fixture([],true),plan=buildCurriculumTrail(input);
  expect(plan.terms.find(t=>t.term==='2/69')?.items.map(i=>i.code)).not.toContain('TST4901');
  expect(plan.terms.find(t=>t.items.some(i=>i.code==='TST4901'))?.term).toBe('1/70');
  expect(plan.finishTerm).not.toBeNull();expect(plan.terms.reduce((sum,t)=>sum+t.credits,0)).toBe(9);
  const current=buildCurriculumTrail({...input,current:['TST4901'],registered:['TST4901']});
  expect(current.terms.flatMap(t=>t.items).map(i=>i.code)).not.toContain('TST4901');expect(current.finishTerm).not.toBeNull();
 });
 it('keeps planning guidance out of manual registration eligibility and preserves stronger earned-credit prerequisites',()=>{
  const {context}=fixture([{code:'TST4901',prerequisite:{earnedCredits:12}}]);
  const mature=context(['BAS1001','BAS1002','BAS1003']);
  expect(checkEligibility('TST4901',[],{...context(),planningStage:undefined},'2/69').eligible).toBe(true);
  expect(checkEligibility('TST4901',[{code:'TST4901',prerequisite:{earnedCredits:12}}],mature,'1/70').eligible).toBe(false);
 });
});

let db:DB,seq=0;
beforeAll(()=>{db=openDb(':memory:');seedDatabase(db,{reset:false});});afterAll(()=>db.close());
const programmes=['central-science-computerscience','central-science-biology','central-science-chemistry','central-science-electronics','central-science-cosmetics','central-education-geography','central-science-materials'];
describe('verified final-stage examples in actual programmes',()=>{
 it.each(programmes.flatMap(programme=>[18,21,22].map(cap=>({programme,cap}))))('$programme at$cap keeps every advanced course out of the first three terms and preserves degree completion',({programme,cap})=>{
  const id=findOrCreateUser(db,{email:`final-year-${++seq}@test`});
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year='69',entry_term='1',curriculum_track='standard',trail_target='2/80',trail_summers=1,trail_max=? WHERE user_id=?").run(programme,cap,id);
  const input=curriculumInput(db,id)!,state=curriculumState(db,id)!,plan=buildCurriculumTrail(input);
  expect(input.entryYear).toBe(2569);
  const policy=createStagePolicy(input,state.resolved!,state.courses),passed=new Set<string>(),registered=new Set<string>();
  for(const term of plan.terms){
   const concurrent=new Set(term.items.flatMap(i=>i.code?[i.code]:[]));
   const stage=stageContext(policy,passed,state.resolved!,state.courses,term.term);
   for(const code of concurrent){
    if(['2/69','S/69','1/70'].includes(term.term))expect(policy.lateCourses.has(code),`${code}/${term.term}`).toBe(false);
    expect(checkEligibility(code,state.resolved!.rules,{passed,registered,concurrent,approvals:new Set(),courses:state.courses,resolved:state.resolved!,future:term.term!==input.currentTerm,planningStage:stage},term.term).eligible,`${code}/${term.term}`).toBe(true);
   }
   concurrent.forEach(code=>{passed.add(code);registered.add(code);});
  }
  expect(plan.unplaced).toEqual([]);expect(plan.finishTerm).not.toBeNull();expect(allocate(state.resolved!,passed,state.courses).complete).toBe(true);
  if(programme==='central-science-materials')expect(plan.terms.find(t=>t.items.some(i=>i.code==='MTT3901'))?.term).toBe('S/71');
  expect(plan.planningPolicy).toMatchObject({kind:'final_year',entryYear:2569,minimumEarnedCredits:Math.ceil(plan.credits.total*.75)});
  if(programme==='central-science-computerscience')expect(validateRegistration(db,id,['COS4104'])).toEqual([]);
 });
 it('counts category block exemptions toward final-year standing so 4th-year courses place cleanly (e.g. Law with 36 exempted credits)',()=>{
  const id=findOrCreateUser(db,{email:`final-year-exempt-${++seq}@test`});
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id='law',entry_year='69',entry_term='2',trail_target='2/71',trail_summers=1,trail_max=15,onboarded=1 WHERE user_id=?").run(id);
  db.prepare("INSERT INTO credit_exemptions (user_id, category, credits) VALUES (?, 'GE', 30), (?, 'FREE', 6)").run(id,id);
  for(const code of ['LAW1101','LAW1102','LAW1103','LAW1104','LAW2101','LAW2105','LAW2106','LAW2109','LAW2110']){
   db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)").run(id,code);
  }
  const input=curriculumInput(db,id)!,plan=buildCurriculumTrail(input);
  expect(plan.unplaced).toEqual([]);
  expect(plan.finishTerm).toBe('1/72');
  expect(plan.terms.flatMap(t=>t.items.map(i=>i.code))).toContain('LAW4101');
 });
});
