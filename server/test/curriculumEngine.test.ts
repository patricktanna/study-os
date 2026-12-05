import { describe, expect, it } from 'vitest';
import { allocate, resolveRequirements, allowedCodes } from '../src/curriculum/requirements.js';
import { buildCurriculumTrail, checkEligibility, type CurriculumInput, type RuleContext } from '../src/curriculum/engine.js';
import type { CourseDefinition, CourseRule, CurriculumProgram, CurriculumTrack, MinorDefinition, Requirement } from '../src/curriculum/types.js';

const source={url:'https://www.ru.ac.th/th/Center_study_plan/21/06_69.pdf',pages:[49]};
const course=(code:string,credits=3):CourseDefinition=>({code,credits,name_th:code,name_en:code});
const req=(id:string,credits:number,codes:string[],extra:Partial<Requirement>={}):Requirement=>({id,credits,codes,kind:'required',category:'MAJOR_REQ',name_th:id,name_en:id,...extra});
const track=(requirements:Requirement[],extra:Partial<CurriculumTrack>={}):CurriculumTrack=>({id:'standard',name_th:'หลักสูตร',name_en:'Standard',requirements,rules:[],plan:[],...extra});
const programme=(t:CurriculumTrack):CurriculumProgram=>({id:'fixture',facultyId:'fac-hum',facultyName_th:'มนุษยศาสตร์',facultyName_en:'Humanities',name_th:'หลักสูตร',name_en:'Test degree',degree:'BA',campus:'central',totalCredits:t.requirements.reduce((n,r)=>n+r.credits,0),cohort:{entryFrom:2569,entryTo:2569},sources:[source],tracks:[t]});
const input=(t:CurriculumTrack,courses:CourseDefinition[],extra:Partial<CurriculumInput>={}):CurriculumInput=>({programme:programme(t),track:t,courses,minors:[],selections:{},approvals:[],preferences:[],passed:[],current:[],registered:[],currentTerm:'2/69',firstTerm:'2/69',targetTerm:'2/73',summers:false,maxPerTerm:22,history:{},...extra});
const map=(cs:CourseDefinition[])=>new Map(cs.map(c=>[c.code,c]));
const context=(cs:CourseDefinition[],over:Partial<RuleContext>={}):RuleContext=>({passed:new Set(),concurrent:new Set(),registered:new Set(),approvals:new Set(),courses:map(cs),resolved:{leaves:[],pending:[],choices:[],rules:[]},future:false,...over});
const codesIn=(trail:ReturnType<typeof buildCurriculumTrail>,term:string)=>trail.terms.find(t=>t.term===term)?.items.map(i=>i.code)??[];
const minorReq=()=>req('minor',18,[],{kind:'minor',category:'MINOR'});
const economicsMinor=():MinorDefinition=>({id:'eco-minor',name_th:'เศรษฐศาสตร์',name_en:'Economics',facultyId:'fac-eco',campuses:['central'],source,
 requirements:[req('foundation',6,['ECO1121','ECO1122'],{category:'MINOR'}),req('theory',3,['ECO2121','ECO2122'],{kind:'pool',category:'MINOR',maxCourses:1}),req('elective',6,[],{codes:undefined,kind:'pool',category:'MINOR',filter:{prefixes:['ECO'],minLevel:2000}})],
 topUp:{filter:{prefixes:['ECO'],minLevel:2000}},overlapSubstitution:{filter:{prefixes:['ECO']}}});

