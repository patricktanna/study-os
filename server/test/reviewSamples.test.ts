import {describe,it,expect} from 'vitest';
import {openDb} from '../src/db.js';
import {seedDatabase} from '../src/seed.js';
import {findOrCreateUser} from '../src/auth.js';
import {markReviewAccount} from '../src/storeConfig.js';
import {seedReviewSamples} from '../src/reviewSamples.js';
describe('reviewer sample account',()=>{
 it('adds owned examples once, leaves student work alone and never accepts notices or AI consent',()=>{
  const db=openDb(':memory:');seedDatabase(db,{reset:false});
  try{
   const id=findOrCreateUser(db,{email:'review-fixture@example.test'}),other=findOrCreateUser(db,{email:'student-fixture@example.test'});
   expect(()=>seedReviewSamples(db,other)).toThrow(/restricted/);
   markReviewAccount(id);seedReviewSamples(db,id);
   expect(db.prepare('SELECT program_id,onboarded FROM user_profiles WHERE user_id=?').get(id)).toEqual({program_id:'bus-mkt',onboarded:1});
   expect(db.prepare('SELECT COUNT(*) FROM plan_items WHERE user_id=?').pluck().get(id)).toBe(3);
   expect(db.prepare('SELECT COUNT(*) FROM notes WHERE user_id=?').pluck().get(id)).toBe(3);
   expect(db.prepare('SELECT COUNT(*) FROM questions WHERE user_id=?').pluck().get(id)).toBe(3);
   expect(db.prepare('SELECT COUNT(*) FROM privacy_notice_acks WHERE user_id=?').pluck().get(id)).toBe(0);
   db.prepare("UPDATE notes SET title='Reviewer edit' WHERE user_id=?").run(id);
   seedReviewSamples(db,id);
   expect(db.prepare('SELECT DISTINCT title FROM notes WHERE user_id=?').pluck().all(id)).toEqual(['Reviewer edit']);
   expect(db.prepare('SELECT COUNT(*) FROM notes WHERE user_id=?').pluck().get(other)).toBe(0);
  }finally{db.close();}
 });
});
