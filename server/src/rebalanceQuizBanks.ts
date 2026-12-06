/** Reorder existing lecture keys without changing wording, answers or attempt history.
 * Dry-run by default. Mock papers are immutable: already-balanced editions are audited,
 * and any unbalanced edition is refused for editorial republication, never edited in place.
 */
import Database from 'better-sqlite3';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import type {DB} from './db.js';
import {assertBankBalance,attemptOptionOrders,type BankQuestion} from './bankOptionOrder.js';
type Row=BankQuestion&{id:number;course_code:string};
export function rebalanceQuizBanks(db:DB,apply=false){
 return db.transaction(()=>{
  const raw=db.prepare(`SELECT q.id,t.course_code,q.options,q.correct_index,q.stem,q.explanation
   FROM lecture_quiz_questions q JOIN lecture_quiz_banks b ON b.id=q.bank_id
   JOIN shared_lecture_transcripts t ON t.id=b.shared_transcript_id ORDER BY t.course_code,t.session_no,q.slot`).all() as (Omit<Row,'options'>&{options:string})[];
  const courses=new Map<string,Row[]>();
  for(const r of raw){const q={...r,options:JSON.parse(r.options) as string[]};courses.set(q.course_code,[...(courses.get(q.course_code)??[]),q]);}
  const result=[];
  for(const [course,questions] of courses){
   const before=questions.reduce((counts,q)=>{counts[q.correct_index]++;return counts;},[0,0,0,0]);
   const orders=attemptOptionOrders(questions);
   const balanced=Math.max(...before)-Math.min(...before)<=1;
   const revised=questions.map((q,i)=>balanced?q:{...q,options:orders[i].map(j=>q.options[j]),correct_index:orders[i].indexOf(q.correct_index)});
   const after=assertBankBalance(revised,course);
   if(apply&&!balanced){
    // Migration058's trigger freezes every previously drawn item before any change.
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='lecture_quiz_snapshot_before_revision'").get())throw new Error('Attempt preservation trigger is missing');
    const update=db.prepare('UPDATE lecture_quiz_questions SET options=?,correct_index=? WHERE id=?');
    for(const q of revised)update.run(JSON.stringify(q.options),q.correct_index,q.id);
   }
   result.push({kind:'lecture',course,questions:questions.length,before,after,changed:!balanced});
  }
  const mocks=db.prepare('SELECT course_code,form_key,questions FROM course_mock_papers WHERE active=1 AND valid=1').all() as {course_code:string;form_key:string;questions:string}[];
  for(const p of mocks){const questions=JSON.parse(p.questions) as BankQuestion[];const counts=assertBankBalance(questions,p.course_code+'/'+p.form_key);result.push({kind:'mock',course:p.course_code+'/'+p.form_key,questions:questions.length,before:counts,after:counts,changed:false});}
  return result;
 }).immediate();
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const path=process.argv[2];if(!path)throw new Error('Usage: rebalanceQuizBanks.ts DATABASE [--apply]');
 const apply=process.argv.includes('--apply');
 const db=new Database(path,{fileMustExist:true,readonly:!apply});
 try{db.pragma('foreign_keys=ON');console.log(JSON.stringify({apply,pools:rebalanceQuizBanks(db,apply)},null,2));}finally{db.close();}
}
