import { describe, expect, it } from "vitest";
import {
  buildExistingUserAnnouncement,
  buildFirstRunSteps,
  CHAPTER_ORDER,
  getScreenOverview,
  GUIDES,
  pickText,
  tourAnnouncedKey,
  tourSeenKey,
  type GuideId,
  type TourTab,
} from "../../client/src/tourScripts.js";

const ALL_TABS: TourTab[] = [
  "today",
  "reminders",
  "studyplan",
  "timetable",
  "exams",
  "map",
  "library",
  "notes",
  "quiz",
  "review",
  "mock",
  "stats",
  "trail",
  "planner",
  "costs",
  "settings",
];

describe("tourScripts", () => {
  it("provides a valid bilingual screen overview ending in all 6 Trail Guide chapters + full overview option", () => {
    for (const tab of ALL_TABS) {
      const steps = getScreenOverview(tab);
      expect(steps.length, `overview for ${tab}`).toBeGreaterThanOrEqual(1);
      for (const s of steps) {
        expect(pickText(s.title, "th").trim().length).toBeGreaterThan(0);
        expect(pickText(s.title, "en").trim().length).toBeGreaterThan(0);
        expect(pickText(s.body, "th").trim().length).toBeGreaterThan(0);
        expect(pickText(s.body, "en").trim().length).toBeGreaterThan(0);
      }
      const last = steps[steps.length - 1];
      expect(last.showFullTourButton, `full tour button on ${tab}`).toBe(true);
      expect(last.guideMenu?.length ?? 0, `guideMenu count on ${tab}`).toBe(CHAPTER_ORDER.length);
      for (const gid of last.guideMenu ?? []) {
        expect(GUIDES[gid], `guide ${gid} referenced by ${tab}`).toBeDefined();
      }
    }
  });

  it("covers all 10 high-level feature areas in the Full Overview Tour", () => {
    const steps = buildFirstRunSteps();
    // Welcome + 10 core feature areas + final "?" help icon = 12 bubbles
    expect(steps.length).toBe(12);
    const ids = new Set(steps.map((s) => s.id));
    expect(ids.size).toBe(steps.length);

    const screens = new Set(steps.map((s) => s.screen).filter(Boolean));
    for (const required of ["settings", "trail", "today", "studyplan", "library", "review", "quiz", "exams", "planner", "costs"] as TourTab[]) {
      expect(screens.has(required), `overview covers ${required}`).toBe(true);
    }

    const last = steps[steps.length - 1];
    expect(last.target).toBe("help-tour-btn");
    expect(last.pupRest).toBe("hop");
    expect(last.guideMenu).toEqual(CHAPTER_ORDER);
  });

  it("chains all 6 Semester Trail Guide chapters from start of term to end of term", () => {
    const guideIds = Object.keys(GUIDES) as GuideId[];
    expect(guideIds.length).toBe(6);
    expect(CHAPTER_ORDER.length).toBe(6);

    for (let i = 0; i < CHAPTER_ORDER.length; i++) {
      const gid = CHAPTER_ORDER[i];
      const g = GUIDES[gid];
      expect(g.chapter).toBe(i + 1);
      expect(g.steps.length).toBeGreaterThanOrEqual(5);
      if (i < CHAPTER_ORDER.length - 1) {
        expect(g.nextGuideId).toBe(CHAPTER_ORDER[i + 1]);
      } else {
        expect(g.nextGuideId).toBeUndefined();
      }
      for (const s of g.steps) {
        expect(s.target, `step ${s.id} in ${gid}`).toBeTruthy();
        expect(pickText(s.title, "th").trim().length).toBeGreaterThan(0);
        expect(pickText(s.title, "en").trim().length).toBeGreaterThan(0);
        expect(pickText(s.body, "th").trim().length).toBeGreaterThan(0);
        expect(pickText(s.body, "en").trim().length).toBeGreaterThan(0);
        if (s.emptyFallback?.ctaGuideId) {
          expect(GUIDES[s.emptyFallback.ctaGuideId]).toBeDefined();
        }
      }
    }
  });

  it("scopes first-run tour and announcement keys per user id and builds existing-user popup", () => {
    expect(tourSeenKey("user-1")).toBe("studyos.tourSeen:user-1");
    expect(tourSeenKey("user-2")).not.toBe(tourSeenKey("user-1"));
    expect(tourAnnouncedKey("user-1")).toBe("studyos.tourAnnounced:user-1");

    const ann = buildExistingUserAnnouncement();
    expect(ann.length).toBe(1);
    expect(ann[0].target).toBe("help-tour-btn");
    expect(ann[0].showFullTourButton).toBe(true);
    expect(pickText(ann[0].title, "th")).toContain("?");
    expect(pickText(ann[0].title, "en")).toContain("?");
  });
});
