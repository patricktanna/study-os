import { recordAiDimensions } from "./siteStats.js";
/**
 * THE gateway for AI in Termtrail: the only code that can reach DeepSeek with a student's content.
 *
 * - DeepSeek only (owner 2026-12-02, decision 7). The Anthropic SDK is only the client library for
 *   DeepSeek's Anthropic-compatible API (env.ts deepSeekBaseUrl); nothing goes to Anthropic.
 * - Her consent (owner 2026-12-02, decision 2; aiConsent.ts). `aiText` and `aiChatCompletions` take
 *   WHO the content belongs to ({ db, userId }) and refuse (AiConsentRequired) unless she has a
 *   current yes, checked at the moment of sending (and before every retry: the SDK never retries
 *   by itself): a job queued before she said no never goes.
 *   Explicit AI routes call `assertAiAllowed` first and answer 403 AI_CONSENT_REQUIRED
 *   (`sendAiError`); automatic work checks `aiAllowed` and skips quietly.
 * - Every image leaves without hidden details (EXIF/GPS, XMP, IPTC, comments): `aiImage`.
 * - No client and no subscription check is exported, so nothing can go round this file
 *   (server/test/aiGateway.test.ts checks; a new AI route goes into aiConsent.test.ts's CASES).
 * Shared lecture content the owner prepared (offline scripts) uses `sharedContentAiClient`.
 */
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { z } from "zod";
import type { Response as ExpressResponse } from "express";
import { env } from "./env.js";
import type { DB } from "./db.js";
import { AiConsentRequired, AI_CONSENT_REQUIRED, hasAiConsent, requireAiConsent } from "./aiConsent.js";
import {
  CJK_KANA_RE,
  hasLeakedCjk,
  hasLeakedForeignText,
  findLeakedForeignToken,
  isForeignLanguageCourse,
} from "./bankOptionOrder.js";
import { hasHiddenDetails, imageFormat, type ImageFormat } from "./storedImages.js";

export {
  AiConsentRequired,
  AI_CONSENT_REQUIRED,
  CJK_KANA_RE,
  hasLeakedCjk,
  hasLeakedForeignText,
  findLeakedForeignToken,
  isForeignLanguageCourse,
};

function containsCjkKana(value: unknown): boolean {
  if (typeof value === "string") return CJK_KANA_RE.test(value);
  if (Array.isArray(value)) return value.some(containsCjkKana);
  if (value && typeof value === "object") return Object.values(value).some(containsCjkKana);
  return false;
}

function containsLeakedForeign(value: unknown): boolean {
  if (typeof value === "string") return hasLeakedForeignText(value);
  if (Array.isArray(value)) return value.some(containsLeakedForeign);
  if (value && typeof value === "object") return Object.values(value).some(containsLeakedForeign);
  return false;
}

/** The strict coaching rules sent with every AI request. */
export const SYSTEM_PROMPT = [
  "You are a study coach for a Thai university Marketing (B.B.A.) student at Ramkhamhaeng University.",
  "Use simple Thai.",
  "Write strictly in natural Thai (plus standard English technical terms only when appropriate). Never mix Chinese, Japanese, Korean, Cyrillic, Arabic/Persian, Indic, Burmese, Khmer, Vietnamese, Indonesian/Malay (such as mengenai, tersebut, adalah, sehingga), or other foreign words/characters into Thai prose unless quoting a foreign-language course. Never include editorial meta-notes or self-corrections in the output.",
  "When addressing the learner, use a consistent polite Thai voice with ค่ะ, not ครับ. Do not change quoted source text, technical terms or answer choices to add politeness.",
  "Use ONLY the provided note content.",
  "If you add anything not in the note, label it [นอกโน้ต — ตรวจกับตำราก่อน].",
  "Never reveal answers before the student attempts.",
  "Be concise.",
].join(" ");

export const AI_DISCLAIMER = "AI อาจผิดได้ — ยึดตำรารามฯ เป็นหลัก";

/** A key, and an address env.ts accepts (in production: DeepSeek itself or this machine). */
export function isAiConfigured(): boolean {
  return env.aiApiKey.length > 0 && !!env.aiBaseUrl;
}

/**
 * DeepSeek thinks before it answers, and the thinking counts toward max_tokens.
 * Give it room so the answer itself is never cut off (only tokens used are billed).
 */
