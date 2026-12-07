import {writeFileSync} from 'node:fs';
import {lateStageSignals} from '../src/planningStage.js';
import {beforeAll,afterAll,it,expect} from 'vitest';
import {openDb,type DB} from '../src/db.js';
import {seedDatabase} from '../src/seed.js';
import {findOrCreateUser} from '../src/auth.js';
import {curriculumInput,curriculumState,programmeDefinition,curriculumSupport} from '../src/curriculum/service.js';
import {buildCurriculumTrail} from '../src/curriculum/engine.js';
import {createStagePolicy,stageContext} from '../src/curriculum/stagePolicy.js';
import {loadTrailInput} from '../src/trailRoutes.js';
import {buildTrail} from '../src/trail.js';
let db:DB,user:string;
beforeAll(()=>{db=openDb(':memory:');seedDatabase(db,{reset:false});user=findOrCreateUser(db,{email:'recheck-progress@test.invalid'});});
afterAll(()=>db.close());
it('all programmes, tracks and 2565–2569 cohorts use progress and earlier guide years for advanced work with near-empty history',()=>{
 const audit:Record<string,unknown>[]=[];
 const programmes=db.prepare('SELECT id,faculty_id FROM programs').all() as {id:string;faculty_id:string}[];
 for(const p of programmes)for(const year of [2565,2566,2567,2568,2569]){
  const definition=programmeDefinition(db,p.id,year,'1');
  const support=curriculumSupport(db,{program_id:p.id,entry_year:String(year),entry_term:'1'});
  if(support.status==='unsupported_cohort')continue;
  for(const track of definition?.tracks??[{id:'legacy'}]){
   const label=`${p.id}/${year}/${track.id}`;
   db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id=?,program_id=?,entry_year=?,entry_term='1',curriculum_track=?,curriculum_selections='{}',curriculum_approvals='[]',curriculum_preferences='[]',trail_target='2/80',trail_summers=1,trail_max=21 WHERE user_id=?").run(p.faculty_id,p.id,String(year),track.id,user);
   const selections:Record<string,string>={};
   for(let n=0;n<15;n++){
    const state=curriculumState(db,user);if(!state?.resolved)break;
    const pending=state.resolved.choices.filter(c=>!c.selected);if(!pending.length)break;
    for(const c of pending){const target=state.resolved.pending.find(r=>r.id===c.id)?.credits;const option=c.options.find(o=>o.id==='reg-minor-law')??c.options.find(o=>state.minors.find(m=>m.id===o.id)?.requirements.reduce((n,r)=>n+r.credits,0)===target)??c.options[0];if(option)selections[c.id]=option.id;}
    db.prepare('UPDATE user_profiles SET curriculum_selections=? WHERE user_id=?').run(JSON.stringify(selections),user);
   }
   const input=curriculumInput(db,user);
   if(!input){
    const old=loadTrailInput(db,user)!,plan=buildTrail({...old,passed:['RAM1101','RAM1111','RAM1131']});
    let earned=plan.creditAllocation.passed.applied;
    const late=new Set(old.courses.filter(c=>lateStageSignals(c).length).map(c=>c.code));
    for(const term of plan.terms){expect(term.credits,label).toBeLessThanOrEqual(term.max);for(const item of term.items)if(item.code&&late.has(item.code))expect(earned,`${label}/${item.code}`).toBeGreaterThanOrEqual(Math.ceil(plan.credits.total*.75));earned+=term.credits;}
    audit.push({programme:p.id,year,track:track.id,finish:plan.finishTerm,unplaced:plan.unplaced});continue;
   }
   const passed=['RAM1101','RAM1111','RAM1131'];
   const plan=buildCurriculumTrail({...input,passed,current:[],registered:passed,firstTerm:'1/70'});
   audit.push({programme:p.id,year,track:track.id,finish:plan.finishTerm,achievable:plan.achievable,unplaced:plan.unplaced,terms:plan.terms.map(t=>({term:t.term,credits:t.credits,courses:t.items.map(i=>i.code)}))});
   const state=curriculumState(db,user)!,policy=createStagePolicy(input,state.resolved!,state.courses),done=new Set(passed);
   for(const term of plan.terms){
    expect(term.credits,`${label}/${term.term}`).toBeLessThanOrEqual(term.max);
    const stage=stageContext(policy,done,state.resolved!,state.courses,term.term,input.regionalCodes?new Set(input.regionalCodes):undefined);
    for(const item of term.items)if(item.code&&policy.lateCourses.has(item.code)){
     expect(stage.standing.byCredits,`${label}/${item.code}/${term.term}: ${stage.earnedCredits}`).toBe(true);
     expect(stage.remainingEarlier.get(item.code)??[],`${label}/${item.code}/${term.term}`).toEqual([]);
    }
    term.items.forEach(i=>{if(i.code)done.add(i.code)});
   }
   if(['central-science-materials','central-science-cosmetics','central-science-chemistry'].includes(p.id)||(p.id==='central-education-education'&&year===2567&&['chinese','mathematics'].includes(track.id))){
    expect(plan.unplaced,label).toEqual([]);expect(plan.achievable,label).toBe(true);
   }
   if(p.id==='central-science-materials')expect(plan.terms.find(t=>t.items.some(i=>i.code==='MTT3901'))?.kind,label).toBe('S');
  }
 }
 if(process.env.TERMTRAIL_AUDIT_OUTPUT)writeFileSync(process.env.TERMTRAIL_AUDIT_OUTPUT,JSON.stringify({checkedAt:new Date().toISOString(),cases:audit.length,rows:audit},null,2)+'\n');
},180000);
it('regional 2565 explicit handbook electives remain eligible beyond the current offering list',()=>{
 db.prepare("UPDATE user_profiles SET program_id='reg-cdm',entry_year='2565',entry_term='1',curriculum_track='standard',curriculum_selections='{}' WHERE user_id=?").run(user);
 const input=curriculumInput(db,user)!;
 expect(input.regionalCodes).toEqual(expect.arrayContaining(['CDM2201','CDM2302','CDM2303','CDM3206','CDM3305','CDM3404']));
});

it('applies verified prerequisite code corrections without erasing unrelated historical rules',()=>{
 for(const year of [2565,2566,2567,2568]){
  expect(programmeDefinition(db,'central-science-materials',year)!.tracks[0].rules.find(r=>r.code==='MTT3401')).toMatchObject({corequisite:{course:'MTT2104'}});
 }
 for(const year of [2565,2566])expect(programmeDefinition(db,'central-science-cosmetics',year)!.tracks[0].rules.find(r=>r.code==='CCS2104')).toMatchObject({prerequisite:{course:'CMS1104'}});
 const chemistry=programmeDefinition(db,'central-science-chemistry',2565)!.tracks[0];
 expect(chemistry.rules.find(r=>r.code==='CMS3203')).toMatchObject({prerequisite:{course:'CMS2202'}});
 expect(chemistry.rules.find(r=>r.code==='CMS3207')).toMatchObject({prerequisite:{all:[{course:'CMS2202'},{course:'CMS2207'}]},source:{pages:[33]}});
 expect(chemistry.rules.find(r=>r.code==='CMS3207')?.blockedReason).toBeUndefined();
 const education=programmeDefinition(db,'central-education-education',2567)!;
 for(const code of ['CCH4403','CMA2201','CMA3311']){
  const rule=education.tracks.flatMap(t=>t.rules).find(r=>r.code===code)!;
  expect(rule.blockedReason).toBeUndefined();
  expect(JSON.stringify(rule)).not.toMatch(/CMA2016|CHI2105|CHI3401/);
 }
});
