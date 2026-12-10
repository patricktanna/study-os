/**
 * Termie Interactive Tour & Step-by-Step Walkthrough scripts (Thai + English).
 * Pure data + helpers (zero DOM/JSX/SVG imports) so tour flows are easy to maintain and unit-test.
 */
import type { DestId } from "./sections.ts";

export type TourTab = DestId | "settings";
export type TourPose = "wave" | "point" | "talk" | "wink" | "excited" | "worried" | "determined";
export type TourMotion = "idle" | "celebrate" | "encourage" | "determined" | "explain";
export type TourPupRest = "sit" | "hop" | "curious";

export interface BiText {
  th: string;
  en: string;
}

export type GuideId =
  | "passed-courses"
  | "credit-transfers"
  | "term-courses"
  | "grades-target-gpa"
  | "retake-exams"
  | "lecture-summaries"
  | "lecture-quizzes"
  | "study-plan-reminders";

export interface TourBranch {
  id: string;
  label: BiText;
  subtitle?: BiText;
  jumpToStepId?: string;
  startGuideId?: GuideId;
}

export interface TourStep {
  id: string;
  /** Screen to navigate to before showing this step (if omitted, stays on current screen). */
  screen?: TourTab;
  /**
   * Comma-separated list of `data-tour="<key>"` anchor keys.
   * The first visible element found in the DOM is highlighted and visited by the robot pup.
   */
  target?: string;
  pose: TourPose;
  motion?: TourMotion;
  /** Pup's resting pose after running over and sniffing the target (defaults to "sit"). */
  pupRest?: TourPupRest;
  title: BiText;
  body: BiText;
  /** Optional interactive action prompt shown below body. */
  hint?: BiText;
  /** When true, clicking the highlighted element triggers a happy pup hop and advances to the next step. */
  advanceOnClick?: boolean;
  /** Branching quick-path choices (e.g. first sign-in welcome question). */
  branches?: TourBranch[];
  /** Clickable step-by-step walkthrough guides offered on the final bubble of a screen overview. */
  guideMenu?: GuideId[];
  /** Offer a button to replay the quick 1-minute full app tour. */
  showFullTourButton?: boolean;
}

export interface GuideMeta {
  id: GuideId;
  icon: string;
  title: BiText;
  subtitle: BiText;
  steps: TourStep[];
}

export const FIRST_TOUR_PENDING_KEY = "studyos.firstTourPending";

export function tourSeenKey(userId: string): string {
  return `studyos.tourSeen:${userId}`;
}

export function tourAnnouncedKey(userId: string): string {
  return `studyos.tourAnnounced:${userId}`;
}

/**
 * One-time quick Termie announcement for existing users on their first visit after deployment,
 * pointing them to the new "?" help button (with optional 1-tap jump to try it or run the full tour).
 */
export function buildExistingUserAnnouncement(): TourStep[] {
  return [
    {
      id: "ann-help-btn",
      target: "help-tour-btn",
      pose: "wave",
      motion: "celebrate",
      pupRest: "hop",
      title: {
        th: "ใหม่! กดปุ่ม「?」เรียกน้องเทอมได้ทุกหน้า ✨",
        en: "New! Tap \"?\" on any screen for help ✨",
      },
      body: {
        th: "ตอนนี้พี่กดปุ่มช่วยเหลือ「?」ด้านบนนี้ได้จากทุกหน้าเลยค่ะ เพื่อดูภาพรวมของหน้านั้น หรือให้น้องเทอมกับเจ้าตูบช่วยสอนจับมือทำทีละขั้นแบบละเอียดได้เลยน้า!",
        en: "You can now tap the \"?\" Help icon at the top of any screen for a quick feature overview and live step-by-step instructions from me and my robo-pup!",
      },
      showFullTourButton: true,
    },
  ];
}

export function pickText(text: BiText, lang: "th" | "en"): string {
  return lang === "en" ? text.en : text.th;
}

/**
 * 8 in-depth interactive step-by-step walkthroughs covering the most frequent student questions.
 */
