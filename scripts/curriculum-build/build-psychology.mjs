import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");

const SOURCES = {
  2562: {
    url: "https://www.ru.ac.th/th/Center_study_plan/14/1552530916_06_%E0%B8%84%E0%B8%93%E0%B8%B0%E0%B8%A8%E0%B8%B6%E0%B8%81%E0%B8%A9%E0%B8%B2%E0%B8%A8%E0%B8%B2%E0%B8%AA%E0%B8%95%E0%B8%A3%E0%B9%8C_62.pdf",
    pages: [22, 23, 73, 74, 75, 76, 77, 78],
    note: "Official RU Faculty of Education admission handbook 2562 SHA256 87602106a9a0f4949f4793498b2c98c27b0399b62896fb590ea118d5f98e6f45",
  },
  2563: {
    url: "https://www.ru.ac.th/th/Center_study_plan/15/03-4_%E0%B8%84%E0%B8%93%E0%B8%B0%E0%B8%A8%E0%B8%B6%E0%B8%81%E0%B8%A9%E0%B8%B2%E0%B8%A8%E0%B8%B2%E0%B8%AA%E0%B8%95%E0%B8%A3%E0%B9%8C_63.pdf",
    pages: [22, 23, 72, 73, 74, 75, 76, 77],
    note: "Official RU Faculty of Education admission handbook 2563 SHA256 852c74f2776fe627c4d7ac5787a57f90a30276932d853f0c7f9740a3ea7b1d1a",
  },
  2564: {
    url: "https://www.ru.ac.th/th/Center_study_plan/16/06_64.pdf",
    pages: [23, 24, 77, 78, 79, 80, 81, 82],
    note: "Official RU Faculty of Education admission handbook 2564 SHA256 1b4107164241c1df27eb9300f66b73455f8c6c0d533fd5d406a379a0124d0788",
  },
  2565: {
    url: "https://www.ru.ac.th/th/Center_study_plan/17/07_65.pdf",
    pages: [23, 24, 78, 79, 80, 81, 82, 83],
    note: "Official RU Faculty of Education admission handbook 2565 SHA256 62be954a824248211871993e8b5b484e6358793c4344436e1a9ec3b91d91afa6",
  },
  2566: {
    url: "https://www.ru.ac.th/th/Center_study_plan/18/06.pdf",
    pages: [23, 24, 80, 81, 82, 83, 84, 85, 86],
    note: "Official RU Faculty of Education admission handbook 2566 SHA256 343240206b1cc3aa85aebbe38bcee269aa23960ca675fd448b1cdab8de5320b9",
  },
  2567: {
    url: "https://www.ru.ac.th/th/Center_study_plan/19/07.pdf",
    pages: [22, 23, 89, 90, 91, 92, 93, 94, 95],
    note: "Official RU Faculty of Education admission handbook 2567 SHA256 465a14a9b88896f575bc0c7e84047db62d8f9846dbd1d6882cd773936cfac229",
  },
  2568: {
    url: "https://www.ru.ac.th/th/Center_study_plan/20/1742269308_07_68.pdf",
    pages: [25, 26, 106, 107, 108, 109, 110, 111, 112],
    note: "Official RU Faculty of Education admission handbook 2568 SHA256 3471823a86d5ab7178ac7b6e3624610962704fcf8143b5cdb4c4c03feff685f1",
  },
  2569: {
    url: "https://www.ru.ac.th/th/Center_study_plan/21/1774407882_07_69_v2.pdf",
    pages: [25, 26, 106, 107, 108, 109, 110, 111, 112, 113],
    note: "Official RU Faculty of Education admission handbook 2569 SHA256 8c9b1f11899eeb181061a843d0cbf2ae67398b69a2e5bbfdba3be834ec35d0bb",
  },
  mr30_2_2569: {
    url: "http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260904_mr30_269.pdf",
    pages: [149, 151],
    note: "Official RU 2/2569 ม.ร.30 registrar table: p.149 confirms PSY3004 PR (PSY2008, PSY3003, RAM1204, PSY1002); p.151 retains legacy PSY4298 note on PSY4299 (PSY4298 absent from 2562-2569 Education handbooks and not offered).",
  },
};

const FOUNDATION_CODES = [
  "PSY1002", "PSY2001", "PSY2002", "PSY2005", "PSY2006",
  "PSY2007", "PSY2008", "PSY2009", "PSY2010", "PSY3001",
  "PSY3002", "PSY3003", "PSY3004", "PSY3005", "PSY4001",
];

const IO_ELECTIVES_ORIGINAL_7 = [
  "PSY2403", "PSY2406", "PSY3405", "PSY3407", "PSY2405", "PSY3404", "PSY3406",
];
const IO_ELECTIVES_2566_2569 = [
  ...IO_ELECTIVES_ORIGINAL_7,
  "PSY4402", "PSY4498", "HRM3208",
];

const COUNSELING_ELECTIVES_2562_2565 = [
  "PSY2202", "PSY2902", "PSY3204", "PSY3208", "PSY2901", "PSY2502", "PSY2503", "PSY2504",
];
const COUNSELING_ELECTIVES_2566_2569 = [
  "PSY2202", "PSY2902", "PSY3204", "PSY3208", "PSY3209", "PSY3212",
  "PSY3213", "PSY3215", "PSY3216", "PSY2901", "PSY3214", "PSY4203",
];

const allOf = (...codes) => ({ all: codes.map((course) => ({ course })) });

