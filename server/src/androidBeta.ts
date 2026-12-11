/**
 * Android Closed Beta volunteer recruitment (Google Play 14-day / 12-tester closed test gate).
 *
 * Collects up to ANDROID_BETA_CAP (30) Google Play Gmail addresses from signed-in Android
 * mobile-web users. Once the owner adds the emails to Google Play Console's Closed Testing
 * tester list and marks them `status = 'activated'`, those exact users see the 3-step
 * Google Play opt-in and install instructions in-app.
 */
import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";

export const ANDROID_BETA_CAP = 30;
export const PLAY_OPT_IN_URL = "https://play.google.com/apps/testing/com.patrick.termtrail";
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.patrick.termtrail";

const GMAIL_RE = /^[a-z0-9._%+-]+@(?:gmail|googlemail)\.com$/i;

const SignupBody = z.object({
  playEmail: z.string().trim().max(254).optional(),
});

type SignupRow = {
  user_id: string;
  play_email: string;
  status: "pending" | "activated";
  created_at: string;
  activated_at: string | null;
};

export type AndroidBetaStatus = {
  signedUp: boolean;
  status: "pending" | "activated" | null;
  playEmail: string | null;
  spotsTaken: number;
  spotsCap: number;
  spotsRemaining: number;
  open: boolean;
  optInUrl: string;
  playStoreUrl: string;
};

export function getAndroidBetaStatus(db: DB, userId: string): AndroidBetaStatus {
  const row = db
    .prepare("SELECT user_id, play_email, status, created_at, activated_at FROM android_beta_signups WHERE user_id = ?")
    .get(userId) as SignupRow | undefined;
  const countRow = db.prepare("SELECT COUNT(*) AS n FROM android_beta_signups").get() as { n: number };
  const spotsTaken = countRow?.n ?? 0;
  const spotsRemaining = Math.max(0, ANDROID_BETA_CAP - spotsTaken);
  return {
    signedUp: Boolean(row),
    status: row?.status ?? null,
    playEmail: row?.play_email ?? null,
    spotsTaken,
    spotsCap: ANDROID_BETA_CAP,
    spotsRemaining,
    open: spotsTaken < ANDROID_BETA_CAP,
    optInUrl: PLAY_OPT_IN_URL,
    playStoreUrl: PLAY_STORE_URL,
  };
}

export function createAndroidBetaRouter(db: DB): Router {
  const router = Router();

  router.get("/android-beta/status", (req, res) => {
    const userId = req.user!.id;
    res.json(getAndroidBetaStatus(db, userId));
  });

  router.post("/android-beta/signup", (req, res) => {
    const userId = req.user!.id;
    const parsed = SignupBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ code: "INVALID_EMAIL", error: "กรุณากรอกอีเมล Gmail ที่ใช้กับ Google Play Store ค่ะ" });
      return;
    }

    const userRow = db.prepare("SELECT email FROM users WHERE id = ?").get(userId) as { email: string } | undefined;
    const rawEmail = (parsed.data.playEmail || userRow?.email || "").trim().toLowerCase();
    if (!GMAIL_RE.test(rawEmail)) {
      res.status(400).json({
        code: "GMAIL_REQUIRED",
        error: "กรุณากรอกอีเมล @gmail.com ที่ใช้ล็อกอิน Google Play Store บนเครื่อง Android ค่ะ",
      });
      return;
    }

    const result = db.transaction((): { code: number; body: Record<string, unknown> } => {
      const existing = db
        .prepare("SELECT user_id, play_email, status FROM android_beta_signups WHERE user_id = ?")
        .get(userId) as { user_id: string; play_email: string; status: string } | undefined;

      const emailOwner = db
        .prepare("SELECT user_id FROM android_beta_signups WHERE lower(play_email) = lower(?)")
        .get(rawEmail) as { user_id: string } | undefined;
      if (emailOwner && emailOwner.user_id !== userId) {
        return {
          code: 409,
          body: { code: "EMAIL_TAKEN", error: "อีเมลนี้ลงทะเบียนร่วมทดสอบไว้แล้วค่ะ" },
        };
      }

      if (existing) {
        if (existing.status === "pending" && existing.play_email.toLowerCase() !== rawEmail) {
          db.prepare("UPDATE android_beta_signups SET play_email = ? WHERE user_id = ?").run(rawEmail, userId);
        }
        return { code: 200, body: getAndroidBetaStatus(db, userId) };
      }

      const countRow = db.prepare("SELECT COUNT(*) AS n FROM android_beta_signups").get() as { n: number };
      if ((countRow?.n ?? 0) >= ANDROID_BETA_CAP) {
        return {
          code: 409,
          body: {
            code: "BETA_FULL",
            error: `สิทธิ์ทดสอบ Android Beta รอบแรกครบ ${ANDROID_BETA_CAP} คนแล้วค่ะ แต่ใช้งานผ่านเว็บได้เต็มรูปแบบเหมือนเดิม และแอปจะเปิดให้ทุกคนโหลดบน Google Play Store ในอีกประมาณ 2 สัปดาห์ค่ะ`,
          },
        };
      }

      db.prepare(
        "INSERT INTO android_beta_signups (user_id, play_email, status, created_at) VALUES (?, ?, 'pending', ?)",
      ).run(userId, rawEmail, new Date().toISOString());

      return { code: 201, body: getAndroidBetaStatus(db, userId) };
    })();

    res.status(result.code).json(result.body);
  });

  router.delete("/android-beta/signup", (req, res) => {
    const userId = req.user!.id;
    db.prepare("DELETE FROM android_beta_signups WHERE user_id = ?").run(userId);
    res.json(getAndroidBetaStatus(db, userId));
  });

  return router;
}