export const GUIDES: Record<GuideId, GuideMeta> = {
  "passed-courses": {
    id: "passed-courses",
    icon: "checkCircle",
    title: { th: "บันทึกวิชาที่สอบผ่านแล้ว", en: "Log passed courses" },
    subtitle: { th: "อัปเดตหน่วยกิตสะสมและแผนเรียนจบ", en: "Update credits & graduation path" },
    steps: [
      {
        id: "gp-1",
        screen: "trail",
        target: "trail-passed-card,trail-setup-panel",
        pose: "point",
        motion: "explain",
        title: { th: "1. เปิดการ์ดวิชาที่ผ่านแล้ว", en: "1. Open Passed Courses" },
        body: {
          th: "การ์ดนี้คือที่เก็บวิชาทั้งหมดที่พี่สอบผ่านกับ ม.รามฯ ค่ะ กดปุ่ม「เพิ่มวิชาที่ผ่านแล้ว」ตรงนี้ได้เลย (ลองกดจริงได้เลยนะคะ น้องเทอมรออยู่!)",
          en: "This card holds every RU course you've already passed. Tap \"Add passed courses\" right here — you can try it live while I stay here!",
        },
        hint: { th: "แตะปุ่มในการ์ดที่ไฮไลต์ หรือกด ถัดไป เพื่อดูขั้นต่อไป", en: "Tap the highlighted card/button, or press Next" },
        advanceOnClick: true,
      },
      {
        id: "gp-2",
        screen: "trail",
        target: "trail-hero,trail-passed-card",
        pose: "talk",
        motion: "explain",
        title: { th: "2. ติ๊กวิชาที่สอบผ่านแล้วกดบันทึก", en: "2. Tick passed courses & save" },
        body: {
          th: "ค้นหารหัสวิชา (เช่น RAM1111, LAW1101) แล้วติ๊กเลือกทีเดียวหลายวิชาได้เลยค่ะ พอบันทึกแล้ว แผนที่เส้นทางและหน่วยกิตแต่ละหมวดจะอัปเดตให้ทันที",
          en: "Search course codes (like RAM1111 or LAW1101) and tick as many as you've passed. Once saved, your trail map and category bars update automatically.",
        },
      },
      {
        id: "gp-3",
        screen: "planner",
        target: "planner-grades-tab,planner-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "3. ใส่เกรดเพื่อคำนวณ GPA", en: "3. Add grades for GPA" },
        body: {
          th: "อยากรู้เกรดเฉลี่ยสะสม (GPA) ด้วย มาเลือกเกรด A–D ของแต่ละวิชาที่หน้า「เกรด」นี้ได้เลยค่ะ (ส่วนวิชาที่เทียบโอนจะไม่ถูกนำมาคิด GPA น้า)",
          en: "To see your cumulative GPA, pick your A–D grades right here on the Grades screen. Transferred credits are automatically excluded from GPA.",
        },
      },
    ],
  },

  "credit-transfers": {
    id: "credit-transfers",
    icon: "clipboard",
    title: { th: "เทียบโอนหน่วยกิต / ยกเว้นหมวดวิชา", en: "Credit transfers & exemptions" },
    subtitle: { th: "ปวส. / ป.ตรีใบที่ 2 / ย้ายคณะ", en: "Transfer students & block exemptions" },
    steps: [
      {
        id: "gt-1",
        screen: "trail",
        target: "trail-transfers-card,trail-setup-panel",
        pose: "point",
        motion: "explain",
        title: { th: "1. เปิดหน้าเทียบโอนหน่วยกิต", en: "1. Open Credit Transfers" },
        body: {
          th: "กดปุ่มในการ์ด「เทียบโอนหน่วยกิตและยกเว้นหมวดวิชา」นี้ได้เลยค่ะ ใช้ได้ทั้งเทียบโอนจากสถาบันอื่น ปวส. ป.ตรีใบที่ 2 หรือย้ายคณะ",
          en: "Tap \"Credit transfers & exemptions\" right here — works for external transfers, diplomas, second degrees, or faculty switches.",
        },
        hint: { th: "ลองกดเปิดการ์ดที่ไฮไลต์ได้เลยค่ะ", en: "Try tapping the highlighted card" },
        advanceOnClick: true,
      },
      {
        id: "gt-2",
        screen: "trail",
        target: "trail-transfers-card,trail-hero",
        pose: "talk",
        motion: "explain",
        title: { th: "2. เลือกระหว่างรายวิชา หรือแบบเหมาหมวด", en: "2. Specific courses vs. category block" },
        body: {
          th: "ถ้ารู้รหัสวิชา ม.รามฯ ที่เทียบได้ ให้ใส่ในข้อ 1 (เทียบโอนรายวิชา) แต่ถ้ามหาลัยยกเว้นให้เป็นจำนวนหน่วยกิต (เช่น วิชาเลือกเสรี 6 นก.) ให้ใส่ในข้อ 2 (ยกเว้นแบบเหมาหมวด) ค่ะ",
          en: "If you know the exact RU course codes granted, add them in section 1. If RU waived a block of credits (e.g. 6 free electives), add a category exemption in section 2.",
        },
      },
      {
        id: "gt-3",
        screen: "trail",
        target: "trail-hero",
        pose: "wink",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "3. ยอดหน่วยกิตที่ต้องเรียนลดลงทันที!", en: "3. Remaining credits update instantly!" },
        body: {
          th: "วิชาที่เทียบโอนจะนับรวมเป็นหน่วยกิตสะสมให้ครบเกณฑ์จบการศึกษา แต่จะไม่ถูกนำไปเฉลี่ยใน GPA ค่ะ สบายใจได้เลย ✨",
          en: "Transferred credits count toward graduation right away while staying cleanly out of your GPA calculation.",
        },
      },
    ],
  },

  "term-courses": {
    id: "term-courses",
    icon: "calendarRange",
    title: { th: "เลือก / แก้ไขวิชาที่ลงเทอมนี้", en: "Pick or edit this term's courses" },
    subtitle: { th: "ตารางเรียน & ตารางสอบขึ้นให้อัตโนมัติ", en: "Auto-fills timetable & exam dates" },
    steps: [
      {
        id: "gc-1",
        screen: "trail",
        target: "trail-courses-btn,trail-choose-card,trail-hero",
        pose: "point",
        motion: "explain",
        title: { th: "1. กดเลือกหรือแก้ไขวิชาเทอมนี้", en: "1. Open This Term's Courses" },
        body: {
          th: "กดปุ่มนี้เพื่อเลือกวิชาที่พี่ลงทะเบียนเรียนในเทอมปัจจุบันค่ะ (เลือกได้ทั้งวิชาตามแผนและวิชาที่อยากลงเพิ่มเองเลย)",
          en: "Tap here to pick the courses you're taking this term — either from your suggested plan or by searching any RU course.",
        },
        hint: { th: "ลองกดปุ่มที่ไฮไลต์เพื่อเปิดรายการวิชาได้เลยค่ะ", en: "Tap the highlighted button to open the course picker" },
        advanceOnClick: true,
      },
      {
        id: "gc-2",
        screen: "timetable",
        target: "nav-classes,screen-root",
        pose: "talk",
        motion: "explain",
        title: { th: "2. ตารางเรียนขึ้นให้อัตโนมัติ", en: "2. Timetable fills automatically" },
        body: {
          th: "พอเลือกวิชาเสร็จ ตารางเรียนรายสัปดาห์พร้อมห้องเรียนและเวลาจะมาโชว์ในหน้า「ตารางเรียน」ทันทีเลยค่ะ",
          en: "As soon as you save your courses, your weekly class schedule, times, and buildings appear here automatically.",
        },
      },
      {
        id: "gc-3",
        screen: "exams",
        target: "exams-list,screen-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "3. ตารางสอบและแจ้งเตือนชนเวลาก็พร้อม!", en: "3. Exams & clash alerts ready!" },
        body: {
          th: "วัน-เวลาสอบ ม.ร.30 ของทุกวิชาก็จะขึ้นในหน้า「ตารางสอบ」พร้อมช่วยเตือนทันทีถ้ามีวิชาที่สอบวัน-เวลาชนกันค่ะ ✨",
          en: "Official exam dates appear here automatically, with instant warnings if two courses clash on the same exam slot.",
        },
      },
    ],
  },

  "grades-target-gpa": {
    id: "grades-target-gpa",
    icon: "graduationCap",
    title: { th: "ใส่เกรด & คำนวณเกรดสู่ GPA เป้าหมาย", en: "Enter grades & Target GPA planner" },
    subtitle: { th: "รู้ทันทีว่าต้องทำเกรดอีกเท่าไหร่ให้ถึงเป้า", en: "See what grades you need to hit your goal" },
    steps: [
      {
        id: "gg-1",
        screen: "planner",
        target: "planner-grades-tab",
        pose: "point",
        motion: "explain",
        title: { th: "1. ใส่เกรดวิชาที่สอบผ่านแล้ว", en: "1. Enter your earned grades" },
        body: {
          th: "ในแท็บ「ผลการเรียน」เลือกเกรด (A, B+, B...) ให้แต่ละวิชาที่สอบผ่านแล้ว ระบบจะรวม GPA สะสมปัจจุบันให้อัตโนมัติค่ะ",
          en: "In the Grades tab, select the grade (A, B+, B...) for each passed course to compute your current GPA.",
        },
      },
      {
        id: "gg-2",
        screen: "planner",
        target: "planner-whatif-tab",
        pose: "point",
        motion: "explain",
        title: { th: "2. สลับไปแท็บ ลองคำนวณ \"ถ้าได้เกรด...\"", en: "2. Switch to the What-If tab" },
        body: {
          th: "ลองกดแท็บนี้เลยค่ะ! ด้านในมีทั้งเครื่องคำนวณเกรดเป้าหมาย และช่องจำลองเกรดล่วงหน้าแต่ละวิชา",
          en: "Tap this tab to open both the reverse Target GPA calculator and course-by-course grade simulator.",
        },
        hint: { th: "ลองแตะแท็บที่ไฮไลต์ได้เลยค่ะ", en: "Tap the highlighted tab" },
        advanceOnClick: true,
      },
      {
        id: "gg-3",
        screen: "planner",
        target: "planner-target-gpa,planner-whatif-tab",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "3. เลือกเป้าหมาย GPA ได้เลย!", en: "3. Pick your target GPA!" },
        body: {
          th: "กดปุ่มลัด 2.50, 3.00 หรือเกียรตินิยม (3.25 / 3.60) แล้วเลือกจำนวนหน่วยกิตที่จะลงเพิ่ม น้องเทอมจะคำนวณทันทีว่าต้องทำเกรดเฉลี่ยอีกเท่าไหร่ค่ะ 🌟",
          en: "Tap a preset (2.50, 3.00, Honours 3.25 / 3.60) and credits ahead — I'll calculate the exact average grade you need!",
        },
      },
    ],
  },

  "retake-exams": {
    id: "retake-exams",
    icon: "fileEdit",
    title: { th: "เพิ่มวิชาสอบซ่อม & แก้ห้องสอบ", en: "Add retake exams & room details" },
    subtitle: { th: "ดึงวันสอบซ่อม ม.รามฯ ให้อัตโนมัติ", en: "Auto-fills official RU retake dates" },
    steps: [
      {
        id: "gr-1",
        screen: "exams",
        target: "exams-retake-section,exams-list",
        pose: "point",
        motion: "explain",
        title: { th: "1. เลื่อนมาที่ส่วน「สอบซ่อม」", en: "1. Find the Retake Exams section" },
        body: {
          th: "ตรงนี้ใช้บันทึกวิชาที่ลงสอบซ่อมค่ะ พอกดเพิ่มวิชา ระบบจะดึงวัน-เวลาสอบซ่อมทางการของทั้งส่วนกลางและส่วนภูมิภาคมาให้เลย",
          en: "Track any retake exams here. Official Central and Regional retake dates & time slots auto-fill as soon as you pick a course.",
        },
      },
      {
        id: "gr-2",
        screen: "exams",
        target: "exams-add-retake,exams-retake-section",
        pose: "point",
        motion: "explain",
        title: { th: "2. กดปุ่มเพิ่มวิชาสอบซ่อม", en: "2. Tap Add Retake Exam" },
        body: {
          th: "ลองกดปุ่มนี้แล้วพิมพ์รหัสวิชา (เช่น RAM1111) ได้เลยค่ะ แล้วค่อยมาใส่เลขตึก/ห้องสอบจาก e-Service ทีหลังได้ด้วย",
          en: "Tap here to search and add a course code (like RAM1111). You can add your exact room & seat once RU e-Service posts it.",
        },
        hint: { th: "แตะปุ่มที่ไฮไลต์เพื่อลองเพิ่มวิชาสอบซ่อม", en: "Tap the highlighted button to try it" },
        advanceOnClick: true,
      },
      {
        id: "gr-3",
        screen: "exams",
        target: "exams-retake-section,exams-list",
        pose: "wink",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "3. ติ๊ก「สอบผ่านแล้ว」เมื่อผลออก", en: "3. Mark passed when results arrive" },
        body: {
          th: "พอสอบซ่อมผ่านแล้ว กด「สอบผ่านแล้ว」ในรายการได้เลย วิชานั้นจะย้ายเข้าหน้าวิชาที่ผ่านแล้วให้อัตโนมัติค่ะ ✨",
          en: "Once you pass a retake, tap \"Passed\" on the card and it moves straight into your passed courses!",
        },
      },
    ],
  },

  "lecture-summaries": {
    id: "lecture-summaries",
    icon: "library",
    title: { th: "อ่านสรุปคำบรรยาย AI & อัปโหลดชีท", en: "AI lecture summaries & PDF upload" },
    subtitle: { th: "อ่านสรุปได้เลยไม่ต้องล็อกอิน RU", en: "Read summaries in-app or upload sheets" },
    steps: [
      {
        id: "gl-1",
        screen: "library",
        target: "library-lectures-tab,library-root",
        pose: "point",
        motion: "explain",
        title: { th: "1. เปิดแท็บ「การบรรยาย」", en: "1. Open the Lectures tab" },
        body: {
          th: "ส่วนนี้รวมคำบรรยายแยกตามวิชาไว้ให้ค่ะ กดปุ่มสีม่วง「โน้ต」เพื่ออ่านสรุปคำบรรยาย AI ได้ทันทีโดยไม่ต้องใช้รหัสนักศึกษา ม.รามฯ เลย (ส่วนปุ่ม「ดูวิดีโอ ↗」จะพาไปเว็บ RU On Demand)",
          en: "Lectures are grouped by course here. Tap the purple \"Notes\" button to read AI summaries directly in-app (no RU login needed), or \"Watch ↗\" for RU On Demand.",
        },
        hint: { th: "ลองแตะที่ชื่อวิชาหรือปุ่มโน้ตได้เลยค่ะ", en: "Tap a course or the purple Notes button" },
        advanceOnClick: true,
      },
      {
        id: "gl-2",
        screen: "library",
        target: "library-docs-tab,library-root",
        pose: "point",
        motion: "explain",
        title: { th: "2. อัปโหลดชีท PDF หรือสไลด์เอง", en: "2. Upload your own PDFs or slides" },
        body: {
          th: "ถ้ามีชีทสรุปหรือไฟล์ PDF ของตัวเอง เลื่อนลงมาที่ส่วน「คลังเอกสาร」แล้วกดปุ่ม `+` เพื่ออัปโหลดเก็บไว้แยกตามวิชา หรือดึงข้อความมาทำโน้ต/ข้อสอบต่อได้เลยค่ะ",
          en: "Have your own sheets or PDFs? Scroll to Documents below and tap + to store them by course and turn them into notes or practice quizzes.",
        },
      },
      {
        id: "gl-3",
        screen: "notes",
        target: "notes-add-btn,screen-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "3. จดโน้ต ถ่ายรูป หรืออัดเสียงบรรยาย", en: "3. Take notes, snap photos, or dictate" },
        body: {
          th: "ที่หน้า「โน้ต」กดปุ่มเพิ่มโน้ตเพื่อพิมพ์ จดด้วยปากกา ถ่ายรูปกระดาน หรือให้ AI ช่วยสรุปประเด็นสำคัญให้ได้ด้วยค่ะ 📝",
          en: "On the Notes screen, tap add to type, handwrite, snap board photos, or summarize your lecture notes with AI.",
        },
      },
    ],
  },

  "lecture-quizzes": {
    id: "lecture-quizzes",
    icon: "target",
    title: { th: "ฝึกทำข้อสอบปรนัยจากคำบรรยาย", en: "Practice lecture MCQ quizzes" },
    subtitle: { th: "ชุดละ 25 ข้อ พร้อมเฉลยละเอียด", en: "25 MCQs per lecture with explanations" },
    steps: [
      {
        id: "gq-1",
        screen: "quiz",
        target: "quiz-lecture-tab,quiz-root",
        pose: "point",
        motion: "explain",
        title: { th: "1. เลือกแท็บ「จากคำบรรยาย」", en: "1. Choose \"From lectures\"" },
        body: {
          th: "แท็บนี้มีข้อสอบปรนัย (MCQ) ที่ออกตรงจากคำบรรยายของอาจารย์แต่ละครั้ง พร้อมเฉลยละเอียดทุกข้อเลยค่ะ กดเลือกวิชาแล้วเริ่มทำได้ทันที!",
          en: "This tab has 100% MCQ banks built directly from each recorded lecture with detailed explanations. Pick a course to start right away!",
        },
        hint: { th: "ลองแตะแท็บที่ไฮไลต์ได้เลยค่ะ", en: "Tap the highlighted tab" },
        advanceOnClick: true,
      },
      {
        id: "gq-2",
        screen: "quiz",
        target: "quiz-notes-tab,quiz-root",
        pose: "talk",
        motion: "explain",
        title: { th: "2. หรือสร้างข้อสอบจากโน้ต/ชีทของตัวเอง", en: "2. Or generate from your own notes" },
        body: {
          th: "ถ้าอยากสร้างข้อสอบจากโน้ตหรือ PDF ที่อัปโหลดเอง กดแท็บ「จากโน้ตและเอกสาร」แล้วเลือก「รูปแบบคำถาม」เป็น「ปรนัย」/「ผสม」/「อัตนัย」ได้ตามใจเลยค่ะ",
          en: "Want a custom quiz from your own notes or PDFs? Switch to \"From notes & docs\" and choose MCQ, Mixed, or Short-answer format.",
        },
      },
      {
        id: "gq-3",
        screen: "mock",
        target: "nav-practice,screen-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "3. ซ้อมจับเวลาเสมือนจริงใน「ข้อสอบเก่า」", en: "3. Timed full practice in Mock Exams" },
        body: {
          th: "ใกล้สอบแล้วแวะมาแท็บ「ข้อสอบเก่า」เพื่อจับเวลาซ้อมทำทั้งวิชา แล้วดูจุดที่ต้องทวนเพิ่มในหน้า「ความคืบหน้า」ได้ด้วยนะคะ 💪",
          en: "Before exam week, try full timed practice in Mock Exams and spot weak topics in Progress!",
        },
      },
    ],
  },

  "study-plan-reminders": {
    id: "study-plan-reminders",
    icon: "bell",
    title: { th: "สร้างแผนอ่านหนังสือ & ตั้งเตือน", en: "Study plan & reminders" },
    subtitle: { th: "จัดตารางอ่านก่อนสอบอัตโนมัติ", en: "Auto-schedule study blocks & alerts" },
    steps: [
      {
        id: "gs-1",
        screen: "today",
        target: "today-quick-add,screen-root",
        pose: "point",
        motion: "explain",
        title: { th: "1. เพิ่มงานด่วนทันทีจากหน้า「วันนี้」", en: "1. Quick-add to-dos on Today" },
        body: {
          th: "มีอะไรต้องทำวันนี้ (เช่น อ่าน RAM1111 บทที่ 1) พิมพ์ใส่ช่องนี้แล้วกดเพิ่มได้ทันทีเลยค่ะ ติ๊กถูกเมื่อทำเสร็จได้ด้วย",
          en: "Type any quick task for today (like \"Read RAM1111 Ch.1\") right here and tick it off when done.",
        },
      },
      {
        id: "gs-2",
        screen: "studyplan",
        target: "studyplan-root,screen-root",
        pose: "talk",
        motion: "explain",
        title: { th: "2. ให้แอปช่วยจัด「แผนอ่านหนังสือ」", en: "2. Build an auto Study Plan" },
        body: {
          th: "หน้านี้ช่วยแบ่งเวลาอ่านหนังสือแต่ละวิชาให้ทันวันสอบจริงของพี่เลยค่ะ แค่ตั้งชั่วโมงที่ว่างต่อวัน แผนอ่านรายวันจะไปขึ้นเตือนที่หน้า「วันนี้」ให้อัตโนมัติ",
          en: "Set how many hours you can study each day and Termtrail splits your courses up to exam day, surfacing daily tasks right on Today.",
        },
      },
      {
        id: "gs-3",
        screen: "reminders",
        target: "reminders-add-btn,screen-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "3. ตั้งการแจ้งเตือนและดูวันสำคัญ ม.รามฯ", en: "3. Custom reminders & RU key dates" },
        body: {
          th: "กดปุ่ม `+ เพิ่ม` เพื่อตั้งเตือนวันส่งงานหรือวันสอบได้เอง และหน้านี้ยังช่วยเตือนวันลงทะเบียน/สอบซ่อมสำคัญของ ม.รามฯ ให้ด้วยนะคะ 🔔",
          en: "Tap + Add for custom reminders — official RU registration and exam deadlines are automatically synced here too!",
        },
      },
    ],
  },
};

