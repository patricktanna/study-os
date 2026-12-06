# StudyOS ทำงานยังไง (อธิบายง่าย ๆ)

> เอกสารนี้อธิบายภาพรวมของระบบแบบให้เด็ก 12 ขวบก็เข้าใจ
> จะอัปเดตเพิ่มทุกครั้งที่จบเฟส

## StudyOS คืออะไร
แอปช่วยเรียนส่วนตัว (นักศึกษาการตลาด บธ.บ. ม.รามคำแหง) ใช้บนมือถือเป็นหลัก ทำ 5 อย่าง:
1. รู้จักหลักสูตรของเรา (วิชา, วิชาบังคับก่อน, แผน 8 เทอม, หน่วยกิต)
2. รู้ว่าสัปดาห์นี้มีอะไร (ตารางเรียน, วันสอบ, วันนี้ควรอ่านอะไร)
3. เปลี่ยนโน้ตเป็นการเรียนรู้ (ถ่ายรูป/พิมพ์ → AI ย่อเป็นไทยง่าย ๆ → AI ถามเรา → ตรวจคำตอบ)
4. ทำให้เราจำได้ (แฟลชการ์ดจากข้อที่เราตอบผิด)
5. บอกความจริง (ชั่วโมงอ่าน, คะแนน, จุดอ่อน, ความเสี่ยงสอบตก)

## หลักการสำคัญ
AI ช่วยเรา "ฝึก" ไม่ใช่ "ทำแทน" — มันแค่ (1) ย่อเนื้อหา (2) ตั้งคำถาม (3) ตรวจคำตอบ
คำตอบจะไม่โผล่ก่อนเราตอบเอง และเนื้อหาที่ AI เพิ่มเองจะติดป้าย
`[นอกโน้ต — ตรวจกับตำราก่อน]` เสมอ เพราะตำรารามฯ คือความจริงหลัก

## บ้านของระบบมี 2 ส่วน
เหมือนร้านอาหาร: **หน้าร้าน (client)** กับ **ครัว (server)**

### 1) หน้าร้าน = client (React)
คือหน้าจอที่เราเห็นและกดบนมือถือ เขียนด้วย React + Tailwind (ตัวช่วยแต่งหน้าตา)
เปิดตอนพัฒนาได้ที่ `http://localhost:5180`

### 2) ครัว = server (Express)
คือสมองหลังบ้าน คอยรับคำสั่งจากหน้าร้าน เช่น "ขอตารางวันนี้" แล้วไปหยิบข้อมูล
จากฐานข้อมูลมาให้ และเป็นคนเดียวที่คุยกับ AI (ผ่านไฟล์ `server/src/ai.ts`)
เปิดตอนพัฒนาได้ที่ `http://localhost:3100`

หน้าร้านกับครัวคุยกันผ่านที่อยู่ที่ขึ้นต้นด้วย `/api` (เช่น `/api/health`)

### 3) ตู้เก็บของ = data/
- ฐานข้อมูล SQLite (ไฟล์เดียว `studyos.db`) เก็บวิชา, โน้ต, การ์ด, คะแนน ฯลฯ
- โฟลเดอร์ `uploads/` เก็บรูปโน้ตที่เราถ่าย
- โฟลเดอร์ `backups/` เก็บสำเนาสำรองของฐานข้อมูล

## เฟส 0 ทำอะไรไปแล้ว (setup)
สร้าง "โครงบ้าน" ให้พร้อม ยังไม่มีฟีเจอร์จริง:
- วางโครงโฟลเดอร์ client / server / data / docs
- ทำหน้าจอทดสอบ 1 หน้า ที่เช็กว่าหน้าร้านคุยกับครัวได้ (เรียก `/api/health`)
- ตั้งค่า TypeScript, Tailwind, ไฟล์ `.env.example`, และคำสั่ง `dev/build/test`
- ยังไม่มีฐานข้อมูลจริง (จะสร้างในเฟส 1)

## เฟส 1 ทำอะไรไปแล้ว (Database + Seed + 2 ภาษา)
สร้าง "ตู้เก็บของ" จริง และเติมข้อมูลหลักสูตรเข้าไป:
- **ตารางฐานข้อมูล** (ไฟล์ `server/migrations/001_init.sql`): วิชา, วิชาบังคับก่อน,
  แผน 9 เทอม, ตารางเรียน, วันสอบ, โน้ต, คำถาม, การ์ด, สถิติ ฯลฯ
  ระบบจะสร้างตารางให้อัตโนมัติตอนเปิดเซิร์ฟเวอร์ (ผ่าน `server/src/db.ts`)
- **ใส่ข้อมูลจริง** (`server/src/seed.ts`, สั่งด้วย `npm run seed`):
  38 วิชา · 46 ช่องในแผน 9 เทอม (รวม 138 หน่วยกิต) · ตารางเรียน 7 วิชา + วันสอบ เทอม 2/69
- **เทสต์ตรวจความถูกต้อง** (`npm test`, ผ่าน 6/6):
  หน่วยกิตรวม = 138 · วิชาบังคับก่อนอยู่เทอมก่อนวิชาที่ต้องใช้เสมอ ·
  ไม่มีเทอมไหนเกินเพดาน · วิชาซัมเมอร์ไม่พึ่งเทอมก่อนหน้าติดกัน · หน่วยกิตแยกหมวดถูกต้อง

### เรื่องที่ "ไม่มโน" (ตามกฎ)
- วิชาเอกเลือก 7 ช่อง และเลือกเสรี 2 ช่อง เป็น "ช่องว่าง" (placeholder) รอเลือกจริง

## ระบบ 2 ภาษา (ไทย/อังกฤษ)
- อยู่ในไฟล์เดียว `client/src/i18n.tsx` เขียนเอง ไม่ใช้ไลบรารีนอก
- มีปุ่มสลับ **ไทย/EN** มุมขวาบน กดแล้วเปลี่ยนทันที และ**จำภาษาที่เลือกไว้** (เก็บใน localStorage)
- แปลเฉพาะ "ป้าย/ปุ่ม" ของแอป — **ชื่อวิชายังเป็นไทย** เพราะยังไม่มีชื่ออังกฤษทางการ

## เฟส 2 ทำอะไรไปแล้ว (Today + Schedule)
ทำ 3 หน้าจอหลัก มีแถบเมนูล่าง สลับได้ (แปลไทย/อังกฤษครบ):
- **หน้า "วันนี้"** (`client/src/screens/Today.tsx`): คาบเรียนวันนี้+ห้อง ·
  นับถอยหลังวันสอบครั้งถัดไป · จำนวนการ์ดที่ต้องทวน · เป้าอ่านหนังสือต่อวิชา
- **หน้า "สัปดาห์"** (`Week.tsx`): ตารางเรียนทั้งสัปดาห์ จัดกลุ่มตามวัน
- **หน้า "สอบ"** (`Exams.tsx`): รายการสอบเรียงตามวันที่ + แบนเนอร์เตือน "วันสอบชนกัน"

### เป้าอ่านหนังสือคิดยังไง (ระบบแต้ม)
ความยากวิชา = แต้ม (ยาก 3 = 3 แต้ม, กลาง = 2, ง่าย = 1)
เป้ารวมต่อสัปดาห์ (ตั้งค่าได้ เริ่มต้น 36 ชม.) ÷ แต้มรวมของวิชาในเทอม = ชม.ต่อแต้ม
แล้ววิชาไหนยากกว่าก็ได้ชั่วโมงมากกว่า · เป้าต่อวัน = เป้าต่อสัปดาห์ ÷ 7
เทอม 2/69: แต้มรวม 9 → 36÷9 = 4 ชม./แต้ม

### วันที่แบบไทย/อังกฤษ
ไฟล์ `client/src/format.ts` แสดงวันที่เป็น **พ.ศ.** เมื่อภาษาไทย (เช่น "9 มี.ค. 2570")
และ **ค.ศ.** เมื่อภาษาอังกฤษ (เช่น "9 Mar 2027") ทุกอย่างคิดตามเวลาไทย (Asia/Bangkok)

### API ที่เพิ่ม (ครัวมีเมนูใหม่)
`/api/today` · `/api/schedule/week` · `/api/exams` (รวมการตรวจวันสอบชนกัน)
เทอมปัจจุบัน + เป้าชั่วโมง เก็บในตาราง `settings` (แก้ได้ทีหลัง)

หมายเหตุ: ตารางเรียนเป็นแบบ "ประจำสัปดาห์" หน้า "วันนี้" จึงโชว์คาบตามวันในสัปดาห์

## เฟส 3 ทำอะไรไปแล้ว (Notes → AI Summary)
แท็บใหม่ **"โน้ต"** — เปลี่ยนสิ่งที่จดเป็นสื่อช่วยเรียน:
- เพิ่มโน้ตได้ 2 แบบ: **พิมพ์ข้อความ** หรือ **ถ่ายรูป/แนบรูป** (กล้องมือถือ) + เลือกวิชา
- AI (Claude) คืน 4 อย่าง: สรุปไทยง่าย ๆ (≤300 คำ) · คำศัพท์สำคัญ · mind map · แท็กหัวข้อ
- โชว์แบนเนอร์เตือน **"AI อาจผิดได้ — ยึดตำรารามฯ เป็นหลัก"** ทุกครั้ง
- บันทึกโน้ต + ผล AI ลงฐานข้อมูล และเก็บแท็กหัวข้อไว้ใช้เฟส 6

### AI ทำงานยังไง (ไฟล์เดียว `server/src/ai.ts`)
- ทุกการเรียก AI ผ่านไฟล์นี้ที่เดียว (สลับรุ่นโมเดลได้ที่เดียว)
- ขอผลเป็น **JSON** แล้วตรวจความถูกต้องด้วย zod — ถ้าเพี้ยน **ลองใหม่ 1 ครั้ง** ถ้ายังพังก็ขึ้น error ไทย
- นับ token ทุกครั้งเก็บใน `ai_usage` (ดูค่าใช้จ่ายรวมได้ที่ `/api/ai/usage`)
- รูปถูก**ย่อ**ก่อนส่ง AI (ไฟล์ `sharp`, ด้านยาว ≤1568px) และเก็บไว้ที่ `data/uploads`

### ⚠️ ต้องใส่ API key ก่อนใช้จริง
1. คัดลอก `.env.example` เป็น `.env`
2. ใส่ค่า `DEEPSEEK_API_KEY=...` (ขอจากบัญชี DeepSeek; AI ใช้ DeepSeek อย่างเดียว)
3. รันใหม่ `npm run dev` แล้วลองเพิ่มโน้ต — ถ้ายังไม่ใส่ key จะขึ้นข้อความไทยเตือน

## เฟส 4 ทำอะไรไปแล้ว (Quiz Me + Grading)
แท็บใหม่ **"ทดสอบ"** 🎯 — ฝึกด้วยข้อสอบที่ AI ออกจากโน้ตของเราเอง:
- เลือกแหล่ง: **จากโน้ต 1 อัน** หรือ **จากทั้งวิชา** → AI ออกข้อสอบ 10 ข้อ (อัตนัย+ปรนัย)
- **ทำทีละข้อ ต้องพิมพ์/เลือกคำตอบก่อน ถึงจะเห็นเฉลย** (กันโกงที่ server — เฉลยไม่ถูกส่งมาก่อน)
- ปรนัยตรวจแบบเป๊ะ (ถูก=2, ผิด=0) · อัตนัยให้ AI ตรวจให้คะแนน 0/1/2 + บอกจุดที่ขาด
- **ข้อไหนได้ 0 หรือ 1 → สร้างแฟลชการ์ดอัตโนมัติ** (กล่อง 1 ทวนพรุ่งนี้) ถ้ามีอยู่แล้วรีเซ็ตกลับกล่อง 1
- จบชุดมีหน้าสรุป: คะแนนรวม + จำนวนการ์ดที่สร้าง

### กันโกงยังไง
เวลา "ออกข้อสอบ" server บันทึกเฉลยไว้ในฐานข้อมูล แต่**ส่งเฉพาะคำถามให้จอ** ไม่ส่งเฉลย
เฉลยจะถูกส่งกลับก็ต่อเมื่อเรากด "ส่งคำตอบ" แล้วเท่านั้น

## เฟส 5 ทำอะไรไปแล้ว (Flashcards — ทบทวนแบบเว้นช่วง)
แท็บใหม่ **"ทวน"** 🔁 — ทวนการ์ดที่มาจากข้อที่เราตอบผิดในควิซ:
- ระบบ **Leitner 5 กล่อง**: ตอบถูก **เลื่อนขึ้น 1 กล่อง** (สูงสุดกล่อง 5), ตอบผิด **กลับกล่อง 1**
- วันทวนถัดไปตามกล่อง: กล่อง 1=1 วัน · 2=3 วัน · 3=7 วัน · 4=14 วัน · 5=30 วัน
- หน้า "ทวนวันนี้": การ์ดพลิกดูเฉลย แล้ว **ปัดขวา=จำได้ / ปัดซ้าย=ยังไม่ได้** (หรือกดปุ่ม) ใช้มือเดียวได้
- โชว์เฉพาะการ์ดที่ครบกำหนด (วันทวน ≤ วันนี้) จบแล้วมีหน้าสรุป

### ทำไมถึงช่วยให้จำ
ยิ่งจำได้ การ์ดยิ่งอยู่กล่องสูง เว้นช่วงทวนนานขึ้น (ไม่ต้องทวนบ่อย)
พอลืม (ตอบผิด) การ์ดเด้งกลับกล่อง 1 ให้ทวนถี่ ๆ อีกครั้ง — ทวนเฉพาะสิ่งที่ยังไม่แม่น

## เฟส 6 ทำอะไรไปแล้ว (Tracker & Analytics)
- จัดเมนูใหม่ให้ไม่แน่น: รวม "สัปดาห์+สอบ" เป็นแท็บ **"ตาราง"** (สลับข้างในได้) → เพิ่มแท็บ **"สถิติ"** 📊
- **จับเวลา Pomodoro** (โฟกัส 45 นาที / พัก 10 นาที): เลือกวิชา กดเริ่ม พอครบรอบโฟกัส
  บันทึกชั่วโมงลง `study_sessions` อัตโนมัติ (หรือกด "จบและบันทึก" เพื่อบันทึกเวลาที่อ่านไปแล้ว)
- **วิเคราะห์รายวิชา** (เทอมปัจจุบัน): เป้าชั่วโมง vs ชั่วโมงจริงสัปดาห์นี้ · คะแนนควิซเฉลี่ย ·
  จุดอ่อน 3 อันดับ (จากคะแนนตามหัวข้อ) · วันถึงสอบ · **ธงความเสี่ยง แดง/เหลือง/เขียว**

### สูตรธงความเสี่ยง (risk flag)
คิดคะแนนความเสี่ยง 0–100 (ยิ่งมากยิ่งเสี่ยง) จาก 3 ส่วนบวกกัน:
1. **ความขยัน** (ชั่วโมงจริง ÷ เป้า): ≥0.8 → 0 · 0.5–0.8 → 15 · <0.5 → 30
2. **ผลควิซ** (คะแนนเฉลี่ย %): ≥70 → 0 · 50–70 → 15 · <50 → 30 · ยังไม่มีข้อมูล → 10
3. **ความใกล้สอบ** (วันถึงสอบ): ≤7 วัน → 25 · 8–21 วัน → 12 · มากกว่านั้น → 0

รวมแล้ว: **เขียว** < 25 · **เหลือง** 25–49 · **แดง** ≥ 50
(อ่านหนังสือครบเป้า + ทำควิซได้ดี = ธงเขียว · ปล่อยไว้ใกล้สอบ = ธงแดง)

หมายเหตุ: สัปดาห์เริ่มนับวันจันทร์ (เวลาไทย)

## เฟส 7 ทำอะไรไปแล้ว (Degree Planner)
- จัดเมนูใหม่: เหลือ 5 แท็บหลัก (วันนี้/โน้ต/ทดสอบ/ทวน) + แท็บ **"เพิ่มเติม" ⋯**
  ข้างในมี: ตารางเรียน/สอบ · สถิติ · **แผนการเรียน** (เผื่อ Phase 8-9 ใส่ต่อได้)
- **แผน 9 เทอม** เห็นภาพ: แต่ละเทอมโชว์หน่วยกิต/เพดาน + หน่วยกิตสะสม (ไล่ถึง 138)
- **ทำเครื่องหมายผ่าน/ตก** แต่ละวิชา (dropdown) → บันทึกลงตาราง `enrollments`
- **สอบตกแล้วเกิดอะไร:** โชว์วิชาที่ถูกบล็อก (วิชาที่มีวิชานั้นเป็นบังคับก่อน) + แนะเทอมลงซ้ำ
- **หน่วยกิตแยกหมวด:** GE 30 · แกนธุรกิจ 42 · เอกบังคับ 33 · เอกเลือก 21 · เสรี 6 (รวม 132)

หมายเหตุ: วิชาโท/เลือกเสรียังเป็น "ช่องว่าง" (ยังไม่เลือกวิชาจริง) หน่วยกิตหมวดนี้จึงเป็น 0
จนกว่าจะเพิ่มวิชาจริงเข้าไป

## เฟส 8 ทำอะไรไปแล้ว (Mock Exam Mode)
เพิ่ม **"ข้อสอบจำลอง"** ในแท็บ "เพิ่มเติม" — ซ้อมสอบเสมือนจริงก่อนสอบ:
- **เปิดให้ทำ 21 วันก่อนสอบ** ของวิชานั้น (ก่อนหน้านั้นล็อกไว้ บอกว่าอีกกี่วันจะเปิด)
- สร้างข้อสอบ (สูงสุด 40 ข้อ / 90 นาที) จาก **คลังข้อสอบของวิชา** (ข้อที่เคยออกในควิซ)
  **ถ่วงน้ำหนักเน้นจุดอ่อน** (หัวข้อคะแนนต่ำ) **+ การ์ดกล่องต่ำ** (ข้อที่ยังไม่แม่น)
- **จับเวลานับถอยหลัง** ทำทีละข้อ ไม่โชว์เฉลยจนจบ (หมดเวลาส่งอัตโนมัติ)
- ตรวจผ่านเส้นทางเดิม (`/api/quiz/answer`) → ข้อที่พลาดกลายเป็นแฟลชการ์ดอัตโนมัติ
- หน้าผล: คะแนนรวม + จุดอ่อนที่ควรทบทวน

### การเลือกข้อ (ถ่วงน้ำหนัก)
แต่ละข้อได้คะแนนน้ำหนัก = 1 + (มีการ์ดกล่อง ≤2 ? +3) + (อยู่หัวข้อจุดอ่อน ? +2)
แล้วเรียงมาก→น้อย เลือกมาก่อน → ข้อที่ยังไม่แม่นมีโอกาสออกมากกว่า

หมายเหตุ: ต้องมีคลังข้อสอบก่อน (ทำควิซของวิชานั้นสะสมไว้)

## เฟส 9 ทำอะไรไปแล้ว (PWA + Deploy + Login)
- **ล็อกอินผู้ใช้เดียว**: ใส่รหัสผ่าน (จาก `APP_PASSWORD`) → ได้ cookie เซสชัน
  API ทุกเส้น (ยกเว้น health/login) ต้องล็อกอินก่อน · มีปุ่มออกจากระบบใน "เพิ่มเติม"
- **PWA**: ติดตั้งลงหน้าจอมือถือได้ (manifest + ไอคอน) · service worker แคชแอปไว้
  เปิดออฟไลน์ได้ · หน้า "วันนี้" กับ "ทวน" จำข้อมูลล่าสุดไว้ดูตอนไม่มีเน็ต
- **โหมด production**: เซิร์ฟเวอร์เสิร์ฟหน้าเว็บที่ build แล้วเอง (ไฟล์เดียวจบ)
- **สำรองข้อมูลรายวัน**: คัดลอกฐานข้อมูลไป `/data/backups/` ทุกวัน เก็บ 14 ไฟล์ล่าสุด
- **Deploy**: ตอนแรกใช้ Fly.io สิงคโปร์ ตั้งแต่ 2026-12-03 ทำงานที่ Mac mini ของเจ้าของในประเทศไทย
  ที่เดียว (`fly.toml` ถูกลบ เพราะนโยบายความเป็นส่วนตัวบอกว่าเซิร์ฟเวอร์อยู่ในประเทศไทย) คู่มือ
  `docs/DEPLOY.md` และ `docs/DEPLOY_SUBPATH.md` · ครั้งแรกใส่ข้อมูลหลักสูตรให้อัตโนมัติ

## ปรับปรุงเพิ่มเติม (หลังครบ 9 เฟส)
- **โน้ตเขียนด้วยปากกาได้**: ในหน้าเพิ่มโน้ตมีปุ่มสลับ "พิมพ์ / เขียนด้วยปากกา"
  โหมดเขียนเป็นกระดานวาด (ปากกา/นิ้ว) เหมาะจดสดในคาบ — ตอนส่งจะแปลงลายมือเป็นรูป
  ส่งให้ AI อ่าน (`client/src/components/HandwritingPad.tsx`)
- **ปุ่มกล้องแยกชัด**: "📷 ถ่ายรูป" (เปิดกล้องมือถือ) กับ "🖼️ แนบรูป" (เลือกจากคลัง)
  แนบได้หลายรูป มีรูปย่อ + ปุ่มลบ
- **ชื่อวิชา 2 ภาษา + รหัส**: แสดง `(รหัส) ชื่อภาษาหลัก` พร้อมชื่ออีกภาษาตัวเล็กจางใต้ ๆ
  สลับตามภาษาที่เลือก (`client/src/components/CourseTitle.tsx`)
  ชื่ออังกฤษตอนนี้เป็น**ชื่อทางการ**จาก catalog ที่น้ำพลอยส่งมา
- **โหลด catalog วิชาทางการเต็มชุด**: ตาราง `courses` มี 87+ วิชา (รวมวิชาที่ไม่ได้อยู่ในแผน
  เช่น ภาษาเลือกอื่น ๆ / เอกเลือกที่ไม่ได้เลือก) พร้อม
  `choose_group` (กลุ่ม "เลือก N วิชา" เก็บในตาราง `course_groups`)
  — **แผน 8 เทอม 132 หน่วยกิต** (วิชาในแผน 35 + placeholder 9)
- **กระดานเขียนเต็มรูปแบบ** (`HandwritingPad.tsx`): ปากกา + 🖍️ ปากกาเน้นข้อความ
  (โปร่งแสง เห็นตัวอักษรใต้เส้น มีสีสว่าง 5 สี) + ยางลบ · เลือกสีปากกา 5 สี ·
  ความหนา 3 ขนาด · ↩︎ undo / ↪︎ redo / 🗑 ล้าง · 🔍 ซูมเข้า-ออก (50–400%) ·
  ⤢ ขยายพื้นที่เขียน · ＋📄 เพิ่มหน้า / －📄 ลบหน้า (1–10 หน้า, ลบแบบไม่ทำลายเส้น)
  — เก็บลายเส้นเป็น vector (เบา + ซูมคม + redo ได้) ตอนส่งรวมทุกหน้าเป็นรูปเดียวให้ AI

## Phase 15 — Multi-User (หลายคนใช้ได้)
เดิม StudyOS ใช้คนเดียว ตอนนี้เพิ่มระบบผู้ใช้:
- **ตาราง `users`**: เก็บ id, email, รหัสบัญชี Google, plan (free/premium) (เดิมเก็บชื่อและ avatar ด้วย ตั้งแต่ 2026-12-02 ไม่เก็บแล้ว ดูหัวข้อ "เก็บจาก Google แค่อีเมลและรหัสบัญชี" ท้ายไฟล์)
- **login**: Google OAuth (passport) หรือ dev-login (ตอนพัฒนา ไม่ต้อง Google)
- **แยกข้อมูลรายคน**: ทุกตารางที่เป็นของผู้ใช้ (notes, questions, flashcards, materials, chapters, study_plans ฯลฯ) เพิ่มคอลัมน์ `user_id` — query ทุกอันกรอง `AND user_id = ?`
- **settings 2 ชั้น**: `settings` (ค่ากลาง ทุกคนเห็นเหมือนกัน) + `user_settings` (ค่าส่วนตัว ผู้ใช้แต่ละคนตั้งเอง)
- **legacy user**: ข้อมูลเดิมทั้งหมดย้ายไปอยู่กับ user `legacy-user-0001`
- **session**: express-session + better-sqlite3-session-store เก็บ session ใน SQLite

## Phase 16 — Multi-Program Catalog + Onboarding (หลายสาขา + เลือกสาขาตอนเข้าใช้)
เดิมระบบมีแค่วิชาสาขาการตลาด ตอนนี้รองรับหลายสาขา:
- **ตาราง catalog**: `faculties` (คณะ) → `programs` (สาขาวิชา) → `program_credit_requirements` (หน่วยกิตที่ต้องได้แต่ละหมวด)
- **ตาราง `program_courses`**: เชื่อมว่าวิชาไหนอยู่สาขาไหน (วิชา GE + CORE ใช้ร่วมทุกสาขาบริหาร, วิชาเอกบังคับ/เอกเลือกเฉพาะสาขานั้น)
- **Onboarding** (`Onboarding.tsx`): ผู้ใช้ใหม่เลือก คณะ → สาขา → ปีที่เข้า → ภาคเรียน ก่อนเข้าหน้าหลัก
- **กรองวิชาตามสาขา**: API `/api/courses` ส่งเฉพาะวิชาในสาขาของผู้ใช้ ถ้ายังไม่ได้ตั้งค่าจะเห็นวิชาทั้งหมด
- **หน่วยกิตจาก DB**: planner อ่านหน่วยกิตที่ต้องเก็บจากตาราง `program_credit_requirements` แทนค่า hardcode
- **entry_term**: บันทึกว่าเริ่มเรียนเทอมไหน (1 / 2 / ซัมเมอร์) เพราะบางคนเริ่มต่างเทอม

ตอนนี้ seed มีแค่วิชาสาขาการตลาด (88 วิชา) สาขาอื่นมีเฉพาะ GE + CORE (51 วิชา) รอเพิ่มวิชาเอกจากข้อมูลจริง

ดูวิธีเอาขึ้นเซิร์ฟเวอร์ที่ `docs/DEPLOY.md`

## Phase 20 — AI Premium (฿99/เดือน) + ดีไซน์ใหม่

- **ตาราง `subscriptions`** (migration 021) เก็บว่าใครสมัครสมาชิก หมดอายุเมื่อไร + คอลัมน์ `users.plan` (`free`/`premium`)
- **ด่านตรวจ AI** อยู่ที่ `server/src/ai.ts`:
  - `checkAiSubscription()` — ถ้ายังไม่สมัคร จะส่งรหัส `SUBSCRIPTION_REQUIRED` (403) กลับไป → ใช้กับปุ่ม AI ที่ผู้ใช้กดเอง (สร้างข้อสอบ, ตรวจคำตอบ, สรุปทั้งวิชา, แนะนำบท, อ่านข้อสอบเก่า)
  - `hasAiSubscription()` — แค่ถามว่าใช่/ไม่ใช่ → ใช้กับงาน AI เบื้องหลัง (สรุปโน้ตตอนบันทึก, OCR ตอนอัปโหลดเอกสาร) ถ้าไม่ได้สมัคร ก็ยังบันทึกได้ แค่ข้าม AI
  - ตรวจ "จ่ายเงินแล้วไหม" **ก่อน** "มี API key ไหม" เพื่อให้คนที่ยังไม่สมัครเห็นหน้าสมัครเสมอ
  - (2026-12-02: สองตัวนี้เป็นของภายใน `ai.ts` แล้ว ด่านที่ใช้จริงคือ `assertAiAllowed()` / `aiAllowed()` ซึ่งเช็ก "เธอยอมให้ใช้ AI หรือยัง" ก่อน ดูหัวข้อ "AI ต้องได้รับความยินยอม" ท้ายไฟล์)
- **ฝั่งหน้าจอ**: `client/src/components/SubscriptionGate.tsx` — `SubscriptionProvider` + `useSubscription()` + `PaywallModal` (หน้าต่างสมัคร ฿99) + `handleSubscriptionError()`
- **หน้าล็อกอิน** ใหม่: พื้นหลังไล่สี + วงแสงลอย + การ์ดกระจก, ปุ่ม Google ปุ่มเดียว, ล็อกอิน Dev ซ่อนไว้
- ⚠️ ปุ่ม "สมัครสมาชิก" ตอนนี้ **ยังไม่มีระบบรับเงินจริง** (กดแล้วเปิดใช้ทันที 30 วัน) — ต้องต่อระบบชำระเงินก่อนเปิดให้คนอื่นใช้

## Phase 21 — University login themes
- `client/src/data/universities.ts`: 35 universities (names, colour names as the university states them, hex swatches with a `source` of official / converted / approximate, optional campus photo). Generated from the high-confidence entries in `docs/research/universities-*.json`.
- `client/src/components/UniversityPicker.tsx`: `useUniversity()` (choice kept in localStorage `studyos.university`, because the login page is shown before sign-in) and the searchable bottom-sheet picker.
- `client/src/screens/Login.tsx`: background, orbs, logo tile and button take the chosen colours; a campus photo (if any) sits under a dark tinted overlay with the author and licence shown on the page.
- Photos: archived 2026-11-16 in `docs/brand/campus-photos/` (900×1600 WebP, credits in its CREDITS.md); the login page shows none. No university logos or emblems are used.