export function aiMaxTokens(answerTokens: number): number {
  return answerTokens + 8000;
}

/**
 * AI is free while the owner's partner tests the app (owner, 2026-11-16); pricing is
 * decided later, if at all. Set to false to bring back the Premium check.
 */
export const AI_IS_FREE = true;

/** Thrown when the API key is missing — the UI shows a "set up your key" message. */
export class AiNotConfiguredError extends Error {
  constructor() {
    super("AI ยังไม่พร้อมใช้งานตอนนี้ ลองใหม่ภายหลัง");
    this.name = "AiNotConfiguredError";
  }
}

/** Thrown when user doesn't have an active premium subscription. */
export class AiSubscriptionRequired extends Error {
  constructor() {
    super("ฟีเจอร์ AI ยังใช้ไม่ได้สำหรับบัญชีนี้");
    this.name = "AiSubscriptionRequired";
  }
}

/** Thrown when the model keeps returning something we cannot use. */
export class AiError extends Error {
  constructor(message = "AI ประมวลผลไม่สำเร็จ ลองใหม่อีกครั้ง") {
    super(message);
    this.name = "AiError";
  }
}

// Private: every gate goes through aiAllowed / assertAiAllowed, which check her consent first.
function hasAiSubscription(db: DB, userId: string): boolean {
  if (AI_IS_FREE) return true;
  const user = db.prepare("SELECT plan FROM users WHERE id = ?").get(userId) as { plan: string } | undefined;
  if (user?.plan === "premium") return true;
  const sub = db.prepare(
    "SELECT id FROM subscriptions WHERE user_id = ? AND status = 'active' AND expires_at > datetime('now') LIMIT 1",
  ).get(userId);
  return !!sub;
}

/** May AI work with her content now? Her current yes, then (if AI is ever paid) her plan. For automatic work: skip when false. */
export function aiAllowed(db: DB, userId: string): boolean {
  return hasAiConsent(db, userId) && hasAiSubscription(db, userId);
}

/** For an AI action she asked for: throws AiConsentRequired (→ 403 AI_CONSENT_REQUIRED) or AiSubscriptionRequired. */
export function assertAiAllowed(db: DB, userId: string): void {
  requireAiConsent(db, userId);
  if (!hasAiSubscription(db, userId)) throw new AiSubscriptionRequired();
}

/** One answer for every AI failure, used by every AI route. */
export function sendAiError(res: ExpressResponse, err: unknown, label: string): void {
  if (err instanceof AiConsentRequired) {
    res.status(403).json(AI_CONSENT_REQUIRED);
  } else if (err instanceof AiSubscriptionRequired) {
    res.status(403).json({ error: err.message, code: "SUBSCRIPTION_REQUIRED" });
  } else if (err instanceof AiNotConfiguredError) {
    res.status(503).json({ error: err.message, code: "AI_NOT_CONFIGURED" });
  } else if (err instanceof AiError) {
    res.status(502).json({ error: err.message, code: "AI_ERROR" });
  } else {
    console.error(label, err);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในระบบ ลองใหม่อีกครั้ง" });
  }
}

// ---------- low-level model plumbing ----------
type Usage = { input_tokens: number; output_tokens: number };
type Content = Anthropic.MessageParam["content"];
export type ImageInput = { media_type: string; data_base64: string };
/** Whose content a request carries: her consent is checked against this. */
export type AiUser = { db: DB; userId: string };

/** A single model call; may take a stricter retry instruction. */
export type ModelCall = (extraInstruction?: string) => Promise<{ text: string; usage: Usage }>;

