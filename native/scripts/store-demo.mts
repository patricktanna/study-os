/** Isolated, synthetic store-screenshot fixture. From the repository root:
 *   node --import tsx native/scripts/store-demo.mts
 * Open http://127.0.0.1:3190/ and use the dev sign-in demo@termtrail.example.
 * Acknowledge the privacy notice normally. Generate the reading plan in the app.
 * Capture /__store_capture/?device=iphone|iphone-large|ipad|android using viewports:
 * 1206x2622, 1320x2868, 2064x2752, 1080x1920 respectively. The stage embeds the
 * real app at logical device size and scales it to the required image size.
 * Stop with Ctrl+C. The repeatable fixture stays in /private/tmp/termtrail-store-demo.
 * For a fresh fixture remove that LOCAL directory only, while the server is stopped.
 * This serves a COPY of the current build on localhost. It never reads a student database.
 * Capture the UI manually; this helper does not control a browser or take screenshots.
 * The example notes/summaries/questions are authored samples, not RU lecture content.
 * No privacy acknowledgement or AI consent is inserted by the helper.
 */
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { request } from 'node:http';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = '/private/tmp/termtrail-store-demo';
const port = 3188;
const uiPort = 3190;
// dotenv must not inherit production credentials from this checkout's .env.
const localEnv = join(root, '.env');
if (existsSync(localEnv)) {
  for (const line of readFileSync(localEnv, 'utf8').split('\n')) {
    const key = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1];
    if (key && !['HOME','home','CODEX_HOME','PATH','SHELL'].includes(key)) process.env[key] = '';
  }
}
for (const key of ['DEEPSEEK_API_KEY','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_EMAIL_TOKEN','APPLE_PRIVATE_KEY_FILE','APPLE_TEAM_ID','APPLE_KEY_ID','APPLE_BUNDLE_ID','APPLE_SERVICES_ID','REVIEW_LOGIN_EMAIL','REVIEW_LOGIN_PASSWORD_HASH','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','ALLOWED_EMAILS','SIGNUPS_CLOSED','DEV_LOGIN_CODE','BETA_OPENS','MOVED_FROM']) process.env[key] = '';
Object.assign(process.env, {
  NODE_ENV: 'development', HOST: '127.0.0.1', PORT: String(port),
  DB_PATH: join(dir, 'studyos.db'), UPLOAD_DIR: join(dir, 'uploads'),
  CLIENT_DIST: join(dir, 'client'), APP_URL: `http://127.0.0.1:${uiPort}`,
  BASE_PATH: '', SESSION_SECRET: 'localhost-synthetic-store-fixture-only', NOTICE_FOLLOW_UP: 'off',
});
mkdirSync(dir, { recursive: true });
cpSync(join(root, 'client/dist'), join(dir, 'client'), { recursive: true });
const htmlPath = join(dir, 'client/index.html');
const prelude = `<script>
  localStorage.setItem('studyos.lang','th');
  localStorage.setItem('studyos-theme','dark');
  localStorage.setItem('studyos.university','ru');
  localStorage.setItem('studyos.coursesPrompted','2/69');
  const platform = new URLSearchParams(location.search).get('capturePlatform');
  if(platform==='ios'||platform==='android')window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>platform};
</script>`;
writeFileSync(htmlPath, readFileSync(htmlPath, 'utf8').replace('<head>', '<head>'+prelude));
mkdirSync(join(dir, 'client/__store_capture'), { recursive: true });
writeFileSync(join(dir, 'client/__store_capture/index.html'), `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>Termtrail local store capture</title><style>html,body{margin:0;padding:0;background:#0f0e17;overflow:hidden}iframe{position:absolute;top:0;left:0;border:0;transform-origin:0 0}</style></head><body><script>
const sizes={iphone:[402,874,3,'ios'],'iphone-large':[440,956,3,'ios'],ipad:[1032,1376,2,'ios'],android:[360,640,3,'android']};
const s=sizes[new URLSearchParams(location.search).get('device')]||sizes.iphone;
document.body.style.width=s[0]*s[2]+'px';document.body.style.height=s[1]*s[2]+'px';
const frame=document.createElement('iframe');frame.title='Termtrail';frame.width=s[0];frame.height=s[1];frame.style.transform='scale('+s[2]+')';frame.src='/?capturePlatform='+s[3];document.body.appendChild(frame);
</script></body></html>`);