describe('curriculum choices and credit accounting',()=>{
 it('leaves a nested language choice open until the student chooses one coherent sequence',()=>{
  const choose=req('language',6,[],{kind:'select',options:[{id:'french',name_th:'ฝรั่งเศส',name_en:'French',requirements:[req('french-sequence',6,['FRE1011','FRE1012'])]},{id:'chinese',name_th:'จีน',name_en:'Chinese',requirements:[req('chinese-sequence',6,['CHI1001','CHI1002'])]}]});
  const t=track([req('major',6,[],{kind:'all',children:[choose]})]);const cs=map(['FRE1011','FRE1012','CHI1001','CHI1002'].map(c=>course(c)));
  const open=resolveRequirements(programme(t),t,{},[],cs);expect(open.pending.map(r=>r.id)).toEqual(['language']);
  expect(allocate(open,new Set(['FRE1011','CHI1001']),cs).complete).toBe(false);
  const selected=resolveRequirements(programme(t),t,{language:'french'},[],cs);
  expect(allocate(selected,new Set(['FRE1011','CHI1001']),cs).complete).toBe(false);
  expect(allocate(selected,new Set(['FRE1011','FRE1012']),cs).complete).toBe(true);
 });
 it('tops up a15-credit Economics minor to18 in Economics, replacing home-major overlap',()=>{
  const cs=map(['ECO1121','ECO1122','ECO2121','ECO2122','ECO3001','ECO3002','ECO3003','ECO3004','ECO3005','HIS1003'].map(c=>course(c)));
  const t=track([req('home-core',3,['ECO1121']),minorReq()]);const r=resolveRequirements(programme(t),t,{minor:'eco-minor'},[economicsMinor()],cs);
  expect(r.leaves.reduce((n,x)=>n+x.credits,0)).toBe(21);
  const extras=r.leaves.filter(x=>x.id.endsWith('/top-up')||x.id.endsWith('/replacement'));
  expect(extras.map(x=>x.credits).sort()).toEqual([3,3]);expect(extras.every(x=>!allowedCodes(x,cs).includes('HIS1003'))).toBe(true);
  const result=allocate(r,new Set(['ECO1121','ECO1122','ECO2121','ECO3001','ECO3002','ECO3003','ECO3004']),cs);
  expect(result.complete).toBe(true);expect(result.credits).toBe(21);expect(result.groups.flatMap(g=>g.codes)).toHaveLength(7);
 });
 it('recognises compulsory overlap inside the selected home-major option',()=>{
  const t=track([req('route',3,[],{kind:'select',options:[{id:'economics-route',name_th:'เศรษฐศาสตร์',name_en:'Economics route',requirements:[req('home-economic',3,['ECO1121'])]}]}),minorReq()]);
  const cs=map(['ECO1121','ECO1122','ECO2121','ECO2122','ECO3001','ECO3002','ECO3003','ECO3004'].map(c=>course(c)));
  const r=resolveRequirements(programme(t),t,{route:'economics-route',minor:'eco-minor'},[economicsMinor()],cs);
  expect(r.leaves.find(x=>x.id==='minor/replacement')?.credits).toBe(3);
 });
 it('includes a selected24-credit minor above the home18-credit floor in the graduation total',()=>{
  const minorCodes=Array.from({length:8},(_,i)=>`DTL300${i+1}`),cs=[course('HOM1001'),...minorCodes.map(c=>course(c))];
  const t=track([req('home',3,['HOM1001']),minorReq()]);
  const minor:MinorDefinition={id:'digital-24',name_th:'เทคโนโลยีดิจิทัล24หน่วยกิต',name_en:'Digital technology24credits',facultyId:'fac-edu',campuses:['central'],source,requirements:[req('digital',24,minorCodes,{category:'MINOR'})]};
  const partial=buildCurriculumTrail(input(t,cs,{minors:[minor],selections:{minor:minor.id},passed:['HOM1001',...minorCodes.slice(0,6)]}));
  expect(programme(t).totalCredits).toBe(21);expect(partial.credits).toMatchObject({total:27,done:21,left:6});expect(partial.requirementsComplete).toBe(false);
  const complete=buildCurriculumTrail(input(t,cs,{minors:[minor],selections:{minor:minor.id},passed:cs.map(c=>c.code)}));
  expect(complete.credits).toMatchObject({total:27,done:27,left:0});expect(complete.requirementsComplete).toBe(true);
 });
 it('never counts the same course in a major, minor and free requirement twice',()=>{
  const t=track([req('major',3,['SOC1013']),req('minor-pool',3,['SOC1013','ANT1013'],{kind:'pool',category:'MINOR'}),req('free',3,['SOC1013','ANT1013','HIS1003'],{kind:'pool',category:'FREE'})]);
  const cs=map(['SOC1013','ANT1013','HIS1003'].map(c=>course(c)));const r=resolveRequirements(programme(t),t,{},[],cs);
  expect(allocate(r,new Set(['SOC1013']),cs).credits).toBe(3);expect(allocate(r,new Set(['SOC1013','ANT1013']),cs).credits).toBe(6);expect(allocate(r,new Set(cs.keys()),cs).complete).toBe(true);
 });
 it('keeps a compulsory zero-credit activity outstanding until completed',()=>{
  const t=track([req('course',3,['BIO1001']),req('activity',0,['BIO1000'],{category:'NON_CREDIT'})]);const cs=map([course('BIO1001'),course('BIO1000',0)]);const r=resolveRequirements(programme(t),t,{},[],cs);
  expect(allocate(r,new Set(['BIO1001']),cs).complete).toBe(false);expect(allocate(r,new Set(['BIO1001','BIO1000']),cs).complete).toBe(true);
  expect(buildCurriculumTrail(input(t,[...cs.values()],{passed:['BIO1001']})).terms.flatMap(x=>x.items).map(x=>x.code)).toContain('BIO1000');
 });
 it('enforces two3-credit courses, not any combination totaling6 credits',()=>{
  const r=req('law-free',6,[],{codes:undefined,kind:'pool',category:'FREE',filter:{credits:[3]},minCourses:2,maxCourses:2});const cs=map([course('LAW1101',2),course('SCI1001',4),course('THA2101'),course('ENG2001')]);
  expect(allowedCodes(r,cs).sort()).toEqual(['ENG2001','THA2101']);const t=track([r]);const resolved=resolveRequirements(programme(t),t,{},[],cs);
  expect(allocate(resolved,new Set(['LAW1101','SCI1001']),cs).complete).toBe(false);expect(allocate(resolved,new Set(['THA2101','ENG2001']),cs).complete).toBe(true);
 });
});

