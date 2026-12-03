import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { openDb } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createAutomaticLectureNotes, createLectureNotesRouter } from "../src/createdLectureNotes.js";
import { createNotesRouter } from "../src/notes.js";
import { AI_CONSENT_VERSION, setAiConsent } from "../src/aiConsent.js";

const db = openDb(":memory:");
let server: Server, base: string, user: string, other: string, lecture: number;
let hold: Promise<void> | undefined, fail = false;
const placed: string[][] = [];
const place: NonNullable<Parameters<typeof createAutomaticLectureNotes>[1]> = async (_db, inputs, _user) => {
  placed.push(inputs.notes.map(p => p.runs.map(r => r.text).join("")));
  await hold;
  if (fail) throw new Error("transient failure");
  return inputs.notes.map(() => 0);
};
const auto = createAutomaticLectureNotes(db, place);
const status = "/lectures/ACC1101/1/combined-notes";
beforeAll(async () => {
  seedDatabase(db, { reset: false });
  user = findOrCreateUser(db, { email: "author@example.test" });
  other = findOrCreateUser(db, { email: "other@example.test" });
  setAiConsent(db, user, true, AI_CONSENT_VERSION); // `other` has not said yes to AI
  lecture = (db.prepare("SELECT id FROM course_lectures WHERE course_code='ACC1101' AND session_no=1").get() as { id: number }).id;
  db.prepare("INSERT INTO shared_lecture_transcripts VALUES (?,'ACC1101',1,'fixture','[]',1,1000,'today')").run(lecture);
  db.prepare("UPDATE course_lectures SET shared_transcript_id=? WHERE id=?").run(lecture,lecture);
  db.prepare("INSERT INTO shared_lecture_summaries VALUES (?,'First line'||char(10)||'Second line','fixture','v3','today')").run(lecture);
  const app = express();
  app.use(express.json(), (req, _res, next) => { req.user={id:req.header("x-user") ?? user} as Express.User; next(); });
  app.use(createNotesRouter(db, auto.changed));
  app.use(createLectureNotesRouter(db, place, auto));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(r => server.once("listening", r));
  base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
});
afterAll(() => {server.close(); db.close();});

const read = async (who = user) => (await fetch(base + status, {headers: {"x-user":who}})).json() as Promise<{
  status: string; created: { blocks: { kind: string; runs?: { text: string }[] }[]; version: number } | null
}>;
async function note(text: string, who = user) {
  const body = new FormData();
  body.append("lecture_tray","1"); body.append("course_code", "ACC1101"); body.append("lecture_no", "1"); body.append("raw_text", text);
  const r = await fetch(base + "/notes", {method:"POST", body, headers: {"x-user": who}}); expect(r.status).toBe(201);
  return ((await r.json()) as {id:number}).id;
}

it("automatically combines saved notes, coalesces changes during placement and never serves another reader's copy", async () => {
  let resume!: () => void;
  hold = new Promise(r => {resume = r;});
  const first = await note("First private note");
  expect(placed).toEqual([["First private note"]]);
  const second = await note("Second private note");
  expect(await read()).toEqual({status:"pending",created:null});
  expect(await read(other)).toEqual({status:"ready",created:null});
  expect(placed).toHaveLength(1);
  expect((await fetch(base + "/notes/" + first, {method:"DELETE"})).ok).toBe(true);
  hold = undefined; resume();
  await vi.waitFor(async () => expect((await read()).status).toBe("ready"));
  const current = await read();
  expect(current.created?.blocks.filter(b => b.kind==="mine").map(b => b.runs![0].text)).toEqual(["Second private note"]);
  expect(placed).toEqual([["First private note"], ["Second private note"]]);
  expect(await read()).toEqual(current);
  const afterRestart = createAutomaticLectureNotes(db,place);
  expect(afterRestart.state(user,"ACC1101",1)).toEqual(current);
  expect(placed).toHaveLength(2);

  fail = true;
  const edit = await fetch(base + "/notes/" + second + "/content", {method:"PUT", headers:{"content-type":"application/json"},
    body:JSON.stringify({title:"",raw_text:"Revised private note",previous_raw_text:"Second private note",previous_title:null})});
  expect(edit.status).toBe(200);
  expect(await read()).toEqual({status:"failed",created:null});
  expect((await read()).status).toBe("failed");
  expect(placed).toHaveLength(3);
  fail = false;
  expect((await fetch(base + status + "/retry",{method:"POST"})).ok).toBe(true);
  await vi.waitFor(async () => expect((await read()).status).toBe("ready"));
  expect((await read()).created?.version).toBe(2);
  await fetch(base+"/notes/"+second,{method:"DELETE"});
  expect(await read()).toEqual({status:"ready",created:null});
  expect(db.prepare("SELECT 1 FROM automatic_lecture_notes").get()).toBeUndefined();
});

