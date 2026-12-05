import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import Database from 'better-sqlite3';
import {readFileSync,readdirSync} from 'node:fs';
import {openDb,type DB} from '../src/db.js';
import {seedDatabase} from '../src/seed.js';
import {findOrCreateUser} from '../src/auth.js';
import {buildCurriculumTrail,checkEligibility,type CurriculumInput} from '../src/curriculum/engine.js';
import {allocate,creditsOf} from '../src/curriculum/requirements.js';
import {curriculumInput,curriculumState,curriculumSuggested,validateRegistration} from '../src/curriculum/service.js';
import type {CourseDefinition,CurriculumBundle,CurriculumProgram,CurriculumTrack} from '../src/curriculum/types.js';
const data=JSON.parse(readFileSync(new URL('../data/curricula/registrar-constraints.json',import.meta.url),'utf8')) as CurriculumBundle;
const migrations=new URL('../migrations/',import.meta.url),sql=readFileSync(new URL('079_registrar_eligibility.sql',migrations),'utf8');
let db:DB,sequence=0;
beforeAll(()=>{db=openDb(':memory:');seedDatabase(db,{reset:false});});afterAll(()=>db.close());
function student(cap=22,summers=false){const id=findOrCreateUser(db,{email:`registrar-eligibility-${++sequence}@test`});db.prepare("UPDATE user_profiles SET university_id='ru',program_id='central-science-computerscience',faculty_id='fac-sci',entry_year='69',entry_term='2',curriculum_track='standard',trail_target='2/80',trail_max=?,trail_summers=? WHERE user_id=?").run(cap,Number(summers),id);return id;}
function realCredits(n:number,except:string[]=[]){
 const rows=db.prepare('SELECT code,credits FROM courses WHERE credits IN (1,2,3) ORDER BY code').all() as {code:string;credits:number}[];
 const codes:string[]=[];let left=n;
 for(const credits of [3,2,1])for(const c of rows.filter(c=>c.credits===credits&&!except.includes(c.code))){if(left>=credits){codes.push(c.code);left-=credits;}if(!left)return codes;}
 throw Error(`Cannot build ${n} credit fixture`);
}
describe('current registrar eligibility clauses',()=>{
 it.each([9,12,15,18,21,22].flatMap(cap=>[false,true].map(summers=>({cap,summers}))))('keeps COS4105 out of first-year suggestions and after 120 earned credits, cap $cap summers $summers',({cap,summers})=>{
  const id=student(cap,summers),input=curriculumInput(db,id)!,state=curriculumState(db,id)!;
  expect(curriculumSuggested(db,id).codes).not.toContain('COS4105');
  expect(validateRegistration(db,id,['COS4105']).some(x=>x.reasons.some(r=>r.includes('120')))).toBe(true);
  const plan=buildCurriculumTrail(input),passed=new Set<string>(),registered=new Set<string>();let project=false;
  for(const term of plan.terms){
   const concurrent=new Set(term.items.flatMap(i=>i.code?[i.code]:[]));expect(creditsOf(concurrent,state.courses)).toBeLessThanOrEqual(term.max);
   for(const code of concurrent){expect(checkEligibility(code,state.resolved!.rules,{passed,registered,concurrent,approvals:new Set(),courses:state.courses,resolved:state.resolved!,future:term.term!==input.currentTerm},term.term).eligible,`${code}/${term.term}`).toBe(true);}
   if(concurrent.has('COS4105')){project=true;expect(creditsOf(passed,state.courses)).toBeGreaterThanOrEqual(120);}
   for(const code of concurrent){passed.add(code);registered.add(code);}
  }
  if(cap===21&&summers){
   const position=(code:string)=>plan.terms.findIndex(t=>t.items.some(i=>i.code===code));
   for(const code of ['COS2107','COS3401','COS4104']){expect(position(code)).toBeGreaterThanOrEqual(0);expect(position(code),`${code} before the final project`).toBeLessThan(position('COS4105'));}
  }
  expect(project).toBe(true);expect(plan.unplaced).toEqual([]);expect(plan.finishTerm).not.toBeNull();expect(allocate(state.resolved!,passed,state.courses).complete).toBe(true);
 });
 it.each(Array.from({length:14},(_,i)=>i+9))('keeps current suggestions valid with a specific-term override of %i credits',cap=>{
  const id=student(18);db.prepare('UPDATE user_profiles SET trail_term_limits=? WHERE user_id=?').run(JSON.stringify({'2/69':cap}),id);
  const suggested=curriculumSuggested(db,id);expect(suggested.codes).not.toContain('COS4105');expect(suggested.credits).toBeLessThanOrEqual(cap);expect(validateRegistration(db,id,suggested.codes)).toEqual([]);
 });
 it.each([
  {cap:22,summers:true,limits:{'2/69':9,'S/69':0,'1/70':12,'2/70':18,'S/70':6}},
  {cap:21,summers:false,limits:{'2/69':12,'S/69':0,'1/70':15,'2/70':22,'S/70':3,'1/71':10,'2/71':21,'S/71':6}},
 ] as {cap:number;summers:boolean;limits:Record<string,number>}[])('uses 127 degree credits with mixed loads, delaying the project rather than adding fillers: $cap, summers $summers',({cap,summers,limits})=>{
  const id=student(cap,summers),input=curriculumInput(db,id)!,state=curriculumState(db,id)!;
  const plan=buildCurriculumTrail({...input,termLimits:limits}),passed=new Set<string>(),registered=new Set<string>();
  expect(plan.finishTerm).not.toBeNull();expect(plan.extraCourses).toEqual([]);expect(plan.unplaced).toEqual([]);
  expect(plan.terms.reduce((sum,term)=>sum+term.credits,0)).toBe(127);
  for(const term of plan.terms){
   const concurrent=new Set(term.items.flatMap(item=>item.code?[item.code]:[]));
   expect(creditsOf(concurrent,state.courses)).toBeLessThanOrEqual(term.max);
   if(concurrent.has('COS4105'))expect(creditsOf(passed,state.courses)).toBeGreaterThanOrEqual(120);
   for(const code of concurrent)expect(checkEligibility(code,state.resolved!.rules,{passed,registered,concurrent,approvals:new Set(),courses:state.courses,resolved:state.resolved!,future:term.term!==input.currentTerm},term.term).eligible,`${code}/${term.term}`).toBe(true);
   concurrent.forEach(code=>{passed.add(code);registered.add(code);});
  }
  const allocation=allocate(state.resolved!,passed,state.courses);
  expect(allocation.complete).toBe(true);expect(allocation.groups.every(group=>group.allocatedCredits===group.required)).toBe(true);
 });
 it('uses earned credits, not failed attempts or concurrent proposed credits, at the 119/120 boundary',()=>{
  const id=student(),state=curriculumState(db,id)!,registered=new Set(realCredits(126,['COS4105']));
  for(const earned of [119,120]){
   const passed=new Set(realCredits(earned,['COS4105'])),concurrent=new Set(['COS4105']);
   expect(checkEligibility('COS4105',state.resolved!.rules,{passed,registered,concurrent,approvals:new Set(),courses:state.courses,resolved:state.resolved!,future:true},'1/70').eligible).toBe(earned>=120);
  }
 });
 it('accepts actual failed registrations for a registered-credit gate, but rejects 63 prior plus 3 merely proposed',()=>{
  const id=student();const prior=realCredits(63,['CSC3905']);
  for(const code of prior)db.prepare("INSERT INTO enrollments(user_id,term_id,course_code,status,grade) VALUES (?,'1/69',?,'FAILED','F')").run(id,code);
  expect(curriculumInput(db,id)!.passed).toEqual([]);
  expect(validateRegistration(db,id,['CSC3905']).some(x=>x.code==='CSC3905'&&x.reasons.some(r=>r.includes('65')))).toBe(true);
  const two=(db.prepare('SELECT code FROM courses WHERE credits=2 ORDER BY code').all() as {code:string}[]).find(c=>!prior.includes(c.code)&&c.code!=='CSC3905')!.code;
  db.prepare("INSERT INTO enrollments(user_id,term_id,course_code,status,grade) VALUES (?,'1/69',?,'FAILED','F')").run(id,two);
  expect(validateRegistration(db,id,['CSC3905'])).toEqual([]);
  expect(validateRegistration(db,id,['COS4105']).some(x=>x.reasons.some(r=>r.includes('120')))).toBe(true);
 });
 it('does not use other hypothetical courses from the same future term to reach prior-registration minimums',()=>{
  const courses:CourseDefinition[]=[...Array.from({length:21},(_,i)=>({code:`OLD${1000+i}`,credits:3,name_th:'Previous failed registration',name_en:null})),{code:'NEW1001',credits:2,name_th:'Foundation',name_en:null},{code:'NEW4001',credits:3,name_th:'Placement',name_en:null}];
  const track:CurriculumTrack={id:'main',name_th:'Test',name_en:'Test',requirements:[{id:'required',name_th:'Required',name_en:'Required',category:'CORE',kind:'required',credits:5,codes:['NEW1001','NEW4001']}],rules:[{code:'NEW4001',prerequisite:{registeredCredits:{credits:65}}}],plan:[]};
  const programme:CurriculumProgram={id:'fixture',facultyId:'fixture',facultyName_th:'Test',facultyName_en:'Test',name_th:'Test',name_en:'Test',degree:'BSc',campus:'central',totalCredits:5,cohort:{entryFrom:2569},sources:[],tracks:[track]};
  const input:CurriculumInput={programme,track,courses,minors:[],selections:{},approvals:[],preferences:[],passed:[],current:[],registered:courses.filter(c=>c.code.startsWith('OLD')).map(c=>c.code),currentTerm:'2/69',firstTerm:'2/69',targetTerm:'2/72',summers:false,maxPerTerm:22,history:{}};
  const plan=buildCurriculumTrail(input);
  expect(plan.terms.map(t=>({term:t.term,codes:t.items.map(i=>i.code)}))).toEqual([{term:'2/69',codes:['NEW1001']},{term:'1/70',codes:['NEW4001']}]);
 });
 it('adds the literal prerequisites without weakening guide rules or their corequisites',()=>{
  const state=curriculumState(db,student())!;
  expect(state.track!.rules.filter(r=>r.code==='COS4101').map(r=>r.prerequisite)).toContainEqual({course:'COS3108'});
  expect(state.track!.rules.filter(r=>r.code==='COS4101').map(r=>r.prerequisite)).toContainEqual({all:[{course:'COS3104'},{course:'COS3108'}]});
  expect(state.track!.rules.some(r=>r.code==='COS4106'&&r.corequisite&&'course'in r.corequisite&&r.corequisite.course==='COS4105')).toBe(true);
  for(const rule of data.globalRules!){
   expect(rule.source?.url).toBe('http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf');expect(rule.source?.pages).toHaveLength(1);
   expect(JSON.parse((db.prepare('SELECT definition_json FROM curriculum_global_rules WHERE id=?').get('registrar-269-'+rule.code.toLowerCase()) as {definition_json:string}).definition_json)).toEqual(rule);
  }
 });
});
it('079 is additive and idempotent and never changes credits, schedules, exams, requirements or student records',()=>{
 const old=new Database(':memory:');try{
  old.pragma('foreign_keys=OFF');for(const f of readdirSync(migrations).filter(f=>f.endsWith('.sql')&&f<'079_').sort())old.exec(readFileSync(new URL(f,migrations),'utf8'));old.pragma('foreign_keys=ON');seedDatabase(old,{reset:false});
  const user=findOrCreateUser(old,{email:'registrar-upgrade@test'});old.prepare("INSERT INTO passed_courses(user_id,course_code,term_id,grade) VALUES (?,'COS4105','1/68','A')").run(user);old.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES (?,'2/69','COS4105')").run(user);
  const tables=['courses','term_offerings','regional_term_offerings','class_sessions','curriculum_programs','curriculum_minors','user_profiles','passed_courses','enrollments','plan_items'];
  const snapshots=()=>Object.fromEntries(tables.map(t=>[t,old.prepare(`SELECT * FROM ${t}`).all()]));const before=snapshots(),rules=old.prepare('SELECT * FROM curriculum_global_rules ORDER BY id').all() as {id:string;definition_json:string}[];
  old.exec(sql);expect(snapshots()).toEqual(before);for(const r of rules)expect(old.prepare('SELECT * FROM curriculum_global_rules WHERE id=?').get(r.id)).toEqual(r);
  const once=old.prepare('SELECT * FROM curriculum_global_rules ORDER BY id').all();old.exec(sql);expect(old.prepare('SELECT * FROM curriculum_global_rules ORDER BY id').all()).toEqual(once);expect(old.pragma('foreign_key_check')).toEqual([]);
 }finally{old.close();}
});
