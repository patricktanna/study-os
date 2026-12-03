/**
 * One-time download addresses, for the Android app (owner 2026-12-02, decision 4(m)).
 *
 * Android's web view cannot save a file by itself: it hands the file's address to Android's
 * download manager, which is ANOTHER app. Before this, the Android app gave the download manager
 * the web view's cookies with the address, so another app held her 30-day sign-in to fetch one
 * file. Now the page asks for a one-time address instead (POST /api/downloads, signed in), and the
 * app's AppDownload plugin gives the download manager only that address, with no cookie at all
 * (native/android/.../AppDownloadPlugin.java, client/src/appDownload.ts).
 *
 * An address:
 *  - is for ONE file of ONE account (the kind is fixed when it is made);
 *  - works ONCE: the first GET spends it, whatever the answer;
 *  - works for TWO MINUTES;
 *  - is built from her data at the moment it is fetched, so after Reset or Delete it answers 404,
 *    and it never answers for an account that no longer exists.
 * The addresses are 32 random bytes, kept in memory and only as their SHA-256 (like the sign-in
 * hand-off codes, appSignIn.ts): never in the database, never in a backup, never logged. A restart
 * forgets them, and she taps again.
 *
 * The Android web view must never be the one to fetch an address: it requests a download address
 * itself before it calls the app's download listener, which would spend it. That is why the page
 * passes the address to the plugin, and MainActivity's listener refuses every download.
 *
 * A new kind of file the server makes for her to save is added to DOWNLOADS, and the page offers
 * it through ServerFileLink (client/src/components/ServerFile.tsx); server/test/androidWebView.test.ts
 * holds both to that.
 */
import { createHash, randomBytes } from "node:crypto";
import { Router, type RequestHandler } from "express";
import type { DB } from "./db.js";
import { studyPlanIcs, STUDY_PLAN_ICS_FILE } from "./studyplan.js";

export const DOWNLOAD_TTL_MS = 2 * 60 * 1000;
/** Where a one-time address lives, under the app's own address (and BASE_PATH). */
export const DOWNLOAD_PATH = "/api/dl/";
/** 32 random bytes, base64url: always 43 characters. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type DownloadKind = "studyplan.ics";
export type ServerFile = { body: string; type: string; name: string };

/** Every file the server makes for her to save. Each builds it from her data now, or null when there is nothing to save. */
export const DOWNLOADS: Record<DownloadKind, (db: DB, userId: string) => ServerFile | null> = {
  "studyplan.ics": (db, userId) => {
    const body = studyPlanIcs(db, userId);
    return body === null ? null : { body, type: "text/calendar; charset=utf-8", name: STUDY_PLAN_ICS_FILE };
  },
};

/** A kind the server knows, and never an inherited name such as "__proto__" or "toString". */
export function isDownloadKind(value: unknown): value is DownloadKind {
  return typeof value === "string" && Object.hasOwn(DOWNLOADS, value);
}

export interface DownloadLinks {
  /** A new one-time token for this file of this account. */
  issue(userId: string, kind: DownloadKind, now?: number): string;
  /** Whose file the token is for, without spending it (HEAD), or null. */
  peek(token: unknown, now?: number): { userId: string; kind: DownloadKind } | null;
  /** Whose file the token is for, or null. Whatever the answer, the token is spent. */
  take(token: unknown, now?: number): { userId: string; kind: DownloadKind } | null;
  /** Forget every open token of this account. */
  forgetUser(userId: string): void;
  readonly size: number;
}