it("places nothing for a student who has not said yes to AI, and asks her when she asks", async () => {
  const before = placed.length;
  await note("A note without AI", other);
  expect(await read(other)).toEqual({status:"off",created:null});
  expect(placed).toHaveLength(before);
  const retry = await fetch(base + status + "/retry", {method:"POST", headers:{"x-user":other}});
  expect(retry.status).toBe(403);
  expect(await retry.json()).toMatchObject({code:"AI_CONSENT_REQUIRED"});
  expect(placed).toHaveLength(before);
  // Withdrawn after a yes: off again, and nothing more is placed.
  setAiConsent(db, other, true, AI_CONSENT_VERSION);
  await vi.waitFor(async () => expect((await read(other)).status).toBe("ready"));
  expect(placed).toHaveLength(before + 1);
  setAiConsent(db, other, false, AI_CONSENT_VERSION);
  await note("Another note without AI", other);
  expect(await read(other)).toEqual({status:"off",created:null});
  expect(placed).toHaveLength(before + 1);
});

it("a deleted note leaves no copy in the combined notes, even with AI withdrawn (nothing placed again)", async () => {
  const author = findOrCreateUser(db, { email: "withdraws@example.test" });
  setAiConsent(db, author, true, AI_CONSENT_VERSION);
  const kept = await note("KEPT-PASSAGE-TEXT", author);
  const gone = await note("DELETED-PASSAGE-TEXT", author);
  await vi.waitFor(async () => expect((await read(author)).status).toBe("ready"));
  const everywhere = (needle: string) => (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[])
    .filter(({ name }) => (db.prepare(`SELECT * FROM "${name}"`).all() as Record<string, unknown>[]).some((row) => Object.values(row).some((v) => String(v).includes(needle))))
    .map(({ name }) => name).sort();
  expect(everywhere("DELETED-PASSAGE-TEXT")).toEqual(["automatic_lecture_notes", "notes"]);
  // The older combined copy (written by the created-notes route older apps call) holds it too.
  db.prepare("INSERT INTO created_lecture_notes(user_id,lecture_id,mode,blocks_json,version) SELECT user_id,lecture_id,'combined',blocks_json,1 FROM automatic_lecture_notes WHERE user_id=?").run(author);
  setAiConsent(db, author, false, AI_CONSENT_VERSION);
  const before = placed.length;
  expect((await fetch(base + "/notes/" + gone, { method: "DELETE", headers: { "x-user": author } })).ok).toBe(true);
  expect(await read(author)).toEqual({ status: "off", created: null });
  expect(placed).toHaveLength(before);
  expect(everywhere("DELETED-PASSAGE-TEXT")).toEqual([]);
  expect(everywhere("KEPT-PASSAGE-TEXT")).toEqual(["notes"]);
  void kept;
});

it("the older created-notes copy is dropped once it no longer holds exactly her notes", async () => {
  const author = findOrCreateUser(db, { email: "legacy@example.test" });
  const only = await note("LEGACY-ONLY-TEXT", author); // AI off for her: nothing automatic is stored
  const created = await fetch(base + "/lectures/ACC1101/1/created-notes", { method: "POST", headers: { "x-user": author, "content-type": "application/json" }, body: JSON.stringify({ mode: "separate" }) });
  expect(created.status).toBe(200);
  expect(db.prepare("SELECT COUNT(*) AS n FROM created_lecture_notes WHERE user_id=?").get(author)).toEqual({ n: 1 });
  // Edited: the stored copy still holds the old wording, so it goes.
  const edit = await fetch(base + "/notes/" + only + "/content", { method: "PUT", headers: { "content-type": "application/json", "x-user": author },
    body: JSON.stringify({ title: "", raw_text: "LEGACY-EDITED-TEXT", previous_raw_text: "LEGACY-ONLY-TEXT", previous_title: null }) });
  expect(edit.status).toBe(200);
  expect(db.prepare("SELECT COUNT(*) AS n FROM created_lecture_notes WHERE user_id=?").get(author)).toEqual({ n: 0 });
  const got = await fetch(base + "/lectures/ACC1101/1/created-notes", { headers: { "x-user": author } });
  expect(((await got.json()) as { created: unknown }).created).toBeNull();
});
