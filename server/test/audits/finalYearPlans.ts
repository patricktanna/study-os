/** All programme/track plans against their pre-fix default goals. Synthetic DB only.
 * Run: npx tsx server/test/audits/finalYearPlans.ts --baseline FILE --output FILE
 * Baseline is captured from8b73721 before the fixes, entry2569/1, caps default/18/21/22,
 * summers on/off. --programme ID permits focused iteration after a failed case.
 */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {openDb} from '../../src/db.js';
import {seedDatabase} from '../../src/seed.js';
import {findOrCreateUser} from '../../src/auth.js';
import {loadTrailInput} from '../../src/trailRoutes.js';
import {buildTrail,termIndex} from '../../src/trail.js';
import {curriculumInput,curriculumState} from '../../src/curriculum/service.js';
import {buildCurriculumTrail,checkEligibility} from '../../src/curriculum/engine.js';
import {allocate} from '../../src/curriculum/requirements.js';
import {createStagePolicy,stageContext} from '../../src/curriculum/stagePolicy.js';
const args=process.argv.slice(2),arg=(flag:string)=>args[args.indexOf(flag)+1];
if(!args.includes('--baseline')||!args.includes('--output'))throw Error('--baseline and --output required');
const baseline=JSON.parse(readFileSync(arg('--baseline'),'utf8')) as {baseline:string;cases:any[]};
const output=arg('--output'),only=args.includes('--programme')?arg('--programme'):null;
const log=console.log;console.log=()=>{};const db=openDb(':memory:');seedDatabase(db,{reset:false});console.log=log;
const user=findOrCreateUser(db,{email:'final-year-audit@audit.invalid'}),cases:any[]=[];
const started=new Date().toISOString();
const sourceFiles=['server/src/trail.ts','server/src/trailRoutes.ts','server/src/planningStage.ts','server/src/curriculum/engine.ts','server/src/curriculum/service.ts','server/src/curriculum/stagePolicy.ts','server/src/curriculum/requirements.ts'];
const sourceHashes=Object.fromEntries(sourceFiles.map(file=>[file,createHash('sha256').update(readFileSync(new URL('../../../'+file,import.meta.url))).digest('hex')]));
const reported=new Set(['COS4104','BID4901','CMS4806','ELT4900','CCS4508','GEO4900']);
function save(status:string){mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify({started,updated:new Date().toISOString(),status,sourceHashes,baseline:baseline.baseline,entryYear:2569,entryTerm:1,currentTerm:'2/69',policy:'Academic year4 OR75% completed degree credits before the term; automatic planning guidance, not a new RU registration prerequisite.',summary:{cases:cases.length,programmes:new Set(cases.map(c=>c.programme)).size,tracks:new Set(cases.map(c=>c.programme+'/'+c.track)).size,errors:cases.filter(c=>c.errors.length).length,unfinished:cases.filter(c=>!c.finishTerm).length,goalMisses:cases.filter(c=>c.errors.some((e:any)=>e.code==='GOAL_MISSED')).length,earlyLateStage:cases.filter(c=>c.errors.some((e:any)=>['EARLY_FINAL_YEAR','FIRST_THREE_TERMS'].includes(e.code))).length},cases},null,2)+'\n');}
try{
for(const old of baseline.cases.filter(c=>!only||c.programme===only)){
 const p=db.prepare('SELECT faculty_id,total_credits FROM programs WHERE id=?').get(old.programme) as {faculty_id:string;total_credits:number};
 db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id=?,program_id=?,entry_year='69',entry_term='1',target_years=4,curriculum_track=?,curriculum_selections=?,curriculum_approvals='[]',curriculum_preferences='[]',trail_target=?,trail_max=?,trail_summers=?,trail_term_limits='{}',onboarded=1 WHERE user_id=?").run(p.faculty_id,old.programme,old.track==='legacy'?null:old.track,JSON.stringify(old.selections),old.goal,old.cap,Number(old.summers),user);
 const errors:any[]=[],began=Date.now(),result:any={programme:old.programme,track:old.track,cap:old.cap,summers:old.summers,goal:old.goal,previousFinish:old.finishTerm,errors,placements:[]};
 try{
  const input=curriculumInput(db,user),legacy=input?null:loadTrailInput(db,user)!,state=input?curriculumState(db,user)!:null;
  const plan=input?buildCurriculumTrail(input):buildTrail(legacy!);result.finishTerm=plan.finishTerm;result.credits=plan.credits;
  result.totalPlannedCredits=plan.terms.reduce((n,t)=>n+t.credits,0);result.unplaced=plan.unplaced;
  if(old.finishTerm&&!plan.finishTerm)errors.push({code:'NEW_UNPLACED',detail:plan.unplaced});
  if(plan.finishTerm&&termIndex(plan.finishTerm)>termIndex(old.goal))errors.push({code:'GOAL_MISSED',detail:{finish:plan.finishTerm,goal:old.goal}});
  if(plan.finishTerm&&result.totalPlannedCredits!==p.total_credits)errors.push({code:'TOTAL_CREDITS',detail:{planned:result.totalPlannedCredits,official:p.total_credits}});
  const explicit=new Map<string,number>();
  if(input){for(const row of input.track.plan)if(row.code)explicit.set(row.code,Math.min(explicit.get(row.code)??Infinity,row.year));}
  else {for(const course of legacy!.courses)if(course.planYear!==null)explicit.set(course.code,course.planYear);}
  const rows=db.prepare('SELECT code,name_th,name_en FROM courses').all() as {code:string;name_th:string;name_en:string|null}[];
  const independentLate=new Set(rows.filter(c=>reported.has(c.code)||(explicit.get(c.code)??0)>=4||/^[A-Z]{3}49\d\d$/.test(c.code)||/^[A-Z]{3}4\d{3}$/.test(c.code)&&/\b(seminar|internship|practicum|capstone|special problem|independent study|cooperative education)\b|สัมมนา|โครงงาน|ฝึกงาน|ฝึกประสบการณ์|สหกิจ|ปัญหาพิเศษ|ศึกษาอิสระ/i.test(`${c.name_en??''} ${c.name_th}`)).map(c=>c.code));
  if(state)for(const rule of state.resolved!.rules)if(/senior-standing|senior standing/i.test(JSON.stringify(rule)))independentLate.add(rule.code);
  const policy=input?createStagePolicy(input,state!.resolved!,state!.courses):null,done=new Set<string>();let legacyEarned=0;
  const threshold=Math.ceil(plan.credits.total*.75);
  for(const term of plan.terms){
   const earned=input?allocate(state!.resolved!,done,state!.courses,input.regionalCodes?new Set(input.regionalCodes):undefined).credits:legacyEarned;
   const codes=term.items.flatMap(i=>i.code?[i.code]:[]),concurrent=new Set(codes);
   if(term.credits>term.max)errors.push({code:'CAP_EXCEEDED',detail:term});
   if(term.items.reduce((sum,item)=>sum+item.credits,0)!==term.credits)errors.push({code:'TERM_SUM',detail:term.term});
   for(const code of codes){
    if(done.has(code))errors.push({code:'DUPLICATE_COURSE',detail:code});
    if(independentLate.has(code)){
     const placement={code,term:term.term,earnedBefore:earned,threshold};result.placements.push(placement);
     if(['2/69','S/69','1/70'].includes(term.term))errors.push({code:'FIRST_THREE_TERMS',detail:placement});
     if(Number(term.term.split('/')[1])<72&&earned<threshold)errors.push({code:'EARLY_FINAL_YEAR',detail:placement});
    }
    if(input&&state&&policy){
     const eligible=checkEligibility(code,state.resolved!.rules,{passed:done,registered:done,concurrent,approvals:new Set(),courses:state.courses,resolved:state.resolved!,future:term.term!==input.currentTerm,planningStage:stageContext(policy,done,state.resolved!,state.courses,term.term,input.regionalCodes?new Set(input.regionalCodes):undefined)},term.term);
     if(!eligible.eligible)errors.push({code:'PREREQUISITE',detail:{code,term:term.term,reasons:eligible.reasons}});
    }
   }
   codes.forEach(code=>done.add(code));legacyEarned+=term.credits;
  }
  if(input&&plan.finishTerm&&!allocate(state!.resolved!,done,state!.courses,input.regionalCodes?new Set(input.regionalCodes):undefined).complete)errors.push({code:'INCOMPLETE_DEGREE'});
 }catch(error){errors.push({code:'EXCEPTION',detail:String(error)});result.finishTerm=null;}
 result.elapsedMs=Date.now()-began;cases.push(result);save('running');
 console.log(old.programme,old.track,old.cap,old.summers,errors.length?'ERROR '+JSON.stringify(errors):'ok');
}
save('complete');if(cases.some(c=>c.errors.length))process.exitCode=1;
}finally{db.close();}
