import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

function makeTask(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    plan_id: 1,
    course_code: "LAW2112",
    course_name: "กฎหมายอาญา 2",
    exam_kind: "final" as const,
    date: "2026-12-23",
    task_type: "watch" as const,
    chapter_id: null,
    chapter_name: null,
    lecture_no: id,
    description: `ฟังเทป LAW2112 ครั้งที่ ${id}/22 (60 นาที)`,
    page_start: null,
    page_end: null,
    minutes: 60,
    sort_order: id,
    done: 0,
    done_at: null,
    ...overrides,
  };
}

function makeStatus(overrides: Record<string, unknown> = {}) {
  return {
    course_code: "LAW2112",
    name_th: "กฎหมายอาญา 2",
    name_en: null,
    exam_date: "2027-02-01",
    exam_kind: "final" as const,
    days_left: 40,
    total_tasks: 22,
    done_tasks: 1,
    total_minutes: 1320,
    done_minutes: 60,
    overdue_tasks: 0,
    status: "on_track" as const,
    extra_hours_needed: 0,
    ...overrides,
  };
}

describe("StudyPlan live CourseStatusCard metrics on task toggle", () => {
  it("recomputes done_tasks, total_tasks, done_minutes, overdue_tasks, and status from local tasks", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { deriveCourseStatuses } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    const today = "2026-12-23";
    const initialTasks = Array.from({ length: 22 }, (_, idx) =>
      makeTask(idx + 1, { done: idx === 0 ? 1 : 0 }),
    );
    const staleServerStatuses = [makeStatus()];

    // Simulate toggling 3 more lecture tasks to done locally without re-fetching GET /api/studyplan
    const afterTicking3 = initialTasks.map((t) => (t.id <= 4 ? { ...t, done: 1 } : t));
    const [updated] = deriveCourseStatuses(staleServerStatuses, afterTicking3, today);
    expect(updated.total_tasks).toBe(22);
    expect(updated.done_tasks).toBe(4);
    expect(updated.total_minutes).toBe(1320);
    expect(updated.done_minutes).toBe(240);
    expect(updated.overdue_tasks).toBe(0);
    expect(updated.status).toBe("on_track");

    // Simulate unticking back down
    const afterUnticking = afterTicking3.map((t) => (t.id === 4 ? { ...t, done: 0 } : t));
    const [unticked] = deriveCourseStatuses(staleServerStatuses, afterUnticking, today);
    expect(unticked.done_tasks).toBe(3);
    expect(unticked.done_minutes).toBe(180);
  });

  it("updates behind/critical status and extra_hours_needed when overdue or near-exam tasks are ticked", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { deriveCourseStatuses } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    const today = "2026-12-23";
    // 8 overdue tasks (180 min each), exam in 5 days -> critical (>7 overdue)
    const tasks = Array.from({ length: 10 }, (_, idx) =>
      makeTask(idx + 1, {
        date: idx < 8 ? "2026-12-20" : "2026-12-24",
        minutes: 180,
        done: 0,
      }),
    );
    const serverStatus = makeStatus({
      days_left: 5,
      total_tasks: 10,
      done_tasks: 0,
      total_minutes: 1800,
      done_minutes: 0,
      overdue_tasks: 8,
      status: "critical",
      extra_hours_needed: 4,
    });

    // Tick 4 overdue tasks -> 4 overdue left, 4/10 done (40% >= 30%) -> transitions from critical to behind
    const ticked4 = tasks.map((t) => (t.id <= 4 ? { ...t, done: 1 } : t));
    const [behindStatus] = deriveCourseStatuses([serverStatus], ticked4, today);
    expect(behindStatus.overdue_tasks).toBe(4);
    expect(behindStatus.done_tasks).toBe(4);
    expect(behindStatus.status).toBe("behind");
    expect(behindStatus.extra_hours_needed).toBe(1.6);

    // Tick 1 more overdue task -> 3 overdue left -> transitions to on_track
    const ticked5 = ticked4.map((t) => (t.id === 5 ? { ...t, done: 1 } : t));
    const [onTrackStatus] = deriveCourseStatuses([serverStatus], ticked5, today);
    expect(onTrackStatus.overdue_tasks).toBe(3);
    expect(onTrackStatus.done_tasks).toBe(5);
    expect(onTrackStatus.status).toBe("on_track");
    expect(onTrackStatus.extra_hours_needed).toBe(0);
  });

  it("preserves status unchanged when tasks list has no entries for that course", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { deriveCourseStatuses } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    const status = makeStatus({ course_code: "RAM1111", done_tasks: 2, total_tasks: 5 });
    const [out] = deriveCourseStatuses([status], [makeTask(1, { course_code: "LAW2112", done: 1 })], "2026-12-23");
    expect(out).toEqual(status);
  });

  it("renders updated CourseStatusCard counts and progress bar inside PlanView and wires deriveCourseStatuses", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { PlanView } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    const tasks = Array.from({ length: 22 }, (_, idx) =>
      makeTask(idx + 1, { done: idx < 4 ? 1 : 0 }),
    );
    const planData = {
      plan: { id: 1, generated_at: "2026-12-20", feasibility: "ok" as const, warnings: [], stale: false, plan_scope: "all" as const },
      today: "2026-12-23",
      // Deliberately pass stale 1/22 in data.statuses while tasks has 4/22 done
      statuses: [makeStatus({ done_tasks: 1, total_tasks: 22 })],
      tasks,
    };

    const html = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(PlanView, { data: planData, onRefresh: () => {} })));
    expect(html).toContain("4/22 งานเสร็จ");
    expect(html).toContain("width:18%");
    expect(html).not.toContain("1/22 งานเสร็จ");

    const src = read("client/src/screens/StudyPlan.tsx");
    expect(src).toContain("deriveCourseStatuses(data.statuses ?? [], tasks, data.today)");
  });
});