describe('source eligibility and permission conditions',()=>{
 const cs=['PRE1001','PRE1002','PRE1003','LAB2001','SCI2001'].map(c=>course(c));
 it('requires every AND condition and one OR alternative',()=>{
  const rules:CourseRule[]=[{code:'SCI2001',prerequisite:{all:[{course:'PRE1001'},{any:[{course:'PRE1002'},{course:'PRE1003'}]}]}}];
  expect(checkEligibility('SCI2001',rules,context(cs,{passed:new Set(['PRE1001'])}),'2/69').eligible).toBe(false);
  expect(checkEligibility('SCI2001',rules,context(cs,{passed:new Set(['PRE1001','PRE1003'])}),'2/69').eligible).toBe(true);
 });
 it('uses concurrent study for co-requisites but not pass-course prerequisites',()=>{
  const ctx=context(cs,{concurrent:new Set(['LAB2001'])});
  expect(checkEligibility('SCI2001',[{code:'SCI2001',corequisite:{course:'LAB2001'}}],ctx,'2/69').eligible).toBe(true);
  expect(checkEligibility('SCI2001',[{code:'SCI2001',prerequisite:{course:'LAB2001'}}],ctx,'2/69').eligible).toBe(false);
 });
 it('distinguishes registered credits, earned credits and a two-of-three condition',()=>{
  const ctx=context(cs,{registered:new Set(['PRE1001','PRE1002']),passed:new Set(['PRE1001'])});
  expect(checkEligibility('SCI2001',[{code:'SCI2001',prerequisite:{registeredCredits:{credits:6,prefixes:['PRE']}}}],ctx,'2/69').eligible).toBe(true);
  expect(checkEligibility('SCI2001',[{code:'SCI2001',prerequisite:{earnedCredits:6}}],ctx,'2/69').eligible).toBe(false);
  const r:CourseRule={code:'SCI2001',prerequisite:{atLeast:{count:2,of:[{course:'PRE1001'},{course:'PRE1002'},{course:'PRE1003'}]}}};
  expect(checkEligibility('SCI2001',[r],ctx,'2/69').eligible).toBe(false);expect(checkEligibility('SCI2001',[r],{...ctx,passed:new Set(['PRE1001','PRE1003'])},'2/69').eligible).toBe(true);
 });
 it('requires confirmed consent now and marks an unconfirmed future placement conditional',()=>{
  const consent={id:'placement',name_th:'คณะอนุมัติฝึกงาน',name_en:'Faculty placement approval'};const rule:CourseRule={code:'SCI2001',consent};
  expect(checkEligibility('SCI2001',[rule],context(cs),'2/69').eligible).toBe(false);
  const future=checkEligibility('SCI2001',[rule],context(cs,{future:true}),'1/70');expect(future.eligible).toBe(true);expect(future.conditions).toEqual([consent.name_th]);
  expect(checkEligibility('SCI2001',[rule],context(cs,{approvals:new Set(['placement'])}),'2/69').conditions).toEqual([]);
 });
 it('keeps a source contradiction blocked even for future planning',()=>{
  const r:CourseRule={code:'SCI2001',blockedReason:{th:'ต้นฉบับขัดแย้งกัน',en:'Conflicting source'}};
  expect(checkEligibility('SCI2001',[r],context(cs,{future:true,approvals:new Set(['placement']),passed:new Set(['PRE1001','PRE1002','PRE1003'])}),'1/70').eligible).toBe(false);
 });
});

