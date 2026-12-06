import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync, readdirSync } from 'node:fs';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { curriculumInput, curriculumState, curriculumSupport, curriculumView, programmeDefinition, approvalOptions } from '../src/curriculum/service.js';
import { curriculumCatalogue } from '../src/curriculum/catalogue.js';
import { buildCurriculumTrail, checkEligibility } from '../src/curriculum/engine.js';
import { allocate, resolveRequirements } from '../src/curriculum/requirements.js';
import type { CurriculumProgram, Requirement } from '../src/curriculum/types.js';

const evidence = JSON.parse(readFileSync(new URL('../../docs/research/science-education-cohorts-2565-2569.json', import.meta.url), 'utf8')) as {
  documents: { faculty:string; year:number; url:string; sha256:string }[];
  matrix: {programme:string;entryYear:number;entryFromTerm?:string;status:string;tracks:string[];totalCredits:number|null;sourceSha256:string;checkedPdfPages?:number[]}[];
  historicalProgrammeCohortDefinitions:number;
};
const directory = new URL('../migrations/', import.meta.url);
const migration = readFileSync(new URL('084_science_education_historical_cohorts.sql', directory), 'utf8');
let db:DB;
beforeAll(() => { db=openDb(':memory:'); seedDatabase(db,{reset:false}); });
afterAll(() => db.close());
function userFor(programme:string,year:number,track?:string) {
  const user=findOrCreateUser(db,{email:`${programme}-${year}-${track??'default'}@cohort-test.invalid`});
  const term=evidence.matrix.find(row=>row.programme===programme&&row.entryYear===year)?.entryFromTerm??'1';
  const p=programmeDefinition(db,programme,year,term)!;
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,faculty_id=?,entry_year=?,entry_term=?,curriculum_track=?,curriculum_selections='{}',curriculum_approvals='[]',trail_target='2/85',trail_max=22,trail_summers=1 WHERE user_id=?")
    .run(programme,p.facultyId,String(year),term,track??p.tracks[0].id,user);
  return user;
}
function nodes(rs:Requirement[]):Requirement[] { return rs.flatMap(r=>[r,...nodes(r.children??[]),...(r.options??[]).flatMap(o=>nodes(o.requirements))]); }
function stripVariants(p:CurriculumProgram) { const {cohortVariants,...rest}=p; return rest; }

