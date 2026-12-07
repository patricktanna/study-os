import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync, readdirSync } from 'node:fs';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { setSetting } from '../src/api.js';
import { courseHistory, saveCourseHistory } from '../src/courseHistory.js';
import { curriculumInput, curriculumState, curriculumSupport, programmeDefinition } from '../src/curriculum/service.js';
import { buildCurriculumTrail } from '../src/curriculum/engine.js';
import { allowedCodes, allocate, type Resolved } from '../src/curriculum/requirements.js';
import type { Requirement } from '../src/curriculum/types.js';

const migrations = new URL('../migrations/', import.meta.url);
const migration = readFileSync(new URL('085_regional_verified_cohorts.sql', migrations), 'utf8');
const oldCdm = ['CDM2201','CDM2302','CDM2303','CDM3206','CDM3305','CDM3404'];
let db: DB, serial = 0;
beforeAll(() => { db = openDb(':memory:'); seedDatabase(db, { reset: false }); setSetting(db, 'current_term_id', '2/69'); });
afterAll(() => db.close());
function student(programme: string, year: number, track = 'standard', selections: Record<string,string> = {}) {
  const id = findOrCreateUser(db, { email: `regional-cohort-${++serial}@test.invalid` });
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year=?,entry_term='1',curriculum_track=?,curriculum_selections=?,trail_max=22,trail_target='2/80',trail_summers=1,onboarded=1 WHERE user_id=?")
    .run(programme, String(year), track, JSON.stringify(selections), id);
  return id;
}

