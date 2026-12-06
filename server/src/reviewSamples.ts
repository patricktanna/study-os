import type {DB} from './db.js';
import {isReviewAccountId} from './storeConfig.js';

/** Owned, synthetic examples only. Never expose RU transcripts or another account's
 * work, and never manufacture privacy acknowledgements or AI consent. */
export function seedReviewSamples(db:DB,userId:string):void {
 if(!isReviewAccountId(userId))throw new Error('Sample data is restricted to the review account');
 db.transaction(()=>{
  if(db.prepare("SELECT 1 FROM user_settings WHERE user_id=? AND key='review:samples-v1'").get(userId))return;
  const term=(db.prepare("SELECT value FROM settings WHERE key='current_term_id'").pluck().get() as string|undefined)??'2/69';
  db.prepare(`UPDATE user_profiles SET university_id='ru',faculty_id='fac-bus',program_id='bus-mkt',entry_year='69',entry_term='2',
   curriculum_track=NULL,onboarded=1,ui_lang='en',trail_max=21,trail_summers=1 WHERE user_id=?`).run(userId);
  for(const code of ['ACC1103','ECO1121','RAM1101']){
   db.prepare('INSERT INTO plan_items(user_id,term_id,course_code) VALUES(?,?,?)').run(userId,term,code);
   db.prepare("INSERT INTO enrollments(user_id,course_code,term_id,status) VALUES(?,?,?,'ENROLLED')").run(userId,code,term);
  }
  const samples=[
   {code:'ACC1103',title:'Sample lecture 1 / ตัวอย่างบัญชี',text:'ตัวอย่างสำหรับตรวจแอป ไม่ใช่เลกเชอร์ของมหาวิทยาลัย: ร้านตัวอย่างมีรายรับ 500 บาท และรายจ่าย 300 บาท จึงเหลือ 200 บาท',summary:'### ตัวอย่างสรุป / Sample summary\nรายรับ 500 บาท − รายจ่าย 300 บาท = เงินคงเหลือ 200 บาท\n\nเนื้อหาสาธิตสำหรับตรวจแอป ไม่ใช่เอกสารมหาวิทยาลัย',question:'ร้านตัวอย่างเหลือเงินเท่าไร?',answer:'200 บาท',choices:['100 บาท','200 บาท','300 บาท','500 บาท'],explanation:'500 − 300 = 200 บาทค่ะ'},
   {code:'ECO1121',title:'Sample lecture 2 / ตัวอย่างการเลือก',text:'ตัวอย่างสำหรับตรวจแอป: เมื่อมีเวลาหนึ่งชั่วโมง นักศึกษาเลือกอ่านหนังสือแทนดูภาพยนตร์ กิจกรรมที่เสียโอกาสคือการดูภาพยนตร์',summary:'### ตัวอย่างสรุป / Sample summary\nการเลือกใช้เวลาทำกิจกรรมหนึ่ง ทำให้เสียโอกาสทำอีกกิจกรรมหนึ่ง\n\nเนื้อหาสาธิต ไม่ใช่เลกเชอร์ของมหาวิทยาลัย',question:'ในตัวอย่าง นักศึกษาเลือกทำกิจกรรมใด?',answer:'อ่านหนังสือ',choices:['ทำอาหาร','ออกกำลังกาย','อ่านหนังสือ','ดูภาพยนตร์'],explanation:'ตัวอย่างระบุว่าเลือกอ่านหนังสือแทนดูภาพยนตร์ค่ะ'},
   {code:'RAM1101',title:'Sample lecture 3 / ตัวอย่างสรุปความ',text:'ตัวอย่างสำหรับตรวจแอป: ห้องสมุดเปิดเวลา 09:00 และปิดเวลา 17:00 เปิดให้บริการรวม 8 ชั่วโมง',summary:'### ตัวอย่างสรุป / Sample summary\nห้องสมุดในตัวอย่างเปิด 09:00–17:00 รวม 8 ชั่วโมง\n\nข้อมูลสมมติ ไม่ใช่เวลาเปิดจริงของห้องสมุดมหาวิทยาลัย',question:'ห้องสมุดในตัวอย่างเปิดกี่ชั่วโมง?',answer:'8 ชั่วโมง',choices:['5 ชั่วโมง','6 ชั่วโมง','7 ชั่วโมง','8 ชั่วโมง'],explanation:'17 − 9 = 8 ชั่วโมงค่ะ'},
  ];
  for(const s of samples){
   const note=db.prepare(`INSERT INTO notes(user_id,course_code,created_at,title,raw_text,ai_summary_md,ai_summary_original_md)
    VALUES(?,?,datetime('now'),?,?,?,?)`).run(userId,s.code,s.title,s.text,s.summary,s.summary).lastInsertRowid;
   const q=db.prepare(`INSERT INTO questions(user_id,note_id,course_code,topic,question,model_answer,type,choices_json,explanation_th)
    VALUES(?,?,?,'Sample / ตัวอย่าง',?,?,'mcq',?,?)`).run(userId,note,s.code,s.question,s.answer,JSON.stringify(s.choices),s.explanation).lastInsertRowid;
   db.prepare("INSERT INTO flashcards(user_id,question_id,box,next_review_date) VALUES(?,?,1,date('now'))").run(userId,q);
  }
  db.prepare("INSERT INTO user_settings(user_id,key,value) VALUES(?,'review:samples-v1','1')").run(userId);
 }).immediate();
}