## Phase 22 — University at onboarding
- Migration `022_university.sql` adds `user_profiles.university_id` (a slug from `client/src/data/universities.ts`).
- `Onboarding.tsx` asks for the university first. Ramkhamhaeng (`ru`) continues to faculty + program; any other university saves without them and shows a notice that its curriculum is not available yet.
- `hasCatalog(db, userId)` in `server/src/api.ts` gates the Ramkhamhaeng timetable, exams and study-plan courses, so students of other universities see none of them.
- `/api/auth/me` includes `university_id`; `App.tsx` copies it to localStorage (`studyos.university`) so the login theme follows the account across devices.

## Phase 23 — Timetable and exams by program
- `programFilter(db, userId, column)` in `server/src/api.ts` returns a WHERE fragment that keeps only courses listed in `program_courses` for the student's program. Used by `weekClasses`, `termExams`, the study plan's course list and `/api/mock/available`.
- Accounts with no program (never onboarded) are left unfiltered.

## Phase 24 — Seeding a new database
- Problem: startup seeded only when `courses` was empty, but migration 017 inserts courses, so a new database skipped the seed (no GE/CORE/Marketing courses, plan terms or settings; Marketing had no `program_courses`).
- `needsSeed(db)` in `server/src/seed.ts` checks `plan_terms`, which only the seed fills.
- `seedDatabase(db, { reset: false })` (used at startup) is additive: it deletes nothing, upserts the seed courses, fills room and teacher on the 2/69 classes migration 018 already holds instead of duplicating them, and maps the seed courses to Marketing (migration 016 ran before those courses existed).
- `seedDatabase(db)` (default, used by `npm run seed` and tests) still clears and reloads the seed tables.
- Migration `023_accounting_principles.sql` defines ACC1101 and ACC1102 (Principles of Accounting 1 and 2), which the Accounting program maps; source: RU admission guides 2566 and 2567.

## Phase 25 — Custom main menu and theme selector
- `client/src/destinations.tsx` lists every screen once (id, icon, short nav label, full label, component) and exports `useNav()`, which keeps the student's nav list in localStorage (`studyos.nav`, max 5 screens + More).
- `App.tsx` (`Shell`) renders the nav from that list. `useLongPress` opens a sheet on press-and-hold (550 ms) or right-click, with "Move to More"; the click that ends a long press does not navigate.
- `More.tsx` lists the screens that are not in the nav, each with a "+" to pin it (when the nav is full, "+" opens a sheet to pick the item to replace; it is portalled to `<body>` because the screen sits in an animated container that would trap a fixed overlay), and a Light/Dark/System theme selector (same setting as the header toggle).