describe('verified historical regional and Political Science requirements', () => {
  it('migrates only reviewed curriculum metadata and variants, retaining requirements and student records', () => {
    const previous = new Database(':memory:');
    try {
      previous.pragma('foreign_keys=OFF');
      for (const file of readdirSync(migrations).filter(f => f.endsWith('.sql') && f < '085_').sort()) previous.exec(readFileSync(new URL(file, migrations), 'utf8'));
      previous.pragma('foreign_keys=ON'); seedDatabase(previous, { reset: false });
      const id = findOrCreateUser(previous, { email: 'regional-migration-preservation@test.invalid' });
      previous.prepare("UPDATE user_profiles SET program_id='reg-cdm',entry_year='65' WHERE user_id=?").run(id);
      previous.prepare("INSERT INTO passed_courses(user_id,course_code,term_id) VALUES (?,'CDM2201','S/65')").run(id);
      previous.prepare("INSERT INTO plan_items(user_id,course_code,term_id) VALUES (?,'CDM1101','2/69')").run(id);
      const records = () => Object.fromEntries(['user_profiles','passed_courses','plan_items'].map(table => [table, previous.prepare(`SELECT * FROM ${table} WHERE user_id=?`).all(id)]));
      const before = records();
      const definitions = previous.prepare('SELECT program_id,definition_json FROM curriculum_programs').all() as {program_id:string;definition_json:string}[];
      previous.exec(migration);
      expect(records()).toEqual(before);
      for (const {program_id,definition_json} of definitions) {
        const old = JSON.parse(definition_json), next = programmeDefinition(previous,program_id)!;
        if (['reg-law','reg-mgt','reg-pa','reg-cdm','political-science','economics','hum-japanese'].includes(program_id)) {
          expect(next.tracks.map(t => ({...t,notes:undefined}))).toEqual(old.tracks.map((t:any) => ({...t,notes:undefined})));
          expect(next.totalCredits).toBe(old.totalCredits);
        } else expect(next).toEqual(old);
      }
      expect(previous.pragma('foreign_key_check')).toEqual([]);
    } finally { previous.close(); }
  });

  it.each([2565,2566,2567,2568,2569])('loads every regional degree and correct historical Politics pools for %i', year => {
    for (const [programme,total] of [['reg-law',140],['reg-mgt',132],['reg-pa',126],['reg-cdm',126]] as const) {
      expect(curriculumSupport(db,{program_id:programme,entry_year:String(year)}).status).toBe('verified');
      const definition = programmeDefinition(db,programme,year)!;
      expect(definition.totalCredits).toBe(total);
      expect(definition.tracks[0].requirements.reduce((n,r)=>n+r.credits,0)).toBe(total);
      expect(definition.sources.some(s => s.url.includes(`/${year}/`) || year === 2569 && s.url.includes('campus_169_3.pdf'))).toBe(true);
    }
    const expected = year <= 2566 ? [68,41,62] : year === 2567 ? [70,42,62] : year === 2568 ? [75,42,62] : [75,44,63];
    const political = programmeDefinition(db,'political-science',year)!;
    expect(curriculumSupport(db,{program_id:'political-science',entry_year:String(year)}).status).toBe('verified');
    expect(political.tracks.map(t=>t.requirements.find(r=>r.id==='major-elective')!.codes!.length)).toEqual(expected);
    for (const track of political.tracks) expect(track.requirements.reduce((n,r)=>n+r.credits,0)).toBe(126);
    expect(political.tracks[1].requirements.find(r=>r.id==='major-elective')!.codes!.includes('POL4214')).toBe(year===2569);
    for (const programme of ['reg-law','reg-mgt','reg-pa','reg-cdm','political-science']) expect(curriculumSupport(db,{program_id:programme,entry_year:'2564'}).status).toBe('unsupported_cohort');
  });

  it('uses the original regional CDM minor and elective pool without changing newer cohorts', () => {
    for (const year of [2565,2566,2567,2568,2569]) {
      const state = curriculumState(db,student('reg-cdm',year,'standard',{minor:'reg-minor-pol'}))!;
      const elective = state.track!.requirements.find(r=>r.id==='major_elec')!;
      expect(oldCdm.every(code=>elective.codes!.includes(code))).toBe(year===2565);
      const minor = state.minors.find(m=>m.id==='reg-minor-pol')!;
      if (year<=2566) {
        expect(minor.requirements).toHaveLength(1);
        expect(minor.requirements[0]).toMatchObject({kind:'pool',credits:15,filter:{prefixes:['POL'],campus:'regional'}});
        expect(minor.requirements[0].filter?.minLevel).toBeUndefined();
      } else {
        expect(minor.requirements[0]).toMatchObject({kind:'required',credits:9,codes:['POL2106','POL2200','POL2300']});
        expect(minor.requirements[1].credits).toBe(6);
      }
    }
  });

  it.each([2565,2566,2567,2568,2569])('builds complete 126-credit plans for all three Political Science tracks in %i', year => {
    for (const track of ['government','international-relations','public-administration']) {
      const id=student('political-science',year,track,{'foreign-language':'arabic'});
      const plan=buildCurriculumTrail(curriculumInput(db,id)!);
      expect(plan.unplaced,`${track}/${year}`).toEqual([]);
      expect(plan.terms.reduce((n,t)=>n+t.credits,0),`${track}/${year}`).toBe(126);
      expect(plan.terms.every(t=>t.credits<=t.max)).toBe(true);
    }
  });

  it.each(['reg-law','reg-mgt','reg-pa','reg-cdm'])('%s plans the verified 2567 degree and counts saved passes exactly once', programme => {
    const id = student(programme,2567,'standard',{minor:'reg-minor-pol'});
    const initial = buildCurriculumTrail(curriculumInput(db,id)!);
    expect(initial.unplaced).toEqual([]);
    expect(initial.terms.reduce((n,t)=>n+t.credits,0)).toBe(initial.credits.total);
    expect(initial.terms.every(t=>t.credits<=t.max)).toBe(true);
    const history = courseHistory(db,id);
    saveCourseHistory(db,id,{entries:[{code:'RAM1111',term_id:'S/67'}],revision:history.revision});
    const updated = buildCurriculumTrail(curriculumInput(db,id)!);
    expect(updated.credits.done).toBe(3);
    expect(updated.terms.reduce((n,t)=>n+t.credits,0)+3).toBe(updated.credits.total);
    expect(updated.terms.flatMap(t=>t.items).some(i=>i.code==='RAM1111')).toBe(false);
  });

  it('plans verified historical regional CDM electives conditionally and counts historical passes without substitutions', () => {
    const id = student('reg-cdm',2565,'standard',{minor:'reg-minor-pol'});
    const before = buildCurriculumTrail(curriculumInput(db,id)!);
    expect(before.unplaced).toEqual([]);
    const history=courseHistory(db,id);
    for (const code of oldCdm) expect(history.courses.find(c=>c.code===code)).toMatchObject({credits:3,inProgramme:true});
    saveCourseHistory(db,id,{entries:oldCdm.map(code=>({code,term_id:'1/66'})),revision:history.revision});
    const after=buildCurriculumTrail(curriculumInput(db,id)!);
    expect(after.credits.done).toBe(18);
    expect(after.unplaced).toEqual([]);
    expect(after.terms.reduce((n,t)=>n+t.credits,0)+18).toBe(126);
  });

  it('counts explicit historical requirements on either campus while still restricting open regional pools', () => {
    const courses=new Map([
      ['CDM2201',{code:'CDM2201',name_th:'วิชาเดิม',name_en:null,credits:3}],
      ['CDM3210',{code:'CDM3210',name_th:'วิชาปัจจุบัน',name_en:null,credits:3}],
    ]);
    const requirement:Requirement={id:'historical',name_th:'วิชาเดิม',name_en:'Historical course',kind:'pool',category:'MAJOR_ELEC',credits:3,codes:['CDM2201']};
    const resolved:Resolved={leaves:[requirement],rules:[],choices:[],pending:[]};
    for (const offered of [undefined,new Set(['CDM3210'])]) {
      expect(allocate(resolved,new Set(['CDM2201']),courses,offered)).toMatchObject({complete:true,credits:3,remaining:0});
    }
    const open:Requirement={...requirement,codes:undefined,filter:{prefixes:['CDM'],campus:'regional'}};
    expect(allowedCodes(open,courses,new Set(['CDM3210']))).toEqual(['CDM3210']);
    expect(allowedCodes({...requirement,filter:{exclude:['CDM2201']}},courses,new Set(['CDM3210']))).toEqual([]);
    expect(allowedCodes({...requirement,filter:{credits:[2]}},courses,new Set(['CDM3210']))).toEqual([]);
  });

  it.each([2565,2566,2567,2568,2569])('keeps past courses and regular/summer terms available for every programme entering in%i independently of offering archives', year => {
    const programmes=db.prepare("SELECT id FROM programs WHERE id IN (SELECT program_id FROM curriculum_programs) OR id LIKE 'bus-%' ORDER BY id").all() as {id:string}[];
    const count=(db.prepare('SELECT count(*) n FROM courses').get() as {n:number}).n;
    const terms=['1/62','2/62','S/62','1/63','2/63','S/63','1/64','2/64','S/64','1/65','2/65','S/65','1/66','2/66','S/66','1/67','2/67','S/67','1/68','2/68','S/68','1/69'];
    expect(programmes.length).toBeGreaterThan(50);
    for (const {id:programme} of programmes) {
      const id=student(programme,year),initial=courseHistory(db,id);
      expect(initial.courses.length,`${programme}/${year}`).toBe(count);
      expect(initial.terms.map(t=>t.id),`${programme}/${year}`).toEqual(terms);
      const saved=saveCourseHistory(db,id,{entries:[{code:'LAW1101',term_id:'S/65'}],revision:initial.revision});
      expect(saved.summary).toMatchObject({count:1,credits:2,undatedCount:0});
      const edited=saveCourseHistory(db,id,{entries:[{code:'LAW1101',term_id:'2/68'}],revision:saved.revision});
      expect(edited.entries).toEqual([{code:'LAW1101',term_id:'2/68'}]);
      expect(edited.summary).toMatchObject({count:1,credits:2});
    }
  });
});
