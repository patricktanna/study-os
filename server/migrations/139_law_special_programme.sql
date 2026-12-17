-- Migration 139: Add Faculty of Law Special Programme (โครงการนิติศาสตรบัณฑิต ภาคพิเศษ)
-- for both Central (หัวหมาก / วิทยาเขตบางนา) and Regional (สาขาวิทยบริการเฉลิมพระเกียรติฯ).
-- Verified against official RU Faculty of Law 140-credit LL.B. structure (30 GE + 104 Specific [92 required + 12 law electives] + 6 Free)
-- and RU Special Programme announcements (law.ru.ac.th, kan.ru.ac.th/law-admission-batch-15/, kk.ru.ac.th/?p=2934):
-- Block Course System with separate class and exam schedules from regular MR30.
-- Existing regular Central `law` and Regional `reg-law` are untouched.

INSERT OR IGNORE INTO programs (id, faculty_id, code, name_th, name_en, degree, total_credits, campus)
VALUES
  (
    'central-law-special',
    'fac-law',
    'central-law-special',
    'นิติศาสตร์ (ภาคพิเศษ)',
    'Law (Special Program)',
    'LL.B.',
    140,
    'central'
  ),
  (
    'reg-law-special',
    'fac-law',
    'reg-law-special',
    'นิติศาสตร์ (ภาคพิเศษ)',
    'Law (Special Program)',
    'LL.B.',
    140,
    'regional'
  );

