import { describe, expect, it } from 'vitest';
import { allocate, resolveRequirements } from '../src/curriculum/requirements.js';
import { buildCurriculumTrail, checkEligibility, type CurriculumInput, type RuleContext } from '../src/curriculum/engine.js';
import { approvalOptions, type curriculumState } from '../src/curriculum/service.js';
import type { CourseDefinition, CourseRule, CurriculumProgram, CurriculumTrack, MinorDefinition, Requirement } from '../src/curriculum/types.js';

const source={url:'https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf',pages:[85]};
const department={id:'apprenticeship-department',name_th:'ภาควิชาอนุมัติฝึกงาน',name_en:'Department apprenticeship approval'};
const course=(code:string,credits=3):CourseDefinition=>({code,credits,name_th:code,name_en:code});
const courses=[...Array.from({length:20},(_,i)=>course('PRE'+(1001+i),4)),course('ATS4901'),course('ATS4902'),course('ELE1001'),course('ELE1002')];
const catalogue=new Map(courses.map(c=>[c.code,c]));
const fixed=(id:string,codes:string[],credits:number,category:Requirement['category']='FREE'):Requirement=>({id,codes,credits,category,kind:'required',name_th:id,name_en:id});
const conditional:CourseRule={code:'ATS4901',whenRequirement:'free-apprenticeship',prerequisite:{any:[{earnedCredits:80},{approval:department}]}};
const choice:Requirement={id:'free-route',kind:'select',category:'FREE',credits:6,name_th:'วิชาเลือกเสรี',name_en:'Free-elective route',options:[
 {id:'apprenticeship',name_th:'ฝึกงาน',name_en:'Apprenticeship',requirements:[fixed('free-apprenticeship',['ATS4901','ATS4902'],6)]},
 {id:'ordinary',name_th:'วิชาเลือก',name_en:'Ordinary electives',requirements:[fixed('free-ordinary',['ELE1001','ELE1002'],6)]},
]};
const track:CurriculumTrack={id:'standard',name_th:'มาตรฐาน',name_en:'Standard',requirements:[fixed('core',courses.slice(0,20).map(c=>c.code),80,'CORE'),choice],rules:[conditional],plan:[]};
const programme:CurriculumProgram={id:'fixture',facultyId:'fac-sci',facultyName_th:'วิทยาศาสตร์',facultyName_en:'Science',name_th:'หลักสูตร',name_en:'Programme',campus:'central',degree:'B.Sc.',totalCredits:86,cohort:{entryFrom:2569,entryTo:2569},sources:[source],tracks:[track]};
const resolved=(selection?:string)=>resolveRequirements(programme,track,selection?{'free-route':selection}:{},[],catalogue);
const context=(selection?:string,over:Partial<RuleContext>={}):RuleContext=>({passed:new Set(),concurrent:new Set(),registered:new Set(),approvals:new Set(),courses:catalogue,resolved:resolved(selection),future:false,...over});
const input=(selection?:string):CurriculumInput=>({programme,track,courses,minors:[],selections:selection?{'free-route':selection}:{},approvals:[],preferences:[],passed:[],current:[],registered:[],currentTerm:'2/69',firstTerm:'2/69',targetTerm:'2/74',summers:false,maxPerTerm:22,history:{}});
const state=(selection?:string):NonNullable<ReturnType<typeof curriculumState>>=>({
 profile:{program_id:programme.id,entry_year:'69',curriculum_track:track.id,curriculum_selections:'{}',curriculum_approvals:'[]',curriculum_preferences:'[]',trail_target:null,trail_summers:0,trail_max:22,trail_term_limits:'{}'},
 programme,track,minors:[],courseRows:courses,courses:catalogue,selections:selection?{'free-route':selection}:{},approvals:[],preferences:[],resolved:resolved(selection),cohortSupported:true,
});