/** Record token usage (the owner's AI cost). Never with a user_id: the record is not linked to her. */
export function logUsage(db: DB, purpose: string, usage: Usage): void {
  const saved = db.prepare(
    `INSERT INTO ai_usage (created_at, model, purpose, input_tokens, output_tokens)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(new Date().toISOString(), env.aiModel, purpose, usage.input_tokens, usage.output_tokens);
  recordAiDimensions(db, Number(saved.lastInsertRowid));
}

/**
 * The DeepSeek client. `fetch` is passed explicitly (every request goes through the global fetch,
 * which tests replace), and `authToken: null` so an Anthropic token set in the environment is
 * never sent to DeepSeek. The SDK also reads two more ANTHROPIC_* variables, both shut out here:
 * ANTHROPIC_LOG (at "debug" it logs every request BODY, her note and photos included) is overridden
 * by `logLevel: "off"` and a logger that drops everything; ANTHROPIC_CUSTOM_HEADERS (extra headers
 * on every request) is dropped by `sendOnlyKnownHeaders`. `maxRetries: 0`: the SDK never resends
 * by itself, because its retries would send her content again without asking whether she still
 * says yes; aiText retries on its own, checking her consent before every attempt.
 */
const SILENT = { debug() {}, info() {}, warn() {}, error() {} };
const SDK_HEADERS = new Set(["accept", "content-type", "content-length", "x-api-key", "anthropic-version", "user-agent"]);
function sendOnlyKnownHeaders(init: RequestInit | undefined): RequestInit | undefined {
  if (!init?.headers) return init;
  const headers = new Headers();
  new Headers(init.headers).forEach((value, name) => { if (SDK_HEADERS.has(name.toLowerCase())) headers.set(name, value); });
  return { ...init, headers };
}
function deepSeek(): Anthropic {
  if (!isAiConfigured()) throw new AiNotConfiguredError();
  return new Anthropic({
    apiKey: env.aiApiKey,
    authToken: null,
    baseURL: env.aiBaseUrl!,
    maxRetries: 0,
    logLevel: "off",
    logger: SILENT,
    defaultHeaders: {},
    fetch: (input, init) => globalThis.fetch(input, sendOnlyKnownHeaders(init)),
  });
}

/** At most this many extra attempts after a busy or failed answer, each waiting at most RETRY_WAIT_MAX_MS. */
export const AI_RETRIES = 2;
const RETRY_WAIT_MAX_MS = 10_000;

/** How long to wait before trying again, or null when the failure is not worth a second attempt. */
function retryWait(err: unknown, attempt: number): number | null {
  if (err instanceof Anthropic.APIUserAbortError) return null;
  const fallback = Math.min(RETRY_WAIT_MAX_MS, 500 * 2 ** attempt);
  if (err instanceof Anthropic.APIConnectionError) return fallback;
  if (!(err instanceof Anthropic.APIError) || err.status === undefined) return null;
  if (![408, 409, 429].includes(err.status) && err.status < 500) return null;
  const header = (name: string) => err.headers?.get?.(name) ?? null;
  const ms = Number(header("retry-after-ms"));
  if (header("retry-after-ms") !== null && Number.isFinite(ms) && ms >= 0) return Math.min(RETRY_WAIT_MAX_MS, ms);
  const s = Number(header("retry-after"));
  if (header("retry-after") !== null && Number.isFinite(s) && s >= 0) return Math.min(RETRY_WAIT_MAX_MS, s * 1000);
  return fallback;
}

// ---------- images: nothing hidden goes out ----------
// What counts as "hidden" (where and when it was taken, the camera, comments, anything after the
// image) is decided in ONE place, storedImages.ts, for what is stored and for what is sent here.
type ImageKind = ImageFormat | "other";
const imageKind = (buf: Buffer): ImageKind => imageFormat(buf) ?? "other";

/**
 * The image as it may leave the server: the same bytes when it carries nothing but pixels (photos
 * the app already re-made go out unchanged), otherwise turned upright and re-made without any
 * metadata. Never sends what it could not check: an unreadable image throws.
 */
async function cleanImage(buf: Buffer): Promise<{ data: Buffer; mediaType: string }> {
  let data = buf;
  if (hasHiddenDetails(buf)) {
    const kind = imageKind(buf);
    try {
      const pipeline = sharp(buf).rotate();
      data = kind === "jpeg" || kind === "png" || kind === "webp" ? await pipeline.toBuffer() : await pipeline.jpeg({ quality: 90 }).toBuffer();
    } catch {
      throw new AiError("อ่านรูปนี้ไม่ได้");
    }
    if (hasHiddenDetails(data)) throw new AiError("อ่านรูปนี้ไม่ได้");
  }
  const kind = imageKind(data);
  return { data, mediaType: kind === "other" ? "image/jpeg" : `image/${kind}` };
}

/** An image with its hidden details (EXIF/GPS, XMP, IPTC, comments) removed; unchanged if it had none. */
export async function aiImage(buf: Buffer): Promise<Buffer> {
  return (await cleanImage(buf)).data;
}

async function cleanContent(content: Content): Promise<Content> {
  if (typeof content === "string") return content;
  const out: Exclude<Content, string> = [];
  for (const block of content) {
    if (block.type === "image" && block.source.type === "base64") {
      const img = await cleanImage(Buffer.from(block.source.data, "base64"));
      out.push({ type: "image", source: { type: "base64", media_type: img.mediaType as "image/jpeg", data: img.data.toString("base64") } });
    } else if (block.type === "image") {
      throw new AiError("รูปต้องส่งจากเซิร์ฟเวอร์เท่านั้น"); // never a link for DeepSeek to fetch
    } else {
      out.push(block);
    }
  }
  return out;
}

/**
 * Send her content to DeepSeek (Anthropic-style messages) and return the text answer. Refuses
 * without her current yes, checked again right before the request leaves.
 */
export async function aiText(
  who: AiUser,
  purpose: string,
  content: Content,
  maxTokens: number,
  system: string = SYSTEM_PROMPT,
): Promise<{ text: string; usage: Usage }> {
  requireAiConsent(who.db, who.userId);
  if (!isAiConfigured()) throw new AiNotConfiguredError();
  const clean = await cleanContent(content);
  const client = deepSeek();
  let res: Anthropic.Message;
  for (let attempt = 0; ; attempt++) {
    requireAiConsent(who.db, who.userId); // still a yes at the moment it goes, every attempt
    try {
      res = await client.messages.stream({
        model: env.aiModel,
        max_tokens: aiMaxTokens(maxTokens),
        system,
        messages: [{ role: "user", content: clean }],
      }).finalMessage();
      break;
    } catch (err) {
      const wait = attempt < AI_RETRIES ? retryWait(err, attempt) : null;
      if (wait === null) throw err;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  const usage = { input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens };
  logUsage(who.db, purpose, usage);
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return { text, usage };
}

/**
 * DeepSeek's Chat Completions endpoint (JSON mode and reasoning effort, used to read drawn pages:
 * sketchModel.ts parses the stream). Same consent rule as aiText; images are cleaned the same way.
 */
export async function aiChatCompletions(
  who: AiUser,
  purpose: string,
  request: { system: string; prompt: string; images?: Buffer[]; effort: "high" | "max"; maxTokens: number; signal?: AbortSignal },
): Promise<Response> {
  void purpose; // usage is logged by the caller from the stream
  requireAiConsent(who.db, who.userId);
  if (!isAiConfigured()) throw new AiNotConfiguredError();
  const images = await Promise.all((request.images ?? []).map(cleanImage));
  requireAiConsent(who.db, who.userId); // still a yes at the moment it goes
  const url = env.aiBaseUrl!.replace(/\/anthropic\/?$/, "").replace(/\/$/, "") + "/chat/completions";
  return globalThis.fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${env.aiApiKey}`, "content-type": "application/json" },
    signal: request.signal,
    body: JSON.stringify({
      model: env.aiModel,
      reasoning_effort: request.effort,
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: aiMaxTokens(request.maxTokens),
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: request.system },
        {
          role: "user",
          content: [
            ...images.map((img) => ({ type: "image_url", image_url: { url: `data:${img.mediaType};base64,${img.data.toString("base64")}` } })),
            { type: "text", text: request.prompt },
          ],
        },
      ],
    }),
  });
}