describe('official Science/Education entry-year requirements',()=>{
  it('binds all135 programme/cohort decisions to official sources and enables only audited historical cases',()=>{
    expect(evidence.documents).toHaveLength(11);
    expect(evidence.matrix).toHaveLength(135);
    expect(evidence.historicalProgrammeCohortDefinitions).toBe(evidence.matrix.filter(r=>r.entryYear<2569&&r.status!=='not_enabled').length);
    for(const document of evidence.documents) {
      expect(document.url).toMatch(/^https:\/\/(ram|www)\.ru\.ac\.th\/(media\/studyplans|th\/Center_study_plan)\//);
      expect(document.sha256).toMatch(/^[a-f0-9]{64}$/);
    }
    for(const row of evidence.matrix) {
      const supported=curriculumSupport(db,{university_id:'ru',program_id:row.programme,entry_year:String(row.entryYear),entry_term:row.entryFromTerm??'1'});
      expect(supported.status,`${row.programme}/${row.entryYear}`).toBe(row.status==='not_enabled'?'unsupported_cohort':'verified');
      if(row.status!=='not_enabled') {
        expect(row.checkedPdfPages!.length).toBeGreaterThan(0);
        const p=programmeDefinition(db,row.programme,row.entryYear,row.entryFromTerm??'1')!;
        expect(p.totalCredits).toBe(row.totalCredits);
        expect(p.tracks.map(t=>t.id)).toEqual(row.tracks);
        if(row.entryYear<2569)expect(p.cohort).toMatchObject({entryFrom:row.entryYear,entryTo:row.entryYear});
        for(const track of p.tracks) {
          expect(track.requirements.reduce((sum,r)=>sum+r.credits,0),`${p.id}/${row.entryYear}/${track.id}`).toBe(p.totalCredits);
          for(const node of nodes(track.requirements)) {
            for(const code of node.codes??[])expect(db.prepare('SELECT 1 FROM courses WHERE code=?').get(code),`${p.id}/${row.entryYear}/${code}`).toBeTruthy();
            if(node.kind==='required') {
              const credits=(node.codes??[]).reduce((sum,code)=>sum+(p.courseOverrides?.find(c=>c.code===code)?.credits??(db.prepare('SELECT credits FROM courses WHERE code=?').get(code) as {credits:number}).credits),0);
              expect(credits,`${p.id}/${row.entryYear}/${node.id}`).toBe(node.credits);
            }
          }
        }
      }
    }
  });

  it('does not backdate the two programmes opened by the official2/2567 addendum',()=>{
    for(const program_id of ['central-education-health-physical','central-education-industrial-agriculture']) {
      expect(curriculumSupport(db,{program_id,entry_year:'67',entry_term:'1'}).status).toBe('unsupported_cohort');
      for(const entry_term of ['2','S'])expect(curriculumSupport(db,{program_id,entry_year:'67',entry_term}).status).toBe('verified');
      expect(curriculumSupport(db,{program_id,entry_year:'68',entry_term:'1'}).status).toBe('verified');
    }
  });

  it('preserves every current programme, unrelated faculty, course and student record during the migration',()=>{
    const previous=new Database(':memory:');
    try {
      previous.pragma('foreign_keys=OFF');
      for(const f of readdirSync(directory).filter(f=>f.endsWith('.sql')&&f<'084_').sort())previous.exec(readFileSync(new URL(f,directory),'utf8'));
      previous.pragma('foreign_keys=ON');seedDatabase(previous,{reset:false});
      const user=findOrCreateUser(previous,{email:'preserve-education-history@test.invalid'});
      previous.prepare("UPDATE user_profiles SET program_id='central-education-education',entry_year='67',curriculum_track='english' WHERE user_id=?").run(user);
      previous.prepare("INSERT INTO passed_courses(user_id,course_code,grade,term_id) VALUES(?,'RAM1111','A','1/67')").run(user);
      previous.prepare("INSERT INTO plan_items(user_id,course_code,term_id) VALUES(?,'RAM1301','2/69')").run(user);
      const records=()=>Object.fromEntries(['user_profiles','passed_courses','plan_items','term_offerings','curriculum_global_rules'].map(table=>[table,previous.prepare(`SELECT * FROM ${table}`).all()]));
      const before=records();
      const coursesBefore=previous.prepare('SELECT * FROM courses ORDER BY code').all() as {code:string}[];
      const programmes=previous.prepare('SELECT program_id,definition_json FROM curriculum_programs').all() as {program_id:string;definition_json:string}[];
      previous.exec(migration);
      expect(records()).toEqual(before);
      for(const course of coursesBefore)expect(previous.prepare('SELECT * FROM courses WHERE code=?').get(course.code)).toEqual(course);
      const oldCodes=new Set(coursesBefore.map(c=>c.code));
      const newCourses=(previous.prepare('SELECT code,catalogue_only FROM courses').all() as {code:string;catalogue_only:number}[]).filter(c=>!oldCodes.has(c.code));
      expect(newCourses.length).toBeGreaterThan(0);expect(newCourses.every(c=>c.catalogue_only===1)).toBe(true);
      for(const p of programmes) {
        const after=programmeDefinition(previous,p.program_id)!;
        expect(stripVariants(after)).toEqual(stripVariants(JSON.parse(p.definition_json)));
        if(!p.program_id.startsWith('central-science-')&&!p.program_id.startsWith('central-education-'))
          expect(after).toEqual(JSON.parse(p.definition_json));
      }
      expect(previous.pragma('foreign_key_check')).toEqual([]);
    } finally {previous.close();}
  });

  it('uses each historical track’s curriculum groups in the picker and keeps passed credits separate',()=>{
    for(const row of evidence.matrix.filter(r=>r.entryYear<2569&&r.status!=='not_enabled'))for(const track of row.tracks) {
      const user=userFor(row.programme,row.entryYear,track);
      const view=curriculumView(db,user)!;
      expect(view.cohortSupported,`${row.programme}/${row.entryYear}/${track}`).toBe(true);
      const catalogue=curriculumCatalogue(db,user)!;
      expect(catalogue.courses.length).toBeGreaterThan(0);
      expect(catalogue.groups).toEqual(view.groups.map(({id,name_th,name_en,category})=>({id,name_th,name_en,category})));
      for(const course of catalogue.courses)expect(catalogue.groups.some(g=>g.id===course.group_id&&g.category===course.category)).toBe(true);
      const state=curriculumState(db,user)!;
      const passed=view.groups.find(g=>g.category==='GE'&&g.allowed.includes('RAM1000'))?'RAM1000':'RAM1111';
      expect(allocate(state.resolved!,new Set([passed]),state.courses).credits).toBe(3);
    }
  },20000);

  it('retains old prerequisites, explicit uncertain-code reasons and the older seminar year',()=>{
    const cs=curriculumState(db,userFor('central-science-computerscience',2565))!;
    const cos=cs.track!.rules.filter(r=>r.code==='COS4106');
    expect(cos.every(r=>r.prerequisite&&'course'in r.prerequisite&&r.prerequisite.course==='COS4105')).toBe(true);
    expect(cos.every(r=>!r.corequisite)).toBe(true);
    const currentCs=programmeDefinition(db,'central-science-computerscience',2569)!;
    expect(currentCs.tracks[0].rules.find(r=>r.code==='COS4106')?.corequisite).toEqual({course:'COS4105'});
    const thai=curriculumState(db,userFor('central-education-thai',2568))!;
    expect(JSON.stringify(thai.track!.rules.filter(r=>r.code==='CTH3129'))).toContain('CTH2125');
    expect(JSON.stringify(thai.track!.rules.filter(r=>r.code==='CTH3129'))).not.toContain('CTH2124');
    for(const [programme,year,track,code] of [
      ['central-science-materials',2568,'standard','MTT3401'],
      ['central-science-cosmetics',2565,'standard','CCS2104'],
      ['central-science-chemistry',2565,'standard','CMS3203'],
      ['central-education-education',2567,'mathematics','CMA3311'],
      ['central-education-education',2567,'chinese','CCH4403'],
      ['central-education-education',2568,'elementary','CCE3110'],
    ] as const) {
      const state=curriculumState(db,userFor(programme,year,track))!;
      const check=checkEligibility(code,state.resolved!.rules,{passed:new Set(state.courses.keys()),concurrent:new Set(),registered:new Set(state.courses.keys()),approvals:new Set(approvalOptions(state).map(a=>a.id)),courses:state.courses,resolved:state.resolved!,future:true},'1/75');
      expect(check.eligible,`${programme}/${year}/${code}`).toBe(false);
      expect(state.track!.rules.some(r=>r.code===code&&!!r.blockedReason?.th)).toBe(true);
    }
    expect(programmeDefinition(db,'central-science-cosmetics',2567)!.tracks[0].plan.find(p=>p.code==='CCS4508')).toMatchObject({year:4,semester:'1'});
  });

  it('keeps the real 2565 Biology prerequisite laboratory separate from its 135-credit degree',()=>{
    for(const year of [2565,2566,2567,2568,2569]) {
      const user=userFor('central-science-biology',year),state=curriculumState(db,user)!;
      for(const maxPerTerm of [18,21,22]) {
        const plan=buildCurriculumTrail({...curriculumInput(db,user)!,maxPerTerm});
        const items=plan.terms.flatMap(term=>term.items),codes=new Set(items.flatMap(item=>item.code?[item.code]:[]));
        expect(plan.terms.every(term=>term.credits<=term.max)).toBe(true);
        expect(plan.unplaced).toEqual([]);
        expect(plan.credits.total).toBe(135);
        expect(allocate(state.resolved!,codes,state.courses).credits).toBe(135);
        expect(items.reduce((total,item)=>total+item.credits,0),`${year}/${maxPerTerm}`).toBe(year===2565?136:135);
        expect(plan.extraCourses).toEqual(year===2565?['CMS2207']:[]);
        if(year===2565) {
          expect(items.find(item=>item.code==='CMS2207')).toMatchObject({credits:1,extra:true});
          const target=plan.terms.findIndex(term=>term.items.some(item=>item.code==='CMS3507'));
          for(const code of ['CMS2207','CMS2208','CMS3501'])expect(plan.terms.findIndex(term=>term.items.some(item=>item.code===code))).toBeLessThan(target);
          expect(state.track!.notes?.some(note=>note.th.includes('136'))).toBe(true);
        }
      }
    }
  },30000);

  it('completes all separately imported older Education revisions at each supported credit cap',()=>{
    const cases=[
      ...['early-childhood','art','thai','general-science','lifelong','special'].flatMap(key=>[2565,2566].map(year=>({key,year}))),
      {key:'measurement',year:2565},{key:'home',year:2565},
    ];
    for(const {key,year} of cases) {
      const programme='central-education-'+key,user=userFor(programme,year);
      let state=curriculumState(db,user)!;
      const selections:Record<string,string>={};
      for(let n=0;n<5;n++) {
        const resolved=resolveRequirements(state.programme,state.track!,selections,state.minors,state.courses);
        if(!resolved.choices.some(c=>!c.selected))break;
        for(const choice of resolved.choices.filter(c=>!c.selected))if(choice.options[0])selections[choice.id]=choice.options[0].id;
      }
      db.prepare('UPDATE user_profiles SET curriculum_selections=?,curriculum_approvals=? WHERE user_id=?')
        .run(JSON.stringify(selections),JSON.stringify(approvalOptions(state).map(a=>a.id)),user);
      for(const maxPerTerm of [18,21,22]) {
        const input=curriculumInput(db,user)!;
        const plan=buildCurriculumTrail({...input,maxPerTerm});
        const label=`${programme}/${year}/${maxPerTerm}`;
        expect(plan.terms.every(term=>term.credits<=term.max),label).toBe(true);
        expect(plan.unplaced,label).toEqual([]);
        expect(plan.terms.reduce((sum,term)=>sum+term.credits,0),label).toBe(state.programme.totalCredits);
      }
    }
  },20000);

  it('plans the full2567 English Education degree using its own groups and recorded passed courses',()=>{
    const user=userFor('central-education-education',2567,'english');
    let state=curriculumState(db,user)!;
    const selections:Record<string,string>={};
    for(let n=0;n<5;n++) {
      const resolved=resolveRequirements(state.programme,state.track!,selections,state.minors,state.courses);
      if(!resolved.choices.some(c=>!c.selected))break;
      for(const choice of resolved.choices.filter(c=>!c.selected))if(choice.options[0])selections[choice.id]=choice.options[0].id;
    }
    db.prepare('UPDATE user_profiles SET curriculum_selections=?,curriculum_approvals=? WHERE user_id=?')
      .run(JSON.stringify(selections),JSON.stringify(approvalOptions(state).map(a=>a.id)),user);
    for(const max of [18,21,22]) {
      db.prepare('UPDATE user_profiles SET trail_max=? WHERE user_id=?').run(max,user);
      const plan=buildCurriculumTrail(curriculumInput(db,user)!);
      expect(plan.credits.done).toBe(0);
      expect(plan.terms.every(term=>term.credits<=term.max)).toBe(true);
      expect(plan.unplaced,JSON.stringify(plan.unplaced)).toEqual([]);
      expect(plan.terms.reduce((sum,term)=>sum+term.credits,0)).toBe(state.programme.totalCredits);
    }
    db.prepare("INSERT INTO passed_courses(user_id,course_code,grade,term_id) VALUES(?,'RAM1111','A','1/67')").run(user);
    const after=buildCurriculumTrail(curriculumInput(db,user)!);
    expect(after.credits.done).toBe(3);
    expect(after.terms.flatMap(t=>t.items).some(item=>item.code==='RAM1111')).toBe(false);
  });
});
