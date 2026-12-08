-- Migration 109: Add Bachelor of Thai Traditional Medicine (พท.บ., Special Programme)
-- under Faculty of Science (Central campus, Hua Mak) with verified 136-credit structure only.
-- No TTM course codes or yearly study plan are invented; existing 12 B.Sc. Science programmes are untouched.

INSERT OR IGNORE INTO programs (id, faculty_id, code, name_th, name_en, degree, total_credits, campus)
VALUES (
  'central-science-thai-traditional-medicine',
  'fac-sci',
  'central-science-thai-traditional-medicine',
  'การแพทย์แผนไทย (ภาคพิเศษ)',
  'Thai Traditional Medicine (Special Program)',
  'พท.บ.',
  136,
  'central'
);

CREATE TABLE IF NOT EXISTS program_structures (
  program_id TEXT PRIMARY KEY REFERENCES programs(id) ON DELETE CASCADE,
  structure_json TEXT NOT NULL
);

INSERT OR REPLACE INTO program_structures (program_id, structure_json)
VALUES (
  'central-science-thai-traditional-medicine',
  '{
    "totalCredits": 136,
    "coursePrefix": "TTM",
    "revisionNote": {
      "th": "โครงสร้างหลักสูตรฉบับปรับปรุง พ.ศ. 2556 (ฉบับล่าสุดบนเว็บไซต์สาขา อาจมีฉบับปรับปรุงใหม่กว่านี้สำหรับรุ่นปัจจุบัน)",
      "en": "2556 revised curriculum structure (latest published on the department website; newer cohorts may have updated curricula)"
    },
    "scheduleNote": {
      "th": "ภาคพิเศษ ส่วนกลาง (หัวหมาก) · หลักสูตร 4 ปี · เรียนช่วงเย็น จันทร์–ศุกร์ 16.00–21.00 น. · รหัสวิชาขึ้นต้นด้วย TTM",
      "en": "Special Programme, Central (Hua Mak) · 4-year programme · Evening classes Mon–Fri 16:00–21:00 · Course prefix: TTM"
    },
    "examNote": {
      "th": "ยังไม่ดึงวันสอบรายวิชา TTM อัตโนมัติ (รอตรวจสอบว่าใช้ตารางสอบส่วนกลางหรือสาขาจัดสอบเอง) นักศึกษาสามารถกรอกวันสอบเองได้ที่ ชั้นเรียน → ตารางสอบ",
      "en": "TTM exam dates are not auto-imported yet while exam scheduling is being verified. Enter your own exam dates under Classes → Exams."
    },
    "graduationConditions": [
      {
        "th": "สอบประมวลความรู้วิชาชีพตอนปี 4 ต้องมีเกรดเฉลี่ยสะสมไม่ต่ำกว่า 2.00 และได้คะแนนสอบไม่น้อยกว่า 60%",
        "en": "Year 4 professional comprehensive examination: cumulative GPA >= 2.00 and exam score >= 60%"
      }
    ],
    "categories": [
      {
        "id": "ge",
        "name_th": "หมวดวิชาศึกษาทั่วไป",
        "name_en": "General education",
        "credits": 30,
        "subgroups": [
          { "name_th": "กลุ่มวิชาภาษา", "name_en": "Languages", "credits": 9 },
          { "name_th": "กลุ่มวิชาสังคมศาสตร์", "name_en": "Social sciences", "credits": 6 },
          { "name_th": "กลุ่มวิชาวิทยาศาสตร์และคณิตศาสตร์", "name_en": "Science and mathematics", "credits": 9 },
          { "name_th": "กลุ่มวิชามนุษยศาสตร์", "name_en": "Humanities", "credits": 6 }
        ]
      },
      {
        "id": "specific",
        "name_th": "หมวดวิชาเฉพาะด้าน",
        "name_en": "Specific courses",
        "credits": 100,
        "subgroups": [
          { "name_th": "พื้นฐานวิชาชีพแพทย์แผนไทย", "name_en": "Thai Traditional Medicine professional foundation", "credits": 43 },
          { "name_th": "เฉพาะแพทย์แผนไทย", "name_en": "Thai Traditional Medicine major", "credits": 57 }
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
      "th": "ติดต่อสาขาวิชาการแพทย์แผนไทย: 02-310-8684-85 (จันทร์–ศุกร์ 08.30–16.30 น.)",
      "en": "Department contact: 02-310-8684-85 (Mon–Fri 08:30–16:30)"
    },
    "sources": [
      { "url": "http://www.ttm.sci.ru.ac.th/index.php/information/bachelor/course", "pages": [] },
      { "url": "http://www.ttm.sci.ru.ac.th/index.php/new-students/new-students", "pages": [] }
    ]
  }'
);
