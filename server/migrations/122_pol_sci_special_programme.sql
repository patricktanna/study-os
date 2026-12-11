-- Migration 122: Add Faculty of Political Science — Government (Special Programme)
-- (โครงการรัฐศาสตรบัณฑิต (ภาคพิเศษ) สาขาการปกครอง, Central campus Hua Mak)
-- Verified against official AY 2569 brochure (http://www.pol.ru.ac.th/component/edocman/bss1-69/viewdocument.html?Itemid=0):
-- 126 credits total (30 GE + 84 Specific + 12 Free), Block Course System, separate class & exam schedules from central MR30.
-- Existing regular Central `political-science` (09_69.pdf) is untouched.

INSERT OR IGNORE INTO programs (id, faculty_id, code, name_th, name_en, degree, total_credits, campus)
VALUES (
  'central-pol-government-special',
  'fac-pol',
  'central-pol-government-special',
  'การปกครอง (ภาคพิเศษ)',
  'Government (Special Program)',
  'B.Pol.Sc.',
  126,
  'central'
);

INSERT OR REPLACE INTO program_structures (program_id, structure_json)
VALUES (
  'central-pol-government-special',
  '{
    "totalCredits": 126,
    "coursePrefix": "POL",
    "separateSchedule": true,
    "revisionNote": {
      "th": "โครงสร้างหลักสูตรรัฐศาสตรบัณฑิต (ภาคพิเศษ) 126 หน่วยกิต ตามประกาศรับสมัครปีการศึกษา 2569 (ปรับจากเกณฑ์ 129 หน่วยกิตในคู่มือ พ.ศ. 2563) · แสดงหมวดหน่วยกิตรวมระหว่างรอตรวจสอบรายวิชาแยกกลุ่มย่อยและลำดับบล็อกของหลักสูตรภาคพิเศษ",
      "en": "B.Pol.Sc. (Special Program) 126-credit structure per the AY 2569 official brochure (updated from 129 credits in the 2563 handbook). Category totals are shown while exact Special Program course lists and block sequences are being verified."
    },
    "scheduleNote": {
      "th": "ภาคพิเศษ ส่วนกลาง (หัวหมาก) · จัดการเรียนการสอนแบบ Block Course System นอกเวลาราชการ (จันทร์–ศุกร์ ภาคค่ำ 17.00–21.00 น. / เสาร์–อาทิตย์ ตามประกาศโครงการฯ มีเทปบรรยายและบรรยายสรุปพิเศษ) · จึงไม่ดึงเวลาเรียนภาคปกติจาก ม.ร.30 มาแสดง",
      "en": "Special Program, Central (Hua Mak) · Block Course System outside regular hours (weekday evenings 17:00–21:00 / weekends per programme schedule, with lecture recordings and special review sessions). Central MR30 daytime lecture times are hidden."
    },
    "examNote": {
      "th": "โครงการภาคพิเศษจัดตารางสอบแยกจาก ม.ร.30 ส่วนกลาง · เลือกวิชาที่ลงเรียนและกรอกวัน-เวลาสอบจริงของแต่ละวิชาได้ที่ ชั้นเรียน → ตารางสอบ",
      "en": "Special Program schedules exams separately from central MR30 finals. Pick your courses and enter your actual exam dates/times under Classes → Exams."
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
        "credits": 84,
        "subgroups": []
      },
      {
        "id": "free",
        "name_th": "หมวดวิชาเลือกเสรี",
        "name_en": "Free electives",
        "credits": 12,
        "subgroups": []
      }
    ],
    "contactNote": {
      "th": "ติดต่อโครงการรัฐศาสตรบัณฑิต (ภาคพิเศษ) คณะรัฐศาสตร์ (อาคาร 1 ชั้น 1): 02-310-8495, 081-696-9514 · www.pol.ru.ac.th",
      "en": "B.Pol.Sc. (Special Program) Office, Faculty of Political Science (Bldg. 1 Fl. 1): 02-310-8495, 081-696-9514 · www.pol.ru.ac.th"
    },
    "sources": [
      { "url": "http://www.pol.ru.ac.th/component/edocman/bss1-69/viewdocument.html?Itemid=0", "pages": [1, 2] },
      { "url": "http://www.pol.ru.ac.th/course-description/bachelor/bachelor-special-region.html", "pages": [] }
    ]
  }'
);
