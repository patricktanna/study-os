import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

afterEach(() => vi.unstubAllGlobals());

describe("StudyPlan courses & chapters discoverability", () => {
  it("renders CoursesChaptersHeading with an unobtrusive InfoTip in Thai and English", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { CoursesChaptersHeading } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CoursesChaptersHeading)));
    expect(htmlTh).toContain("วิชาและบท");
    expect(htmlTh).toContain("วิธีดูจำนวนบทของแต่ละวิชา");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CoursesChaptersHeading)));
    expect(htmlEn).toContain("Courses &amp; chapters");
    expect(htmlEn).toContain("Where to find chapter counts");
  });

  it("renders CoursesChaptersHeading inline hint when showHint is true in Thai and English", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { CoursesChaptersHeading, shouldShowChaptersHint } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CoursesChaptersHeading, { showHint: true, onDismissHint: () => {} })));
    expect(htmlTh).toContain("ใส่จำนวนบทของตำราแล้วกด");
    expect(htmlTh).toContain("จาก ม.ร.");
    expect(htmlTh).toContain("ซ่อนคำแนะนำ");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CoursesChaptersHeading, { showHint: true, onDismissHint: () => {} })));
    expect(htmlEn).toContain("Enter textbook chapters");
    expect(htmlEn).toContain("Use RU On Demand");
    expect(htmlEn).toContain("Dismiss hint");

    expect(shouldShowChaptersHint([{ chapters: [], lecture_count: 0 }], false, false)).toBe(true);
    expect(shouldShowChaptersHint([{ chapters: [{ id: 1, name: "Ch 1", page_count: 10, mastery: 0 }], lecture_count: 0 }], false, false)).toBe(false);
    expect(shouldShowChaptersHint([{ chapters: [], lecture_count: 12 }], false, false)).toBe(false);
    expect(shouldShowChaptersHint([{ chapters: [], lecture_count: 0 }, { chapters: [], lecture_count: 8 }], true, false)).toBe(false);
    expect(shouldShowChaptersHint([{ chapters: [], lecture_count: 0 }], false, true)).toBe(false);
  });

  it("renders LectureTapesLabel with an unobtrusive InfoTip in Thai and English", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { LectureTapesLabel } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(LectureTapesLabel, { htmlFor: "lectures-LAW1101", showInfoTip: true })));
    expect(htmlTh).toContain("ฟังเทปบรรยายย้อนหลัง");
    expect(htmlTh).toContain("ช่อง &quot;เทป&quot; คืออะไร และต้องกรอกเท่าไหร่");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(LectureTapesLabel, { htmlFor: "lectures-LAW1101", showInfoTip: true })));
    expect(htmlEn).toContain("Recorded lectures");
    expect(htmlEn).toContain("What &quot;tapes&quot; means and what to enter");
  });

  it("keeps Thai and English i18n parity for chapter info tip, inline hint, placeholder, and tape info tip keys", () => {
    const src = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of [
      "sp.chaptersInfoAria",
      "sp.chaptersInfoBody",
      "sp.chaptersInlineHint",
      "sp.chaptersPlaceholder",
      "sp.lectureTapesInfoAria",
      "sp.lectureTapesInfoBody",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches).toHaveLength(2);
    }
    const studyPlanSrc = readFileSync(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url), "utf8");
    expect(studyPlanSrc).toContain('placeholder={t("sp.chaptersPlaceholder")}');
  });

  it("renders WorkdayHoursLabel with an unobtrusive InfoTip and clear Thai/English copy", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { WorkdayHoursLabel } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(WorkdayHoursLabel, { htmlFor: "sp-workday" })));
    expect(htmlTh).toContain('for="sp-workday"');
    expect(htmlTh).toContain("วันที่ยุ่ง 6+ ชม. (ชม./วัน)");
    expect(htmlTh).toContain("ช่อง &quot;วันที่ยุ่ง 6+ ชม.&quot; คืออะไร");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(WorkdayHoursLabel, { htmlFor: "sp-workday" })));
    expect(htmlEn).toContain('for="sp-workday"');
    expect(htmlEn).toContain("Busy days 6+ hrs (hrs/day)");
    expect(htmlEn).toContain("What &quot;Busy days 6+ hrs&quot; means");

    const i18nSrc = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of ["sp.workdayHours", "sp.workdayHint", "sp.workdayInfoAria", "sp.workdayInfoBody"]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
    expect(i18nSrc).toContain("วันนี้ → ปฏิทิน");
    expect(i18nSrc).toContain("Today → Calendar");
  });

  it("renders a retake badge on CourseStatusCard only when exam_kind is retake", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { CourseStatusCard } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    const baseStatus = {
      course_code: "LAW1101",
      name_th: "หลักกฎหมายมหาชน",
      name_en: "Principle of Public Law",
      exam_date: "2027-01-24",
      days_left: 43,
      total_tasks: 7,
      done_tasks: 0,
      total_minutes: 400,
      done_minutes: 0,
      overdue_tasks: 0,
      status: "on_track" as const,
      extra_hours_needed: 0,
    };

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const retakeTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CourseStatusCard, { status: { ...baseStatus, exam_kind: "retake" } })));
    expect(retakeTh).toContain("สอบซ่อม");
    expect(retakeTh).toContain("อีก 43 วัน");

    const finalTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CourseStatusCard, { status: { ...baseStatus, exam_kind: "final" } })));
    expect(finalTh).not.toContain("สอบซ่อม");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const retakeEn = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CourseStatusCard, { status: { ...baseStatus, exam_kind: "retake" } })));
    expect(retakeEn).toContain("Retake exam");
    expect(retakeEn).toContain("43 days left");
  });

  it("estimateStudyPace reacts immediately to hours/day, study days, and pending chapters with TH/EN i18n parity", async () => {
    const { estimateStudyPace } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);
    const courses = [
      { course_code: "RAM1131", exam_date: "2027-03-09", chapters: [], lecture_count: 10 },
      { course_code: "ACC1103", exam_date: "2027-03-14", chapters: [], lecture_count: 12 },
    ];
    const baseOpts = {
      todayISO: "2026-12-13",
      studyDays: [1, 2, 3, 4, 5],
      weekdayHours: 2,
      weekendHours: 2,
      splitWeekend: false,
      readingSpeed: 10,
      lectureMinutes: 60,
    };

    const at2h = estimateStudyPace(courses, baseOpts);
    const at4h = estimateStudyPace(courses, { ...baseOpts, weekdayHours: 4, weekendHours: 4 });
    const at2Days = estimateStudyPace(courses, { ...baseOpts, studyDays: [6, 7] });
    const tightSchedule = estimateStudyPace(courses, {
      ...baseOpts,
      studyDays: [6],
      weekdayHours: 1,
      weekendHours: 1,
      pendingChapters: { ACC1103: "10" },
    });

    expect(at2h.status).toBe("on_track");
    expect(at2h.totalLectures).toBe(22);
    expect(at2h.totalChapters).toBe(0);
    // Raising daily hours visibly lowers usagePct and finishes earlier
    expect(at4h.usagePct).toBeLessThan(at2h.usagePct);
    expect(at4h.finishDaysBeforeLastExam).toBeGreaterThan(at2h.finishDaysBeforeLastExam);
    // Dropping study days visibly increases avgHoursPerStudyDay and usagePct
    expect(at2Days.avgHoursPerStudyDay).toBeGreaterThan(at2h.avgHoursPerStudyDay);
    expect(at2Days.usagePct).toBeGreaterThan(at2h.usagePct);
    // Under-budgeted schedule flags "over" with concrete shortfall & extra hrs/day
    expect(tightSchedule.status).toBe("over");
    expect(tightSchedule.totalChapters).toBe(10);
    expect(tightSchedule.shortHours).toBeGreaterThan(0);
    expect(tightSchedule.extraHoursPerDay).toBeGreaterThan(0);

    const i18nSrc = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of [
      "sp.paceOnTrack",
      "sp.paceTight",
      "sp.paceOver",
      "sp.paceEmpty",
      "sp.paceWorkLectures",
      "sp.paceWorkChapters",
      "sp.paceWorkBoth",
      "sp.paceLoad",
      "sp.paceFinishEarly",
      "sp.paceNeedMore",
    ]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });

  it("renders PlanScopeSwitcher, grouped PlanView statuses, and retake TaskRow badge with Thai/English i18n parity", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { PlanScopeSwitcher, PlanView, TaskRow } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    const sampleData = {
      plan: { id: 1, generated_at: "2026-12-13", feasibility: "ok" as const, warnings: [], stale: false, plan_scope: "all" as const },
      today: "2026-12-13",
      has_retake: true,
      has_regular: true,
      plan_scope: "all" as const,
      statuses: [
        {
          course_code: "LAW2101", name_th: "กฎหมายแพ่งและพาณิชย์ว่าด้วยทรัพย์สิน", name_en: null,
          exam_date: "2027-01-22", exam_kind: "retake" as const, days_left: 40,
          total_tasks: 16, done_tasks: 0, total_minutes: 960, done_minutes: 0, overdue_tasks: 0,
          status: "on_track" as const, extra_hours_needed: 0,
        },
        {
          course_code: "LAW2111", name_th: "กฎหมายอาญา 1", name_en: null,
          exam_date: "2027-03-10", exam_kind: "final" as const, days_left: 87,
          total_tasks: 4, done_tasks: 0, total_minutes: 240, done_minutes: 0, overdue_tasks: 0,
          status: "on_track" as const, extra_hours_needed: 0,
        },
      ],
      tasks: [
        {
          id: 10, plan_id: 1, course_code: "LAW2101", course_name: "กฎหมายทรัพย์สิน",
          exam_kind: "retake" as const, date: "2026-12-13", task_type: "watch" as const,
          chapter_id: null, chapter_name: null, lecture_no: 1,
          description: "ฟังเทป LAW2101 ครั้งที่ 1/16 (60 นาที)", page_start: null, page_end: null,
          minutes: 60, sort_order: 0, done: 0, done_at: null,
        },
        {
          id: 11, plan_id: 1, course_code: "LAW2111", course_name: "กฎหมายอาญา 1",
          exam_kind: "final" as const, date: "2026-12-13", task_type: "watch" as const,
          chapter_id: null, chapter_name: null, lecture_no: 1,
          description: "ฟังเทป LAW2111 ครั้งที่ 1/4 (60 นาที)", page_start: null, page_end: null,
          minutes: 60, sort_order: 1, done: 0, done_at: null,
        },
      ],
    };

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlPlanTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(PlanView, { data: sampleData, onRefresh: () => {} })));
    expect(htmlPlanTh).toContain("data-plan-scope-switcher");
    expect(htmlPlanTh).toContain("ทั้งหมด");
    expect(htmlPlanTh).toContain("เฉพาะสอบซ่อม");
    expect(htmlPlanTh).toContain("เฉพาะเทอมนี้");
    expect(htmlPlanTh).toContain('data-status-group="retake"');
    expect(htmlPlanTh).toContain("วิชาสอบซ่อม (1)");
    expect(htmlPlanTh).toContain('data-status-group="regular"');
    expect(htmlPlanTh).toContain("วิชาเทอมนี้ (1)");

    const htmlRetakeRowTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(TaskRow, { task: sampleData.tasks[0], onToggle: () => {} })));
    expect(htmlRetakeRowTh).toContain("สอบซ่อม");
    const htmlRegularRowTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(TaskRow, { task: sampleData.tasks[1], onToggle: () => {} })));
    expect(htmlRegularRowTh).not.toContain("สอบซ่อม");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlSwitcherEn = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(PlanScopeSwitcher, { value: "retake", onChange: () => {} })));
    expect(htmlSwitcherEn).toContain("Plan for");
    expect(htmlSwitcherEn).toContain("Retakes only");
    expect(htmlSwitcherEn).toContain("This term only");

    const i18nSrc = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of [
      "sp.scopeLabel",
      "sp.scopeAll",
      "sp.scopeRetake",
      "sp.scopeRegular",
      "sp.scopeGroupRetake",
      "sp.scopeGroupRegular",
      "sp.scopeExcluded",
    ]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });
});