function geLegacy(src, lawCode) {
  return {
    id: "ge",
    name_th: "วิชาศึกษาทั่วไป",
    name_en: "General education",
    category: "GE",
    credits: 34,
    kind: "all",
    source: src,
    children: [
      { id: "ge/ge-soc-fixed", name_th: "ความรู้คู่คุณธรรม", name_en: "Knowledge and Morality", category: "GE", credits: 3, kind: "required", codes: ["RAM1000"], source: src },
      { id: "ge/ge-soc-elective", name_th: "สังคมศาสตร์เลือก", name_en: "Social science elective", category: "GE", credits: 3, kind: "pool", codes: ["ECO1003", lawCode, "POL1101", "SOC1003"], minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-hum-arts", name_th: "ศิลปะหรือดนตรี", name_en: "Art or music", category: "GE", credits: 2, kind: "pool", codes: ["ART1003", "MSA1003"], minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-hum-life", name_th: "สารสนเทศหรือสุขภาพ", name_en: "Information or health", category: "GE", credits: 2, kind: "pool", codes: ["LIS1001", "HED1101"], minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-thai", name_th: "ภาษาไทย", name_en: "Thai language", category: "GE", credits: 3, kind: "required", codes: ["THA1003"], source: src },
      { id: "ge/ge-eng-fixed", name_th: "ภาษาอังกฤษบังคับ", name_en: "Compulsory English", category: "GE", credits: 6, kind: "required", codes: ["ENG1001", "ENG1002"], source: src },
      { id: "ge/ge-eng-elective", name_th: "ภาษาอังกฤษเลือก", name_en: "English elective", category: "GE", credits: 3, kind: "pool", filter: { prefixes: ["ENG"], exclude: ["ENG1001", "ENG1002"], credits: [3] }, minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-math-sci-fixed", name_th: "คณิตศาสตร์และวิทยาศาสตร์บังคับ", name_en: "Compulsory math & science", category: "GE", credits: 9, kind: "required", codes: ["BIO1001", "STA2003", "MTH1003"], source: src },
      { id: "ge/ge-sci-elective", name_th: "วิทยาศาสตร์เลือก", name_en: "Science elective", category: "GE", credits: 3, kind: "pool", codes: ["SCI1003", "CMS1003", "PHY1001"], minCourses: 1, maxCourses: 1, source: src },
    ],
  };
}

function geModern(src) {
  return {
    id: "ge",
    name_th: "วิชาศึกษาทั่วไป",
    name_en: "General education",
    category: "GE",
    credits: 30,
    kind: "all",
    source: src,
    children: [
      { id: "ge/ge-english", name_th: "ภาษาอังกฤษ", name_en: "English", category: "GE", credits: 3, kind: "required", codes: ["RAM1111"], source: src },
      { id: "ge/ge-morality", name_th: "คุณธรรมคู่ความรู้", name_en: "Morality and Knowledge", category: "GE", credits: 3, kind: "required", codes: ["RAM1301"], source: src },
      { id: "ge/ge-thai", name_th: "ภาษาไทย", name_en: "Thai language", category: "GE", credits: 3, kind: "pool", codes: ["RAM1101", "RAM1102", "RAM1103"], minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-language", name_th: "ภาษาและวัฒนธรรมต่างประเทศ", name_en: "Foreign language and culture", category: "GE", credits: 3, kind: "pool", codes: ["RAM1112", "RAM1113", "RAM1114", "RAM1115", "RAM1116", "RAM1117", "RAM1118", "RAM1119", "RAM1121", "RAM1122", "RAM1123", "RAM1124", "RAM1125", "RAM1126", "RAM1127", "RAM1128"], minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-technology", name_th: "ทักษะการใช้เทคโนโลยี", name_en: "Technology skills", category: "GE", credits: 3, kind: "pool", codes: ["RAM1131", "RAM1132"], minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-personal", name_th: "ทักษะการปรับตัว", name_en: "Personal development", category: "GE", credits: 3, kind: "pool", codes: ["RAM1141", "RAM1142"], minCourses: 1, maxCourses: 1, source: src },
      // RAM1204 listed first because PSY2008, PSY3003, PSY3004 require RAM1204.
      { id: "ge/ge-thinking", name_th: "ทักษะการคิด (แนะนำ RAM1204 เป็นบุพวิชา PSY2008)", name_en: "Thinking skills (RAM1204 required for PSY2008)", category: "GE", credits: 3, kind: "pool", codes: ["RAM1204", "RAM1201", "RAM1202", "RAM1203"], minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-entrepreneur", name_th: "ทักษะผู้ประกอบการ", name_en: "Entrepreneurship", category: "GE", credits: 3, kind: "pool", codes: ["RAM1211", "RAM1212", "RAM1213", "RAM1214"], minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-citizenship", name_th: "การเป็นพลเมือง", name_en: "Citizenship", category: "GE", credits: 3, kind: "pool", codes: ["RAM1302", "RAM1303"], minCourses: 1, maxCourses: 1, source: src },
      { id: "ge/ge-culture", name_th: "ศิลปะและวัฒนธรรม", name_en: "Arts and culture", category: "GE", credits: 3, kind: "pool", codes: ["RAM1311", "RAM1312"], minCourses: 1, maxCourses: 1, source: src },
    ],
  };
}

function minorReq(src) {
  return {
    id: "minor",
    name_th: "วิชาโท (นอกสาขาจิตวิทยา)",
    name_en: "Minor (outside Psychology)",
    category: "MINOR",
    credits: 18,
    kind: "minor",
    excludedMinorIds: ["education-psychology"],
    source: src,
  };
}

function freeReq(src) {
  return {
    id: "free",
    name_th: "วิชาเลือกเสรี",
    name_en: "Free electives",
    category: "FREE",
    credits: 6,
    kind: "pool",
    filter: { campus: "central" },
    source: src,
  };
}

function foundationReq(src) {
  return {
    id: "foundation",
    name_th: "กลุ่มวิชาพื้นฐานทางจิตวิทยา",
    name_en: "Foundation in Psychology",
    category: "CORE",
    credits: 45,
    kind: "required",
    codes: FOUNDATION_CODES,
    source: src,
  };
}

function ioCapstoneReq(src) {
  return {
    id: "capstone",
    name_th: "ฝึกงานหรือวิจัยรายบุคคลทางจิตวิทยาอุตสาหกรรมและองค์การ",
    name_en: "I/O Psychology practicum or individual research",
    category: "MAJOR_REQ",
    credits: 3,
    kind: "select",
    source: src,
    options: [
      {
        id: "practicum",
        name_th: "ฝึกงานทางจิตวิทยาอุตสาหกรรมและองค์การ (PSY4499)",
        name_en: "Field Work in I/O Psychology (PSY4499)",
        requirements: [
          {
            id: "practicum-course",
            name_th: "การฝึกงานทางจิตวิทยาอุตสาหกรรมและองค์การ",
            name_en: "Field Work in I/O Psychology",
            category: "MAJOR_REQ",
            credits: 3,
            kind: "required",
            codes: ["PSY4499"],
            source: src,
          },
        ],
      },
      {
        id: "research",
        name_th: "ศึกษาและวิจัยรายบุคคล (PSY4497 — สำหรับผู้ทำงานประจำที่ได้รับอนุญาตจากคณะกรรมการสาขา)",
        name_en: "Individual Research (PSY4497 — full-time employees with department committee approval)",
        requirements: [
          {
            id: "research-course",
            name_th: "การศึกษาและวิจัยรายบุคคลทางจิตวิทยาอุตสาหกรรมและองค์การ",
            name_en: "Individual Research in I/O Psychology",
            category: "MAJOR_REQ",
            credits: 3,
            kind: "required",
            codes: ["PSY4497"],
            source: src,
          },
        ],
      },
    ],
  };
}

const PSY4299_CONSENT = {
  id: "edu-psy-counseling-practicum",
  name_th: "ยื่นแบบฟอร์มและเอกสารขอฝึกงาน PSY4299 กับภาควิชาจิตวิทยา (ล่วงหน้า ~1 เดือน และตรวจสอบการปลดล็อกรหัสเดิม PSY4298 ใน ม.ร.30 กับภาควิชา)",
  name_en: "Department practicum application & clearance for PSY4299 (submit ~1 month ahead and confirm legacy MR30 PSY4298 note with Psychology Dept)",
};

const PSY4499_CONSENT = {
  id: "edu-psy-io-practicum",
  name_th: "ยื่นแบบฟอร์มและเอกสารขอฝึกงาน PSY4499 กับภาควิชาจิตวิทยา (ล่วงหน้า ~1 เดือน)",
  name_en: "Department practicum application for PSY4499 (submit ~1 month ahead)",
};

const PSY4497_CONSENT = {
  id: "edu-psy-io-research-approval",
  name_th: "ยื่นหลักฐานการทำงานประจำและได้รับอนุญาตจากคณะกรรมการสาขาจิตวิทยาอุตสาหกรรมและองค์การสำหรับ PSY4497",
  name_en: "Full-time employment verification & department committee approval for PSY4497",
};

const MR30_PSY4298_NOTE = {
  th: "ข้อควรตรวจสอบก่อนลงทะเบียน PSY4299: ม.ร.30 (1/2569 และ 2/2569 หน้า 151) ยังระบุเงื่อนไขเดิม 'PR: PSY4298' ซึ่งไม่มีอยู่ในหลักสูตรคณะศึกษาศาสตร์ พ.ศ. 2562–2569 และไม่ได้เปิดสอนในภาค 2/69 กรุณายืนยันการลงทะเบียนและยื่นเอกสารขอฝึกงานกับภาควิชาจิตวิทยา (ล่วงหน้า ~1 เดือน) รวมทั้งต้องผ่านวิชาโทไม่น้อยกว่า 9 หน่วยกิต และวิชาเลือกเสรี 6 หน่วยกิต",
  en: "Verify before registering PSY4299: the 1/2569 & 2/2569 MR30 tables (p. 151) still print a legacy 'PR: PSY4298' line that does not exist in the 2562–2569 Faculty of Education handbooks and is not offered in 2/69. Confirm registration clearance and submit practicum documents to the Psychology Department (~1 month ahead), with at least 9 minor credits and 6 free-elective credits passed.",
};

const IO_ELECTIVES_STALE_7_NOTE = {
  th: "หมายเหตุวิชาเอกเลือก I/O (รหัส 66–69): หลักสูตรข้อ 2.3 ระบุวิชาเอกเลือก 10 วิชา แต่เกณฑ์ฝึกงานข้อ 5 ยังคงข้อความเดิมจากปี 2565 ว่า '3 จาก 7 วิชา' แผนอัตโนมัติจึงจัดวิชาจาก 7 วิชาหลักเดิมก่อน (PSY2403, PSY2405, PSY2406, PSY3404, PSY3405, PSY3406, PSY3407) หากเลือกเรียน PSY4402, PSY4498 หรือ HRM3208 แนะนำให้ยืนยันกับภาควิชาก่อนยื่นขอฝึกงาน (และต้องผ่านวิชาโทอย่างน้อย 9 หน่วยกิต + เลือกเสรี 6 หน่วยกิต)",
  en: "I/O major electives note (2566–2569 cohorts): Section 2.3 lists 10 electives while placement item 5 retains stale '3 of 7' wording from 2565. Automatic plans prioritize the undisputed original 7 (PSY2403, PSY2405, PSY2406, PSY3404, PSY3405, PSY3406, PSY3407); if taking PSY4402, PSY4498, or HRM3208, confirm eligibility with the Psychology Department before applying for practicum (also requires >=9 minor credits and 6 free-elective credits).",
};

const IO_PLACEMENT_NOTE_LEGACY = {
  th: "ก่อนยื่นขอฝึกงาน PSY4499 หรือวิจัยรายบุคคล PSY4497 ต้องสอบผ่านอย่างน้อย 108 หน่วยกิต วิชาพื้นฐาน >=39 หน่วยกิต วิชาเอกบังคับ 8 วิชา วิชาเอกเลือกครบ 3 จาก 7 วิชา วิชาโท >=9 หน่วยกิต วิชาเลือกเสรี 6 หน่วยกิต และยื่นเอกสารกับภาควิชาจิตวิทยาล่วงหน้า ~1 เดือน (PSY4497 เฉพาะผู้ทำงานประจำและได้รับอนุมัติจากคณะกรรมการสาขา)",
  en: "Before applying for PSY4499 or PSY4497, complete >=108 credits, >=39 foundation credits, all 8 pre-placement major courses, 3 of 7 I/O electives, >=9 minor credits, and 6 free-elective credits, and submit documents to the Psychology Department ~1 month ahead (PSY4497 is restricted to full-time employees with department committee approval).",
};

const COUNSELING_ORDER_NOTE = {
  th: "ลำดับแผนแนะนำของคู่มือวาง PSY2204 ก่อนบุพวิชา PSY2201 และวาง PSY3210 พร้อมบุพวิชา PSY3217 แผนการเรียนในแอปจึงจัดลำดับตามเงื่อนไขบุพวิชาที่ประกาศจริงในหลักสูตรเพื่อให้ลงทะเบียนได้ถูกต้อง",
  en: "The handbook's printed sample plan places PSY2204 before its prerequisite PSY2201 and PSY3210 alongside its prerequisite PSY3217; the planner enforces the handbook's explicit prerequisites so each term is valid.",
};

const COHORT_2566_TRANSITION_NOTE = {
  th: "หลักสูตรรุ่นปี 2566 ปรับหมวดศึกษาทั่วไปเป็นชุดรหัส RAM1101–RAM1312 (รวม 138 หน่วยกิต) ขณะที่ข้อความบุพวิชาในคู่มือปี 2566 บางบรรทัดยังคงรหัสเก่า STA2003/ENG1001 ก่อนปรับเป็น RAM1204/PSY1002 ในปี 2567 แผนนี้จึงรองรับทั้ง RAM1204 หรือ STA2003 สำหรับ PSY2008/PSY3003/PSY3004 และแนะนำ RAM1204 ในหมวดศึกษาทั่วไป",
  en: "The 2566 cohort switched General Education to RAM1101–RAM1312 (138 credits), while several printed prerequisite lines in the 2566 handbook still carried STA2003/ENG1001 before being updated to RAM1204/PSY1002 in 2567. This plan accepts either RAM1204 or STA2003 for PSY2008/PSY3003/PSY3004 and schedules RAM1204 in GE.",
};

const IO_CAPSTONE_PR_CODES = [
  "PSY2005", "PSY2009", "PSY2401", "PSY2402", "PSY2404",
  "PSY3001", "PSY3002", "PSY3003", "PSY3004",
  "PSY3401", "PSY3402", "PSY3403", "PSY4401", "PSY4405",
];

function legacyPlanCounseling() {
  return [
    // Y1S1 (17)
    { year: 1, semester: "1", code: "RAM1000" },
    { year: 1, semester: "1", requirementId: "ge/ge-soc-elective", credits: 3 },
    { year: 1, semester: "1", requirementId: "ge/ge-hum-arts", credits: 2 },
    { year: 1, semester: "1", code: "ENG1001" },
    { year: 1, semester: "1", code: "STA2003" },
    { year: 1, semester: "1", requirementId: "ge/ge-sci-elective", credits: 3 },
    // Y1S2 (17)
    { year: 1, semester: "2", requirementId: "ge/ge-hum-life", credits: 2 },
    { year: 1, semester: "2", code: "THA1003" },
    { year: 1, semester: "2", code: "ENG1002" },
    { year: 1, semester: "2", code: "BIO1001" },
    { year: 1, semester: "2", code: "MTH1003" },
    { year: 1, semester: "2", code: "PSY1002" },
    // Y2S1 (21)
    { year: 2, semester: "1", requirementId: "ge/ge-eng-elective", credits: 3 },
    { year: 2, semester: "1", code: "PSY2001" },
    { year: 2, semester: "1", code: "PSY2002" },
    { year: 2, semester: "1", code: "PSY2005" },
    { year: 2, semester: "1", code: "PSY2006" },
    { year: 2, semester: "1", code: "PSY2007" },
    { year: 2, semester: "1", code: "PSY2009" },
    // Y2S2 (21)
    { year: 2, semester: "2", code: "PSY2008" },
    { year: 2, semester: "2", code: "PSY2010" },
    { year: 2, semester: "2", code: "PSY2201" },
    { year: 2, semester: "2", code: "PSY3203" },
    { year: 2, semester: "2", requirementId: "major-elec", credits: 3 },
    { year: 2, semester: "2", requirementId: "minor", credits: 6 },
    // Y3S1 (21)
    { year: 3, semester: "1", code: "PSY3001" },
    { year: 3, semester: "1", code: "PSY3002" },
    { year: 3, semester: "1", code: "PSY3003" },
    { year: 3, semester: "1", code: "PSY3201" },
    { year: 3, semester: "1", code: "PSY3202" },
    { year: 3, semester: "1", requirementId: "minor", credits: 6 },
    // Y3S2 (21)
    { year: 3, semester: "2", code: "PSY3004" },
    { year: 3, semester: "2", code: "PSY3005" },
    { year: 3, semester: "2", code: "PSY3210" },
    { year: 3, semester: "2", code: "PSY3304" },
    { year: 3, semester: "2", requirementId: "major-elec", credits: 6 },
    { year: 3, semester: "2", requirementId: "free", credits: 3 },
    // Y4S1 (18)
    { year: 4, semester: "1", code: "PSY4001" },
    { year: 4, semester: "1", code: "PSY4201" },
    { year: 4, semester: "1", code: "PSY4202" },
    { year: 4, semester: "1", requirementId: "minor", credits: 6 },
    { year: 4, semester: "1", requirementId: "free", credits: 3 },
    // Y4S2 (3)
    { year: 4, semester: "2", code: "PSY4299" },
  ];
}

function legacyPlanIO() {
  return [
    // Y1S1 (17)
    { year: 1, semester: "1", code: "RAM1000" },
    { year: 1, semester: "1", requirementId: "ge/ge-soc-elective", credits: 3 },
    { year: 1, semester: "1", requirementId: "ge/ge-hum-arts", credits: 2 },
    { year: 1, semester: "1", code: "ENG1001" },
    { year: 1, semester: "1", code: "STA2003" },
    { year: 1, semester: "1", requirementId: "ge/ge-sci-elective", credits: 3 },
    // Y1S2 (17)
    { year: 1, semester: "2", requirementId: "ge/ge-hum-life", credits: 2 },
    { year: 1, semester: "2", code: "THA1003" },
    { year: 1, semester: "2", code: "ENG1002" },
    { year: 1, semester: "2", code: "BIO1001" },
    { year: 1, semester: "2", code: "MTH1003" },
    { year: 1, semester: "2", code: "PSY1002" },
    // Y2S1 (21)
    { year: 2, semester: "1", requirementId: "ge/ge-eng-elective", credits: 3 },
    { year: 2, semester: "1", code: "PSY2001" },
    { year: 2, semester: "1", code: "PSY2002" },
    { year: 2, semester: "1", code: "PSY2005" },
    { year: 2, semester: "1", code: "PSY2006" },
    { year: 2, semester: "1", code: "PSY2007" },
    { year: 2, semester: "1", code: "PSY2009" },
    // Y2S2 (21)
    { year: 2, semester: "2", code: "PSY2008" },
    { year: 2, semester: "2", code: "PSY2010" },
    { year: 2, semester: "2", code: "PSY2401" },
    { year: 2, semester: "2", code: "PSY2402" },
    { year: 2, semester: "2", code: "PSY2404" },
    { year: 2, semester: "2", requirementId: "major-elec", credits: 3 },
    { year: 2, semester: "2", requirementId: "minor", credits: 3 },
    // Y3S1 (21)
    { year: 3, semester: "1", code: "PSY3001" },
    { year: 3, semester: "1", code: "PSY3002" },
    { year: 3, semester: "1", code: "PSY3003" },
    { year: 3, semester: "1", code: "PSY3401" },
    { year: 3, semester: "1", requirementId: "minor", credits: 9 },
    // Y3S2 (21)
    { year: 3, semester: "2", code: "PSY3004" },
    { year: 3, semester: "2", code: "PSY3005" },
    { year: 3, semester: "2", code: "PSY3402" },
    { year: 3, semester: "2", code: "PSY3403" },
    { year: 3, semester: "2", requirementId: "major-elec", credits: 6 },
    { year: 3, semester: "2", requirementId: "free", credits: 3 },
    // Y4S1 (18)
    { year: 4, semester: "1", code: "PSY4001" },
    { year: 4, semester: "1", code: "PSY4401" },
    { year: 4, semester: "1", code: "PSY4405" },
    { year: 4, semester: "1", requirementId: "minor", credits: 6 },
    { year: 4, semester: "1", requirementId: "free", credits: 3 },
    // Y4S2 (3)
    { year: 4, semester: "2", requirementId: "capstone", credits: 3 },
  ];
}

function modernPlanCounseling() {
  return [
    // Y1S1 (18)
    { year: 1, semester: "1", code: "RAM1301" },
    { year: 1, semester: "1", requirementId: "ge/ge-thai", credits: 3 },
    { year: 1, semester: "1", code: "RAM1111" },
    { year: 1, semester: "1", requirementId: "ge/ge-language", credits: 3 },
    { year: 1, semester: "1", requirementId: "ge/ge-entrepreneur", credits: 3 },
    { year: 1, semester: "1", code: "PSY1002" },
    // Y1S2 (18)
    { year: 1, semester: "2", requirementId: "ge/ge-technology", credits: 3 },
    { year: 1, semester: "2", requirementId: "ge/ge-personal", credits: 3 },
    { year: 1, semester: "2", code: "RAM1204" },
    { year: 1, semester: "2", requirementId: "ge/ge-citizenship", credits: 3 },
    { year: 1, semester: "2", requirementId: "ge/ge-culture", credits: 3 },
    { year: 1, semester: "2", code: "PSY2001" },
    // Y2S1 (21)
    { year: 2, semester: "1", code: "PSY2002" },
    { year: 2, semester: "1", code: "PSY2005" },
    { year: 2, semester: "1", code: "PSY2006" },
    { year: 2, semester: "1", code: "PSY2007" },
    { year: 2, semester: "1", code: "PSY2008" },
    { year: 2, semester: "1", code: "PSY2009" },
    { year: 2, semester: "1", code: "PSY2010" },
    // Y2S2 (21)
    { year: 2, semester: "2", code: "PSY2201" },
    { year: 2, semester: "2", code: "PSY3002" },
    { year: 2, semester: "2", code: "PSY3003" },
    { year: 2, semester: "2", code: "PSY3005" },
    { year: 2, semester: "2", requirementId: "major-elec", credits: 3 },
    { year: 2, semester: "2", requirementId: "minor", credits: 6 },
    // Y3S1 (21)
    { year: 3, semester: "1", code: "PSY2204" },
    { year: 3, semester: "1", code: "PSY3001" },
    { year: 3, semester: "1", code: "PSY3201" },
    { year: 3, semester: "1", code: "PSY3202" },
    { year: 3, semester: "1", requirementId: "major-elec", credits: 3 },
    { year: 3, semester: "1", requirementId: "minor", credits: 6 },
    // Y3S2 (21)
    { year: 3, semester: "2", code: "PSY3004" },
    { year: 3, semester: "2", code: "PSY3217" },
    { year: 3, semester: "2", code: "PSY3304" },
    { year: 3, semester: "2", requirementId: "major-elec", credits: 3 },
    { year: 3, semester: "2", requirementId: "minor", credits: 6 },
    { year: 3, semester: "2", requirementId: "free", credits: 3 },
    // Y4S1 (15)
    { year: 4, semester: "1", code: "PSY3210" },
    { year: 4, semester: "1", code: "PSY4001" },
    { year: 4, semester: "1", code: "PSY4201" },
    { year: 4, semester: "1", code: "PSY4202" },
    { year: 4, semester: "1", requirementId: "free", credits: 3 },
    // Y4S2 (3)
    { year: 4, semester: "2", code: "PSY4299" },
  ];
}

function modernPlanIO() {
  return [
    // Y1S1 (18)
    { year: 1, semester: "1", code: "RAM1301" },
    { year: 1, semester: "1", requirementId: "ge/ge-thai", credits: 3 },
    { year: 1, semester: "1", code: "RAM1111" },
    { year: 1, semester: "1", requirementId: "ge/ge-language", credits: 3 },
    { year: 1, semester: "1", requirementId: "ge/ge-entrepreneur", credits: 3 },
    { year: 1, semester: "1", code: "PSY1002" },
    // Y1S2 (18)
    { year: 1, semester: "2", requirementId: "ge/ge-technology", credits: 3 },
    { year: 1, semester: "2", requirementId: "ge/ge-personal", credits: 3 },
    { year: 1, semester: "2", code: "RAM1204" },
    { year: 1, semester: "2", requirementId: "ge/ge-citizenship", credits: 3 },
    { year: 1, semester: "2", requirementId: "ge/ge-culture", credits: 3 },
    { year: 1, semester: "2", code: "PSY2001" },
    // Y2S1 (21)
    { year: 2, semester: "1", code: "PSY2002" },
    { year: 2, semester: "1", code: "PSY2005" },
    { year: 2, semester: "1", code: "PSY2006" },
    { year: 2, semester: "1", code: "PSY2008" },
    { year: 2, semester: "1", code: "PSY2009" },
    { year: 2, semester: "1", code: "PSY2010" },
    { year: 2, semester: "1", code: "PSY2401" },
    // Y2S2 (21)
    { year: 2, semester: "2", code: "PSY2007" },
    { year: 2, semester: "2", code: "PSY2402" },
    { year: 2, semester: "2", code: "PSY2404" },
    { year: 2, semester: "2", code: "PSY3002" },
    { year: 2, semester: "2", code: "PSY3005" },
    { year: 2, semester: "2", requirementId: "major-elec", credits: 3 },
    { year: 2, semester: "2", requirementId: "minor", credits: 3 },
    // Y3S1 (21)
    { year: 3, semester: "1", code: "PSY3001" },
    { year: 3, semester: "1", code: "PSY3003" },
    { year: 3, semester: "1", code: "PSY3401" },
    { year: 3, semester: "1", code: "PSY3402" },
    { year: 3, semester: "1", code: "PSY3403" },
    { year: 3, semester: "1", code: "PSY3408" },
    { year: 3, semester: "1", requirementId: "minor", credits: 3 },
    // Y3S2 (21)
    { year: 3, semester: "2", code: "PSY3004" },
    { year: 3, semester: "2", requirementId: "major-elec", credits: 6 },
    { year: 3, semester: "2", requirementId: "minor", credits: 9 },
    { year: 3, semester: "2", requirementId: "free", credits: 3 },
    // Y4S1 (15)
    { year: 4, semester: "1", code: "PSY4001" },
    { year: 4, semester: "1", code: "PSY4401" },
    { year: 4, semester: "1", code: "PSY4405" },
    { year: 4, semester: "1", requirementId: "minor", credits: 3 },
    { year: 4, semester: "1", requirementId: "free", credits: 3 },
    // Y4S2 (3)
    { year: 4, semester: "2", requirementId: "capstone", credits: 3 },
  ];
}

function buildLegacyVariant({ entryFrom, entryTo, lawCode, sources, primarySource }) {
  const counselingReqCodes = [
    "PSY2201", "PSY3201", "PSY3202", "PSY3203", "PSY3210", "PSY3304", "PSY4201", "PSY4202", "PSY4299",
  ];
  const counselingPrePlacement = counselingReqCodes.filter((c) => c !== "PSY4299");
  const ioFixedCodes = [
    "PSY2401", "PSY2402", "PSY2404", "PSY3401", "PSY3402", "PSY3403", "PSY4401", "PSY4405",
  ];

  // Override global 2569 rules that don't apply to 2562–2565 entrants.
  const globalRuleOverrides = [
    { code: "ENG1001", source: primarySource },
    { code: "ENG1002", source: primarySource },
    { code: "PSY2007", source: primarySource },
    { code: "PSY2008", prerequisite: { course: "STA2003" }, source: primarySource },
    { code: "PSY2010", prerequisite: allOf("ENG1001", "PSY1002"), source: primarySource },
    { code: "PSY2201", source: primarySource },
    { code: "PSY2204", source: primarySource },
    { code: "PSY2402", source: primarySource },
    { code: "PSY3408", source: primarySource },
  ];

  const foundationRules = [
    { code: "PSY2008", prerequisite: { course: "STA2003" }, source: primarySource },
    { code: "PSY2010", prerequisite: allOf("ENG1001", "PSY1002"), source: primarySource },
    { code: "PSY3001", prerequisite: allOf("PSY1002", "PSY2001", "PSY2007"), source: primarySource },
    { code: "PSY3002", prerequisite: allOf("PSY2006", "PSY2008"), source: primarySource },
    { code: "PSY3003", prerequisite: allOf("PSY2008", "STA2003"), source: primarySource },
    { code: "PSY3004", prerequisite: allOf("PSY2008", "STA2003"), source: primarySource },
    { code: "PSY4001", prerequisite: allOf("PSY1002", "PSY2001", "PSY2002", "PSY2007", "PSY3004"), source: primarySource },
  ];

  const counselingRules = [
    ...foundationRules,
    { code: "PSY3201", prerequisite: { course: "PSY2201" }, source: primarySource },
    { code: "PSY3202", prerequisite: { course: "PSY2201" }, source: primarySource },
    { code: "PSY4201", prerequisite: allOf("PSY2201", "PSY3201", "PSY3202"), source: primarySource },
    { code: "PSY4202", prerequisite: { course: "PSY2001" }, source: primarySource },
    { code: "PSY2502", prerequisite: { course: "PSY2006" }, source: primarySource },
    { code: "PSY2503", prerequisite: { course: "PSY2006" }, source: primarySource },
    { code: "PSY2504", prerequisite: { course: "PSY2006" }, source: primarySource },
    { code: "PSY3208", prerequisite: { course: "PSY2006" }, source: primarySource },
    {
      code: "PSY4299",
      prerequisite: {
        all: [
          { earnedCredits: 108 },
          ...counselingPrePlacement.map((course) => ({ course })),
          { atLeast: { count: 3, of: COUNSELING_ELECTIVES_2562_2565.map((course) => ({ course })) } },
        ],
      },
      subjectCredits: { codes: FOUNDATION_CODES, credits: 39 },
      consent: PSY4299_CONSENT,
      source: primarySource,
    },
  ];

  const ioCapstoneRule = (code, consent) => ({
    code,
    prerequisite: {
      all: [
        { earnedCredits: 108 },
        ...IO_CAPSTONE_PR_CODES.map((course) => ({ course })),
        { atLeast: { count: 3, of: IO_ELECTIVES_ORIGINAL_7.map((course) => ({ course })) } },
      ],
    },
    subjectCredits: { codes: FOUNDATION_CODES, credits: 39 },
    consent,
    source: primarySource,
  });

  const ioRules = [
    ...foundationRules,
    { code: "PSY4401", prerequisite: allOf("PSY2008", "PSY3002", "PSY3003", "STA2003"), source: primarySource },
    ioCapstoneRule("PSY4499", PSY4499_CONSENT),
    ioCapstoneRule("PSY4497", PSY4497_CONSENT),
  ];

  return {
    id: "central-education-psychology",
    facultyId: "fac-edu",
    facultyName_th: "คณะศึกษาศาสตร์",
    facultyName_en: "Faculty of Education",
    name_th: "จิตวิทยา",
    name_en: "Psychology",
    degree: "วท.บ. (จิตวิทยา)",
    campus: "central",
    totalCredits: 139,
    cohort: {
      entryFrom,
      entryTo,
      note: `Official RU Faculty of Education handbooks ${entryFrom}–${entryTo} (139 credits).`,
    },
    sources,
    globalRuleOverrides,
    tracks: [
      {
        id: "counselling",
        name_th: "จิตวิทยาการปรึกษา",
        name_en: "Counseling Psychology",
        requirements: [
          geLegacy(primarySource, lawCode),
          foundationReq(primarySource),
          {
            id: "major-req",
            name_th: "วิชาเอกบังคับ (จิตวิทยาการปรึกษา)",
            name_en: "Required major courses (Counseling)",
            category: "MAJOR_REQ",
            credits: 27,
            kind: "required",
            codes: counselingReqCodes,
            source: primarySource,
          },
          {
            id: "major-elec",
            name_th: "วิชาเอกเลือก (เลือกอย่างน้อย 3 จาก 8 วิชา)",
            name_en: "Major electives (at least 3 of 8 courses)",
            category: "MAJOR_ELEC",
            credits: 9,
            kind: "pool",
            codes: COUNSELING_ELECTIVES_2562_2565,
            minCourses: 3,
            source: primarySource,
          },
          minorReq(primarySource),
          freeReq(primarySource),
        ],
        rules: counselingRules,
        plan: legacyPlanCounseling(),
        notes: [MR30_PSY4298_NOTE],
      },
      {
        id: "industrial",
        name_th: "จิตวิทยาอุตสาหกรรมและองค์การ",
        name_en: "Industrial and Organizational Psychology",
        requirements: [
          geLegacy(primarySource, lawCode),
          foundationReq(primarySource),
          {
            id: "major-req",
            name_th: "วิชาเอกบังคับ (จิตวิทยาอุตสาหกรรมและองค์การ)",
            name_en: "Required major courses (I/O Psychology)",
            category: "MAJOR_REQ",
            credits: 24,
            kind: "required",
            codes: ioFixedCodes,
            source: primarySource,
          },
          ioCapstoneReq(primarySource),
          {
            id: "major-elec",
            name_th: "วิชาเอกเลือก (เลือกอย่างน้อย 3 จาก 7 วิชา)",
            name_en: "Major electives (at least 3 of 7 courses)",
            category: "MAJOR_ELEC",
            credits: 9,
            kind: "pool",
            codes: IO_ELECTIVES_ORIGINAL_7,
            minCourses: 3,
            source: primarySource,
          },
          minorReq(primarySource),
          freeReq(primarySource),
        ],
        rules: ioRules,
        plan: legacyPlanIO(),
        notes: [IO_PLACEMENT_NOTE_LEGACY],
      },
    ],
  };
}

function build2566Variant() {
  const src = SOURCES[2566];
  const counselingReqCodes = [
    "PSY2201", "PSY2204", "PSY3201", "PSY3202", "PSY3210", "PSY3217", "PSY3304", "PSY4201", "PSY4202", "PSY4299",
  ];
  const counselingPrePlacement = counselingReqCodes.filter((c) => c !== "PSY4299");
  const ioFixedCodes = [
    "PSY2401", "PSY2402", "PSY2404", "PSY3401", "PSY3402", "PSY3403", "PSY3408", "PSY4401", "PSY4405",
  ];

  const statsOrRam = { any: [{ course: "RAM1204" }, { course: "STA2003" }] };

  const globalRuleOverrides = [
    { code: "PSY2007", source: src },
    { code: "PSY2008", prerequisite: statsOrRam, source: src },
    { code: "PSY2201", source: src },
    { code: "PSY2204", source: src },
    { code: "PSY2402", source: src },
    { code: "PSY3408", source: src },
  ];

  const foundationRules = [
    { code: "PSY2008", prerequisite: statsOrRam, source: src },
    { code: "PSY2010", prerequisite: { course: "PSY1002" }, source: src },
    { code: "PSY3001", prerequisite: allOf("PSY1002", "PSY2001", "PSY2007"), source: src },
    { code: "PSY3002", prerequisite: allOf("PSY2006", "PSY2008"), source: src },
    { code: "PSY3003", prerequisite: { all: [statsOrRam, { course: "PSY2008" }] }, source: src },
    { code: "PSY3004", prerequisite: { all: [statsOrRam, { course: "PSY2008" }] }, source: src },
    { code: "PSY4001", prerequisite: allOf("PSY1002", "PSY2001", "PSY2002", "PSY2007", "PSY3004"), source: src },
  ];

  const counselingRules = [
    ...foundationRules,
    { code: "PSY3201", prerequisite: { course: "PSY2201" }, source: src },
    { code: "PSY3202", prerequisite: { course: "PSY2201" }, source: src },
    { code: "PSY4201", prerequisite: allOf("PSY2201", "PSY3201", "PSY3202"), source: src },
    { code: "PSY4202", prerequisite: { course: "PSY2001" }, source: src },
    { code: "PSY3208", prerequisite: { course: "PSY2006" }, source: src },
    {
      code: "PSY4299",
      prerequisite: {
        all: [
          { earnedCredits: 108 },
          ...counselingPrePlacement.map((course) => ({ course })),
          { atLeast: { count: 3, of: COUNSELING_ELECTIVES_2566_2569.map((course) => ({ course })) } },
        ],
      },
      subjectCredits: { codes: FOUNDATION_CODES, credits: 39 },
      consent: PSY4299_CONSENT,
      source: src,
    },
  ];

  const ioCapstoneRule = (code, consent) => ({
    code,
    prerequisite: {
      all: [
        { earnedCredits: 108 },
        ...IO_CAPSTONE_PR_CODES.map((course) => ({ course })),
        { atLeast: { count: 3, of: IO_ELECTIVES_2566_2569.map((course) => ({ course })) } },
      ],
    },
    subjectCredits: { codes: FOUNDATION_CODES, credits: 39 },
    consent,
    source: src,
  });

  const ioRules = [
    ...foundationRules,
    { code: "PSY4401", prerequisite: allOf("PSY2008", "PSY3002", "PSY3003"), source: src },
    ioCapstoneRule("PSY4499", PSY4499_CONSENT),
    ioCapstoneRule("PSY4497", PSY4497_CONSENT),
  ];

  return {
    id: "central-education-psychology",
    facultyId: "fac-edu",
    facultyName_th: "คณะศึกษาศาสตร์",
    facultyName_en: "Faculty of Education",
    name_th: "จิตวิทยา",
    name_en: "Psychology",
    degree: "วท.บ. (จิตวิทยา)",
    campus: "central",
    totalCredits: 138,
    cohort: {
      entryFrom: 2566,
      entryTo: 2566,
      note: "Official RU Faculty of Education handbook 2566 (138 credits; transition year to RAM1101–RAM1312 GE).",
    },
    sources: [src],
    globalRuleOverrides,
    tracks: [
      {
        id: "counselling",
        name_th: "จิตวิทยาการปรึกษา",
        name_en: "Counseling Psychology",
        requirements: [
          geModern(src),
          foundationReq(src),
          {
            id: "major-req",
            name_th: "วิชาเอกบังคับ (จิตวิทยาการปรึกษา)",
            name_en: "Required major courses (Counseling)",
            category: "MAJOR_REQ",
            credits: 30,
            kind: "required",
            codes: counselingReqCodes,
            source: src,
          },
          {
            id: "major-elec",
            name_th: "วิชาเอกเลือก (เลือกอย่างน้อย 3 จาก 12 วิชา)",
            name_en: "Major electives (at least 3 of 12 courses)",
            category: "MAJOR_ELEC",
            credits: 9,
            kind: "pool",
            codes: COUNSELING_ELECTIVES_2566_2569,
            minCourses: 3,
            source: src,
          },
          minorReq(src),
          freeReq(src),
        ],
        rules: counselingRules,
        plan: modernPlanCounseling(),
        notes: [COHORT_2566_TRANSITION_NOTE, MR30_PSY4298_NOTE],
      },
      {
        id: "industrial",
        name_th: "จิตวิทยาอุตสาหกรรมและองค์การ",
        name_en: "Industrial and Organizational Psychology",
        requirements: [
          geModern(src),
          foundationReq(src),
          {
            id: "major-req",
            name_th: "วิชาเอกบังคับ (จิตวิทยาอุตสาหกรรมและองค์การ)",
            name_en: "Required major courses (I/O Psychology)",
            category: "MAJOR_REQ",
            credits: 27,
            kind: "required",
            codes: ioFixedCodes,
            source: src,
          },
          ioCapstoneReq(src),
          {
            id: "major-elec",
            name_th: "วิชาเอกเลือก (เลือกอย่างน้อย 3 จาก 10 วิชา)",
            name_en: "Major electives (at least 3 of 10 courses)",
            category: "MAJOR_ELEC",
            credits: 9,
            kind: "pool",
            codes: IO_ELECTIVES_2566_2569,
            minCourses: 3,
            source: src,
          },
          minorReq(src),
          freeReq(src),
        ],
        rules: ioRules,
        plan: modernPlanIO(),
        notes: [COHORT_2566_TRANSITION_NOTE, IO_ELECTIVES_STALE_7_NOTE],
      },
    ],
  };
}

function buildModernVariant({ year, entryTo, hasPsy2007Pr, hasPsy4203Pr, hasPsy3304And3213Pr }) {
  const src = SOURCES[year];
  const counselingReqCodes = [
    "PSY2201", "PSY2204", "PSY3201", "PSY3202", "PSY3210", "PSY3217", "PSY3304", "PSY4201", "PSY4202", "PSY4299",
  ];
  const counselingPrePlacement = counselingReqCodes.filter((c) => c !== "PSY4299");
  const ioFixedCodes = [
    "PSY2401", "PSY2402", "PSY2404", "PSY3401", "PSY3402", "PSY3403", "PSY3408", "PSY4401", "PSY4405",
  ];

  const globalRuleOverrides = hasPsy2007Pr ? undefined : [{ code: "PSY2007", source: src }];

  const commonFoundationRules = [
    ...(hasPsy2007Pr ? [{ code: "PSY2007", prerequisite: { course: "PSY1002" }, source: src }] : []),
    { code: "PSY2008", prerequisite: { course: "RAM1204" }, source: src },
    { code: "PSY2009", prerequisite: { course: "PSY1002" }, source: src },
    { code: "PSY2010", prerequisite: { course: "PSY1002" }, source: src },
    { code: "PSY3001", prerequisite: allOf("PSY1002", "PSY2001", "PSY2007"), source: src },
    { code: "PSY3002", prerequisite: allOf("PSY2006", "PSY2008"), source: src },
    { code: "PSY3003", prerequisite: allOf("RAM1204", "PSY2008"), source: src },
    // Counseling guide prints typo PSY3000; I/O guide & 2/2569 MR30 p.149 confirm PSY3003.
    { code: "PSY3004", prerequisite: allOf("RAM1204", "PSY2008", "PSY3003", "PSY1002"), source: SOURCES.mr30_2_2569 },
  ];

  const counselingRules = [
    ...commonFoundationRules,
    { code: "PSY4001", prerequisite: allOf("PSY1002", "PSY2001", "PSY2002", "PSY3001"), source: src },
    { code: "PSY2201", prerequisite: allOf("PSY1002", "PSY2006"), source: src },
    { code: "PSY2204", prerequisite: allOf("PSY2005", "PSY2201"), source: src },
    { code: "PSY3201", prerequisite: { course: "PSY2201" }, source: src },
    { code: "PSY3202", prerequisite: { course: "PSY2201" }, source: src },
    { code: "PSY3217", prerequisite: allOf("PSY2002", "PSY2201", "PSY3201", "PSY3202"), source: src },
    { code: "PSY3210", prerequisite: { course: "PSY3217" }, source: src },
    ...(hasPsy3304And3213Pr ? [{ code: "PSY3304", prerequisite: { course: "PSY2002" }, source: src }] : []),
    { code: "PSY4201", prerequisite: allOf("PSY2201", "PSY3201", "PSY3202", "PSY3217"), source: src },
    { code: "PSY4202", prerequisite: { course: "PSY2001" }, source: src },
    { code: "PSY3208", prerequisite: { course: "PSY2006" }, source: src },
    ...(hasPsy3304And3213Pr ? [{ code: "PSY3213", prerequisite: { course: "PSY3217" }, source: src }] : []),
    ...(hasPsy4203Pr ? [{ code: "PSY4203", prerequisite: allOf("PSY2008", "PSY3003", "PSY3004"), source: src }] : []),
    {
      code: "PSY4299",
      prerequisite: {
        all: [
          { earnedCredits: 108 },
          ...new Set([
            "PSY1002", "PSY2008", "PSY3003", "PSY3004", "PSY3202", "PSY4201",
            ...counselingPrePlacement,
          ]),
        ].map((item) => (typeof item === "string" ? { course: item } : item)).concat([
          { atLeast: { count: 3, of: COUNSELING_ELECTIVES_2566_2569.map((course) => ({ course })) } },
        ]),
      },
      subjectCredits: { codes: FOUNDATION_CODES, credits: 39 },
      consent: PSY4299_CONSENT,
      source: src,
    },
  ];

  const ioCapstoneRule = (code, consent) => ({
    code,
    prerequisite: {
      all: [
        { earnedCredits: 108 },
        ...IO_CAPSTONE_PR_CODES.map((course) => ({ course })),
        { atLeast: { count: 3, of: IO_ELECTIVES_2566_2569.map((course) => ({ course })) } },
      ],
    },
    subjectCredits: { codes: FOUNDATION_CODES, credits: 39 },
    consent,
    source: src,
  });

  const ioRules = [
    ...commonFoundationRules,
    { code: "PSY4001", prerequisite: allOf("PSY1002", "PSY2001", "PSY2002", "PSY2007", "PSY3004"), source: src },
    { code: "PSY2402", prerequisite: { course: "PSY2401" }, source: src },
    { code: "PSY3408", prerequisite: allOf("PSY1002", "PSY2001", "PSY2401", "PSY2402"), source: src },
    { code: "PSY4401", prerequisite: allOf("PSY2008", "PSY3002", "PSY3003"), source: src },
    {
      code: "PSY4498",
      prerequisite: allOf(
        "PSY2005", "PSY2009", "PSY2401", "PSY2402", "PSY2404",
        "PSY3001", "PSY3002", "PSY3003", "PSY3004",
        "PSY3402", "PSY3403", "PSY3408", "PSY4401", "PSY4405"
      ),
      source: src,
    },
    ioCapstoneRule("PSY4499", PSY4499_CONSENT),
    ioCapstoneRule("PSY4497", PSY4497_CONSENT),
  ];

  return {
    id: "central-education-psychology",
    facultyId: "fac-edu",
    facultyName_th: "คณะศึกษาศาสตร์",
    facultyName_en: "Faculty of Education",
    name_th: "จิตวิทยา",
    name_en: "Psychology",
    degree: "วท.บ. (จิตวิทยา)",
    campus: "central",
    totalCredits: 138,
    cohort: {
      entryFrom: year,
      ...(entryTo !== undefined ? { entryTo } : {}),
      note: entryTo !== undefined
        ? `Official RU Faculty of Education handbook ${year} (138 credits).`
        : `Official RU Faculty of Education handbook ${year} (138 credits); historical 2562–2568 cohorts are encoded in cohortVariants.`,
    },
    sources: [src, SOURCES.mr30_2_2569],
    ...(globalRuleOverrides ? { globalRuleOverrides } : {}),
    tracks: [
      {
        id: "counselling",
        name_th: "จิตวิทยาการปรึกษา",
        name_en: "Counseling Psychology",
        requirements: [
          geModern(src),
          foundationReq(src),
          {
            id: "major-req",
            name_th: "วิชาเอกบังคับ (จิตวิทยาการปรึกษา)",
            name_en: "Required major courses (Counseling)",
            category: "MAJOR_REQ",
            credits: 30,
            kind: "required",
            codes: counselingReqCodes,
            source: src,
          },
          {
            id: "major-elec",
            name_th: "วิชาเอกเลือก (เลือกอย่างน้อย 3 จาก 12 วิชา)",
            name_en: "Major electives (at least 3 of 12 courses)",
            category: "MAJOR_ELEC",
            credits: 9,
            kind: "pool",
            codes: COUNSELING_ELECTIVES_2566_2569,
            minCourses: 3,
            source: src,
          },
          minorReq(src),
          freeReq(src),
        ],
        rules: counselingRules,
        plan: modernPlanCounseling(),
        notes: [MR30_PSY4298_NOTE, COUNSELING_ORDER_NOTE],
      },
      {
        id: "industrial",
        name_th: "จิตวิทยาอุตสาหกรรมและองค์การ",
        name_en: "Industrial and Organizational Psychology",
        requirements: [
          geModern(src),
          foundationReq(src),
          {
            id: "major-req",
            name_th: "วิชาเอกบังคับ (จิตวิทยาอุตสาหกรรมและองค์การ)",
            name_en: "Required major courses (I/O Psychology)",
            category: "MAJOR_REQ",
            credits: 27,
            kind: "required",
            codes: ioFixedCodes,
            source: src,
          },
          ioCapstoneReq(src),
          {
            id: "major-elec",
            name_th: "วิชาเอกเลือก (เลือกอย่างน้อย 3 จาก 10 วิชา)",
            name_en: "Major electives (at least 3 of 10 courses)",
            category: "MAJOR_ELEC",
            credits: 9,
            kind: "pool",
            codes: IO_ELECTIVES_2566_2569,
            minCourses: 3,
            source: src,
          },
          minorReq(src),
          freeReq(src),
        ],
        rules: ioRules,
        plan: modernPlanIO(),
        notes: [IO_ELECTIVES_STALE_7_NOTE],
      },
    ],
  };
}

const programme2569 = {
  ...buildModernVariant({ year: 2569, hasPsy2007Pr: true, hasPsy4203Pr: true, hasPsy3304And3213Pr: true }),
  cohortVariants: [
    buildLegacyVariant({ entryFrom: 2562, entryTo: 2563, lawCode: "LAW1004", sources: [SOURCES[2562], SOURCES[2563]], primarySource: SOURCES[2563] }),
    buildLegacyVariant({ entryFrom: 2564, entryTo: 2565, lawCode: "LAW1104", sources: [SOURCES[2564], SOURCES[2565]], primarySource: SOURCES[2565] }),
    build2566Variant(),
    buildModernVariant({ year: 2567, entryTo: 2567, hasPsy2007Pr: false, hasPsy4203Pr: false, hasPsy3304And3213Pr: false }),
    buildModernVariant({ year: 2568, entryTo: 2568, hasPsy2007Pr: true, hasPsy4203Pr: true, hasPsy3304And3213Pr: false }),
  ],
};

const NEW_AND_UPDATED_COURSES = [
  { code: "PSY2502", name_th: "จิตวิทยาเด็ก", name_en: "Child Psychology", credits: 3, catalogueOnly: true, source: SOURCES[2565] },
  { code: "PSY2503", name_th: "จิตวิทยาวัยรุ่น", name_en: "Adolescence Psychology", credits: 3, catalogueOnly: true, source: SOURCES[2565] },
  { code: "PSY2504", name_th: "จิตวิทยาผู้ใหญ่และผู้สูงอายุ", name_en: "Psychology of Adulthood and Aging", credits: 3, catalogueOnly: true, source: SOURCES[2565] },
  { code: "PSY3203", name_th: "เทคนิคการวางแผนอาชีพและบริการสนเทศ", name_en: "Techniques in Career Planning and Information Service", credits: 3, catalogueOnly: true, source: SOURCES[2565] },
  { code: "PSY4201", name_th: "เทคนิคและปฏิบัติการทางจิตวิทยาการปรึกษา", name_en: "Techniques and Practicum in Counseling Psychology", credits: 3, catalogueOnly: false, source: SOURCES[2569] },
  { code: "PSY4497", name_th: "การศึกษาและวิจัยรายบุคคลทางจิตวิทยาอุตสาหกรรมและองค์การ", name_en: "Individual Research in Industrial and Organizational Psychology", credits: 3, catalogueOnly: false, source: SOURCES[2569] },
  { code: "PSY4499", name_th: "การฝึกงานทางจิตวิทยาอุตสาหกรรมและองค์การ", name_en: "Field Work in Industrial and Organizational Psychology", credits: 3, catalogueOnly: false, source: SOURCES[2569] },
];

const bundle = {
  programmes: [programme2569],
  courses: NEW_AND_UPDATED_COURSES,
  minors: [],
  globalRules: [],
};

const bundlePath = resolve(ROOT, "server/data/curricula/psychology.json");
writeFileSync(bundlePath, JSON.stringify(bundle, null, 2) + "\n", "utf8");

const esc = (s) => s.replace(/'/g, "''");
const sqlLines = [
  "-- Cohort-versioned Psychology (central-education-psychology) graduation plans for 2562–2569.",
  "-- Backed by official RU Faculty of Education admission handbooks 2562–2569 and 2/2569 ม.ร.30.",
  "-- Additive only: preserves all existing programmes, courses, and student records.",
  "",
  "-- Historical 2562–2565 Counseling Psychology major electives (catalogue-only for older cohorts).",
  ...NEW_AND_UPDATED_COURSES.slice(0, 3).map(
    (c) => `INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category, catalogue_only) VALUES ('${c.code}', '${esc(c.name_th)}', '${esc(c.name_en)}', ${c.credits}, 'MAJOR', 1);`
  ),
  "",
  "-- Fill verified Thai/English display names for Psychology degree courses with blank titles.",
  ...NEW_AND_UPDATED_COURSES.slice(3).map(
    (c) => `UPDATE courses SET name_th = '${esc(c.name_th)}', name_en = COALESCE(NULLIF(name_en, ''), '${esc(c.name_en)}'), catalogue_only = ${c.catalogueOnly ? 1 : 0} WHERE code = '${c.code}' AND (name_th IS NULL OR name_th = '');`
  ),
  "",
  "-- Publish cohort-versioned Psychology curriculum (Counseling Psychology & I/O Psychology, 2562–2569).",
  `INSERT OR REPLACE INTO curriculum_programs (program_id, definition_json) VALUES ('central-education-psychology', '${esc(JSON.stringify(programme2569))}');`,
  "",
];

const migrationPath = resolve(ROOT, "server/migrations/092_psychology_curricula_2562_2569.sql");
writeFileSync(migrationPath, sqlLines.join("\n"), "utf8");

console.log("Wrote:", bundlePath);
console.log("Wrote:", migrationPath);
