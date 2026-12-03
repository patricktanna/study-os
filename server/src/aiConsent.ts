/**
 * Her answer to the AI notice (owner 2026-12-02, decision 2). Before any of a student's content is
 * sent to DeepSeek she sees the notice (client/src/components/AiConsent.tsx: what is sent, to whom,
 * that its servers are outside Thailand, why, that it is optional) and says yes or no; Settings → AI
 * study help changes it at any time.
 *
 * The SERVER enforces it: ai.ts checks `hasAiConsent` at the moment it sends (so queued work stops
 * after she withdraws), explicit AI routes answer 403 AI_CONSENT_REQUIRED, automatic AI work skips.
 * A yes counts only for the notice version the app shows now (AI_CONSENT_VERSION): a yes to older
 * text is "ask" again. Legal ground: consent (PDPA s.19), including the transfer outside Thailand
 * (s.28, by consent). A yes also carries her age answer (PDPA s.20: a minor is under 20): "20 or
 * older", or "under 20, and a parent or guardian has read this and agrees"; a yes without it is
 * refused (400 AI_AGE_REQUIRED). Stored: the answer, the version, the age answer, when; no IP
 * address, no device, no date of birth.
 *
 * This file must not import ai.ts (ai.ts imports it).
 */
import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { env } from "./env.js";
import { recordAiWithdrawal } from "./deletionJournal.js";

/**
 * The version of the AI notice the app shows. Bump it (and AI_NOTICE_VERSION in
 * client/src/components/AiConsent.tsx, and AI_NOTICE_FINGERPRINT below) whenever any ai.consent.*
 * text in client/src/i18n.tsx changes: everyone is then asked again. server/test/aiGateway.test.ts
 * fails until all three agree with the text.
 */
export const AI_CONSENT_VERSION = 2;

/** sha256 of the ai.consent.* texts this version was written for (see aiGateway.test.ts). */
export const AI_NOTICE_FINGERPRINT = "43ac06ca017110122c77a9f3858795d401f7f28ab6872acd68bf7ec60e5f5b32";

/**
 * Her age answer with a yes (migration 065). Version 2 of the notice asks it: under 20 is a minor
 * in Thailand (PDPA s.20 with the Civil and Commercial Code s.19).
 */
export const AGE_ANSWERS = ["20_or_older", "under_20_guardian_agrees"] as const;
export type AgeAnswer = (typeof AGE_ANSWERS)[number];

export type AiConsentState = "ask" | "on" | "off";

/** Thrown when her content would go to AI without a current yes. Routes answer AI_CONSENT_REQUIRED. */
export class AiConsentRequired extends Error {
  readonly code = "AI_CONSENT_REQUIRED";
  constructor() {
    super("AI consent required");
    this.name = "AiConsentRequired";
  }
}

/** The 403 body. The Thai text names where to turn AI on, for an old cached page that cannot ask. */
export const AI_CONSENT_REQUIRED = {
  code: "AI_CONSENT_REQUIRED",
  error: "ต้องเปิด AI ช่วยเรียนก่อน (ตั้งค่า → AI ช่วยเรียน)",
} as const;

type Row = { allowed: number; version: number; decided_at: string; granted_at: string | null; withdrawn_at: string | null };

export type AiConsent = {
  state: AiConsentState;
  /** She said yes to an older notice: she is asked again. */
  changed: boolean;
  version: number;
  decided_at: string | null;
  granted_at: string | null;
  withdrawn_at: string | null;
};

/** Her current answer: no row = "ask"; a no = "off"; a yes to this version = "on"; a yes to another = "ask". */
export function aiConsent(db: DB, userId: string): AiConsent {
  const row = db
    .prepare("SELECT allowed, version, decided_at, granted_at, withdrawn_at FROM ai_consent WHERE user_id = ?")
    .get(userId) as Row | undefined;
  const base = { version: AI_CONSENT_VERSION, decided_at: row?.decided_at ?? null, granted_at: row?.granted_at ?? null, withdrawn_at: row?.withdrawn_at ?? null };
  if (!row) return { state: "ask", changed: false, ...base };
  if (row.allowed !== 1) return { state: "off", changed: false, ...base };
  if (row.version !== AI_CONSENT_VERSION) return { state: "ask", changed: true, ...base };
  return { state: "on", changed: false, ...base };
}

/** True only with a yes to the notice the app shows now. */
export function hasAiConsent(db: DB, userId: string): boolean {
  return aiConsent(db, userId).state === "on";
}

export function requireAiConsent(db: DB, userId: string): void {
  if (!hasAiConsent(db, userId)) throw new AiConsentRequired();
}

