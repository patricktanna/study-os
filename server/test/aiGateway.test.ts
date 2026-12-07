/**
 * ai.ts is the ONLY way out to AI (owner 2026-12-02, decisions 2, 4(c), 7).
 * - Static: no other server file builds an AI client, calls a model, or talks to the network
 *   (the named non-AI services are checked separately below), and ai.ts exports no
 *   client or check that skips her consent.
 * - The gateway refuses without her current yes, before anything is sent, and sends once with it.
 * - Images leave without hidden details (EXIF/GPS, XMP, comments), and photos that carry none go
 *   out byte for byte.
 * - The AI notice: its text, its version on the client and on the server, and the fingerprint of
 *   the text agree, so the notice cannot change without everyone being asked again.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { crc32 } from "node:zlib";

vi.stubEnv("DEEPSEEK_API_KEY", "test-key");
vi.stubEnv("DEEPSEEK_BASE_URL", "https://deepseek.test.invalid/anthropic");
const sent: string[] = [];
vi.stubGlobal("fetch", async (input: string | URL | Request) => {
  sent.push(String(input instanceof Request ? input.url : input));
  return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "test" } }), { status: 400, headers: { "content-type": "application/json" } });
});
afterAll(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const sharp = (await import("sharp")).default;
const { openDb } = await import("../src/db.js");
const { findOrCreateUser } = await import("../src/auth.js");
const ai = await import("../src/ai.js");
const { AI_CONSENT_VERSION, AI_NOTICE_FINGERPRINT, setAiConsent } = await import("../src/aiConsent.js");

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const srcFiles = () => readdirSync(new URL("../src/", import.meta.url)).filter((f) => f.endsWith(".ts"));

describe("nothing reaches AI except through ai.ts", () => {
  it("no other server file makes an AI client, calls a model or holds the key's header", () => {
    const forbidden = [/new Anthropic\b/, /\.messages\.(create|stream)\(/, /chat\/completions/, /\bBearer\b/, /sharedContentAiClient/];
    for (const f of srcFiles().filter((f) => f !== "ai.ts")) {
      const text = read(`server/src/${f}`);
      // mail.ts, cloudflareStats.ts, and lineSupport.ts hold their own service Bearer tokens (never AI).
      for (const re of forbidden) if (!((f === "mail.ts" || f === "cloudflareStats.ts" || f === "lineSupport.ts") && String(re) === String(/\bBearer\b/))) expect(re.test(text), `${f}: ${re}`).toBe(false);
      // DeepSeek's address is named only where it is checked (env.ts) and in the start-up warning.
      if (!["env.ts", "index.ts"].includes(f)) expect(text.includes("api.deepseek.com"), f).toBe(false);
    }
  });

  it("only the AI gateway and explicitly bounded non-AI services use the network", () => {
    const users = srcFiles().filter((f) => /\bfetch\b/.test(read(`server/src/${f}`).replace(/^\s*(\*|\/\/).*$/gm, ""))).sort();
    expect(users).toEqual(["ai.ts", "appleId.ts", "cloudflareStats.ts", "lineSupport.ts", "mail.ts", "onDemand.ts", "push.ts", "siteProbe.ts"]);
    // lineSupport.ts talks only to LINE's official Messaging API hosts (owner-only support inbox; no AI).
    const lineSupport = read("server/src/lineSupport.ts").replace(/^\s*(\*|\/\/).*$/gm, "");
    const lineUrls = lineSupport.match(/https?:\/\/[^\s"'`]+/g) ?? [];
    expect(lineUrls.length).toBeGreaterThan(0);
    expect(lineUrls.every((u) => u.startsWith("https://api.line.me/") || u.startsWith("https://api-data.line.me/"))).toBe(true);
    // cloudflareStats.ts talks only to Cloudflare's GraphQL analytics endpoint (read-only zone stats; no student rows).
    const cfStats = read("server/src/cloudflareStats.ts").replace(/^\s*(\*|\/\/).*$/gm, "");
    expect(cfStats.match(/https?:\/\/[^\s"'`]+/g)).toEqual(["https://api.cloudflare.com/client/v4/graphql"]);
    // The public university index sends no student information and cannot follow media/login links.
    // Its behavioural tests check pagination, headers, daily limits and failure preservation.
    const onDemand = read("server/src/onDemand.ts").replace(/^\s*(\*|\/\/).*$/gm, "");
    expect(onDemand.match(/https?:\/\/[^\s"'`]+/g)).toEqual(["https://ondemand.ru.ac.th"]);
    expect(onDemand).toContain("parsed.origin !== ORIGIN");
    expect(onDemand).toContain("!['/robots.txt','/courses/'].includes(parsed.pathname)");
    expect(onDemand).toContain("redirect:'error'");
    expect(onDemand).not.toMatch(/user_profiles|shared_lecture_transcripts|shared_lecture_summaries|Cookie|Authorization/);
    // appleId.ts talks only to Apple's sign-in servers.
    // siteProbe.ts asks the site's own address (APP_URL, passed in) for three paths, and Google's two
    // sign-in addresses about this server's own client; it names no other host.
    const probe = read("server/src/siteProbe.ts").replace(/^\s*(\*|\/\/).*$/gm, "");
    expect(probe.match(/https?:\/\/[^\s"'`]+/g)).toEqual(["https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token"]);
    expect([...probe.matchAll(/await ask\(([^,)]*)/g)].map((m) => m[1])).toEqual(["start.href", "GOOGLE_TOKEN"]);
    expect(probe).toMatch(/const start = new URL\(GOOGLE_AUTH\);/);
    expect([...probe.matchAll(/await get\(([^)]*)\)/g)].map((m) => m[1])).toEqual(["`${base}${path}`", "`${site.origin}/cdn-cgi/trace`"]);
    expect([...probe.matchAll(/await json\(([^)]*)\)/g)].map((m) => m[1])).toEqual(['"/api/health"', '"/api/auth/config"']);
    expect(probe).toMatch(/const base = `\$\{site\.origin\}\$\{site\.pathname\.replace\(\/\\\/\+\$\/, ""\)\}`;/);
    expect(probe).toMatch(/const get = \(url: string\) => fetchImpl\(url, \{/);
    expect(probe).toMatch(/site = new URL\(appUrl\)/);
    // mail.ts talks to Cloudflare's email-sending address and nowhere else.
    const mail = read("server/src/mail.ts").replace(/^\s*(\*|\/\/).*$/gm, "");
    expect(mail.match(/https?:\/\/[^\s"'`]+/g)).toEqual(["https://api.cloudflare.com/client/v4/accounts/"]);
    expect(mail).toMatch(/`\$\{API\}\$\{opts\.accountId\.toLowerCase\(\)\}\/email\/sending\/send`/);
    for (const f of srcFiles()) {
      expect(/from "node:(https?|net|tls|http2)"|from "(undici|axios|node-fetch|got)"/.test(read(`server/src/${f}`)), f).toBe(false);
    }
  });

  it("ai.ts exports no client and no check that skips her consent", () => {
    const source = read("server/src/ai.ts");
    for (const name of ["aiClient", "callAnthropic", "hasAiSubscription", "checkAiSubscription", "deepSeek", "cleanImage"]) {
      expect(new RegExp(`export (async )?function ${name}\\b|export \\{[^}]*\\b${name}\\b`).test(source), name).toBe(false);
      expect(name in ai, name).toBe(false);
    }
  });
});

describe("the gateway checks her consent at the moment of sending", () => {
  const db = openDb(":memory:");
  let u = "";
  beforeAll(() => { u = findOrCreateUser(db, { email: "gate@example.test" }); });

  it("refuses without a yes, sending nothing; sends once with it", async () => {
    sent.length = 0;
    await expect(ai.aiText({ db, userId: u }, "test", "hello", 10)).rejects.toBeInstanceOf(ai.AiConsentRequired);
    await expect(ai.aiChatCompletions({ db, userId: u }, "test", { system: "s", prompt: "p", effort: "high", maxTokens: 10 })).rejects.toBeInstanceOf(ai.AiConsentRequired);
    expect(sent).toEqual([]);
    expect(ai.aiAllowed(db, u)).toBe(false);
    expect(() => ai.assertAiAllowed(db, u)).toThrow(ai.AiConsentRequired);

    setAiConsent(db, u, true, AI_CONSENT_VERSION);
    expect(ai.aiAllowed(db, u)).toBe(true);
    await expect(ai.aiText({ db, userId: u }, "test", "hello", 10)).rejects.toThrow(); // the stand-in answers 400
    expect(sent).toEqual(["https://deepseek.test.invalid/anthropic/v1/messages"]);
    const r = await ai.aiChatCompletions({ db, userId: u }, "test", { system: "s", prompt: "p", effort: "high", maxTokens: 10 });
    expect(r.status).toBe(400);
    expect(sent).toEqual(["https://deepseek.test.invalid/anthropic/v1/messages", "https://deepseek.test.invalid/chat/completions"]);

    setAiConsent(db, u, false, AI_CONSENT_VERSION);
    await expect(ai.aiText({ db, userId: u }, "test", "hello", 10)).rejects.toBeInstanceOf(ai.AiConsentRequired);
    expect(sent).toHaveLength(2);
  });

  it("answers a refused AI action with 403 AI_CONSENT_REQUIRED", () => {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    ai.sendAiError(res as never, new ai.AiConsentRequired(), "test");
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: "AI_CONSENT_REQUIRED" }));
  });
});

describe("images leave without hidden details", () => {
  const plain = () => sharp({ create: { width: 30, height: 20, channels: 3, background: "#c33" } });
  const has = (buf: Buffer, s: string) => buf.includes(Buffer.from(s, "latin1"));

  it("removes EXIF (where and when it was taken, the camera) from a JPEG, turned upright", async () => {
    const jpeg = await plain().withExif({ IFD0: { ImageDescription: "EXIF-MARKER", Make: "TermtrailTestCam", Orientation: "6" } }).jpeg().toBuffer();
    expect(has(jpeg, "EXIF-MARKER")).toBe(true);
    const out = await ai.aiImage(jpeg);
    expect(has(out, "EXIF-MARKER") || has(out, "TermtrailTestCam")).toBe(false);
    expect((await sharp(out).metadata()).exif).toBeUndefined();
    expect((await sharp(out).metadata()).format).toBe("jpeg");
  });

  it("removes a JPEG comment, which sharp does not even report", async () => {
    const jpeg = await plain().jpeg().toBuffer();
    const comment = Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xfe, 0, 2 + 11]), Buffer.from("COM-MARKER!"), jpeg.subarray(2)]);
    expect((await sharp(comment).metadata()).comments).toBeUndefined(); // why the bytes are read too
    expect(has(await ai.aiImage(comment), "COM-MARKER")).toBe(false);
  });

  it("removes text and XMP from a PNG and XMP from a WebP", async () => {
    const png = await plain().png().toBuffer();
    const text = Buffer.concat([Buffer.from("tEXt"), Buffer.from("Comment\0PNG-MARKER")]);
    const chunk = Buffer.alloc(text.length + 8);
    chunk.writeUInt32BE(text.length - 4, 0);
    text.copy(chunk, 4);
    chunk.writeUInt32BE(crc32(text), text.length + 4);
    const tagged = Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]);
    const out = await ai.aiImage(tagged);
    expect(has(out, "PNG-MARKER")).toBe(false);
    expect((await sharp(out).metadata()).format).toBe("png");
    const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description>XMP-MARKER</rdf:Description></rdf:RDF></x:xmpmeta>';
    const webp = await plain().withXmp(xmp).webp().toBuffer();
    expect(has(webp, "XMP-MARKER")).toBe(true);
    expect(has(await ai.aiImage(webp), "XMP-MARKER")).toBe(false);
  });

  it("sends a photo with nothing hidden byte for byte, and never sends what it cannot read", async () => {
    for (const buf of [await plain().jpeg().toBuffer(), await plain().png().toBuffer(), await plain().webp().toBuffer()]) {
      expect((await ai.aiImage(buf)).equals(buf)).toBe(true);
    }
    await expect(ai.aiImage(Buffer.from("not an image at all"))).rejects.toBeInstanceOf(ai.AiError);
  });
});

describe("the AI notice", () => {
  const i18n = read("client/src/i18n.tsx");
  const entries = (prefix: string) =>
    i18n.split("\n").flatMap((line) => {
      const m = /^\s+"([\w.-]+)": (".*"),\s*$/.exec(line);
      return m && m[1].startsWith(prefix) ? [[m[1], JSON.parse(m[2]) as string] as const] : [];
    });

  it("has every ai.* text in Thai and English, written with {app}", () => {
    const all = entries("ai.");
    const keys = [...new Set(all.map(([k]) => k))];
    expect(keys.length).toBeGreaterThan(20);
    for (const k of keys) expect(all.filter(([key]) => key === k), k).toHaveLength(2);
    for (const [k, v] of all) expect(/Termtrail|เทอมเทรล/.test(v), k).toBe(false);
  });

  it("is the text this version was given for: change a word, and the version and fingerprint must change too", () => {
    const notice = entries("ai.consent.");
    const th = notice.slice(0, notice.length / 2), en = notice.slice(notice.length / 2);
    expect(th.map(([k]) => k)).toEqual(en.map(([k]) => k));
    const fingerprint = createHash("sha256").update(JSON.stringify(th.map(([k, v], i) => [k, v, en[i][1]]))).digest("hex");
    expect(fingerprint, "ai.consent.* changed: bump AI_CONSENT_VERSION and AI_NOTICE_VERSION, then set AI_NOTICE_FINGERPRINT to this").toBe(AI_NOTICE_FINGERPRINT);
    // Everything the owner decided the notice must say (decision 2), in both languages.
    const text = (rows: typeof th) => rows.map(([, v]) => v).join(" ");
    expect(text(en)).toMatch(/DeepSeek/);
    expect(text(en)).toMatch(/outside Thailand/);
    expect(text(en)).toMatch(/your choice/i);
    expect(text(en)).toMatch(/Settings → AI study help/);
    expect(text(th)).toMatch(/DeepSeek/);
    expect(text(th)).toMatch(/นอกประเทศไทย/);
    expect(text(th)).toMatch(/ตั้งค่า → AI ช่วยเรียน/);
  });

  it("names every purpose the server sends to AI for: a new purpose fails here until the notice covers it", () => {
    // Each purpose, and the words in ai.consent.what / why / when (English, Thai) that tell her about it.
    const handwriting: [string, string] = ["handwriting in your notes", "ลายมือในโน้ต"];
    const COVERED: Record<string, [string, string][]> = {
      note_learning: [["summarise your notes", "สรุปโน้ต"]],
      course_summary: [["summarise your notes", "สรุปโน้ต"]],
      quiz_gen: [["make and mark questions", "สร้างและตรวจคำถาม"]],
      quiz_gen_material: [["documents you upload", "เอกสารที่คุณอัปโหลด"], ["make and mark questions", "สร้างและตรวจคำถาม"]],
      grade: [["answers you ask AI to mark", "คำตอบที่ให้ AI ตรวจ"]],
      chapter_suggest: [["suggest chapters", "แนะนำการแบ่งบท"]],
      parse_exam: [["turn an old exam into questions", "แปลงข้อสอบเก่าเป็นคำถาม"]],
      ocr: [["scanned pages", "หน้าที่สแกนไว้"], ["Extract text", "ดึงข้อความ"]],
      lecture_note_placement: [["place your notes beside lecture summaries", "วางโน้ตไว้ข้างสรุปคำบรรยาย"], ["notes you add to a lecture", "โน้ตที่คุณเพิ่มในคำบรรยาย"]],
      lecture_annotation_transcription: [["ink you write on lecture summaries or transcripts", "หมึกที่คุณเขียนบนสรุปคำบรรยายหรือบนคำบรรยาย"]],
      sketch_read: [handwriting], sketch_correct: [handwriting], sketch_arrows: [handwriting], sketch_marks: [handwriting],
      sketch_locate: [handwriting], sketch_refine: [handwriting], sketch_ink: [handwriting],
    };
    const found = new Set<string>();
    for (const f of srcFiles()) {
      const text = read(`server/src/${f}`);
      for (const m of text.matchAll(/\b(?:aiText|aiChatCompletions)\(\s*(?:\{[^}]*\}|\w+)\s*,\s*"([a-z_]+)"/g)) found.add(m[1]!);
      for (const m of text.matchAll(/"(sketch_[a-z_]+)"/g)) found.add(m[1]!);
      // A purpose passed as a variable is only sketchModel.ts's, whose callers use the literals above.
      for (const m of text.matchAll(/\b(?:aiText|aiChatCompletions)\(\s*(?:\{[^}]*\}|\w+)\s*,\s*(\w+)\s*,/g)) {
        expect(`${f}: ${m[1]}`).toBe("sketchModel.ts: purpose");
      }
    }
    expect([...found].sort()).toEqual(Object.keys(COVERED).sort());
    const notice = (lang: "th" | "en") => {
      const all = entries("ai.consent.");
      const half = lang === "th" ? all.slice(0, all.length / 2) : all.slice(all.length / 2);
      return half.filter(([k]) => ["ai.consent.what", "ai.consent.why", "ai.consent.when"].includes(k)).map(([, v]) => v).join(" ");
    };
    for (const [purpose, phrases] of Object.entries(COVERED)) {
      for (const [en, th] of phrases) {
        expect(notice("en"), `${purpose}: "${en}"`).toContain(en);
        expect(notice("th"), `${purpose}: "${th}"`).toContain(th);
      }
    }
    // The button the "when" line names is the real one.
    const [extractTh, extractEn] = entries("lib.extract").filter(([k]) => k === "lib.extract").map(([, v]) => v);
    expect(notice("en")).toContain(`“${extractEn}”`);
    expect(notice("th")).toContain(`“${extractTh}”`);
  });

  it("asks her age before a yes: 20 or older, or under 20 with a parent's or guardian's agreement", () => {
    const client = read("client/src/components/AiConsent.tsx");
    expect(client).toMatch(/disabled=\{busy \|\| !age\}/); // "Use AI" waits for her answer
    expect(client).toMatch(/useState<AgeAnswer \| null>\(null\)/); // never chosen for her
    expect(client).toContain('"20_or_older"');
    expect(client).toContain('"under_20_guardian_agrees"');
    const value = (k: string) => entries(k).filter(([key]) => key === k).map(([, v]) => v);
    expect(value("ai.consent.adult")[1]).toMatch(/20 or older/);
    expect(value("ai.consent.minorGuardian")[1]).toMatch(/under 20.*parent or guardian.*agrees/);
    expect(value("ai.consent.minorGuardian")[0]).toMatch(/ต่ำกว่า 20 ปี.*พ่อแม่หรือผู้ปกครอง/);
  });

  it("is kept only in the app's memory and on the server, never on the device", () => {
    const client = read("client/src/components/AiConsent.tsx").replace(/^\s*(\*|\/\/).*$/gm, "");
    expect(/localStorage|sessionStorage|indexedDB|caches\./.test(client)).toBe(false);
    expect(read("client/vite.config.ts")).not.toMatch(/api\/ai/); // the offline copy never holds it
  });

  it("has the same version in the app and on the server", () => {
    const version = /export const AI_NOTICE_VERSION = (\d+);/.exec(read("client/src/components/AiConsent.tsx"));
    expect(Number(version?.[1])).toBe(AI_CONSENT_VERSION);
  });

  it("names the Settings card and switch the way the notice says", () => {
    const value = (k: string) => entries(k).filter(([key]) => key === k).map(([, v]) => v);
    const [settingsTh, settingsEn] = value("nav.settings");
    const [cardTh, cardEn] = value("ai.settings.title");
    const [optTh, optEn] = value("ai.consent.optional");
    expect(optTh).toContain(`${settingsTh} → ${cardTh}`);
    expect(optEn).toContain(`${settingsEn} → ${cardEn}`);
  });
});
