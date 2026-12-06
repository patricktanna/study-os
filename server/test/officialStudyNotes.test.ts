import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb } from "../src/db.js";
import { importOfficialStudyNotes, createOfficialStudyNotesRouter } from "../src/officialStudyNotes.js";
import { markReviewAccount } from "../src/storeConfig.js";

const db = openDb(":memory:");
const oldAccess = process.env.SHARED_LECTURE_USERS;
const section = { title: "Verbs", page_from: 1, page_to: 2, summary_md: "## Verbs [หน้า PDF 1–2]\n" + "A grounded explanation. ".repeat(8), limitations: [], review: { pass: true, issues: [] } };
const note = { course_code: "RAM1111", source_url: "https://drive.google.com/file/d/official/view", source_title: "RU teaching document", source_sha256: "a".repeat(64), edition_note: "Edition not stated", page_count: 2, reviewed_at: "2026-12-06T12:00:00Z", sections: [section] };
let server: Server, base: string;
beforeAll(async () => {
  process.env.SHARED_LECTURE_USERS = "reader,reviewer";
  markReviewAccount("reviewer");
  const app = express();
  app.use((req, _res, next) => { if (req.headers["x-user"]) req.user = { id: String(req.headers["x-user"]) } as Express.User; next(); });
  app.use(createOfficialStudyNotesRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); db.close(); if (oldAccess === undefined) delete process.env.SHARED_LECTURE_USERS; else process.env.SHARED_LECTURE_USERS = oldAccess; });
describe("official document notes", () => {
  it("keeps each handout's original links and page numbers when a course has multiple PDFs", () => {
    const first = { url: "https://www.ru.ac.th/part1.pdf", title: "Part 1", pages: 2, sha256: "b".repeat(64) };
    const second = { ...first, url: "https://www.ru.ac.th/part2.pdf", title: "Part 2", sha256: "c".repeat(64) };
    const multi = { ...note, course_code: "LAW1106", page_count: 4, sections: [{ ...section, document: first }, { ...section, document: second }] };
    expect(importOfficialStudyNotes(db, [multi])).toBe(1);
    for (const invalid of [
      { ...multi, page_count: 5 },
      { ...multi, sections: [multi.sections[0]] },
      { ...multi, sections: [multi.sections[0], { ...multi.sections[1], document: { ...second, pages: 3 } }] },
      { ...multi, sections: [multi.sections[0], { ...multi.sections[1], document: { ...second, url: "https://example.test/book.pdf" } }] },
    ]) expect(() => importOfficialStudyNotes(db, [invalid])).toThrow();
    db.prepare("DELETE FROM official_study_notes WHERE course_code='LAW1106'").run();
  });
  it("imports reviewed notes idempotently without creating lecture records", () => {
    const count = db.prepare("SELECT count(*) FROM course_lectures").pluck().get();
    expect(importOfficialStudyNotes(db, [note])).toBe(1);
    expect(importOfficialStudyNotes(db, [note])).toBe(1);
    expect(db.prepare("SELECT count(*) FROM official_study_notes").pluck().get()).toBe(1);
    expect(db.prepare("SELECT count(*) FROM course_lectures").pluck().get()).toBe(count);
  });
  it("rejects failed reviews, incomplete coverage, overlaps and unsafe sources atomically", () => {
    for (const invalid of [
      { ...note, sections: [{ ...section, review: { pass: false, issues: ["unsupported claim"] } }] },
      { ...note, page_count: 3 },
      { ...note, sections: [section, section] },
      { ...note, sections: [{ ...section, summary_md: section.summary_md.replace("1–2", "1–99") }] },
      { ...note, sections: [{ ...section, summary_md: "Uncited explanation. ".repeat(10) }] },
      { ...note, source_url: "https://ru.ac.th.evil.test/book" },
      { ...note, source_url: "javascript:alert(1)" },
    ]) expect(() => importOfficialStudyNotes(db, [{ ...note, course_code: "RAM1112" }, invalid])).toThrow();
    expect(db.prepare("SELECT count(*) FROM official_study_notes").pluck().get()).toBe(1);
  });
  it("returns source links and page ranges to authorised readers", async () => {
    const list = await fetch(base + "/study-notes", { headers: { "x-user": "reader" } }).then(r => r.json()) as { notes: Record<string, unknown>[] };
    expect(list.notes[0]).toMatchObject({ course_code: "RAM1111", section_count: 1, source_url: note.source_url });
    expect(list.notes[0].sections_json).toBeUndefined();
    const detail = await fetch(base + "/study-notes/RAM1111", { headers: { "x-user": "reader" } }).then(r => r.json()) as { note: { sections: unknown[] } };
    expect(detail.note.sections[0]).toMatchObject({ page_from: 1, page_to: 2 });
  });
  it("preserves shared-content access boundaries including reviewer exclusion", async () => {
    expect((await fetch(base + "/study-notes")).status).toBe(401);
    for (const user of ["outsider", "reviewer"]) {
      expect(await fetch(base + "/study-notes", { headers: { "x-user": user } }).then(r => r.json())).toEqual({ notes: [] });
      expect((await fetch(base + "/study-notes/RAM1111", { headers: { "x-user": user } })).status).toBe(404);
    }
  });
});