export function createDownloadLinks(ttlMs = DOWNLOAD_TTL_MS, max = 2000, perUser = 5): DownloadLinks {
  const open = new Map<string, { userId: string; kind: DownloadKind; expires: number }>();
  const key = (token: string) => createHash("sha256").update(token).digest("hex");
  const sweep = (now: number) => {
    for (const [k, v] of open) if (v.expires <= now) open.delete(k);
  };
  const look = (token: unknown, now: number, spend: boolean) => {
    if (typeof token !== "string" || !TOKEN.test(token)) return null;
    const k = key(token);
    const entry = open.get(k);
    if (!entry) return null;
    if (spend) open.delete(k); // one try only, right or wrong
    if (entry.expires <= now) {
      open.delete(k);
      return null;
    }
    return { userId: entry.userId, kind: entry.kind };
  };

  return {
    issue(userId, kind, now = Date.now()) {
      if (!isDownloadKind(kind)) throw new Error("not a download kind");
      sweep(now);
      // At most `perUser` open addresses per account: her oldest goes first.
      const hers = [...open].filter(([, v]) => v.userId === userId).map(([k]) => k);
      while (hers.length >= perUser) open.delete(hers.shift()!);
      // A flood must not grow the map without end: the oldest of anyone's goes.
      while (open.size >= max) open.delete(open.keys().next().value!);
      const token = randomBytes(32).toString("base64url");
      open.set(key(token), { userId, kind, expires: now + ttlMs });
      return token;
    },
    peek: (token, now = Date.now()) => look(token, now, false),
    take: (token, now = Date.now()) => look(token, now, true),
    forgetUser(userId) {
      for (const [k, v] of open) if (v.userId === userId) open.delete(k);
    },
    get size() {
      return open.size;
    },
  };
}

/**
 * POST /api/downloads { kind } (signed in, behind the privacy-notice gate): a one-time address for
 * one of her files. 404 NOTHING_TO_SAVE when there is nothing to save now (no active study plan).
 */
export function createDownloadRouter(db: DB, links: DownloadLinks): Router {
  const router = Router();
  router.post("/downloads", (req, res) => {
    const kind: unknown = req.body?.kind;
    if (!isDownloadKind(kind)) {
      res.status(400).json({ code: "BAD_KIND", error: "ไม่รู้จักไฟล์นี้" });
      return;
    }
    const userId = req.user!.id;
    const file = DOWNLOADS[kind](db, userId);
    if (!file) {
      res.status(404).json({ code: "NOTHING_TO_SAVE", error: "ยังไม่มีอะไรให้บันทึก" });
      return;
    }
    res.json({ path: DOWNLOAD_PATH + links.issue(userId, kind), name: file.name });
  });
  return router;
}

/**
 * GET (and HEAD) /api/dl/:token: PUBLIC, mounted before sign-in, because the download manager has
 * no session. The token is the key. HEAD looks without spending it; GET spends it.
 */
export function serveDownload(db: DB, links: DownloadLinks): RequestHandler {
  return (req, res) => {
    const head = req.method === "HEAD";
    const notFound = () => {
      res.status(404).set("Cache-Control", "no-store").type("text/plain").send("not found");
    };
    const token = req.params.token;
    const entry = head ? links.peek(token) : links.take(token);
    if (!entry) return notFound();
    // Her account still exists (an address made just before Delete answers nothing).
    if (!db.prepare("SELECT 1 FROM users WHERE id = ?").get(entry.userId)) return notFound();
    let file: ServerFile | null;
    try {
      file = DOWNLOADS[entry.kind](db, entry.userId);
    } catch (err) {
      // The message only: never the address (it is the key) or anything of hers.
      console.error("[StudyOS] download failed:", err instanceof Error ? err.message : "unknown error");
      res.status(500).set("Cache-Control", "no-store").type("text/plain").send("error");
      return;
    }
    if (!file) return notFound();
    const body = Buffer.from(file.body, "utf8");
    res.status(200).set({
      "Content-Type": file.type,
      "Content-Disposition": `attachment; filename="${file.name}"`,
      "Content-Length": String(body.length),
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    });
    // res.end, not res.send: no ETag and no 304 for a conditional request, so the one GET that
    // spends the address always carries the file.
    if (head) res.end();
    else res.end(body);
  };
}
