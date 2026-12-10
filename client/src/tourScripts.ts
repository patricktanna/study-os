/**
 * Termie Interactive Tour & 6-Chapter Semester Trail Guide scripts (Thai + English).
 * Pure data + helpers (zero DOM/JSX/SVG imports) so tour flows are easy to maintain and unit-test.
 *
 * Structure:
 *  - Full Overview Tour (`buildFirstRunSteps`): High-level walkthrough covering all 10 core areas
 *    chronologically (Settings, Trail, Today/Timetable, Study Plan/Reminders, Summaries/Annotations,
 *    Flashcards, Quizzes/Mock, Exams/Campus Map, Grades/Target GPA, Costs) + closing "?" button.
 *  - 6-Chapter Semester Trail Guide (`GUIDES`): Deep interactive step-by-step coaching that walks
 *    students from start of term to end of term, flowing chapter-to-chapter seamlessly.
 *  - Per-screen Overviews (`getScreenOverview`): Short screen intro + clickable Trail Guide chapters
 *    ordered with the most relevant chapter first + 1-tap button to run the Full Overview Tour.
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
  | "start-term"
  | "daily-classes"
  | "study-summaries"
  | "practice-exams"
  | "exam-week"
  | "end-term";

export const CHAPTER_ORDER: GuideId[] = [
  "start-term",
  "daily-classes",
  "study-summaries",
  "practice-exams",
  "exam-week",
  "end-term",
];

export interface TourBranch {
  id: string;
  label: BiText;
  subtitle?: BiText;
  jumpToStepId?: string;
  startGuideId?: GuideId;
}

export interface EmptyStateFallback {
  /** Primary `data-tour` anchor key that indicates the feature has active items (e.g. "today-prep-btn"). */
  requiredAnchor: string;
  /** Helpful note shown when the user hasn't added courses/data yet. */
  message: BiText;
  /** Label for the 1-tap CTA button (e.g. "เลือกวิชาเทอมนี้ก่อนเลย →"). */
  ctaLabel: BiText;
  /** Guide or screen to jump to when the student taps the CTA. */
  ctaGuideId?: GuideId;
  ctaScreen?: TourTab;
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
  /** Branching quick-path choices. */
  branches?: TourBranch[];
  /** Clickable Trail Guide chapters offered on the final bubble of a screen overview (always in 1..6 order). */
  guideMenu?: GuideId[];
  /** Chapter ID matching the current screen (highlighted with a subtle "This screen" pill without reordering). */
  recommendedGuideId?: GuideId;
  /** Offer a button to run the full high-level app overview tour. */
  showFullTourButton?: boolean;
  /** Auto-detect missing data (e.g. no courses picked yet) and offer a 1-tap shortcut. */
  emptyFallback?: EmptyStateFallback;
}

export interface GuideMeta {
  id: GuideId;
  chapter: number;
  icon: string;
  title: BiText;
  subtitle: BiText;
  /** Next chronological chapter in the semester Trail Guide (for seamless flow). */
  nextGuideId?: GuideId;
  steps: TourStep[];
}

export const FIRST_TOUR_PENDING_KEY = "studyos.firstTourPending";

export function tourSeenKey(userId: string): string {
  return `studyos.tourSeen:${userId}`;
}

export function tourAnnouncedKey(userId: string): string {
  return `studyos.tourAnnounced:${userId}`;
}

export function pickText(text: BiText, lang: "th" | "en"): string {
  return lang === "en" ? text.en : text.th;
}

/**
 * One-time quick Termie announcement for existing users on their first visit after deployment,
 * pointing them to the new "?" help button (without forcing them through the full overview).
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
        th: "ตอนนี้พี่กดปุ่มช่วยเหลือ「?」ด้านบนนี้ได้จากทุกหน้าเลยค่ะ เพื่อดูภาพรวมของหน้านั้น หรือให้น้องเทอมกับเจ้าตูบพาเดินสอนจับมือทำตั้งแต่ต้นเทอมจนจบเทอมได้เลยน้า!",
        en: "You can now tap the \"?\" Help icon at the top of any screen for a quick overview or step-by-step Trail Guide coaching from start of term to exams!",
      },
      showFullTourButton: true,
    },
  ];
}

/**
 * 6-Chapter In-Depth Semester Trail Guide (Start of Term → End of Term).
 * Each chapter walks through concrete interactive steps and flows smoothly into the next chapter.
 */
