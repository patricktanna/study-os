import { readFileSync,readdirSync,writeFileSync } from 'node:fs';
import { buildCurriculumTrail } from '../../server/src/curriculum/engine.js';
import { resolveRequirements } from '../../server/src/curriculum/requirements.js';
import type { CurriculumBundle,CourseDefinition } from '../../server/src/curriculum/types.js';
import { loadCurriculumSources } from './load-bundles.js';
const { bundles, courses, minors, globalRules:global, courseMap:map }=loadCurriculumSources();
const out=[];
for(const programme of bundles.flatMap(b=>b.programmes)) for(const original of programme.tracks){
 const track={...original,rules:[...original.rules,...global]},selections:Record<string,string>={};
 for(let j=0;j<15;j++){
  const r=resolveRequirements(programme,track,selections,minors,map);if(!r.choices.some(c=>!c.selected))break;
  for(const c of r.choices.filter(c=>!c.selected))selections[c.id]=(c.options.find(o=>o.id==='hum-minor-history'||o.id==='reg-minor-law')??c.options[0])?.id;
 }
 const start=Date.now();const t=buildCurriculumTrail({programme,track,courses,minors,selections,approvals:[],preferences:[],passed:[],current:[],registered:[],currentTerm:'2/69',firstTerm:'1/70',targetTerm:'2/78',summers:true,maxPerTerm:22,history:{}});
 const result={id:programme.id,track:track.id,selections,finish:t.finishTerm,credits:t.terms.reduce((n,t)=>n+t.credits,0),terms:t.terms.length,unplaced:t.unplaced,extra:t.extraCourses,ms:Date.now()-start};out.push(result);
 console.log(result.id,result.track,result.finish??'INCOMPLETE',result.credits,result.ms,JSON.stringify(result.unplaced));
}
writeFileSync(new URL('./plan-validation.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
