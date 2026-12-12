-- Migration 130: Verified Ramkhamhaeng University (RU) regular, late, add/drop, retake, and
-- summer registration windows for Term 2/2569, Retake 1/2569, and Summer S/2569 (Central & Regional).
--
-- Verified directly from the official signed RU Registrar academic calendar announcements
-- (ประกาศมหาวิทยาลัยรามคำแหง วันที่ 19 พฤศจิกายน 2568):
--   - Central:  http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf
--   - Regional: http://www.regis.ru.ac.th/document/calendar/20251124_2S69PV.pdf
--
-- Used by server/src/calendarFeed.ts (ICS calendar subscription + VALARM alerts) and
-- server/src/universityReminders.ts (Reminders, Today, in-app Calendar, and Push alerts).
-- Only officially published dates are included; times are left NULL unless printed in the notice.

CREATE TABLE IF NOT EXISTS ru_registration_windows (
  id          TEXT PRIMARY KEY,
  term_id     TEXT NOT NULL,
  campus      TEXT NOT NULL CHECK (campus IN ('central', 'regional', 'both')),
  kind        TEXT NOT NULL CHECK (kind IN ('regular', 'late', 'add_drop', 'retake', 'retake_late', 'summer', 'summer_late', 'summer_add_drop', 'etesting_reg')),
  start_date  TEXT NOT NULL,
  end_date    TEXT NOT NULL,
  opens_time  TEXT,
  closes_time TEXT,
  title_th    TEXT NOT NULL,
  title_en    TEXT NOT NULL,
  note_th     TEXT NOT NULL,
  note_en     TEXT NOT NULL,
  source      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ru_registration_windows_campus ON ru_registration_windows(campus, start_date);

-- Central campus (ส่วนกลาง) — 2/2569, ซ่อม 1/2569, S/2569
INSERT OR REPLACE INTO ru_registration_windows (
  id, term_id, campus, kind, start_date, end_date, opens_time, closes_time, title_th, title_en, note_th, note_en, source
) VALUES
(
  '2-69:central:regular', '2/69', 'central', 'regular', '2026-11-17', '2026-11-30', NULL, NULL,
  'ลงทะเบียนเรียน ภาค 2/2569 (ส่วนกลาง)',
  'Course registration, term 2/2569 (Central)',
  'ลงทะเบียนเรียนนักศึกษาเก่า ภาค 2/2569 ทาง Internet และ RU REGIS App (17–30 พ.ย. 2569 · ไปรษณีย์ 17–23 พ.ย.) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Online course registration for continuing students, term 2/2569 via Internet & RU REGIS App (17–30 Nov 2026 · postal 17–23 Nov) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf'
),
(
  're1-69:central:retake', 'ซ่อม 1/69', 'central', 'retake', '2026-12-14', '2026-12-18', NULL, NULL,
  'ลงทะเบียนสอบซ่อม ภาค 1/2569 (ส่วนกลาง)',
  'Retake registration, term 1/2569 (Central)',
  'ลงทะเบียนสอบซ่อม ภาค 1/2569 ทาง Internet และ RU REGIS App (14–18 ธ.ค. 2569) · ค่าบำรุง 200 บาท + หน่วยกิตละ 25 บาท · ตรวจสอบเวลาปิดระบบและรายละเอียดที่ regis.ru.ac.th',
  'Online retake registration for term 1/2569 via Internet & RU REGIS App (14–18 Dec 2026) · ฿200 fee + ฿25/credit · Check cutoff times at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf'
),
(
  're1-69:central:retake_late', 'ซ่อม 1/69', 'central', 'retake_late', '2026-12-23', '2026-12-23', NULL, NULL,
  'ลงทะเบียนสอบซ่อมล่าช้า ภาค 1/2569 (ส่วนกลาง · มีค่าปรับ)',
  'Late retake registration, term 1/2569 (Central · late fee)',
  'ลงทะเบียนสอบซ่อม ภาค 1/2569 ล่าช้า (มีค่าปรับ) ทาง Internet และ RU REGIS App (23 ธ.ค. 2569 วันเดียว) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Late online retake registration for term 1/2569 (late fee) via Internet & RU REGIS App (23 Dec 2026 only) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf'
),
(
  '2-69:central:late', '2/69', 'central', 'late', '2027-01-05', '2027-01-06', NULL, NULL,
  'ลงทะเบียนเรียนล่าช้า ภาค 2/2569 (ส่วนกลาง · มีค่าปรับ)',
  'Late registration, term 2/2569 (Central · late fee)',
  'ลงทะเบียนเรียนนักศึกษาเก่า ภาค 2/2569 ล่าช้า (มีค่าปรับ) ทาง Internet และ RU REGIS App (5–6 ม.ค. 2570) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Late online course registration for continuing students, term 2/2569 (late fee) via Internet & RU REGIS App (5–6 Jan 2027) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf'
),
(
  '2-69:central:add_drop', '2/69', 'central', 'add_drop', '2027-01-25', '2027-01-29', NULL, NULL,
  'บอกเลิก–บอกเพิ่มกระบวนวิชา ภาค 2/2569 (ส่วนกลาง)',
  'Add/drop courses, term 2/2569 (Central)',
  'บอกเลิก–บอกเพิ่มกระบวนวิชา ภาค 2/2569 ทาง Internet (25–29 ม.ค. 2570) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Online add/drop period for term 2/2569 (25–29 Jan 2027) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf'
),
(
  'S-69:central:summer', 'S/69', 'central', 'summer', '2027-03-15', '2027-03-20', NULL, NULL,
  'ลงทะเบียนเรียน ภาคฤดูร้อน/2569 (ส่วนกลาง)',
  'Summer course registration, S/2569 (Central)',
  'ลงทะเบียนเรียน ภาคฤดูร้อน/2569 ทาง Internet และ RU REGIS App (15–20 มี.ค. 2570 · ไปรษณีย์ 15–19 มี.ค.) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Online summer course registration, S/2569 via Internet & RU REGIS App (15–20 Mar 2027 · postal 15–19 Mar) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf'
),
(
  'S-69:central:summer_late', 'S/69', 'central', 'summer_late', '2027-03-25', '2027-03-25', NULL, NULL,
  'ลงทะเบียนเรียนล่าช้า ภาคฤดูร้อน/2569 (ส่วนกลาง · มีค่าปรับ)',
  'Late summer registration, S/2569 (Central · late fee)',
  'ลงทะเบียนเรียน ภาคฤดูร้อน/2569 ล่าช้า (มีค่าปรับ) ทาง Internet และ RU REGIS App (25 มี.ค. 2570 วันเดียว) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Late online summer registration, S/2569 (late fee) via Internet & RU REGIS App (25 Mar 2027 only) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf'
),
(
  'S-69:central:etesting_reg', 'S/69', 'central', 'etesting_reg', '2027-03-30', '2027-04-02', NULL, NULL,
  'ลงทะเบียนสอบ e-Testing ภาคฤดูร้อน/2569',
  'e-Testing registration, summer S/2569',
  'ลงทะเบียนสอบ e-Testing ภาคฤดูร้อน/2569 (30 มี.ค.–2 เม.ย. 2570) ตามประกาศ สวอ. · ตรวจสอบรายวิชาและเวลาที่ easi.ru.ac.th',
  'e-Testing registration for summer S/2569 (30 Mar–2 Apr 2027) per RU e-Testing notice · Check courses & times at easi.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf'
),
(
  'S-69:central:summer_add_drop', 'S/69', 'central', 'summer_add_drop', '2027-04-05', '2027-04-07', NULL, NULL,
  'บอกเลิก–บอกเพิ่มกระบวนวิชา ภาคฤดูร้อน/2569 (ส่วนกลาง)',
  'Summer add/drop courses, S/2569 (Central)',
  'บอกเลิก–บอกเพิ่มกระบวนวิชา ภาคฤดูร้อน/2569 ทาง Internet (5–7 เม.ย. 2570) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Online summer add/drop period, S/2569 (5–7 Apr 2027) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69.pdf'
),

-- Regional campus (ส่วนภูมิภาค) — 2/2569, ซ่อม 1/2569, S/2569
(
  '2-69:regional:regular', '2/69', 'regional', 'regular', '2026-10-30', '2026-11-05', NULL, NULL,
  'ลงทะเบียนเรียน ภาค 2/2569 (ส่วนภูมิภาค)',
  'Course registration, term 2/2569 (Regional)',
  'ลงทะเบียนเรียนนักศึกษาเก่า ภาค 2/2569 ส่วนภูมิภาค ทาง Internet และ RU REGIS App (30 ต.ค.–5 พ.ย. 2569 · ไปรษณีย์ 30 ต.ค.–3 พ.ย.) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Online course registration for continuing regional students, term 2/2569 via Internet & RU REGIS App (30 Oct–5 Nov 2026 · postal 30 Oct–3 Nov) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69PV.pdf'
),
(
  '2-69:regional:late', '2/69', 'regional', 'late', '2026-12-02', '2026-12-03', NULL, NULL,
  'ลงทะเบียนเรียนล่าช้า ภาค 2/2569 (ส่วนภูมิภาค · มีค่าปรับ)',
  'Late registration, term 2/2569 (Regional · late fee)',
  'ลงทะเบียนเรียนนักศึกษาเก่า ภาค 2/2569 ส่วนภูมิภาค ล่าช้า (มีค่าปรับ) ทาง Internet และ RU REGIS App (2–3 ธ.ค. 2569) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Late online course registration for continuing regional students, term 2/2569 (late fee) via Internet & RU REGIS App (2–3 Dec 2026) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69PV.pdf'
),
(
  're1-69:regional:retake', 'ซ่อม 1/69', 'regional', 'retake', '2026-12-24', '2026-12-28', NULL, NULL,
  'ลงทะเบียนสอบซ่อม ภาค 1/2569 (ส่วนภูมิภาค)',
  'Retake registration, term 1/2569 (Regional)',
  'ลงทะเบียนสอบซ่อม ภาค 1/2569 ส่วนภูมิภาค ทาง Internet และ RU REGIS App (24–28 ธ.ค. 2569) · หน่วยกิตละ 25 บาท + ค่าสอบวิชาละ 60 บาท · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Online retake registration for regional students, term 1/2569 via Internet & RU REGIS App (24–28 Dec 2026) · ฿25/credit + ฿60/course exam fee · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69PV.pdf'
),
(
  're1-69:regional:retake_late', 'ซ่อม 1/69', 'regional', 'retake_late', '2027-01-04', '2027-01-04', NULL, NULL,
  'ลงทะเบียนสอบซ่อมล่าช้า ภาค 1/2569 (ส่วนภูมิภาค · มีค่าปรับ)',
  'Late retake registration, term 1/2569 (Regional · late fee)',
  'ลงทะเบียนสอบซ่อม ภาค 1/2569 ส่วนภูมิภาค ล่าช้า (มีค่าปรับ) ทาง Internet และ RU REGIS App (4 ม.ค. 2570 วันเดียว) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Late online retake registration for regional students, term 1/2569 (late fee) via Internet & RU REGIS App (4 Jan 2027 only) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69PV.pdf'
),
(
  '2-69:regional:add_drop', '2/69', 'regional', 'add_drop', '2027-01-11', '2027-01-14', NULL, NULL,
  'บอกเลิก–บอกเพิ่มกระบวนวิชา ภาค 2/2569 (ส่วนภูมิภาค)',
  'Add/drop courses, term 2/2569 (Regional)',
  'บอกเลิก–บอกเพิ่มกระบวนวิชา ภาค 2/2569 ส่วนภูมิภาค ทาง Internet (11–14 ม.ค. 2570) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Online add/drop period for regional students, term 2/2569 (11–14 Jan 2027) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69PV.pdf'
),
(
  'S-69:regional:summer', 'S/69', 'regional', 'summer', '2027-03-26', '2027-03-31', NULL, NULL,
  'ลงทะเบียนเรียน ภาคฤดูร้อน/2569 (ส่วนภูมิภาค)',
  'Summer course registration, S/2569 (Regional)',
  'ลงทะเบียนเรียน ภาคฤดูร้อน/2569 ส่วนภูมิภาค ทาง Internet และ RU REGIS App (26–31 มี.ค. 2570 · ไปรษณีย์ 26–30 มี.ค.) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Online summer course registration for regional students, S/2569 via Internet & RU REGIS App (26–31 Mar 2027 · postal 26–30 Mar) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69PV.pdf'
),
(
  'S-69:regional:summer_late', 'S/69', 'regional', 'summer_late', '2027-04-08', '2027-04-08', NULL, NULL,
  'ลงทะเบียนเรียนล่าช้า ภาคฤดูร้อน/2569 (ส่วนภูมิภาค · มีค่าปรับ)',
  'Late summer registration, S/2569 (Regional · late fee)',
  'ลงทะเบียนเรียน ภาคฤดูร้อน/2569 ส่วนภูมิภาค ล่าช้า (มีค่าปรับ) ทาง Internet และ RU REGIS App (8 เม.ย. 2570 วันเดียว) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Late online summer registration for regional students, S/2569 (late fee) via Internet & RU REGIS App (8 Apr 2027 only) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69PV.pdf'
),
(
  'S-69:regional:summer_add_drop', 'S/69', 'regional', 'summer_add_drop', '2027-04-19', '2027-04-21', NULL, NULL,
  'บอกเลิก–บอกเพิ่มกระบวนวิชา ภาคฤดูร้อน/2569 (ส่วนภูมิภาค)',
  'Summer add/drop courses, S/2569 (Regional)',
  'บอกเลิก–บอกเพิ่มกระบวนวิชา ภาคฤดูร้อน/2569 ส่วนภูมิภาค ทาง Internet (19–21 เม.ย. 2570) · ตรวจสอบรายละเอียดที่ regis.ru.ac.th',
  'Online summer add/drop period for regional students, S/2569 (19–21 Apr 2027) · Check details at regis.ru.ac.th',
  'http://www.regis.ru.ac.th/document/calendar/20251124_2S69PV.pdf'
);