/**
 * The DeepSeek client for OFFLINE SCRIPTS ONLY, on shared lecture content the owner prepared
 * (scripts/lecture-quiz-review.mjs). Never for a student's data: that goes through aiText.
 */
export function sharedContentAiClient(): Anthropic {
  return deepSeek();
}

/** Extract a JSON object from a model response (strips ``` fences / prose). */
function extractJson(raw: string): unknown {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  if (!text.startsWith("{")) {
    const brace = text.match(/\{[\s\S]*\}/);
    if (brace) text = brace[0];
  }
  return JSON.parse(text); // throws SyntaxError on bad JSON
}

/**
 * Call the model, validate against `schema`, and retry ONCE with a stricter
 * instruction if the first response is unusable. Injecting `call` makes this
 * easy to unit-test without hitting the API.
 */
export async function generateValidated<T>(
  call: ModelCall,
  schema: z.ZodType<T>,
  opts: { rejectCjk?: boolean; rejectForeign?: boolean } = {},
): Promise<T> {
  const parse = (raw: string): T => {
    const parsed = schema.parse(extractJson(raw));
    if (opts.rejectCjk && containsCjkKana(parsed)) {
      throw new Error("leaked_cjk");
    }
    if (opts.rejectForeign && containsLeakedForeign(parsed)) {
      throw new Error("leaked_foreign");
    }
    return parsed;
  };
  const describeValidationErr = (err: unknown): string => {
    if (err instanceof Error && (err.message === "leaked_cjk" || err.message === "leaked_foreign")) {
      return err.message;
    }
    if (err instanceof z.ZodError) {
      return `ZodError(${err.issues.slice(0, 4).map((i) => `${i.path.join(".") || "root"}:${i.code}`).join(",")})`;
    }
    if (err instanceof SyntaxError) return "SyntaxError(invalid_json)";
    return err instanceof Error ? err.name : "unknown";
  };
  const first = await call();
  try {
    return parse(first.text);
  } catch (err) {
    const firstReason = describeValidationErr(err);
    const retryHint = err instanceof Error && err.message === "leaked_cjk"
      ? "ห้ามมีตัวอักษรจีนหรือญี่ปุ่น หรือคำ/ตัวอักษรภาษาต่างประเทศอื่นปนในคำตอบ ใช้ภาษาไทยให้ถูกต้องครบถ้วน และตอบเป็น JSON ตาม schema ที่กำหนดเท่านั้น"
      : err instanceof Error && err.message === "leaked_foreign"
        ? "ห้ามมีคำหรือตัวอักษรภาษาต่างประเทศอื่น (เช่น อินโดนีเซีย มาเลย์ เวียดนาม เกาหลี รัสเซีย อาหรับ อินเดีย พม่า เขมร) หรือหมายเหตุแก้ไขข้อความปนในคำตอบภาษาไทย ใช้ภาษาไทยให้ถูกต้องครบถ้วน และตอบเป็น JSON ตาม schema ที่กำหนดเท่านั้น"
        : err instanceof z.ZodError
          ? `โปรดตอบกลับเป็น JSON ที่ถูกต้องตาม schema เท่านั้น (แก้ฟิลด์ที่ไม่ผ่านเกณฑ์: ${err.issues.slice(0, 3).map((i) => i.path.join(".") || "root").join(", ")}) ห้ามมีข้อความอื่นนอก JSON`
          : "โปรดตอบกลับเป็น JSON ที่ถูกต้องเท่านั้น ตาม schema ที่กำหนด ห้ามมีข้อความอื่นนอก JSON";
    const second = await call(retryHint);
    try {
      return parse(second.text);
    } catch (err2) {
      console.error(`[StudyOS][AI_VALIDATION] failed twice: first=${firstReason}, second=${describeValidationErr(err2)}`);
      throw new AiError();
    }
  }
}

