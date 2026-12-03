/**
 * The privacy notice (owner 2026-12-02, decision 14): shown in the app at her first sign-in and again
 * whenever the policy version changes (client/src/components/PrivacyNotice.tsx); her acknowledgement
 * is stored with the version, the language she read it in, and when (migration 063). Nothing else is
 * stored: no IP address, no device.
 *
 * ENFORCED HERE, not only on the screen: `noticeGate()` sits right after requireAuth in index.ts, so
 * every signed-in /api route answers 403 PRIVACY_NOTICE_REQUIRED until she has acknowledged the
 * current version and text (POLICY_SHA256). In production only once the text is final and the app
 * served shows it (noticeState). What she must be able to do WITHOUT accepting a new policy is exempt
 * (NOTICE_EXEMPT): acknowledge it, read what she acknowledged, delete her account, and turn
 * notifications off; and her own reminders keep reaching her phone (the service worker asks
 * /push/pending when a push wakes it). Signing out and everything else under /api/auth is before
 * requireAuth and never gated; so are the calendar feed (/cal/…) and the public pages.
 */
import { Router, type Request, type RequestHandler } from "express";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DB } from "./db.js";
import { recordNoticeAck } from "./deletionJournal.js";

/**
 * The policy version in force: a copy of POLICY_VERSION in client/src/legal/policy.ts, which the
 * server cannot import. server/test/legalPages.test.ts fails if the two differ.
 */
export const POLICY_VERSION = "2026-12-07"; // @policy-version

/**
 * The fingerprint (sha256) of the exact texts of that version: a copy of the last POLICY_HISTORY
 * entry's sha256 in client/src/legal/policy.ts (the same test keeps them equal). Her acknowledgement
 * is stored WITH it and counts only while it matches: any change to the wording, even under the same
 * version, asks everyone again, so the record never says she read a text she was not shown.
 */
export const POLICY_SHA256 = "5023d069748dbac16e52c44ce909639e3fa00085b3e0e795b9c57124f619dc62"; // @policy-sha256

/**
 * A copy of POLICY_STATUS in client/src/legal/policy.ts (the same test keeps them equal): while it is
 * "interim" the wording is not the owner's approved text, and a production server neither asks for
 * nor records an acknowledgement (noticeState).
 */
export const POLICY_STATUS: "interim" | "final" = "interim"; // @policy-status

/** Written by the build beside the app (client/vite.config.ts): the notice that build shows. */
export const BUILD_POLICY_FILE = "build-policy.json";

export type NoticeState = { live: true } | { live: false; reason: string };

/**
 * May the notice be asked for and recorded on this server? Outside production: always (tests, local
 * copies). In production only when (1) the wording is the owner's FINAL text, and (2) the app this
 * server hands out (client/dist) was built with exactly this version and text (BUILD_POLICY_FILE).
 * So a restart between a `git pull` and a build, or an old build left in place, never locks every
 * student behind a notice their app cannot show, and an interim text is never recorded as
 * acknowledged. When it may not, nobody is asked (the gate is open, /auth/me says notice_ok) and
 * nothing is recorded (POST answers 503 NOTICE_NOT_PUBLISHED); index.ts says why at every start.
 */
export function noticeState(opts: { production: boolean; clientDist: string; status?: "interim" | "final" }): NoticeState {
  if (!opts.production) return { live: true };
  if ((opts.status ?? POLICY_STATUS) !== "final") {
    return { live: false, reason: "the privacy policy is INTERIM (client/src/legal/policy.ts POLICY_STATUS)" };
  }
  const built = readBuildPolicy(opts.clientDist);
  if (!built || built.version !== POLICY_VERSION || built.sha256 !== POLICY_SHA256) {
    return { live: false, reason: "the app being served (client/dist) was not built with this policy version and text: build it again (deploy/update.sh)" };
  }
  return { live: true };
}

function readBuildPolicy(clientDist: string): { version?: unknown; sha256?: unknown } | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(clientDist, BUILD_POLICY_FILE), "utf8"));
    return parsed && typeof parsed === "object" ? (parsed as { version?: unknown; sha256?: unknown }) : null;
  } catch {
    return null;
  }
}

let state: NoticeState = { live: true };
/** Set once at start (index.ts), from noticeState. */
export function setNoticeState(next: NoticeState): void { state = next; }
/** Is the notice asked for and recorded on this server now? */
export function noticeLive(): boolean { return state.live; }

/** Signed-in routes reachable before the current notice is acknowledged (paths under /api). */
export const NOTICE_EXEMPT: readonly string[] = [
  "/privacy/notice", // read it, and acknowledge it
  "/account/delete", // leave instead (accountDelete.ts): never behind a new policy
  "/push/unsubscribe", // stop notifications on this device
  "/push/pending", // her own reminders, asked for by the service worker when a push arrives
];