describe('term construction',()=>{
 const fillerFixture=(rules:CourseRule[]=[])=>{
  const cs=[course('COR1001'),course('COR1002'),course('BIG1001'),course('FIL1001',1)];
  const t=track([req('core',6,['COR1001','COR1002']),req('free',3,['BIG1001','FIL1001'],{kind:'pool',category:'FREE'})],{
   rules,plan:[{year:1,semester:'1',requirementId:'core',credits:6},{year:2,semester:'1',requirementId:'free',credits:3}],
  });
  return {cs,t};
 };
 it('removes an automatic spare-credit filler displaced by a later whole-course elective',()=>{
  const {cs,t}=fillerFixture();const trail=buildCurriculumTrail(input(t,cs,{maxPerTerm:4}));
  const items=trail.terms.flatMap(term=>term.items);
  expect(items.map(i=>i.code)).not.toContain('FIL1001');
  expect(items.reduce((n,i)=>n+i.credits,0)).toBe(9);
  expect(trail.extraCourses).toEqual([]);expect(trail.finishTerm).not.toBeNull();
  expect(trail.terms.every(term=>term.credits===term.items.reduce((n,i)=>n+i.credits,0))).toBe(true);
 });
 it.each([
  {code:'COR1002',prerequisite:{course:'FIL1001'}},
  {code:'COR1002',corequisite:{course:'FIL1001'}},
  {code:'COR1002',prerequisite:{registeredCredits:{credits:4,codes:['COR1001','FIL1001']}}},
  {code:'COR1002',subjectCredits:{credits:4,codes:['COR1001','FIL1001']}},
 ] satisfies CourseRule[])('retains an unallocated course needed by a later eligibility rule: %j',rule=>{
  const {cs,t}=fillerFixture([rule]);const trail=buildCurriculumTrail(input(t,cs,{maxPerTerm:4}));
  expect(trail.finishTerm).not.toBeNull();
  const filler=trail.terms.flatMap(term=>term.items).find(i=>i.code==='FIL1001');
  expect(filler?.extra).toBe(true);expect(filler?.requirementId).toBeUndefined();
  expect(trail.extraCourses).toContain('FIL1001');
 });
 it('moves an accumulated-credit gated course later instead of suggesting unnecessary credits',()=>{
  const {cs,t}=fillerFixture([{code:'COR1002',prerequisite:{earnedCredits:4}}]);
  const trail=buildCurriculumTrail(input(t,cs,{maxPerTerm:4}));
  expect(trail.finishTerm).not.toBeNull();expect(trail.extraCourses).toEqual([]);
  expect(trail.terms.flatMap(term=>term.items).map(item=>item.code)).not.toContain('FIL1001');
  expect(trail.terms.reduce((sum,term)=>sum+term.credits,0)).toBe(9);
  const passed=new Set<string>();
  for(const term of trail.terms){
   const concurrent=new Set(term.items.flatMap(item=>item.code?[item.code]:[]));
   for(const code of concurrent)expect(checkEligibility(code,t.rules,context(cs,{passed,concurrent} ),term.term).eligible).toBe(true);
   concurrent.forEach(code=>passed.add(code));
  }
 });
 it('does not remove a filler if that would introduce a new faculty-approval condition',()=>{
  const approval={id:'waiver',name_th:'คณะอนุมัติ',name_en:'Faculty approval'};
  const {cs,t}=fillerFixture([{code:'COR1002',prerequisite:{any:[{earnedCredits:4},{approval}]}}]);
  const trail=buildCurriculumTrail(input(t,cs,{maxPerTerm:4}));
  expect(trail.terms.flatMap(term=>term.items).map(i=>i.code)).toContain('FIL1001');
  expect(trail.conditional).toEqual([]);expect(trail.extraCourses).toContain('FIL1001');
 });
 it('retains a displaced elective needed by an existing current-term registration',()=>{
  const {cs,t}=fillerFixture([{code:'COR1001',corequisite:{course:'FIL1001'}}]);
  const trail=buildCurriculumTrail(input(t,cs,{current:['COR1001'],maxPerTerm:4}));
  const concurrent=new Set(['COR1001',...codesIn(trail,'2/69').filter((c):c is string=>!!c)]);
  expect(checkEligibility('COR1001',t.rules,context(cs,{concurrent}),'2/69').eligible).toBe(true);
  expect(codesIn(trail,'2/69')).toContain('FIL1001');
  expect(trail.extraCourses).toContain('FIL1001');expect(trail.finishTerm).not.toBeNull();
 });
 it.each(['preferences','registered'] as const)('preserves a redundant course the student explicitly selected or registered: %s',field=>{
  const {cs,t}=fillerFixture();const trail=buildCurriculumTrail(input(t,cs,{maxPerTerm:4,[field]:['FIL1001']}));
  expect(trail.terms.flatMap(term=>term.items).find(i=>i.code==='FIL1001')?.extra).toBe(true);
  expect(trail.extraCourses).toContain('FIL1001');
 });
 it.each(['passed','current'] as const)('preserves actual %s study when an elective later displaces its degree allocation',field=>{
  const {cs,t}=fillerFixture();const trail=buildCurriculumTrail(input(t,cs,{maxPerTerm:4,[field]:['FIL1001']}));
  const scheduled=trail.terms.flatMap(term=>term.items).flatMap(i=>i.code?[i.code]:[]);
  const resolved=resolveRequirements(programme(t),t,{},[],map(cs));
  const completed=allocate(resolved,new Set(['FIL1001',...scheduled]),map(cs));
  expect(completed.complete).toBe(true);expect(completed.unallocated).toContain('FIL1001');
  expect(field==='passed'?trail.credits.done:trail.credits.thisTerm).toBe(1);
  expect(scheduled).not.toContain('FIL1001');
 });
 it('skips zero-credit free electives while preserving compulsory activities and explicit course-count requirements',()=>{
  const cs=[course('AAA1000',0),course('BIO1000',0),course('ELE1001',3)];
  const t=track([req('activity',0,['BIO1000'],{category:'NON_CREDIT'}),req('free',3,['AAA1000','ELE1001'],{kind:'pool',category:'FREE'})]);
  const planned=buildCurriculumTrail(input(t,cs)).terms.flatMap(term=>term.items.map(item=>item.code));
  expect(planned).toContain('BIO1000');expect(planned).toContain('ELE1001');expect(planned).not.toContain('AAA1000');
  const counted=track([req('counted-activity',3,['AAA1000','ELE1001'],{kind:'pool',category:'MAJOR_ELEC',minCourses:2,maxCourses:2})]);
  const countedPlan=buildCurriculumTrail(input(counted,cs));
  expect(countedPlan.finishTerm).not.toBeNull();expect(codesIn(countedPlan,'2/69').sort()).toEqual(['AAA1000','ELE1001']);
 });
 it('uses actual2/4/6-credit values and respects the term cap',()=>{
  const cs=[course('LAW1101',2),course('SCI1001',4),course('LIS4209',6)];const t=track([req('all',12,cs.map(c=>c.code))]);const trail=buildCurriculumTrail(input(t,cs,{maxPerTerm:8}));
  expect(trail.terms.every(t=>t.credits<=8)).toBe(true);expect(trail.terms.reduce((n,t)=>n+t.credits,0)).toBe(12);expect(trail.terms.flatMap(t=>t.items).map(c=>c.credits).sort((a,b)=>a-b)).toEqual([2,4,6]);
 });
 it('places a co-requisite pair together and never splits it across a too-small cap',()=>{
  const cs=[course('SCI2001',3),course('LAB2001',1)];const t=track([req('theory',3,['SCI2001']),req('lab',1,['LAB2001'])],{rules:[{code:'SCI2001',corequisite:{course:'LAB2001'}},{code:'LAB2001',corequisite:{course:'SCI2001'}}]});
  expect(codesIn(buildCurriculumTrail(input(t,cs,{maxPerTerm:4})),'2/69').sort()).toEqual(['LAB2001','SCI2001']);
  const blocked=buildCurriculumTrail(input(t,cs,{maxPerTerm:3}));expect(blocked.finishTerm).toBeNull();expect(blocked.terms).toEqual([]);
 });
 it('respects published current offerings and same-slot exam clashes',()=>{
  const cs=['SCI1001','SCI1002','SCI1003'].map(c=>course(c));const t=track([req('all',9,cs.map(c=>c.code))]);
  const trail=buildCurriculumTrail(input(t,cs,{published:{term:'2/69',offered:['SCI1001','SCI1002'],exams:{SCI1001:'2027-03-10 A',SCI1002:'2027-03-10 A'}}}));
  expect(codesIn(trail,'2/69')).toHaveLength(1);expect(codesIn(trail,'2/69')).not.toContain('SCI1003');
  expect(trail.terms.find(t=>t.term==='2/69')?.items.every(i=>i.confirmed)).toBe(true);expect(trail.terms.filter(t=>t.term!=='2/69').flatMap(t=>t.items).every(i=>i.confirmed===false)).toBe(true);
 });
 it('does not treat an in-progress prerequisite as passed when adding current-term courses',()=>{
  const cs=['SCI1001','SCI2001'].map(c=>course(c));const t=track([req('all',6,cs.map(c=>c.code))],{rules:[{code:'SCI2001',prerequisite:{course:'SCI1001'}}]});
  const trail=buildCurriculumTrail(input(t,cs,{current:['SCI1001']}));expect(codesIn(trail,'2/69')).not.toContain('SCI2001');expect(codesIn(trail,'1/70')).toContain('SCI2001');
 });
 it('preserves mandatory summer placement even without historical summer offerings',()=>{
  const t=track([req('field',3,['FLD3001'])],{plan:[{year:1,semester:'S',code:'FLD3001'}],rules:[{code:'FLD3001',offeredTerms:['S']}]});const trail=buildCurriculumTrail(input(t,[course('FLD3001')],{summers:true}));
  expect(trail.mandatorySummer).toBe(true);expect(trail.terms.map(t=>t.term)).toEqual(['S/69']);expect(trail.terms[0].credits).toBeLessThanOrEqual(9);expect(trail.terms[0].items[0].confirmed).toBe(false);
 });
 it('follows a recommended summer choice slot when summer study is enabled',()=>{
  const t=track([req('field-choice',3,['FLD3001','FLD3002'],{kind:'pool'})],{plan:[{year:1,semester:'S',requirementId:'field-choice',credits:3}]});
  const trail=buildCurriculumTrail(input(t,[course('FLD3001'),course('FLD3002')],{summers:true}));expect(trail.mandatorySummer).toBe(false);expect(trail.finishTerm).toBe('S/69');expect(trail.terms.every(t=>t.kind==='S')).toBe(true);
 });
 it('schedules prerequisite closure before a compulsory course, including an extra2-credit course',()=>{
  const cs=[course('SCI3001'),course('MAT2001'),course('MAT1001',2)];const t=track([req('degree',3,['SCI3001'])],{rules:[{code:'SCI3001',prerequisite:{course:'MAT2001'}},{code:'MAT2001',prerequisite:{course:'MAT1001'}}]});
  const trail=buildCurriculumTrail(input(t,cs));expect(codesIn(trail,'2/69')).toEqual(['MAT1001']);expect(codesIn(trail,'1/70')).toEqual(['MAT2001']);expect(codesIn(trail,'2/70')).toEqual(['SCI3001']);expect(trail.extraCourses.sort()).toEqual(['MAT1001','MAT2001']);
 });
 it('schedules a prerequisite outside the degree when every option in a required theory pool needs it',()=>{
  const cs=['ECO1121','ECO1122','ECO1123','ECO2121','ECO2122'].map(c=>course(c));
  const t=track([req('foundation',6,['ECO1121','ECO1122']),req('theory',3,['ECO2121','ECO2122'],{kind:'pool',category:'MINOR',minCourses:1,maxCourses:1})],{rules:[{code:'ECO2121',prerequisite:{course:'ECO1123'}},{code:'ECO2122',prerequisite:{course:'ECO1123'}}]});
  const trail=buildCurriculumTrail(input(t,cs));
  expect(trail.finishTerm).not.toBeNull();expect(trail.unplaced).toEqual([]);expect(codesIn(trail,'2/69')).toContain('ECO1123');
  expect(codesIn(trail,'2/69')).not.toContain('ECO2121');expect(codesIn(trail,'2/69')).not.toContain('ECO2122');
  expect(trail.terms.flatMap(term=>term.items).filter(item=>item.code==='ECO2121'||item.code==='ECO2122')).toHaveLength(1);
 });
});