export const GUIDES: Record<GuideId, GuideMeta> = {
  "start-term": {
    id: "start-term",
    chapter: 1,
    icon: "flag",
    title: { th: "บทที่ 1 · เส้นทางเรียนจบ & ตั้งค่าต้นเทอม (ละเอียด)", en: "Ch. 1 · Trail to Your Degree (Deep Dive)" },
    subtitle: { th: "วิชาที่ผ่าน เทียบโอน โครงสร้างหลักสูตร กาขอจบ & แก้แผนอนาคต", en: "Passed, transfers, outline, credit caps, summer & future terms" },
    nextGuideId: "daily-classes",
    steps: [
      {
        id: "st-1",
        screen: "settings",
        target: "settings-programme,screen-root",
        pose: "wave",
        motion: "explain",
        title: { th: "1. เช็กหลักสูตรและปีที่เข้าศึกษาใน「ตั้งค่า」", en: "1. Verify campus, major & entry year" },
        body: {
          th: "เริ่มให้เป๊ะตั้งแต่ปีรหัสนักศึกษา! เช็กส่วนกลาง/ส่วนภูมิภาค คณะ สาขา และปีที่เข้าศึกษา (เช่น รหัส 62–64 กับ 65–69 ใช้โครงสร้างหมวดศึกษาทั่วไปต่างกัน) รวมถึงเปลี่ยนภาษา ธีม และขนาดตัวอักษรได้ที่นี่ค่ะ",
          en: "Check your campus (Central/Regional), faculty, major, and entry year here — RU curricula and GE course codes vary by cohort year (e.g. 2562–64 vs 2565–69).",
        },
      },
      {
        id: "st-2",
        screen: "trail",
        target: "trail-setup-toggle,trail-setup-panel",
        pose: "point",
        motion: "explain",
        title: { th: "2. เปิดแผง「ตั้งค่าแผนและวิชาที่ผ่าน」& เลือกแขนง/วิชาโท", en: "2. Expand Plan Setup, Track & Minor" },
        body: {
          th: "ปุ่มนี้ใช้เปิด-ปิดแผงตั้งค่าแผนทั้งหมดค่ะ ถ้าหลักสูตรของพี่มี「แขนงวิชา (Track)」หรือ「วิชาโท (Minor)」ให้เลือกด้านในนี้ก่อน เพื่อให้แอปคำนวณหน่วยกิตและรายวิชาที่ต้องเรียนได้ตรงหลักสูตรเป๊ะ!",
          en: "Tap here anytime to open or collapse all Trail settings. If your major has a Track or Minor, choose it inside so every required course and credit count matches your curriculum.",
        },
        hint: { th: "ลองแตะปุ่มนี้เพื่อเปิดดูแผงตั้งค่า หรือกด ข้ามขั้นนี้", en: "Tap to toggle setup controls, or press Skip step" },
      },
      {
        id: "st-3",
        screen: "trail",
        target: "trail-passed-card,trail-setup-panel",
        pose: "point",
        motion: "explain",
        title: { th: "3. บันทึก「วิชาที่สอบผ่านแล้ว」(ผลเทอมก่อนยังไม่ออกก็ใช้ได้!)", en: "3. Log Passed Courses (even before last term's results)" },
        body: {
          th: "กดปุ่ม「วิชาที่ผ่าน」เพื่อค้นหารหัสวิชาที่สอบผ่านกับ ม.รามฯ แล้วติ๊กเลือกทีเดียวหลายวิชาได้เลยค่ะ ถ้าผลสอบภาคที่แล้วยังไม่ออก ไม่ต้องรอ! เว้นวิชานั้นไว้ก่อนแล้วค่อยมากดเพิ่มทีหลังเมื่อผลประกาศบน e-Service น้า",
          en: "Tap \"Past courses\" to search and tick every RU course you've passed. Waiting for last term's results? Leave those blank for now and add them once e-Service posts grades!",
        },
        hint: { th: "ลองแตะปุ่มที่ไฮไลต์ได้เลยค่ะ หรือกด ถัดไป", en: "Try tapping the highlighted button, or press Next" },
        advanceOnClick: true,
      },
      {
        id: "st-4",
        screen: "trail",
        target: "trail-transfers-card,trail-setup-panel",
        pose: "point",
        motion: "explain",
        title: { th: "4. เทียบโอนหน่วยกิต ยกเว้นแบบเหมาหมวด & เช็กเข้าอินเตอร์ IIS", en: "4. Credit Transfers, Exemptions & IIS Pre-degree Checker" },
        body: {
          th: "กด「เทียบโอนหน่วยกิต」ใช้ได้ทั้งเทียบโอน ปวส. ป.ตรีใบที่ 2 พรีดีกรี และย้ายคณะ: ข้อ 1 ใส่รายวิชาที่รู้รหัส ม.รามฯ, ข้อ 2 ใส่「ยกเว้นแบบเหมาหมวด」 (เช่น วิชาเลือกเสรี 6 นก. ไม่ระบุวิชา — ยอดหน่วยกิตที่ต้องเรียนจะลดลงทันที!) และมีปุ่ม「เช็กเข้าภาคอินเตอร์ (IIS)」ด้วยค่ะ โดยหน่วยกิตเทียบโอนจะไม่คิดรวมใน GPA",
          en: "Tap \"Credit transfers\" for external, diploma, pre-degree, or internal faculty transfers: Section 1 for exact RU codes, Section 2 for uncoded category block exemptions (e.g. 6 Free Electives — lowers remaining credits right away!), plus the Pre-degree → IIS checker. Transferred credits never affect GPA.",
        },
        hint: { th: "แตะเปิดดูหน้าเทียบโอน หรือกด ข้ามขั้นนี้ ถ้าไม่มีเทียบโอน", en: "Tap to explore transfers, or Skip step if none" },
        advanceOnClick: true,
      },
      {
        id: "st-5",
        screen: "trail",
        target: "trail-hero",
        pose: "talk",
        motion: "explain",
        title: { th: "5. อ่านแถบความคืบหน้าแต่ละหมวด & วิชาที่เกินข้อกำหนด", en: "5. Read Category Bars & Excess/Unallocated Credits" },
        body: {
          th: "การ์ดภูเขาด้านบนแสดงหน่วยกิตที่ผ่านแล้วเทียบกับเกณฑ์จบ และแถบแยกทุกหมวด (ศึกษาทั่วไป / เฉพาะบังคับ / เฉพาะเลือก / เลือกเสรี) หากมีวิชาที่ขึ้น「เกินข้อกำหนด / ยังไม่ถูกนับ」แปลว่าหมวดนั้นเต็มโควตาแล้วหรือรหัสวิชานั้นอยู่นอกเงื่อนไขหลักสูตรค่ะ",
          en: "The mountain hero shows overall progress plus bars for every category (GE, Core, Major Electives, Free Electives). If a passed course appears under unallocated/excess, that category's quota is already full or outside your curriculum rules.",
        },
      },
      {
        id: "st-6",
        screen: "trail",
        target: "trail-curriculum-outline,trail-hero",
        pose: "point",
        motion: "explain",
        title: { th: "6. กดดู「โครงสร้างหลักสูตรทั้งหมด」เพื่อเช็กรายวิชาครบทุกหมวด", en: "6. Browse the Full Curriculum Outline" },
        body: {
          th: "สงสัยว่าคณะของพี่ต้องเรียนวิชาบังคับหรือวิชาเลือกอะไรบ้าง? กดเปิดส่วน「โครงสร้างหลักสูตร」ตรงนี้เพื่อดูรายวิชาทุกหมวดพร้อมสถานะว่าผ่านแล้ว กำลังเรียน หรือยังเหลือตัวไหนบ้างค่ะ 📋",
          en: "Want to see every required and elective course in your entire degree? Expand the Curriculum Outline right here to inspect every group and see what's passed, active, or remaining.",
        },
        hint: { th: "ลองแตะขยายดูโครงสร้างหลักสูตรได้เลยค่ะ", en: "Tap to expand your full curriculum outline" },
      },
      {
        id: "st-7",
        screen: "trail",
        target: "trail-goal-card,trail-setup-toggle",
        pose: "point",
        motion: "explain",
        title: { th: "7. ตั้งเป้าหมายเทอมจบ หน่วยกิตสูงสุด & เปิด/ปิดภาคฤดูร้อน (ซัมเมอร์)", en: "7. Set Graduation Goal, Credit Cap & Summer Terms" },
        body: {
          th: "ในแผงตั้งค่าแผน พี่เลือก「เป้าหมายเทอมจบ」「หน่วยกิตสูงสุดต่อเทอม」 (ปกติไม่เกิน 22 นก.) และเปิดสวิตช์「ภาคฤดูร้อน (ซัมเมอร์)」ได้ค่ะ (หมายเหตุ: ถ้าปิดซัมเมอร์อยู่ เทอมซัมเมอร์จะถูกซ่อนไว้ และถ้าเปิดแล้ววิชาที่เหลือยังจัดไม่ครบตามเป้า ระบบจะแนะนำให้ปรับเป้าหรือเปิดซัมเมอร์เพิ่ม)",
          en: "Inside Plan Setup, set your target graduation term, max credits/term (up to 22 regular), and toggle Summer terms ON/OFF (summer terms stay hidden while switched OFF).",
        },
      },
      {
        id: "st-8",
        screen: "trail",
        target: "trail-term-limits-btn,trail-goal-card",
        pose: "point",
        motion: "explain",
        title: { th: "8. กำหนดหน่วยกิตเฉพาะบางเทอม & โหมด「กาขอจบ (ติ๊กจบ)」!", en: "8. Per-Term Credit Limits & Graduating Cap (กาขอจบ)" },
        body: {
          th: "กดปุ่ม「กำหนดหน่วยกิตแต่ละภาค」เพื่อปรับเพดานเฉพาะเทอมได้ค่ะ เช่น เทอมไหนติดงานอยากลงเบาๆ 9–12 นก. หรือตั้ง 0 นก. เพื่อข้ามซัมเมอร์นั้น — และในเทอมสุดท้ายที่「กาขอจบ」สามารถเพิ่มเพดานได้สูงสุดถึง 30 นก. (ภาคปกติ) หรือ 18 นก. (ซัมเมอร์) เลย!",
          en: "Tap \"Term credit limits\" to customize any single term — drop to 9–12 cr during a busy work term, set 0 cr to skip a summer, or raise your final graduating term (กาขอจบ) up to 30 cr (regular) / 18 cr (summer)!",
        },
        hint: { th: "ลองแตะปุ่มที่ไฮไลต์เพื่อดูหน้าปรับหน่วยกิตแต่ละภาคได้เลยค่ะ", en: "Tap the highlighted button to see per-term limits" },
        advanceOnClick: true,
      },
      {
        id: "st-9",
        screen: "trail",
        target: "trail-current-term,trail-courses-btn",
        pose: "point",
        motion: "explain",
        title: { th: "9. เลือก/แก้ไขวิชาเทอมนี้ เลือก SEC. & ติ๊กออกถ้าไม่ได้ลง", en: "9. Pick/Edit This Term's Courses, Sections & Untick" },
        body: {
          th: "การ์ดภาคปัจจุบันแสดงวิชาที่ลงเทอมนี้ค่ะ กด「แก้ไขวิชา」เพื่อเพิ่ม/ลบวิชาและเลือก「SEC. / กลุ่มเรียน」 หรือแตะติ๊กถูกหน้าแต่ละวิชาออกได้ทันทีถ้าไม่ได้ลง (วิชานั้นจะย้ายไปภาคถัดไปให้เอง ส่วนวิชาที่ลงสอบซ่อมจะมีป้ายกำกับไว้ให้ด้วย!)",
          en: "This term's card lets you tap \"Edit courses\" to add/remove classes and pick your section (SEC.), or untick any suggested course you didn't register so it moves smoothly to a later term.",
        },
        hint: { th: "ลองแตะปุ่มแก้ไขวิชาหรือติ๊กวิชาในการ์ดนี้ได้เลยค่ะ", en: "Try tapping Edit courses or toggling a course here" },
      },
      {
        id: "st-10",
        screen: "trail",
        target: "trail-current-term",
        pose: "talk",
        motion: "explain",
        title: { th: "10. กด「ดูตารางคร่าวๆ」เช็กเวลาชน & โอกาสสอบ e-Testing", en: "10. Preview Weekly Fit & e-Testing Opportunities" },
        body: {
          th: "ใต้รายการวิชาเทอมนี้มีแถบสรุปความลงตัวและปุ่ม「ดูตารางคร่าวๆ」ให้เช็กวันเรียน-วันสอบชนกันก่อนตัดสินใจลงทะเบียน แถมบอกด้วยว่าเทอมนี้มีกี่วิชาที่เปิดสอบ e-Testing พร้อมลิงก์ไปจองบน e-Service ค่ะ",
          en: "Right below your course list, tap the preview bar to inspect your weekly class & exam fit for clashes, plus see how many courses offer e-Testing with a direct e-Service booking link!",
        },
      },
      {
        id: "st-11",
        screen: "trail",
        target: "trail-future-edit-btn,trail-future-term,trail-hero",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "11. แก้ไขวิชาในภาคถัดไปเอง & เลือก「วิชาที่อยากลง」ได้!", en: "11. Customize Future Terms & Swap Electives" },
        body: {
          th: "อยากวางแผนล่วงหน้าว่าจะลงวิชาอะไรใน S/69 หรือ 1/70? กด「แก้ไขวิชาภาคนี้」บนการ์ดภาคอนาคตเพื่อเลือก/ล็อกวิชาเองได้เลย (กด「รีเซ็ตเป็นแผนอัตโนมัติ」ได้ทุกเมื่อ) และในวิชาที่มีตัวเลือกยังกด「ดูตัวเลือกอื่น → ต้องการวิชานี้」เพื่อเปลี่ยนเป็นวิชาที่ชอบได้ด้วยค่ะ ✨",
          en: "Want to plan upcoming semesters (S/69, 1/70…)? Tap \"Edit this term\" on any future term card to pick your exact courses (or reset to auto anytime), and expand \"Alternatives → Prefer this course\" on choice slots!",
        },
      },
    ],
  },

  "daily-classes": {
    id: "daily-classes",
    chapter: 2,
    icon: "calendar",
    title: { th: "บทที่ 2 · วันเรียน ปฏิทิน & เตรียมเข้าเรียน", en: "Ch. 2 · Daily Classes, Week View & Prep" },
    subtitle: { th: "ดูตาราง สลับรายสัปดาห์ กดเตรียมเข้าเรียน & ตั้งเตือน", en: "Track classes, week toggle, Class Prep & to-dos" },
    nextGuideId: "study-summaries",
    steps: [
      {
        id: "dc-1",
        screen: "today",
        target: "today-calendar,screen-root",
        pose: "point",
        motion: "explain",
        title: { th: "1. สลับปฏิทินดูรายวัน / รายสัปดาห์ / รายเดือน", en: "1. Toggle Day / Week / Month calendar" },
        body: {
          th: "ที่หน้า「วันนี้」มีปฏิทินส่วนตัวให้กดสลับมุมมอง วัน / สัปดาห์ / เดือน และปัดซ้าย-ขวาเพื่อเลื่อนดูวันเรียน วันสอบ และงานที่ต้องทำล่วงหน้าได้เลยค่ะ",
          en: "Right on Today, switch between Day, Week, and Month views and swipe left/right to check upcoming classes, exam days, and deadlines.",
        },
      },
      {
        id: "dc-2",
        screen: "today",
        target: "today-classes-card,screen-root",
        pose: "point",
        motion: "explain",
        title: { th: "2. ติดตามคาบเรียนวันนี้ & กดชื่อตึกเปิดแผนที่", en: "2. Track today's classes & room links" },
        body: {
          th: "การ์ด「คาบเรียนวันนี้」แสดงวิชา เวลา และห้องเรียนของวันนี้ค่ะ ถ้าอยากรู้ว่าตึกเรียนอยู่ตรงไหน แค่แตะที่ชื่อห้อง/ตึก (เช่น KLB, VKB) ระบบจะพาไปเปิดแผนที่ตึกเรียนทันที!",
          en: "Today's Classes lists your sessions, times, and rooms. Tap any room/building badge (like KLB or VKB) to open its exact location on the Campus Map!",
        },
        emptyFallback: {
          requiredAnchor: "today-prep-btn",
          message: {
            th: "ตอนนี้ยังไม่มีคาบเรียนวันนี้ (อาจยังไม่ได้เลือกวิชาเทอมนี้ หรือวันนี้ไม่มีคาบ) ถ้ายังไม่ได้เลือกวิชา กดปุ่มด้านล่างไปเลือกก่อนได้นะคะ",
            en: "No classes are listed for today yet (either you haven't picked this term's courses or today is a free day). You can pick courses first below!",
          },
          ctaLabel: { th: "ไปเลือกวิชาเทอมนี้ก่อน →", en: "Pick this term's courses first →" },
          ctaGuideId: "start-term",
        },
      },
      {
        id: "dc-3",
        screen: "today",
        target: "today-prep-btn,today-classes-card",
        pose: "point",
        motion: "explain",
        title: { th: "3. กดปุ่ม「เตรียมเข้าเรียน」ก่อนเข้าห้อง!", en: "3. Tap \"Class Prep\" before class!" },
        body: {
          th: "แตะที่แถววิชาหรือปุ่ม「เตรียมเข้าเรียน」ทางขวาเพื่อเปิดแผงรวมทุกอย่างของวิชานั้นทันที: สรุปคำบรรยาย AI / วิดีโอ On Demand โน้ตที่จดไว้ บัตรคำ ข้อสอบปรนัย และวันสอบไล่ค่ะ ✨",
          en: "Tap a class row or its \"Prep\" button to open a single sheet with everything for that course: AI lecture summaries, On-Demand videos, your notes, flashcards, quizzes, and exam date!",
        },
        hint: { th: "ลองแตะปุ่มเตรียมเข้าเรียนที่ไฮไลต์ได้เลยค่ะ", en: "Try tapping the highlighted Prep button" },
        advanceOnClick: true,
        emptyFallback: {
          requiredAnchor: "today-prep-btn",
          message: {
            th: "ปุ่ม「เตรียมเข้าเรียน」จะขึ้นอยู่ด้านขวาของแต่ละแถวคาบเรียนเมื่อมีคาบในวันนั้น (และดูได้ในหน้า ชั้นเรียน → ตารางเรียน เช่นกันค่ะ)",
            en: "The \"Prep\" button appears on the right side of every class row whenever you have scheduled classes (and also inside Classes → Timetable).",
          },
          ctaLabel: { th: "ไปตั้งค่ารายวิชาเทอมนี้ →", en: "Set up this term's courses →" },
          ctaGuideId: "start-term",
        },
      },
      {
        id: "dc-4",
        screen: "today",
        target: "today-study-card,screen-root",
        pose: "talk",
        motion: "explain",
        title: { th: "4. ติ๊ก「อ่านวันนี้」& ทบทวนบัตรคำที่ถึงรอบ", en: "4. Tick off Study Today & due flashcards" },
        body: {
          th: "การ์ดนี้รวมงานอ่านหนังสือตามแผนของวันนี้ และแถวแจ้งเตือนจำนวน「บัตรคำที่ถึงรอบทบทวน」กดแตะเข้าไปทวนบัตรคำหรือติ๊กถูกเมื่ออ่านจบได้เลยค่ะ",
          en: "Study Today surfaces today's scheduled reading blocks plus any Flashcards due for review — tap to review cards or tick tasks off as you finish.",
        },
      },
      {
        id: "dc-5",
        screen: "today",
        target: "today-quick-add,screen-root",
        pose: "point",
        motion: "explain",
        title: { th: "5. เพิ่มงานด่วน & ดูตารางสัปดาห์เต็ม", en: "5. Quick-add to-dos & full weekly grid" },
        body: {
          th: "พิมพ์งานที่ต้องทำวันนี้ในช่องนี้ได้เลย หรือแตะ「ดูทั้งหมด ›」เพื่อไปตั้งแจ้งเตือนในหน้าเตือนความจำ และดูตารางเรียนเต็มทั้งสัปดาห์ได้ที่ ชั้นเรียน → ตารางเรียน ค่ะ",
          en: "Type any quick task for today right here, tap \"See all ›\" for full Reminders, or open Classes → Timetable for your full weekly grid.",
        },
      },
      {
        id: "dc-6",
        screen: "settings",
        target: "settings-calendars,screen-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "6. เชื่อม Google Calendar & ปฏิทินบนเครื่อง (2 ทาง!)", en: "6. Sync with Google Calendar & Apple Calendar" },
        body: {
          th: "อยากให้ตารางเรียนและวันสอบไปขึ้นบน Google Calendar หรือ Apple Calendar? กด「เปิดลิงก์ปฏิทิน」ตรงนี้แล้วกดเพิ่มลง Google Calendar ได้เลย (ส่วนด้านล่างยังเชื่อมเวลาไม่ว่างจาก Google Calendar เข้ามาให้ Termtrail หลบเวลาทำงาน/ธุระส่วนตัวได้ด้วยค่ะ — อ่านเฉพาะช่วงเวลา ไม่เก็บชื่อนัดหมาย!)",
          en: "Turn on your private Calendar Feed here to auto-sync classes & exams into Google Calendar or Apple Calendar — and below, connect your Google/phone calendar so Termtrail sees only your busy time blocks without reading event titles!",
        },
        hint: { th: "ลองกดเปิดลิงก์ปฏิทินหรือเชื่อม Google Calendar ในการ์ดที่ไฮไลต์ได้เลยค่ะ", en: "Try turning on the calendar feed or connecting Google Calendar right here" },
      },
    ],
  },

  "study-summaries": {
    id: "study-summaries",
    chapter: 3,
    icon: "library",
    title: { th: "บทที่ 3 · สรุปคำบรรยาย ไฮไลต์ อัปโหลดชีท & แผนอ่าน (ละเอียด)", en: "Ch. 3 · Summaries, Annotations, Uploads & Study Plan" },
    subtitle: { th: "สรุป AI ปากกาไฮไลต์/จดทับ อัปโหลด PDF โน้ต 4 แบบ & ตั้งเทปแผนอ่าน", en: "AI summaries, pen/note annotations, PDF upload, notes & plan" },
    nextGuideId: "practice-exams",
    steps: [
      {
        id: "ss-1",
        screen: "library",
        target: "library-lectures-tab,screen-root",
        pose: "point",
        motion: "explain",
        title: { th: "1. เปิด「สรุปคำบรรยาย AI」(อ่านได้เลยไม่ต้องล็อกอิน ม.รามฯ!)", en: "1. Open AI Lecture Summaries (no RU login!)" },
        body: {
          th: "ใน เนื้อหา → การบรรยาย แตะชื่อวิชาเพื่อดูจำนวนครั้งที่มีป้าย「มีสรุป AI」แล้วกดปุ่มสีม่วง「โน้ต」เพื่ออ่านสรุปคำบรรยายได้ทันทีโดยไม่ต้องใช้รหัสนักศึกษา ม.รามฯ เลยค่ะ (ปุ่ม「ดูวิดีโอ ↗」พาไปเปิดคลิป RU On Demand และกด「แสดงวิชาอื่นด้วย」เพื่อดูวิชาอื่นนอกจากเทอมนี้ได้ด้วย!)",
          en: "Under Study → Lectures, expand any course to see its AI summary count, then tap purple \"Notes\" to read summaries right in-app (no RU student ID login needed!). Tap \"Watch ↗\" for RU On Demand, or toggle \"Show other courses\" to browse beyond this term.",
        },
        hint: { th: "ลองแตะชื่อวิชาแล้วกดปุ่ม โน้ต สีม่วงได้เลยค่ะ", en: "Expand a course and tap the purple Notes button" },
        advanceOnClick: true,
      },
      {
        id: "ss-2",
        screen: "library",
        target: "lecture-summary-tabs,library-lectures-tab",
        pose: "talk",
        motion: "explain",
        title: { th: "2. สลับ「สรุป ↔ คำบรรยายเต็ม」พร้อมข้ามเวลา & แก้ไขสรุปเอง", en: "2. Toggle Summary ↔ Transcript, Timestamps & Edit" },
        body: {
          th: "ด้านในโน้ตคำบรรยาย พี่สลับดูได้ทั้ง「สรุป」และ「คำบรรยายเต็ม」กดเลขเวลาในสรุปเพื่อกระโดดไปยังคำพูดจริงของอาจารย์ในคำบรรยายเต็มได้ทันที แถมกดปุ่ม「แก้ไข」เพื่อปรับสรุปในสไตล์ของตัวเองได้ (และกด「คืนค่าเดิม」ได้ทุกเมื่อค่ะ!)",
          en: "Inside a lecture note, toggle between the structured Summary and Full Transcript — click any timestamp badge to jump straight to the lecturer's exact words, and tap Edit to customize the summary (or Restore original anytime!).",
        },
      },
      {
        id: "ss-3",
        screen: "library",
        target: "lecture-annotations-area,library-lectures-tab",
        pose: "point",
        motion: "explain",
        title: { th: "3. เขียนปากกาลายมือ ไฮไลต์ & จดโน้ตแปะบนประโยค (Annotations)", en: "3. Pen Handwriting, Highlights & Passage Notes" },
        body: {
          th: "ฟีเจอร์ลับที่หลายคนยังไม่รู้! ระหว่างอ่านสรุปหรือคำบรรยายเต็ม แตะเปิดโหมดปากกาหรือเลือกประโยคเพื่อ「เขียนโน้ตลายมือด้วยปากกา/นิ้ว」หรือ「พิมพ์โน้ตแปะข้างประโยคนั้น」ได้เลย (AI ช่วยถอดลายมือเป็นข้อความให้ค้นหาเจอด้วย!) พร้อมถาดโน้ตส่วนตัวด้านล่างที่เลื่อนปรับความสูงได้ขณะอ่านค่ะ 🖍️",
          en: "Hidden superpower! While reading a summary or transcript, turn on Pen mode or select any sentence to attach handwritten pen notes (AI can transcribe your handwriting for search!) or typed inline notes — plus a resizable bottom Note Tray for takeaways!",
        },
      },
      {
        id: "ss-4",
        screen: "library",
        target: "library-official-notes,library-lectures-tab",
        pose: "point",
        motion: "explain",
        title: { th: "4. ดู「สรุปจากเอกสารการเรียน」พร้อมเลขหน้า PDF ต้นฉบับ", en: "4. Browse Official RU Document Study Notes" },
        body: {
          th: "ใต้ส่วนการบรรยายยังมี「สรุปจากเอกสารการเรียน」ที่สรุปจากตำราและเอกสารของ ม.รามฯ แยกเป็นหัวข้อพร้อมระบุเลขหน้า PDF และลิงก์เปิดเอกสารต้นฉบับให้ค้นหารหัสวิชาอ่านได้เลยค่ะ 📚",
          en: "Right below Lectures, expand \"Study notes from official documents\" to search structured guides from RU textbooks & official PDFs — complete with PDF page numbers and source links.",
        },
      },
      {
        id: "ss-5",
        screen: "library",
        target: "library-upload-btn,library-docs-tab",
        pose: "point",
        motion: "explain",
        title: { th: "5. อัปโหลดไฟล์ PDF / สไลด์ / รูปถ่ายชีทของตัวเอง", en: "5. Upload Your Own PDFs, Slides & Sheet Photos" },
        body: {
          th: "มีชีทสรุป ตำรา PDF หรือรูปถ่ายสไลด์ของตัวเอง? กดปุ่ม「+ อัปโหลด」ตรงนี้ค่ะ รองรับไฟล์ PDF (สูงสุด 100 MB) รูปภาพ JPG/PNG/HEIC และไฟล์ข้อความ (ลากวางบนคอมฯ หรือกดแชร์จากแอปอื่นบนมือถือเข้ามาได้เลย!) เลือกรหัสวิชาแล้วอัปโหลดเก็บไว้เป็นระเบียบได้เลยค่ะ",
          en: "Have your own PDFs, slides, or sheet photos? Tap + Upload here (PDF up to 100 MB, JPG/PNG/HEIC, TXT — drag-and-drop on desktop or Share straight from other apps on mobile) and file them under any course!",
        },
        hint: { th: "ลองแตะปุ่ม + อัปโหลด ที่ไฮไลต์เพื่อดูฟอร์มอัปโหลดได้เลยค่ะ", en: "Tap the highlighted + Upload button to see the upload form" },
        advanceOnClick: true,
      },
      {
        id: "ss-6",
        screen: "library",
        target: "library-docs-tab,screen-root",
        pose: "talk",
        motion: "explain",
        title: { th: "6. เปิดดูหน้าไฟล์ ดึงข้อความ → ทำโน้ต & สร้างข้อสอบจากชีทเอง!", en: "6. View Pages, Extract Text → Notes & Quizzes" },
        body: {
          th: "พออัปโหลดไฟล์เสร็จ แตะเปิดไฟล์ในคลังเอกสารเพื่อเปิดดูทีละหน้า ให้ระบบ「ดึงข้อความ」แล้วกด「เพิ่มลงโน้ต」หรือเอาไปสร้างข้อสอบปรนัยและบัตรคำจากชีทของพี่เองได้ทันที (แถมช่วยนับจำนวนบทเข้าแผนอ่านหนังสือให้อัตโนมัติด้วยค่ะ!)",
          en: "Tap any uploaded file to view pages, automatically extract text, and send it straight to Notes, Flashcards, and custom Practice Quizzes — plus its chapters feed straight into your Study Plan!",
        },
      },
      {
        id: "ss-7",
        screen: "notes",
        target: "notes-add-btn,screen-root",
        pose: "point",
        motion: "explain",
        title: { th: "7. จด「โน้ต」ได้ 4 แบบ: พิมพ์ ปากกาลายมือ ถ่ายรูปกระดาน & อัดเสียง", en: "7. Capture Notes 4 Ways: Type, Pen, Photo & Voice" },
        body: {
          th: "ที่ เนื้อหา → โน้ต กดปุ่ม「+ เพิ่ม」เพื่อจดโน้ตได้ถึง 4 วิธี: พิมพ์ข้อความ, วาด/เขียนด้วยปากกา (SketchNotes), ถ่ายรูปกระดาน/หนังสือ (ดึงข้อความอัตโนมัติ) หรืออัดเสียงพูด แล้วกดให้ AI ช่วยสรุปคำศัพท์และสร้าง Mind Map ได้เลยค่ะ 📝",
          en: "On Study → Notes, tap + Add to type, handwrite/sketch with a stylus, snap board/book photos (auto OCR), or dictate voice notes — then generate an AI summary, key terms & mind map!",
        },
        hint: { th: "ลองแตะปุ่ม + เพิ่ม เพื่อดูเครื่องมือจดโน้ตได้เลยค่ะ", en: "Tap + Add to explore all 4 note tools" },
      },
      {
        id: "ss-8",
        screen: "notes",
        target: "notes-search,screen-root",
        pose: "talk",
        motion: "explain",
        title: { th: "8. ค้นหาข้ามทุกโน้ต+ไฮไลต์ สรุปทั้งวิชา & ส่งออก PDF", en: "8. Search Notes + Annotations, Course Summary & PDF Export" },
        body: {
          th: "ช่องค้นหานี้หาเจอทั้งโน้ตที่พี่จดเองและโน้ตลายมือ/ไฮไลต์ที่แปะไว้บนคำบรรยายเลยค่ะ! พอเปิดเข้าไปในแต่ละวิชายังกด「สรุปทั้งวิชา」เพื่อรวมทุกโน้ตเป็นสรุปเดียว และส่งออกเป็น PDF หรือไฟล์ข้อความไว้พิมพ์อ่านได้ด้วย ✨",
          en: "This search box finds both your personal notes AND lecture annotations! Inside any course, generate a combined \"Course Summary\" across all notes and export clean PDF or text copies.",
        },
      },
      {
        id: "ss-9",
        screen: "studyplan",
        target: "studyplan-settings-btn,studyplan-root",
        pose: "point",
        motion: "explain",
        title: { th: "9. ตั้งค่า「แผนอ่านหนังสือ」— ช่องจำนวนบท & ช่อง「เทป」คืออะไร?", en: "9. Study Plan Setup — Chapters & Lecture \"Tapes\"" },
        body: {
          th: "ใน แผนอ่านหนังสือ → ตั้งค่า (วิชาและบท) มี 2 แถวต่อวิชาค่ะ: แถวบนกรอก「จำนวนบท」ของตำรา/ชีทที่จะอ่าน ส่วนแถวล่าง「เทป (ฟังเทปบรรยายย้อนหลัง)」กรอก「จำนวนคลิปบรรยาย RU On Demand」ที่อยากให้จัดตารางดูให้ทันวันสอบค่ะ!",
          en: "Under Study Plan → Settings (Courses & chapters), each course has 2 rows: Row 1 is the number of textbook/sheet chapters to read, and Row 2 (Lecture tapes) is how many RU On Demand videos you want scheduled before the exam!",
        },
      },
      {
        id: "ss-10",
        screen: "studyplan",
        target: "studyplan-root,screen-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "10. ตั้งชั่วโมงว่าง & วันหยุดที่ไม่อ่าน → แผนไหลไปหน้า「วันนี้」อัตโนมัติ!", en: "10. Daily Hours & Days Off → Flows Right Into Today!" },
        body: {
          th: "กำหนดชั่วโมงว่างวันธรรมดา/เสาร์-อาทิตย์ และใส่วันหยุดที่ติดธุระไม่อ่านหนังสือ (Days Off) ระบบจะคำนวณแบ่งบทอ่านและคลิปบรรยายให้ครบทุกวิชาทันวันสอบจริง แล้วไปขึ้นให้ติ๊กที่หน้า「วันนี้」ทุกเช้าเลยค่ะ 🎯",
          en: "Set your weekday/weekend study hours and block off busy days off — Termtrail balances all chapters & lecture videos up to each exam date and delivers daily tasks right on Today!",
        },
      },
    ],
  },

  "practice-exams": {
    id: "practice-exams",
    chapter: 4,
    icon: "target",
    title: { th: "บทที่ 4 · ฝึกทำก่อนสอบ: บัตรคำ ข้อสอบ & ข้อสอบเก่า", en: "Ch. 4 · Flashcards, Quizzes & Mock Exams" },
    subtitle: { th: "ทวนบัตรคำ ทำข้อสอบปรนัย 25 ข้อ & จับเวลาสอบเก่า", en: "Spaced flashcards, 25-MCQ banks & timed mocks" },
    nextGuideId: "exam-week",
    steps: [
      {
        id: "pe-1",
        screen: "review",
        target: "review-root,screen-root",
        pose: "point",
        motion: "explain",
        title: { th: "1. ทบทวน「บัตรคำ」ด้วยระบบเว้นระยะจำแม่น", en: "1. Review Flashcards (spaced repetition)" },
        body: {
          th: "บัตรคำถูกสร้างให้อัตโนมัติจากข้อที่พี่ทำผิดในแบบทดสอบ หรือสร้างจากโน้ตที่จดไว้ค่ะ แตะเปิดเฉลยแล้วเลือกว่าจำได้ง่าย/ยาก ระบบจะนัดวันกลับมาทวนซ้ำก่อนพี่จะลืมพอดี!",
          en: "Flashcards are created from missed quiz questions and your notes. Reveal the answer and rate recall — Termtrail schedules reviews right before you forget.",
        },
      },
      {
        id: "pe-2",
        screen: "quiz",
        target: "quiz-lecture-tab,quiz-root",
        pose: "point",
        motion: "explain",
        title: { th: "2. ทำข้อสอบปรนัย 25 ข้อจากคำบรรยายจริง", en: "2. Practice 25-MCQ Lecture Quizzes" },
        body: {
          th: "ที่ ฝึกทำ → ทดสอบ →「จากคำบรรยาย」เลือกวิชาและครั้งที่ต้องการเพื่อทำข้อสอบปรนัย 25 ข้อที่ออกตรงจากคำบรรยายอาจารย์ พร้อมเฉลยละเอียดและตัวน้องเทอมคอยเชียร์ทุกข้อค่ะ 🎯",
          en: "Under Practice → Quiz → \"From lectures\", pick any course & session for 25 MCQs written directly from the lecture with detailed explanations!",
        },
        hint: { th: "ลองแตะแท็บ「จากคำบรรยาย」เพื่อดูชุดข้อสอบได้เลยค่ะ", en: "Tap \"From lectures\" to browse quiz banks" },
        advanceOnClick: true,
      },
      {
        id: "pe-3",
        screen: "quiz",
        target: "quiz-notes-tab,quiz-root",
        pose: "talk",
        motion: "explain",
        title: { th: "3. สร้างข้อสอบเองจากโน้ตหรือชีทที่อัปโหลด", en: "3. Generate quizzes from your own notes" },
        body: {
          th: "อยากลองทำข้อสอบจากโน้ตหรือ PDF ที่อัปโหลดเอง? กดแท็บ「จากโน้ตและเอกสาร」เลือกวิชา แล้วเลือกรูปแบบคำถามเป็น「ปรนัย / ผสม / อัตนัย」ก่อนกดสร้างข้อสอบได้เลยค่ะ",
          en: "Switch to \"From notes & docs\" to generate custom quizzes from your own notes or uploaded PDFs — choose MCQ, Mixed, or Short-answer format.",
        },
      },
      {
        id: "pe-4",
        screen: "mock",
        target: "mock-root,screen-root",
        pose: "determined",
        motion: "determined",
        title: { th: "4. ซ้อมจับเวลาเสมือนจริงใน「ข้อสอบเก่า」", en: "4. Full timed practice in Mock Exams" },
        body: {
          th: "ก่อนเข้าห้องสอบจริง มาลองจับเวลาทำเต็มชุดในหน้า「ข้อสอบเก่า」ค่ะ ดูกราฟแนวโน้มคะแนนย้อนหลังและตั้งเกณฑ์คะแนนตัดเกรดแต่ละวิชาได้ด้วย",
          en: "Simulate full timed exam sessions here, track your score trend across attempts, and customize grade cutoffs per course.",
        },
      },
      {
        id: "pe-5",
        screen: "stats",
        target: "progress-root,screen-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "5. เช็กจุดอ่อนที่ต้องทวนเพิ่มใน「ความคืบหน้า」", en: "5. Spot weak areas in Progress" },
        body: {
          th: "หน้านี้สรุปสถิติการทวนบัตรคำและคะแนนฝึกทำแยกตามแต่ละวิชา จะได้รู้ทันทีว่าวิชาไหนพร้อมสอบแล้วและบทไหนควรกลับไปทวนอีกสักรอบค่ะ 💪",
          en: "Progress summarizes your flashcard streak and quiz accuracy by course so you know exactly which topics need one more review!",
        },
      },
    ],
  },

  "exam-week": {
    id: "exam-week",
    chapter: 5,
    icon: "mapPin",
    title: { th: "บทที่ 5 · ช่วงสอบ: ตารางสอบ แผนที่ตึก & สอบซ่อม", en: "Ch. 5 · Exam Week, Campus Map & Retakes" },
    subtitle: { th: "เช็กวันสอบชน ใส่ห้องสอบ หาตึกสอบ & เพิ่มสอบซ่อม", en: "Clashes, room/seat info, building map & retakes" },
    nextGuideId: "end-term",
    steps: [
      {
        id: "ew-1",
        screen: "exams",
        target: "exams-list,screen-root",
        pose: "point",
        motion: "explain",
        title: { th: "1. เช็กตารางสอบไล่ ม.ร.30 & เตือนเวลาชน", en: "1. Check official MR30 dates & clash alerts" },
        body: {
          th: "หน้า「ตารางสอบ」ดึงวัน-เวลาสอบของทุกวิชาที่ลงเทอมนี้พร้อมนับถอยหลังให้ค่ะ ถ้ามี 2 วิชาสอบวัน-คาบเดียวกันจะมีแถบเตือนชัดเจน (และกดปุ่มแก้ไขในแต่ละวิชาเพื่อใส่ตึก/ห้อง/เลขที่นั่งจาก e-Service ได้เลย)",
          en: "Exams shows official dates & countdowns for all your courses, flags any exam-slot clashes, and lets you save your exact building, room & seat from RU e-Service.",
        },
      },
      {
        id: "ew-2",
        screen: "map",
        target: "map-root,screen-root",
        pose: "point",
        motion: "explain",
        title: { th: "2. หาตึกสอบล่วงหน้าใน「แผนที่ตึกเรียน」", en: "2. Locate your exam hall on Campus Map" },
        body: {
          th: "ไม่แน่ใจว่าตึก KLB, VKB, SBB หรือตึกสอบอยู่ตรงไหน? เปิด「แผนที่ตึกเรียน」แตะชื่อตึกจากรายการวิชาของพี่หรือแตะบนแผนที่เพื่อดูตำแหน่งและเส้นทางเดินได้เลยค่ะ 🗺️",
          en: "Not sure where KLB, VKB, or SBB is? Tap your class buildings right above the map or tap any building to see directions across campus!",
        },
      },
      {
        id: "ew-3",
        screen: "exams",
        target: "exams-retake-section,exams-list",
        pose: "talk",
        motion: "explain",
        title: { th: "3. ส่วน「สอบซ่อม」ดึงวันสอบทางการให้อัตโนมัติ", en: "3. Retake Exams with auto-filled RU dates" },
        body: {
          th: "ถ้ามีวิชาที่ต้องสอบซ่อม เลื่อนลงมาที่ส่วน「สอบซ่อม」ค่ะ ระบบดึงวันและคาบสอบซ่อม 1/69 ทั้งส่วนกลางและส่วนภูมิภาคให้ตรงตามตาราง สวป. เลย",
          en: "Need to track a retake exam? Scroll to the Retake Exams section — official Central & Regional retake dates and time slots auto-fill automatically.",
        },
      },
      {
        id: "ew-4",
        screen: "exams",
        target: "exams-add-retake,exams-retake-section",
        pose: "point",
        motion: "explain",
        title: { th: "4. กด「+ เพิ่มวิชาสอบซ่อม」เพื่อลองเพิ่มวิชา", en: "4. Tap \"+ Add retake\" to log a retake" },
        body: {
          th: "แตะปุ่มนี้แล้วพิมพ์รหัสวิชา (เช่น RAM1111) เพื่อดูวันสอบซ่อมทันที พอสอบซ่อมผ่านแล้วค่อยมากด「สอบผ่านแล้ว」วิชานั้นจะย้ายไปบันทึกเป็นวิชาที่ผ่านให้อัตโนมัติค่ะ",
          en: "Tap here and type a course code (like RAM1111) to see its retake slot right away. Once passed, tap \"Passed\" to move it into your degree progress!",
        },
        hint: { th: "แตะปุ่มที่ไฮไลต์ หรือกด ข้ามขั้นนี้ ถ้าไม่มีสอบซ่อม", en: "Tap the highlighted button, or Skip step if none" },
        advanceOnClick: true,
      },
      {
        id: "ew-5",
        screen: "reminders",
        target: "reminders-add-btn,screen-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "5. ดูวันสำคัญ ม.รามฯ & ตั้งเตือนไม่ให้พลาด", en: "5. Auto-synced RU dates & custom reminders" },
        body: {
          th: "ที่หน้า「เตือนความจำ」ระบบจะช่วยเตือนวันลงทะเบียน วันสอบซ่อม และ e-Testing ของ ม.รามฯ ให้อัตโนมัติ แถมกดปุ่ม `+ เพิ่ม` ตั้งเตือนเองและเปิดแจ้งเตือนเด้งบนเครื่องได้ด้วยค่ะ 🔔",
          en: "Reminders automatically syncs official RU deadlines (registration, e-Testing, retakes) — tap + Add for your own alerts and enable device notifications!",
        },
      },
    ],
  },

  "end-term": {
    id: "end-term",
    chapter: 6,
    icon: "graduationCap",
    title: { th: "บทที่ 6 · จบเทอม: เก็บหน่วยกิต ใส่เกรด & ค่าใช้จ่าย", en: "Ch. 6 · End of Term: Credits, Grades & Costs" },
    subtitle: { th: "ติ๊กวิชาที่ผ่าน ใส่เกรด คำนวณ GPA เป้าหมาย & งบเทอมหน้า", en: "Mark passed, log grades, Target GPA & tuition costs" },
    steps: [
      {
        id: "et-1",
        screen: "trail",
        target: "trail-passed-card,trail-hero",
        pose: "point",
        motion: "explain",
        title: { th: "1. ผลสอบออกแล้ว! ติ๊กวิชาที่ผ่านเพื่อเก็บหน่วยกิต", en: "1. Results are out! Mark passed courses" },
        body: {
          th: "พอผลสอบเทอมนี้ประกาศบน e-Service กลับมาที่ ปริญญา → เส้นทาง แล้วกด「วิชาที่ผ่าน」เพื่อติ๊กเพิ่มวิชาที่สอบผ่านค่ะ ยอดหน่วยกิตและน้องเทอมบนภูเขาจะขยับขึ้นทันทีเลย! 🏔️",
          en: "Once RU posts your results, head to Degree → Trail and tap \"Past courses\" to mark the courses you passed — watch Termie climb closer to graduation!",
        },
      },
      {
        id: "et-2",
        screen: "planner",
        target: "planner-grades-tab,planner-root",
        pose: "point",
        motion: "explain",
        title: { th: "2. ใส่เกรด A–D เพื่อดูเกรดเฉลี่ยสะสม (GPA)", en: "2. Log A–D grades for live cumulative GPA" },
        body: {
          th: "มาที่ ปริญญา → เกรด → แท็บ「ผลการเรียน」แล้วเลือกเกรดที่สอบได้ของแต่ละวิชา ระบบจะสรุป GPA สะสมปัจจุบันให้ทันทีค่ะ",
          en: "In Degree → Grades → Results, pick the grade you earned for each passed course to see your live cumulative GPA.",
        },
      },
      {
        id: "et-3",
        screen: "planner",
        target: "planner-whatif-tab,planner-root",
        pose: "point",
        motion: "explain",
        title: { th: "3. สลับไปแท็บ「ลองคำนวณ ถ้าได้เกรด...」", en: "3. Switch to the What-If simulator tab" },
        body: {
          th: "แตะแท็บนี้เลยค่ะ! ใช้ทั้งวางแผนเป้าเกรดเฉลี่ยในอนาคต และลองจำลองเกรดแต่ละวิชาของเทอมถัดไปก่อนตัดสินใจลงทะเบียน",
          en: "Tap this tab to plan your future target GPA and simulate grades for upcoming courses before registering.",
        },
        hint: { th: "ลองแตะแท็บที่ไฮไลต์ได้เลยค่ะ", en: "Tap the highlighted tab" },
        advanceOnClick: true,
      },
      {
        id: "et-4",
        screen: "planner",
        target: "planner-target-gpa,planner-whatif-tab",
        pose: "talk",
        motion: "explain",
        title: { th: "4. คำนวณเกรดที่ต้องทำเพิ่มเพื่อให้ถึงเป้า", en: "4. Calculate the grade needed for your goal" },
        body: {
          th: "เลือกปุ่มลัด 2.00 จบ, 2.50, 3.00 หรือเกียรตินิยม (3.25 / 3.60) แล้วเลือกจำนวนหน่วยกิตที่เหลือ น้องเทอมจะคำนวณให้ทันทีว่าต้องทำเกรดเฉลี่ยอีกเท่าไหร่ค่ะ 🌟",
          en: "Pick a target (2.00, 2.50, 3.00, Honours 3.25 / 3.60) and remaining credits — I'll show the exact average grade you need!",
        },
      },
      {
        id: "et-5",
        screen: "costs",
        target: "costs-root,screen-root",
        pose: "excited",
        motion: "celebrate",
        pupRest: "hop",
        title: { th: "5. เช็กประมาณการ「ค่าใช้จ่าย」เทอมหน้าและตลอดหลักสูตร", en: "5. Check estimated tuition & fees in Costs" },
        body: {
          th: "แวะดูหน้า「ค่าใช้จ่าย」เพื่อคำนวณค่าหน่วยกิต ค่าบำรุง และค่าธรรมเนียมสอบของเทอมถัดไปจนถึงวันรับปริญญาค่ะ จบครบ 1 วงจรเทอมแล้ว — ขอให้สอบผ่านฉลุยทุกเทอมเลยน้า สู้สู้✌🏻💖",
          en: "Check Costs to estimate per-credit tuition and university fees for next term all the way to graduation. You've mastered the full Termtrail journey — good luck every term!",
        },
      },
    ],
  },
};

