/**
 * Whose answer this is (owner 2026-12-02, decision 4(a)). Every signed-in /api answer carries the
 * signed-in account's id in the X-Account header. The offline copy of Today and the flashcards due
 * (the service worker's cache, client/vite.config.ts) keeps the header with the answer, so the app
 * can tell a copy made for another account on the same device and refuse to show it
 * (client/src/offlineCopy.ts, client/src/api.ts). Same-origin only; the id is the one /api/auth/me
 * already answers with. Nothing is logged.
 *
 * With it, X-Account-Data: the generation of her data (DATA_HEADER below).
 *
 * The other way round: the app says which account its page is signed in as (X-Expect-Account).
 * When that is not the account signed in on the browser now (a tab left open while someone else
 * signed in), the request is refused with 409 OTHER_ACCOUNT before any route runs, so nothing of
 * hers is saved into another account, and nothing of theirs is answered to her page. Sign-in and
 * sign-out (/auth/*) are left alone; a request without the header (an image, the service worker's
 * own requests) is answered as before.
 */
import type { RequestHandler } from "express";

/** The same name as ACCOUNT_HEADER in client/src/offlineCopy.ts. */
export const ACCOUNT_HEADER = "X-Account";
/**
 * The same name as DATA_HEADER in client/src/offlineCopy.ts: the generation of her data
 * (users.data_epoch, raised by Reset account). A copy kept from an older generation is from before a
 * Reset (on this device or another of hers): the app deletes it and never shows it.
 */
export const DATA_HEADER = "X-Account-Data";
/** The same name as EXPECT_HEADER in client/src/offlineCopy.ts. */
export const EXPECT_HEADER = "X-Expect-Account";

export const markAccount: RequestHandler = (req, res, next) => {
  const id = (req.user as { id?: unknown } | undefined)?.id;
  if (typeof id !== "string" || !id) return next();
  res.set(ACCOUNT_HEADER, id);
  const epoch = (req.user as { data_epoch?: unknown }).data_epoch;
  res.set(DATA_HEADER, String(typeof epoch === "number" && Number.isInteger(epoch) ? epoch : 0));
  const expected = req.get(EXPECT_HEADER);
  if (expected && expected !== id && !req.path.startsWith("/auth/")) {
    res.status(409).json({ code: "OTHER_ACCOUNT", error: "บัญชีที่เข้าสู่ระบบเปลี่ยนไป เข้าสู่ระบบอีกครั้ง" });
    return;
  }
  next();
};
