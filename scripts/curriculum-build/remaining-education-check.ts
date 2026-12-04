import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allocate, allowedCodes, resolveRequirements } from '../../server/src/curriculum/requirements.js';
import { buildCurriculumTrail, checkEligibility, type RuleContext } from '../../server/src/curriculum/engine.js';
import type { CurriculumBundle, CourseDefinition } from '../../server/src/curriculum/types.js';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../server/data/curricula/${name}.json`, import.meta.url), 'utf8')) as CurriculumBundle;
const bundle = read('remaining-education');
const courses = new Map<string, CourseDefinition>([...read('catalogue').courses, ...read('education').courses, ...bundle.courses].map(c => [c.code,c]));
assert.equal(bundle.programmes.length,1);
assert.equal(bundle.programmes[0].tracks.length,2);
assert.equal(courses.get('GAS2701')?.credits,2);
assert.equal(courses.get('GAS2621')?.credits,2);
const results = [];
for (const programme of bundle.programmes) for (const track of programme.tracks) {
  const resolved = resolveRequirements(programme,track,{},[],courses);
  assert.equal(resolved.pending.length,0);
  assert.equal(resolved.leaves.reduce((n,r)=>n+r.credits,0),130);
  const passed = new Set(resolved.leaves.filter(r=>r.kind==='required').flatMap(r=>r.codes??[]));
  for(const r of resolved.leaves.filter(r=>r.kind!=='required')) {
    let total=0;
    const available=allowedCodes(r,courses).filter(c=>!passed.has(c)&&!track.rules.some(rule=>rule.code===c&&rule.blockedReason)&&courses.get(c)!.credits>0);
    for(const code of available) {
      if(total>=r.credits)break;
      passed.add(code);total+=courses.get(code)!.credits;
    }
    assert.equal(total,r.credits,`${track.id}/${r.id} has a supported exact-credit completion`);
  }
  const allocation=allocate(resolved,passed,courses);
  assert.equal(allocation.complete,true);
  assert.equal(allocation.credits,130);
  assert.equal(allocation.groups.flatMap(g=>g.codes).length,new Set(allocation.groups.flatMap(g=>g.codes)).size);
  const context: RuleContext={passed:new Set(),registered:new Set(),concurrent:new Set(),approvals:new Set(),courses,resolved,future:false};
  assert.equal(checkEligibility('GAS2701',track.rules,context,'2/69').eligible,false);
  context.approvals.add('gas2701-instructor-consent');
  assert.equal(checkEligibility('GAS2701',track.rules,context,'2/69').eligible,true);
  context.future=true;
  for(const code of ['SRM2306','GAS2702','GAS3602'])assert.equal(checkEligibility(code,track.rules,context,'1/70').eligible,false);
  // Initial future planning must finish using supported options, including2-credit sports.
  const trail=buildCurriculumTrail({programme,track,courses:[...courses.values()],minors:[],selections:{},approvals:[],preferences:[],passed:[],current:[],registered:[],currentTerm:'2/69',firstTerm:'2/69',targetTerm:'2/73',summers:false,maxPerTerm:22,history:{}});
  assert.notEqual(trail.finishTerm,null);
  assert.equal(trail.terms.every(t=>t.credits<=22),true);
  const planned=trail.terms.flatMap(t=>t.items.map(i=>i.code).filter((c):c is string=>!!c));
  assert.equal(planned.some(c=>['SRM2306','GAS2702','GAS3602'].includes(c)),false);
  assert.equal(planned.filter(c=>c==='SPR4111').length,1);
  results.push({track:track.id,completeCredits:allocation.credits,finishTerm:trail.finishTerm,termCount:trail.terms.length,consentEnforced:true,conflictsBlocked:true});
}
console.log(JSON.stringify({checks:'passed',tracks:results},null,2));
