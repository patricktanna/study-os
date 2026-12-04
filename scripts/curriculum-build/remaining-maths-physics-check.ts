import { readFileSync,writeFileSync } from 'node:fs';
import { buildCurriculumTrail,checkEligibility } from '../../server/src/curriculum/engine.js';
import { resolveRequirements,allocate } from '../../server/src/curriculum/requirements.js';
import type { CurriculumBundle,CourseRule } from '../../server/src/curriculum/types.js';
import { loadCurriculumSources } from './load-bundles.js';
const dir=new URL('../../server/data/curricula/',import.meta.url);
const addition=JSON.parse(readFileSync(new URL('remaining-maths-physics.json',dir),'utf8')) as CurriculumBundle & {globalRuleReplacements:CourseRule[]};
const {globalRules:globals,minors,courses,courseMap:map}=loadCurriculumSources();
const results=[];
for(const programme of addition.programmes)for(const sourceTrack of programme.tracks){
 const track={...sourceTrack,rules:[...sourceTrack.rules,...globals]}, selections:Record<string,string>={};
 for(let i=0;i<12;i++){
  const pending=resolveRequirements(programme,track,selections,minors,map).choices.filter(c=>!c.selected);if(!pending.length)break;
  for(const c of pending){const o=c.options.find(o=>o.id==='hum-minor-history')??c.options[0];if(o)selections[c.id]=o.id;}
 }
 const resolved=resolveRequirements(programme,track,selections,minors,map);
 if(resolved.pending.length)throw Error('Unresolved choices '+JSON.stringify(resolved.pending));
 const input={programme,track,courses,minors,selections,approvals:[],preferences:[],passed:[],current:[],registered:[],currentTerm:'2/69',firstTerm:'1/70',targetTerm:'2/80',summers:true,maxPerTerm:22,history:{}};
 const trail=buildCurriculumTrail(input),passed=new Set<string>(),registered=new Set<string>();
 if(trail.unplaced.length||!trail.finishTerm)throw Error(track.id+' incomplete: '+JSON.stringify(trail.unplaced));
 for(const term of trail.terms){
  const concurrent=new Set(term.items.flatMap(i=>i.code?[i.code]:[]));
  if(term.credits>(term.kind==='S'?9:22))throw Error('Credit limit');
  for(const code of concurrent){
   if(passed.has(code))throw Error('Repeated '+code);
   if(['MTH3506','MTH4607','PHY3308','PHY4401','PHY4503','ENG1001','ENG1002'].includes(code))throw Error('Blocked elective scheduled');
   const checked=checkEligibility(code,resolved.rules,{passed,concurrent,registered:new Set([...registered,...concurrent]),approvals:new Set<string>(),courses:map,resolved,future:true},term.term);
   if(!checked.eligible)throw Error(JSON.stringify({track:track.id,term:term.term,code,reasons:checked.reasons}));
  }
  concurrent.forEach(c=>{passed.add(c);registered.add(c);});
 }
 const progress=allocate(resolved,passed,map);if(!progress.complete)throw Error('Allocation incomplete');
 results.push({programme:programme.id,track:track.id,selections,finish:trail.finishTerm,credits:progress.credits,sourceMinimum:programme.totalCredits,scheduled:passed.size,blockedElectivesNotScheduled:true,everyScheduledPrerequisiteChecked:true});
}
writeFileSync(new URL('./remaining-maths-physics-plan-check.json',import.meta.url),JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results,null,2));