/**
 * Also reachable before the notice: reading her AI answer and WITHDRAWING it (PUT with allow:false).
 * Withdrawing consent never waits for new terms to be accepted (PDPA s.19: at any time, as easily as
 * it was given). Saying yes to AI is not exempt.
 */
export function exemptFromNotice(req: Pick<Request, "path" | "method" | "body">): boolean {
  if (NOTICE_EXEMPT.includes(req.path)) return true;
  if (req.path !== "/ai/consent") return false;
  if (req.method === "GET") return true;
  return req.method === "PUT" && (req.body as { allow?: unknown } | undefined)?.allow === false;
}

export const PRIVACY_NOTICE_REQUIRED = {
  code: "PRIVACY_NOTICE_REQUIRED",
  error: "อ่านประกาศความเป็นส่วนตัวก่อนใช้งาน",
} as const;

/** Every signed-in /api route waits for her acknowledgement of the current notice (see the top of this file). */
export function noticeGate(): RequestHandler {
  return (req, res, next) => {
    const user = req.user as { notice_ok?: number | boolean } | undefined;
    if (!user || !noticeLive() || user.notice_ok || exemptFromNotice(req)) return next();
    res.status(403).json({ ...PRIVACY_NOTICE_REQUIRED, version: POLICY_VERSION, sha256: POLICY_SHA256 });
  };
}

/**
 * Record that she acknowledged `version` of the text with fingerprint `sha256` (in `lang`). The FIRST
 * time is kept; a repeat changes nothing. Our record of the email about an unread notice goes at the
 * same moment (noticeFollowUp.ts; privacy policy section 6).
 */
export function ackNotice(db: DB, userId: string, version: string, lang: "th" | "en", now = new Date(), sha256: string = POLICY_SHA256): void {
  const added = db.transaction(() => {
    const changes = db.prepare("INSERT OR IGNORE INTO privacy_notice_acks (user_id, version, text_sha256, lang, acked_at) VALUES (?, ?, ?, ?, ?)")
      .run(userId, version, sha256, lang, now.toISOString()).changes;
    db.prepare("DELETE FROM notice_follow_ups WHERE user_id = ?").run(userId);
    return changes;
  })();
  // Also beside the database: a restored backup keeps her acknowledgement (deletionJournal.ts).
  if (added) recordNoticeAck(userId, { version, sha256, lang, at: now });
}

type Ack = { version: string; lang: "th" | "en"; acked_at: string };

export function noticeAcks(db: DB, userId: string): Ack[] {
  return db.prepare("SELECT version, lang, acked_at FROM privacy_notice_acks WHERE user_id = ? ORDER BY version DESC, acked_at DESC")
    .all(userId) as Ack[];
}

export function createPrivacyNoticeRouter(db: DB): Router {
  const router = Router();

  // The version in force and what she acknowledged (Settings → Privacy shows the latest).
  router.get("/privacy/notice", (req, res) => {
    res.json({ version: POLICY_VERSION, live: noticeLive(), acks: noticeAcks(db, req.user!.id) });
  });

  // "I've read this, continue". Only for the version AND text in force (the page sends the
  // fingerprint of the text it showed): a page loaded before a change cannot record an
  // acknowledgement of text she was not shown. Never while the notice is not live (noticeState).
  router.post("/privacy/notice", (req, res) => {
    if (!noticeLive()) return res.status(503).json({ code: "NOTICE_NOT_PUBLISHED", error: "ยังไม่มีประกาศความเป็นส่วนตัวที่ใช้จริง" });
    const { version, lang, sha256 } = (req.body ?? {}) as { version?: unknown; lang?: unknown; sha256?: unknown };
    if (lang !== "th" && lang !== "en") return res.status(400).json({ code: "BAD_LANG", error: "ภาษาไม่ถูกต้อง" });
    if (version !== POLICY_VERSION || sha256 !== POLICY_SHA256) {
      return res.status(409).json({ code: "NOTICE_VERSION_CHANGED", error: "ประกาศความเป็นส่วนตัวเปลี่ยนแล้ว โหลดหน้าใหม่", version: POLICY_VERSION });
    }
    ackNotice(db, req.user!.id, version, lang, new Date(), sha256);
    const ack = db.prepare("SELECT acked_at FROM privacy_notice_acks WHERE user_id = ? AND version = ? AND text_sha256 = ?")
      .get(req.user!.id, version, sha256) as { acked_at: string };
    res.json({ ok: true, version, acked_at: ack.acked_at });
  });

  return router;
}
