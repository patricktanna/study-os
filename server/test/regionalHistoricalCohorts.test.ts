import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync, readdirSync } from 'node:fs';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { setSetting } from '../src/api.js';
import { courseHistory, saveCourseHistory } from '../src/courseHistory.js';
import { curriculumInput, curriculumState, curriculumSupport, curriculumView, programmeDefinition } from '../src/curriculum/service.js';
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
    for (const programme of ['reg-law','reg-pa','reg-cdm','political-science']) expect(curriculumSupport(db,{program_id:programme,entry_year:'2564'}).status).toBe('unsupported_cohort');
    expect(curriculumSupport(db,{program_id:'reg-mgt',entry_year:'2561'}).status).toBe('unsupported_cohort');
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

  it('counts RU 2565+ GE subgroup equivalents across regional transfers (reg-law -> reg-pa) without spilling into FREE', () => {
    const regLawGe = ['RAM1103', 'RAM1111', 'RAM1112', 'RAM1132', 'RAM1141', 'RAM1203', 'RAM1213', 'RAM1301', 'RAM1303', 'RAM1312'];
    const fullTransfer = student('reg-pa', 2568);
    const fullHist = courseHistory(db, fullTransfer);
    saveCourseHistory(db, fullTransfer, { entries: regLawGe.map(code => ({ code, term_id: '1/68' })), revision: fullHist.revision });
    const fullView = curriculumView(db, fullTransfer)!;
    const fullGeGroups = fullView.groups.filter(g => g.category === 'GE');
    expect(fullGeGroups).toHaveLength(10);
    expect(fullGeGroups.every(g => g.complete && g.earned === 3)).toBe(true);
    expect(fullView.groups.find(g => g.category === 'FREE')!.earned).toBe(0);
    expect(fullView.unallocatedPassed).toEqual([]);

    const partialLawGe = ['RAM1132', 'RAM1203', 'RAM1213', 'RAM1303', 'RAM1312'];
    const partialTransfer = student('reg-pa', 2568);
    const partialHist = courseHistory(db, partialTransfer);
    saveCourseHistory(db, partialTransfer, { entries: partialLawGe.map(code => ({ code, term_id: '1/68' })), revision: partialHist.revision });
    const partialView = curriculumView(db, partialTransfer)!;
    expect(partialView.groups.filter(g => g.category === 'GE').reduce((n, g) => n + g.earned, 0)).toBe(15);
    expect(partialView.groups.find(g => g.category === 'FREE')!.earned).toBe(0);
    const trail = buildCurriculumTrail(curriculumInput(db, partialTransfer)!);
    const plannedCodes = trail.terms.flatMap(t => t.items.flatMap(i => i.code ? [i.code] : []));
    const plannedGeCodes = trail.terms.flatMap(t => t.items.filter(i => i.category === 'GE' && i.code).map(i => i.code!));
    expect(trail.unplaced).toEqual([]);
    expect(plannedGeCodes).toHaveLength(5);
    for (const expectedGe of ['RAM1103', 'RAM1111', 'RAM1112', 'RAM1141', 'RAM1301']) expect(plannedGeCodes).toContain(expectedGe);
    for (const alreadyPassed of partialLawGe) expect(plannedCodes).not.toContain(alreadyPassed);
    for (const regPaAlt of ['RAM1131', 'RAM1201', 'RAM1211', 'RAM1302', 'RAM1311']) expect(plannedGeCodes).not.toContain(regPaAlt);
  });

  it.each([
    ['reg-law', ['RAM1103', 'RAM1111', 'RAM1112', 'RAM1132', 'RAM1141', 'RAM1203', 'RAM1213', 'RAM1301', 'RAM1303', 'RAM1312']],
    ['reg-mgt', ['RAM1101', 'RAM1111', 'RAM1112', 'RAM1132', 'RAM1142', 'RAM1204', 'RAM1213', 'RAM1301', 'RAM1302', 'RAM1311']],
    ['reg-pa', ['RAM1103', 'RAM1111', 'RAM1112', 'RAM1131', 'RAM1141', 'RAM1201', 'RAM1211', 'RAM1301', 'RAM1302', 'RAM1311']],
    ['reg-cdm', ['RAM1103', 'RAM1111', 'RAM1112', 'RAM1132', 'RAM1141', 'RAM1203', 'RAM1212', 'RAM1301', 'RAM1302', 'RAM1312']],
  ] as const)('%s accepts central-only RAM passes in GE while still recommending its own regional handbook GE courses and keeping FREE regional-only', (programme, handbookGe) => {
    const clean = student(programme, 2569, 'standard', programme === 'reg-cdm' ? { minor: 'reg-minor-law' } : {});
    const cleanInput = curriculumInput(db, clean)!;
    const cleanPlanned = buildCurriculumTrail(cleanInput).terms.flatMap(t => t.items.flatMap(i => i.code ? [i.code] : []));
    for (const code of handbookGe) expect(cleanPlanned).toContain(code);
    expect(cleanInput.regionalCodes).not.toContain('RAM1114');

    const centralTransfer = student(programme, 2569, 'standard', programme === 'reg-cdm' ? { minor: 'reg-minor-law' } : {});
    const hist = courseHistory(db, centralTransfer);
    saveCourseHistory(db, centralTransfer, { entries: ['RAM1102', 'RAM1114', 'RAM1202', 'RAM1214'].map(code => ({ code, term_id: '1/68' })), revision: hist.revision });
    const view = curriculumView(db, centralTransfer)!;
    expect(view.groups.filter(g => g.category === 'GE').reduce((n, g) => n + g.earned, 0)).toBe(12);
    expect(view.groups.find(g => g.category === 'FREE')!.earned).toBe(0);
    expect(view.groups.find(g => g.category === 'FREE')!.allowed).not.toContain('RAM1114');
  });

  it.each([2562, 2563, 2564])('supports verified pre-2565 132-credit reg-mgt requirements in %i without widening 2565+ cohorts', year => {
    expect(curriculumSupport(db, { program_id: 'reg-mgt', entry_year: String(year) })).toMatchObject({
      status: 'verified',
      entryFrom: 2562,
      entryTo: 2564,
    });
    const def = programmeDefinition(db, 'reg-mgt', year)!;
    expect(def.totalCredits).toBe(132);
    expect(def.tracks[0].requirements.map(r => [r.category, r.credits])).toEqual([
      ['GE', 33],
      ['CORE', 42],
      ['MAJOR_REQ', 30],
      ['MAJOR_ELEC', 21],
      ['FREE', 6],
    ]);

    const id = student('reg-mgt', year);
    const trail = buildCurriculumTrail(curriculumInput(db, id)!);
    expect(trail.unplaced).toEqual([]);
    expect(trail.credits.total).toBe(132);
    expect(trail.terms.reduce((n, t) => n + t.credits, 0)).toBe(132);
    expect(trail.terms.every(t => t.credits <= t.max)).toBe(true);
    const plannedCodes = trail.terms.flatMap(t => t.items.flatMap(i => i.code ? [i.code] : []));
    for (const expectedCode of ['ENG1001', 'ENG1002', 'LIS1001', 'INT1004', 'THA1003', 'RAM1000', 'ACC1101', 'ACC1102', 'BUS2101', 'ACC2134', 'MGT3310', 'MGT3412']) {
      expect(plannedCodes).toContain(expectedCode);
    }

    const hist = courseHistory(db, id);
    const samplePasses = [
      { code: 'ENG1001', term_id: '1/62' },
      { code: 'LIS1001', term_id: '1/62' },
      { code: 'ACC1101', term_id: '1/62' },
      { code: 'BUS2101', term_id: '1/64' },
      { code: 'ACC2134', term_id: '1/63' },
      { code: 'MGT3401', term_id: '2/63' },
      { code: 'MGT3310', term_id: '1/63' },
    ];
    saveCourseHistory(db, id, { entries: samplePasses, revision: hist.revision });
    const view = curriculumView(db, id)!;
    expect(view.cohortSupported).toBe(true);
    expect(view.unallocatedPassed).toEqual([]);
    expect(view.groups.find(g => g.id === 'ge')!.earned).toBe(5);
    expect(view.groups.find(g => g.id === 'core')!.earned).toBe(6);
    expect(view.groups.find(g => g.id === 'major_req')!.earned).toBe(3);
    expect(view.groups.find(g => g.id === 'major_elec')!.earned).toBe(3);
    expect(view.groups.find(g => g.id === 'free')!.earned).toBe(3);
    expect((view.courseMeta as Record<string, { name_th: string }>).BUS2101?.name_th).toBe('สารสนเทศและการสื่อสารทางธุรกิจ');

    // Ensure 2565+ reg-mgt FREE electives remain unaffected by pre-2565 courseOverrides
    const modernId = student('reg-mgt', 2565);
    const modernView = curriculumView(db, modernId)!;
    const modernFree = modernView.groups.find(g => g.category === 'FREE')!.allowed;
    for (const pre2565Only of ['LIS1001', 'INT1004', 'THA1003', 'RAM1000', 'BUS2101', 'ACC2134', 'ART1003', 'HIS1001']) {
      expect(modernFree).not.toContain(pre2565Only);
    }
  });
});