/**
 * First sign-in chronological tour (~45-60 seconds, 5 section highlights + 1 quick branch question).
 */
export function buildFirstRunSteps(): TourStep[] {
  return [
    {
      id: "fr-welcome",
      pose: "wave",
      motion: "celebrate",
      pupRest: "curious",
      title: {
        th: "ยินดีต้อนรับสู่ Termtrail ค่ะ! ✨",
        en: "Welcome to Termtrail! ✨",
      },
      body: {
        th: "น้องเทอมกับเจ้าตูบขอพาชม 5 มุมสำคัญของแอปแบบไวๆ ไม่เกิน 1 นาทีนะคะ — ตอนนี้พี่อยากเริ่มดูจากตรงไหนก่อนดี?",
        en: "My robo-pup and I can give you a quick 1-minute overview of Termtrail — where would you like to start?",
      },
      branches: [
        {
          id: "branch-degree",
          label: { th: "เริ่มจากวางแผนเรียนจบ & วิชาที่ผ่านแล้ว", en: "Start with degree path & passed courses" },
          subtitle: { th: "แนะนำสำหรับเริ่มต้น (เรียงตามลำดับ)", en: "Recommended chronological tour" },
          jumpToStepId: "fr-degree",
        },
        {
          id: "branch-classes",
          label: { th: "ดูตารางเรียน & ตารางสอบเทอมนี้ก่อน", en: "Jump to this term's classes & exams" },
          subtitle: { th: "เลือกวิชาแล้วตารางขึ้นอัตโนมัติ", en: "Auto-filled timetable & exam dates" },
          jumpToStepId: "fr-classes",
        },
        {
          id: "branch-study",
          label: { th: "อ่านสรุปคำบรรยาย & ฝึกทำข้อสอบเลย", en: "Jump straight to lecture notes & quizzes" },
          subtitle: { th: "สรุป AI + ข้อสอบปรนัย 25 ข้อ/ครั้ง", en: "AI summaries + 25-MCQ banks" },
          jumpToStepId: "fr-study",
        },
      ],
    },
    {
      id: "fr-degree",
      screen: "trail",
      target: "trail-hero,nav-degree",
      pose: "point",
      motion: "explain",
      title: { th: "1/5 · ปริญญา (แผนที่สู่การเรียนจบ)", en: "1/5 · Degree (Your Graduation Trail)" },
      body: {
        th: "เริ่มต้นที่แท็บ「ปริญญา → เส้นทาง」ค่ะ กรอกวิชาที่สอบผ่านแล้วหรือเทียบโอนไว้ตรงนี้ น้องเทอมจะคำนวณหน่วยกิตที่เหลือ จัดแผนรายเทอม และช่วยคำนวณ GPA เป้าหมายให้เลย",
        en: "Start in Degree → Trail: log passed courses or credit transfers here to see remaining credits, a term-by-term plan, and target GPA calculations.",
      },
    },
    {
      id: "fr-classes",
      screen: "exams",
      target: "exams-list,nav-classes",
      pose: "talk",
      motion: "explain",
      title: { th: "2/5 · ชั้นเรียน (ตารางเรียน & ตารางสอบ)", en: "2/5 · Classes (Timetable & Exams)" },
      body: {
        th: "พอเลือกวิชาที่ลงเทอมนี้แล้ว แท็บ「ชั้นเรียน」จะดึงตารางเรียน ตารางสอบไล่ และวันสอบซ่อม ม.รามฯ มาให้อัตโนมัติ พร้อมแจ้งเตือนถ้าวันสอบชนกันค่ะ",
        en: "Once you pick this term's courses, Classes auto-fills your weekly timetable, exam dates, and retake slots — with clash warnings built in.",
      },
    },
    {
      id: "fr-study",
      screen: "library",
      target: "library-lectures-tab,nav-study",
      pose: "point",
      motion: "explain",
      title: { th: "3/5 · เนื้อหา (สรุปคำบรรยาย & ชีท)", en: "3/5 · Study (Lecture Summaries & Notes)" },
      body: {
        th: "แท็บ「เนื้อหา」รวมสรุปคำบรรยาย AI และลิงก์ RU On Demand ไว้ให้ครบ กด「โน้ต」อ่านสรุปได้เลย หรืออัปโหลดชีท PDF และจดโน้ตเองก็ได้นะคะ",
        en: "Read AI lecture summaries right in-app (no RU login needed), open RU On Demand videos, upload your own PDFs, or take handwritten/typed notes.",
      },
    },
    {
      id: "fr-practice",
      screen: "quiz",
      target: "quiz-lecture-tab,nav-practice",
      pose: "determined",
      motion: "determined",
      title: { th: "4/5 · ฝึกทำ (ข้อสอบปรนัย & ข้อสอบเก่า)", en: "4/5 · Practice (Quizzes & Mock Exams)" },
      body: {
        th: "ซ้อมมือก่อนลงสนามที่แท็บ「ฝึกทำ」ค่ะ มีข้อสอบปรนัยจากคำบรรยายแต่ละครั้ง ข้อสอบสร้างจากโน้ตตัวเอง และโหมดจับเวลาทำข้อสอบเก่าพร้อมดูความคืบหน้า",
        en: "Test yourself with lecture MCQ banks, custom quizzes from your notes, flashcards, and timed mock exams — all tracked in Progress.",
      },
    },
    {
      id: "fr-today",
      screen: "today",
      target: "today-quick-add,nav-today",
      pose: "talk",
      motion: "explain",
      title: { th: "5/5 · วันนี้ (ศูนย์รวมประจำวัน)", en: "5/5 · Today (Your Daily Hub)" },
      body: {
        th: "กลับมาที่หน้า「วันนี้」ทุกเช้าเพื่อดูตารางเรียนวันนี้ งานที่ต้องทำ แผนอ่านหนังสือ และวันสอบที่ใกล้เข้ามาที่สุดแบบจบในหน้าเดียวค่ะ",
        en: "Check Today each morning for today's classes, to-dos, study plan tasks, and upcoming exam countdowns in one calm view.",
      },
    },
    {
      id: "fr-help-finish",
      target: "help-tour-btn",
      pose: "excited",
      motion: "celebrate",
      pupRest: "hop",
      title: { th: "พร้อมลุยแล้วค่ะ! กด「?」เรียกน้องเทอมได้ตลอด", en: "All set! Tap \"?\" anytime for help" },
      body: {
        th: "ถ้าอยากให้น้องเทอมกับเจ้าตูบสอนจับมือทำทีละขั้นในหน้าไหน กดปุ่ม「?」ด้านบนนี้ได้เลยนะคะ ขอให้เรียนสนุกและสอบผ่านทุกวิชาเลยน้า สู้สู้✌🏻💖",
        en: "Whenever you want a screen overview or live step-by-step coaching, tap this \"?\" icon at the top. Wishing you smooth terms and great grades!",
      },
      guideMenu: ["passed-courses", "term-courses", "lecture-summaries", "lecture-quizzes"],
    },
  ];
}

