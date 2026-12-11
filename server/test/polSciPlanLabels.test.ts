import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createProfileCatalogRouter } from "../src/profileCatalog.js";
import { programmeDefinition } from "../src/curriculum/service.js";

let db: DB, server: Server, base = "", userId = "";

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  userId = findOrCreateUser(db, { email: "pol-plan-labels@test" });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as { user: { id: string } }).user = { id: userId };
    next();
  });
  app.use("/api", createProfileCatalogRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

afterEach(() => vi.unstubAllGlobals());

describe("Political Science Plan A / Plan B / Plan C labels", () => {
  const expectedTracks = [
    { id: "government", name_th: "การปกครอง (แผน A)", name_en: "Government (Plan A)" },
    { id: "international-relations", name_th: "ความสัมพันธ์ระหว่างประเทศ (แผน B)", name_en: "International Relations (Plan B)" },
    { id: "public-administration", name_th: "บริหารรัฐกิจ (แผน C)", name_en: "Public Administration (Plan C)" },
  ];

  it("labels central political-science tracks with Plan A/B/C across 2565-2569 cohorts", () => {
    for (const year of [2565, 2566, 2567, 2568, 2569]) {
      const def = programmeDefinition(db, "political-science", year);
      expect(def?.tracks.map(({ id, name_th, name_en }) => ({ id, name_th, name_en }))).toEqual(expectedTracks);
    }
  });

  it("labels regional reg-pa as บริหารรัฐกิจ (แผน C) / Public Administration (Plan C)", () => {
    const progRow = db.prepare("SELECT name_th, name_en FROM programs WHERE id = 'reg-pa'").get() as { name_th: string; name_en: string };
    expect(progRow).toEqual({
      name_th: "บริหารรัฐกิจ (แผน C)",
      name_en: "Public Administration (Plan C)",
    });
    const def = programmeDefinition(db, "reg-pa", 2569);
    expect(def?.name_th).toBe("บริหารรัฐกิจ (แผน C)");
    expect(def?.name_en).toBe("Public Administration (Plan C)");
    expect(def?.tracks.map(({ id, name_th, name_en }) => ({ id, name_th, name_en }))).toEqual([
      { id: "standard", name_th: "บริหารรัฐกิจ (แผน C)", name_en: "Public Administration (Plan C)" },
    ]);
  });

  it("exposes Plan A/B/C labels in /catalog/programs and renders them in MultiTrackFacultyHint and ProgrammeTrackField (TH & EN)", async () => {
    const centralPrograms = (await (await fetch(`${base}/catalog/programs?campus=central&faculty_id=fac-pol`)).json()) as any[];
    const pol = centralPrograms.find((p) => p.id === "political-science");
    expect(pol.tracks).toEqual(expectedTracks);

    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { MultiTrackFacultyHint, ProgrammeTrackField } = await import(new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(MultiTrackFacultyHint, { programs: centralPrograms }),
      createElement(ProgrammeTrackField, { tracks: pol.tracks, value: "", onChange: () => {} }),
    ));
    expect(htmlTh).toContain("การปกครอง (แผน A)");
    expect(htmlTh).toContain("ความสัมพันธ์ระหว่างประเทศ (แผน B)");
    expect(htmlTh).toContain("บริหารรัฐกิจ (แผน C)");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(MultiTrackFacultyHint, { programs: centralPrograms }),
      createElement(ProgrammeTrackField, { tracks: pol.tracks, value: "", onChange: () => {} }),
    ));
    expect(htmlEn).toContain("Government (Plan A)");
    expect(htmlEn).toContain("International Relations (Plan B)");
    expect(htmlEn).toContain("Public Administration (Plan C)");
  });
});
