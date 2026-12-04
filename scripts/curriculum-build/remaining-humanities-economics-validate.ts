import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { allocate, resolveRequirements } from '../../server/src/curriculum/requirements.js';
import { buildCurriculumTrail, checkEligibility, type RuleContext } from '../../server/src/curriculum/engine.js';
import type { CurriculumBundle, CourseDefinition } from '../../server/src/curriculum/types.js';

const dir=new URL('../../server/data/curricula/',import.meta.url);
const bundles=readdirSync(dir).filter(f=>f.endsWith('.json')&&f!=='catalogue.json').map(f=>JSON.parse(readFileSync(new URL(f,dir),'utf8')) as CurriculumBundle);
const own=JSON.parse(readFileSync(new URL('remaining-humanities-economics.json',dir),'utf8')) as CurriculumBundle;
const courses=new Map<string,CourseDefinition>(JSON.parse(readFileSync(new URL('catalogue.json',dir),'utf8')).courses.map((c:CourseDefinition)=>[c.code,c]));
for(const b of bundles)for(const c of b.courses)courses.set(c.code,c);
const minors=bundles.flatMap(b=>b.minors??[]),globalRules=bundles.flatMap(b=>b.globalRules??[]),results=[];
for(const programme of own.programmes)for(const original of programme.tracks){
 for(const route of programme.id==='economics'?['external-minor','additional-economics']:['standard']){
  const selections:Record<string,string>=programme.id==='economics'?{'minor-route':route,...(route==='external-minor'?{'minor-route/external-minor':'hum-minor-history'}:{})}:{minor:'hum-minor-history'};
  const track={...original,rules:[...original.rules,...globalRules]},resolved=resolveRequirements(programme,track,selections,minors,courses);
  const begin=performance.now(),trail=buildCurriculumTrail({programme,track,courses:[...courses.values()],minors,selections,approvals:[],preferences:[],passed:[],current:[],registered:[],currentTerm:'2/69',firstTerm:'1/70',targetTerm:'2/90',summers:true,maxPerTerm:22,history:{}});
  const passed=new Set<string>(),registered=new Set<string>(),issues:{term:string;code:string;reasons:string[]}[]=[];
  for(const term of trail.terms){
   const concurrent=new Set(term.items.flatMap(i=>i.code?[i.code]:[]));
   const ctx:RuleContext={passed,concurrent,registered:new Set([...registered,...concurrent]),approvals:new Set(),courses,resolved,future:true};
   for(const item of term.items){if(!item.code)continue;const check=checkEligibility(item.code,resolved.rules,ctx,term.term),reasons=[...check.reasons];
    if(passed.has(item.code))reasons.push('Repeated course');if(item.code==='ECO4331'||item.code==='ACC1130')reasons.push('Unresolved optional course was scheduled');
    for(const condition of check.conditions)if(!item.conditions?.includes(condition))reasons.push('Undisclosed future consent');
    if(reasons.length)issues.push({term:term.term,code:item.code,reasons});
   }
   if(term.credits>term.max)issues.push({term:term.term,code:'',reasons:['Credit cap exceeded']});
   for(const code of concurrent){passed.add(code);registered.add(code);}
  }
  const progress=allocate(resolved,passed,courses),allocated=progress.groups.flatMap(g=>g.codes);
  const result={programme:programme.id,track:track.id,minorRoute:route,selections,finish:trail.finishTerm,officialMinimum:programme.totalCredits,selectedRequirements:trail.credits.total,scheduledCredits:trail.terms.reduce((n,t)=>n+t.credits,0),complete:progress.complete,pending:resolved.pending.map(r=>r.id),unplaced:trail.unplaced,termEligibilityIssues:issues,noDoubleCounting:allocated.length===new Set(allocated).size,blockedElectiveNeverScheduled:!passed.has('ECO4331')&&!passed.has('ACC1130'),terms:trail.terms.map(t=>({term:t.term,credits:t.credits,codes:t.items.map(i=>i.code)})),ms:Math.round(performance.now()-begin)};
  results.push(result);console.log(result.programme,result.track,route,result.finish??'INCOMPLETE',issues.length?'RULE ISSUES':'');
 }
}
writeFileSync(new URL('../../docs/research/remaining-programmes-2026-12-04/humanities-economics-plan-validation.json',import.meta.url),JSON.stringify({scenario:{firstTerm:'1/70',summers:true,maxPerTerm:22,confirmedApprovals:[]},results},null,2)+'\n');
const failures=results.filter(r=>!r.complete||r.unplaced.length||r.termEligibilityIssues.length||!r.noDoubleCounting||!r.blockedElectiveNeverScheduled);
console.log(JSON.stringify({scenarios:results.length,complete:results.length-failures.length,failures}));
if(failures.length)process.exitCode=1;