/**
 * Full High-Level Overview Tour (auto-runs once for brand-new users after Onboarding,
 * and replayable anytime from the "?" help menu).
 * Covers all 10 high-level areas chronologically (~2 minutes total; Skip/Back/Close anytime).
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
        th: "น้องเทอมกับเจ้าตูบขอพาชมภาพรวมทั้ง 10 ฟีเจอร์หลักแบบกระชับ (~2 นาที) เรียงตั้งแต่ตั้งค่าต้นเทอม อ่านหนังสือ ฝึกทำข้อสอบ ไปจนถึงจบเทอมเลยนะคะ กด ถัดไป เพื่อเริ่ม หรือข้าม/ปิดได้ทุกเมื่อค่ะ!",
        en: "My robo-pup and I will walk you through all 10 core areas (~2 mins), from start-of-term setup and lecture summaries to quizzes, exams, grades & costs. Tap Next to begin, or Skip/Close anytime!",
      },
    },
    {
      id: "fr-settings",
      screen: "settings",
      target: "settings-programme,screen-root",
      pose: "point",
      motion: "explain",
      title: { th: "1/10 · ตั้งค่า & เชื่อม Google Calendar (Settings)", en: "1/10 · Settings & Google Calendar Sync" },
      body: {
        th: "ปรับส่วนกลาง/ภูมิภาค คณะ สาขา ปีที่เข้าศึกษา ภาษา (ไทย/EN) ธีมสี ขนาดตัวอักษร เชื่อม Google Calendar / Apple Calendar แบบอัปเดตอัตโนมัติ และตั้งค่า AI ได้ทั้งหมดที่นี่ค่ะ",
        en: "Configure campus, faculty, major, entry year, language (TH/EN), theme, font size, Google/Apple Calendar sync, and AI preferences here.",
      },
    },
    {
      id: "fr-trail",
      screen: "trail",
      target: "trail-hero,nav-degree",
      pose: "point",
      motion: "explain",
      title: { th: "2/10 · เส้นทางเรียนจบ & เลือกวิชา (Trail)", en: "2/10 · Graduation Trail & Courses" },
      body: {
        th: "กรอกวิชาที่สอบผ่านแล้วหรือเทียบโอนหน่วยกิต และเลือกวิชาที่ลงเทอมนี้ น้องเทอมจะคำนวณหน่วยกิตที่เหลือและจัดแผนรายเทอมให้จนจบหลักสูตรค่ะ",
        en: "Log passed & transferred courses and pick this term's classes — Termtrail tracks remaining credits and maps out every term to graduation.",
      },
    },
    {
      id: "fr-today",
      screen: "today",
      target: "today-calendar,nav-today",
      pose: "talk",
      motion: "explain",
      title: { th: "3/10 · วันนี้ & ตารางเรียน (Today & Classes)", en: "3/10 · Today & Weekly Classes" },
      body: {
        th: "ดูปฏิทินสลับรายวัน · สัปดาห์ · เดือน ติดตามคาบเรียนวันนี้ กดปุ่ม「เตรียมเข้าเรียน」เพื่อรวมสรุป-โน้ต-ข้อสอบของวิชานั้น และเพิ่มงานด่วนในหน้าเดียวค่ะ",
        en: "Toggle Day/Week/Month calendar, track today's classes, tap Class Prep for instant lecture notes & quizzes, and quick-add daily to-dos.",
      },
    },
    {
      id: "fr-studyplan",
      screen: "studyplan",
      target: "studyplan-root,nav-today",
      pose: "point",
      motion: "explain",
      title: { th: "4/10 · แผนอ่านหนังสือ & เตือนความจำ (Study Plan)", en: "4/10 · Study Plan & Reminders" },
      body: {
        th: "ตั้งชั่วโมงว่างอ่านหนังสือต่อวันให้แอปช่วยแบ่งบทอ่านทันวันสอบจริง พร้อมซิงก์วันสำคัญของ ม.รามฯ (ลงทะเบียน/สอบซ่อม) ในหน้าเตือนความจำค่ะ",
        en: "Set daily study hours to auto-schedule reading up to exam day, paired with automatic RU registration & exam deadline reminders.",
      },
    },
    {
      id: "fr-summaries",
      screen: "library",
      target: "library-lectures-tab,nav-study",
      pose: "point",
      motion: "explain",
      title: { th: "5/10 · สรุปคำบรรยาย AI & ไฮไลต์/จดทับ (Summaries & Annotations)", en: "5/10 · Lecture Summaries & Annotations" },
      body: {
        th: "กด「โน้ต」เพื่ออ่านสรุปคำบรรยาย AI (ไม่ต้องล็อกอิน ม.รามฯ) สลับดูคำบรรยายเต็ม ไฮไลต์สี/จดโน้ตทับประโยคสำคัญ อัปโหลดชีท PDF หรือจดโน้ตเองได้เลยค่ะ",
        en: "Read AI lecture summaries in-app (no RU login), toggle full transcripts, highlight & annotate directly on summaries, upload PDFs, or take personal notes.",
      },
    },
    {
      id: "fr-flashcards",
      screen: "review",
      target: "review-root,nav-practice",
      pose: "talk",
      motion: "explain",
      title: { th: "6/10 · บัตรคำ (Flashcards)", en: "6/10 · Flashcards" },
      body: {
        th: "ทบทวนคำศัพท์และข้อที่เคยทำผิดด้วยระบบเว้นระยะ (Spaced Repetition) ช่วยให้จำเนื้อหาได้แม่นยำขึ้นก่อนเข้าห้องสอบค่ะ",
        en: "Review key concepts and missed quiz items with spaced-repetition flashcards timed right before you forget.",
      },
    },
    {
      id: "fr-quizzes",
      screen: "quiz",
      target: "quiz-lecture-tab,nav-practice",
      pose: "determined",
      motion: "determined",
      title: { th: "7/10 · ทดสอบ & ข้อสอบเก่า (Quizzes & Mocks)", en: "7/10 · Quizzes & Mock Exams" },
      body: {
        th: "ฝึกทำข้อสอบปรนัย 25 ข้อจากคำบรรยายแต่ละครั้ง สร้างข้อสอบจากโน้ตตัวเอง ซ้อมจับเวลาทำข้อสอบเก่า และเช็กจุดอ่อนในหน้าความคืบหน้าค่ะ",
        en: "Practice 25-MCQ lecture banks, generate custom quizzes from your notes, take timed mock exams, and monitor readiness in Progress.",
      },
    },
    {
      id: "fr-exams-map",
      screen: "exams",
      target: "exams-list,nav-classes",
      pose: "point",
      motion: "explain",
      title: { th: "8/10 · ตารางสอบ สอบซ่อม & แผนที่ตึก (Exams & Campus Map)", en: "8/10 · Exams, Retakes & Campus Map" },
      body: {
        th: "ดึงวันสอบไล่และวันสอบซ่อม ม.ร.30 ให้อัตโนมัติ พร้อมแจ้งเตือนเวลาชน ใส่เลขห้องสอบจาก e-Service และเปิดดูตำแหน่งตึกสอบบนแผนที่ ม.รามฯ ได้ทันทีค่ะ",
        en: "Auto-fills official MR30 final & retake exam dates with clash warnings, room/seat storage, and an interactive RU Campus Map for every building.",
      },
    },
    {
      id: "fr-grades",
      screen: "planner",
      target: "planner-grades-tab,nav-degree",
      pose: "talk",
      motion: "explain",
      title: { th: "9/10 · เกรด & คำนวณ GPA เป้าหมาย (Grades)", en: "9/10 · Grades & Target GPA" },
      body: {
        th: "บันทึกเกรดของวิชาที่สอบผ่านเพื่อดู GPA สะสม และใช้โหมด「ลองคำนวณ ถ้าได้เกรด...」คำนวณย้อนกลับว่าต้องทำเกรดอีกเท่าไหร่ให้ถึงเป้าหรือเกียรตินิยมค่ะ",
        en: "Log earned grades for live GPA, and use What-If + Target GPA to calculate the exact average grade needed for your goal or honours.",
      },
    },
    {
      id: "fr-costs",
      screen: "costs",
      target: "costs-root,nav-degree",
      pose: "talk",
      motion: "explain",
      title: { th: "10/10 · ค่าใช้จ่าย (Costs)", en: "10/10 · Costs" },
      body: {
        th: "ประมาณการค่าหน่วยกิต ค่าบำรุง และค่าธรรมเนียมสอบของเทอมนี้และตลอดหลักสูตร ม.รามฯ ตามแผนที่พี่ตั้งไว้ ช่วยวางแผนงบเรียนได้ล่วงหน้าค่ะ",
        en: "Estimates RU per-credit tuition, maintenance, and exam fees for this term and all remaining terms through graduation.",
      },
    },
    {
      id: "fr-help-finish",
      target: "help-tour-btn",
      pose: "excited",
      motion: "celebrate",
      pupRest: "hop",
      title: { th: "ครบทั้ง 10 ฟีเจอร์แล้วค่ะ! กด「?」สอนทีละขั้นได้ตลอด", en: "All 10 areas covered! Tap \"?\" anytime" },
      body: {
        th: "อยากให้น้องเทอมกับเจ้าตูบพาเดินสอนแบบจับมือทำละเอียดๆ ในบทไหน เลือกด้านล่างได้เลย หรือกดปุ่ม「?」ด้านบนนี้ได้จากทุกหน้าตลอดเวลาค่ะ สู้สู้✌🏻💖",
        en: "Pick any step-by-step Trail Guide chapter below to try it live, or tap \"?\" at the top of any screen anytime. Wishing you an awesome term!",
      },
      guideMenu: CHAPTER_ORDER,
    },
  ];
}

/**
 * Per-screen brief overview (opened from the top-bar "?" help icon).
 * Every screen overview lists all 6 Trail Guide chapters in strict 1→6 order (highlighting the
 * chapter matching the current screen) + a 1-tap button to run the Full Overview Tour.
 */
