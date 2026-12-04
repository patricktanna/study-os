import { readFileSync,readdirSync,writeFileSync } from 'node:fs';
import { resolveRequirements,allocate,allowedCodes } from '../../server/src/curriculum/requirements.js';
import { buildCurriculumTrail,checkEligibility,type RuleContext } from '../../server/src/curriculum/engine.js';
import type { CurriculumBundle,CourseDefinition,CurriculumProgram,CurriculumTrack } from '../../server/src/curriculum/types.js';
const dir=new URL('../../server/data/curricula/',import.meta.url);
const bundles=readdirSync(dir).filter(f=>f.endsWith('.json')&&f!=='catalogue.json').map(f=>JSON.parse(readFileSync(new URL(f,dir),'utf8')) as CurriculumBundle);
const courses=new Map<string,CourseDefinition>((JSON.parse(readFileSync(new URL('catalogue.json',dir),'utf8')).courses as CourseDefinition[]).map(c=>[c.code,c]));
for(const bundle of bundles)for(const c of bundle.courses)courses.set(c.code,c);
const minors=bundles.flatMap(b=>b.minors??[]),programmes=bundles.flatMap(b=>b.programmes),globalRules=bundles.flatMap(b=>b.globalRules??[]);
const regionalSource='server/migrations/071_ready_programmes_2569.sql';
const migration=readFileSync(new URL('../../'+regionalSource,import.meta.url),'utf8');
const regionalCodes=[...migration.matchAll(/INSERT INTO regional_term_offerings .*?VALUES \('2\/69','([A-Z]{3}\d{4})'/g)].map(m=>m[1]);
if(!regionalCodes.length)throw new Error('Regional coverage needs the actual published regional course catalogue');
const results=[];
for(const minor of minors){
 let chosen:{programme:CurriculumProgram;track:CurriculumTrack;selections:Record<string,string>;minorId:string}|undefined;
 for(const programme of programmes){
  for(const original of programme.tracks){
   const selections:Record<string,string>={};
   let r=resolveRequirements(programme,original,selections,minors,courses);
   for(let n=0;n<8;n++){
    const minorChoice=r.choices.find(c=>c.options.some(o=>o.id===minor.id));
    if(minorChoice){selections[minorChoice.id]=minor.id;chosen={programme,track:original,selections,minorId:minorChoice.id};break;}
    const other=r.choices.find(c=>!c.selected&&c.options.length&&!c.options.some(o=>minors.some(m=>m.id===o.id)));
    if(!other)break;selections[other.id]=other.options[0].id;r=resolveRequirements(programme,original,selections,minors,courses);
   }
   if(chosen)break;
  }
  if(chosen)break;
 }
 if(!chosen){results.push({minor:minor.id,error:'No eligible actual programme/track'});continue;}
 const {programme,selections}=chosen,track={...chosen.track,rules:[...chosen.track.rules,...globalRules]};
 const regional=programme.campus==='regional'?new Set(regionalCodes):undefined;
 let r=resolveRequirements(programme,track,selections,minors,courses);
 for(let n=0;n<10;n++){
  const open=r.choices.find(c=>!c.selected&&c.options.length);if(!open)break;
  selections[open.id]=open.options[0].id;r=resolveRequirements(programme,track,selections,minors,courses);
 }
 const eligible=new Set(r.leaves.flatMap(x=>allowedCodes(x,courses,regional)));
 const start=performance.now();const progress=allocate(r,eligible,courses,regional);
 const minorGroups=progress.groups.filter(g=>g.category==='MINOR');const allCodes=progress.groups.flatMap(g=>g.codes);
 const target=r.leaves.filter(x=>x.category==='MINOR').reduce((n,x)=>n+x.credits,0);
 const allocationMs=Math.round(performance.now()-start),planStart=performance.now();
 const plan=buildCurriculumTrail({programme,track,courses:[...courses.values()],minors,selections,approvals:[],preferences:[],passed:[],current:[],registered:[],currentTerm:'2/69',firstTerm:'1/70',targetTerm:'2/90',summers:true,maxPerTerm:22,history:{},...(regional?{regionalCodes}:{} )});
 const planMs=Math.round(performance.now()-planStart),passed=new Set<string>(),registered=new Set<string>();
 const termEligibilityIssues:{term:string;code:string;reasons:string[]}[]=[];
 for(const term of plan.terms){
  const concurrent=new Set(term.items.flatMap(item=>item.code?[item.code]:[]));
  const ctx:RuleContext={passed,concurrent,registered:new Set([...registered,...concurrent]),approvals:new Set(),courses,resolved:r,future:true};
  for(const item of term.items){if(!item.code)continue;const check=checkEligibility(item.code,r.rules,ctx,term.term);
   const reasons=[...check.reasons];
   if(passed.has(item.code))reasons.push('Course is repeated in multiple terms');
   if(regional&&!regional.has(item.code))reasons.push('Course is outside the published regional catalogue');
   for(const condition of check.conditions)if(!item.conditions?.includes(condition))reasons.push('Unreported future condition: '+condition);
   if(reasons.length)termEligibilityIssues.push({term:term.term,code:item.code,reasons});
  }
  for(const code of concurrent){passed.add(code);registered.add(code);}
 }
 const plannedProgress=allocate(r,passed,courses,regional),plannedCodes=plannedProgress.groups.flatMap(g=>g.codes);
 const result={minor:minor.id,homeProgramme:programme.id,track:track.id,selections,requiredMinorCredits:target,allocatedMinorCredits:minorGroups.reduce((n,g)=>n+g.earned,0),minorComplete:minorGroups.length>0&&minorGroups.every(g=>g.complete),wholeProgrammeComplete:progress.complete,noDoubleCounting:allCodes.length===new Set(allCodes).size,ms:allocationMs,issues:minorGroups.filter(g=>!g.complete).map(g=>({id:g.id,missing:g.missingCodes,required:g.required,earned:g.earned})),plan:{finishTerm:plan.finishTerm,terms:plan.terms.length,requiredCredits:plan.credits.total,scheduledCredits:plan.terms.reduce((n,t)=>n+t.credits,0),complete:!!plan.finishTerm&&plannedProgress.complete,noDoubleCounting:plannedCodes.length===new Set(plannedCodes).size,unplaced:plan.unplaced,termEligibilityIssues,conditional:plan.conditional,extraCourses:plan.extraCourses,ms:planMs}};results.push(result);
 console.log(minor.id,programme.id,plan.finishTerm??'INCOMPLETE',planMs+'ms',termEligibilityIssues.length?'ELIGIBILITY ISSUES':'');
}
writeFileSync(new URL('./humanities-minor-coverage.json',import.meta.url),JSON.stringify({minors:minors.length,regionalCatalogue:{term:'2/69',codes:regionalCodes.length,source:regionalSource,access:'public source file'},planScenario:{currentTerm:'2/69',firstTerm:'1/70',summers:true,maxPerTerm:22,approvals:[],futureConsent:'conditional'},results},null,2)+'\n');
console.log(JSON.stringify({minors:minors.length,complete:results.filter(r=>'minorComplete'in r&&r.minorComplete).length,plansComplete:results.filter(r=>'plan'in r&&r.plan.complete).length,noDoubleCounting:results.every(r=>'noDoubleCounting'in r&&r.noDoubleCounting),maxAllocationMs:Math.max(...results.map(r=>'ms'in r?r.ms:0)),issues:results.filter(r=>'error'in r||!r.minorComplete||!r.noDoubleCounting||!r.plan.complete||!r.plan.noDoubleCounting||r.plan.termEligibilityIssues.length)}));
