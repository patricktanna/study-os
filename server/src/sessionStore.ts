/**
 * Sign-in sessions stored in SQLite, so they survive a server restart.
 * (express-session's default keeps them in memory and loses them all.)
 */
import session from "express-session";
import type { DB } from "./db.js";

/** How long the sign-in cookie lasts: set once at sign-in, never renewed (privacy policy section 6). */
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS = SESSION_MAX_AGE_MS;

/** The session cookie's name (express-session's default, kept so nobody is signed out). */
export const SESSION_COOKIE = "connect.sid";

/**
 * The sign-in cookie (privacy policy sections 2 and 9): in production sent only over encrypted
 * connections (Secure), never readable by scripts in the page (HttpOnly), 30 days, not sent by
 * other sites' forms (SameSite=Lax), and kept to the app's own path. index.ts uses this;
 * server/test/signInPromises.test.ts checks it.
 */
export function sessionCookie(production: boolean, basePath: string): { secure: boolean; httpOnly: true; maxAge: number; sameSite: "lax"; path: string } {
  return { secure: production, httpOnly: true, maxAge: SESSION_MAX_AGE_MS, sameSite: "lax", path: basePath || "/" };
}

/**
 * SQL for the account a stored session belongs to (passport keeps it at passport.user), or NULL.
 * A row whose data is not valid JSON gives NULL instead of failing the whole statement.
 */
export const SESSION_USER = "(CASE WHEN json_valid(data) THEN json_extract(data, '$.passport.user') END)";

export class SqliteSessionStore extends session.Store {
  constructor(private db: DB) {
    super();
    this.prune();
    // Clear out expired sessions now and then; never keep the process alive for it.
    setInterval(() => this.prune(), 60 * 60 * 1000).unref();
  }

  private prune(): void {
    this.db.prepare("DELETE FROM sessions WHERE expires < ?").run(Date.now());
  }

  private static expiry(sess: session.SessionData): number {
    const at = sess.cookie?.expires ? new Date(sess.cookie.expires).getTime() : NaN;
    return Number.isFinite(at) ? at : Date.now() + THIRTY_DAYS;
  }

  get(sid: string, cb: (err: unknown, sess?: session.SessionData | null) => void): void {
    try {
      const row = this.db.prepare("SELECT data, expires FROM sessions WHERE sid = ?").get(sid) as
        { data: string; expires: number } | undefined;
      cb(null, row && row.expires >= Date.now() ? (JSON.parse(row.data) as session.SessionData) : null);
    } catch (err) {
      cb(err);
    }
  }

  set(sid: string, sess: session.SessionData, cb?: (err?: unknown) => void): void {
    try {
      this.db
        .prepare(
          `INSERT INTO sessions (sid, data, expires) VALUES (?, ?, ?)
           ON CONFLICT(sid) DO UPDATE SET data = excluded.data, expires = excluded.expires`,
        )
        .run(sid, JSON.stringify(sess), SqliteSessionStore.expiry(sess));
      cb?.();
    } catch (err) {
      cb?.(err);
    }
  }

  destroy(sid: string, cb?: (err?: unknown) => void): void {
    try {
      this.db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
      cb?.();
    } catch (err) {
      cb?.(err);
    }
  }

  touch(sid: string, sess: session.SessionData, cb?: (err?: unknown) => void): void {
    try {
      this.db.prepare("UPDATE sessions SET expires = ? WHERE sid = ?").run(SqliteSessionStore.expiry(sess), sid);
      cb?.();
    } catch (err) {
      cb?.(err);
    }
  }
}
