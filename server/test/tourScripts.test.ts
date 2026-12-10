import { describe, expect, it } from "vitest";
import {
  buildExistingUserAnnouncement,
  buildFirstRunSteps,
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
  it("provides a valid bilingual screen overview ending in clickable guides for every screen", () => {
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
      expect(last.guideMenu?.length ?? 0, `last bubble guideMenu on ${tab}`).toBeGreaterThan(0);
      for (const gid of last.guideMenu ?? []) {
        expect(GUIDES[gid], `guide ${gid} referenced by ${tab}`).toBeDefined();
      }
    }
  });

  it("keeps the first-run chronological tour concise with valid branch targets", () => {
    const steps = buildFirstRunSteps();
    // Welcome + 5 chronological sections + final help-icon highlight = 7 bubbles (~1 min)
    expect(steps.length).toBe(7);
    const ids = new Set(steps.map((s) => s.id));
    expect(ids.size).toBe(steps.length);

    const welcome = steps[0];
    expect(welcome.branches?.length).toBeGreaterThanOrEqual(2);
    for (const b of welcome.branches ?? []) {
      if (b.jumpToStepId) expect(ids.has(b.jumpToStepId)).toBe(true);
      if (b.startGuideId) expect(GUIDES[b.startGuideId]).toBeDefined();
    }

    const last = steps[steps.length - 1];
    expect(last.target).toBe("help-tour-btn");
    expect(last.pupRest).toBe("hop");
  });

  it("validates every in-depth step-by-step guide has bilingual steps and targets", () => {
    const guideIds = Object.keys(GUIDES) as GuideId[];
    expect(guideIds.length).toBe(8);
    for (const gid of guideIds) {
      const g = GUIDES[gid];
      expect(g.steps.length).toBeGreaterThanOrEqual(3);
      for (const s of g.steps) {
        expect(s.target, `step ${s.id} in ${gid}`).toBeTruthy();
        expect(pickText(s.title, "th").trim().length).toBeGreaterThan(0);
        expect(pickText(s.title, "en").trim().length).toBeGreaterThan(0);
        expect(pickText(s.body, "th").trim().length).toBeGreaterThan(0);
        expect(pickText(s.body, "en").trim().length).toBeGreaterThan(0);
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