// ============================================================
// Note learning (Phase 3)
// ============================================================
export const NoteLearningSchema = z.object({
  summary_md: z.string().min(1),
  key_terms: z.array(z.object({ term: z.string(), definition: z.string() })).default([]),
  mindmap_md: z.string().default(""),
  topics: z.array(z.string()).default([]),
});
export type NoteLearning = z.infer<typeof NoteLearningSchema>;

/** Kept for direct unit tests of the parser. */
export function parseNoteLearning(raw: string): NoteLearning {
  return NoteLearningSchema.parse(extractJson(raw));
}

export function generateNoteLearning(
  call: ModelCall,
  rejectCjk = false,
  rejectForeign = false,
): Promise<NoteLearning> {
  return generateValidated(call, NoteLearningSchema, { rejectCjk, rejectForeign });
}

const NOTE_JSON_INSTRUCTION = `จากเนื้อหาโน้ตด้านล่าง ให้สร้างสื่อช่วยเรียนภาษาไทยแบบง่าย (อธิบายเหมือนอายุ 12 ปี)
ตอบกลับเป็น JSON เท่านั้น ตาม schema นี้:
{
  "summary_md": "สรุปเป็นภาษาไทยง่าย ๆ ไม่เกิน 300 คำ (markdown ได้ ใช้ **คำสำคัญ** หรือ ==จุดสำคัญ== เน้นประเด็นหลักและนิยามสำคัญ)",
  "key_terms": [{"term": "คำศัพท์", "definition": "นิยามสั้น 1 บรรทัด"}],
  "mindmap_md": "mind map แบบ bullet ของ markdown",
  "topics": ["แท็กหัวข้อ"]
}
ใช้เฉพาะเนื้อหาในโน้ต ถ้ามีข้อมูลนอกโน้ตให้ใส่ป้าย [นอกโน้ต — ตรวจกับตำราก่อน]`;