/**
 * Store her answer. A yes records when it was given and clears any withdrawal; a no keeps when she
 * last said yes and records when she withdrew (only if she had said yes).
 */
export function setAiConsent(db: DB, userId: string, allow: boolean, version: number, now = new Date(), age: AgeAnswer | null = null): void {
  const at = now.toISOString();
  const ageAnswer = allow ? age : null;
  db.transaction(() => {
    storeAnswer(db, userId, allow, version, at, ageAnswer);
    // The history (never changed afterwards): what she said, to which notice, her age answer, when.
    db.prepare("INSERT INTO ai_consent_events (user_id, allowed, version, at, age) VALUES (?, ?, ?, ?, ?)").run(userId, allow ? 1 : 0, version, at, ageAnswer);
  })();
}

/** Her answers in order, oldest first: when each yes began and each no ended it. */
export function aiConsentHistory(db: DB, userId: string): { allowed: number; version: number; at: string; age: AgeAnswer | null }[] {
  return db.prepare("SELECT allowed, version, at, age FROM ai_consent_events WHERE user_id = ? ORDER BY at, id").all(userId) as
    { allowed: number; version: number; at: string; age: AgeAnswer | null }[];
}

function storeAnswer(db: DB, userId: string, allow: boolean, version: number, at: string, age: AgeAnswer | null): void {
  if (allow) {
    db.prepare(
      `INSERT INTO ai_consent (user_id, allowed, version, decided_at, granted_at, withdrawn_at, age) VALUES (?, 1, ?, ?, ?, NULL, ?)
       ON CONFLICT(user_id) DO UPDATE SET allowed = 1, version = excluded.version, decided_at = excluded.decided_at,
         granted_at = excluded.granted_at, withdrawn_at = NULL, age = excluded.age`,
    ).run(userId, version, at, at, age);
  } else {
    db.prepare(
      `INSERT INTO ai_consent (user_id, allowed, version, decided_at) VALUES (?, 0, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         withdrawn_at = CASE WHEN ai_consent.allowed = 1 THEN excluded.decided_at ELSE ai_consent.withdrawn_at END,
         allowed = 0, version = excluded.version, decided_at = excluded.decided_at`,
    ).run(userId, version, at);
  }
}

const Answer = z.object({ allow: z.boolean(), version: z.number().int().positive(), age: z.enum(AGE_ANSWERS).optional() });

/**
 * GET /api/ai/consent: her answer, and whether this server has AI at all (`available`: without it
 * the app never asks). PUT /api/ai/consent { allow, version, age }: a yes must be to the version
 * shown now (409 AI_CONSENT_VERSION otherwise, nothing stored: an old cached page cannot record
 * consent to text she did not see) and carry her age answer (400 AI_AGE_REQUIRED otherwise); a no
 * is always accepted, so withdrawing never fails.
 */
export function createAiConsentRouter(db: DB, available: () => boolean = () => !!env.aiApiKey && !!env.aiBaseUrl): Router {
  const router = Router();
  router.get("/ai/consent", (req, res) => {
    res.json({ ...aiConsent(db, req.user!.id), available: available() });
  });
  router.put("/ai/consent", (req, res) => {
    const body = Answer.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "ข้อมูลไม่ถูกต้อง" });
    if (body.data.allow && body.data.version !== AI_CONSENT_VERSION) {
      return res.status(409).json({ code: "AI_CONSENT_VERSION", version: AI_CONSENT_VERSION, error: "ข้อความเรื่อง AI เปลี่ยนแล้ว โหลดหน้าใหม่" });
    }
    if (body.data.allow && !body.data.age) {
      return res.status(400).json({ code: "AI_AGE_REQUIRED", error: "เลือกอายุของคุณก่อนใช้ AI" });
    }
    // A "no" is done again at start if an older copy of the database comes back (deletionJournal.ts).
    // The line carries the time of the yes it ends, as Reset's does: a yes stored while the clock was
    // ahead is dated after the line, and would otherwise come back with that copy.
    const now = new Date();
    const endedYes = body.data.allow ? undefined
      : db.prepare("SELECT granted_at FROM ai_consent WHERE user_id = ? AND allowed = 1").get(req.user!.id) as { granted_at: string | null } | undefined;
    setAiConsent(db, req.user!.id, body.data.allow, body.data.version, now, body.data.age ?? null);
    if (!body.data.allow) recordAiWithdrawal(req.user!.id, now, endedYes?.granted_at);
    res.json({ ...aiConsent(db, req.user!.id), available: available() });
  });
  return router;
}