/**
 * Per-screen brief overview (opened from the top-bar "?" help icon).
 * Every screen overview ends with clickable step-by-step feature guides.
 */
export function getScreenOverview(tab: TourTab): TourStep[] {
  switch (tab) {
    case "today":
      return [
        {
          id: "ov-today-1",
          target: "today-quick-add,screen-root",
          pose: "wave",
          motion: "explain",
          title: { th: "หน้า「วันนี้」ทำอะไรได้บ้าง?", en: "What can you do on Today?" },
          body: {
            th: "หน้านี้รวมทุกอย่างของวันนี้ไว้ให้ค่ะ ทั้งตารางเรียน งานที่ต้องทำ แผนอ่านหนังสือประจำวัน และวันสอบที่ใกล้สุด — พิมพ์เพิ่มงานด่วนในช่องนี้ได้เลย",
            en: "Today brings together your classes, to-dos, daily study plan, and nearest exam countdown — you can quick-add tasks right here.",
          },
        },
        {
          id: "ov-today-2",
          pose: "point",
          motion: "explain",
          pupRest: "curious",
          title: { th: "อยากให้น้องเทอมสอนเรื่องไหนทีละขั้นคะ?", en: "Want step-by-step guidance?" },
          body: {
            th: "เลือกหัวข้อด้านล่างได้เลย เดี๋ยวน้องเทอมกับเจ้าตูบจะพาไปกดทีละปุ่มแบบลองทำจริงไปพร้อมกันค่ะ!",
            en: "Pick any feature below and my pup and I will walk you through it live, step by step!",
          },
          guideMenu: ["term-courses", "study-plan-reminders", "passed-courses", "lecture-summaries"],
          showFullTourButton: true,
        },
      ];

    case "reminders":
      return [
        {
          id: "ov-rem-1",
          target: "reminders-add-btn,screen-root",
          pose: "point",
          motion: "explain",
          title: { th: "หน้า「เตือนความจำ」", en: "Reminders screen" },
          body: {
            th: "ใช้ตั้งเตือนวันส่งงาน อ่านหนังสือ หรือวันลงทะเบียนค่ะ แถมระบบช่วยดึงวันสำคัญของ ม.รามฯ (เช่น ลงทะเบียน / สอบซ่อม) มาเตือนให้อัตโนมัติด้วย",
            en: "Set custom reminders for deadlines and study sessions — key RU registration and exam dates are synced here automatically too.",
          },
        },
        {
          id: "ov-rem-2",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกฟีเจอร์ที่อยากให้สอนทีละขั้น", en: "Pick a step-by-step guide" },
          body: {
            th: "แตะหัวข้อด้านล่างให้น้องเทอมพาทำทีละขั้นได้เลยนะคะ",
            en: "Choose a walkthrough below to try it live with me!",
          },
          guideMenu: ["study-plan-reminders", "retake-exams", "term-courses"],
          showFullTourButton: true,
        },
      ];

    case "studyplan":
      return [
        {
          id: "ov-sp-1",
          target: "studyplan-root,screen-root",
          pose: "point",
          motion: "explain",
          title: { th: "หน้า「แผนอ่านหนังสือ」", en: "Study Plan screen" },
          body: {
            th: "ช่วยวางตารางอ่านหนังสือแต่ละวิชาให้ทันวันสอบจริงค่ะ แค่ตั้งชั่วโมงที่ว่างต่อวัน แผนอ่านรายวันจะไปโผล่ที่หน้า「วันนี้」ให้ติ๊กทีละวันเลย",
            en: "Automatically balances your daily study blocks up to each course's exam date, then feeds daily tasks straight into Today.",
          },
        },
        {
          id: "ov-sp-2",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกฟีเจอร์ที่อยากให้สอนทีละขั้น", en: "Pick a step-by-step guide" },
          body: {
            th: "แตะหัวข้อด้านล่างให้น้องเทอมกับเจ้าตูบพาทำได้เลยค่ะ!",
            en: "Pick a guide below and I'll walk you through it live!",
          },
          guideMenu: ["study-plan-reminders", "term-courses", "lecture-summaries", "lecture-quizzes"],
          showFullTourButton: true,
        },
      ];

    case "timetable":
      return [
        {
          id: "ov-tt-1",
          target: "trail-choose-card,screen-root",
          pose: "point",
          motion: "explain",
          title: { th: "หน้า「ตารางเรียน」", en: "Timetable screen" },
          body: {
            th: "แสดงตารางเรียนรายสัปดาห์ของทุกวิชาที่พี่เลือกลงเทอมนี้ พร้อมเวลาและอาคารเรียนค่ะ (และเพิ่มตารางส่วนตัวหรือเวลางานเสริมได้ด้วยน้า)",
            en: "Shows your weekly class grid with times and buildings for every course you picked this term — plus your own personal busy blocks.",
          },
        },
        {
          id: "ov-tt-2",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกฟีเจอร์ที่อยากให้สอนทีละขั้น", en: "Pick a step-by-step guide" },
          body: {
            th: "อยากแก้รายวิชาเทอมนี้ หรือดูวิธีเช็กวันสอบ/สอบซ่อม กดเลือกด้านล่างได้เลยค่ะ",
            en: "Want to edit this term's courses or manage exams? Tap a guide below!",
          },
          guideMenu: ["term-courses", "retake-exams", "study-plan-reminders"],
          showFullTourButton: true,
        },
      ];

    case "exams":
      return [
        {
          id: "ov-ex-1",
          target: "exams-list,screen-root",
          pose: "point",
          motion: "explain",
          title: { th: "หน้า「ตารางสอบ」", en: "Exams screen" },
          body: {
            th: "รวมวัน-เวลาสอบ ม.ร.30 ของทุกวิชาที่ลงเทอมนี้ พร้อมแจ้งเตือนหากมีวิชาที่สอบชนกัน และแก้ไขใส่ตึก/ห้องสอบ/เลขที่นั่งจาก e-Service ได้เลยค่ะ",
            en: "Lists official exam dates for all your courses, warns about slot clashes, and lets you save building, room & seat info from e-Service.",
          },
        },
        {
          id: "ov-ex-2",
          target: "exams-retake-section,exams-list",
          pose: "talk",
          motion: "explain",
          pupRest: "curious",
          title: { th: "จัดการสอบซ่อม & สอนทีละขั้น", en: "Retakes & step-by-step guides" },
          body: {
            th: "ด้านล่างมีส่วน「สอบซ่อม」ที่ดึงวันสอบซ่อมส่วนกลาง/ภูมิภาคให้อัตโนมัติด้วยค่ะ อยากลองทำเรื่องไหนทีละขั้น แตะเลือกได้เลย!",
            en: "Below you'll also find Retake Exams with official Central/Regional dates auto-filled. Pick any guide below to walk through it live!",
          },
          guideMenu: ["retake-exams", "term-courses", "lecture-quizzes", "study-plan-reminders"],
          showFullTourButton: true,
        },
      ];

    case "map":
      return [
        {
          id: "ov-map-1",
          target: "screen-root",
          pose: "point",
          motion: "explain",
          pupRest: "curious",
          title: { th: "หน้า「แผนที่ตึกเรียน」", en: "Campus Map" },
          body: {
            th: "ค้นหาชื่อตึกเรียนและตึกสอบ ม.รามฯ หัวหมาก/บางนา (เช่น KLB, VKB, SBB) เพื่อดูตำแหน่งและเส้นทางเดินไปห้องสอบได้เลยค่ะ",
            en: "Search RU building codes (like KLB, VKB, SBB) to find exam halls and lecture rooms quickly.",
          },
          guideMenu: ["term-courses", "retake-exams"],
          showFullTourButton: true,
        },
      ];

    case "library":
      return [
        {
          id: "ov-lib-1",
          target: "library-lectures-tab,library-root",
          pose: "point",
          motion: "explain",
          title: { th: "หน้า「เนื้อหา · การบรรยาย & เอกสาร」", en: "Lectures & Documents" },
          body: {
            th: "ส่วน「การบรรยาย」มีสรุปคำบรรยาย AI (กดปุ่มสีม่วง「โน้ต」อ่านได้เลยไม่ต้องล็อกอิน ม.รามฯ) และลิงก์ดูวิดีโอ RU On Demand ค่ะ",
            en: "The Lectures section gives you AI lecture summaries (tap purple Notes — no RU login needed) plus direct RU On Demand video links.",
          },
        },
        {
          id: "ov-lib-2",
          target: "library-docs-tab,library-root",
          pose: "talk",
          motion: "explain",
          pupRest: "curious",
          title: { th: "อัปโหลดชีทเอง & เลือกสอนทีละขั้น", en: "Upload PDFs & step-by-step guides" },
          body: {
            th: "ด้านล่างมีส่วน「คลังเอกสาร」ใช้อัปโหลดไฟล์ PDF หรือสไลด์ของตัวเองเก็บแยกตามวิชาค่ะ เลือกหัวข้อด้านล่างเพื่อให้น้องเทอมพาทำทีละขั้นได้เลย!",
            en: "Below, use Documents to upload your own PDFs or slides by course. Pick a guide below for live step-by-step help!",
          },
          guideMenu: ["lecture-summaries", "lecture-quizzes", "term-courses"],
          showFullTourButton: true,
        },
      ];

    case "notes":
      return [
        {
          id: "ov-notes-1",
          target: "notes-add-btn,screen-root",
          pose: "point",
          motion: "explain",
          title: { th: "หน้า「โน้ต」", en: "Notes screen" },
          body: {
            th: "จดสรุปแต่ละวิชาได้ทั้งพิมพ์ เขียนด้วยปากกา ถ่ายรูปกระดาน หรืออัดเสียงพูด แล้วกดให้ AI ช่วยสรุปใจความสำคัญและสร้าง Mind Map ได้เลยค่ะ",
            en: "Capture notes by typing, handwriting, snapping board photos, or dictating — then summarize key terms and mind maps with AI.",
          },
        },
        {
          id: "ov-notes-2",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกฟีเจอร์ที่อยากให้สอนทีละขั้น", en: "Pick a step-by-step guide" },
          body: {
            th: "อยากดูวิธีอ่านสรุปคำบรรยาย หรือนำโน้ตไปสร้างข้อสอบปรนัย เลือกด้านล่างได้เลยค่ะ!",
            en: "Want to explore lecture summaries or turn notes into quizzes? Choose below!",
          },
          guideMenu: ["lecture-summaries", "lecture-quizzes"],
          showFullTourButton: true,
        },
      ];

    case "quiz":
      return [
        {
          id: "ov-quiz-1",
          target: "quiz-lecture-tab,quiz-root",
          pose: "determined",
          motion: "explain",
          title: { th: "หน้า「ทดสอบ」", en: "Quiz screen" },
          body: {
            th: "ฝึกทำข้อสอบปรนัย 25 ข้อที่ออกตรงจากคำบรรยายแต่ละครั้งในแท็บ「จากคำบรรยาย」 หรือสร้างข้อสอบจากโน้ต/ชีทของตัวเองในแท็บ「จากโน้ตและเอกสาร」ค่ะ",
            en: "Practice 25-question MCQ banks directly from recorded lectures, or generate custom quizzes from your own notes & PDFs.",
          },
        },
        {
          id: "ov-quiz-2",
          target: "quiz-notes-tab,quiz-root",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกฟีเจอร์ที่อยากให้สอนทีละขั้น", en: "Pick a step-by-step guide" },
          body: {
            th: "แตะหัวข้อด้านล่างเพื่อให้น้องเทอมกับเจ้าตูบพาทำทีละขั้นได้เลยค่ะ!",
            en: "Tap a guide below for live step-by-step coaching!",
          },
          guideMenu: ["lecture-quizzes", "lecture-summaries"],
          showFullTourButton: true,
        },
      ];

    case "review":
    case "mock":
    case "stats":
      return [
        {
          id: `ov-${tab}-1`,
          target: "screen-root",
          pose: "determined",
          motion: "explain",
          pupRest: "curious",
          title: {
            th: tab === "review" ? "หน้า「บัตรคำ」" : tab === "mock" ? "หน้า「ข้อสอบเก่า」" : "หน้า「ความคืบหน้า」",
            en: tab === "review" ? "Flashcards" : tab === "mock" ? "Mock Exams" : "Progress",
          },
          body: {
            th:
              tab === "review"
                ? "ทบทวนคำศัพท์และประเด็นสำคัญด้วยระบบทวนซ้ำเว้นระยะ (Spaced Repetition) ช่วยให้จำแม่นก่อนเข้าห้องสอบค่ะ"
                : tab === "mock"
                  ? "ซ้อมทำข้อสอบเสมือนจริงแบบจับเวลาเต็มชุด เพื่อเช็กความพร้อมก่อนวันสอบจริงค่ะ"
                  : "สรุปคะแนนฝึกทำและจุดที่ควรทวนเพิ่มแยกตามแต่ละวิชา จะได้โฟกัสอ่านตรงจุดค่ะ",
            en:
              tab === "review"
                ? "Review key terms and concepts with spaced-repetition flashcards so everything sticks by exam day."
                : tab === "mock"
                  ? "Simulate full timed exams to test your readiness before exam day."
                  : "See your practice scores and spot weak areas by course so you study smarter.",
          },
          guideMenu: ["lecture-quizzes", "lecture-summaries", "study-plan-reminders"],
          showFullTourButton: true,
        },
      ];

    case "trail":
      return [
        {
          id: "ov-trail-1",
          target: "trail-hero,screen-root",
          pose: "wave",
          motion: "explain",
          title: { th: "หน้า「เส้นทาง」— แผนที่สู่การเรียนจบ", en: "Trail — Your Degree Roadmap" },
          body: {
            th: "ด้านบนแสดงความคืบหน้าหน่วยกิตทุกหมวดตามหลักสูตร ม.รามฯ และด้านล่างจัดแผนแนะนำว่าแต่ละเทอมควรลงวิชาอะไรให้จบตามเป้าค่ะ",
            en: "Tracks your RU degree credits across every category above, and suggests a term-by-term plan below to hit your target graduation term.",
          },
        },
        {
          id: "ov-trail-2",
          target: "trail-passed-card,trail-setup-panel",
          pose: "point",
          motion: "explain",
          pupRest: "curious",
          title: { th: "อยากให้สอนตั้งค่าส่วนไหนทีละขั้นคะ?", en: "Need step-by-step guidance?" },
          body: {
            th: "เลือกหัวข้อที่อยากทำด้านล่างได้เลย เดี๋ยวน้องเทอมกับเจ้าตูบพาไปกดทีละปุ่มค่ะ!",
            en: "Pick any task below and my pup and I will guide you live on this page!",
          },
          guideMenu: ["passed-courses", "credit-transfers", "term-courses", "grades-target-gpa"],
          showFullTourButton: true,
        },
      ];

    case "planner":
      return [
        {
          id: "ov-plan-1",
          target: "planner-grades-tab,planner-root",
          pose: "point",
          motion: "explain",
          title: { th: "หน้า「เกรด & คำนวณ GPA」", en: "Grades & Target GPA" },
          body: {
            th: "บันทึกเกรดของวิชาที่สอบผ่านแล้วเพื่อดู GPA ปัจจุบัน และสลับไปแท็บ「ลองคำนวณ ถ้าได้เกรด...」เพื่อคำนวณว่าต้องทำเกรดอีกเท่าไหร่ให้ถึงเกียรตินิยมหรือเป้าที่ตั้งไว้ค่ะ",
            en: "Log earned grades to see your live GPA, and switch to What-If to calculate the exact average grade needed for your goal GPA or honours.",
          },
        },
        {
          id: "ov-plan-2",
          target: "planner-whatif-tab,planner-root",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกฟีเจอร์ที่อยากให้สอนทีละขั้น", en: "Pick a step-by-step guide" },
          body: {
            th: "แตะหัวข้อด้านล่างให้น้องเทอมพาทำทีละขั้นได้เลยนะคะ!",
            en: "Pick a walkthrough below to try it live!",
          },
          guideMenu: ["grades-target-gpa", "passed-courses", "credit-transfers"],
          showFullTourButton: true,
        },
      ];

    case "costs":
      return [
        {
          id: "ov-costs-1",
          target: "screen-root",
          pose: "talk",
          motion: "explain",
          pupRest: "curious",
          title: { th: "หน้า「ค่าใช้จ่าย」", en: "Costs screen" },
          body: {
            th: "ประมาณการค่าหน่วยกิต ค่าบำรุงการศึกษา และค่าธรรมเนียมตลอดหลักสูตร ม.รามฯ ตามแผนที่พี่ตั้งไว้ค่ะ",
            en: "Estimates RU per-credit tuition and university fees across your remaining terms based on your degree plan.",
          },
          guideMenu: ["passed-courses", "term-courses", "grades-target-gpa"],
          showFullTourButton: true,
        },
      ];

    case "settings":
    default:
      return [
        {
          id: "ov-set-1",
          target: "screen-root",
          pose: "talk",
          motion: "explain",
          pupRest: "curious",
          title: { th: "หน้า「ตั้งค่า」", en: "Settings screen" },
          body: {
            th: "เปลี่ยนคณะ/สาขา ปีที่เข้าศึกษา ส่วนกลาง-ส่วนภูมิภาค ธีมสี ขนาดตัวอักษร หรือเชื่อมต่อปฏิทินได้ที่หน้านี้เลยค่ะ",
            en: "Update your campus, faculty, major, entry year, colour theme, font size, or calendar sync here.",
          },
          guideMenu: ["passed-courses", "credit-transfers", "term-courses", "lecture-summaries"],
          showFullTourButton: true,
        },
      ];
  }
}