describe('overlapping choices and existing current registrations',()=>{
 it('finds a valid allocation when a common elective can replace an earlier greedy choice',()=>{
  const cs=map(['ELE1001','ELE1002','ELE1003','ELE1004','ELE1005'].map(c=>course(c)));
  const pools=[['ELE1001','ELE1002'],['ELE1001','ELE1003'],['ELE1001','ELE1004'],['ELE1001','ELE1005'],['ELE1002','ELE1003']];
  const t=track(pools.map((codes,i)=>req('quota-'+i,3,codes,{kind:'pool',minCourses:1,maxCourses:1})));
  const done=allocate(resolveRequirements(programme(t),t,{},[],cs),new Set(cs.keys()),cs);
  expect(done.complete).toBe(true);expect(done.credits).toBe(15);expect(new Set(done.groups.flatMap(g=>g.codes)).size).toBe(5);
 });
 it('counts current registrations toward the current-term credit cap',()=>{
  const cs=[course('CUR1001',6),course('ADD1001',6),course('ADD1002',3)];const t=track([req('all',15,cs.map(c=>c.code))]);
  const trail=buildCurriculumTrail(input(t,cs,{current:['CUR1001'],maxPerTerm:9}));
  const added=trail.terms.find(t=>t.term==='2/69');
  expect((added?.credits??0)+6).toBeLessThanOrEqual(9);
  expect(codesIn(trail,'2/69')).not.toContain('ADD1001');
 });
 it('does not add a course whose exam clashes with a course already being taken this term',()=>{
  const cs=['CUR1001','ADD1001'].map(c=>course(c));const t=track([req('all',6,cs.map(c=>c.code))]);
  const trail=buildCurriculumTrail(input(t,cs,{current:['CUR1001'],published:{term:'2/69',offered:['CUR1001','ADD1001'],exams:{CUR1001:'2027-03-10 A',ADD1001:'2027-03-10 A'}}}));
  expect(codesIn(trail,'2/69')).not.toContain('ADD1001');
 });
 it('does not invent extra prerequisite study when the student already holds an explicit waiver',()=>{
  const cs=[course('PRE1001'),course('REQ3001')];
  const approval={id:'faculty-waiver',name_th:'คณะอนุมัติยกเว้น',name_en:'Faculty waiver'};
  const t=track([req('degree',3,['REQ3001'])],{rules:[{code:'REQ3001',prerequisite:{any:[{course:'PRE1001'},{approval}]}}]});
  const trail=buildCurriculumTrail(input(t,cs,{approvals:['faculty-waiver']}));
  expect(trail.terms.flatMap(t=>t.items).map(i=>i.code)).toEqual(['REQ3001']);expect(trail.extraCourses).toEqual([]);
 });
});