export function getScreenOverview(tab: TourTab): TourStep[] {
  switch (tab) {
    case "today":
      return [
        {
          id: "ov-today-1",
          target: "today-calendar,today-classes-card,screen-root",
          pose: "wave",
          motion: "explain",
          title: { th: "หน้า「วันนี้」— ศูนย์รวมการเรียนประจำวัน", en: "Today — Your Daily Study Hub" },
          body: {
            th: "สลับปฏิทินดูวัน · สัปดาห์ · เดือน ติดตามคาบเรียนวันนี้ กด「เตรียมเข้าเรียน」เพื่อเปิดสรุป-โน้ต-บัตรคำของวิชานั้น ดูงานอ่านตามแผน และเพิ่มงานด่วนทั้งหมดในหน้านี้เลยค่ะ",
            en: "Toggle Day/Week/Month calendar, track today's classes, open Class Prep for instant notes/flashcards/summaries, check daily study tasks, and quick-add to-dos.",
          },
        },
        {
          id: "ov-today-2",
          pose: "point",
          motion: "explain",
          pupRest: "curious",
          title: { th: "เลือกบทสอนทีละขั้น (คู่มือเดินเทอม)", en: "Pick a step-by-step Trail Guide chapter" },
          body: {
            th: "เลือกบทด้านล่างเพื่อให้น้องเทอมกับเจ้าตูบพาเดินสอนละเอียดทีละขั้น (ลองกดใช้งานจริงไปพร้อมกันได้ตลอด!) หรือกดชมภาพรวมแอปทั้งหมดด้านล่างค่ะ",
            en: "Choose any chapter below for live step-by-step coaching from start to end of term, or launch the full 10-feature overview tour!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "daily-classes",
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
            th: "รวมวันสำคัญของ ม.รามฯ (ลงทะเบียน / สอบซ่อม / e-Testing) ที่ซิงก์ให้อัตโนมัติ พร้อมปุ่ม `+ เพิ่ม` เพื่อตั้งเตือนงานส่วนตัวและเปิดแจ้งเตือนเด้งบนเครื่องค่ะ",
            en: "Auto-syncs official RU deadlines (registration, retakes, e-Testing) plus + Add for custom reminders and device alerts.",
          },
        },
        {
          id: "ov-rem-2",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกบทสอนทีละขั้น", en: "Pick a step-by-step chapter" },
          body: {
            th: "เลือกบทคู่มือด้านล่างให้น้องเทอมพาทำทีละขั้น หรือดูภาพรวมทั้งแอปได้เลยค่ะ",
            en: "Choose a Trail Guide chapter below, or run the full overview tour!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "exam-week",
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
            th: "ตั้งชั่วโมงว่างวันธรรมดา/เสาร์-อาทิตย์ และวันหยุดที่ไม่อ่าน ระบบจะแบ่งบทอ่านและคลิปบรรยายทุกวิชาให้ทันวันสอบ แล้วส่งไปโชว์ที่หน้า「วันนี้」ทุกเช้าค่ะ",
            en: "Set your daily study hours & days off — Termtrail balances chapters and lecture videos up to each exam date and feeds daily tasks to Today.",
          },
        },
        {
          id: "ov-sp-2",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกบทสอนทีละขั้น", en: "Pick a step-by-step chapter" },
          body: {
            th: "เลือกบทด้านล่างให้น้องเทอมกับเจ้าตูบพาทำทีละขั้นได้เลยค่ะ!",
            en: "Pick a chapter below for live step-by-step coaching!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "study-summaries",
          showFullTourButton: true,
        },
      ];

    case "timetable":
      return [
        {
          id: "ov-tt-1",
          target: "trail-courses-btn,screen-root",
          pose: "point",
          motion: "explain",
          title: { th: "หน้า「ตารางเรียน」", en: "Timetable screen" },
          body: {
            th: "ดูตารางเรียนรายสัปดาห์พร้อมห้องเรียน (แตะชื่อตึกเปิดแผนที่ได้ แตะคาบเปิดเตรียมเข้าเรียนได้) และเพิ่มเวลางาน/ธุระส่วนตัวลงในตารางได้ด้วยค่ะ",
            en: "Weekly class grid with clickable room map links and Class Prep sheets — plus you can add personal busy blocks.",
          },
        },
        {
          id: "ov-tt-2",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกบทสอนทีละขั้น", en: "Pick a step-by-step chapter" },
          body: {
            th: "เลือกบทคู่มือด้านล่างให้น้องเทอมพาทำทีละขั้นได้เลยค่ะ",
            en: "Choose a Trail Guide chapter below to try it live!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "daily-classes",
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
          title: { th: "หน้า「ตารางสอบ & สอบซ่อม」", en: "Exams & Retakes" },
          body: {
            th: "แสดงวัน-เวลาสอบ ม.ร.30 ของทุกวิชาพร้อมแจ้งเตือนเวลาชน ใส่เลขตึก/ห้องสอบจาก e-Service ได้ และด้านล่างมีส่วน「สอบซ่อม」ที่ดึงวันสอบซ่อมทางการให้อัตโนมัติค่ะ",
            en: "Shows official MR30 exam dates, clash alerts, and room/seat fields — plus an auto-filled Retake Exams section below.",
          },
        },
        {
          id: "ov-ex-2",
          target: "exams-retake-section,exams-list",
          pose: "talk",
          motion: "explain",
          pupRest: "curious",
          title: { th: "เลือกบทสอนทีละขั้น", en: "Pick a step-by-step chapter" },
          body: {
            th: "เลือกบทคู่มือด้านล่างเพื่อดูขั้นตอนละเอียด หรือชมภาพรวมทั้งแอปได้เลยค่ะ!",
            en: "Pick a Trail Guide chapter below, or run the full overview tour!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "exam-week",
          showFullTourButton: true,
        },
      ];

    case "map":
      return [
        {
          id: "ov-map-1",
          target: "map-root,screen-root",
          pose: "point",
          motion: "explain",
          pupRest: "curious",
          title: { th: "หน้า「แผนที่ตึกเรียน」", en: "Campus Map" },
          body: {
            th: "แตะชื่อตึกจากวิชาที่ลงทะเบียนหรือแตะบนแผนที่เพื่อดูตำแหน่งตึกเรียน/ตึกสอบ ม.รามฯ และเปิดเส้นทางเดินได้ทันทีค่ะ เลือกบทสอนด้านล่างได้เลย!",
            en: "Tap your registered class buildings or any hall on the map to locate lecture rooms and exam venues. Pick a chapter below for more!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "exam-week",
          showFullTourButton: true,
        },
      ];

    case "library":
      return [
        {
          id: "ov-lib-1",
          target: "library-lectures-tab,screen-root",
          pose: "point",
          motion: "explain",
          title: { th: "1. สรุปคำบรรยาย AI & ปากกาจดทับสรุป (Annotations)", en: "1. AI Lecture Summaries & Pen/Note Annotations" },
          body: {
            th: "แตะชื่อวิชาแล้วกดปุ่มสีม่วง「โน้ต」เพื่ออ่านสรุปคำบรรยาย AI ได้ทันที (ไม่ต้องล็อกอิน ม.รามฯ!) สลับดูคำบรรยายเต็มพร้อมข้ามเวลา และเปิดโหมดปากกาเขียนลายมือหรือแปะโน้ตลงบนประโยคสำคัญได้เลยค่ะ 🖍️",
            en: "Expand a course and tap purple Notes to read AI lecture summaries in-app (no RU login!), jump between Summary & Transcript timestamps, and attach pen handwriting or inline passage notes!",
          },
        },
        {
          id: "ov-lib-2",
          target: "library-upload-btn,library-docs-tab",
          pose: "point",
          motion: "explain",
          title: { th: "2. สรุปเอกสาร ม.รามฯ & อัปโหลดชีท PDF ของตัวเอง", en: "2. Official Study Notes & Upload Your Own PDFs" },
          body: {
            th: "เลื่อนลงมามีทั้ง「สรุปจากเอกสารการเรียน」และ「คลังเอกสาร」ที่กด `+ อัปโหลด` ไฟล์ PDF/สไลด์/รูปถ่ายชีทของตัวเอง เพื่อดึงข้อความไปทำโน้ต บัตรคำ และข้อสอบปรนัยต่อได้ทันทีค่ะ 📚",
            en: "Below you'll find RU document study notes plus your Documents library — tap + Upload to add your own PDFs, slides, or sheet photos and extract text straight into Notes, Flashcards & Quizzes!",
          },
        },
        {
          id: "ov-lib-3",
          pose: "talk",
          motion: "explain",
          pupRest: "curious",
          title: { th: "เลือกบทสอนทีละขั้น (แนะนำบทที่ 3!)", en: "Pick a step-by-step chapter (try Ch. 3!)" },
          body: {
            th: "เลือกบทที่ 3 เพื่อให้น้องเทอมกับเจ้าตูบพาเดินดูทุกฟีเจอร์ในหมวดเนื้อหาและแผนอ่านแบบละเอียด 10 ขั้นตอนได้เลยค่ะ!",
            en: "Pick Chapter 3 for a full 10-step live walkthrough of summaries, annotations, uploads, notes & study plan!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "study-summaries",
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
          title: { th: "หน้า「โน้ต」— จดได้ 4 แบบ + สรุป AI", en: "Notes — 4 Capture Modes + AI Summaries" },
          body: {
            th: "กด `+ เพิ่ม` เพื่อจดโน้ตได้ทั้งพิมพ์ เขียนด้วยปากกา ถ่ายรูปกระดาน/หนังสือ (ดึงข้อความอัตโนมัติ) หรืออัดเสียงพูด แล้วกดให้ AI ช่วยสรุปคำศัพท์ สร้าง Mind Map สรุปทั้งวิชา และส่งออก PDF ได้เลยค่ะ",
            en: "Tap + Add to type, handwrite, snap board/book photos (auto OCR), or dictate — then generate AI key terms, mind maps, full course summaries & PDF exports.",
          },
        },
        {
          id: "ov-notes-2",
          target: "notes-search,screen-root",
          pose: "talk",
          pupRest: "curious",
          title: { th: "ค้นหาข้ามทุกโน้ต & ไฮไลต์ · เลือกบทสอนทีละขั้น", en: "Search notes + annotations · Pick a chapter" },
          body: {
            th: "ช่องค้นหาด้านบนหาเจอทั้งโน้ตส่วนตัวและโน้ตที่แปะไว้บนสรุปคำบรรยายเลยค่ะ! เลือกบทที่ 3 ด้านล่างเพื่อดูขั้นตอนการใช้งานครบทั้งหมดได้เลย",
            en: "The search bar finds both your personal notes AND lecture annotations! Pick Chapter 3 below for the full deep dive.",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "study-summaries",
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
            th: "ฝึกทำข้อสอบปรนัย 25 ข้อจากคำบรรยายแต่ละครั้งใน「จากคำบรรยาย」หรือสร้างข้อสอบเองจากโน้ต/PDF (เลือกปรนัย/ผสม/อัตนัยได้) ใน「จากโน้ตและเอกสาร」ค่ะ",
            en: "Practice 25-MCQ lecture banks under \"From lectures\", or generate MCQ/Mixed/Short-answer quizzes from your notes & PDFs.",
          },
        },
        {
          id: "ov-quiz-2",
          target: "quiz-notes-tab,quiz-root",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกบทสอนทีละขั้น", en: "Pick a step-by-step chapter" },
          body: {
            th: "เลือกบทที่ 4 เพื่อดูขั้นตอนฝึกทำบัตรคำ ข้อสอบ และข้อสอบเก่าแบบครบสูตรได้เลยค่ะ!",
            en: "Pick Chapter 4 to walk through flashcards, quizzes, mocks & progress!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "practice-exams",
          showFullTourButton: true,
        },
      ];

    case "review":
    case "mock":
    case "stats":
      return [
        {
          id: `ov-${tab}-1`,
          target: tab === "review" ? "review-root,screen-root" : tab === "mock" ? "mock-root,screen-root" : "progress-root,screen-root",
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
                ? "ทบทวนคำศัพท์และข้อที่เคยทำผิดด้วยระบบเว้นระยะ (Spaced Repetition) ช่วยให้จำแม่นก่อนวันสอบค่ะ เลือกบทสอนด้านล่างได้เลย!"
                : tab === "mock"
                  ? "ซ้อมจับเวลาทำข้อสอบเก่าเสมือนจริง ดูกราฟแนวโน้มคะแนน และตั้งเกณฑ์ตัดเกรดแต่ละวิชาได้ค่ะ เลือกบทสอนด้านล่างได้เลย!"
                  : "สรุปสถิติบัตรคำและคะแนนฝึกทำแยกตามวิชา เพื่อโฟกัสทวนจุดที่ยังอ่อนก่อนสอบค่ะ เลือกบทสอนด้านล่างได้เลย!",
            en:
              tab === "review"
                ? "Spaced-repetition flashcards built from notes & missed quiz items so key concepts stick. Pick a chapter below!"
                : tab === "mock"
                  ? "Full timed mock exams with score trends and custom grade cutoffs. Pick a chapter below!"
                  : "Track flashcard retention and course-by-course quiz accuracy to focus revision. Pick a chapter below!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "practice-exams",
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
          title: { th: "หน้า「เส้นทาง」— แผนที่สู่การเรียนจบ", en: "Trail — Your Graduation Roadmap" },
          body: {
            th: "ด้านบนแสดงความคืบหน้าหน่วยกิตทุกหมวดตามหลักสูตร ม.รามฯ พร้อมปุ่มกรอกวิชาที่ผ่าน/เทียบโอน และด้านล่างจัดแผนรายเทอมให้จนจบการศึกษาค่ะ",
            en: "Tracks RU degree credits across every category with quick past-course & transfer controls above, and maps out every remaining term below.",
          },
        },
        {
          id: "ov-trail-2",
          target: "trail-passed-card,trail-setup-panel",
          pose: "point",
          motion: "explain",
          pupRest: "curious",
          title: { th: "เลือกบทสอนทีละขั้น", en: "Pick a step-by-step chapter" },
          body: {
            th: "เลือกบทที่ 1 (เริ่มต้นเทอม) หรือบทที่ 6 (จบเทอม เก็บหน่วยกิต) เพื่อให้น้องเทอมกับเจ้าตูบพาทำทีละปุ่มได้เลยค่ะ!",
            en: "Pick Chapter 1 (Start of Term) or Chapter 6 (End of Term) for live step-by-step guidance!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "start-term",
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
          title: { th: "หน้า「เกรด & คำนวณ GPA เป้าหมาย」", en: "Grades & Target GPA" },
          body: {
            th: "ใส่เกรดของวิชาที่สอบผ่านเพื่อดู GPA สะสม และสลับไปแท็บ「ลองคำนวณ ถ้าได้เกรด...」เพื่อคำนวณย้อนกลับว่าต้องทำเกรดอีกเท่าไหร่ให้ถึงเป้าหรือเกียรตินิยมค่ะ",
            en: "Log earned grades for live GPA, and switch to What-If to calculate what average grade you need for your target GPA or honours.",
          },
        },
        {
          id: "ov-plan-2",
          target: "planner-whatif-tab,planner-root",
          pose: "talk",
          pupRest: "curious",
          title: { th: "เลือกบทสอนทีละขั้น", en: "Pick a step-by-step chapter" },
          body: {
            th: "เลือกบทที่ 6 เพื่อลองใส่เกรดและใช้เครื่องคำนวณ GPA เป้าหมายทีละขั้นได้เลยค่ะ!",
            en: "Pick Chapter 6 to walk through grades, Target GPA & tuition costs live!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "end-term",
          showFullTourButton: true,
        },
      ];

    case "costs":
      return [
        {
          id: "ov-costs-1",
          target: "costs-root,screen-root",
          pose: "talk",
          motion: "explain",
          pupRest: "curious",
          title: { th: "หน้า「ค่าใช้จ่าย」", en: "Costs screen" },
          body: {
            th: "ประมาณการค่าหน่วยกิต ค่าบำรุง และค่าธรรมเนียมสอบ ม.รามฯ ของเทอมนี้และตลอดหลักสูตรตามแผนเรียนของพี่ค่ะ เลือกบทสอนด้านล่างหรือชมภาพรวมทั้งแอปได้เลย!",
            en: "Estimates RU per-credit tuition, maintenance, and exam fees for this term and through graduation. Pick a chapter below!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "end-term",
          showFullTourButton: true,
        },
      ];

    case "settings":
    default:
      return [
        {
          id: "ov-set-1",
          target: "settings-programme,screen-root",
          pose: "talk",
          motion: "explain",
          pupRest: "curious",
          title: { th: "หน้า「ตั้งค่า」", en: "Settings screen" },
          body: {
            th: "ปรับส่วนกลาง/ภูมิภาค คณะ สาขา ปีที่เข้าศึกษา เปลี่ยนภาษา ธีมสี ขนาดตัวอักษร เชื่อม Google Calendar / Apple Calendar (ส่งตารางเรียน-สอบออก หรือดึงเวลาไม่ว่างเข้ามา) และตั้งค่า AI ได้ที่นี่เลยค่ะ!",
            en: "Update campus, faculty, major, entry year, language, theme, font size, 2-way Google/Apple Calendar sync, and AI settings here!",
          },
          guideMenu: CHAPTER_ORDER,
          recommendedGuideId: "start-term",
          showFullTourButton: true,
        },
      ];
  }
}
