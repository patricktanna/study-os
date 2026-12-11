import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { setSetting } from "../src/api.js";
import { createStudyPlanRouter } from "../src/studyplan.js";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("StudyPlanSetup hook order and error resilience", () => {
  it("calls all hooks before any early return in StudyPlanSetup", () => {
    const src = read("client/src/screens/StudyPlan.tsx");
    const setupStart = src.indexOf("export function StudyPlanSetup");
    const setupEnd = src.indexOf("function PlanView", setupStart);
    expect(setupStart).toBeGreaterThan(-1);
    expect(setupEnd).toBeGreaterThan(setupStart);
    const setupBody = src.slice(setupStart, setupEnd);

    const earlyReturnIdx = setupBody.indexOf("if (!settings) return");
    const useIdIdx = setupBody.indexOf("useId()");
    expect(earlyReturnIdx).toBeGreaterThan(-1);
    expect(useIdIdx).toBeGreaterThan(-1);
    expect(useIdIdx).toBeLessThan(earlyReturnIdx);
    expect(setupBody).toContain("if (loadFailed && !settings) return <ErrorBox onRetry={loadSetup} />;");
  });

  it("renders StudyPlanSetup loading state cleanly in SSR", async () => {
    vi.stubGlobal("localStorage", { getItem: () => "th" });
    vi.stubGlobal("window", {
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
    });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { StudyPlanSetup } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    const html = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(StudyPlanSetup, { onGenerated: () => {}, hasPlan: false }),
    ));
    expect(html).toContain("กำลังเชื่อมต่อ");
  });
});

describe("AppErrorBoundary language detection", () => {
  it("defaults to Thai even when navigator.language is en-US, and uses English only when app lang is en", async () => {
    const { isErrorBoundaryThai, AppErrorBoundary } = await import(
      new URL("../../client/src/crashReport.tsx", import.meta.url).href
    );
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");

    vi.stubGlobal("navigator", { language: "en-US" });
    vi.stubGlobal("localStorage", { getItem: () => null });
    vi.stubGlobal("document", { documentElement: { lang: "th" } });
    expect(isErrorBoundaryThai()).toBe(true);

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    vi.stubGlobal("document", { documentElement: { lang: "en" } });
    expect(isErrorBoundaryThai()).toBe(false);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    vi.stubGlobal("document", { documentElement: { lang: "th" } });
    const boundary = new AppErrorBoundary({ children: null });
    boundary.state = { crashed: true, errorCode: "Error" };
    const thHtml = renderToStaticMarkup(boundary.render() as ReturnType<typeof createElement>);
    expect(thHtml).toContain("เกิดข้อผิดพลาดชั่วคราว");
    expect(thHtml).toContain("รีโหลดหน้านี้");
    expect(thHtml).not.toContain("Something went wrong");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enHtml = renderToStaticMarkup(boundary.render() as ReturnType<typeof createElement>);
    expect(enHtml).toContain("Something went wrong");
    expect(enHtml).toContain("Reload");
  });
});

describe("GET /api/studyplan malformed settings/fingerprint resilience", () => {
  let db: DB, server: Server, base = "";

  beforeAll(async () => {
    db = openDb(":memory:");
    seedDatabase(db, { reset: false });
    setSetting(db, "current_term_id", "2/69");

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as unknown as { user: { id: string } }).user = { id: String(req.headers["x-user"] ?? "") };
      next();
    });
    app.use("/api", createStudyPlanRouter(db));

    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });

  afterAll(() => {
    server?.close();
    db?.close();
  });

  it("handles malformed sp_blocked_dates and non-JSON plan fingerprint without 500", async () => {
    const user = findOrCreateUser(db, { email: "studyplan-resilience@test" });
    setSetting(db, "sp_blocked_dates", "not-json", user);
    setSetting(db, "sp_weekday_hours", "bad", user);

    const sRes = await fetch(`${base}/studyplan/settings`, { headers: { "x-user": user } });
    expect(sRes.status).toBe(200);
    expect(await sRes.json()).toMatchObject({ weekday_hours: 2, blocked_dates: [] });

    db.prepare(
      "INSERT INTO study_plans (user_id, status, generated_at, settings_json, feasibility, warnings_json) VALUES (?, 'active', '2026-12-11', ?, 'ok', '[]')",
    ).run(user, JSON.stringify({ fingerprint: "legacy-string" }));

    const pRes = await fetch(`${base}/studyplan`, { headers: { "x-user": user } });
    expect(pRes.status).toBe(200);
    const body = (await pRes.json()) as { plan: { stale: boolean } | null; tasks: unknown[] };
    expect(body.plan?.stale).toBe(true);
    expect(body.tasks).toEqual([]);
  });
});
