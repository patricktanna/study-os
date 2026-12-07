import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync,readdirSync } from 'node:fs';
import { seedDatabase } from '../src/seed.js';
import { allocate, allowedCodes, resolveRequirements } from '../src/curriculum/requirements.js';
import type { CourseDefinition, CurriculumProgram, Requirement } from '../src/curriculum/types.js';

const migrations=new URL('../migrations/',import.meta.url);
describe('additive current offering catalogue',()=>{
  it('fills every current central/regional code with verified credits while preserving all existing facts and rows',()=>{
    const db=new Database(':memory:');
    db.pragma('foreign_keys=OFF');
    db.exec('CREATE TABLE _migrations(name TEXT PRIMARY KEY,applied_at TEXT NOT NULL)');
    for(const file of readdirSync(migrations).filter(f=>f.endsWith('.sql')&&f<'080_').sort())db.exec(readFileSync(new URL(file,migrations),'utf8'));
    seedDatabase(db,{reset:false});
    db.pragma('foreign_keys=ON');
    const tables=['term_offerings','regional_term_offerings','class_sessions','exams','programs','course_lectures','shared_lecture_transcripts','shared_lecture_summaries','fee_structure'];
    const before=new Map(tables.map(table=>[table,db.prepare(`SELECT rowid AS preserved_rowid,* FROM ${table} ORDER BY rowid`).all() as any[]]));
    const oldCourses=db.prepare('SELECT code,name_th,name_en,credits,category,notes FROM courses ORDER BY code').all() as any[];
    for(const file of ['080_current_offering_catalogue.sql','081_regional_legacy_course_metadata.sql'])db.transaction(()=>db.exec(readFileSync(new URL(file,migrations),'utf8')))();
    for(const table of tables){
      const current=db.prepare(`SELECT rowid AS preserved_rowid,* FROM ${table} ORDER BY rowid`).all() as any[];
      expect(current.filter(row=>before.get(table)!.some(old=>old.preserved_rowid===row.preserved_rowid)),table).toEqual(before.get(table));
      if(!['class_sessions','exams'].includes(table))expect(current,table).toEqual(before.get(table));
    }
    for(const old of oldCourses)expect(db.prepare('SELECT code,name_th,name_en,credits,category,notes FROM courses WHERE code=?').get(old.code)).toEqual(old);
    for(const table of ['term_offerings','regional_term_offerings'])expect(db.prepare(`SELECT o.course_code FROM ${table} o LEFT JOIN courses c ON c.code=o.course_code WHERE o.term_id='2/69' AND c.code IS NULL`).all()).toEqual([]);
    const extra=db.prepare("SELECT c.code,c.credits,c.name_en,o.credits AS officialCredits,o.name_en AS officialName FROM courses c JOIN term_offerings o ON o.course_code=c.code AND o.term_id='2/69' WHERE c.catalogue_only=1").all() as any[];
    expect(extra).toHaveLength(659);
    for(const row of extra){expect(row.credits,row.code).toBe(row.officialCredits);expect(row.name_en,row.code).toBe(row.officialName);}
    expect(db.prepare('SELECT COUNT(*) n FROM courses WHERE catalogue_only=1').get()).toEqual({n:665});
    expect(db.pragma('foreign_key_check')).toEqual([]);
    db.close();
  });
  it('does not infer open-ended degree pool eligibility from an offering alone',()=>{
    const courses=new Map<string,CourseDefinition>([
      ['ANT2013',{code:'ANT2013',name_th:'Verified',name_en:'Verified',credits:3}],
      ['ANT4068',{code:'ANT4068',name_th:'Official offering',name_en:'Official offering',credits:3,catalogueOnly:true}],
    ]);
    const pool:Requirement={id:'free',name_th:'เลือก',name_en:'Elective',category:'FREE',credits:3,kind:'pool'};
    expect(allowedCodes(pool,courses)).toEqual(['ANT2013']);
    expect(allowedCodes({...pool,filter:{prefixes:['ANT']}},courses)).toEqual(['ANT2013']);
    // An explicit verified course requirement is separate evidence from a broad prefix/any pool.
    expect(allowedCodes({...pool,codes:['ANT4068']},courses)).toEqual(['ANT4068']);
  });
  it('counts completed catalogue-only courses toward open FREE pools without exposing them to non-FREE pools or suggestions',()=>{
    const courses=new Map<string,CourseDefinition>([
      ['ENG2001',{code:'ENG2001',name_th:'Reading',name_en:'Reading',credits:3}],
      ['BIO1001',{code:'BIO1001',name_th:'',name_en:'Introduction to Biology',credits:3,catalogueOnly:true}],
      ['SOC3068',{code:'SOC3068',name_th:'',name_en:'Perspectives on Death',credits:3,catalogueOnly:true}],
      ['EXCL999',{code:'EXCL999',name_th:'Excluded',name_en:'Excluded',credits:3,catalogueOnly:true}],
    ]);
    const programme:CurriculumProgram={
      id:'test-prog',facultyId:'fac-hum',facultyName_th:'มนุษยศาสตร์',facultyName_en:'Humanities',
      name_th:'ทดสอบ',name_en:'Test',degree:'B.A.',campus:'central',totalCredits:9,
      cohort:{entryFrom:2568,entryTo:2569},sources:[],
      tracks:[{
        id:'plan-1',name_th:'แผน 1',name_en:'Plan 1',
        requirements:[
          {id:'major-elec',name_th:'วิชาเอกเลือก',name_en:'Major elec',category:'MAJOR_ELEC',credits:3,kind:'pool',filter:{prefixes:['SOC']}},
          {id:'free',name_th:'วิชาเลือกเสรี',name_en:'Free',category:'FREE',credits:6,kind:'pool',filter:{campus:'central',exclude:['EXCL999']}},
        ],
        plan:[],rules:[],notes:[],
      }],
    };
    const resolved=resolveRequirements(programme,programme.tracks[0],{},[],courses);
    // SOC3068 must not count toward MAJOR_ELEC (catalogueOnly), but BIO1001 counts toward FREE; EXCL999 stays excluded.
    const alloc=allocate(resolved,new Set(['ENG2001','BIO1001','EXCL999']),courses);
    expect(alloc.groups.find(g=>g.id==='free')?.codes).toEqual(['ENG2001','BIO1001']);
    expect(alloc.groups.find(g=>g.id==='free')?.complete).toBe(true);
    expect(alloc.unallocated).toEqual(['EXCL999']);
    // Non-FREE pool still rejects catalogueOnly courses when FREE is already full.
    const nonFree=allocate(resolved,new Set(['ENG2001','BIO1001','SOC3068']),courses);
    expect(nonFree.groups.find(g=>g.id==='major-elec')?.codes).toEqual([]);
    expect(nonFree.unallocated).toEqual(['SOC3068']);
  });
});