INSERT OR REPLACE INTO program_structures (program_id, structure_json)
VALUES
  (
    'central-law-special',
    '{
      "totalCredits": 140,
      "coursePrefix": "LAW",
      "separateSchedule": true,
      "revisionNote": {
        "th": "โครงสร้างหลักสูตรนิติศาสตรบัณฑิต (ภาคพิเศษ) 140 หน่วยกิต (ศึกษาทั่วไป 30 · วิชาเฉพาะ 104 · เลือกเสรี 6) ตามเกณฑ์คณะนิติศาสตร์ ม.รามคำแหง · แสดงหมวดหน่วยกิตรวมระหว่างรอตรวจสอบลำดับบล็อกและรายวิชาเฉพาะรุ่นของโครงการภาคพิเศษ",
        "en": "LL.B. (Special Program) 140-credit structure (30 General Education · 104 Specific · 6 Free Electives) per RU Faculty of Law rules. Category totals are shown while cohort-specific Block Course sequences are being verified."
      },
      "scheduleNote": {
        "th": "ภาคพิเศษ ส่วนกลาง (หัวหมาก / วิทยาเขตบางนา) · จัดการเรียนการสอนแบบ Block Course นอกเวลาราชการ (เช่น ช่วงเย็นวันธรรมดา หรือเสาร์–อาทิตย์ ตามประกาศของแต่ละรุ่น) · จึงไม่ดึงเวลาเรียนภาคปกติจาก ม.ร.30 มาแสดง",
        "en": "Special Program, Central (Hua Mak / Bangna) · Block Course schedule outside regular hours (weekday evenings or weekends per cohort announcement). Central MR30 daytime lecture times are hidden."
      },
      "examNote": {
        "th": "โครงการภาคพิเศษจัดตารางสอบแยกจาก ม.ร.30 ส่วนกลาง (มักสอบหลังจบแต่ละบล็อก) · เลือกวิชาที่ลงเรียนและกรอกวัน-เวลาสอบจริงของแต่ละวิชาได้ที่ ชั้นเรียน → ตารางสอบ",
        "en": "Special Program schedules exams separately from central MR30 finals (typically after each block). Pick your courses and enter your actual exam dates/times under Classes → Exams."
      },
      "categories": [
        {
          "id": "ge",
          "name_th": "หมวดวิชาศึกษาทั่วไป",
          "name_en": "General education",
          "credits": 30,
          "subgroups": []
        },
        {
          "id": "specific",
          "name_th": "หมวดวิชาเฉพาะ",
          "name_en": "Specific courses",
          "credits": 104,
          "subgroups": [
            { "name_th": "กลุ่มวิชาบังคับ", "name_en": "Compulsory law courses", "credits": 92 },
            { "name_th": "กลุ่มวิชาเลือกกฎหมาย", "name_en": "Law electives", "credits": 12 }
          ]
        },
        {
          "id": "free",
          "name_th": "หมวดวิชาเลือกเสรี",
          "name_en": "Free electives",
          "credits": 6,
          "subgroups": []
        }
      ],
      "contactNote": {
        "th": "ติดต่อคณะนิติศาสตร์ (ภาคพิเศษ) ม.รามคำแหง หัวหมาก อาคาร 1 ชั้น 2 / วิทยาเขตบางนา: 02-310-8170, 02-310-8174–75 · www.law.ru.ac.th",
        "en": "Faculty of Law (Special Program), Hua Mak Bldg. 1 Fl. 2 / Bangna Campus: 02-310-8170, 02-310-8174–75 · www.law.ru.ac.th"
      },
      "sources": [
        { "url": "http://www.law.ru.ac.th/", "pages": [] },
        { "url": "https://www.ru.ac.th/th/Center_study_plan/21/04_69.pdf", "pages": [2, 3, 4, 5] }
      ]
    }'
  ),
  (
    'reg-law-special',
    '{
      "totalCredits": 140,
      "coursePrefix": "LAW",
      "separateSchedule": true,
      "revisionNote": {
        "th": "โครงสร้างหลักสูตรนิติศาสตรบัณฑิต (ภาคพิเศษ) 140 หน่วยกิต (ศึกษาทั่วไป 30 · วิชาเฉพาะ 104 · เลือกเสรี 6) ตามเกณฑ์คณะนิติศาสตร์ ม.รามคำแหง · แสดงหมวดหน่วยกิตรวมระหว่างรอตรวจสอบลำดับบล็อกและรายวิชาเฉพาะรุ่นของโครงการภาคพิเศษ",
        "en": "LL.B. (Special Program) 140-credit structure (30 General Education · 104 Specific · 6 Free Electives) per RU Faculty of Law rules. Category totals are shown while cohort-specific Block Course sequences are being verified."
      },
      "scheduleNote": {
        "th": "ภาคพิเศษ ส่วนภูมิภาค (สาขาวิทยบริการเฉลิมพระเกียรติฯ) · จัดการเรียนการสอนแบบ Block Course วันเสาร์–อาทิตย์ (08.00–18.30 น. ทั้งห้องเรียนและออนไลน์ตามประกาศของแต่ละศูนย์) · จึงไม่ดึงตารางเรียนภาคปกติจาก ม.ร.30 มาแสดง",
        "en": "Special Program, Regional (Academic Service Centres) · Weekend Block Course schedule (Sat–Sun 08:00–18:30, on-site/online per centre announcement). Regular MR30 lecture times are hidden."
      },
      "examNote": {
        "th": "โครงการภาคพิเศษส่วนภูมิภาคจัดตารางสอบแยกจาก ม.ร.30 ส่วนภูมิภาค (มักสอบวันเสาร์–อาทิตย์ทันทีหลังจบแต่ละวิชา) · เลือกวิชาที่ลงเรียนและกรอกวัน-เวลาสอบจริงได้ที่ ชั้นเรียน → ตารางสอบ",
        "en": "Regional Special Program schedules exams separately from regular regional MR30 finals (typically Sat–Sun right after each course block). Pick your courses and enter your exam dates under Classes → Exams."
      },
      "categories": [
        {
          "id": "ge",
          "name_th": "หมวดวิชาศึกษาทั่วไป",
          "name_en": "General education",
          "credits": 30,
          "subgroups": []
        },
        {
          "id": "specific",
          "name_th": "หมวดวิชาเฉพาะ",
          "name_en": "Specific courses",
          "credits": 104,
          "subgroups": [
            { "name_th": "กลุ่มวิชาบังคับ", "name_en": "Compulsory law courses", "credits": 92 },
            { "name_th": "กลุ่มวิชาเลือกกฎหมาย", "name_en": "Law electives", "credits": 12 }
          ]
        },
        {
          "id": "free",
          "name_th": "หมวดวิชาเลือกเสรี",
          "name_en": "Free electives",
          "credits": 6,
          "subgroups": []
        }
      ],
      "contactNote": {
        "th": "ติดต่อสาขาวิทยบริการเฉลิมพระเกียรติฯ ที่สังกัด หรือคณะนิติศาสตร์ ม.รามคำแหง: 02-310-8170, 02-310-8174–75 · www.law.ru.ac.th",
        "en": "Contact your Regional Academic Service Centre or Faculty of Law: 02-310-8170, 02-310-8174–75 · www.law.ru.ac.th"
      },
      "sources": [
        { "url": "https://kan.ru.ac.th/law-admission-batch-15/", "pages": [] },
        { "url": "http://www.kk.ru.ac.th/?p=2934", "pages": [] },
        { "url": "http://www.law.ru.ac.th/", "pages": [] }
      ]
    }'
  );