export function noteModelCall(who: AiUser, input: { text?: string; images?: ImageInput[] }): ModelCall {
  return async (extra?: string) => {
    const content: Content = [];
    for (const img of input.images ?? []) {
      content.push({
        type: "image",
        source: { type: "base64", media_type: img.media_type as "image/jpeg", data: img.data_base64 },
      });
    }
    const noteText = input.text?.trim()
      ? `เนื้อหาโน้ต:\n${input.text.trim()}`
      : "เนื้อหาโน้ตอยู่ในรูปภาพด้านบน";
    content.push({
      type: "text",
      text: `${NOTE_JSON_INSTRUCTION}\n\n${noteText}${extra ? `\n\n${extra}` : ""}`,
    });
    return aiText(who, "note_learning", content, 2000);
  };
}

// ============================================================
// Course-wide summary (all notes in one course)
// ============================================================
export const CourseSummarySchema = z.object({
  summary_md: z.string().min(1),
  key_terms: z.array(z.object({ term: z.string(), definition: z.string() })).default([]),
  topics_covered: z.array(z.string()).default([]),
});
export type CourseSummary = z.infer<typeof CourseSummarySchema>;

export function generateCourseSummary(
  call: ModelCall,
  rejectCjk = false,
  rejectForeign = false,
): Promise<CourseSummary> {
  return generateValidated(call, CourseSummarySchema, { rejectCjk, rejectForeign });
}

const COURSE_SUMMARY_INSTRUCTION = `จากโน้ตทั้งหมดของวิชานี้ ให้สรุปเนื้อหารวมเป็นภาพรวมภาษาไทยง่าย ๆ (อธิบายเหมือนอายุ 12 ปี)
ตอบกลับเป็น JSON เท่านั้น ตาม schema นี้:
{
  "summary_md": "สรุปรวมเนื้อหาทั้งหมดของวิชา (markdown ได้ ไม่เกิน 600 คำ) แบ่งหัวข้อชัดเจน ใช้ **คำสำคัญ** หรือ ==จุดสำคัญ== เน้นหลักการและนิยามสำคัญ",
  "key_terms": [{"term": "คำศัพท์สำคัญ", "definition": "นิยามสั้น"}],
  "topics_covered": ["หัวข้อที่ครอบคลุม"]
}
ใช้เฉพาะเนื้อหาในโน้ต ถ้ามีข้อมูลนอกโน้ตให้ใส่ป้าย [นอกโน้ต — ตรวจกับตำราก่อน]`;

export function courseSummaryModelCall(who: AiUser, notesText: string): ModelCall {
  return async (extra?: string) => {
    const content: Content = [
      {
        type: "text",
        text: `${COURSE_SUMMARY_INSTRUCTION}\n\n${notesText}${extra ? `\n\n${extra}` : ""}`,
      },
    ];
    return aiText(who, "course_summary", content, 4000);
  };
}

// ============================================================
// Quiz generation (Phase 4)
// ============================================================
/** Clear references to answer positions cannot survive shuffling. Keep this deliberately narrow:
 * ordinary decimals, names with initials and mathematical variables are valid answer content. */