## Phase 26 — App colour themes
- `client/src/theme.ts` defines the colour theme, which is independent of light/dark mode: `default`, `palette:<id>`, `school:<id>`, `hc:light`, `hc:dark` (localStorage `studyos-colour`).
- `ThemeProvider` (`components/ui.tsx`) calls `applyColour(colour, mode)`, which sets CSS variables on `<html>` over the tokens in `index.css`, and re-runs when the mode or the device's light/dark setting changes.
- Palette and school themes supply two base colours. `accentVars()` computes the real shades: `--accent` is darkened until white text on it reaches 4.5:1 (and lightened in dark mode until it stands 3:1 off the surface); `--accent-text` is shifted until it reaches 4.5:1 on cards, the page and the tint. So a yellow school gets an olive button in light mode and true yellow text in dark mode. All 42 themes pass in both modes.
- `--brand-bar` (a 4px stripe at the top of the header and sidebar) shows the two base colours unmodified.
- `--accent-2` is the second colour for graphics only (logo icon, active-tab marker, calendar class dots, More icons, progress-bar gradients), shifted to 3:1 against the backgrounds. It is not text-safe. It is unset when the second colour is white or grey, and for the default and high-contrast themes; use sites write `var(--accent-2, var(--accent-text))`.
- High contrast replaces every colour token (text pairs 7:1 or better; white on the dark theme's accent button is 6.6:1) and fixes light or dark itself, so the mode selector is disabled while it is on.
- The login-page university theme (`studyos.university`) is a separate setting and is unchanged.

## Phase 27 — Tuned school colours and font choice
- School swatches now have four sources: `official`, `converted`, `website` (the shade the university's own site uses, see `docs/research/colour-tuning.md`) and `approximate`.
- Fonts: `FONTS` in `client/src/theme.ts` lists eight typefaces designed for Thai, five sans-serif and three serif. The default is IBM Plex Sans Thai Looped for both languages (its Latin letters are IBM Plex Sans): a looped face, because loops make long Thai text easier to read; it is bundled with the app (`main.tsx` imports its five weights from its Fontsource package) and named in `--font-sans`. Since 2026-12-02 (decision 4(l)) every font ships with the app and nothing is fetched from Google: `client/src/fonts.ts` lists, for each other choice, its five weights (`FONT_FILES`) and the one weight the picker draws (`PREVIEW_FILES`), as dynamic imports of the OFL Fontsource packages; `applyFont()` loads the chosen family's files and overrides `--font-sans`; `loadFontPreviews()` loads weight 500 of every family. Each weight's CSS is split by script (unicode-range), so a page downloads only the Thai and Latin files it draws. The licences ship in `client/public/licenses/fonts/`. `index.html` carries a Content-Security-Policy meta tag (`font-src 'self' data:`, `style-src 'self' 'unsafe-inline' https://accounts.google.com`), so even a third-party script cannot make the page fetch a web font. Offline, before a font was ever used, the stack falls back to the device's Thai fonts.

## Phase 28 — Course name repair
- Migration 017 took course names from a PDF whose Thai font encodes tone marks and similar signs as private-use codes (U+F700 to U+F71A). No font draws those, so 133 names showed boxes or looked misspelled.
- Migration `024_repair_course_names.sql` maps the codes back to Thai (U+F70A..F70E, F705..F709 and F713..F717 are the tone marks U+0E48..0E4C; F701..F704 the upper vowels; F710 mai han-akat; F712 mai taikhu; F718..F71A the lower vowels), joins split sara am, separates 15 English names that were stuck onto the Thai name, and removes 3 stray credit digits. Each UPDATE matches on the old broken name, so seed-owned courses are never touched.
- Check: of the 137 courses that also appear in the RU admission guides 2566 and 2567, the repaired Thai name matches the guide in all but one (a spacing difference in the PDF).
- Open data gap: 60 courses inserted by migration 017 have empty `name_th` and `name_en` (DBC, FIN, HOT, HRM, INB, LOG and MGT codes). They are not in the 2566 or 2567 guide; filling them needs the 2569 guide.

## Phase 29 — Palm rejection in the drawing pad
- The browser reports the Apple Pencil as a `pen` pointer and a resting palm as separate `touch` pointers, each with its own `pointerId`. `HandwritingPad` already refused to start a stroke from touch, but its move and up handlers accepted events from any pointer, so the palm shifting or lifting corrupted or ended the pen's stroke.
- Now `activePointer` records the pointer that started the stroke, and `move` / `up` ignore every other pointer. `pointercancel` (iPadOS may cancel the pen when the palm lands) ends the stroke and keeps what was drawn. The canvas also disables the long-press callout and text selection.
- Unchanged: touch never draws, so a finger cannot draw on a phone.

## Phase 30 — Recorded lecture links
- Ramkhamhaeng runs a lecture video system with subtitles at `sub-demo.ru.ac.th/student/` (login with the student's e-service account). `index.php` lists subjects, `subject.php?subject_id=N` lists sessions, `watch.php?session_id=N` plays one. A subject label can carry two course codes (`ACC1101_ACC1103`) and a section suffix (`_S1`).
- Migration `025_course_lectures.sql` stores one row per course and session (`course_lectures`). Only links are stored. `GET /api/lectures` returns them grouped by course, filtered to the student's program, and `Library.tsx` shows them in a collapsible card.
- `docs/research/ru-lecture-links.json` keeps the full list (13 subjects, 112 sessions), including the 9 subjects for faculties this app does not cover yet.
- The watch page embeds the lecture's timed Thai transcript in the page (`var CUES = [{startMs, endMs, text}]`). A future "lecture to notes" feature can use that text instead of speech-to-text, but only from the student's own signed-in browser.
- The host name contains "demo": the links may move, so treat this table as refreshable data.

## Phase 31 — Lecture transcripts (web part)
- **Storage:** `lecture_transcripts` (migration 026), one row per student, course and lecture; cues kept as JSON `[{startMs, endMs, text}]`. Every query filters on `user_id`: a transcript is the importing student's own copy.
- **Bundle format:** `{ format: "studyos-lecture-transcripts", version: 1, source, course_codes[], sessions: [{ no, url?, cues[] }] }`, validated by the zod schema `Bundle` in `server/src/lectures.ts`. `importBundle()` saves a recording under each of its course codes that is in the student's own program (a shared ACC1101_ACC1103 recording lands under ACC1103 for Marketing, ACC1101 for Accounting) and replaces an earlier copy of the same lecture.
- **Collector:** `client/public/collector/ru-vod.js`, served at `/collector/ru-vod.js`. Plain JavaScript with no build step, because it is injected into the university's page. `collectCourse(subjectUrl)` fetches the course page and then each lecture page (same-origin, 800 ms apart), extracts `var CUES`, and returns a bundle; lectures without subtitles go in `skipped`. Errors are codes: `NOT_SIGNED_IN`, `NOT_A_COURSE_PAGE`, `NO_SUBTITLES_FOUND`. Loaded from a bookmark it shows a small status panel and downloads the bundle as a file; with `window.STUDYOS_COLLECTOR_EMBED = true` it only defines `StudyOSCollector` for a host app to call.
- **UI:** `Library.tsx` — `LectureLinks` (Watch / Read per lecture, import, how-to) and `TranscriptView` (timestamps, search, delete with confirm).
- **Tests:** `server/test/lectures.test.ts` runs the real collector file in a `vm` sandbox against fake pages shaped like the RU site, and covers import rules.
- **Checked by hand 2026-11-14:** the collector logic read a full course from the live site (10 lectures, 483 KB, 9 s). The bookmark itself could not be tried from `http://localhost` (the HTTPS lecture page refuses an HTTP script); it needs the deployed HTTPS app.

## Phase 32 — Reminders and to-dos
- **Data:** `reminders` holds a rule (kind `reminder` or `todo`, title, note, optional `course_code`, first `date`, optional `time` in Asia/Bangkok, `repeat`, optional `repeat_until`). `reminder_done (reminder_id, date)` records one ticked occurrence; the date is `''` for a to-do with no date. A reminder, and anything that repeats, must have a date.
- **Recurrence** (`server/src/reminders.ts`): `occursOn(rule, date)` and `occurrencesBetween(rule, from, to)` work out the days; nothing is materialised. Monthly on the 29th to 31st falls on the last day of shorter months.
- **Lists:** `itemsForToday()` returns today's occurrences, open to-dos with no date, and one-off to-dos that are overdue (overdue first, then by time, done last). `GET /api/reminders` returns every rule with `next` (the next unticked day), `finished` and `overdue`, sorted soonest first, plus `todayItems`.
- **Calendar and Today:** `/api/calendar` adds `reminder` / `todo` events per day (and now sorts each day by start time); `/api/today` adds `reminders`.
- **Client:** `components/Reminders.tsx` (`ReminderRow`, `ReminderForm`, `setDone`, and the `studyos:reminders-changed` event that keeps the Today card, calendar and manage screen in step), `screens/Reminders.tsx`, `TodayTodos` in `screens/Today.tsx`.
- **Alerts:** `client/src/reminderAlerts.ts` polls once a minute while the app is open; an item that came due in the last five minutes gets an in-app banner and, if the student allowed it, a device notification (through the service worker when there is one). Nothing is sent when the app is closed: that needs web push (VAPID keys, a push subscription per device, a server-side scheduler), which is not built.
- **Course chips:** `CourseChip` renders a course code as a chip; `CourseTitle` uses it, so codes are chips across the app.

## Phase 33 — Hour-by-hour week and day views
- `Calendar.tsx` has three views. Month is the original grid. Week and Day render `TimeGrid` around an `anchor` date; the arrows step by month, week or day, and "Today" jumps back. The chosen view is remembered in localStorage (`studyos.calendarView`).
- Data still comes from `/api/calendar?month=`. Fetched months are kept in a small cache so a week that crosses two months has both; the cache is cleared when reminders change.
- `client/src/calendarLayout.ts` (`layoutDay`) is pure: timed events are grouped into clusters of overlapping events and each takes the first free lane; with a lane limit, the rest of a cluster is reported as overflow. A timed event with no end (a reminder) is half an hour tall. Events with no time go to the all-day row.
- `TimeGrid.tsx` draws 07:00 to 20:00 at least (wider if something falls outside), a red "now" line on today (Bangkok time), and scrolls to the current hour. Week columns on a phone show one lane and a "+N" badge that opens the day; the day view shows every lane at 96px minimum and scrolls sideways. Reminders and to-dos can be ticked in the day view.

## Phase 34 — My courses this term
- **Problem:** classes and exams were filtered by program only. `plan_items` (a course per student per term) already existed, but only the legacy account had rows, so every other student saw all of their major's classes (17 at once on some mornings).
- **Rule:** `myCoursesFilter(db, userId, termId, column)` in `server/src/api.ts`. If the student has course rows in `plan_items` for the term, only those courses are kept; otherwise it falls back to `programFilter` (the whole program), so nothing is empty before they choose. Placeholder rows (no course code) and other terms are ignored.
- **Used by:** `weekClasses`, `termExams` (so Today, the calendar, Schedule and Exams), the study plan's course list, and `/api/mock/available`. Lecture links and the course catalogue stay program-wide.
- **API:** `GET /api/term-courses` returns the current term, the chosen codes, and the options (courses of the student's program that have a class or exam this term, with their class times). `PUT /api/term-courses { codes }` replaces the student's course rows for the term in one transaction and keeps placeholders.
- **UI:** `components/TermCourses.tsx` is a sheet with search, a "chosen only" filter and courses grouped by category. Today shows a prompt card until courses are chosen, then an "N courses this term" link on the classes card. Choosing also feeds the existing study targets, which read the same table.

## Phase 35 — One way to add to the calendar
- **One model.** `reminders.kind` is now `reminder`, `todo` or `event`. An event has an optional `end_time`, nothing to tick, and is never overdue; a one-off event counts as finished once its day has passed. Migration `028_events_in_reminders.sql` rebuilds the table (SQLite cannot alter a CHECK constraint) and copies every `custom_events` row in as an event. The old table stays as an unused backup; its routes are removed.
- **One form.** `ReminderForm` handles all three kinds; `ReminderSheet` shows it over any screen and loads an existing item by id (`GET /api/reminders/:id`).
- **Ways in, all to the same sheet:** the calendar's Add button; a click on an empty spot in the week or day grid (`TimeGrid` `onAdd`, snapped to the half hour, prefilled as a one-hour event); a double-click on a day in the month grid; the "add on this day" row under a selected day. A tap on one of the student's own items opens it for editing (`onOpen`).
- **One button.** `AddButton` (`components/ui.tsx`) is used by Calendar, Reminders, Notes and Library.

## Phase 36 — Stop losing work
- **Sessions in the database.** `SqliteSessionStore` (`server/src/sessionStore.ts`) implements express-session's store on a `sessions(sid, data, expires)` table (migration 029). Expired rows are ignored on read and pruned at start-up and hourly. Tested in `server/test/sessionStore.test.ts`.
- **One place for "not signed in" and "offline".** `send()` in `client/src/api.ts` wraps every request. A 401 from anything except `/api/auth/*` dispatches `SIGNED_OUT`; `AuthGate` listens and shows the login page. A failed connection throws `{ code: "OFFLINE" }` with a readable message.
- **Note drafts.** `client/src/noteDraft.ts` stores one draft per student in IndexedDB (database `studyos`, store `drafts`, key `note:<user id>`): course, title, text, input mode, drawing (vector strokes and page count) and attached photos. `AddNote` saves 400 ms after each change, and at once when the form unmounts or the page is hidden; it clears the draft after a successful save or a confirmed discard. If storage rejects the photos, the draft is saved without them. The Notes screen shows a "continue" card while a draft exists (`DRAFT_CHANGED` event).
- **Drawing pad.** `HandwritingPad` accepts `initial` (read once) and `onChange`, so its owner holds the strokes. Remount it with a new `key` to clear it.
- **Confirm pattern.** `ConfirmDialog` (`components/ui.tsx`): portal dialog, Cancel focused first, red button named after the action, Escape or backdrop to cancel.

## Phase 37 — Tap targets and small text
- **44px everywhere.** Buttons, selects and text inputs carry `min-h-11`. Header theme and language buttons, calendar ticks, the drawing toolbar and the paywall's close button are 44×44.
- **`.tap-area`** (`client/src/index.css`): for controls that stay visually small. A centred `::after` gives a touch area of at least 44×44 without changing the layout.
- **Sliders** on the cost calculator are 44px tall (`h-11` on the range input).
- **Text floor.** `CourseChip` uses `max(0.8em, 12px)`; `TimeGrid` labels are 12px (the "+N" badge 11px).
- **Reduced motion.** One media query in `index.css` shortens every animation and transition to nothing when the device asks for less motion.

## Phase 38 — Layout by device and orientation
- **Three frames.** `useLayout()` reads two media queries and re-renders on change: `sidebar` = `(min-width: 1024px) and (min-height: 500px)`; `rail` = `(min-width: 768px), (min-width: 560px) and (max-height: 500px)`; otherwise `phone`. The root element carries `data-layout`, which the CSS in `index.css` keys on.
- **Sidebar** (240px): pinned screens (press-and-hold still unpins), an "other screens" group with every remaining destination, then More. Labels wrap instead of truncating.
- **Rail** (72px plus the left safe area): the student's menu as icons with a 12px label, language and theme buttons at the bottom; it scrolls if the screen is very short.
- **Content width.** `max-w-6xl` on the sidebar layout, `max-w-3xl` otherwise and for destinations flagged `narrow`.
- **Two columns from 1200px.** `.today-grid` places the calendar in the left column and the to-dos and day lists in the right, while keeping the phone order in the DOM. `.wide-grid` turns a stack of cards into two columns (`.span-all` for headings); used on More, Notes, Week, Exams, Stats and the degree planner.
- **Hour grid height.** `.timegrid-scroll`: 60dvh normally, nearly the whole height when the screen is under 500px tall, and the full column height in the desktop Today grid.
- Checked at 375×812, 812×375, 768×1024, 1024×768, 1440×900 and 900×1440: no screen scrolls sideways.

## Phase 39 — Time format setting
- **Setting.** `Clock = "24" | "12"` in `client/src/format.ts`, read once from localStorage `studyos.clock` and changed with `setClock()`; `subscribeClock` + `getClock` feed `useSyncExternalStore` for the selector in More. Screens re-read it when they are opened.
- **Formatting.** `formatTime("13:30")` → `13:30` or `1:30 PM`; `timeRange` collapses the period when both ends share it; `hourLabel(h)` labels the hour grid (its label column is 46px wide in AM/PM mode, 40px otherwise). Used by the timetable, exams-by-day lists, calendar day list, hour grid, reminders, due banners and device notifications, and the course picker. Tested in `server/test/clockFormat.test.ts`.
- **Not affected:** stored values, the API, the `.ics` export, and `<input type="time">`, which the browser draws using the device's own setting.

## Phase 40 — Honest errors and small fixes
- **Retry.** `ErrorBox({ onRetry })` renders a "try again" button; with no children it shows `status.offline` when `navigator.onLine` is false, otherwise `status.error`. Screens that load one resource keep their loader as a `load()` they can call again.
- **Offline banner.** `useOnline()` tracks the browser's online/offline events; the shell shows a sticky notice while offline. Requests made offline fail through `send()` with `code: "OFFLINE"`.
- **One delete pattern.** `ConfirmDialog` everywhere: `NoteView`, `MaterialDetail`, `ChapterManager`, `TranscriptView` (all in `screens/`), and `ReminderForm`. A failed delete closes the dialog and shows the error in place.
- **Calendar marks.** `DotMark` draws a shape per kind: class ●, exam ◆, study-plan task ■, e-Testing ▲, event ▬, reminder ○, to-do □. `monthKinds` drives the legend; day buttons carry `aria-label` such as "18, Class, Event, Reminder".

## Phase 41 — Gestures, search, export, import
- **Calendar swipe.** `useSwipe(step)` uses touch events on the grid wrapper (they keep firing while the page scrolls, unlike pointer events). No `touch-action` is set, so the day view's own sideways scroll still works; a swipe that starts on a sideways-scrolling element is ignored.
- **Drawing pad fingers.** The canvas keeps `touch-action: none` (the browser cannot scroll with a finger but not a pen), so touches are handled in `HandwritingPad`: a `touches` map, `touchDown/Move/Up`, a `pinch` record (start distance and zoom) and an `anchor` applied in a layout effect after the zoom changes. A second finger cancels a finger-drawn stroke in progress. The pen always wins: pen down clears the touch state.
- **Note search.** `searchNotes(db, userId, query)` in `server/src/notes.ts`: up to six words, each must appear in title + text + summary (SQL `LIKE … ESCAPE`), newest first, 50 at most, with a 140-character snippet. The route is registered before `/notes/:id`. Tested in `server/test/noteSearch.test.ts`, including that another student's notes never appear. The client waits 250 ms after typing.
- **Note export.** `window.print()` with a print stylesheet in `index.css` (`.print-area`, `.no-print`), and a Markdown download built in the browser.
- **Import.** `AddNote` accepts dropped and pasted image files; `UploadForm` in Library accepts a dropped file by assigning it to the file input. Hints for these show only where there is a mouse (`.pointer-fine-only`).

## Phase 42 — Re-audit fixes
- **Floating add button.** The shell provides `LayoutContext`; `AddButton` renders a fixed, labelled button at the bottom right on the `phone` layout (through a portal, 56px tall, above the tab bar and the safe area) and its usual inline form elsewhere. Screens whose form opens at the top (Reminders, Library) scroll up when it is tapped. Phone content has extra bottom padding so nothing ends under it.
- **Quiz progress.** `loadProgress` / `saveProgress` / `clearProgress` in `screens/Quiz.tsx`; `Runner` takes `resumed` and `onLeave`. Cleared on finish, on leave, and ignored after 24 hours. Questions never include answers, so nothing is revealed early.
- **Failed loads.** Each screen keeps a `failed` flag (and an `attempt` counter or its `load` function) and returns `<ErrorBox onRetry … />`. A failed request no longer turns into an empty list.
- **Layout hook.** Media-query objects are module-level; `resize` and `orientationchange` also trigger a re-read.

## Phase 43 — Third pass
- **Reminder form draft.** `loadFormDraft` / `clearFormDraft` in `components/Reminders.tsx`. Only for new items. A slot the student has just clicked (a preset with a time) still decides the day and time; the rest comes from the draft. `finished` stops a save after Cancel or a successful save.
- **Unsaved-work guard.** `unsaved.ts` holds a map of reasons (i18n keys). `AddNote` registers one when `saveNoteDraft` reports `"failed"` or `"partial"` (it now returns how the save went); `Quiz` registers one while generating. `Shell.open()` shows a `ConfirmDialog` before changing screen; a `beforeunload` listener covers closing the page. Kept drafts never trigger it.
- **Swipe to complete.** Touch handlers on the row: the direction is decided after 10px (sideways only if 1.5× more than vertical), the row follows the finger up to 120px, and letting go past 72px calls `onToggle`. `touch-action: pan-y` keeps vertical scrolling native.
- **Pull to refresh.** Window-level touch listeners; starts only at `scrollY === 0` and not inside a canvas, field, dialog, the hour grid or anything already scrolled. Past 64px (half the finger's travel) the shell bumps `reloads`, which is part of the screen's `key`. `overscroll-behavior-y: contain` on `<html>` turns off the browser's own.
- **Pen pressure.** `toCanvas` records `p` for `pointerType === "pen"` with pressure above 0; `widthAt` scales the pen width by `0.45 + 1.1 × p`; strokes with pressure are painted segment by segment. Stored in drafts.
- **Keyboard.** `useKeyboardInset` (in `AuthGate`, so login is covered) compares `window.innerHeight` with `visualViewport`; over 80px counts as a keyboard. CSS: the parent of any `[role=dialog]` / `[role=alertdialog]` gets `padding-bottom: var(--keyboard-inset)`, and the dialog a matching `max-height`.
- **Share target.** The manifest's `share_target` (GET) opens `/?share_title&share_text&share_url`. `shareIntake.ts` reads these at load, removes them from the address bar at once, keeps them in sessionStorage across sign-in, and the shell merges them into the note draft (appended to an unfinished note, never replacing it) and opens the note form. Tested in `server/test/shareIntake.test.ts`.

## Phase 44 — Share photos and files in
- **Why a service worker.** A page cannot read a form POST, and the Web Share Target sends files only by POST. `share-sw.js` listens for `POST /share`, reads the form, stores up to ten files in the `studyos-share` cache (`/__shared/<n>`, with `content-type` and a percent-encoded `x-file-name` header), and answers with a 303 to `/` carrying the text fields and `share_files=N`. Any failure still redirects to `/`. It is pulled into the generated worker by `workbox.importScripts` in `vite.config.ts`.
- **App side.** `takeSharedFiles()` rebuilds `File` objects from the cache and deletes the entries; `sortShared()` splits photos from documents. The shell adds text, links and photos to the note draft; if there is a document it hands the first one to the Library (`offerUpload`), which opens its upload form and places the file in the file field.
- **Server.** `POST /share` (production only) redirects to `/` without reading the body, for the moment before the service worker controls the page.
- **Tests.** `server/test/shareIntake.test.ts` runs `share-sw.js` in a sandbox with real `Request`, `FormData`, `File` and `Response` objects and a stand-in cache: files and Thai file names survive, an earlier share is replaced, other requests are left alone, an unreadable share still opens the app.

## Phase 45 — Notifications when the app is closed (Web Push)
- **Design: an empty push, then ask.** When an item comes due the server sends the device's push service a push with NO body, signed with VAPID. The service worker wakes, calls `POST /api/push/pending` with the student's own session cookie, and shows what the server returns. So reminder text never passes through Google, Mozilla, Apple or Microsoft, no payload encryption is needed, and there is no extra library: `server/src/push.ts` uses `node:crypto` and `fetch`.
- **Keys.** `loadVapidKeys` reads `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`, or makes a P-256 pair once and stores it in `app_secrets` (migration 030). `vapidHeader` builds the ES256 token (`aud` = the push service's origin, 12-hour expiry, `sub` = `VAPID_SUBJECT`).
- **Subscriptions.** `push_subscriptions` (one row per device; `lang` and `clock` say how to word and format its notifications). `POST /api/push/subscribe` upserts by endpoint and moves a device to whoever is signed in on it now; `POST /api/push/unsubscribe` removes it; `GET /api/push/key` returns the public key; `POST /api/push/test` sends a test.
- **Only real push services.** `isPushEndpoint` allows HTTPS addresses at Google (FCM), Mozilla, Apple and Windows push hosts and nothing else, checked on subscribe and again before every send, so a forged subscription cannot make the server call another address.
- **Sender.** `startPushScheduler` runs `sendDuePushes` every 30 seconds. `dueItems` = today's occurrences (Bangkok time) with a time in the last 15 minutes, not ticked. Each announced occurrence is recorded in `reminder_pushes`, so restarts and later rounds never repeat it. One push per device per round, however many items are due. A 404 or 410 from the push service deletes the subscription; other failures leave it.
- **Service worker.** `client/public/push-sw.js` (loaded with `workbox.importScripts`): shows each pending item with the tag `studyos-<id>-<date>` — the same tag the in-app alert uses, so an open app and a push never show an item twice. It always shows something (browsers require it): a plain "something is due" when offline, and on a 401 it unsubscribes the device and says to sign in. Tapping a notification focuses or opens the app.
- **Client.** `client/src/push.ts` (`pushState`, `enablePush`, `disablePush`, `syncPush`, `sendTestPush`); controls live in the notifications card on the Reminders screen. `syncPush` runs when the app opens, so the subscription follows the signed-in account, language and time format.
- **Limits.** The server must be running at the due time (the Mac mini runs it all the time; `fly.toml` did, until it was removed on 2026-12-03). On iPhone and iPad it works only after StudyOS is added to the Home Screen (iOS 16.4 or later). The dev server has no service worker, so this cannot be turned on there.
- **Tests.** `server/test/push.test.ts`: the token verifies against the public key; the address allow-list; which items are due; one signed empty push per device, once; dead devices dropped; the service worker's behaviour in a sandbox.
- **End-to-end check.** `scripts/push-e2e.mjs` drives a real Chrome (throwaway profile) against the built app and Google's push service. Run on 2026-11-14, all seven checks passed: subscribed via the app's button (`fcm.googleapis.com`), the test notification arrived, a reminder made due was shown 18 seconds after the app's tab was closed with the body "5:04 PM · Bring ID card", it was not announced again on later rounds, and turning it off unsubscribed. A first subscription in a fresh browser took about 30 seconds, so the button shows "turning on…" meanwhile.

## Phase 46 — Logo, and the name in one place
- **Logo.** (Replaced in Phase 51 by the cairn of books.) `Logo.tsx` drew the mark from two paths in a 64-unit box, in `currentColor`; `tick` coloured the lifted page (the shell passed the theme's second colour). App icons are flat PNGs from `scripts/make-icons.mjs` (indigo `#4f46e5`, white page, amber `#fbbf24` tick): 192 and 512 are full-bleed squares with the mark inside the central 80% circle so any system mask can crop them; `favicon.svg` is the rounded tile.
- **Name.** `client/src/brand.ts` exports `APP_NAME`, `APP_NAME_TH` and `appName(lang)`. `t()` replaces `{app}` in every string and the language effect sets `document.title`. `vite.config.ts` imports `APP_NAME` for the manifest and replaces `%APP_NAME%` in `index.html`. The service-worker push code and the lecture collector are plain JS that cannot import it; they keep copies on lines tagged `@app-name` / `@app-name-th`, which `scripts/rename-app.mjs` rewrites together with `brand.ts`.
- **Checked** by renaming to a candidate, building, and inspecting the output (title, home-screen title, manifest, notification text, collector messages, no leftover name in the bundle), then renaming back.

## Phase 47 — The brand: Upleaf, leaf green and lime
- **Name.** Applied with `scripts/rename-app.mjs "Upleaf"`. `server/test/brand.test.ts` keeps `brand.ts`, `push-sw.js` and `collector/ru-vod.js` in step and rejects a translated string that spells the name out.
- **Colours.** `BRAND` in `theme.ts`. `applyColour` uses it whenever no palette or school is chosen (`default`, or a saved palette that no longer exists), through the same `accentVars` / `secondAccent` maths as every other theme, without the two-colour stripe. The same computed shades are written into the three token blocks of `index.css` so the page is green before any script runs: light `#15803d` / text `#137638` / tint `#e3f0e8` / second colour `#6c9923`; dark `#15803d` / text `#5da779` / tint `#19332e` / second colour `#a3e635`. White on the button green is 5.0:1.
- **Icons.** `scripts/make-icons.mjs` now draws white and lime on leaf green; `favicon.svg` matches (`docs/brand/icon-book-leaf.svg`).
- **Leftovers removed.** Indigo that did not come from tokens: Markdown bullets, the paywall button's shadow, the drawing pad's active tool, the login page's no-university gradient and blobs.

## Phase 48 — Production sign-in fixes
- **How it was found.** `git archive HEAD` into an empty folder, `npm ci` (the committed lockfile installs cleanly; this branch changes no dependencies), `npm run build --workspace @study-os/client`, then `NODE_ENV=production npm start` with a new `DB_PATH`. The fresh database received all 30 migrations and the seed (336 courses, 9 programs, 207 class sessions, 206 exams, 52 lecture links).
- **Proxy.** `trust proxy` is set to 1 in production (one hop: Fly's edge). Before, `req.secure` was false behind the proxy, so express-session silently skipped the `Secure` cookie. Verified with `X-Forwarded-Proto: https`: the cookie is now set (`HttpOnly; Secure; SameSite=Lax`), `/api/today` answers 200, and the session survives a restart.
- **Sign-in methods.** `signInMethods({ nodeEnv, googleClientId, allowDevLogin })` is the single rule: dev login only without Google, and in production only with `ALLOW_DEV_LOGIN=true`. `auth.ts` registers routes from it and exposes it at `GET /api/auth/config`; `Login.tsx` renders only what exists and says so when nothing is configured. Tested in `server/test/signIn.test.ts`.
- **Not verified here:** a deploy to Fly, Google sign-in with a real client, and the Linux image (the Dockerfile's steps were followed on macOS).
- **Google leg (Phase 48b).** The callback uses passport's custom-callback form so every failure redirects to `/?signin=failed` (read once and removed from the address by `Login.tsx`). The strategy's verify step returns `false` when the profile has no email or `_json.email_verified === false`. Checked with `GOOGLE_CLIENT_ID=fake…` in production mode: `/api/auth/google` → 302 to `accounts.google.com/o/oauth2/v2/auth` with `redirect_uri=<APP_URL>/api/auth/google/callback`; a refused or invalid return → 302 to `/?signin=failed`; dev login stays off whatever `ALLOW_DEV_LOGIN` says.

## Phase 49 — Brand reset and more course names
- **Brand.** Name back to the placeholder through `scripts/rename-app.mjs`; `BRAND` is indigo and amber, with the three token blocks in `index.css` recomputed (light `#6d5cdf` / text `#6455ce` / tint `#edebfb` / second colour `#ae8419`; dark `#6d5cdf` / text `#9a8ee9` / tint `#2f2a57` / second colour `#fbbf24`; white on the button colour is 4.95:1). The `forest` palette returns and the short-lived `indigo` palette is gone. Changing name or colours is now a matter of one command and a handful of constants (`docs/brand/README.md`).
- **Course names.** `031_course_names_from_old_guides.sql` only fills rows that are still empty. Names were copied from the guides' text layer; where a guide stores tone marks as private-use characters they were mapped with the fixed glyph table and cross-checked against the older guides.
- **Open items.** `docs/OPEN_ITEMS.md` lists what is left by what it is waiting for: a decision, the owner, a device, or unpublished data.

## Phase 50 — The name: Termtrail
- Applied with `scripts/rename-app.mjs "Termtrail"`: `client/src/brand.ts` and the tagged copies in `push-sw.js` and `collector/ru-vod.js`. `server/test/brand.test.ts` holds them together. No code other than those three constants changed.

## Phase 51 — The logo: a cairn of books
- **One source.** `docs/brand/tools/cairn-books.cjs` holds the geometry (three books in a 64-unit box: position, size, spine side, tilt) and writes three things: `docs/brand/mark-cairn.svg` (covers and page blocks), `docs/brand/mark-cairn-small.svg` (the same stack drawn solid, with the covers overhanging a notch where the pages are), and `client/src/components/logoPaths.ts` for the app. It needs no packages.
- **In the app.** `Logo.tsx` maps over `LOGO_BOOKS` (or `LOGO_BOOKS_SMALL` when `size < 24`): one `<g>` per book with its tilt, a cover path, and a page path at `LOGO_PAGES_OPACITY`. Everything is `currentColor` except the top book, which takes `accent` (the shell passes `var(--accent-2, var(--accent-text))`, so it follows the theme; the login page passes the brand amber when no university is chosen).
- **Icons.** `scripts/make-icons.mjs` reads the two SVGs instead of carrying its own copy of the paths. 192, 512 and Apple icons use the full drawing; the 32-pixel PNG and `favicon.svg` use the solid one. The stack sits low in its box, so the script lifts it 2 units to look centred on the tile.
- **Guard.** `server/test/brand.test.ts`: every path in the two brand SVGs appears in `logoPaths.ts`, and the favicon carries the small drawing. If someone edits one by hand, it fails.
- **Lockups.** `docs/brand/tools/lockups.cjs` reads the mark from its file (`MARK_SVG`), lifts it so the bottom book stands on the lettering's baseline, and colours the top book amber (`#d97706` on white, `#fbbf24` on dark).

## Phase 52 — A trial copy under a sub-path
- **One variable, two readers.** `BASE_PATH` (for example `/termtrail`) is read at build time by `client/vite.config.ts` (`base`, and the manifest's `start_url`, `scope` and share-target address) and at run time by `server/src/env.ts` (`normaliseBasePath` → `env.basePath`, `""` at the top of a site). If they differ the page loads but every request misses.
- **Server.** Routes are declared as before; at the end `index.ts` mounts the whole app: `express().use(env.basePath, app)`. Express strips the mount path, so no route changed. Three things do know the path: the session cookie's `Path`, the redirect after Google sign-in, and the `/share` fallback redirect. Outside the sub-path the server answers 404, so it can share a hostname with other apps.
- **Client.** `client/src/base.ts` exports `BASE` (from `import.meta.env.BASE_URL`) and `withBase(path)`. `send()` in `api.ts` applies it to every request, so screens keep writing `/api/...`. Hand-built addresses use `withBase` directly. Vite rewrites the addresses in `index.html` and the bundled assets itself.
- **Service workers.** `push-sw.js` and `share-sw.js` cannot import anything, so they take the app's address from `self.registration.scope`. The offline cache rule matches `/api/today` by the end of the path, because that function is copied into the worker as text and cannot see `base`.
- **Trial sign-in.** `signInMethods` now also returns `needsCode` (dev login on, and `DEV_LOGIN_CODE` set). `POST /auth/dev-login` then requires `code`, compared in constant time; `codeGuard()` counts wrong tries per `req.ip` (8 per 15 minutes, then 429 `TOO_MANY`; a right code clears the count). It is in memory: a restart forgets the counts, which is acceptable for a trial.
- **Checked** by building with `BASE_PATH=/termtrail` and running in production mode on a new database: the page, assets, manifest, service worker, campus photos and collector answer under `/termtrail`; `/` and `/api/health` answer 404; sign-in refuses a missing or wrong code, accepts the right one and sets `Path=/termtrail; Secure; HttpOnly`; the ninth try after eight wrong ones is refused even with the right code. Then on the live trial (see `DEPLOY_SUBPATH.md`).

## Phase 53 — Your university first
- `client/src/data/universityList.ts`: `listUniversities(lang, mineId, query = "")` filters by Thai name, English name or abbreviation and sorts with the student's own university first, then A to Z for the language. `myUniversityId()` reads `studyos.university` from this browser (written on the login page, at onboarding, and from the profile at sign-in in `App.tsx`).
- `UniversityPicker` reads the student's university once when it opens and renders it above the "default theme" row with the caption `uni.yours`. It is separate from `current` (the theme now applied), because in More a student may be trying another school's colours.
- `Onboarding` builds its `<select>` from the same function, with the university chosen on the login page first. It also passes `pinned = [CATALOG_UNIVERSITY]`, so Ramkhamhaeng, the one university whose curriculum the app has, is at the top for a student who has not chosen yet (order: own, pinned, A to Z).
- The own university is only moved, never added: a search it does not match does not show it.

## Phase 54 — Term data from the registrar's documents
- **Why.** Migration 018 had been typed from the same two PDFs and did not match them: 44 class times, 8 exam dates and one "exam" that the faculty arranges itself were wrong, 5 rows were missing, and almost no class had a room.
- **Importer.** `scripts/import-ru-term.mjs` reads the PDFs with pdfjs (already a dependency), groups the positioned text into lines, and splits each line into columns by x position (code, name, LEC./LAB./SEC., day and time, room, lecturer, exam). Continuation lines belong to the course above; a centred `XXX : NAME` line is a subject heading. It checks the weekday printed beside each exam date against the calendar, and refuses to write if its count differs from the total printed on the last page, if the two documents list different courses, or if they disagree on any exam or credit.
- **`term_offerings`.** One row per course per term, for every course the university offers (2,762 in 2/69), with no foreign key to `courses`: it is the official record, not the app's catalogue. `sessions` is JSON (`kind`, the printed `text`, `weekday`, `start`, `end`, `room`); "M-F" becomes five sessions; "ไม่มีบรรยาย" and "CONTACT INSTRUCTOR" stay as text with no weekday. `exam_date` and `exam_slot` are set together or not at all; otherwise `exam_note` holds what was printed.
- **Derived tables.** `rebuildTermSchedule(db, term)` replaces the term's `class_sessions` and `exams` with what the record says for courses that are in `courses`. Migration 032 runs the same statements; a test runs the migration's text again and expects no change. `class_sessions.kind` carries LEC./LAB./SEC. when printed (not shown yet; no catalogue course has more than one session this term).
- **API.** `GET /term-courses` options = courses of the student's program that are in the record for the term (plus anything with a class or exam, for terms without a record), each with `note`. `GET /exams` adds `chosen` and `facultyArranged`, and returns clashes only when the student has chosen courses.
- **Screens.** `Schedule` asks `/term-courses` and, with nothing chosen, shows the "choose your courses" card above the week and exam views (the same card as on Today), or a link to change them. `Exams` shows the faculty-arranged list. `App` ignores a navigation event for a screen that does not exist.
- **Checked** by comparing every class and exam in a migrated database with an independent parse of the PDFs (0 differences), and in the running app as a new Accounting student before and after choosing three courses.

## Phase 55 — The majors from the official curriculum
- **Source.** The Business Administration chapter of the 2569 admission guide. Pages 2 to 11 are each major's plan by semester; page 12 names the majors and the degree totals; pages 13 to 47 list, major by major and section by section, every course with its code, Thai name, English name and credits; the rest is transfer rules.
- **Importer.** `scripts/import-ru-curriculum.mjs` knows which pages hold which major (`PROGRAMS`, with words each first page must carry, so another edition is refused). It walks the lines of those pages: a line whose first piece is a course code is a course; a line that states credits ("… 42 หน่วยกิต") and carries a section's words changes the section; a line starting in the name column under a course continues its name; everything after the free-electives heading is ignored until another section heading.
- **Sections to categories.** General education → `GE`; "แกนธุรกิจ" and Hospitality's "วิชาพื้นฐานวิชาชีพ" → `CORE`; "เอกบังคับ", "วิชาเฉพาะบังคับ" and the practicum → `MAJOR_REQ`; "เอกเลือก", "วิชาเฉพาะเลือก" and its groups → `MAJOR_ELEC`. Free electives are any course of the university, so none is listed.
- **Thai text.** The PDF stores tone marks and some vowels as private-use characters; a fixed table gives each its real character, and a name with an unknown one stops the import.
- **Checks before writing** are listed in the script's header and in the migration's. One printing slip is handled and reported: ECO1122's credits are missing from one major's list and are taken from the others'.
- **Migration 033** upserts the courses (existing names are kept; only an empty name is filled), upserts the ten programs, replaces `program_credit_requirements` and `program_courses`, deletes nameless courses that are in no major and referred to by nothing (the list of referring tables is checked by a test), and rebuilds every recorded term's classes and exams.
- **Checked** on a copy of the development database with real test accounts (no foreign-key problems, no plan item left pointing nowhere), and in the running app: onboarding offers the ten majors with their totals; a new Tourism student sees 65 courses offered this term, including ones that were missing before, and none of the invented codes.

## Phase 56 — Nothing until the student chooses their courses
- `myCoursesFilter` returns ` AND 0` when the student has no course in `plan_items` for the term. Everything built on it (week, calendar, Today, exams, faculty-arranged exams, mock exams, study plan) is therefore empty until they choose. `programFilter` is now used only for what the picker offers and for lecture links.
- `ChooseCoursesCard` owns the whole "choose your courses" flow: it fetches `/term-courses`, renders nothing when there is nothing to choose from, opens `TermCoursesPicker`, and calls `onChanged` when it closes so the screen reloads. Auto-opening is decided there too: after onboarding (a sessionStorage flag set by `App`), or once per term per device (a localStorage key holding the term).
- The screens distinguish "not chosen" from "nothing scheduled" with the `chosen` flag in the week and exam responses.

## Phase 57 — The trail planner
- **Engine (`server/src/trail.ts`).** No database. `buildTrail(input)` turns the curriculum into *units* still to do: a required course; a *choice* (one general-education group, or one elective place, with the courses that would fill it); a *free* elective. Units are ranked by the faculty's plan (`plan_year * 10 + plan_sem`; an elective place takes its position from `program_plan_slots`). `fill(cap, strategy)` walks the terms after the current one and puts units in while credits remain. A course needs a record of having run in that kind of term; a course in no past list is assumed to run in regular terms and is flagged. Two strategies are tried and the one that finishes sooner is kept: the faculty's order, and "hardest to place first" (which keeps a summer for the courses that do run in summer).
- **Verdict.** `earliestTerm` is the finish at the full limit. If that meets the target, the plan shown is the first cap from 9 upward (in threes) that still meets it; otherwise the full-limit plan is shown with `achievable: false`.
- **Limits of what it knows.** Offering history is seven terms: three first terms, two second terms, two summers. "Ran in 2 of 2" is weak evidence and the screen says how many terms the record covers. Hospitality's two kinds of elective are told apart by the label of the place in the faculty's plan ("… in Foreign Language") and the course's English name.
- **Importers.** `scripts/lib/mr30.mjs` now holds the ม.ร.30 reader shared by the term importer and `import-ru-history.mjs` (`readOffered`: codes, the term from the title, the printed total). The curriculum importer reads the semester plans in two columns, finding the divide from where the right column's codes start on each page.
- **Student data.** The goal is three columns on `user_profiles`. Passed courses are their own table because `enrollments` is keyed by course and term only (one student per course and term) and needs the course to be in the student's plan first; `passedCourses()` unions both.

## Phase 58 — Campus map
- **Drawing.** `trace.cjs` scales the university's map down, assigns each pixel to the nearest of a small palette of the map's flat colours, labels connected regions, closes each region (grow then shrink by 7 pixels, which removes the notches lettering leaves), traces its outer edge and simplifies it. `build.cjs` turns the numbered shapes into buildings, lawns, ponds, roads and the campus ground using a hand-kept table, and writes the SVG with classes instead of colours.
- **Theming.** Colours are custom properties with fallbacks (`var(--map-building, #dedaf8)`), so the file also looks right on its own. `maps.css` sets them from the app's tokens with `color-mix`. A selected building takes the accent with white lettering, like other selected things in the app.
- **Screen.** `CampusMap.tsx` imports both SVGs as text and injects the chosen one. Selection and "has a class here" are classes toggled on the injected nodes in an effect. `placeOf(room)` finds the first building code in a room string that exists on either map.

## Phase 59 — The trail chooses your courses
- **One plan, two views.** `loadTrailInput(db, user, { ignoreChosen })` builds the engine's input. With nothing chosen for the current term (or `ignoreChosen`), `firstTerm` is the current term and `published` carries that term's own list from `term_offerings` (codes in the major, and each exam's "date period"). In the published term `fill()` takes only listed courses and skips a course whose exam period is already taken in that term; later terms still go by offering history. `suggestedCourses()` is the first term of that plan when it is the current term.
- **Picker.** `TermCoursesPicker` fetches `/api/term-courses` and `/api/trail/suggested` together. Suggestions that are among the options become the first group and are removed from the category groups below; they are the initial selection only when the server has no choice saved. Opening the trail from the picker dispatches the `studyos:navigate` event directly, because `destinations.tsx` imports this file.
- **New-term check.** `unsettled()` = courses in `plan_items` of an EARLIER term that are not in `passed_courses` or a passed enrollment. `termCheck()` reports them unless `user_profiles.term_reviewed` already equals the current term; `answerTermCheck()` records only codes that were asked about and stamps the term. `ChooseCoursesCard.load()` asks this first and renders the dialog instead of the card; when answered it loads again, and the usual once-per-term auto-open of the picker follows (the `studyos.coursesPrompted` key is per term).
- **Rolling the term.** `import-ru-term.mjs --make-current` appends the `plan_terms` row and the `current_term_id` update to the generated migration, so the new term's data and the switch land together.

## Phase 60 — Walking directions to class
- **Positions.** `scripts/maps/locate.cjs` computes each drawn building's centre from the SVG, matches it to an OpenStreetMap building (by name, or by the hand-kept `IDENTIFIED` table with its own check), and writes `places.ts`: `CODES` (every drawn building), `PLACES` (those with a position) and `GROUND` (per campus: a least-squares affine from metres east/north of a reference point to drawing units, the metres per unit, the viewBox, and `accuracy` = the leave-one-out error 9 buildings in 10 stay under, rounded up to 5 m). It refuses to write if a match is ambiguous, a point is more than 25 m from its building, or the fit is worse than expected.
- **Room to place.** `placeOf(room)` tries, for each run of capitals in the room: the letters with a digit stuck to them, the letters alone, then the letters with the first digit of the number that follows; Bang Na's buildings are tried first. `positionOfRoom` is `placeOf` + `PLACES`.
- **Directions.** A plain link: `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lon>&travelmode=walking`, opened in a new tab. Google Maps fills in "your location" itself. Google labels a bare coordinate with the nearest address it knows, so the destination's name on its screen may not be the building's.
- **Where am I.** `navigator.geolocation.watchPosition` starts on the button and is cleared when the screen closes. `onDrawing()` maps the fix to the drawing; the effect appends a `<g class="me">` (disc + dot) to the injected SVG and removes it when she is off the drawing. Nothing about her position is stored or sent.

## Phase 61 — The Google map inside the app
- **Key.** `env.googleMapsEmbedKey` (`GOOGLE_MAPS_EMBED_KEY`). `GET /api/maps/config` returns `{ embedKey }` or null; the client asks once (`mapsEmbedKey()`, a cached promise that is dropped if the request fails).
- **Button and sheet.** `DirectionsButton` renders an `<a href={directionsUrl(to)} target="_blank">`. Its click handler does nothing without a key or with a modifier key; otherwise it prevents the navigation and mounts `DirectionsSheet` (portal, `role="dialog"`, Escape and backdrop close). The sheet calls `getCurrentPosition` once (12 s limit), rounds the fix to five decimal places (about a metre), and renders one iframe: `embedUrl(key, to, from, lang)` → `…/maps/embed/v1/directions?key&origin&destination&mode=walking&language&region=TH`, or `…/place?key&q&zoom=18…` when there is no fix.
- **What cannot be styled.** The embed's parameters are the map type, zoom, centre, language and region. The sheet round it uses the app's tokens; the map itself is Google's.

## Phase 62 — Five sections instead of "More"
- **Data.** `sections.ts` holds page ids and the five sections with no imports, so the test can check that every page is in exactly one section. `destinations.tsx` maps each id to its screen, icon, label and `narrow` flag.
- **Shell.** `Shell` keeps `tab` (a page id, or `"settings"`) and `last` (the page each section was left on). `open()` is still the one way to change page: it asks first when the current screen holds work that would be lost. `openSection()` picks `last[section]` or the section's first page.
- **Three frames.** Phone and rail draw the five sections as the menu and the current section's pages as a `role="tablist"` above the screen. The sidebar draws each section as a labelled group of page rows and no tablist. Settings is a button with `aria-current` in all three.

## Phase 63 — One plan, one record of results, one progress page
- **results.ts.** `courseResults()` is `enrollments` rows with status PASSED or FAILED, plus `passed_courses` rows for courses not already passed in a term (term `null`). `setResult(user, course, status | null, grade?, term?)` writes one term's result: the term given, else the latest term the course is in `plan_items`, else no term (then only PASSED can be kept). It always removes the course's `passed_courses` row first, keeps the existing grade when `grade` is undefined, and never touches another term's row. `setPassedList()` diffs against `passedCourses()`: an unticked course loses its PASSED rows in every term.
- **Grades.** `gradesFor()` builds the page: terms that have `plan_items` (each item's status is that term's result, or PASSED if the course was passed before the app), `before` (no-term passes not in any term), `blocked` (a prerequisite not passed, where prerequisites are recorded), the average and the scale. `POST /api/enrollments` takes `term_id` so the row in the card that was changed is the one written.
- **Trail.** `passedCreditsByCategory()` sums passed credits by `program_courses.category` for the student's program; a course outside it counts as FREE. `/api/trail` caps each at the requirement.
- **Progress.** One component fetches `/api/analytics`, `/api/weakness` and the 30-day history together; mastery per course comes from the weakness data, looked up by course code.

## Phase 64 — The iOS app, a first shell
- **What it is.** `native/` is a Capacitor 8 project (not a workspace). `capacitor.config.json` sets `server.url` to the web app's address, so the web view loads the live site; the session cookie is first-party and nothing in the client or server changes. Full notes: `docs/IOS_APP.md`.
- **Navigation.** Capacitor allows a navigation whose address starts with `server.url`; any other top-level navigation or new window is handed to iOS (Safari, or the Maps app for a Google Maps link). Frames inside a page (the embedded Google map) load in place.
- **When the site cannot be reached.** `server.errorPath` shows `native/www/index.html` from inside the app. It reads the site's address from `WEBVIEW_SERVER_URL`, which the shell sets, with a copy in the page as a fallback (kept equal to the config by `brand.test.ts`); it retries on the button and on the `online` event.
- **Telling the web app.** Capacitor injects `window.Capacitor` before the page's scripts on every page it shows. `inNativeApp()` reads it. A web view has no service worker (so no offline cache and no web push) unless the app declares app-bound domains, which is not done.
- **Signing and upload.** Automatic signing with the team in the project. `testflight.sh` archives with the build number set to the UTC time, then exports with `destination: upload` and `testFlightInternalTestingOnly`. `run-on-mac.sh` builds for "My Mac (Designed for iPad)" and opens the app inside the wrapper bundle a Mac needs for an iOS app.

## Phase 65 — Google sign-in inside the iOS app
- **Why not the browser flow.** Google blocks its sign-in page in an embedded web view, and Capacitor hands a top-level navigation to another site to Safari, where the callback would set Safari's cookie, not the app's.
- **The sheet.** `AppSignIn.swift` holds `MainViewController` (Capacitor's view controller plus `registerPluginInstance`) and `AppSignInPlugin`, exported to every page as `Capacitor.Plugins.AppSignIn` (Capacitor injects local plugins as user scripts, so the web app needs no Capacitor package). `start({ url })` runs an `ASWebAuthenticationSession` with the bundle identifier as callback scheme and resolves with the address it returned to. `isOwnSite` limits `url` to https under `server.url` (same host and port, no user info, no `..`).
- **The hand-off.** `client/src/native.ts` `googleSignInInApp()` makes a 32-byte verifier, sends its base64url SHA-256 as `?app=`, and redeems the returned code with the verifier. Server: `/auth/google` passes `app.<challenge>` as the OAuth `state` (passport-oauth2 sends a string state through unchanged); the callback reads it with `challengeFromState`, and for the app issues a code (`createHandoffs().issue`) and redirects to `appReturnUrl(env.iosAppScheme, …)` without `req.logIn`; `/auth/app/redeem` calls `req.logIn` for the web view. `createHandoffs` keeps `sha256(code) → { userId, challenge, expires }` in a `Map` (2 minutes, at most 2,000, oldest dropped), deletes on first lookup, and compares challenges in constant time.
- **Why the verifier.** A custom URL scheme can be claimed by another app. The system sheet delivers its callback only to the app that opened it, and the verifier means a code seen anywhere else is still useless.
- **The login page.** In a browser: the link, as before. In the app with the plugin: a button that runs the flow (`busy` while the sheet is open; cancelling shows nothing; any failure shows `auth.googleFailed`). In the app without the plugin: `auth.appTooOld`.

## The Android app (2026-12-02)
- **What it is.** `native/android` is the Capacitor Android project beside `native/ios`: the same `capacitor.config.json` (application id `com.patrick.termtrail`, `server.url`), the same `native/www` "cannot connect" page, one `MainActivity` plus three plugins in Java (`native/android/app/src/main/java/com/patrick/termtrail/`). Built with JDK 21 and SDK 36 (target 36, minimum 24). Full notes, decisions and publishing: `docs/ANDROID_APP.md`.
- **Telling the two apps apart.** `nativePlatform()` in `client/src/native.ts` answers `"ios"`, `"android"` or null (Capacitor's `getPlatform()`; an app that does not say is the iPhone app); `inNativeApp()` is `nativePlatform() !== null`. It reads `globalThis`, so `server/test/nativePlatform.test.ts` can run it. Used only where the apps differ: the busy-times wording and permission path (`CalendarLinks.tsx`), the feed's "Add to iPhone Calendar" button (hidden on Android: nothing answers `webcal://` there), the advice for notifications when closed (`rem.push.native-android`: Chrome instead of Safari). A plugin's presence still decides a feature (`AppSignIn`, `AppCalendar`, `AppDictation`, `AppInk`), as before.
- **Plugins.** `AppSignInPlugin` (Google sign-in in a Custom Tab, `androidx.browser`): the same `start({ url }) → { url }` contract and the same two limits as `AppSignIn.swift`; the own-site check parses with `java.net.URI` (strict) and refuses `@` and `\`, because `android.net.Uri` reads `https://evil\@termtrail.com/` as termtrail.com; the return is an intent filter for `<applicationId>://signin` on the `singleTask` activity (`handleOnNewIntent`), accepted only while a sign-in is waiting; returning to the app without it (`handleOnResume` after `handleOnPause`) is CANCELLED. The server needs nothing new: `IOS_APP_SCHEME`'s default is both apps' identifier. `AppCalendarPlugin`: `CalendarContract.Instances` with `READ_CALENDAR`; skips Google's Birthdays and a calendar whose name starts with the app's name (Android has no event URL to recognise her own feed by); leaves out free, cancelled and declined events; all-day events are stored as UTC midnights and are moved to the phone's own days. `AppDictationPlugin`: Android's `SpeechRecognizer` (one utterance, partial results, `RECORD_AUDIO`), registered only when `SpeechRecognizer.isRecognitionAvailable`, so the Speak button hides itself elsewhere. No `AppInk`: the web pad.
- **What `MainActivity` adds to Capacitor.** The splash (`core-splashscreen`, the launcher drawing on the indigo tile); Back = the web view's history, else `moveTaskToBack`; a `DownloadListener` that refuses every download with a toast (since 2026-12-02, decision 4(m): the site's own files are saved by the `AppDownload` plugin from a one-time address with no cookie, below); third-party cookies turned off again right after `super.onCreate` (Capacitor's `CapacitorCordovaCookieManager` turns them on while building the bridge; decision 4(g)); the camera's copies of note photos in the app's Pictures folder deleted at a fresh start once a day old (`CameraCopies`); a default-network callback that calls `WebView.setNetworkAvailable` (Android's web view does not track the connection itself: without it `navigator.onLine` stays true offline, the offline page never retries by itself and the web app never shows it is offline). Plain http only in a debug build made with `--server http://…` (`usesCleartextTraffic` manifest placeholder from `-PlocalServer`).
- **Saving the site's files without her session (decision 4(m)).** `server/src/downloadLinks.ts`: `POST /api/downloads { kind }` (signed in, behind the notice gate) answers `{ path: "/api/dl/<token>", name }`; `GET /api/dl/:token` is public (before sign-in, like `/cal/`), spends the token on the first GET whatever the answer (HEAD only peeks), expires it after two minutes, re-checks that the account exists and builds the file from her data at that moment (so Reset and Delete need no hook), and answers with no cookie, no ETag, `no-store` and `no-referrer`. Tokens are 32 random bytes kept in memory as SHA-256 (at most 5 per account, 2,000 in all), never logged. `DOWNLOADS` lists every kind (today only `studyplan.ics`, built by `studyPlanIcs`, the same bytes as `GET /api/studyplan/ics`). Client: `client/src/appDownload.ts` (`downloadMode`: link / app / update; `saveInApp` refuses anything but `/api/dl/<43 characters>`) and `ServerFileLink` in `components/ServerFile.tsx`, the only place that links to a server file for download. Android: `AppDownloadPlugin.save({ url, name })` accepts only `<server.url>api/dl/<token>` (`java.net.URI`; plain http only for a debug build on the phone's own localhost) and a plain `.ics` name, and enqueues a `DownloadManager.Request` with no header at all. The web view must never fetch a one-time address (it requests a download's address before the listener runs, which would spend it).
- **Web view metrics.** `android.webkit.WebView.MetricsOptOut` in the manifest; `native/scripts/check-android-manifest.mjs` fails a build whose merged manifest lacks it, allows backup, or (release) allows plain http. Safe Browsing stays on (Android's default).
- **Differences from the iOS web view.** Android runs the site's service worker, so after one visit the app opens offline with the cached app (the "cannot connect" page shows only when nothing is cached or the site answers with an error); the web view has no Notification or Push API either. Capacitor serves only the error page itself from inside the app, not files beside it, so its icon is a data URI written into the page by `make-icons.mjs`. Edge to edge: Capacitor's `SystemBars` lets the page draw under the bars with `env(safe-area-inset-*)` on WebView 140+, and pads the view on older ones.
- **Icons.** `make-icons.mjs` writes `drawable/ic_launcher_foreground.xml` (the full mark) and `ic_launcher_monochrome.xml` (the solid one) as vector drawables converted from the SVG paths (groups' `rotate()` become `android:rotation` with a pivot), the PNG icons for Android 7, and `native/android/store/play-icon-512.png`; `brand.test.ts` checks the paths and the name in `values/strings.xml` (kept by `rename-app.mjs`).
- **Builds.** `native/scripts/android-debug.sh` (unit tests in `PluginRulesTest.java`, debug APK; `--run` makes and boots the emulator "Termtrail" and installs; `--server <url>` shows a local copy, with `adb reverse` for localhost). `android-release.sh` signs an AAB with the owner's upload key from outside the repository (keychain item `termtrail-android-upload`, or asked for), versionCode = UTC `yyDDDHHmm`; it uploads nothing.

## Phase 66 — The site moves to termtrail.com
- **Old addresses.** `parseOldAddresses(MOVED_FROM)` gives `{ host, path }` pairs. `movedTo()` matches a request by host (port ignored, case ignored) and, for a sub-path, by `path` or `path/…`; the target is `APP_URL` + the rest of the path + the query. A target that would itself match the same old address is skipped, so a mistaken list cannot loop.
- **Where it sits.** `index.ts` builds an outer Express app when `BASE_PATH` or `MOVED_FROM` is set: the redirect first, then the real app mounted at `BASE_PATH || "/"`. `req.hostname` is the visitor's host because the outer app trusts the proxy in production and the tunnel passes the Host header through.
- **What an address owns.** The session cookie, push subscriptions, the service worker and an installed Home Screen copy are all per origin, so none of them follow a move. The database does not care.
- **The iOS app.** `server.url` decides what stays inside the app; a redirect to another host is a top-level navigation elsewhere and is handed to Safari. So an address change needs a new build, not just a redirect.
- **The worker and `/api/`.** Workbox's `navigateFallback` answers a navigation with the cached `index.html`. With no denylist that includes navigations to the server's own addresses: the Google sign-in start and return, a calendar export, an uploaded file. `navigateFallbackDenylist: [/\/api\//]` sends those to the network. The pattern is tested against the path and query, so it works at the top of a site and under a sub-path. `registerType: "autoUpdate"` means a browser that has the old worker takes the new one on its next load and reloads once.

## Phase 67 — The front page
- **Where it is.** `App.tsx` shows `Login` to anyone signed out, so the front page is `screens/Login.tsx` (the first screen) plus `components/Landing.tsx` (everything below). Inside the iPhone app the App Store parts are hidden (`inNativeApp()`).
- **The trail.** `components/Trail.tsx` `TrailPath` is an absolutely positioned SVG over the whole page wrapper (z-index 1), measured in a `useEffect` (the wrapper's ref is attached only after children's layout effects) and again on `ResizeObserver`, window resize and `document.fonts.ready`. The mountain is drawn on a 1440 × 420 grid with the summit at (720, 20) and placed so the summit is 28 px under the sign-in column and the foot at the bottom of the first screen, stretched to reach both page edges. The trail is a Catmull-Rom spline (`smoothPath`) through: the base of the amber cap, the switchbacks, then for each `data-trail-stop` the marker and two points out to the side of its row, and last the trailhead. Content above it is `relative z-[2]` (the first screen's content is `z-10`).
- **Screenshots.** `scripts/landing-shots.mjs` drives a throwaway headless Chrome over CDP at 390 × 844, device scale 2, dark theme; it signs in with the dev login as a made-up student, sets them up once (onboarding, the trail's courses, a study plan, the trail aimed at its earliest possible term, two to-dos in the language being shot) and writes WebP files with sharp. It refuses any origin that is not localhost.
- **The city round the mountain (2026-11-19).** `TrailPath` lazy-imports `client/src/landing/futureScene.js` and calls `drawScene(api)` with the page as measured (width, the first screen's foot, the mountain's grid-to-pixel functions, the sign-in column's box and the phone mockup's). It returns SVG strings for five depths (`sky`, `far`, `mid`, `near`, `top`) and one stylesheet; `SceneLayer` puts them between the ridges. It is drawn again only when the measured layout changes (`sceneKey`). An IntersectionObserver on the first screen adds `fv-resting` (index.css: `animation: none`) while it is off screen; `TrailPath` keeps a clock of how long the scene has moved and sets every `fv-` animation to it after a redraw or a wake. All classes, ids and keyframes are `fv-`; only transform and opacity animate; no DOM access, randomness, text or filters in the drawing code.
- **The friends along the trail.** `client/src/landing/trailFriends.js` exports `FRIENDS = { css, list: [{ id, w, h: 100, svg }] }` (twelve ids, everything `tf-`). `components/TrailFriend.tsx` loads it once, adds its stylesheet to the head, and draws one friend as an inline SVG kept at its final size while loading (`WIDTHS` must match each drawing's `w`). Class `tf-met` (most of it on screen, once) plays the hop and starts the idle loops; `tf-away` (off screen) takes the idle loops away. `Milestone` in `Landing.tsx` stands a friend beside each trail marker.
- **Day and night (2026-11-27).** `client/src/landing/sceneTime.ts` decides which light the first screen wears from the theme setting (`sceneTimeFor`): light = day, dark = night, system = the visitor's clock (day 06:00–17:59, re-read every minute and on returning to the tab). `Login.tsx` passes the front page's own name and order to `ThemeToggle` (`label`, `next`: the first press always changes the city), fades a day-sky layer (`DAY_LOOK.sky`) over the night gradient, draws its quieter text stronger by day (`soft()`), and passes `day` to `TrailPath`, which repaints the scene in a layout effect with `{ day, ridgeFills }` and colours the two farther ridges from `DAY_LOOK.ridges` (the trail walks on a darker band by day). The scene file owns the day's look (`drawScene.DAY`); `sceneTime.ts` repeats it so the first paint needs no scene code. `server/test/landingScene.test.ts` checks the two are equal, that the scene's inner copy of the sky matches, that the night's output is unchanged (a SHA-256 over seven sizes), and that both lights are well formed (prefixes, only transform/opacity in keyframes, no SMIL, transitions or filters, day patches in the day fills, element budgets).
- **น้องเทอม (Termie), the trail guide (2026-11-27).** The owner's character kit is `docs/brand/nong-term/` (CHARACTER.md, sheet, SVG poses). `client/src/landing/nongTerm.ts` imports four of the kit's SVGs raw (`?raw`), turns their ids into `nt-` classes and their screen gradient into a placeholder, and carries her idle CSS (breathe, blink; off when `nt-away` or reduced motion). `components/NongTerm.tsx` lazy-loads it (only the front page needs her), gives each copy its own gradient id (`useId`) and watches visibility. `Landing.tsx` places her, out of the row's layout (absolute) so the trail's measurements do not change, beside the phone of four features (`SHOWN[].presenter`), and at the trailhead (`data-guide-intro`), where she introduces herself in a `SpeechBubble`; on the first screen `TermieCallout` (bottom-right corner of the hero, a button) asks to be clicked and `scrollToGuide` in `Login.tsx` glides down to the introduction.
- **Sign-ups closed (2026-12-02).** `SIGNUPS_CLOSED` / `BETA_OPENS` in `env.ts`; `signupState()` feeds `/api/auth/config`; every sign-in path goes through `accountForSignIn(db, profile, allowNew)` in `auth.ts`, which returns null (and writes nothing) for an address with no account when sign-ups are closed; the Google callback tells the page why (`?signin=closed`, or `error=signups_closed` to the iOS app). `Login.tsx` hides the create-account step, shows the opening date and the refusal; `LandingMore`'s trailhead button says Sign in.

## Phase 68 — This term on the trail
- **Data.** `thisTermCourses(db, user)` = `termCourses(this term)` ∪ `suggestedCourses().codes` (the plan with `ignoreChosen`), joined to `courses` and the student's `program_courses` for credits and category, sorted by code. Sent as `thisTerm` with GET /api/trail.
- **Ticking.** The card keeps `ticked` (optimistic) and `dropped` (rows unticked this visit). A tick PUTs the full set to /api/term-courses, fires `REMINDERS_CHANGED` (Today, timetable and exams reload) and reloads the trail. `loadTrailInput` then counts the ticked courses as done and starts the plan next term, so the later terms re-plan. With nothing ticked the plan's first term is this term: its card is not repeated below, and its elective places are listed in the This term card.
- **Labels.** `plannedFor(code)` finds the later term holding an unticked course, for "Not registered · moved to <term>".

## Phase 69 — Summer terms, the real credit limits, a goal that always shows its effect
- **One answer.** `trailPayload(db, user)` builds everything the trail screen shows (goal, plan, this term, `otherSummers`, `lastSummer`, categories). GET /api/trail sends it; PUT /api/trail/goal saves and sends it too (`{ ok: true, ...payload }`). The screen keeps `pendingGoal` (the change shown on the controls at once), `saving` (dims the verdict and plan, "Re-planning…", `aria-busy`) and `goalFailed` (said in the goal card), and sets its data from the PUT's answer. Requests for the plan are numbered (`latest`); only the newest answer is applied, `inflight` holds the newest and a save awaits it (`settled()`) before unlocking; `load(true)` reports a failure inside the card instead of the full-screen error. A failed PUT re-reads the plan (it may have been saved). `busy` (a goal save or a tick) disables the goal controls, the ticks, Edit courses and the passed list.
- **No stored answers.** `index.ts` sets `Cache-Control: no-store` on everything under /api before auth; `getJSON` fetches with `cache: "no-store"`. The worker's NetworkFirst copy of /api/today and /api/flashcards/due is unaffected: it is shown when the network fails OR takes more than 5 seconds, and is hers only (see "สำเนาออฟไลน์" below).
- **Limits.** `CREDIT_LIMITS = { regular: 22, summer: 9, regularMin: 9 }` (regulation B.E. 2560, cl. 13.4). The goal schema takes 9–22, a multiple of 3 or exactly 22; `trailGoal` reads a stored ceiling of 22 or more as 22 and anything else as the multiple of 3 below it, at least 9; a stored target not after the current term reads as the default. The pacing loop (9, 12 … 21) falls back to the full limit, so 22 is reachable.
- **Summers switched the other way.** `otherSummers(input)` reruns `buildTrail` with `summers` flipped (and, when the plan starts next term, `firstTerm` re-worked: the summer straight after this term when summers are on) and returns its `achievable` and `earliestTerm`.
- **Past summers.** `term_offerings` rows for S/67 and S/68 (migration 039, `scripts/import-ru-past-term.mjs`). Every reader of `term_offerings` filters by term, so they never reach a timetable. `lastSummer(db, codes, now)` picks each course's latest summer not after now and groups its sessions back into printed lines (`days` 1–7, start, end, room, kind; `text` when no day was printed), with the exam date and period or the registrar's note.
- **The reader.** `scripts/lib/mr30.mjs`: `DAY_GROUPS` (MWF, TTS) in `sessionsOf`; the page header is everything above that page's first column-header row (except department headings), found per page; `offeringRow` and `q` shared by both importers.

## Phase 70 — e-Testing 2/2569 on the calendar, with early reminders
- **Data.** `etesting_schedule` (019) gains `registration_opens`, `registration_closes`, `central_closed` (JSON ranges), `regional_dates` (JSON list), `announced`, `source` (040). The 2/69 row is updated only if its four dates still match the announcement.
- **Calendar.** For a Ramkhamhaeng student, `/api/calendar` takes every `etesting_schedule` row whose registration or exam window overlaps the month and pushes an `etesting` entry for each registration day (the first carries `start_time` = the opening) and for each central testing day not inside a `central_closed` range (description 09:00–17:30 Mon–Fri, 09:00–20:30 Sat–Sun). `EventRow` and `TimeGrid` show `name_en` in English for entries with no course.
- **Reminders.** `universityReminders(db)` derives, per schedule row, three `{ key, date, time, title{th,en}, note{th,en} }` (week before at 09:00, opening, last day at 09:00). `syncUniversityReminders(db, user, lang, now)` (RU students only, one transaction) inserts each not-yet-given one whose day is not past in Bangkok, recording `reminder_sources(user, key, reminder_id, lang, title, note, date, time)`. A recorded one is never inserted again (deleted = gone for good). If the reminder still has exactly the recorded title, note, date and time it is rewritten to the current wording, language, date and time (a moved one loses its `reminder_pushes` rows so it is announced again); past days are never touched; if she edited it and the university's date moved, a new reminder is added and the record points to it. `readingLanguage()` = `user_profiles.ui_lang` (set by the route), else the newest subscription's `lang`. `sendDuePushes` computes `universityReminders()` once per round and wraps each student's sync in try/catch. Callers: `POST /api/reminders/university` (App shell, on start and language change; fires `REMINDERS_CHANGED` if anything changed) and `sendDuePushes` (each subscribed student, newest device's language) before working out what is due.

## Phase 71 — The term preview, e-Testing bookings, the university's links
- **Sums.** `client/src/termFit.ts` (pure): `meetings()` reads "1 08:30-11:00;3 13:00-15:00"; `weekFit(courses, dates, commitmentsOn)` puts classes on each date, lists overlaps class×class (different courses) and class×commitment (commitments with an end time only), counts class days and hours; `examFit(courses, finals)` lays out every day of the fortnight with periods A/B, clashes (≥2 in a period), exam days, weekday exam days, two-in-a-day, faculty-set, no final, e-Testing-able. `weekOf`/`weekdayOf` are Monday-first.
- **Data.** `server/src/termExams.ts`: `courseExams(db, term, codes)` (term_offerings + etesting_courses), `termExamWindows(db, term)` (`term_start` from plan_terms, finals min/max of term_offerings dates, the etesting_schedule row with `central_closed` parsed), `etestingBefore(db, codes, now)`. `/api/term-courses` options carry `exam_*`, `etesting`, `etesting_essay`, and the response `windows`. The trail payload carries `examWindows`, `etestingBefore`, and `thisTerm.courses[].classes` + exam fields (a bound `?` for the term in the class subquery). `GET /api/commitments?from&to` (≤ 31 days) returns her timed, non-to-do occurrences per date.
- **Screens.** `TermPreview` (portal dialog, z-60 over the picker's z-50; tabs Week/Exams; week arrows; a picked day shows the day grid) and `FitSummary` (one line; fetches the week's commitments). `TermCoursesPicker` shows them from `picked`; Trail shows them from registered courses, or the suggestions before any are registered, and passes `canBook` when registered.
- **Bookings.** `etesting_bookings(user, term, course) → centre, date, period` (041). `testingDays(schedule, centre)`, `periodsOn(date)`, `checkBooking()` → `NOT_REGISTERED | NOT_ON_LIST | NO_SCHEDULE | NOT_A_TESTING_DAY | NO_SUCH_PERIOD | PERIOD_TAKEN`. `/api/calendar` adds `etbooked` entries (period hours) for RU students; `Calendar.tsx` draws `etbooked` solid and `etesting` at 45% opacity, with its own legend label. `scripts/import-ru-curriculum.mjs` REFERRING includes `etesting_bookings`.
- **Links.** `client/src/ruLinks.ts` `RU_LINKS`; `RuLink` (in TermPreview.tsx) opens them outside the app.

## Phase 72 — Calendar linking: a subscribe feed and busy times
- **Feed.** `buildFeed(db, user, now)` writes VCALENDAR with a fixed +07:00 VTIMEZONE; classes from `class_sessions` (first weekday on/after `plan_terms.start_date`, `RRULE:FREQ=WEEKLY;BYDAY=..;UNTIL=<day before finals>T165959Z`), finals from `courseExams` + `EXAM_PERIODS`, e-Testing registration as an all-day TRANSP:TRANSPARENT event, bookings joined to `plan_items`. `fold()` folds at 75 octets by whole characters. Routes: GET/POST/DELETE `/api/calendar-feed` (POST makes or replaces the token), public `GET /cal/:token.ics` (`serveFeed`, `Cache-Control: private, max-age=900`).
- **Busy times.** `busyTimes.ts`: `availableSource()` (plugin present → iphone; Google client configured → google), `chosenSource()`/`connect()`/`disconnect()` (localStorage `studyos.busy`, event `studyos:busy-changed`), `prepareGoogle()` (loads GIS, makes the token client before any tap), `busyBetween(fromDate, toDate)` → `{ source, blocks } | { needsTap } | { error } | null`. Google: POST `https://www.googleapis.com/calendar/v3/freeBusy` with `items: [{ id: "primary" }]`. iPhone: `Capacitor.Plugins.AppCalendar.status|request|busy`.
- **Use.** `termFit.blocksByDay(blocks, dates)` and `finalsInBusyTime(examFit, busyOn)`; `TermPreview.useBusy(dates)` merges busy blocks as commitments (`kind: "busy"`), fetched for the shown week and for the finals fortnight; `BusyNote` shows the hint / refresh / cannot-read line.


## Phase 73 — North-star fixes: honest plans for a working student
- **Her exams in one place.** `server/src/myExams.ts` `myExams(db, user, term?, today?)`: for each course in `plan_items` this term, the printed final (`exams`), `facultySet` (term_offerings has an exam note and no date), the date she entered (`my_exams`, migration 043, only where the registrar gives none), her e-Testing booking (`etesting_bookings`, period hours from `ETESTING_PERIODS`), her seat, and `next` = the earliest of those on or after `today` (a booking comes before its final). Used by the study plan, Today's next exam, Progress risk, the Exams page, `examReminders`, the calendar and the feed. Routes: GET `/api/my-exams`, PUT `/api/my-exams/:code` (`exam_date` only for a faculty-arranged exam → else 400 HAS_DATE; `seat`; 404 NOT_REGISTERED).
- **Study plan.** `dayCapacity(db, user, settings, from, to)`: weekday/weekend hours; 0 on `blocked_dates`; on a day where her own timed events (`occurrencesInRange`, kind `event`, with an end) add up to `LONG_DAY_HOURS` (6) the setting `workday_hours` (`sp_workday_hours`, default 1); all × 0.8. `generatePlan(db, user, done)` books each exam's last week first (−7…−3 review 30 + quiz ≤40, −2/−1 mock ≤ `MOCK_MINUTES` 150), earliest exam first, then reading round-robin to each course's deadline (exam − 8), all from the same per-day budget. Generate carries the old active plan's done tasks over (sort_order −1, done) and skips reading chunks / chapter quizzes already done (`doneKey`). `planFingerprint` (settings, courses' next exams, chapters, capacity) is stored in `settings_json.fingerprint`; GET `/api/studyplan` returns `plan.stale` when it differs, or when a planned exam has passed and another is ahead. Reschedule only moves a task to a day before its course's exam with room (`noTime` lists the rest).
- **No hidden target.** `studyTargets` = this week's planned minutes per course from the active plan (null without one); `studyToday` = today's tasks + overdue count, shown on Today (`StudyTodayCard`).
- **Starting goal.** `trailRoutes.ts`: `entryYearOf` (69, 2569, Thai digits, 2026 → "69"; stored normalised by PUT /api/profile); `storedGoal`; `startingTarget(input, entryGuess)`; `trailGoal` and `trailPayload` use it when she has set no target. `failEffect(db, user, failed)` is returned by POST `/trail/term-check` and drives `FailSheet` in `TermCourses.tsx`.
- **Reminders from her exams.** `examReminders(db, user, today)` in `universityReminders.ts` (keys `final:`, `etbooked:`, `own:`, `seat:`, `leave:` + term), merged into `syncUniversityReminders`; untouched reminders follow wording changes; personal ones no longer wanted (dropped course, removed booking) are deleted if untouched and still ahead.
- **Clashes.** `findExamClashes` compares periods when both have one, else hours (`ownExamRows`). The preview's `finalsInBusyTime` gets `ownBusy(commitments)` as well as calendar busy blocks.

### บทเรียนที่เตรียมไว้ล่วงหน้า

หน้าเรียนเปิดคลังบทเรียนได้โดยตรงที่ `?view=lectures` ตาราง `shared_lecture_transcripts` และ `shared_lecture_summaries` เก็บต้นฉบับหนึ่งชุดต่อวิดีโอ รหัสวิชาที่ใช้วิดีโอเดียวกันชี้ไปยังต้นฉบับเดียวกัน นักศึกษาทดลองอ่านได้ตามรายชื่อใน `SHARED_LECTURE_USERS` รายการบทเรียนแสดงวิชาที่เลือกเรียนในภาคนี้ก่อน วิชาของเธอที่รามฯ ยังไม่มีวิดีโอขึ้นบรรทัดบอกไว้ และวิชาอื่นพับอยู่ใต้ "วิชาอื่น" ยกเว้นบัญชีใน `OWN_COURSES_ONLY_USERS` ที่เห็นเฉพาะวิชาของตน ส่วนสรุปที่แก้เอง โน้ต และรูปของแต่ละคนผูกกับบัญชีตนเอง รายละเอียดการนำเข้าอยู่ใน `docs/LECTURE_TRANSCRIPTS_PLAN.md`

## Phase 78 — จดโน้ตประกอบสรุป

นักศึกษาขีดเส้นใต้หรือวงข้อความเพื่อจดเพิ่ม ระบบผูกลายมือกับคำที่เลือกและบันทึกรูปกับสีไว้ในบัญชีของตน เมื่อให้ AI อ่านลายมือ นักศึกษาตรวจคำก่อนใช้ในการค้นหาหรือรวมโน้ต แอป iOS ใช้ PencilKit และใช้ Apple Speech เมื่อแตะพูด เบราว์เซอร์ใช้กระดานเขียนและระบบรับเสียงของเบราว์เซอร์

เมื่อเลือกรวมโน้ต AI เลือกบรรทัดสรุปที่สัมพันธ์กับข้อความของนักศึกษา เซิร์ฟเวอร์ตรวจตำแหน่งแล้วดึงคำกับสีจากต้นฉบับของเจ้าของ เลือกแยกเพื่ออ่านสรุปและคำจดคนละส่วน

รูปที่บันทึกกับโน้ตเปิดให้อ่านเป็นแผนภาพ สมการ และข้อความได้ นักศึกษาตอบคำถามที่ AI ยังไม่แน่ใจพร้อมกัน รูปต้นฉบับยังเปิดดูได้เสมอ บทเรียนที่บันทึกไว้ การแก้ไข และคำตอบจากการอ่านรูปเก็บใน SQLite ชุดสำรองประจำวันรวมตารางเหล่านี้ด้วย

## Phase 79 — Lecture navigation and layout

Under Study, the sidebar’s **Lecture notes** destination opens the lecture list and provides access to documents and personal notes. Course rows show how many summaries are available. The lecture list and linked personal notes use a single **Notes** shortcut to open the reader’s **Notes** tab. The reader shows a single chronological list of personal notes below the available summary. Transcript and Watch are available where applicable.

The Notes tab and the Transcript preview share an **AI summary** heading with the textbook reminder beside it.

Migration 049 adds `lecture_note_layouts` keyed by student and catalogue lecture. An existing row in `created_lecture_notes` seeds the layout for that student and lecture from the copy’s saved mode. The older layout preferences and generated copies are retained for compatibility. The current reader uses the same notes section for every lecture.

The production entry at `/api/open/lectures?view=lectures&summary=MGT3204-1` serves the app through the network even with an older installed service worker. The browser keeps the requested lecture in the current tab through sign-in. The authenticated lecture list determines whether that student can open its summary.

## Phase 80 — Handwritten notes

Standalone notes open the pen editor full screen. Lecture notes open the pen inside the tray’s writing field. Browser drafts keep editable strokes. Migration 050 records which private attachment is the handwritten original. The server preserves its uploaded PNG or JPEG. A handwritten lecture note starts the DeepSeek sketch reading on save. Standalone notes offer **Generate notes from handwriting**. The reader keeps the original thumbnail available before and after generation. Transcript timestamp targets, search matches and text selections use a pale yellow highlight.

## Phase 81 — Inline annotations

A saved underline or circle belongs to one student and one source. Each rendered sentence has a stable key and a place for its annotations. The reader reconciles the key, quote and surrounding text when the page changes. A transcript search excludes hidden cues, and an inserted personal note stays outside the text used for locating marks.

The summary accepts marks directly. Underlines use the visible character boxes on the marked line, including when the stroke extends into a margin or below the letters. Circles use the characters inside the loop. The selected words show their mark immediately and the handwriting editor opens below the scrollable lecture.

There is space below a sentence for another underline after a note has been added. A touch that begins in that gap uses its actual screen position, even when the browser associates the touch with the nearby yellow note. Tapping the note opens its editing menu.

The iOS reader uses PencilKit when the installed app registers both `AppInk.drawInSheet` and `closeSheet`. A child view controller covers the lower half of the web view so the reading pane above it can still receive touches. Saved PencilKit strokes reopen for editing. Browsers, older app builds and notes previously edited as images use the web canvas in the same lower pane.

Migration 051 identifies the source and records the transcription status. Saving ink stores the original before starting recognition. Successful recognition displays a pale yellow sub-bullet at the marked sentence. Revising the text or ink uses the current revision so an older recognition result cannot overwrite a correction. Search opens the matching annotation in its source.


## Lecture note editing and automatic updates

The summary and transcript share one **My Notes** list for a lecture. Each entry opens directly on its content and has its own edit and delete actions. Images share the gallery after the list. The note tray starts at half height. Dragging its divider or using the arrow keys changes the room available for typing or handwriting. The summary and saved notes can scroll above it. Keyboard, pen, camera and image controls share one row.

When iOS registers the inline field methods, a clipped PencilKit canvas tracks the writing field as the tray moves. Earlier builds and browsers draw in the field with the shared web canvas.

Saving lecture notes updates the combined document in the background. Clarifying answers become eligible when saved. Matching sources are linked to their summary points from the list. Margin annotations retain their positions at the marked sentences.

## Lecture transcript quizzes

The Quiz screen opens on **Lecture transcripts** when the student has access to a bank. Other students start with their personal study materials. Each recording has five numbered sets of five. The first attempt at each set draws a different part of the student's 25-question lecture bank. **Whole course** draws 25 distinct questions across the course's available lectures. Retakes bring back every miss from the preceding attempt in that set. They fill the remaining places with unseen questions first, then revisit older material as the pool runs out. Question order and answer order are shuffled for each attempt.

Each numbered lecture quiz and the whole-course quiz show their own progress for the signed-in student. **Quizzes taken** counts submitted attempts. **Questions answered correctly** counts each distinct question answered correctly at least once, out of the full pool available to that quiz. The missed count includes distinct questions the student has answered incorrectly and has yet to answer correctly. Starting or resuming a quiz preserves these counts until submission.

Migration 054 links a bank to a shared recording or a student's private transcript. Course aliases resolve through the same recording and programme permissions as the lecture reader. Attempts record the selected question IDs, displayed option order and submitted choices. The server records the first checked choice for each question. Checking returns correctness and completes the quiz when the final answer is checked. A separate explanation request returns the answer key, reasoning and cited passage for that checked question. Review opens with explanations collapsed. Older clients can still submit an entire attempt. An interrupted submission or repeated start resumes the existing attempt.

`scripts/lecture-quiz-bank.py` sends transcripts to DeepSeek V4 Pro offline with `scripts/lecture-quiz-prompt.txt`. The prompt calls for questions on applying a principle, reasoning through a change of circumstances or diagnosing an error. Each question cites the relevant transcript passage. The generator checks the returned model, exact source excerpts, question and choice counts, and duplicate stems. `scripts/lecture-quiz-review.mjs` independently asks V4 Pro to solve the questions using the transcript and shuffled choices. It withholds the proposed key and explanation, flags ambiguous or repetitive items and checks changed questions again. Bank files and reviews live with the private lecture materials outside git.

For a release, run these commands from the project root with the paths to the private notes folder, bank files and database supplied in the environment. Generation, answer-choice editing and new blind reviews require `DEEPSEEK_API_KEY`. The source check, cached review check and import run locally.

```sh
python3 scripts/lecture-quiz-bank.py generate --notes-folder "$NOTES_DIR" --output "$BANK_DIR"
python3 scripts/lecture-quiz-bank.py polish --notes-folder "$NOTES_DIR" --output "$BANK_DIR"
node --import tsx scripts/lecture-quiz-review.mjs --notes-folder "$NOTES_DIR" --banks "$BANK_DIR"
python3 scripts/lecture-quiz-bank.py check --notes-folder "$NOTES_DIR" --output "$BANK_DIR"
python3 scripts/lecture-quiz-bank.py import --database "$DB_PATH" --output "$BANK_DIR" --dry-run
python3 scripts/lecture-quiz-bank.py import --database "$DB_PATH" --output "$BANK_DIR"
```

Review reports list the slot and reason for each issue. Pass a JSON map of bank names to slot numbers and reasons to `generate --repairs FILE` for a targeted rewrite. Repeat the blind review after editing. Its `--check-only` option verifies the cached answers against the current question content.

The importer validates each bank against the destination transcript inside a transaction. Re-importing identical questions preserves attempts and grades. The importer reports a conflict if a changed bank already has attempts.

## Full-length course mock exams

In **Practice → Mock exam**, students with access to the lecture trial can choose Paper A or Paper B within each course and start, resume, submit or review each independently. Financial Accounting (ACC1101/ACC1103) has 80 items, Change Management (MGT3204) has 100, and RAM1103 and RAM1132 each have 120. Introduction to Communication Arts and Digital Media (CDM1101) and Communication Theory (CDM2103) each have a 100-item Paper A (2026-11-18), and so do Thai Politics and Government (POL1101) and Introduction to Political Philosophy (POL2106). Each item offers four choices, except the five of POL1101 and POL2106, as their lecturers describe the finals. POL2106's paper runs two hours, as its final does (lecture 1, 03:46); every other paper runs 150 minutes. `durations` in `importCourseMocks.ts` and `DURATIONS` in the generator hold that exception, and migration 060 lets `course_mock_papers.duration_min` vary. It checks each attempt's deadline against its paper's length with a trigger, where 056 had pinned 150 minutes. `choiceCounts` in `importCourseMocks.ts` and `CHOICES` in `scripts/mock-exam-bank.py` hold the exceptions. Questions are split evenly across a course's recorded lectures, except where `SPLIT` in `scripts/mock-exam-bank.py` weights CDM1101, POL1101 and MGT3204 toward the lectures whose content the lecturers flag most for the exam (2026-11-21); the server refuses a choice the question does not have, and the publisher balances keys evenly across every choice position. The course lecturers' descriptions of previous sittings informed the counts, linked stimuli and task types. The notes folder contains the source links in `lecture-quiz/mock-exam-benchmarks.md`.

The server sets one deadline from the start: the paper's own length, 150 minutes except POL2106's 120. Each choice, flag and question position is saved with its revision. The server grades the saved choices when the deadline arrives, including when the student has closed the app. An early submission uses the same key. Completed attempts keep their paper edition. A retake of the same edition presents the same paper. The personal-materials mock retains its existing settings.

Migration 056 stores immutable question lists, the recordings used, and each student's attempts. Every recording used by a paper must be readable under the student's course code. Edited or removed source material invalidates the corresponding paper. Private stimuli, keys, evidence and provider receipts stay outside Git.

To build a DeepSeek Paper A edition, use the private transcript/summary folders and released practice banks with `DEEPSEEK_API_KEY` set. Generation and blind review run in separate model calls. The first reviewer solves shuffled options against the lecture. A second reviewer sees only the question, its choices and the material displayed to the student. Both checks withhold the proposed key. Published questions retain the supporting cue. Use this sequence with the migrated destination database.

```sh
python3 scripts/mock-exam-bank.py generate --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/mock-exams"
python3 scripts/mock-exam-bank.py polish --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/mock-exams"
python3 scripts/mock-exam-bank.py qualify --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/mock-exams"
python3 scripts/mock-exam-bank.py publish --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/mock-exams"
python3 scripts/mock-exam-bank.py check --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/mock-exams"
node --import tsx server/src/importCourseMocks.ts --database "$DB_PATH" --papers "$NOTES_DIR/mock-exams/papers" --dry-run
node --import tsx server/src/importCourseMocks.ts --database "$DB_PATH" --papers "$NOTES_DIR/mock-exams/papers"
```

`qualify` repeats the lecture-based review and student-screen audit for revised items. For a correction identified by a reader, `correct --corrections FILE` accepts a lecture-by-lecture list of slots and instructions. Rerun `qualify` after a correction. The publisher verifies current review results for every item. The importer validates every file of one release set before committing it in one transaction. The sets are the four original trial courses, the CDM1101 + CDM2103 pair, POL1101 alone and POL2106 alone (`releaseSets` in `importCourseMocks.ts`); a papers directory must hold exactly one complete set. Reimporting an identical edition preserves student attempts.

Migration 057 preserves paper IDs and makes each course and form combination a separate active edition. The current client requests `/api/course-mocks/catalog?forms=all` and sends the chosen `form_key` on start. Older clients keep their Paper A catalogues and attempts. The importer checks new stems and shared materials against the other form before activating an edition. A sitting stays linked to the exact edition the student opened.

To build Paper B, use a signed-in Codex CLI and the same lecture sources and form blueprint. Provide the original Paper A and lecture quizzes in the private notes folder so the author can avoid repeating scenarios, data and questions. Codex authors revisions. DeepSeek solves the shuffled choices against the source and separately checks the question as a student would see it. Codex sessions and private output hashes identify the authoring artifacts.

```sh
python3 scripts/codex-mock-bank.py author --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/mock-exams-b"
python3 scripts/codex-mock-bank.py review --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/mock-exams-b"
python3 scripts/codex-mock-bank.py publish --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/mock-exams-b"
python3 scripts/codex-mock-bank.py check --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/mock-exams-b"
```

The current trial papers are in the private `seven-mocks-release/A/papers` and `seven-mocks-release/B/papers` directories. Each directory holds one complete four-course set. The B set includes the previously reviewed RAM1103 edition. The per-choice review is in `seven-mocks-quality`, and the item-by-item answer checks are in `seven-mocks-review`. To validate both sets against the destination database, run

```sh
python3 scripts/mock-exam-bank.py check --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/seven-mocks-release/A"
python3 scripts/codex-mock-bank.py check --notes-folder "$NOTES_DIR" --output "$NOTES_DIR/seven-mocks-release/B"
for form in A B; do
  node --import tsx server/src/importCourseMocks.ts --database "$DB_PATH" \
    --papers "$NOTES_DIR/seven-mocks-release/$form/papers" --dry-run
done
```

The November 16, 2026 review covered 720 questions in seven editions. The revisions affected 380 questions. Comparing the wrong choices within each question, the revised papers contain 719 newly worded alternatives across 368 questions. The private `seven-mocks-quality/final-audit.json` and `seven-mocks-review/fairness-final.json` files identify the exact reviewed files and record the decisions for each question. The final quality audit has SHA-256 `33abea8a117450b12d3c79a7a9729f7392456c22b09ee063e076a1496b1fda8a`.

| Course | Paper A edition | Paper B edition |
| --- | --- | --- |
| Accounting (ACC1101 / ACC1103) | `A-660ff6cb9ce4fb71` | `B-23d781d2a0974e5d` |
| Management (MGT3204) | `A-5d01de13657b84bb` | `B-7f48cf2dd1484e0c` |
| Thai (RAM1103) | `A-14677ca5d12a9363` | `B-b5823607d538bab4` (earlier review) |
| Information Literacy (RAM1132) | `A-0eaf0224200920ed` | `B-b4cc1455f8ab738b` |

The head-to-head review in the private `mock-exam-comparison` folder identifies its sample and input editions. `mock-exams` retains the original DeepSeek baseline. `mock-exams-a-errata/papers` retains the previous A editions. To publish a validated form, run its import command again without `--dry-run`. Each edit creates a new edition for that course and form.

## รีเซ็ตบัญชี (เริ่มใหม่เหมือนเพิ่งสมัคร)

คนทดสอบแอปอยากล้างทุกอย่างแล้วเริ่มใหม่ โดยไม่ต้องสมัครบัญชีใหม่ เลยมีการ์ด **รีเซ็ตบัญชี** ในหน้าตั้งค่า (ปุ่มสีแดง)

- กดแล้วแอปถามก่อนเสมอว่า "รีเซ็ตบัญชีจริงไหม?" และบอกว่าย้อนกลับไม่ได้ กด "ยกเลิก" แล้วไม่มีอะไรถูกลบ
- ครัว (`server/src/accountReset.ts`, `POST /api/account/reset`) ลบของเธอทุกอย่างในครั้งเดียว (ถ้าพังกลางทาง ไม่มีอะไรถูกลบ): วิชาที่เลือก แผน ผลการเรียน (ผ่าน `results.ts` ที่เดียวตามกฎ) โน้ตและรูป แบบทดสอบ ข้อสอบจำลอง แฟลชการ์ด การเตือน การจองสอบ e-Testing ลิงก์ปฏิทิน (ปิดแบบเดียวกับปุ่ม "ปิดลิงก์ปฏิทิน") อุปกรณ์ที่รับแจ้งเตือน การตั้งค่า แล้วให้โปรไฟล์ใหม่ที่ยังไม่ได้ตั้งค่า แอปจึงพาไปหน้าเลือกสาขาอีกครั้ง
- สิ่งที่ไม่ลบ: บัญชีที่ใช้เข้าสู่ระบบ (แถว `users` และการเชื่อม Google) กับ session จึงยังเข้าสู่ระบบอยู่; ประวัติการจ่ายเงิน (`subscriptions`) และบันทึกค่าใช้ AI ของเจ้าของ (`ai_usage`); ข้อมูลที่ทุกคนใช้ร่วมกัน (รายวิชา ตารางของมหาวิทยาลัย บทเรียนที่แชร์ ข้อสอบจำลอง)
- รูปที่เธออัปโหลดถูกลบจากโฟลเดอร์อัปโหลดด้วยชื่อไฟล์เท่านั้น (ไม่มีทางหลุดไปลบที่อื่น) และไม่ลบถ้าโน้ตอื่นยังใช้รูปนั้นอยู่
- หน้าร้าน (`client/src/accountReset.ts` เรียก `forgetThisDevice` ใน `client/src/deviceData.ts`) ล้างของเธอที่เก็บไว้ในเครื่องนี้ด้วย: โน้ตที่ยังเขียนไม่เสร็จ แบบทดสอบที่ทำค้าง การเตือนที่กำลังเขียน เวลาไม่ว่างจากปฏิทิน การรับแจ้งเตือนของเบราว์เซอร์ แล้วโหลดแอปใหม่ ธีม สี ตัวอักษร รูปแบบเวลา และภาษาเป็นของเครื่อง จึงไม่เปลี่ยน
- กันลืม: เทสต์ `server/test/accountReset.test.ts` อ่านรายชื่อตารางจากฐานข้อมูลเอง ถ้าวันหน้ามีตารางใหม่ที่มี `user_id` แต่ไม่ได้ลบตอนรีเซ็ต เทสต์จะไม่ผ่าน

## ลบบัญชี, รายชื่อผู้ได้รับเชิญ และระยะเวลาที่เก็บข้อมูล (2026-12-02)

เจ้าของแอปอยากให้ทุกคำสัญญาในนโยบายความเป็นส่วนตัว "จริง" ในโค้ด และมีเทสต์คอยเช็ก

**ลบบัญชี** (การ์ดสีแดงในหน้าตั้งค่า ใต้ "รีเซ็ตบัญชี")
- กดแล้วแอปถามก่อน (`ConfirmDialog`) โดยแสดงอีเมลของบัญชีนั้น และบอกว่าย้อนกลับไม่ได้ กด "ยกเลิก" แล้วไม่มีอะไรถูกลบ
- ครัว (`server/src/accountDelete.ts`, `POST /api/account/delete` พร้อม `{ confirm: true }` แบบ JSON เท่านั้น) ใช้ฟังก์ชันเดียว `deleteAccount(db, userId)` ลบในครั้งเดียว (ถ้าพังกลางทาง ไม่มีอะไรถูกลบ): ทุกอย่างที่ "รีเซ็ตบัญชี" ลบ, ประวัติการจ่ายเงิน, แถวของเธอในทุกตารางที่มี `user_id` (อ่านรายชื่อตารางจากฐานข้อมูลเอง ตารางใหม่จึงไม่หลุด), session ของเธอในทุกเครื่อง แล้วจึงลบบัญชีเอง (ชื่อ อีเมล รูป รหัส Google) จากนั้นลบไฟล์ที่เธออัปโหลด แล้วล้างไฟล์ -wal ของฐานข้อมูล
- ฐานข้อมูลเปิด `secure_delete` (`server/src/db.ts`): แถวที่ถูกลบถูกเขียนทับด้วยศูนย์ เทสต์อ่าน "ไบต์" ของไฟล์ฐานข้อมูลแล้วต้องไม่เจออะไรของเธอเหลือ
- สิ่งที่ยังอยู่ชั่วคราว: บันทึกค่าใช้จ่าย AI (ตัดการเชื่อมกับเธอแล้ว ลบเมื่อครบ 90 วัน), ลิงก์ปฏิทินเดิมในรูปที่แปลงแล้ว (SHA-256 ไม่ผูกกับใคร ลบเมื่อครบ 180 วัน เพื่อให้ปฏิทินที่ยังติดตามอยู่ว่างเปล่า), ข้อมูลสำรองรายวัน (ลบเมื่อครบ 14 วัน)
- หน้าร้าน (`client/src/accountDelete.ts`) ให้ครัวลบก่อน ถ้าสำเร็จจึงล้างของในเครื่องนี้ (`forgetThisDevice` ใน `client/src/deviceData.ts`: แบบร่าง เวลาไม่ว่าง การรับแจ้งเตือนของเบราว์เซอร์ สำเนาออฟไลน์ของหน้า "วันนี้" และแฟลชการ์ด) แล้วเปิดหน้าแรกที่บอกว่า "ลบบัญชีของคุณแล้ว"
- ขอลบทางอีเมล: เจ้าของรัน `server/src/deleteAccountCli.ts` บนเครื่องที่โฮสต์ (ดู `docs/DEPLOY_SUBPATH.md`) เครื่องมือจะแสดงบัญชีทุกบัญชีที่ใช้อีเมลนั้น (แค่จำนวน ไม่แสดงเนื้อหา) ให้พิมพ์อีเมลซ้ำ แล้วใช้ `deleteAccount` ตัวเดียวกัน

**รายชื่อผู้ได้รับเชิญ** (`ALLOWED_EMAILS`)
- ทุกทางเข้าสู่ระบบ (Google ในเบราว์เซอร์, Google จากแอป iPhone/Android, dev login) ผ่านฟังก์ชันเดียว `signIn` ใน `server/src/auth.ts` ซึ่งเช็กรายชื่อก่อนอ่านหรือเขียนอะไรทั้งนั้น อีเมลที่ไม่อยู่ในรายชื่อจึงไม่สร้างบัญชีและไม่แตะบัญชีเดิม (แม้แต่เวลาเข้าสู่ระบบล่าสุด) หน้าเข้าสู่ระบบบอกว่า "บัญชีนี้ยังไม่ได้รับเชิญ"
- โค้ดใช้ครั้งเดียวของแอป ถ้าบัญชีถูกลบไปแล้วระหว่างนั้น จะใช้ไม่ได้
- บันทึกการเข้าสู่ระบบไม่มีรหัสบัญชี และการถาม "ฉันคือใคร" (`/api/auth/me`) ไม่ถูกบันทึกอีกต่อไป

**ระยะเวลาที่เก็บ** (`server/src/retention.ts` ทำงานทุกชั่วโมงบนเซิร์ฟเวอร์จริง)
- บัญชีที่ไม่มีใครเข้าสู่ระบบมา 2 ปี (และไม่มี session ที่ยังใช้ได้) ถูกลบด้วย `deleteAccount` ตัวเดียวกัน ถ้าไม่มีใครเข้าสู่ระบบเลยเกิน 45 วัน งานนี้จะหยุดไว้ก่อน เพราะนาฬิกาเครื่องอาจผิด (กันการลบทุกบัญชีโดยไม่ตั้งใจ)
- บันทึกค่าใช้จ่าย AI ลบเมื่อครบ 90 วัน, ลิงก์ปฏิทินที่ยกเลิกแล้วลบเมื่อครบ 180 วัน
- ข้อมูลสำรอง (`server/src/backup.ts`): ทุกไฟล์ในโฟลเดอร์ backups ลบเมื่อครบ 14 วัน ไม่ว่าชื่ออะไร และเก็บสำเนารายวันไว้ไม่เกิน 14 ชุด ไม่ลบฐานข้อมูลจริงเด็ดขาด สำเนารายวันทำด้วย `VACUUM INTO` (ตั้งแต่ 2026-12-03 เดิมใช้ `db.backup()` ที่คัดลอกทุกหน้ารวมพื้นที่ว่าง) จึงมีแค่แถวที่ยังอยู่ ไม่มีเศษของสิ่งที่ลบหรือล้างไปแล้ว เขียนเป็นชื่อชั่วคราว `.partial` ก่อน แล้วจึงเปลี่ยนชื่อ
- บันทึกของเซิร์ฟเวอร์ (`server/src/logRetention.ts`, ต้องตั้ง `LOG_DIR`): ทุกชั่วโมงย้ายเนื้อหาไปไฟล์ที่มีวันที่ในชื่อ แล้วลบไฟล์ที่อายุครบ 89 วัน จึงไม่มีบรรทัดไหนอยู่เกิน 90 วัน

## AI ต้องได้รับความยินยอม และใช้ DeepSeek อย่างเดียว (2026-12-02)

เจ้าของแอปตัดสินใจ: ก่อนส่งอะไรของนักศึกษาไปให้ AI ครั้งแรก ต้องบอกเธอก่อนและให้เธอเลือก "ใช้" หรือ "ไม่ใช้" และ "เซิร์ฟเวอร์" ต้องเป็นคนบังคับ ไม่ใช่แค่หน้าจอ

**ประตูเดียวออกไปหา AI** (`server/src/ai.ts`)
- ทุกคำขอที่มีเนื้อหาของนักศึกษา (สรุปโน้ต อ่านรูปและเอกสาร อ่านลายมือ วางโน้ตข้างสรุป สร้างข้อสอบ ตรวจคำตอบ แนะนำบท อ่านข้อสอบเก่า) ต้องผ่าน `aiText` หรือ `aiChatCompletions` ซึ่งต้องบอกว่า "ของใคร" (`{ db, userId }`) แล้วเช็กความยินยอม "ตอนกำลังจะส่ง" ถ้ายังไม่ได้ยินยอม ไม่ส่งอะไรเลย (งานที่ต่อคิวไว้ก่อนเธอกดปิดก็ไม่ถูกส่ง)
- ไม่มีไฟล์อื่นสร้าง client ของ AI หรือเรียกเครือข่ายเองได้ (เทสต์ `aiGateway.test.ts` เช็ก) ไม่มีฟังก์ชันที่ข้ามการเช็กความยินยอมถูก export ออกไป
- รูปทุกรูปที่ส่งไปถูกล้างข้อมูลแฝงก่อน (ตำแหน่ง GPS วันเวลา กล้อง ความเห็นในไฟล์) ด้วย `aiImage` ซึ่งอ่านจาก "ไบต์" ของไฟล์เองด้วย เพราะ sharp ไม่บอกทุกอย่าง (เช่น comment ใน JPEG) รูปที่ไม่มีอะไรแฝงส่งไปเหมือนเดิมทุกไบต์ รูปที่อ่านไม่ออกจะไม่ถูกส่ง
- AI ไปที่ DeepSeek เท่านั้น ไม่มี Anthropic สำรองแล้ว (`env.ts`): บนเซิร์ฟเวอร์จริง `DEEPSEEK_BASE_URL` ต้องเป็น `https://api.deepseek.com` เท่านั้น (ที่อยู่ในเครื่องนี้ใช้ได้เฉพาะเมื่อตั้ง `AI_LOCAL_STANDIN=1` ด้วย และเซิร์ฟเวอร์เตือนทุกครั้งที่เริ่ม) ไม่อย่างนั้น AI ปิดและเซิร์ฟเวอร์แจ้งตอนเริ่ม; ไลบรารีไม่ส่งซ้ำเอง (`maxRetries: 0`) aiText ลองใหม่เองโดยเช็กความยินยอมก่อนทุกครั้ง และไม่อ่าน `ANTHROPIC_LOG` / `ANTHROPIC_CUSTOM_HEADERS` ไลบรารี `@anthropic-ai/sdk` ยังใช้อยู่ แต่เป็นแค่ตัวคุยกับ API ของ DeepSeek ที่หน้าตาเหมือนของ Anthropic

**คำตอบของเธอ** (`server/src/aiConsent.ts`, ตาราง `ai_consent` migration 062)
- เก็บว่าใช่หรือไม่ เวอร์ชันของข้อความที่เธออ่าน เวลาที่ตอบ เวลาที่กดใช้ และเวลาที่กดปิด ไม่เก็บ IP หรือเครื่อง
- ถ้าข้อความประกาศเปลี่ยน (`AI_CONSENT_VERSION` ขึ้น) คนที่เคยตอบ "ใช้" กับข้อความเก่าจะถูกถามใหม่ ระหว่างนั้น AI ปิด
- รีเซ็ตบัญชีลบคำตอบ (ถูกถามใหม่เหมือนบัญชีใหม่) ลบบัญชีก็ลบไปด้วย
- บัญชีเดิมทุกบัญชีเริ่มที่ "ยังไม่ได้ถาม" AI จึงปิดสำหรับทุกคนจนกว่าแต่ละคนจะกด "ใช้ AI"

**สามชั้น**
1. ประตู (`ai.ts`): ไม่ยินยอม = ไม่ส่ง
2. เส้นทาง: ปุ่ม AI ที่เธอกดเอง ตอบ 403 `AI_CONSENT_REQUIRED`; งาน AI ที่ทำเอง (สรุปตอนบันทึก อ่านรูปในโน้ตบรรยาย อ่านลายมือ วางโน้ตข้างสรุป อ่านหน้าสแกน) ข้ามไปเงียบ ๆ ลายมือที่รออยู่จะถูกอ่านเมื่อเธอเปิดอีกครั้งหลังกดใช้
3. เทสต์ (`aiConsent.test.ts`): ใช้เส้นทางจริงทุกเส้นกับ fetch ปลอมที่จดทุกคำขอ นักศึกษาที่ไม่ยินยอม = ไม่มีคำขอออกไปเลยแม้แต่ครั้งเดียว และเพื่อพิสูจน์ว่าเทสต์ไม่ได้ผ่านเพราะไม่มีอะไรเกิด ก็รันซ้ำกับคนที่ยินยอม ทุกเส้นต้องไปถึง DeepSeek

**หน้าจอ** (`client/src/components/AiConsent.tsx`)
- ประกาศ: ส่งอะไร ไปที่ไหน (DeepSeek บริษัทที่เซิร์ฟเวอร์อยู่นอกประเทศไทย) เพื่ออะไร ไม่บังคับ ปิดได้ที่ ตั้งค่า → AI ช่วยเรียน และถ้าอายุต่ำกว่า 20 ปี ให้พ่อแม่หรือผู้ปกครองอ่านด้วย ปุ่ม "ไม่ใช้ AI" กับ "ใช้ AI" หน้าตาเท่ากัน
- ถามตอนที่ต้องใช้จริง: ตอนบันทึกโน้ตหรือลายมือครั้งแรก และตอนกดปุ่ม AI (ถ้าเซิร์ฟเวอร์ตอบ 403 แอปจะแสดงประกาศ แล้วลองอีกครั้งถ้าเธอกดใช้)
- ตั้งค่า → AI ช่วยเรียน: สวิตช์เดียว ปิดได้ในแตะเดียว เปิดต้องอ่านประกาศก่อน
- คำตอบอยู่ในหน่วยความจำของแอปกับบนเซิร์ฟเวอร์เท่านั้น ไม่เก็บในเครื่อง

**สคริปต์ออฟไลน์**: คำบรรยายที่นักศึกษานำเข้าเอง (`lecture_transcripts`) ห้ามสคริปต์ใดอ่านหรือส่งให้ AI `scripts/lecture-quiz-bank.py` เปิดฐานข้อมูลผ่าน `connect()` ที่ติดตั้งตัวกั้นของ SQLite ไว้ (อ่านตารางนั้นไม่ได้ ยกเว้นคอลัมน์รหัสที่ foreign key ต้องใช้) เทสต์ `privateTranscripts.test.ts` เช็กทั้งโค้ดและตอนรันจริง


## นโยบายความเป็นส่วนตัว หน้าลบบัญชี และประกาศที่ต้องอ่านก่อนใช้ (2026-12-02)

เจ้าของแอปตัดสินใจ: มีหน้านโยบายความเป็นส่วนตัวและหน้า "วิธีลบบัญชี" ที่ใครก็เปิดอ่านได้ (ไม่ต้องเข้าสู่ระบบ) เป็นภาษาไทยและอังกฤษ มีลิงก์ไปหาในทุกที่ที่สำคัญ และนักศึกษาต้องเห็น "ประกาศ" ฉบับสั้นตอนเข้าสู่ระบบครั้งแรก และทุกครั้งที่นโยบายเปลี่ยนเวอร์ชัน

**ข้อความอยู่ที่เดียว** (`client/src/legal/`)
- `privacy.th.md` / `privacy.en.md` (นโยบาย), `delete-account.th.md` / `.en.md` (วิธีลบบัญชี), `notice.th.md` / `.en.md` (ประกาศฉบับสั้น) และ `changes.*.md` (อะไรเปลี่ยน ใช้เฉพาะตอนนโยบายเปลี่ยน) เขียนด้วย Markdown แบบเล็ก ๆ ใช้ `{app}` แทนชื่อแอป และ `{version}` แทนวันที่ของฉบับ
- มีตัวอ่านตัวเดียว `legalDoc.ts` ซึ่ง "เข้มงวด": ถ้าเจอ `[ช่องว่างให้กรอก]`, `{ชื่อที่ไม่รู้จัก}`, TODO, HTML, หรือลิงก์ที่ไม่ใช่ https / mailto / หน้าของเว็บนี้ จะ error ทันที ทั้งตอนเทสต์และตอน build จึงไม่มีทางที่ข้อความร่างจะหลุดไปถึงนักศึกษา
- ตอน `npm run build` ปลั๊กอิน `legalPages()` ใน `client/vite.config.ts` สร้างหน้า HTML ธรรมดา 4 หน้า: `/privacy/`, `/privacy/en/`, `/delete-account/`, `/delete-account/en/` ไม่มี JavaScript ไม่โหลดอะไรจากเว็บอื่นเลย (ไม่มีรูป ไม่มีฟอนต์ของ Google ใช้ฟอนต์ของเครื่อง) อ่านได้ทั้งโหมดสว่างและมืด (สีตัวอักษรอย่างน้อย 4.5:1) เซิร์ฟเวอร์เสิร์ฟด้วย `express.static` (พิมพ์ `/privacy` ไม่มี / ท้าย จะถูกส่งต่อไป `/privacy/`) และ service worker เก็บสำเนาไว้ ใน `index.html` มีลิงก์ทั้ง 4 หน้าใน `<noscript>` ด้วย
- ในแอป ข้อความเดียวกันแสดงใน "แผ่น" ที่เลื่อนขึ้นมาทับหน้าจอ (`components/LegalDoc.tsx`: `LegalSheet`, `PolicyLink`) เพื่อไม่ให้หลุดจากสิ่งที่กำลังทำ
- ตามที่เจ้าของขอวันที่ 6 ธันวาคม 2569 ประกาศและนโยบายเริ่มเป็นภาษาไทยเสมอ แม้แอปจะตั้งเป็นอังกฤษ ปุ่มภาษาเปลี่ยนเฉพาะเอกสารนี้ (`LanguageScope`) ไม่เปลี่ยนภาษาที่บันทึกไว้ของแอป ถ้าเลือกอังกฤษในประกาศแล้วเปิดฉบับเต็ม ฉบับเต็มจะเป็นอังกฤษด้วย การรับทราบบันทึกภาษาของประกาศที่แสดงจริง ลิงก์นโยบายจากหน้าเข้าสู่ระบบและหน้าแรกเปิด `/privacy/`; `/privacy/en/` ยังใช้ได้เมื่อเลือกอังกฤษ เทสต์เบราว์เซอร์อยู่ที่ `scripts/check-privacy-language.mjs` ไม่มีการเปลี่ยนข้อความนโยบายหรือลายนิ้วมือ

**เวอร์ชัน** (`client/src/legal/policy.ts`)
- `POLICY_HISTORY`: แต่ละฉบับมีชื่อเป็นวันที่มีผล (ฉบับแรก 2026-12-07), วันที่ประกาศล่วงหน้า และลายนิ้วมือ (sha256) ของข้อความ ถ้าใครแก้ข้อความ เทสต์ไม่ผ่านจนกว่าจะ "ตัดสินใจ": เปลี่ยนความหมาย = ฉบับใหม่ ต้องประกาศในแอปล่วงหน้าอย่างน้อย 7 วัน (`UPCOMING_CHANGE` ทำให้มีแถบแจ้งในแอปจนถึงวันนั้น), แก้คำผิดเฉย ๆ = อัปเดตลายนิ้วมือ
- `POLICY_STATUS`: ยังเป็น `"interim"` ข้อความฉบับเต็มเขียนแล้ว (2026-12-02) แต่เจ้าของต้องอ่าน และทำตามรายการตรวจใน `docs/PRIVACY_POLICY_DRAFT.md` ก่อน (เช่น เปิด "Always Use HTTPS" และปิด Web Analytics ใน Cloudflare เปิด FileVault) แล้วจึงเปลี่ยนเป็น `"final"` เอง ระหว่างนี้ `deploy/update.sh` ไม่ยอม deploy, ตอน build มีคำเตือน และเซิร์ฟเวอร์จริงเตือนตอนเริ่ม
- เซิร์ฟเวอร์มีสำเนา `POLICY_VERSION` และ `POLICY_STATUS` ใน `server/src/privacyNotice.ts` เทสต์เช็กว่าตรงกัน

**ประกาศ และการบังคับที่เซิร์ฟเวอร์**
- ตาราง `privacy_notice_acks` (migration 063): เธออ่านฉบับไหน ภาษาอะไร เมื่อไร (เก็บครั้งแรกเท่านั้น) ไม่เก็บ IP หรือเครื่อง รีเซ็ตบัญชีไม่ลบ (เป็นบันทึกว่าเธอได้รับแจ้งอะไร) ลบบัญชีก็ลบไปด้วย
- `/api/auth/me` บอก `notice_ok` (อ่านฉบับปัจจุบันแล้วหรือยัง) และ `notice_seen` (ฉบับล่าสุดที่เคยอ่าน)
- `noticeGate()` อยู่ต่อจาก `requireAuth` ทันทีใน `index.ts`: ถ้ายังไม่ได้อ่านฉบับปัจจุบัน ทุกเส้นทางที่ต้องเข้าสู่ระบบตอบ 403 `PRIVACY_NOTICE_REQUIRED` ยกเว้น `NOTICE_EXEMPT`: อ่าน/รับทราบประกาศ, ลบบัญชี (ออกไปได้เสมอโดยไม่ต้องยอมรับนโยบายใหม่), ปิดการแจ้งเตือน และการเตือนของเธอเองที่ service worker ถามตอนมี push (การเตือนสอบจะได้ไม่หาย) ส่วน `/api/auth/*` (เข้าสู่ระบบ ออกจากระบบ) อยู่ก่อนด่านอยู่แล้ว
- `POST /api/privacy/notice` รับเฉพาะฉบับปัจจุบัน (หน้าเก่าที่ยังเปิดค้างอยู่ได้ 409 แล้วแอปโหลดใหม่) และรับเฉพาะ JSON

**หน้าจอ**
- `components/PrivacyNotice.tsx` แสดงก่อนหน้าเลือกสาขาและก่อนทุกหน้า: ประกาศฉบับสั้น บรรทัด "ถ้าอายุต่ำกว่า 20 ปี" ปุ่มอ่านนโยบายฉบับเต็ม ปุ่ม "อ่านแล้ว ไปต่อ" และทางออก: ออกจากระบบ หรือ "ลบบัญชีของฉัน" (ยืนยันแบบเดียวกับในตั้งค่า) ไม่ใช่การขอความยินยอม (เรื่อง AI ถามแยกตอนต้องใช้จริง)
- ถ้านโยบายเปลี่ยนระหว่างที่แอปเปิดอยู่ (เซิร์ฟเวอร์ตอบ 403 → `api.ts` ส่งสัญญาณ `NOTICE_REQUIRED`) ประกาศจะ "ทับ" แอปไว้ แทนที่จะปิดแอป สิ่งที่ทำค้างจึงไม่หาย
- ลิงก์: ใต้ปุ่มเข้าสู่ระบบ (พร้อมบอกว่า Google ส่งอะไรให้เราตอนเข้าสู่ระบบ), ท้ายหน้าแรก (บรรทัด "แอปอิสระ" ลิงก์นโยบาย หน้าลบบัญชี และอีเมลติดต่อ), เมนูบัญชี, หน้าเลือกสาขา, ตั้งค่า → ความเป็นส่วนตัว (บอกว่าอ่านฉบับไหนไปเมื่อไร) และในประกาศ AI
- สคริปต์ที่เข้าสู่ระบบด้วย dev login (`landing-shots.mjs`, `push-e2e.mjs`, `play-shots.mjs`) กดรับทราบประกาศให้ด้วย

**เทสต์**: `legalPages.test.ts` (ข้อความครบ ไม่มีช่องว่างให้กรอก ไทย/อังกฤษตรงกัน ตัวเลขทุกตัวที่สัญญาไว้ตรงกับ `RETENTION` ในโค้ด ชื่อปุ่มในขั้นตอนลบตรงกับปุ่มจริง เวอร์ชันและลายนิ้วมือ หน้าที่ build ไม่โหลดอะไรจากเว็บอื่น ลิงก์อยู่ครบทุกที่), `privacyNotice.test.ts` (เข้าสู่ระบบจริงด้วย dev login แล้วเช็กด่าน: ก่อนอ่านตอบ 403, ลบบัญชีได้, หลังอ่านเปิดหมด, ฉบับเก่าถูกปฏิเสธ), กรณีใหม่ใน `signIn.test.ts` (service worker ไม่ตอบ `/privacy` ด้วยแอป)

## ไฟล์ที่อัปโหลด ข้อมูลแฝงในรูป การลบโน้ต และความสะอาดของฐานข้อมูล (2026-12-02)

เจ้าของแอปตัดสินใจ (ข้อ 4(b)–(e)): สิ่งที่ลบแล้วต้องหายจริง ทั้งไฟล์และในฐานข้อมูล และรูปที่เก็บต้องไม่มีตำแหน่งที่ถ่ายหรือข้อมูลแฝงอื่น

**รูปทุกรูปผ่านไฟล์เดียว** (`server/src/storedImages.ts`)
- ก่อนเก็บ ลบ "ข้อมูลแฝง" ออก: ตำแหน่ง GPS วันเวลา กล้อง (EXIF) XMP IPTC ความเห็นในไฟล์ และอะไรที่ต่อท้ายรูป (บางโทรศัพท์ซ่อนวิดีโอสั้นหรือรูปที่สองไว้ตรงนั้น) เหลือแค่พิกเซลกับข้อมูลสี
- รูปในโน้ต: ทำใหม่ด้วย sharp (`notePhoto`) ซึ่งไม่เขียนข้อมูลแฝงเลย
- หน้าลายมือ และหมึกของเครื่องหมายบนสรุปบรรยาย: ลบข้อมูลแฝงโดย "ไม่แตะพิกเซล" (`stripImageMetadata` ตัดส่วนหัวที่ไม่ใช่ภาพออกทีละไบต์) เพราะตำแหน่งเส้นปากกาเก็บแยกไว้
- รูปที่อัปโหลดเป็นเอกสาร (`documentPicture`): JPEG/PNG ที่ตั้งตรงอยู่แล้ว ลบข้อมูลแฝงโดยไม่แตะพิกเซล; รูปที่กล้องเก็บแบบตะแคง หมุนให้ตรงแล้วทำใหม่; WEBP และ HEIC/HEIF แปลงเป็น JPEG แล้วลบไฟล์ต้นฉบับ (HEIC จาก iPhone ที่เซิร์ฟเวอร์นี้อ่านไม่ได้ ถูกปฏิเสธพร้อมข้อความ)
- ผลลัพธ์ทุกรูปถูกตรวจซ้ำด้วย `hasHiddenDetails` ก่อนเขียน ถ้ายังเหลืออะไร ไม่เก็บ ตัวตรวจเดียวกันนี้ใช้ใน `ai.ts` ก่อนส่งรูปให้ AI
- PDF และไฟล์ข้อความเก็บตามที่อัปโหลด (ข้อมูลของ PDF เองและรูปข้างใน PDF ยังอยู่)

**ทะเบียนไฟล์ที่เดียว** (`server/src/uploadFiles.ts`)
- `UPLOAD_COLUMNS` คือทุกคอลัมน์ที่ชี้ไปที่ไฟล์ (`notes.image_paths`, `materials.file_path`, `material_pages.image_path`) ทุกการลบ (โน้ต รูปในโน้ต เอกสาร รีเซ็ต ลบบัญชี) ใช้ฟังก์ชันในไฟล์นี้ ลบตามชื่อไฟล์เท่านั้น ในโฟลเดอร์อัปโหลดเท่านั้น และไม่ลบไฟล์ที่ยังมีแถวอื่นใช้อยู่
- อัปโหลดเอกสาร (`materials.ts`): รับเฉพาะ PDF, JPG, PNG, WEBP, HEIC, TXT (ไฟล์ข้อความต้องเป็นข้อความจริง) ไฟล์ที่ถูกปฏิเสธหรือผิดพลาดถูกลบก่อนตอบ ไฟล์ที่รับไว้ได้ชื่อของเราเอง (`mat_<uuid>`) ไม่ใช่ชื่อที่เธอตั้ง
- ลบเอกสาร: ลบไฟล์ รูปแต่ละหน้า (รวมรูปที่การอ่านค้างไว้) ข้อความที่อ่านได้ และข้อสอบกับคำถามควิซที่ทำจากเอกสารนี้อย่างเดียว บทของวิชายังอยู่ การอ่านเอกสารที่กำลังทำอยู่หยุดเมื่อเอกสารถูกลบ
- ลบบทเรียน (chapter): ลบได้เฉพาะของตัวเอง คำถามและงานในแผนอ่านที่อยู่ในบทนั้นยังอยู่ แค่ไม่มีบท
- กวาดไฟล์ (`runUploadSweep`, ทุกชั่วโมงใน `retention.ts`): ลบไฟล์ที่ไม่มีแถวไหนใช้และไม่มีใครแตะมาแล้ว 1 วัน วันแรกหลังอัปเดตแค่นับ ไม่ลบ ไม่ลบอะไรเลยถ้าฐานข้อมูลกับโฟลเดอร์ดูไม่เข้าคู่กัน `UPLOAD_SWEEP=off` ปิดไว้ตอนกู้ฐานข้อมูลเก่า

**ลบโน้ต** (`notes.ts` `deleteNote`): ลบได้แม้มีควิซที่ทำจากโน้ตนั้น (เดิมล้มเพราะ foreign key) ลบรูป การอ่านลายมือ และคำถามควิซที่ทำจากโน้ตนี้อย่างเดียว พร้อมคำตอบ บัตรทบทวน และประวัติทบทวน ในธุรกรรมเดียว ควิซทั้งวิชาที่ทำจากหลายโน้ตไม่ผูกกับโน้ตไหน (`quiz.ts`) จึงยังอยู่

**ฐานข้อมูล**
- `secure_delete` เปิดใน `openDb`: แถวที่ลบถูกเขียนทับด้วยศูนย์
- ครั้งเดียวตอนเริ่มเซิร์ฟเวอร์ครั้งแรกหลังอัปเดต (`dbMaintenance.ts` `vacuumOnce`, ก่อนตอบใคร): เช็กที่ว่าง (สามเท่าของฐานข้อมูลรวม `-wal` บวก 200 MB) ทำสำเนา `backups/before-vacuum-<เวลา>.db` (ด้วย VACUUM INTO แล้วตรวจสำเนา) แล้ว VACUUM สร้างไฟล์ใหม่ เพื่อให้แถวที่ลบก่อนเปิด secure_delete หายจากไฟล์ด้วย สำเนาถูกลบเมื่อครบ 14 วันเหมือนทุกไฟล์ใน backups/ บันทึกว่าทำแล้วในตาราง `settings` ถ้าตอนเปิดทำไม่ได้ (ที่ไม่พอ หรือล้มเหลว) งานรายชั่วโมงลองใหม่ (`retention.ts` `runHourly`) และครั้งที่ล้มเหลวไม่ทิ้งสำเนาไว้
- รูปที่เก็บไว้ก่อนอัปเดต ถูกล้างข้อมูลแฝงครั้งเดียว (`cleanStoredImagesOnce`) ชื่อไฟล์เดิม แถวยังชี้ถูกที่

**เทสต์**: `storedImages.test.ts`, `uploadFiles.test.ts`, `noteDelete.test.ts`, `dbHygiene.test.ts` (มีตัวควบคุมที่แสดงว่าถ้าไม่แก้ ข้อมูลยังอยู่จริง), `storageWiring.test.ts` (ไฟล์ใหม่ที่เขียนไฟล์หรือแตะโฟลเดอร์อัปโหลดต้องเพิ่มชื่อในเทสต์โดยตั้งใจ) และกรณีใหม่ใน `lectureAnnotations.test.ts`

## สำเนาออฟไลน์ ฟอนต์ ตำแหน่งในแผนที่ ข้อความเรื่องปฏิทิน (2026-12-02)

เจ้าของแอปตัดสินใจ (ข้อ 4(a), (i), (j), (k), (l)): ของที่แอปเก็บไว้ในเครื่องต้องเป็นของเจ้าของบัญชีเท่านั้น ไม่มีอะไรไปขอ Google ตอนโหลดฟอนต์ และทุกอย่างที่แอปอ่านหรือส่ง ต้องบอกก่อน

**สำเนาออฟไลน์** (`client/src/offlineCopy.ts`)
- service worker เก็บหน้า "วันนี้" และแฟลชการ์ดที่ถึงกำหนดไว้ในแคช `studyos-api` (`RUNTIME_CACHE`) แล้วแสดงเมื่อเน็ตหลุด หรือเมื่อรอเกิน 5 วินาที แคชจำตามที่อยู่อย่างเดียว ไม่รู้ว่าเป็นของใคร
- ลบทิ้งเมื่อ: ออกจากระบบ (`client/src/signOut.ts`) รีเซ็ตหรือลบบัญชี (`forgetThisDevice`) เซิร์ฟเวอร์ตอบ 401 และ "ก่อนหน้าจอของเธอโหลด" เมื่อคนที่เข้าสู่ระบบไม่ใช่บัญชีล่าสุดของเครื่องนี้ (`setOfflineOwner` ใน `refreshUser` ของ `App.tsx`; เครื่องจำเจ้าของไว้ที่ `studyos.offlineOwner`) ถ้า "ฉันคือใคร" ตอบว่าไม่มีใคร (เช่นลบบัญชีจากเครื่องอื่น) ก็ลบเหมือนกัน
- ลบทุกแคช ยกเว้นไฟล์ของแอปเอง (precache ของ Workbox ซึ่งเหมือนกันทุกคน) แคชที่เพิ่มทีหลังจึงโดนลบด้วย ถ้า Cache Storage ค้าง จะเลิกรอใน 2 วินาที
- ชั้นที่สอง: ทุกคำตอบของ /api ที่เข้าสู่ระบบแล้วมีหัว `X-Account` (`server/src/accountHeader.ts`) ซึ่งติดไปกับสำเนาในแคชด้วย `api.ts` ไม่ยอมแสดงคำตอบที่เป็นของบัญชีอื่น ลบสำเนา แล้วกลับไปหน้าเข้าสู่ระบบ
- กลับกัน: ทุกคำขอจาก `api.ts` บอกว่าหน้านี้เป็นของบัญชีไหน (`X-Expect-Account`) ถ้าไม่ตรงกับบัญชีที่เข้าสู่ระบบในเบราว์เซอร์ตอนนี้ (แท็บที่เปิดค้างไว้ขณะอีกคนเข้าสู่ระบบในแท็บอื่น) เซิร์ฟเวอร์ตอบ 409 `OTHER_ACCOUNT` ก่อนเส้นทางใดจะทำงาน จึงไม่มีอะไรถูกบันทึกเข้าบัญชีของอีกคน (ยกเว้น `/auth/*` และคำขอที่ไม่มีหัวนี้ เช่น รูป)
- ถ้าอีกคนเข้าสู่ระบบในหน้าเดิมโดยไม่ได้โหลดใหม่ (หลัง 401 แล้วเข้าด้วยแอปหรือ dev login) หน้าจะโหลดใหม่ทั้งหน้า ไม่ให้อะไรที่ค้างในหน่วยความจำของคนก่อนโผล่มา
- ออกจากระบบตอนไม่มีเน็ต: แอปไม่แกล้งทำว่าออกแล้ว (เซิร์ฟเวอร์ยังจำเซสชันอยู่) บอกว่า "ออกจากระบบไม่สำเร็จ ต่ออินเทอร์เน็ตแล้วลองใหม่"
- ข้อสอบจำลองแบบเก่าไม่เขียนคำตอบลงเครื่องอีกแล้ว (เดิมเขียนแต่ไม่เคยอ่าน และไม่ผูกกับบัญชี) ของเก่าที่ค้างถูกลบ

**ฟอนต์** (`client/src/fonts.ts`): ทั้ง 8 แบบมากับแอป (แพ็กเกจ Fontsource สัญญาอนุญาต OFL, สัญญาอยู่ที่ `client/public/licenses/fonts/`) ไม่มีการขอไปที่ fonts.googleapis.com หรือ fonts.gstatic.com `index.html` มี Content-Security-Policy ที่ไม่ยอมโหลดฟอนต์จากเว็บอื่น

**แผนที่**: ใต้ปุ่ม "เส้นทางเดินไปตึกนี้" มีบรรทัดบอกก่อนแตะว่าตำแหน่งจะถูกส่งให้ Google Maps (หรือ ถ้าไม่มีแผนที่ในแอป ว่าปุ่มเปิด Google Maps ซึ่งอาจใช้ตำแหน่งตามสิทธิ์ที่ให้ไว้) ตำแหน่งถูกอ่านหลังแตะเท่านั้น

**"ฉันคือใคร"** (`/api/auth/me`) ไม่เขียนอะไรลงบันทึกของเซิร์ฟเวอร์

**ปฏิทิน**: ก่อนปุ่มเชื่อมต่อ บอกตรง ๆ ว่าแต่ละแบบอ่านอะไร (`busy.readsIphone`, `busy.readsAndroid`, `busy.readsGoogle`) และว่าเวลาไม่ถูกบันทึกหรือส่งไปเซิร์ฟเวอร์ ข้อความขอสิทธิ์ของ iPhone (`Info.plist`) ก็แก้ให้ตรง (มีผลกับแอป iPhone รุ่นถัดไป)

**เทสต์**: `offlineCopy.test.ts` (ลบเมื่อไร ลบอะไร ไม่แสดงคำตอบของบัญชีอื่น ลำดับตอนออกจากระบบ), `fontsSelfHosted.test.ts` (ไม่มีที่อยู่ฟอนต์ของ Google ในโค้ดและในแอปที่ build แล้ว ทุกตัวเลือกมีไฟล์ของตัวเอง สัญญา OFL), `directionsNotice.test.ts`, `authMeQuiet.test.ts`, `busyTimesWording.test.ts` (ทุกช่องที่ปลั๊กอินปฏิทินอ่าน ต้องมีคำบอกในข้อความ ถ้าปลั๊กอินอ่านเพิ่ม เทสต์ไม่ผ่านจนกว่าข้อความจะบอก)

## แก้ตามผลตรวจความเป็นส่วนตัว (2026-12-02, worktree `privacy` ยังไม่ได้ deploy)

**อัปเดตเว็บ (`deploy/update.sh`)**: เช็กว่านโยบายเป็นฉบับจริง ("final") จากสิ่งที่ fetch มาก่อนเปลี่ยนโค้ดบนเครื่อง, fast-forward แล้วรันสคริปต์ตัวใหม่, build ลง `client/dist.next` (เว็บเดิมยังทำงาน), รันเทสต์, แล้วค่อยสลับเข้าและรีสตาร์ต ถ้าพังตรงไหนก็คืนของเดิมทั้งหมด ครั้งแรกต้องรันตัวใหม่จากที่ fetch มา (`docs/DEPLOY_SUBPATH.md`) เทสต์ `deployUpdate.test.ts` รันสคริปต์จริงกับ git ชั่วคราว

**เซิร์ฟเวอร์ไม่ขอประกาศที่ยังไม่จริง**: `noticeState` ใน `privacyNotice.ts` บนเซิร์ฟเวอร์จริงจะถามและบันทึกการรับทราบก็ต่อเมื่อข้อความเป็น "final" และแอปที่ส่งให้ (`client/dist/build-policy.json`) build จากข้อความเดียวกัน ไม่อย่างนั้นไม่ถามใคร ไม่บันทึก (POST ตอบ 503 `NOTICE_NOT_PUBLISHED`) การรับทราบเก็บลายนิ้วมือ (sha256) ของข้อความที่เห็นด้วย เปลี่ยนคำแม้แต่ตัวเดียวก็ถามใหม่ หน้าเก่าที่ข้อความไม่ตรงกับเซิร์ฟเวอร์จะโหลดใหม่ก่อนแสดง (ครั้งเดียวต่อฉบับ) ไฟล์ใน `/assets/` ที่ไม่มีแล้วตอบ 404 การถอน AI ทำได้จากหน้าประกาศโดยไม่ต้องรับทราบก่อน

**AI**: ไลบรารีไม่ส่งซ้ำเอง (`maxRetries: 0`) aiText ลองใหม่เองโดยเช็กความยินยอมก่อนทุกครั้ง ไม่อ่าน `ANTHROPIC_LOG` / `ANTHROPIC_CUSTOM_HEADERS` บนเซิร์ฟเวอร์จริงรับเฉพาะ `https://api.deepseek.com` (ที่อยู่ในเครื่องต้องมี `AI_LOCAL_STANDIN=1`) ประวัติคำตอบทุกครั้งเก็บใน `ai_consent_events` (เก็บไว้ตอน Reset) `ai_usage` ทุกแถวไม่ผูกกับใครแล้ว (migration 064) การอ่านหน้าวาดหยุดทันทีเมื่อโน้ตถูกลบ ฝั่งแอป: อ่านสถานะ AI ใหม่เมื่อโหลดไม่ได้/กลับมาที่หน้าต่าง/ออนไลน์ ไม่ถามซ้ำทุกคำตอบหลังเธอตอบ "ไม่" และไม่ถามบนเซิร์ฟเวอร์ที่ไม่มี AI

**ลบแล้วต้องหายจริง**: สำเนาโน้ตรวม (`automatic_lecture_notes`, `created_lecture_notes`) ที่ไม่ตรงกับโน้ตปัจจุบันถูกล้างทันที; บันทึก log ตั้งชื่อตามวันของบรรทัดเก่าที่สุด; ล้างข้อมูลแฝงในรูปเก่าต้องครบก่อนจึงจะนับว่าเสร็จ (ลองซ้ำ 5 ครั้งแล้วลบไฟล์ที่อ่านไม่ได้); ไฟล์อัปโหลดที่ถูกอ้างถึงในคอลัมน์อื่นไม่ถูกกวาดทิ้ง (`uploadNamesElsewhere`); บันทึกการลบ (`deletionJournal.ts`, ไฟล์ข้างฐานข้อมูล, เก็บ 15 วัน) ทำให้การกู้ backup ไม่ดึงบัญชีที่ลบไปแล้วหรือ AI ที่ปิดไปแล้วกลับมา; Reset เพิ่ม `users.data_epoch` สำเนาออฟไลน์บนเครื่องอื่นของเธอจึงถูกลบ; แอป Android ลบรูปจากกล้องทุกรูปตอนออกจากระบบ/Reset/ลบบัญชี (`AppDeviceData`); รายชื่อใน env ที่ยังมีบัญชีที่ลบแล้วถูกเตือนจนกว่าจะเอาออก

## นโยบายความเป็นส่วนตัวต้องจริงในโค้ด (2026-12-03, worktree `privacy` ยังไม่ได้ deploy)

ตรวจนโยบายทีละประโยคเทียบกับโค้ด ประโยคไหนที่โค้ดยังไม่ทำ แก้โค้ด ประโยคไหนที่พูดเกินจริง แก้ข้อความ
(ไทยและอังกฤษพร้อมกัน แล้วอัปเดตลายนิ้วมือ `POLICY_SHA256` ทั้งสองฝั่ง)

- **การเชื่อมต่อ (`server/src/transport.ts`)**: production ฟังเฉพาะ `127.0.0.1` (ไม่ตั้ง `HOST` ก็ใช้ค่านี้
  ตั้งเป็นอย่างอื่นเซิร์ฟเวอร์ไม่ยอมเปิด) ทุกคำตอบมี `Strict-Transport-Security` และคำขอที่มาทาง http
  (`X-Forwarded-Proto: http`) ถูกส่งต่อไปที่ https ของ `APP_URL` เสมอ (ไม่ใช่ Host ที่ผู้ใช้ส่งมา)
  คำขอจากเครื่องตัวเอง (health check) ไม่ถูกแตะ `fly.toml` ถูกลบ
- **คุกกี้เข้าสู่ระบบ**: ค่าทั้งหมดอยู่ใน `sessionCookie()` (`sessionStore.ts`) ให้เทสต์ตรวจได้
- **ความยินยอมเรื่อง AI ฉบับ 2**: ข้อความบอกหมึกบนคำบรรยาย บอกสิ่งที่ถูกส่งโดยไม่ต้องกดปุ่ม AI
  (สรุปโน้ตใหม่ หมึก รูป โน้ตในคำบรรยาย และปุ่ม "ดึงข้อความ") บอกว่า DeepSeek เป็นบริษัทในประเทศจีน
  และต้องเลือกอายุก่อนกด "ใช้ AI" (20 ปีขึ้นไป หรือต่ำกว่า 20 ปีโดยพ่อแม่หรือผู้ปกครองตกลงแล้ว)
  เก็บในคอลัมน์ `age` ของ `ai_consent` และ `ai_consent_events` (migration 065) เซิร์ฟเวอร์ตอบ 400
  `AI_AGE_REQUIRED` ถ้าตอบตกลงโดยไม่มีคำตอบเรื่องอายุ `aiGateway.test.ts` อ่านทุก purpose ที่โค้ดส่งให้ AI
  และล้มถ้ามี purpose ใหม่ที่ข้อความยังไม่ได้บอก
- **สำเนาข้อมูล (`accountExport.ts`, `exportAccountCli.ts`)**: เครื่องมือของเจ้าของสำหรับคำขอทางอีเมล
  หาแถวของเธอแบบเดียวกับการลบบัญชี (ทุกตารางที่มี `user_id` อ่านจากฐานข้อมูลเอง แล้วตาม foreign key
  ไปยังแถวลูก กุญแจหลายคอลัมน์ต้องตรงทุกคอลัมน์) ผลการเรียนผ่าน `resultRecords()` ใน `results.ts`
  และคัดลอกไฟล์ของเธอ เขียนลงโฟลเดอร์ใหม่ที่เจ้าของอ่านได้คนเดียว ไม่มี session id
  `accountExport.test.ts` เทียบกับสิ่งที่การลบบัญชีลบ ทีละตาราง
- **การเก็บรักษา**: บรรทัดในบันทึกการลบ (`deletions.journal`) ที่เกิน 15 วันถูกลบทุกชั่วโมง ไม่ใช่แค่ตอนเปิด
  เซิร์ฟเวอร์ บันทึกการส่งแจ้งเตือนใช้นาฬิกาเดียวกับตัวลบ 7 วัน (`pruneSentPushes`) และตาราง
  `custom_events` (สำเนาเก่าจาก migration 028 ที่การลบนัดในแอปไม่เคยลบ) ถูกลบทิ้ง (migration 065)
- **รายชื่อใน env ที่ยังมีบัญชีที่ถูกลบ**: เก็บ hash แบบมีกุญแจ (HMAC ด้วย `SESSION_SECRET` ที่ไม่อยู่ใน
  ฐานข้อมูล) แทน SHA-256 ธรรมดาที่เดาอีเมลกลับได้
- **คำเตือนตอนเปิดเซิร์ฟเวอร์**: ถ้ามีชุดคำถามที่สร้างจากคำบรรยายส่วนตัวของนักศึกษา
  (`privateTranscriptBankWarning` ใน `lectureQuizzes.ts`)
- **ผู้ติดต่อของ Web Push**: ค่าเริ่มต้น `mailto:hello@termtrail.com` (เดิม `admin@example.com`)
- **เทสต์ใหม่**: `transport`, `signInPromises` (อีเมลที่ Google ไม่ยืนยัน, scope, คุกกี้, ออกจากระบบแล้วลบ
  session, บันทึกแจ้งเตือน 7 วัน), `accountExport`, `noTracking` (ไม่มีไลบรารีติดตามหรือรายงานข้อผิดพลาด),
  `permissionsOnUse` (ขอสิทธิ์เมื่อใช้ความสามารถเท่านั้น, iPhone แปลงเสียงในเครื่องเมื่อทำได้) และ
  `legalPages` ที่เทียบตัวเลขทุกตัวในข้อความกับค่าคงที่ในโค้ด
- **ที่ไม่ได้ทำ (เหตุผลอยู่ใน `CLAUDE.md`)**: CSP `script-src` (แอป Android ฉีดสคริปต์ของ Capacitor
  แบบ inline อาจเสีย ต้องลองบนเครื่องจริงก่อน), ลบบัญชีที่ไม่เคยรับทราบประกาศ (ขัดกับการตัดสินใจข้อ 3
  ของเจ้าของ), ที่อยู่ทางไปรษณีย์ และฐานกฎหมายของสิทธิ์ในโทรศัพท์ (รอทนาย)

## เก็บจาก Google แค่อีเมลและรหัสบัญชี (เจ้าของตัดสินใจ 2026-12-02, worktree `privacy` ยังไม่ได้ deploy)

จาก Google เราเก็บแค่อีเมลและรหัสบัญชี Google ของนักศึกษาแต่ละคน ไม่เก็บชื่อและรูปโปรไฟล์อีกต่อไป

- **ขอจาก Google แค่ scope `email`** (`GOOGLE_SCOPES` ใน `server/src/auth.ts`) ทุกทาง: เบราว์เซอร์
  และแผ่นเข้าสู่ระบบของแอป iPhone/Android (`state=app.*`) และเป็นค่าเริ่มต้นของ strategy ด้วย
  แค่นี้พอ: passport-google-oauth20 อ่านคำตอบ userinfo ของ Google (`lib/profile/openid.js`)
  `sub` (รหัสบัญชี มีทุก scope) เป็น `profile.id` ส่วน `email` กับ `email_verified` มากับ scope `email`
- **ไม่เขียนชื่อหรือรูป**: `findOrCreateUser(db, { email, googleId })` (type `SignInProfile`) ไม่แตะ
  `users.name` และ `users.avatar_url` ทั้งตอนสร้างบัญชีและทุกครั้งที่เข้าสู่ระบบ dev login ไม่มีช่องชื่อแล้ว
  และไม่สนชื่อที่ส่งมา `loadAuthUser` (ที่ `/api/auth/me` ตอบ) ไม่มีสองคีย์นี้ สำเนาข้อมูล
  (`accountExport.ts`) ตัดสองคอลัมน์นี้ออก session เก็บแค่ `{ passport: { user: id } }` เหมือนเดิม
- **migration 066**: ล้างค่าที่เก็บไว้ทั้งหมดเป็น NULL สร้าง trigger ที่ล้างทุกครั้งที่มีอะไรเขียนชื่อหรือรูป
  (กันโค้ดรุ่นเก่าที่ `update.sh` ย้อนกลับไปใช้ โค้ดนั้นไม่มี `secure_delete` trigger จึงลบเครื่องหมายของ
  VACUUM ด้วย ให้การเปิดรุ่นใหม่ครั้งถัดไปสร้างไฟล์ใหม่อีกรอบ) และลบเครื่องหมายของงาน VACUUM ครั้งเดียว ทำให้ VACUUM
  ทำงานหลัง migration ในการเปิดเซิร์ฟเวอร์ครั้งเดียวกันเสมอ ลำดับตอนเปิด: `openDb` เปิด `secure_delete`
  ก่อน แล้วรัน migration แล้วจึง `vacuumOnce` แล้วจึง listen (`secure_delete` เขียนทับค่าปัจจุบัน
  แต่สำเนาเก่าที่การเข้าสู่ระบบครั้งก่อน ๆ ทิ้งไว้ในพื้นที่ว่างของไฟล์จะหายก็ต่อเมื่อ VACUUM)
  เลือก "ล้าง" แทน "ลบคอลัมน์" เพราะ `update.sh` ย้อนกลับแค่โค้ด ไม่ย้อนฐานข้อมูล และโค้ดรุ่นก่อน
  อ่านสองคอลัมน์นี้ทุกคำขอ ถ้าลบคอลัมน์ ทุกหน้าที่ต้องเข้าสู่ระบบจะพังหลังการย้อนกลับ
  migration 013 ไม่ใส่ชื่อให้บัญชี legacy อีกแล้ว migration ที่จะลบคอลัมน์ทีหลังต้อง `DROP TRIGGER` ทั้งสองตัวก่อน
  ไม่อย่างนั้น `ALTER TABLE users DROP COLUMN` ล้ม และเซิร์ฟเวอร์เปิดไม่ขึ้น
- **ฝั่งแอป**: ปุ่มบัญชีแสดงตัวอักษรแรกของอีเมล (ตัวใหญ่) ป้ายสำหรับโปรแกรมอ่านหน้าจอและเมนูใช้อีเมล
  (`client/src/accountInitial.ts`, `components/Account.tsx` `AccountLetter`) ไม่มี `<img>` ที่โหลดรูปจาก
  Google type `User`/`Account` ไม่มี `name`/`avatar_url` แล้ว คำตอบเก่าที่ยังมีสองคีย์นี้ก็แสดงเหมือนกัน
  เพราะอ่านแค่ `email`
- **ข้อความ**: นโยบาย ประกาศ หน้าลบบัญชี (ไทยและอังกฤษ) ส่วนข้อความหน้าแรก `land.signinData` ถูกนำออกตามที่เจ้าของขอวันที่ 6 ธันวาคม 2569
  `PLAY_CONSOLE.md` (Name: ไม่เก็บ, ลบแถวรูปโปรไฟล์) และบันทึกของเจ้าของ ลายนิ้วมือใหม่ `e58baba9…`
- **เทสต์ใหม่**: `noNameOrPhoto` (scope ทุกทาง, เข้าสู่ระบบด้วยคำตอบที่มีชื่อและรูปแล้วไม่มีอะไรถูกเก็บ
  ทั้งในแถว session และทั้งไฟล์ฐานข้อมูล, `/api/auth/me` ไม่มีคีย์, migration 066 กับ trigger,
  ไม่เหลือไบต์ของชื่อหรือรูปในไฟล์ WAL และสำเนาก่อน VACUUM ทั้งตอนเปิดครั้งแรกและหลังการย้อนกลับไปโค้ดเก่า,
  ลำดับตอนเปิด, migration หลัง 066 ห้ามเขียนชื่อหรือรูป, ลำดับการลบคอลัมน์, ไม่มีไฟล์ฝั่งแอปที่โหลดรูปจาก
  googleusercontent) และ `noNameOrPhotoDevLogin` ข้อความนโยบายข้อ 2 บอกสิ่งที่เราเก็บ ไม่ใช่สิ่งที่ Google ส่ง
  (คำตอบของ Google กับ scope `email` อาจมีลิงก์รูปด้วย ยังไม่ได้ตรวจกับ Google จริง) ข้อ 6 บอกว่า
  "สิ่งที่ถูกลบไปแล้ว ไม่ว่าคุณหรือเราเป็นคนลบ" อยู่ในข้อมูลสำรองได้ไม่เกิน 14 วัน
- **ขั้นตอนของเจ้าของ**: Google Auth Platform → Data Access เอา `userinfo.profile` ออก

## Store launch: App Store and Google Play (2026-12, branch `store`, not deployed)
Written in English like the technical sections above. Built from the store launch spec
(`termtrail-store-launch/build/STORE_FIX_SPEC.md`, outside the repository; its decisions are cited
as D1–D30 and its contract items as 2.x). Where the code differs from this summary, the code is the
truth. The owner's guide: `docs/APPLE_SIGN_IN.md`; the apps: `docs/IOS_APP.md`, `docs/ANDROID_APP.md`.
- **Everything is OFF while unset** (D22). `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY_FILE` (a `.p8` whose real path must be outside the repository, the database folder and the upload folder; EC P-256), `APPLE_BUNDLE_ID` (the iPhone app's native flow, `apple.native`), `APPLE_SERVICES_ID` (browser and sign-in sheet flows, `apple.web`), `APPLE_SIGNIN_OFF` (hides the buttons, refuses new Apple sign-ins, keeps revocation and notifications running: D29), `REVIEW_LOGIN_EMAIL` + `REVIEW_LOGIN_PASSWORD_HASH` (scrypt, `scrypt.<N>.8.1.<salt>.<hash>`), `AI_REPORTS=on`. Read from `process.env` at call time; start-up warnings name variables only, never values or the key path.
- **Modules.** `server/src/storeConfig.ts` (a leaf: no local imports): the configuration above, the cached key, `storeSignInConfig()` for `/api/auth/config` (`apple: { native, web }`, `review`, `aiReports`: 2.4), the scrypt hash parser, the review account's id in memory, start-up warnings, and `storeSignInLog` (one line per sign-in step, fixed words, device kind only: 2.9). `server/src/appleId.ts`: the ONLY new file that talks to the network: Apple's keys (JWKS cached 24 h by `kid`, at most one refetch a minute, RSA only: D6), id_token verification (issuer, `aud`, expiry, nonce, `c_hash`; `email_verified` / `is_private_email` as booleans or strings: D3), the `client_secret` (an ES256 JWT made per use, 5 minutes, never stored: D7), the code exchange and the token revocation; `AppleError` messages are fixed words, never an input or Apple's body. `server/src/appleSignIn.ts`: the Apple routes, account matching, token keeping, the revocation worker and the prune. `server/src/reviewLogin.ts`: the App Review sign-in. `server/src/storePublic.ts`: one router mounted directly after `setupAuth(db)` in `index.ts` with `/api/up`, the Apple and review routes, and the post-response hook on account deletion; it prints the store warnings and one line saying which store features are on, and starts the worker and the hourly prune. `server/src/aiReports.ts`: "Report this AI result". CLIs: `reviewLoginHashCli.ts` (`npm run review-login-hash --workspace server`: asks for the password twice, prints only the hash) and `aiReportsCli.ts` (`npm run ai-reports --workspace server -- list | show <id> | done <id> | prune`: opens the database with `foreign_keys` and `secure_delete` ON and checkpoints after deleting, so a closed report is really gone from the file).
- **Routes** (2.3; all under `BASE_PATH`). `GET`/`HEAD /api/up` → exactly `{"ok":true}` or 503 `{"ok":false}` when `SELECT 1` fails (D17; `/api/health` unchanged). `GET /api/auth/apple?web=|app=<challenge>` → 302 to Apple (`response_mode=form_post`, scope `email`). `POST /api/auth/apple/callback` (Apple's form post; the only route with a urlencoded body parser, 16 kB: D13) → web: 303 to `/#apple=<one-time code>` (a fragment, never sent to a server); app: a no-script return page that sends the sign-in sheet to `<IOS_APP_SCHEME>://signin?code=…` (2.6). `POST /api/auth/apple/redeem` `{code, verifier}`, `POST /api/auth/apple/native` `{identityToken, authorizationCode, nonce}`, `POST /api/auth/review` `{email, password}`: JSON only (415 otherwise, and no CORS: that is their protection from login CSRF, D1, D13). `POST /api/auth/apple/notifications`: Apple's signed server-to-server events. `POST /api/ai/reports`: signed in, behind the privacy-notice gate, not consent-gated (nothing goes to AI). REMOVED: `POST /api/subscription/activate` (D18).
- **Stateless Apple state** (D1). Apple's `form_post` is a cross-site POST, so the session cookie does not reach the callback. Nothing is stored at the start: `state = payload.HMAC` where the payload carries the kind (`web`/`app`), the page's PKCE-style challenge, an expiry (10 minutes) and random bytes, and the nonce is an HMAC of the state; the key is derived from `SESSION_SECRET`. The callback checks the HMAC in constant time, the expiry and the nonce in the id_token, then issues a one-time handoff code (`createHandoffs()` from `appSignIn.ts`, a separate instance from Google's) that only the starting tab can redeem with its verifier. One-time use also comes from Apple's single-use authorization code, exchanged at every sign-in (D14). The native flow (D4): the page makes a raw nonce, gives the plugin its SHA-256, sends the raw one; the server keeps a used-nonce set until the token expires.
- **Accounts** (D2, D5, D11, D14, D15). Trust only the signed id_token's `email`; never Apple's `user` field or the credential's name. Native tokens must have `aud` = the bundle id, web/sheet tokens the Services ID, and the exchanged code must belong to the same Apple ID. Look up by `apple_sub` first, then by email; every Apple sign-in ends in `signIn(db, …)` from `auth.ts` (the one way into an account: invite list, sign-ups closed). A matching Google account is linked (`apple_sub = COALESCE(apple_sub, ?)`); a relay (Hide My Email) address is just another address, so a separate account. Order: verify → exchange → `sub` check → `signIn` rules → link and store the token → session. A refusal (not invited, sign-ups closed, no email, a second Apple ID with the same email) creates or changes nothing and queues the fresh token for revocation at once.
- **Tables** (2.2). Migration 068: `users.apple_sub` (unique when set), `users.apple_refresh_token`, `users.apple_client` (the client id the token was issued to: `com.patrick.termtrail` or `com.patrick.termtrail.signin`, so revoking never depends on the current env, D8), `users.apple_token_at` (when the stored token arrived; set, replaced and cleared with the token, D10); `apple_revocations` (client, token, `queued_at`, `tries`, `next_try_at`; no user id, no email); trigger `users_apple_revoke AFTER DELETE ON users` copying a non-null token into it. Migration 069: `ai_reports` (`user_id` ON DELETE CASCADE, `kind` and `reason` from the fixed lists of 2.7, `excerpt` ≤ 2000, `comment` ≤ 1000, `ref` ≤ 100, `created_at`). The review accounts' ids are `app_secrets` rows, one per account that was ever the review account (`review_account_id:<id>`; no migration). No migration writes a name or picture. The Apple token and client are never in `/api/auth/me`, the account export or a log; `ai_reports` rows are in the export and are removed by Reset and Delete.
- **Revocation: trigger, immediate, worker** (D9, D29). Every way an account is deleted (the app, the owner's email tool, the 2-year job) fires the one trigger, so the deletion never waits for Apple. Right after `POST /api/account/delete` answers 2xx, a post-response hook in `storePublic.ts` calls `revokeSoon()` (no edit to `accountDelete.ts`); the same after every refusal that queues a token. A worker runs every 60 s for due rows. A row is deleted ONLY when Apple answers 200 or 400 `invalid_grant` (already dead); every other answer or a network error is a retry with backoff (`next_try_at` +1, +5, +30 minutes, then hourly). Rows are dropped only by age (queued more than 7 days ago, `APPLE_REVOCATION_DAYS`) by a prune on its own hourly timer that runs even with no Apple configuration. The worker needs only the team id, key id and key, never the two client ids. Counts-only log: `apple revocations: <n> done, <n> waiting, <n> dropped`.
- **Server-to-server notifications** (D10). `consent-revoked`: queue the token she holds, with its client, for revocation (owner 2026-12-03 (Q20): a notice really about an earlier authorization then ends her newer link at Apple instead of leaving it with no token; an already-ended link answers 200 or `invalid_grant` and the row goes), then clear the token, client and `apple_token_at` and end every session, in one transaction; keep `apple_sub`; one whose `event_time` (read as seconds below 1e11, otherwise milliseconds; missing or not a number means no time rule) is older than the token she holds now (`apple_token_at`) is ignored (it is about an authorization that already ended, such as our own revocation of a deleted account before she signed in again; review fix 2026-12-03). `account-delete` (no such rule): if the account has no Google link and its email is a relay address, clear only the token fields, end every session and delete it with `deleteAccount` (`apple_sub` goes with the row, so Apple's retry finds the account if the deletion fails); otherwise clear all the Apple fields and end every session. `email-disabled`/`email-enabled`: nothing stored. Unknown `sub`: 200. A restore of an older database does not replay these events (`docs/APPLE_SIGN_IN.md`, section 11).
- **The App Review sign-in** (D16, D24). One fixed account from the two `REVIEW_*` variables; scrypt check; refuses when the address belongs to an account with a Google or Apple link (one 403 for every wrong case); permissive `signIn` (works despite `SIGNUPS_CLOSED` and `ALLOWED_EMAILS`; `onlyInvited` treats the address as invited while it is on). Rate limit per visitor only (5 wrong tries per 15 minutes, counted before hashing; no global lockout); `reviewLogin.ts` is the only file besides `auth.ts` that reads `req.ip`, for the in-memory guard only. Every account that was ever the review account is stored (one `app_secrets` row each) and marked at every start, so changing `REVIEW_LOGIN_EMAIL` never turns an earlier one back into a student: none reads shared lecture content (`canReadSharedLectures`), and when review login is off at start-up all their sessions are deleted (review fix 2026-12-03). The button shows only inside the apps.
- **AI reports** (D19, D30). `ReportAiButton` (`client/src/components/ReportAiButton.tsx`, icon `thumbsDown`, never `flag`) beside every AI disclaimer and on every AI output, once per output; a dialog with a reason (`wrong`, `harmful`, `other`), an optional comment and a line saying nothing goes to DeepSeek. A report carries the AI's output only, never her own text: combined lecture notes (`lecture_notes`) send the AI's summary lines and which passage went under each (by reference), not the passages (once she has edited the summary, each line by its number instead of its text); a summary she edited, or an ink reading she corrected, has no button (review fix 2026-12-03). Stored with her `user_id`, at most 20 per account per 24 h, kept until the owner closes it, at most 180 days (`AI_REPORT_DAYS`). Off (404, button hidden) until `AI_REPORTS=on`, which waits for the policy (D26).
- **Support pages** (D21, 2.8). `/support/` (Thai) and `/support/en/` built from `client/src/support/support.{th,en}.md` with the legal pages' own parser and renderer (imported unchanged) by a separate vite plugin, `supportPages()`, after `legalPages()`; a separate service-worker denylist entry. Plain HTML, no script, linked from the sign-in card, the account menu and the front page's footer.
- **The paywall is gone** (D18): no activate route, no `PaywallModal`, no `sub.*` texts, no price anywhere in `server/src` or `client/src`; `AI_IS_FREE` stays true; `GET /api/subscription` and the `subscriptions` table stay.
- **Inside the apps** (D20, D28, D27). `inNativeApp()` gives a compact sign-in (no front page), hides the lecture-collector bookmark and transcript import, Print and "save as text"; `nativePlatform() === "ios"` hides the study-plan `.ics`; four texts are reworded so no app string (`i18n.tsx`) shown in the apps says beta, trial, browser, Safari or Home Screen; the legal texts in `client/src/legal/`, which the apps show in `LegalSheet`, are not checked (the privacy text still says "trial" and "browser": policy Q8/P7, `docs/OPEN_ITEMS.md`). The Apple button is Apple's white style in every theme, under Google's, the same size.
- **The native plugin** (2.5). `AppAppleSignIn` (`native/ios/App/App/AppAppleSignIn.swift`, registered in `MainViewController.capacitorDidLoad()`): `start({ nonce }) → { identityToken, authorizationCode }`, scope `.email` only, never reads a name or email from the credential; rejects `CANCELLED`, `BUSY` or `FAILED`. Entitlement `com.apple.developer.applesignin` in `App.entitlements`. The page picks native (plugin present and `apple.native`), the sign-in sheet (`AppSignIn` with `/api/auth/apple?app=`: older iPhone builds and the Android app's Custom Tab, D12) or the web flow (`appleMode()` in `client/src/appleSignIn.ts`). `native/scripts/testflight.sh --app-store` exports with `ExportOptions-AppStore.plist`; the default stays internal-only (D25).
- **Tests.** Server: `appleId.test.ts`, `appleSignIn.test.ts`, `reviewLogin.test.ts`, `aiReports.test.ts`, `storePublic.test.ts` (with `helpers/appleFake.ts`: stand-ins for Apple's keys, token and revoke endpoints). Client and pages, read statically: `storeClient.test.ts`, `supportPage.test.ts`. iOS project: `iosStore.test.ts`. Store texts: `storeListing.test.ts` (`native/ios/store/APP_STORE.md`). Not tested by anyone: Apple's real servers, a device, a real Custom Tab, App Review.


## เฟส 82 — เพิ่มหลักสูตรรามที่ตรวจสอบแล้ว 41 หลักสูตร

เลือกได้รวม 51 หลักสูตร: ส่วนกลาง 47 และส่วนภูมิภาค 4 โดยหลักสูตรบริหารธุรกิจเดิม 10 หลักสูตรยังใช้ข้อมูลเดิม เพิ่มเฉพาะ 41 หลักสูตรที่ผ่านการตรวจเอกสารแล้ว ส่วนอีก 8 หลักสูตรยังรอแก้ข้อขัดแย้งในแหล่งข้อมูล

ข้อมูลใหม่อยู่ใน `server/data/curricula/` แยกหลักสูตร แผนการเรียน วิชาโท และเงื่อนไขรายวิชา พร้อมลิงก์และเลขหน้าเอกสาร ใช้ `scripts/curriculum-build/` ตรวจและสร้าง migration071; migration070 เพิ่มตารางข้อมูลสาธารณะและช่องเก็บตัวเลือกหลักสูตรในโปรไฟล์ ไม่เปลี่ยนเกรด โน้ต หรือรายการลงทะเบียนของนักศึกษา

ตัววางแผนใหม่อยู่ใน `server/src/curriculum/` ใช้หน่วยกิตจริง รวมวิชา0หน่วยกิตที่ต้องผ่าน วิชาก่อนเรียน/เรียนร่วม จำนวนวิชาขั้นต่ำ วิชาโทที่เติมหน่วยกิตในสาขาเดียวกัน และฝึกงานที่ต้องได้รับอนุมัติ วิชาเดียวไม่นับซ้ำสองหมวด ระบบถามให้เลือกแผน วิชาโท หรือชุดภาษาก่อน ไม่เลือกแทนนักศึกษา และไม่อนุญาตให้ติ๊กข้ามข้อขัดแย้งในเอกสาร

เกณฑ์จบตรวจครบทุกหมวดและกิจกรรมบังคับ ไม่ดูเฉพาะยอดหน่วยกิต เสนอได้ไม่เกิน22หน่วยกิตในเทอมปกติและ9ในฤดูร้อน วิชาที่มหาวิทยาลัยกำหนดให้เรียนฤดูร้อนยังคงอยู่ฤดูร้อน แผนอนาคตระบุว่าต้องรอยืนยันการเปิดสอน และการฝึกงานที่รออนุมัติแสดงเงื่อนไขไว้

หน้าเลือกหลักสูตรและตั้งค่าเลือกส่วนกลาง/ภูมิภาคกับปีที่เข้าศึกษาได้ หน้าเส้นทางแสดงข้อกำหนดจริง แหล่งอ้างอิง และตัวเลือกวิชาที่ต้องการ การเปลี่ยนหลักสูตรเก็บผลการเรียนและวิชาที่ลงไว้ทั้งหมด แต่คำนวณว่าใช้กับหลักสูตรใหม่ได้อย่างไร

`regional_term_offerings` เก็บตารางสอบภูมิภาค2/69 จำนวน206รายการจากคู่มือ `20261008_269PV_Manual.pdf` แยกจากส่วนกลาง วิชาเก่าบางรายการไม่มีหน่วยกิตที่ตรวจสอบแล้ว จึงเก็บวันสอบไว้โดยไม่สร้างหน่วยกิตขึ้นเอง วิชาที่จำเป็นต่อหลักสูตรใหม่ทั้งสี่มีข้อมูลครบ ตารางบรรยายภูมิภาคยังตรวจไม่ครบ จึงแสดงว่ายังไม่ยืนยัน แทนการใช้ตารางส่วนกลาง เวลาและวันe-Testingใช้ของส่วนที่นักศึกษาเลือก

ตรวจการอัปเกรดฐานข้อมูลโดยเทียบหลักสูตรบริหารเดิม10หลักสูตรและสมาชิกวิชา819รายการ รวมทั้งผลการเรียน โน้ต และการลงทะเบียนก่อน/หลัง ตรวจแผนครบ58แผนและวิชาโทครบ50แบบ รวมถึงการไม่ซ้ำวิชา ขีดจำกัดหน่วยกิต และเงื่อนไขก่อนเรียน ใช้ฐานข้อมูลตัวอย่างในการทดสอบ ไม่ใช้ข้อมูลส่วนตัวจากระบบจริง


## Phase83: remaining RU programme research and import

Migration072 adds six programmes and15 tracks from separately versioned `remaining-*.json` public-source bundles. The catalogue now has57 programmes:53 central and four regional.47 use requirement trees, with73 tracks and50 shared minors. Existing070/071 are immutable, and071's generator explicitly excludes later bundles. `build-remaining-import.py` imports only new public definitions/course corrections and source-supported rule replacements; student data and original programme definitions remain intact. `load-bundles.ts` applies the same corrections to source-based validation, including existing minor rules.

Japanese's official full curriculum resolves its elective-cell error. MathsMTH3610 is corrected from current registrar evidence. The approved Physics2565 curriculum plus historic cohort-limited codes resolve its introductory labs: current lectures must be passed before labs, satisfying the stricter registration timing. Its explicitPHY4508/PHY3508 mapping supports the current project prerequisite. These lecture-before-lab rules also apply to existing Chemistry, Biology and General Science requirements. Psychology, Food Technology and Agriculture's Animal track remain held; each unresolved optional course has a source-backed block rather than an invented approval waiver.

`CourseRule.whenRequirement` scopes a rule to a selected resolved leaf or its slash-delimited descendants. Resolution filters inactive rules before dependency and approval discovery; eligibility also checks the scope defensively. Agriculture offers normal electives, apprenticeship counted in major electives, or apprenticeship counted in free electives. Only the last route requires80 earned credits or actual department approval; all placement pairs retain their co-registration and instructor-consultation requirements. Concurrent/registered credits never substitute for earned credits.

After constructing a plan, the engine may remove a redundant automatic course that is unallocated in the final degree. It preserves passed/current/registered/preferred courses, checks degree completion, and rechecks every subsequent registration including existing current registrations. Removal cannot break a prerequisite, co-requisite, earned/registered/subject-credit threshold, or introduce a new approval condition. Final category/extra-course labels are reconciled with the final allocation. This avoids a1-credit filler being left behind when a later whole course fills its pool, while retaining genuine preparation such asMTH1101.

Validation:1305 tests in115 files; build and both typechecks; all73 tracks complete with source rules and credit caps; all50 minor plans complete without double counting; Agriculture's six track/route combinations, immutable student records across071→072, and desktop/390px mobile UI flows. Detailed official URLs, original-page evidence, hashes and outstanding questions are in `docs/research/remaining-programmes-2026-12-04/`.

สรุป: เพิ่ม6หลักสูตรจากเอกสารทางการ แยกเงื่อนไขฝึกงานตามวิธีนับหน่วยกิต และตัดเฉพาะวิชาที่แผนใส่เกินโดยไม่ทำให้เงื่อนไขการเรียนเสีย ส่วนที่ยังตรวจสอบไม่ได้มีเหตุผลบอกไว้ และข้อมูลเดิมของนักศึกษาไม่ถูกแก้ไข


## Phase 84: editable past courses and earlier entry years

RU enrolment offers the current academic entry year and four preceding years, read from the configured current term rather than the calendar year. `GET /api/catalog/entry-years` supplies the shared choices. A profile can be saved with `finish_onboarding: false` before opening course history; finishing onboarding is a separate save. Existing older entry years can be retained. An unsupported curriculum cohort no longer prevents account setup, but its requirements, recommendations, degree progress and graduation-cost projection remain unavailable. The actual entry year is preserved; no current curriculum is silently applied to an older student.

`PassedPicker` is a term-first editor available in onboarding, Term Trail and the current-course picker. A student chooses an academic year and regular or summer term once, then searches the full course catalogue by code, Thai name or English name. Exact code entry ignores spaces and supports Enter. Review groups records by term, supports moving a course or a whole group, removing and undoing, and assigning a term to older undated records. Explicit Save commits the draft; Cancel/Escape asks before discarding unsaved changes. Summer is labelled by its academic year. Historical offering archives do not restrict which known courses students may record.

Migration 073 adds nullable `passed_courses.term_id` and removes only the enrollment-to-timetable foreign key, retaining course/user constraints, existing results and ownership. A historical result therefore needs no invented timetable row. `GET/PUT /api/trail/history` shares the existing result ledger with both planners and grades; `GET /api/trail/history/summary` supplies the history cards. Replacements validate the entire request and compare a revision inside one transaction. Current/future passes are protected, failed attempts remain intact, and changing a historical term preserves its grade. One exact course code earns credit and contributes to GPA once; an unknown grade adds no GPA points. The grades screen can display historical terms absent from `plan_terms`. Editing a different attempt never removes a dated earlier pass.

History feeds earned credits and prerequisite/registration evidence for verified degree plans. Degree allocation remains separate from the sum of recorded credits, and programme/minor requirements decide which credits count toward graduation. No new course-code equivalences are inferred. `docs/research/past-term-sources-2026-12-05.json` records the official archive coverage and unresolved links; this feature does not import every archived timetable or verify every historical programme revision.

Regression coverage includes migration preservation, atomic invalid/stale saves, account isolation, term moves/removal, summer history without a timetable, grade preservation across attempts, unknown grades, planner recalculation, rolling entry-year choices, draft onboarding, unsupported-cohort guards and client search/grouping helpers. Browser checks cover the onboarding-to-Trail journey and desktop/mobile editing.

## Phase 85: cross-programme curriculum audit

The versioned catalogue and current-term picker use `curriculumCatalogue`, built from the same resolved requirement groups and campus restrictions as degree progress. Required, minor and free-elective membership no longer comes from legacy BBA categories on the global course table. Responses carry stable group IDs and bilingual names; the picker displays those groups and marks Trail suggestions within them. Previously saved courses remain removable even when absent from the selected campus's current offering list, with an explicit unlisted status and no borrowed timetable or exam. Unsupported cohorts still receive no unverified requirements.

An explicitly saved credit limit disables the legacy BBA planner's target-based downshifting; untouched profiles retain their gentle default. Requirement resolution preserves Agriculture's known 15-credit major / 6-credit free split while its apprenticeship route remains undecided. Summer slots in a sample plan are recommendations, separate from source-backed summer requirements. Unplaced pools report actual course/eligibility/offering blockers. Free suggestions prefer the student's major and minor subjects over unrelated alphabetical defaults.

After initial allocation, a bounded elective repair can replace automatic whole-course combinations or their unnecessary preparatory dependencies. It protects passed, current, registered and preferred courses, preserves every completed requirement, and replays prerequisites, co-requisites, approvals, campus/term offerings, actual exam clashes and term caps before accepting a smaller combination. This addresses Biology, Physical Education, regional Communication and optional Chemistry overfill without altering verified course credits. Chemistry's eight-stage prerequisite chain remains binding.

Migration 074 corrects 20 Thai course display names, with central/regional aliases and exact-page evidence in `docs/research/course-name-audit-2026-12-05.json`. Migration 075 changes only faculty/group labels; source builders retain the same descriptive labels. Migration 076 removes unsupported summer-only restrictions for COS3110/MTT3901 using official regular-term registrar listings and adds COS3110's documented 100-earned-credit condition. ENV3901's formal summer fieldwork requirement remains. Exam dates, lecture data, programme totals, fees and student records are preserved.

`server/test/audits/programmePlans.ts` audits a fresh in-memory database at 18/21/22 credits with summers off/on. The recorded 57-programme / 83-track matrix contains 498 cases: 495 finish at the official total; the three summer-disabled Environmental Science cases explicitly require ENV3901 fieldwork. No case exceeds its term cap, no completed plan has unnecessary extra credits, and every catalogue matches its curriculum groups. Static enumeration covers 1,869 coherent named-choice configurations separately; larger legitimate minor requirements are recorded rather than truncated. Results and selections are in `docs/research/programme-plan-audit-2026-12-05.json`.

## Phase 86: independently adjustable term credit limits

Trail's existing goal controls now include a term-by-term editor, also opened from each future term card and an unregistered current term. Students edit a draft, cancel it, or explicitly confirm and save. Each regular term accepts an integer ceiling of 9–22 credits; a summer accepts 0–9, with zero meaning skip that summer. Resetting a term removes only its override. The editor includes gaps and saved limits even when a shortened plan no longer has a course card for that term. Registered current-term courses remain editable through the existing course picker. Thai/English copy, theme tokens, bottom-sheet/modal layout, keyboard focus and touch targets follow the existing site.

Migration 077 adds `user_profiles.trail_term_limits`, defaulting to an empty JSON object. `PUT /api/trail/term-limits` validates and replaces the student's full override map, and returns the recalculated Trail payload in the save response. It accepts current/future academic terms up to 48 term positions ahead and rejects invalid values before writing. Past overrides are excluded from active input after rollover. A newly changed current limit below registered credits is rejected; an unchanged older limit does not block unrelated future edits if the student has since manually chosen more courses. Results, grades, registrations, global limits, graduation targets and summer preferences are preserved. Profile-based account export/reset/deletion already include this field.

Both planners use `termCreditLimit` for placement, earliest-finish comparisons and curriculum replacement replay. An individual override can be higher or lower than the default. Global summer-off still suppresses summers; skipped summer rows remain visible between study terms. Required summer fieldwork, prerequisites, co-requisites, approvals and exam/offering constraints are unchanged. Untouched legacy profiles retain gentle target-based pacing for uncustomized terms; an inactive summer override does not increase their regular workload.

Successful shared planning mutations notify subscribed screens through `planningChanges.ts`. Trail updates directly from its save response; Today summaries, current-course recommendations, grades, progress and study plans refresh their dependent data. Account-scoped cross-tab invalidations carry only the account identifier and mutation path. Failed saves do not notify. Stale requests cannot overwrite newer summaries or recommendations; user-edited course ticks survive a recommendation refresh, while untouched default selections follow the new suggestions. Actual registration counts remain distinct from suggested-course counts. A saved future-term limit becomes the current-course recommendation limit when the configured term advances.

Regression tests cover mixed limits, skipped/partial summers, higher-than-default terms, eligibility and replacement replay, default pacing, strict API validation, account isolation, export, registered/passed-course preservation, recommendation consistency and term rollover. Run `npx tsx server/test/audits/programmePlans.ts --mixed-term-limits --output /private/tmp/term-load-audit.json` for the full 83-track varied-load matrix, alongside the existing default-limit matrix.

## Phase 87: required programme tracks and public RU video links

The programme catalogue exposes each versioned programme's named tracks. Onboarding and Settings render a required bilingual major/study-track selector directly under Programme for a supported multi-track cohort. `PUT /api/profile` validates and saves the programme and track atomically; changing either resets only dependent curriculum choices, approvals and preferences. A draft can still be saved before onboarding is finished. Programmes with one track need no extra choice, and older, unverified cohorts retain their actual entry year and course-history flow without receiving an unverified curriculum.

`GET /api/term-courses` distinguishes `CHOOSE_TRACK`, `UNSUPPORTED_COHORT` and `READY`. Today and the course picker explain the missing track and open Trail with its track selector focused. Successful curriculum/profile saves use the existing planning invalidation events to refresh courses immediately. A change of programme or track discards stale picker ticks; a normal recommendation refresh still preserves the student's unsaved ticks.

`onDemand.ts` indexes public metadata from `https://ondemand.ru.ac.th/courses/`, independently of the sub-demo transcript catalogue. Each complete refresh reads the configured current academic term and its immediately preceding term, with all faculties/organizations included in each list request; source campus labels distinguish central and regional offerings. Known overseas/nursing offerings are counted for pagination integrity but excluded from the supported campus index. `BRIEFING_` marks regional summaries, combined labels yield each exact course code, and section suffixes never become course codes. A title mentioning a different code is not treated as an alias.

Migration 078 adds only public index entries and refresh metadata. In production an hourly local check claims a persistent 24-hour attempt guard before any network request. Requests identify Termtrail, check robots rules, run serially with a delay and timeout, reject redirects and non-list paths, and bound response bytes. Both terms must pass term, count, pagination and code checks before a single transaction replaces the previous index. Failure retains the last successful entries and update date, including across restarts; no student request triggers a refresh. The offline `onDemandImportCli.ts --db /absolute/app.sqlite --snapshot /absolute/public-snapshot.json` command installs an already captured public snapshot and only migration 078 in one transaction, preserving the same daily guard.

The authenticated `/api/ondemand?codes=...` route and `/api/lectures` additions return links, counts, campus, term and index freshness. Current-term videos take precedence; previous-term fallback is labelled. Regional students see regional briefing links before central links within the selected term. Notes course cards and the saved lecture reader open RU course pages in a new tab. A verified empty result says no upload was found for this term and offers RU search; a failed/stale/unverified index instead says availability cannot yet be confirmed. The last successful update date is displayed in Bangkok time. There is no On Demand media fetch, proxy, embedding, transcription, login or password handling. Existing sub-demo transcripts, summaries, lecture counts and access rules are unchanged.

Tests cover all 11 multi-track programmes, atomic validation and preservation, immediate picker readiness, unsupported cohorts, real public-list HTML parsing, combined codes, campus ordering, zero-lecture and absent results, prior-term fallback, bounded failures, duplicate/concurrent daily attempts, complete-index replacement, offline import rollback, API/UI freshness messages and ACC1103's ten original transcript/summary records. Public-source metadata and the six example link checks are recorded in `docs/research/on-demand-links-2026-12-05.json`.

## Phase 88: launch-readiness corrections

Historical degree verification no longer gates current-term enrollment. `UNSUPPORTED_COHORT` still means no automatic graduation plan, invented requirements or current-cohort track, but the picker lists every published course for the student's campus under a neutral offered-this-term group. Saving validates actual campus availability, known credits, already-passed courses and ordinary term caps. Today and unavailable Trail views provide an editable course button with the graduation-planning limitation; timetable, exams and reading plans continue to use those saved selections. Supported degree groups and required-track behavior are unchanged.

The complete registrar record contained 659 current central offerings missing from the app's smaller degree catalogue. Migration 080 adds their exact English titles/credits and only their missing lecture/exam rows. Migration 081 supplies the remaining six regional course records from exact-code official documents, without inferring old/new equivalence. The resulting picker covers all 2,762 central and 206 regional offerings. New `catalogue_only` metadata excludes these newly exposed courses from open-ended degree suggestion pools until programme eligibility is verified, while explicit source-defined requirements and actual earned-credit records can still use their known metadata. Existing course names, credits, timetable/exam rows, fees and student records are preserved; migration tests compare every previous row.

The prerequisite engine already supported earned-credit gates, but COS4105's registrar requirement was absent. Additive migration 079 and the reproducible registrar bundle introduce 38 verified conditions, including COS4105's 120 earned credits. Previously proposed concurrent courses also incorrectly contributed to prior-registration credit thresholds; only actual registration history and earlier planned terms now contribute. One bounded rebuild can delay a credit-gated project instead of retaining unnecessary automatic filler courses, but must preserve protected selections, degree completion, all original approval conditions, prerequisites, offerings and caps against the full catalogue. The note audit records scanned conditions and unresolved source conflicts explicitly.

The prior worker activated new files without refreshing an already open JavaScript page. The app now observes worker changes and a deterministic public build marker, checking again on resume, reconnection and periodically. A bilingual new-version prompt reloads only after an explicit click, confirmed activation and online availability; open notes/editors and unsaved work defer reload. There is no cache/account clearing or forced reload in other tabs. The worker retains automatic activation for compatibility with pre-fix installs. Already open pre-fix pages need one ordinary reload to receive this new prompt; a hard reload is unnecessary. Real built-worker tests cover previous/current/next releases, including an HTML-only release, offline deferral, accounts and drafts.

Note, course and material quizzes previously preserved the model's answer ordering. New MCQs now validate four distinct choices and exact answer membership, then undergo a server-side Fisher–Yates shuffle once before storage and display. The correct answer remains server-side text, so resumed order and grading agree; existing questions, attempts and short answers are unchanged. Tests exercise all 24 permutations, both generation routes, malformed-output recovery and correct/wrong grading without answer leakage.

Notes guidance now points to the On Demand buttons. A centrally selected course retained after switching campuses (reproduced with DBC3111 and CHI1001) receives `UNLISTED` and its own clear picker section rather than a null or fabricated degree category; other saved courses outside requirements receive `OTHER`. Current supported regional offerings retain their curriculum categories. Central fee amounts were traced independently to official documents, with exact pages and regular/summer distinctions recorded; no fee calculations changed. Source evidence and browser checks are in `docs/research/launch-readiness-2026-12-05/`.

## Phase 89: credit allocation and final-year planning

Legacy BBA progress previously derived passed credits as total minus remaining minus raw current registration. Remaining requirements already capped each GE choose-group, so a second alternative created a negative passed balance. `allocateTrailCredits` now assigns actual passed courses first and current courses second, honoring explicit group counts and category quotas. `credits.done` and `credits.thisTerm` are degree-applied credits; `creditAllocation` separately reports recorded/registered, applied and excess credits, with exact courses and reasons. Actual registrations, academic history and grades remain untouched. In-list quota overflow stays excess because the legacy source does not authorize automatically reassigning it to FREE. Verified outside-major courses retain exact credits and passed/current identity for free-elective allocation. The same allocation supplies degree-category progress and automatic planning; actual registered load still occupies the term cap.

The picker receives source-defined `choiceGroups` and course credits from `/api/term-courses`. Legacy groups use programme membership, `courses.choose_group` and `course_groups.choose`; versioned groups use resolved explicit `maxCourses`. Unsupported cohorts receive no invented quotas. Thai/English warnings update with unsaved selections, include passed alternatives, and explain how many courses count within that group while allowing actual registration to be saved. Trail distinguishes raw registration from applied/excess credit and retains every course in timetables, exams and reading plans.

Source plan years previously affected ordering only; future approvals also treated Senior Standing as immediately obtainable, and zero-credit activities fit any early term. `planningStage.ts` now supplies a shared automatic-planning maturity policy: academic year four from the actual entry year, OR at least the ceiling of 75% of the selected degree already completed before the planned term. This is explicitly labelled application guidance, not an official RU-wide prerequisite: no universal numeric Senior Standing definition was verified. Signals are source year-four placement, explicit Senior Standing, advanced 49xx codes and verified 4xxx capstone titles. Ordinary 3xxx preparation is not inferred to be final-year work. Generic GE/FREE placeholder slots are not delayed merely by their printed year.

Versioned and legacy planners apply that guidance without changing legal registration validation. Source prerequisites, stronger credit gates and conditional AND/OR rules remain binding. Only actual source-permitted instructor consent or confirmed Senior Standing can override the maturity guidance; hypothetical future approval or unrelated lab/placement consent cannot. Prior completed degree allocations establish standing; concurrent proposals and unrelated excess credits do not. Existing current registrations remain protected. Optimizer pruning, substitutions and bounded rebuilds recheck the policy, including zero-credit requirements. Original PDFs show GEO4900 and CCS4508 in year three, semester two; their source metadata remains unchanged, with advanced-work planning handled separately.

Tests reproduce all ten BBA majors, historical MKT2101 adding exactly three passed credits, quota warnings and retained excess courses. The final-year audit compares all programmes and tracks with fixed pre-fix goals at default/18/21/22 credits, with and without summers; a separate matrix covers individual-term limits. Browser checks cover Thai mobile/English desktop, live warnings, history saves, and the exact old production bundle upgrading through the existing new-version banner while preserving drafts and login. Source pages, test results and release evidence are recorded in `docs/research/credit-and-final-year-2026-12-05/`. The client source change automatically produces a new deterministic bundle/version marker; no manual cache clearing or extra service-worker change is needed.


## เตรียมส่งขึ้นสโตร์ — 6 ธันวาคม2569

ไอคอนใช้รูปหนังสือเดิมจาก SVG ชุดเดียวกัน `scripts/make-icons.mjs` สร้างภาพ iOS ขนาด 1024 พิกเซล
แบบปกติ พื้นหลังโปร่งใสสำหรับโหมดมืด และภาพระดับสีเทาสำหรับโหมดปรับสี โดยระบบเป็นผู้ตัดมุม
Android แยกพื้นหลัง รูปสี และรูปสีเดียวไว้ในเลเยอร์ 108dp จัดรูปกลางวงปลอดภัย 66dp
ภาพสำหรับหน้า Google Play เป็น PNG 512 พิกเซล 32 บิต sRGB ไม่มีเงาหรือมุมที่ตัดไว้ล่วงหน้า
เทสต์ `iosIconAssets.test.ts` และ `androidIconAssets.test.ts` ตรวจไฟล์จริง ขนาด ความโปร่งใส และตำแหน่งรูป
ตั้ง App Store Connect ให้พร้อมเผยแพร่เฉพาะประเทศไทยแล้ว ไม่เพิ่มประเทศใหม่อัตโนมัติ
ส่วน Google Play ยังรอ Google ตรวจยืนยันตัวตน จึงยังสร้างแอปใน Console ไม่ได้ การสร้างไฟล์สำเร็จไม่ใช่การเผยแพร่ขึ้นสโตร์

แบบทดสอบบันทึกลำดับตัวเลือกไว้ตอนเริ่มทำ เปิดใหม่แล้วไม่สลับอีก เฉลย คะแนน และสถิติอ้างอิงลำดับเดียวกัน
ข้อสอบจำลองเก่าคงลำดับเดิม ส่วนการปรับคลังข้อสอบมีสำเนาข้อเดิมให้ประวัติที่ทำแล้ว
ตรวจการกระจายเฉลยไม่ให้ตำแหน่งใดเกิน35% ตอนสร้างและนำเข้าคลัง

ปุ่มรายงานแสดงคู่กับคำอธิบายและหน้าทบทวนด้วย ตั้ง `AI_REPORTS=on` เพื่อเปิดใช้
`STORE_FEATURES_FROM=2026-12-07` รอถึงเที่ยงคืนวันที่7ตามเวลาไทยก่อนเปิดรายงานและช่องทางเข้าสู่ระบบสำหรับสโตร์
บัญชีผู้ตรวจแอปมีตัวอย่างสมมติส่วนตัวเมื่อเปิด `REVIEW_SAMPLE_DATA=on` และยังต้องอ่านประกาศความเป็นส่วนตัวเอง
Sign in with Apple ยังต้องมีคีย์ที่ถูกต้องจาก Apple และผ่านการทดสอบบนเครื่องจริงก่อนส่งตรวจ

บัญชีที่เข้าได้ด้วย Apple เท่านั้นจะไม่ถูกส่งเมลเตือนหรือลบเพราะยังไม่อ่านประกาศขณะที่ Apple เข้าไม่ได้ ระบบเลื่อนกำหนดตามเวลาที่ถูกขัดขวาง โดยไม่ส่งข้อมูลนักศึกษาไปตรวจสอบ

ตามที่เจ้าของขอวันที่ 6 ธันวาคม หน้า AI ช่วยเรียนในตั้งค่าแยกคำอธิบายเป็นข้อมูลที่ส่ง วัตถุประสงค์ เวลาที่ส่ง และการปิดใช้ ระบุว่าเป็นเนื้อหาที่สร้าง เพิ่ม หรือเลือกใช้ในแอป รวมเอกสารที่อัปโหลดและคำตอบแบบเขียน อธิบายการสรุป แปลงลายมือ วาดแผนภาพ สร้างและตรวจแบบฝึกหัดครบ และบอกว่าบางงานเริ่มเมื่อบันทึก เปิดใช้ฟีเจอร์เดิมทั้งหมดตามเดิม ไม่มีการเปลี่ยนข้อความนโยบายหรือประกาศขอความยินยอม

หน้าเว็บแสดง App Store และ Google Play ว่าเร็ว ๆ นี้ พร้อมคำอธิบายร่วมใต้ปุ่มทั้งคู่ วันและเวลาที่พร้อมดาวน์โหลดขึ้นอยู่กับ Apple และ Google ตามลำดับ ระหว่างรอให้สร้างบัญชีบนเว็บไซต์เมื่อเปิดรับสมัคร ไม่มีลิงก์สโตร์ที่ยังไม่อนุมัติ และส่วนนี้ไม่แสดงในแอปโทรศัพท์

เจ้าของยืนยันให้อธิบาย AI แบบเดียวกับหน้าตั้งค่าในนโยบายทั้งไทยและอังกฤษด้วย ก่อนฉบับแรกมีผลวันที่ 7 ธันวาคม 2569: เนื้อหาที่สร้าง เพิ่ม หรือเลือกในแอป รวมถึงเอกสาร คำตอบแบบเขียน และการสร้างแผนภาพ ไม่มีการเพิ่มข้อมูลหรือวัตถุประสงค์ใหม่ในการประมวลผล อัปเดตลายนิ้วมือของข้อความทั้งฝั่งแอปและเซิร์ฟเวอร์ เพื่อไม่ให้การรับทราบข้อความเดิมนับเป็นการอ่านข้อความใหม่ ข้อความเรื่องข้อมูลจาก Google ยังคงอยู่ในนโยบาย แต่นำประโยคแยกออกจากหน้าเข้าสู่ระบบตามที่ขอ

## Thai-primary store listings and screenshots — 6 December 2026

`native/ios/store/APP_STORE.md` and `native/android/store/LISTING.md` are the public-copy sources. Marker-based fields export through `scripts/export-store-listings.mjs` into `native/store-listing/`; its `--check` verifies the generated text. Listing tests enforce store length limits and coverage/AI-consent qualifications. Thai is the primary listing language; English remains secondary.

Current screenshots are real application UI rendered with fictional student data, using the current client build and the normal local APIs. `native/scripts/store-demo.mts` creates a separate database/uploads/build copy under `/private/tmp`, blanks external-provider credentials, binds localhost only, and disables service-worker registration in the copied build. It does not automate a browser or modify production. Privacy acknowledgement is performed through the UI. Authored sample notes are original synthetic content; screenshots do not expose real students or the restricted RU lecture bank. The four Thai sets are 1206×2622, 1320×2868, 2064×2752 and 1080×1920 JPEGs; previous Android PNGs are archived separately and excluded from the upload pack.

The App Store text and screenshot uploads are draft product-page materials, not a review submission. Google Play app creation remains blocked by account identity verification. The prepared listing does not establish that Apple sign-in, reviewer access or physical-device release checks have passed.

## Phase 91: historical curricula and course editing — 6 December 2026

Historical documents are now executable degree definitions. Additive migrations083–086 preserve the released current definitions and all student records, while supplying full `cohortVariants` for changed requirements and extending ranges only where the annual handbooks agree. `programmeDefinition` selects by actual admission year and, when specified, admission term. The official supplementary2/2567 handbook establishes the revised Health/Physical and Industrial/Agriculture programmes from term2, not term1. Their `entryFromTerm` boundary is enforced by the profile API and the Onboarding/Settings selectors. Changing admission year or term clears dependent curriculum choices, approvals and preferences, never actual registrations or results.

Historical minors are selected from the shared registry by admission year; programme-specific `minorOverrides` remain available for campus-specific rules. Historical `globalRuleOverrides` replace later handbook rules for the same code while retaining current `registrar-*` registration restrictions. Unresolved contradictory prerequisites retain explicit reasons. `courseOverrides` preserve source-documented credit differences without rewriting the university-wide current course, notably VEM3011 at4credits in the2565–66 Industrial degree versus3 in the current catalogue. Degree allocation, history, results, GPA, saved-plan totals, current-course displays, registration caps and e-Testing use the applicable credits.

Central offering history includes the union of every imported `course_offering_history` and `term_offerings` row, deduplicated by course and term. Regional schedules remain separate. Explicit historical curriculum codes can earn credit even when absent from current offerings; future placement still needs verified availability. The history editor searches the entire imported catalogue and offers the four-year window of regular and summer terms for all57 programmes, independently of whether a historical timetable exists. An academic term label is not a claim to have archived teaching/exam times for that term.

Two course-editor defects were reproduced and corrected: clicking a nested history dialog bubbled through the outer backdrop and closed the current-course editor, and closing that dialog reloaded server selections over an unsaved draft. The backdrop now handles only direct backdrop clicks; a fresh options response reconciles the draft and removes newly passed/unavailable courses. Searches accept spaced course codes. Free-elective fallback pools no longer issue misleading select-one warnings against compulsory/GE courses; genuine quota warnings remain. Alternative teaching sections are described as alternatives rather than a misleading zero-hour preview.

Onboarding explicitly collects the enrollment year and term. A shared academic-period comparison (`1`, `2`, summer, next year) displays the history step only for earlier entrants or students with saved history. Current-term entrants proceed to this term’s courses; their empty history card/button is also hidden in Trail and the course picker. The history-summary API supplies the saved admission period and the server’s current academic term, so all entry points agree and become available after term rollover. Saved history remains editable even after admission-detail corrections; loading does not flash an ineligible button. Buddhist, Gregorian, abbreviated and Thai-digit years are normalized consistently.

The Thai mobile-web Law2567 test saved and reopened three historical passes (7credits), edited an unknown term into2/2567, retained a current-course draft through the nested dialog, and saved LAW1106. Degree totals became7passed,3current and130remaining of140; timetable and exam details matched the imported current offering. Screenshots are local build artifacts under`native/build/law-2567-qa/`. The user guide is`docs/PAST_COURSES_GUIDE_TH.md`. Reproducible source audits and the all-programme18/21/22 runtime matrix are under`docs/research/`; no production student account was used.

The full test suite uses at most four workers because each database fixture applies the historical source migrations. Unbounded concurrent workers caused unrelated clock/retention tests to exceed their existing timeouts; assertions and timeouts remain unchanged. The offline matrix runs from`server/test/audits/historicalCohorts.ts`. The public Python curriculum builder can only create a literal in-memory database and denies ATTACH; the student-transcript protection test enforces that narrow exception and retains the AI generator’s original guard.

## Full launch-list follow-up — 6 December 2026

Store configuration remains date-gated until 7 December Bangkok. The dedicated Apple key is outside source/data directories with owner-only permissions; provider verification uses the existing deliberately invalid authorization-code probe, never student credentials. Apple Developer's native capability, Services ID, callback and relay senders were verified; App Store review credentials are saved privately. Public configuration must remain false before activation. Google Play identity verification and post-activation phone/report tests are external outstanding work.

`clientFallback.ts` is the production SPA fallback. Unknown `/.well-known/*`, root Apple association, API and asset paths return 404 rather than index HTML; service-worker navigation exclusions match. Native `RuLink` top-level navigation invokes Capacitor's existing external-browser handler. RU's retired exam-search endpoint is replaced by its observed HTTPS destination; registrar HTTP remains external where TLS fails.

`offeringWarnings.ts` interprets explicit registrar registration clauses only. Warnings are advisory and retain original source notes; prerequisite, faculty-quota and ambiguous clauses never become hard eligibility rules. `noScheduledLectures` lists chosen courses only when the campus timetable explicitly says no lecture, preserving unknown/unverified statuses and other-university isolation. Migration087 changes only guarded course-name fields: 107 sourced Thai titles and 553 empty Thai placeholders. `courseName` and legacy server aliases preserve English fallback across course, schedule, study and export displays; source offering text is unchanged.

Lecture/mock runtime and offline authoring recognize more Thai aggregate and numeric reference variants. New note/course/material MCQs must include a nonblank, source-based explanation before any question is committed. Historical missing explanations remain unchanged and visibly unavailable. Full source/validation record: `docs/research/FULL_FIX_LIST_2026-12-06.md`.

Currently offered catalogue-only courses remain searchable in the term picker under OTHER with explicit unverified degree eligibility. They never broaden curriculum groups, catalogue eligibility or graduation allocation. The Law 2568 browser test verifies ACC2133 before selection, its cohort warning, saved registration, unscheduled lecture and faculty-arranged exam; the exact three-course history retains nine recorded but six degree credits. The combined validation passes 1,960 tests in 162 files plus the production build.

### 6 December recheck: launch date and older-cohort progress

`signupSchedule.ts` evaluates the public-beta opening at midnight Bangkok per request. Authentication and invitation middleware no longer capture the closed state at startup. Final-stage automatic planning uses projected degree credits, not elapsed calendar years, and waits for compulsory courses in earlier handbook years. `CourseRule.plannedTerms` constrains automatic placement separately from registrar eligibility; Materials training is planned in summer. Migration 089 records verified code errata without altering student records. Explicit historical regional requirements supplement the recent offering index. See `docs/research/RECHECK_2026-12-06.md` for evidence and the CMS3207 corequisite-source reconciliation.