it('uses a parent all/select plan slot to prioritise its actual selected leaf courses',()=>{
 const choice=req('language-choice',6,[],{kind:'select',options:[{id:'french',name_th:'ฝรั่งเศส',name_en:'French',requirements:[req('french-courses',6,['FRE1011','FRE1012'])]}]});
 const t=track([req('early-parent',6,[],{kind:'all',children:[choice]}),req('late',3,['POL4100'])],{plan:[{year:1,semester:'1',requirementId:'early-parent',credits:6},{year:4,semester:'2',code:'POL4100'}]});
 const trail=buildCurriculumTrail(input(t,['FRE1011','FRE1012','POL4100'].map(c=>course(c)),{selections:{'language-choice':'french'},maxPerTerm:3,entryYear:2566}));
 expect(codesIn(trail,'2/69')).toEqual(['FRE1011']);expect(codesIn(trail,'1/70')).toEqual(['FRE1012']);expect(codesIn(trail,'2/70')).toEqual(['POL4100']);
});

it('replaces an Economics theory requirement when both prescribed alternatives are compulsory at home',()=>{
 const t=track([req('home-theory',6,['ECO2121','ECO2122']),minorReq()]);
 const cs=map(['ECO1121','ECO1122','ECO2121','ECO2122','ECO3001','ECO3002','ECO3003','ECO3004'].map(c=>course(c)));
 const r=resolveRequirements(programme(t),t,{minor:'eco-minor'},[economicsMinor()],cs);
 expect(r.leaves.find(x=>x.id==='minor/replacement')?.credits).toBe(3);
 expect(r.leaves.reduce((n,x)=>n+x.credits,0)).toBe(24);
 expect(allocate(r,new Set(cs.keys()),cs).complete).toBe(true);
});