function positionalQuizChoice(choice: string): boolean {
  return /\b(?:all|none|both|neither)\s+(?:of\s+)?(?:the\s+)?(?:above|below)(?=$|[\s,.!?;:()])/i.test(choice)
    || /^(?:ถูกทุกข้อ(?:ข้างต้น|ที่กล่าวมา(?:ข้างต้น)?)?|ถูกต้องทุกข้อ|ทุกข้อถูกต้อง|ไม่มีข้อใดถูก(?:ต้อง)?|ไม่มีข้อใดข้างต้นถูก(?:ต้อง)?|ทั้งหมด(?:ที่กล่าวมา)?ข้างต้น|ทุกข้อ(?:ที่กล่าวมา)?ข้างต้น)(?=$|[\s,.!ฯ:—-])/.test(choice)
    || /^(?:both\s+)?(?:options?|choices?|answers?)\s+[A-D1-4]\s*(?:[+&,/]|and|or)\s*(?:(?:options?|choices?|answers?)\s*)?[A-D1-4](?:\s+(?:only|are\s+(?:correct|incorrect)))?[.!]?$/i.test(choice)
    || /^(?:ถูก(?:ต้อง)?(?:ทั้ง)?\s*)?(?:ข้อ|ตัวเลือก)\s*[กขคงA-D1-4]\s*(?:และ|กับ|หรือ|[+&,/])\s*(?:(?:ข้อ|ตัวเลือก)\s*)?[กขคงA-D1-4](?:\s*(?:เท่านั้น|ถูก(?:ต้อง)?))?[.!ฯ]?$/i.test(choice);
}
function labelledQuizChoices(choices: string[]): boolean {
  // A single explicit bracket/parenthesis label is unambiguous; "A. Smith" is not.
  if (choices.some(choice => /^(?:\([A-Da-dกขคง1-4]\)|[A-Da-dกขคง1-4]\))\s*\S/.test(choice)
    || /^(?:(?:option|choice|answer)\s+[A-D1-4]|(?:ข้อ|ตัวเลือก)\s*[กขคงA-D1-4])\s*[:.)-]\s*\S/i.test(choice))) return true;
  const labels = choices.map(choice => /^([A-Da-dกขคง1-4])\.\s+\S/.exec(choice)?.[1].toUpperCase());
  return choices.length === 4 && ['ABCD', 'กขคง', '1234'].some(sequence => labels.every((label, index) => label === sequence[index]));
}

export const GeneratedQuestionSchema = z.object({
  topic: z.string().default(""),
  question: z.string().min(1),
  type: z.enum(["short", "mcq"]),
  choices: z.array(z.string().trim()).default([]),
  model_answer: z.string().trim().min(1),
  explanation: z.string().trim().max(1000).optional(),
}).superRefine((question, ctx) => {
  if (question.type !== "mcq") return;
  if (!question.explanation?.trim()) {
    ctx.addIssue({ code: "custom", path: ["explanation"], message: "MCQs require a nonempty explanation based on the supplied source; explain briefly why the answer is correct" });
  }
  if (question.choices.length !== 4 || question.choices.some(choice => !choice) || new Set(question.choices).size !== 4) {
    ctx.addIssue({ code: "custom", path: ["choices"], message: "MCQs require four nonempty, distinct choices" });
  }
  if (question.choices.some(positionalQuizChoice) || labelledQuizChoices(question.choices)) {
    ctx.addIssue({ code: "custom", path: ["choices"], message: "Choices must have no position labels or references to other answer options; write each answer independently" });
  }
  if (!question.choices.includes(question.model_answer)) {
    ctx.addIssue({ code: "custom", path: ["model_answer"], message: "The answer must exactly match one choice" });
  }
});
export const QuestionsSchema = z.object({
  questions: z.array(GeneratedQuestionSchema).min(1),
});
export type GeneratedQuestion = z.infer<typeof GeneratedQuestionSchema>;

export type QuizFormat = "mixed" | "mcq" | "short";

export function parseQuizFormat(raw: unknown): QuizFormat {
  return raw === "mcq" || raw === "short" ? raw : "mixed";
}

export function quizFormatInstruction(format: QuizFormat): string {
  if (format === "mcq") return 'ทุกข้อต้องเป็นปรนัย 4 ตัวเลือก (type "mcq") เท่านั้น ห้ามออกข้ออัตนัย';
  if (format === "short") return 'ทุกข้อต้องเป็นอัตนัยสั้น (type "short") เท่านั้น ห้ามออกข้อปรนัย';
  return 'ผสมแบบอัตนัยสั้น (type "short") และปรนัย 4 ตัวเลือก (type "mcq")';
}

export function questionsSchemaForFormat<T extends z.ZodType<GeneratedQuestion>>(
  format: QuizFormat,
  itemSchema: T = GeneratedQuestionSchema as unknown as T,
) {
  return z.object({
    questions: z.array(itemSchema).min(1),
  }).superRefine((data, ctx) => {
    if (format === "mixed") return;
    data.questions.forEach((q, idx) => {
      if (q.type !== format) {
        ctx.addIssue({
          code: "custom",
          path: ["questions", idx, "type"],
          message: `All questions must have type "${format}"`,
        });
      }
    });
  });
}