const { openDb } = await import('../../server/src/db.js');
const { seedDatabase, needsSeed } = await import('../../server/src/seed.js');
const { findOrCreateUser } = await import('../../server/src/auth.js');
const db = openDb(join(dir, 'studyos.db'));
if (needsSeed(db)) seedDatabase(db, { reset: false });
const userId = findOrCreateUser(db, { email: 'demo@termtrail.example' });
if (!db.prepare("SELECT 1 FROM user_settings WHERE user_id=? AND key='store:synthetic-v1'").get(userId)) {
  db.transaction(() => {
    db.prepare(`UPDATE user_profiles SET university_id='ru',faculty_id='fac-bus',program_id='bus-mkt',entry_year='69',entry_term='1',curriculum_track=NULL,onboarded=1,ui_lang='th',trail_max=21,trail_summers=1,term_reviewed='2/69' WHERE user_id=?`).run(userId);
    const codes = ['ACC1103','ECO1121','RAM1101','RAM1111','RAM1131','RAM1141','RAM1201'];
    for (const code of codes) {
      db.prepare('INSERT INTO plan_items(user_id,term_id,course_code) VALUES(?,?,?)').run(userId,'2/69',code);
      db.prepare("INSERT INTO enrollments(user_id,course_code,term_id,status) VALUES(?,?,?,'ENROLLED')").run(userId,code,'2/69');
      for (let chapter=1; chapter<=8; chapter++) db.prepare("INSERT INTO chapters(user_id,course_code,name,sort_order,created_at,page_count) VALUES(?,?,?,?,datetime('now'),?)").run(userId,code,`บทที่ ${chapter}`,chapter,30);
    }
    for (const code of ['MGT2101','MKT2101']) {
      db.prepare('INSERT INTO passed_courses(user_id,course_code,term_id) VALUES(?,?,?)').run(userId,code,'1/69');
      db.prepare("INSERT INTO enrollments(user_id,course_code,term_id,status,grade) VALUES(?,?,?,'PASSED','B+')").run(userId,code,'1/69');
    }
    const samples = [
      {code:'ACC1103',title:'สมการบัญชีและรายการค้า',text:'ร้านสมมติมีสินทรัพย์ 40,000 บาท และหนี้สิน 15,000 บาท ลองหาส่วนของเจ้าของด้วยสมการบัญชี',summary:'## สมการบัญชี\n**สินทรัพย์ = หนี้สิน + ส่วนของเจ้าของ**\n\n## ตัวอย่าง\n- 40,000 − 15,000 = **25,000 บาท**\n\n## จำให้ขึ้นใจ\n- ซื้อสินค้าด้วยเงินสด: เงินสดลด สินค้าเพิ่ม สินทรัพย์รวมเท่าเดิม\n\nตัวอย่างจากบันทึกของนักศึกษาสมมติ ไม่ใช่เอกสารมหาวิทยาลัย',question:'ร้านสมมติมีสินทรัพย์ 40,000 บาท และหนี้สิน 15,000 บาท ส่วนของเจ้าของเท่ากับเท่าไร?',answer:'25,000 บาท',choices:['15,000 บาท','25,000 บาท','40,000 บาท','55,000 บาท'],explanation:'ส่วนของเจ้าของ = สินทรัพย์ − หนี้สิน = 40,000 − 15,000 = 25,000 บาทค่ะ'},
      {code:'ECO1121',title:'ต้นทุนค่าเสียโอกาสในชีวิตประจำวัน',text:'บันทึกฝึกทบทวนของฉัน: ทรัพยากรมีจำกัด เราจึงต้องเลือก เมื่อมีเวลาสองชั่วโมงและเลือกอ่านหนังสือแทนทำงานพิเศษที่ได้ค่าจ้าง 200 บาท ต้นทุนค่าเสียโอกาสคือรายได้ 200 บาทที่ไม่ได้รับ ไม่ใช่ผลรวมของทางเลือกทั้งหมด',summary:'## เลือกอย่างหนึ่ง เสียโอกาสอีกอย่าง\n**ต้นทุนค่าเสียโอกาส** คือมูลค่าของทางเลือกที่ดีที่สุดที่ต้องสละไป\n\n## ตัวอย่าง\nมีเวลา 2 ชั่วโมง เลือกอ่านหนังสือแทนทำงานพิเศษที่ได้ 200 บาท ต้นทุนค่าเสียโอกาสจึงเป็น **200 บาท**\n\n## จุดที่มักสับสน\n- ไม่จำเป็นต้องเป็นเงินเสมอไป อาจเป็นเวลา หรือประสบการณ์\n- พิจารณาทางเลือกที่ดีที่สุดเพียงทางเลือกเดียว\n\nตัวอย่างจากบันทึกฝึกทบทวนของนักศึกษาสมมติ',question:'เมื่อเลือกอ่านหนังสือแทนทำงานพิเศษที่ได้ 200 บาท ต้นทุนค่าเสียโอกาสคืออะไร?',answer:'รายได้ 200 บาทที่ไม่ได้รับ',choices:['ราคาหนังสือ','รายได้ 200 บาทที่ไม่ได้รับ','ค่าเดินทาง','ค่าอาหาร'],explanation:'ต้นทุนค่าเสียโอกาสคือประโยชน์จากทางเลือกที่ดีที่สุดที่สละไป ในตัวอย่างคือรายได้ 200 บาทค่ะ'},
      {code:'RAM1131',title:'ตรวจสอบข้อมูลก่อนแชร์',text:'บันทึกฝึกทบทวนของฉัน: ก่อนแชร์ข่าวควรตรวจชื่อผู้เขียน วันที่เผยแพร่ หลักฐาน และเปรียบเทียบกับแหล่งข้อมูลที่น่าเชื่อถือ หลีกเลี่ยงการตัดสินจากพาดหัวเพียงอย่างเดียว ใช้รหัสผ่านไม่ซ้ำกันและเปิดการยืนยันตัวตนสองขั้นตอนเพื่อเพิ่มความปลอดภัย',summary:'## คิดก่อนเชื่อ เช็กก่อนแชร์\n## เช็กข้อมูล 4 จุด\n- ใครเป็นผู้เขียนหรือเผยแพร่\n- ข้อมูลเผยแพร่เมื่อไร\n- มีหลักฐานอ้างอิงหรือไม่\n- แหล่งอื่นที่น่าเชื่อถือให้ข้อมูลตรงกันหรือไม่\n\n## ดูแลบัญชีของเรา\nใช้รหัสผ่านไม่ซ้ำกันและเปิดการยืนยันตัวตนสองขั้นตอน\n\nตัวอย่างจากบันทึกฝึกทบทวนของนักศึกษาสมมติ',question:'ก่อนแชร์ข่าว ควรทำสิ่งใดเป็นอันดับแรก?',answer:'ตรวจสอบแหล่งที่มาและหลักฐาน',choices:['แชร์ทันที','อ่านเฉพาะพาดหัว','ตรวจสอบแหล่งที่มาและหลักฐาน','ดูจำนวนการแชร์เท่านั้น'],explanation:'ควรตรวจสอบแหล่งที่มา วันที่ และหลักฐานก่อนส่งต่อข้อมูลค่ะ'},
    ];
    for(const sample of samples){
      const note=db.prepare("INSERT INTO notes(user_id,course_code,created_at,title,raw_text,ai_summary_md) VALUES(?,?,datetime('now'),?,?,?)").run(userId,sample.code,sample.title,sample.text,sample.summary).lastInsertRowid;
      const q=db.prepare("INSERT INTO questions(user_id,note_id,course_code,topic,question,model_answer,type,choices_json,explanation_th) VALUES(?,?,?,?,?,?,'mcq',?,?)").run(userId,note,sample.code,sample.title,sample.question,sample.answer,JSON.stringify(sample.choices),sample.explanation).lastInsertRowid;
      db.prepare("INSERT INTO flashcards(user_id,question_id,box,next_review_date) VALUES(?,?,1,date('now'))").run(userId,q);
    }
    for (const title of ['อ่าน ACC1103 บทที่ 2','ทวนแฟลชการ์ด RAM1131']) db.prepare("INSERT INTO reminders(user_id,kind,title,date) VALUES(?,'todo',?,date('now','+7 hours'))").run(userId,title);
    for (let day=1;day<=5;day++) db.prepare("INSERT INTO study_sessions(user_id,course_code,started_at,minutes,kind) VALUES(?,'ACC1103',datetime('now',?),?,'read')").run(userId,`-${day} days`,35+day*5);
    for (const [key,value] of [['sp_weekday_hours','3'],['sp_weekend_hours','5'],['sp_reading_speed','20']]) db.prepare('INSERT INTO user_settings(user_id,key,value) VALUES(?,?,?)').run(userId,key,value);
    db.prepare("INSERT INTO user_settings(user_id,key,value) VALUES(?,'store:synthetic-v1','1')").run(userId);
  })();
}
db.close();
// The real server deliberately serves static files only in production. Keep its
// development safety settings and put a tiny same-origin static/API proxy in front.
const { default: express } = await import('express');
const ui = express();
ui.use('/api', (req, res) => {
  const upstream = request({ hostname: '127.0.0.1', port, method: req.method, path: req.originalUrl, headers: req.headers }, answer => {
    res.writeHead(answer.statusCode ?? 502, answer.headers); answer.pipe(res);
  });
  upstream.on('error', () => { if(!res.headersSent) res.status(502); res.end('Local demo API is starting'); });
  req.pipe(upstream);
});
// A screenshot-stage navigation must not be intercepted by the PWA app shell.
// Disable registration on this local origin; the shipped worker is unchanged.
ui.get(['/sw.js','/registerSW.js'], (_req,res) => { res.status(404).end(); });
ui.use(express.static(join(dir, 'client')));
ui.listen(uiPort, '127.0.0.1');
console.log(`Synthetic demo: http://127.0.0.1:${uiPort}/ — sign in as demo@termtrail.example`);
console.log(`Capture stage: http://127.0.0.1:${uiPort}/__store_capture/?device=iphone`);
console.log('Privacy acknowledgement is intentionally left for the operator. All AI and outbound mail credentials are blank.');
await import('../../server/src/index.js');