describe('rules tied to a selected requirement',()=>{
 it('filters inactive branch rules and defensively ignores them even when passed an unfiltered list',()=>{
  expect(resolved('ordinary').rules).toEqual([]);
  expect(resolved('apprenticeship').rules).toEqual([conditional]);
  expect(checkEligibility('ATS4901',[conditional],context('ordinary'),'2/69').eligible).toBe(true);
  expect(checkEligibility('ATS4901',[conditional],context('apprenticeship'),'2/69').eligible).toBe(false);
 });
 it('requires80 genuinely earned credits or a confirmed approval now',()=>{
  const prior=courses.slice(0,19).map(c=>c.code),last=courses[19].code;
  expect(checkEligibility('ATS4901',[conditional],context('apprenticeship',{passed:new Set(prior),concurrent:new Set([last]),registered:new Set([...prior,last])}),'2/69').eligible).toBe(false);
  expect(checkEligibility('ATS4901',[conditional],context('apprenticeship',{passed:new Set([...prior,last])}),'2/69')).toMatchObject({eligible:true,conditions:[]});
  expect(checkEligibility('ATS4901',[conditional],context('apprenticeship',{approvals:new Set([department.id])}),'2/69')).toMatchObject({eligible:true,conditions:[]});
  expect(checkEligibility('ATS4901',[conditional],context('apprenticeship',{approvals:new Set(['some-other-approval'])}),'2/69').eligible).toBe(false);
 });
 it('labels an unconfirmed future approval instead of treating it as confirmed',()=>{
  expect(checkEligibility('ATS4901',[conditional],context('apprenticeship',{future:true}),'1/70')).toMatchObject({eligible:true,conditions:[department.name_th]});
  // This case isolates unconfirmed approval reporting for an already mature student.
  const trail=buildCurriculumTrail({...input('apprenticeship'),firstTerm:'1/70',entryYear:2566,passed:courses.slice(0,17).map(c=>c.code),preferences:['ATS4901'],maxPerTerm:4});
  const placement=trail.terms.flatMap(t=>t.items).find(i=>i.code==='ATS4901');
  expect(placement?.conditions).toContain(department.name_th);
  expect(trail.conditional).toContain(department.name_th);
  expect(trail.requirementsComplete).toBe(false);
 });
 it('keeps an unanswered branch pending even when all possible courses are passed',()=>{
  const r=resolved();expect(r.rules).toEqual([]);expect(r.pending.map(x=>x.id)).toEqual(['free-route']);
  expect(allocate(r,new Set(courses.map(c=>c.code)),catalogue).complete).toBe(false);
  const trail=buildCurriculumTrail({...input(),passed:courses.map(c=>c.code)});
  expect(trail.requirementsComplete).toBe(false);expect(trail.finishTerm).toBeNull();
 });
 it('matches explicit descendant ids but not a similarly named sibling',()=>{
  const descendant={...resolved('ordinary'),leaves:[fixed('free-apprenticeship/pair',['ATS4901'],3)]};
  const sibling={...descendant,leaves:[fixed('free-apprenticeship-other',['ATS4901'],3)]};
  expect(checkEligibility('ATS4901',[conditional],context(undefined,{resolved:descendant}),'2/69').eligible).toBe(false);
  expect(checkEligibility('ATS4901',[conditional],context(undefined,{resolved:sibling}),'2/69').eligible).toBe(true);
 });
 it('shows approval for the selected free-elective route and hides it for inactive or pending routes',()=>{
  expect(approvalOptions(state('apprenticeship')).map(x=>x.id)).toContain(department.id);
  for(const selection of ['ordinary',undefined]){
   const s=state(selection);s.preferences=['ATS4901'];s.resolved!.rules=[conditional];
   expect(approvalOptions(s).map(x=>x.id)).not.toContain(department.id);
  }
 });
 it('filters selected-minor rules only after its nested branch has resolved',()=>{
  const minor:MinorDefinition={id:'field',name_th:'วิชาโท',name_en:'Field minor',facultyId:'fac-hum',campuses:['central'],source,
   requirements:[{...choice,id:'path',credits:6}],rules:[{...conditional,whenRequirement:'minor/field/free-apprenticeship'}]};
  const minorRequirement:Requirement={id:'minor',kind:'minor',category:'MINOR',credits:6,name_th:'วิชาโท',name_en:'Minor'};
  const t={...track,requirements:[minorRequirement],rules:[]};
  const pending=resolveRequirements(programme,t,{minor:'field'},[minor],catalogue);
  expect(pending.rules).toEqual([]);expect(pending.pending).toHaveLength(1);
  const selected=resolveRequirements(programme,t,{minor:'field','minor/field/path':'apprenticeship'},[minor],catalogue);
  expect(selected.rules).toHaveLength(1);expect(selected.rules[0].whenRequirement).toBe('minor/field/free-apprenticeship');
 });
 it('does not schedule inactive preparatory dependencies',()=>{
  const t={...track,rules:[{code:'ELE1001',whenRequirement:'free-apprenticeship',prerequisite:{course:'ATS4901'}}]};
  const trail=buildCurriculumTrail({...input('ordinary'),track:t,passed:courses.slice(0,20).map(c=>c.code)});
  expect(trail.terms.flatMap(t=>t.items.map(i=>i.code)).sort()).toEqual(['ELE1001','ELE1002']);
  expect(trail.extraCourses).toEqual([]);
 });
});