export function parseQuestions(raw: string) {
  return QuestionsSchema.parse(extractJson(raw));
}

export function generateQuestions(
  call: ModelCall,
  format: QuizFormat = "mixed",
  rejectCjk = false,
  rejectForeign = false,
) {
  return generateValidated(call, questionsSchemaForFormat(format), { rejectCjk, rejectForeign });
}

export function quizModelCall(
  who: AiUser,
  input: { sourceText: string; count: number; type?: QuizFormat },
): ModelCall {
  const format = parseQuizFormat(input.type);
  const exampleRows = [
    ...(format !== "mcq" ? ['  {"topic":"หัวข้อ","question":"คำถาม","type":"short","choices":[],"model_answer":"คำตอบที่ถูก"}'] : []),
    ...(format !== "short" ? ['  {"topic":"หัวข้อ","question":"คำถาม","type":"mcq","choices":["ตัวเลือก1","ตัวเลือก2","ตัวเลือก3","ตัวเลือก4"],"model_answer":"ข้อความตัวเลือกที่ถูก (ต้องตรงกับใน choices ข้อใดข้อหนึ่ง)","explanation":"เหตุผลสั้น ๆ ที่อ้างอิงเนื้อหาค่ะ"}'] : []),
  ].join(",\n");
  const instruction = `สร้างชุดคำถามทบทวน ${input.count} ข้อ จากเนื้อหาด้านล่าง
${quizFormatInstruction(format)}
ตัวเลือกปรนัยต้องไม่ซ้ำกัน ไม่ใส่อักษรหรือเลขกำกับตัวเลือก และห้ามอ้างตำแหน่งตัวเลือก เช่น "ข้อ ก" หรือ "ทั้งหมดข้างต้น" เพราะระบบจะสลับลำดับตัวเลือก
เพิ่ม explanation ภาษาไทยสั้น ๆ 1 ประโยค อธิบายเหตุผลที่คำตอบถูกจากเนื้อหาที่ให้ ใช้น้ำเสียงสุภาพลงท้ายค่ะเมื่อตอบนักศึกษา ระบบจะแสดงหลังตอบแล้วเท่านั้น
ตอบกลับเป็น JSON เท่านั้น:
{ "questions": [
${exampleRows}
]}
ใช้เฉพาะเนื้อหาที่ให้ ถ้าออกนอกเนื้อหาให้ใส่ [นอกโน้ต — ตรวจกับตำราก่อน]`;
  return async (extra?: string) => {
    const content: Content = [
      { type: "text", text: `${instruction}\n\nเนื้อหา:\n${input.sourceText}${extra ? `\n\n${extra}` : ""}` },
    ];
    return aiText(who, "quiz_gen", content, 3000);
  };
}

// ============================================================
// Answer grading (Phase 4)
// ============================================================
export const GradeSchema = z.object({
  score: z.number().int().min(0).max(2),
  feedback: z.string().default(""),
});
export type Grade = z.infer<typeof GradeSchema>;

export function parseGrade(raw: string): Grade {
  return GradeSchema.parse(extractJson(raw));
}

export function gradeAnswer(
  call: ModelCall,
  rejectCjk = false,
  rejectForeign = false,
): Promise<Grade> {
  return generateValidated(call, GradeSchema, { rejectCjk, rejectForeign });
}

export function gradeModelCall(
  who: AiUser,
  input: { question: string; modelAnswer: string; myAnswer: string; topic?: string },
): ModelCall {
  const instruction = `ตรวจคำตอบของนักศึกษาแล้วให้คะแนน 0, 1 หรือ 2
(0 = ผิดหรือไม่ตอบ, 1 = ถูกบางส่วน, 2 = ถูกครบถ้วน)
พร้อม feedback ภาษาไทยสั้น ๆ บอกจุดที่ขาดหรือควรเสริม โดยอ้างอิงเฉลย
ตอบกลับเป็น JSON เท่านั้น: {"score": 0, "feedback": "..."}`;
  return async (extra?: string) => {
    const content: Content = [
      {
        type: "text",
        text: `${instruction}

คำถาม: ${input.question}
เฉลย: ${input.modelAnswer}
คำตอบของนักศึกษา: ${input.myAnswer || "(ไม่ได้ตอบ)"}${extra ? `\n\n${extra}` : ""}`,
      },
    ];
    return aiText(who, "grade", content, 600);
  };
}
