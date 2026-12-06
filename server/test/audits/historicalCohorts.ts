/** Offline audit of imported entry-year definitions; no student database or network access.
 * Run from the repository: npx tsx server/test/audits/historicalCohorts.ts
 */
import { writeFileSync } from 'node:fs';
import { openDb } from '../../src/db.js';
import { seedDatabase } from '../../src/seed.js';
import { findOrCreateUser } from '../../src/auth.js';
import { curriculumInput, curriculumState, curriculumSupport, programmeDefinition } from '../../src/curriculum/service.js';
import { buildCurriculumTrail } from '../../src/curriculum/engine.js';
import { allocate } from '../../src/curriculum/requirements.js';
import { curriculumCatalogue } from '../../src/curriculum/catalogue.js';
import { courseHistory } from '../../src/courseHistory.js';
import { loadTrailInput } from '../../src/trailRoutes.js';
import { buildTrail } from '../../src/trail.js';

const db=openDb(':memory:');seedDatabase(db,{reset:false});
const programmes=db.prepare('SELECT id,faculty_id,name_th,campus,total_credits FROM programs ORDER BY id').all() as {id:string;faculty_id:string;name_th:string;campus:string;total_credits:number}[];
const user=findOrCreateUser(db,{email:'offline-cohort-audit@test.invalid'});
const rows:Record<string,unknown>[]=[];
for(const p of programmes)for(const year of [2565,2566,2567,2568,2569]){
  const baseDefinition=programmeDefinition(db,p.id);
  const bounded=baseDefinition?.cohortVariants?.some(v=>v.cohort.entryFrom===year&&v.cohort.entryFromTerm);
  for(const entryTerm of bounded?['1','2','S']:['1']){
  const definition=programmeDefinition(db,p.id,year,entryTerm);
  const support=curriculumSupport(db,{program_id:p.id,entry_year:String(year),entry_term:entryTerm});
  const supported=support.status==='verified'||!definition;
  for(const track of definition?.tracks??[{id:'legacy'}]){
    db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id=?,program_id=?,entry_year=?,entry_term=?,curriculum_track=?,curriculum_selections='{}',curriculum_approvals='[]',curriculum_preferences='[]',trail_summers=1,trail_max=22,trail_target='2/80' WHERE user_id=?").run(p.faculty_id,p.id,String(year),entryTerm,track.id,user);
    const history=courseHistory(db,user);
    const row:Record<string,unknown>={programme:p.id,name_th:p.name_th,campus:p.campus,entryYear:year,entryTerm,track:track.id,supported,totalCredits:definition?.totalCredits??p.total_credits,historyCourses:history.courses.length,pastTerms:history.terms.map(t=>t.id)};
    if(supported&&definition){
      const selections:Record<string,string>={};
      for(let step=0;step<15;step++){
        const state=curriculumState(db,user)!;
        const pending=state.resolved!.choices.filter(c=>!c.selected);if(!pending.length)break;
        for(const choice of pending){
          const target=state.resolved!.pending.find(r=>r.id===choice.id)?.credits;
          const minor=choice.options.find(o=>o.id==='reg-minor-law')??choice.options.find(o=>state.minors.find(m=>m.id===o.id)?.requirements.reduce((n,r)=>n+r.credits,0)===target);
          const option=minor??choice.options[0];if(option)selections[choice.id]=option.id;
        }
        db.prepare('UPDATE user_profiles SET curriculum_selections=? WHERE user_id=?').run(JSON.stringify(selections),user);
      }
      const state=curriculumState(db,user)!,input=curriculumInput(db,user)!;
      const catalogue=curriculumCatalogue(db,user)!;
      const groupById=new Map(state.resolved!.leaves.map(r=>[r.id,r]));
      for(const course of catalogue.courses)for(const group of course.curriculum_groups){
        if(groupById.get(group.id)?.category!==group.category)throw new Error(`Catalogue group mismatch ${p.id}/${year}/${entryTerm}/${course.code}`);
      }
      row.catalogueGroupsMatch=true;row.selections=selections;row.requirementCredits=state.resolved!.leaves.reduce((n,r)=>n+r.credits,0);row.pendingChoices=state.resolved!.pending.map(r=>r.id);
      row.plans=[18,21,22].map(maxPerTerm=>{
        const plan=buildCurriculumTrail({...input,maxPerTerm});
        const codes=plan.terms.flatMap(t=>t.items.flatMap(i=>i.code?[i.code]:[]));
        const progress=allocate(state.resolved!,new Set(codes),state.courses,input.regionalCodes?new Set(input.regionalCodes):undefined);
        const overLimit=plan.terms.filter(t=>t.credits>t.max).map(t=>t.term);
        if(overLimit.length||new Set(codes).size!==codes.length)throw new Error(`Invalid plan ${p.id}/${year}/${track.id}/${maxPerTerm}`);
        return {maxPerTerm,credits:plan.terms.reduce((n,t)=>n+t.credits,0),complete:progress.complete,finishTerm:plan.finishTerm,overLimit,unplaced:plan.unplaced};
      });
    }else if(supported){
      row.plans=[18,21,22].map(maxPerTerm=>{
        db.prepare('UPDATE user_profiles SET trail_max=? WHERE user_id=?').run(maxPerTerm,user);
        const input=loadTrailInput(db,user)!;
        const plan=buildTrail(input);
        const overLimit=plan.terms.filter(t=>t.credits>(t.kind==='S'?9:maxPerTerm)).map(t=>t.term);
        if(overLimit.length)throw new Error(`Over-limit legacy plan ${p.id}/${year}/${maxPerTerm}`);
        return {maxPerTerm,credits:plan.terms.reduce((n,t)=>n+t.credits,0),finishTerm:plan.finishTerm,overLimit};
      });
    }
    rows.push(row);
  }
  }
}
const result={checkedAt:'2026-12-06',programmes:programmes.length,programmeYears:programmes.length*5,trackEntryCases:rows.length,enabledTrackEntryCases:rows.filter(r=>r.supported).length,importedOfferingTerms:{central:db.prepare('SELECT DISTINCT term_id FROM (SELECT term_id FROM term_offerings UNION SELECT term_id FROM course_offering_history) ORDER BY term_id').all(),regional:db.prepare('SELECT DISTINCT term_id FROM regional_term_offerings ORDER BY term_id').all()},rows};
writeFileSync(new URL('../../../docs/research/historical-cohort-runtime-audit.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({programmes:result.programmes,trackEntryCases:rows.length,enabledTrackEntryCases:result.enabledTrackEntryCases,unsupported:rows.filter(r=>!r.supported).map(r=>`${r.programme}/${r.entryTerm}/${r.entryYear}/${r.track}`)},null,2));
db.close();