it('can exchange a4-credit greedy pick for two3-credit courses under a6-credit pool cap',()=>{
 const cs=map([course('ELE1001',4),course('ELE1002',3),course('ELE1003',3)]);
 const t=track([req('capped',6,[...cs.keys()],{kind:'pool',maxCredits:6,maxCourses:2})]);
 const result=allocate(resolveRequirements(programme(t),t,{},[],cs),new Set(cs.keys()),cs);
 expect(result.complete).toBe(true);expect(result.groups[0].codes.sort()).toEqual(['ELE1002','ELE1003']);expect(result.unallocated).toEqual(['ELE1001']);
});

it('asks for another minor when its compulsory courses cannot be counted separately from the selected major',()=>{
 const t=track([req('tourism-core',6,['HIS1003','HIS1201']),minorReq()]);
 const cs=map(['HIS1003','HIS1201','HIS2202','HIS3300','HIS3500','HIS3501'].map(c=>course(c)));
 const history:MinorDefinition={id:'history',name_th:'ประวัติศาสตร์',name_en:'History',facultyId:'fac-hum',campuses:['central'],source,requirements:[req('history-fixed',12,['HIS1003','HIS1201','HIS2202','HIS3300'],{category:'MINOR'}),req('history-options',6,['HIS3500','HIS3501'],{kind:'pool',category:'MINOR'})]};
 const r=resolveRequirements(programme(t),t,{minor:'history'},[history],cs);
 expect(r.choices.find(c=>c.id==='minor')?.options).toEqual([]);
 expect(r.pending.map(x=>x.id)).toContain('minor');
 expect(r.leaves.find(x=>x.id==='tourism-core')?.codes).toEqual(['HIS1003','HIS1201']);
});
