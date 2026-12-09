import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync,readdirSync } from 'node:fs';
import { seedDatabase } from '../src/seed.js';
import { allocate, allowedCodes } from '../src/curriculum/requirements.js';
import { openDb } from '../src/db.js';
import { curriculumState } from '../src/curriculum/service.js';
import type { CourseDefinition, Requirement } from '../src/curriculum/types.js';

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
  it('verifies BIO1001 and open science service courses for Humanities FREE pools while Science excludes them',()=>{
    const db=openDb(':memory:');
    seedDatabase(db,{reset:false});
    try{
      db.prepare("INSERT INTO users(id,email,created_at,last_login_at) VALUES('hum-u','hum@test',datetime('now'),datetime('now'))").run();
      db.prepare("INSERT INTO user_profiles(user_id,university_id,program_id,entry_year,entry_term,curriculum_track,onboarded) VALUES('hum-u','ru','hum-sociology-anthropology','68','1','plan-2',1)").run();
      const hum=curriculumState(db,'hum-u')!;
      const humAlloc=allocate(hum.resolved!,new Set(['BIO1001','SCI1003']),hum.courses);
      expect(humAlloc.groups.find(g=>g.id==='free')?.codes).toEqual(expect.arrayContaining(['BIO1001','SCI1003']));
      expect(humAlloc.unallocated).toEqual([]);
      db.prepare("INSERT INTO users(id,email,created_at,last_login_at) VALUES('sci-u','sci@test',datetime('now'),datetime('now'))").run();
      db.prepare("INSERT INTO user_profiles(user_id,university_id,program_id,entry_year,entry_term,curriculum_track,onboarded) VALUES('sci-u','ru','central-science-agriculture','69','1','plant',1)").run();
      const sci=curriculumState(db,'sci-u')!;
      const sciAlloc=allocate(sci.resolved!,new Set(['BIO1001']),sci.courses);
      expect(sciAlloc.credits).toBe(0);
      expect(sciAlloc.unallocated).toEqual(['BIO1001']);
    }finally{db.close();}
  });
  it('counts AGR1003 toward Political Science FREE electives while excluding it from Science curricula',()=>{
    const db=openDb(':memory:');
    seedDatabase(db,{reset:false});
    try{
      expect(db.prepare("SELECT catalogue_only FROM courses WHERE code='AGR1003'").get()).toEqual({catalogue_only:0});
      db.prepare("INSERT INTO users(id,email,created_at,last_login_at) VALUES('pol-u','pol@test',datetime('now'),datetime('now'))").run();
      db.prepare("INSERT INTO user_profiles(user_id,university_id,program_id,entry_year,entry_term,curriculum_track,onboarded) VALUES('pol-u','ru','political-science','66','1','public-administration',1)").run();
      const pol=curriculumState(db,'pol-u')!;
      const polAlloc=allocate(pol.resolved!,new Set(['AGR1003']),pol.courses);
      expect(polAlloc.groups.find(g=>g.id==='free')?.codes).toEqual(['AGR1003']);
      expect(polAlloc.groups.find(g=>g.id==='free')?.earned).toBe(3);
      expect(polAlloc.unallocated).toEqual([]);

      const sciProgrammes=[
        ['central-science-agriculture','plant','69'],
        ['central-science-biology','standard','69'],
        ['central-science-chemistry','standard','66'],
        ['central-science-computerscience','standard','69'],
        ['central-science-foodtech','standard','69'],
        ['central-science-mathematics','A','69'],
        ['central-science-physics','standard','69'],
        ['central-science-statistics','statistics','69'],
      ] as const;
      for(const [idx,[programId,track,entryYear]] of sciProgrammes.entries()){
        const uid=`sci-agr-${idx}`;
        db.prepare("INSERT INTO users(id,email,created_at,last_login_at) VALUES(?,?,datetime('now'),datetime('now'))").run(uid,`${uid}@test`);
        db.prepare("INSERT INTO user_profiles(user_id,university_id,program_id,entry_year,entry_term,curriculum_track,onboarded) VALUES(?,'ru',?,?, '1', ?, 1)").run(uid,programId,entryYear,track);
        const sci=curriculumState(db,uid)!;
        const sciAlloc=allocate(sci.resolved!,new Set(['AGR1003','BIO1001']),sci.courses);
        expect(sciAlloc.credits,programId).toBe(0);
        expect(sciAlloc.unallocated,programId).toEqual(['AGR1003','BIO1001']);
      }
    }finally{db.close();}
  });
});
