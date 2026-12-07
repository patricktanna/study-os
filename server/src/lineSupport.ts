/**
 * LINE Official Account Messaging API integration for owner-only support triage.
 *
 * Security & privacy invariants:
 * - Webhook requests are authenticated via HMAC-SHA256 (`X-Line-Signature`) against the raw body.
 * - Zero auto-replies: the webhook only records incoming messages and returns 200 OK so LINE OA
 *   Manager keeps working side-by-side. Replies are only sent when an owner explicitly calls `/reply`.
 * - Media/screenshots are streamed on demand from LINE's content API rather than written to disk.
 * - Messages older than 30 days are automatically purged.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import express, { Router, type Request, type Response } from "express";
import { z } from "zod";
import type { DB } from "./db.js";

const RETENTION_DAYS = 30;
const REPLY_TOKEN_TTL_MS = 50_000;
const PROFILE_REFRESH_MS = 24 * 60 * 60 * 1000;
const PURGE_INTERVAL_MS = 60 * 60 * 1000;

export type LineSupportConfig = {
  channelSecret?: string;
  channelAccessToken?: string;
  ownerEmails?: string;
  fetcher?: typeof fetch;
  now?: () => number;
};

type LineWebhookEvent = {
  type?: string;
  replyToken?: string;
  timestamp?: number;
  source?: {
    type?: "user" | "group" | "room";
    userId?: string;
    groupId?: string;
    roomId?: string;
  };
  message?: {
    id?: string;
    type?: string;
    text?: string;
    fileName?: string;
    fileSize?: number;
    packageId?: string;
    stickerId?: string;
    title?: string;
    address?: string;
    quoteToken?: string;
  };
};

type LineContactRow = {
  source_id: string;
  source_type: "user" | "group" | "room";
  display_name: string | null;
  status: "open" | "replied" | "resolved";
  last_reply_token: string | null;
  last_reply_token_at: string | null;
  last_message_at: string;
  profile_fetched_at: string | null;
  unread_count: number;
};

type LineMessageRow = {
  id: number;
  source_id: string;
  line_user_id: string | null;
  sender_name: string | null;
  direction: "inbound" | "outbound";
  line_message_id: string | null;
  message_type: string;
  text: string | null;
  raw_meta: string | null;
  created_at: string;
};

const replySchema = z.object({
  text: z.string().trim().min(1).max(5000),
  markResolved: z.boolean().optional(),
});

const statusPatchSchema = z.object({
  status: z.enum(["open", "replied", "resolved"]),
});

function ownerSet(raw?: string): Set<string> {
  return new Set(
    (raw ?? process.env.STATS_OWNER_EMAILS ?? "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean),
  );
}

function getSecret(cfg: LineSupportConfig): string {
  return (cfg.channelSecret ?? process.env.LINE_CHANNEL_SECRET ?? "").trim();
}

function getToken(cfg: LineSupportConfig): string {
  return (cfg.channelAccessToken ?? process.env.LINE_CHANNEL_ACCESS_TOKEN ?? "").trim();
}

/** Constant-time HMAC-SHA256 verification of LINE's X-Line-Signature header against the raw body. */
export function verifyLineSignature(rawBody: Buffer, signature: string | undefined, channelSecret: string): boolean {
  if (!channelSecret || !signature) return false;
  const expected = createHmac("sha256", channelSecret).update(rawBody).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(signature.trim(), "base64");
  } catch {
    return false;
  }
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(expected, provided);
}

export function purgeExpiredLineMessages(db: DB, nowMs = Date.now()): number {
  const cutoff = new Date(nowMs - RETENTION_DAYS * 86_400_000).toISOString();
  const res = db.prepare("DELETE FROM line_support_messages WHERE created_at < ?").run(cutoff);
  db.prepare(
    `DELETE FROM line_support_contacts
     WHERE last_message_at < ?
       AND NOT EXISTS (SELECT 1 FROM line_support_messages m WHERE m.source_id = line_support_contacts.source_id)`,
  ).run(cutoff);
  return res.changes;
}

function extractSource(ev: LineWebhookEvent): { sourceId: string; sourceType: "user" | "group" | "room"; lineUserId: string | null } | null {
  const src = ev.source;
  if (!src) return null;
  if (src.type === "group" && src.groupId) {
    return { sourceId: src.groupId, sourceType: "group", lineUserId: src.userId ?? null };
  }
  if (src.type === "room" && src.roomId) {
    return { sourceId: src.roomId, sourceType: "room", lineUserId: src.userId ?? null };
  }
  if (src.userId) {
    return { sourceId: src.userId, sourceType: "user", lineUserId: src.userId };
  }
  return null;
}

function summarizeMessage(msg: NonNullable<LineWebhookEvent["message"]>): { type: string; text: string | null; meta: string | null } {
  const known = new Set(["text", "image", "sticker", "video", "audio", "file", "location"]);
  const type = msg.type && known.has(msg.type) ? msg.type : "other";
  const text = typeof msg.text === "string" ? msg.text : null;
  const metaObj: Record<string, unknown> = {};
  if (msg.fileName) metaObj.fileName = msg.fileName;
  if (msg.fileSize !== undefined) metaObj.fileSize = msg.fileSize;
  if (msg.packageId) metaObj.packageId = msg.packageId;
  if (msg.stickerId) metaObj.stickerId = msg.stickerId;
  if (msg.title) metaObj.title = msg.title;
  if (msg.address) metaObj.address = msg.address;
  if (msg.quoteToken) metaObj.quoteToken = msg.quoteToken;
  return { type, text, meta: Object.keys(metaObj).length ? JSON.stringify(metaObj) : null };
}

async function refreshProfileIfStale(
  db: DB,
  sourceId: string,
  sourceType: "user" | "group" | "room",
  token: string,
  fetcher: typeof fetch,
  nowMs: number,
): Promise<void> {
  if (!token || sourceType === "room") return;
  const row = db
    .prepare("SELECT display_name, profile_fetched_at FROM line_support_contacts WHERE source_id = ?")
    .get(sourceId) as { display_name: string | null; profile_fetched_at: string | null } | undefined;
  if (row?.profile_fetched_at && nowMs - new Date(row.profile_fetched_at).getTime() < PROFILE_REFRESH_MS) return;

  const url =
    sourceType === "group"
      ? `https://api.line.me/v2/bot/group/${encodeURIComponent(sourceId)}/summary`
      : `https://api.line.me/v2/bot/profile/${encodeURIComponent(sourceId)}`;
  try {
    const resp = await fetcher(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return;
    const body = (await resp.json()) as { displayName?: string; groupName?: string };
    const name = (body.displayName ?? body.groupName ?? "").trim() || null;
    db.prepare("UPDATE line_support_contacts SET display_name = COALESCE(?, display_name), profile_fetched_at = ? WHERE source_id = ?").run(
      name,
      new Date(nowMs).toISOString(),
      sourceId,
    );
    if (name && sourceType === "user") {
      db.prepare("UPDATE line_support_messages SET sender_name = ? WHERE source_id = ? AND direction = 'inbound' AND sender_name IS NULL").run(
        name,
        sourceId,
      );
    }
  } catch {
    // Best-effort profile enrichment; never fail webhook handling.
  }
}

/**
 * Public webhook router mounted BEFORE `express.json()` so HMAC-SHA256 runs on the exact raw body.
 * Endpoint: `POST /api/line/webhook`
 */
export function createLineWebhookRouter(db: DB, cfg: LineSupportConfig = {}): Router {
  const router = Router();
  const fetcher = cfg.fetcher ?? fetch;
  const nowFn = cfg.now ?? (() => Date.now());
  let lastPurgeMs = 0;

  router.post("/webhook", express.raw({ type: "application/json", limit: "2mb" }), (req: Request, res: Response) => {
    const secret = getSecret(cfg);
    if (!secret) {
      return res.status(503).json({ error: "LINE webhook not configured", code: "LINE_NOT_CONFIGURED" });
    }
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(typeof req.body === "string" ? req.body : "");
    const sig = req.get("x-line-signature");
    if (!verifyLineSignature(rawBody, sig, secret)) {
      return res.status(401).json({ error: "Invalid LINE signature", code: "BAD_LINE_SIGNATURE" });
    }

    let payload: { events?: LineWebhookEvent[] };
    try {
      payload = JSON.parse(rawBody.toString("utf8")) as { events?: LineWebhookEvent[] };
    } catch {
      return res.status(400).json({ error: "Invalid JSON payload", code: "BAD_JSON" });
    }

    const nowMs = nowFn();
    const events = Array.isArray(payload.events) ? payload.events : [];
    const token = getToken(cfg);
    let stored = 0;
    const toEnrich = new Map<string, "user" | "group" | "room">();

    const upsertContact = db.prepare(
      `INSERT INTO line_support_contacts (source_id, source_type, status, last_reply_token, last_reply_token_at, last_message_at, unread_count)
       VALUES (?, ?, 'open', ?, ?, ?, 1)
       ON CONFLICT(source_id) DO UPDATE SET
         status = 'open',
         last_reply_token = COALESCE(excluded.last_reply_token, line_support_contacts.last_reply_token),
         last_reply_token_at = COALESCE(excluded.last_reply_token_at, line_support_contacts.last_reply_token_at),
         last_message_at = CASE WHEN excluded.last_message_at > line_support_contacts.last_message_at THEN excluded.last_message_at ELSE line_support_contacts.last_message_at END,
         unread_count = line_support_contacts.unread_count + 1`,
    );
    const insertMessage = db.prepare(
      `INSERT OR IGNORE INTO line_support_messages
         (source_id, line_user_id, sender_name, direction, line_message_id, message_type, text, raw_meta, created_at)
       VALUES (?, ?, (SELECT display_name FROM line_support_contacts WHERE source_id = ?), 'inbound', ?, ?, ?, ?, ?)`,
    );

    db.transaction(() => {
      for (const ev of events) {
        if (ev.type !== "message" || !ev.message) continue;
        const src = extractSource(ev);
        if (!src) continue;
        const atIso = new Date(typeof ev.timestamp === "number" && Number.isFinite(ev.timestamp) ? ev.timestamp : nowMs).toISOString();
        const replyToken = typeof ev.replyToken === "string" && ev.replyToken && !/^0+$/.test(ev.replyToken) ? ev.replyToken : null;
        const replyAt = replyToken ? new Date(nowMs).toISOString() : null;
        const summary = summarizeMessage(ev.message);
        const msgId = typeof ev.message.id === "string" && ev.message.id ? ev.message.id : null;

        upsertContact.run(src.sourceId, src.sourceType, replyToken, replyAt, atIso);
        const r = insertMessage.run(src.sourceId, src.lineUserId, src.sourceId, msgId, summary.type, summary.text, summary.meta, atIso);
        if (r.changes > 0) stored++;
        toEnrich.set(src.sourceId, src.sourceType);
      }
      if (nowMs - lastPurgeMs > PURGE_INTERVAL_MS) {
        purgeExpiredLineMessages(db, nowMs);
        lastPurgeMs = nowMs;
      }
    })();

    // Best-effort async display name lookup (never delays LINE's 200 OK).
    if (token && toEnrich.size > 0) {
      for (const [sourceId, sourceType] of toEnrich) {
        void refreshProfileIfStale(db, sourceId, sourceType, token, fetcher, nowMs);
      }
    }

    return res.status(200).json({ ok: true, received: events.length, stored });
  });

  return router;
}

/**
 * Owner-only LINE support inbox & reply API. Mounted under `/api/owner-line` after `requireAuth` + `noticeGate()`.
 */
export function createOwnerLineRouter(db: DB, cfg: LineSupportConfig = {}): Router {
  const router = Router();
  const fetcher = cfg.fetcher ?? fetch;
  const nowFn = cfg.now ?? (() => Date.now());

  const requireOwner = (req: Request, res: Response): boolean => {
    const owners = ownerSet(cfg.ownerEmails);
    if (!owners.size) {
      res.status(404).json({ error: "Not found" });
      return false;
    }
    const account = req.user
      ? (db.prepare("SELECT email FROM users WHERE id = ?").get(req.user.id) as { email: string } | undefined)
      : undefined;
    if (!account || !owners.has(account.email.toLowerCase())) {
      res.status(403).json({ error: "This endpoint is restricted to its owners." });
      return false;
    }
    return true;
  };

  router.get("/status", (req, res) => {
    if (!requireOwner(req, res)) return;
    const hasSecret = Boolean(getSecret(cfg));
    const hasToken = Boolean(getToken(cfg));
    const counts = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END), 0) AS open,
           COALESCE(SUM(CASE WHEN status = 'replied' THEN 1 ELSE 0 END), 0) AS replied,
           COALESCE(SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END), 0) AS resolved,
           COALESCE(SUM(unread_count), 0) AS unreadMessages
         FROM line_support_contacts`,
      )
      .get() as { total: number; open: number; replied: number; resolved: number; unreadMessages: number };
    res.json({
      configured: hasSecret && hasToken,
      hasSecret,
      hasToken,
      webhookPath: "/api/line/webhook",
      retentionDays: RETENTION_DAYS,
      counts,
    });
  });

  router.get("/conversations", (req, res) => {
    if (!requireOwner(req, res)) return;
    const statusParam = String(req.query.status ?? "open");
    if (!["open", "replied", "resolved", "all"].includes(statusParam)) {
      return res.status(400).json({ error: "Invalid status filter" });
    }
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50) || 50));
    const nowMs = nowFn();
    const where = statusParam === "all" ? "" : "WHERE c.status = ?";
    const sql = `
      SELECT c.*,
             (SELECT m.text FROM line_support_messages m WHERE m.source_id = c.source_id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_text,
             (SELECT m.message_type FROM line_support_messages m WHERE m.source_id = c.source_id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_type,
             (SELECT m.direction FROM line_support_messages m WHERE m.source_id = c.source_id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_direction,
             (SELECT COUNT(*) FROM line_support_messages m WHERE m.source_id = c.source_id) AS message_count
      FROM line_support_contacts c
      ${where}
      ORDER BY c.last_message_at DESC
      LIMIT ?
    `;
    const rows = (statusParam === "all"
      ? db.prepare(sql).all(limit)
      : db.prepare(sql).all(statusParam, limit)) as Array<
      LineContactRow & { last_text: string | null; last_type: string | null; last_direction: string | null; message_count: number }
    >;

    res.json({
      conversations: rows.map((r) => ({
        sourceId: r.source_id,
        sourceType: r.source_type,
        displayName: r.display_name,
        status: r.status,
        unreadCount: r.unread_count,
        messageCount: r.message_count,
        lastMessageAt: r.last_message_at,
        lastMessage: {
          direction: r.last_direction,
          type: r.last_type,
          text: r.last_text,
        },
        canFreeReply: Boolean(
          r.last_reply_token && r.last_reply_token_at && nowMs - new Date(r.last_reply_token_at).getTime() < REPLY_TOKEN_TTL_MS,
        ),
      })),
    });
  });

  router.get("/conversations/:sourceId/messages", (req, res) => {
    if (!requireOwner(req, res)) return;
    const sourceId = String(req.params.sourceId ?? "").trim();
    const contact = db.prepare("SELECT * FROM line_support_contacts WHERE source_id = ?").get(sourceId) as LineContactRow | undefined;
    if (!contact) return res.status(404).json({ error: "Conversation not found" });
    const limit = Math.min(500, Math.max(1, Number(req.query.limit ?? 100) || 100));
    const messages = (
      db
        .prepare("SELECT * FROM line_support_messages WHERE source_id = ? ORDER BY created_at DESC, id DESC LIMIT ?")
        .all(sourceId, limit) as LineMessageRow[]
    ).reverse();
    res.json({
      conversation: {
        sourceId: contact.source_id,
        sourceType: contact.source_type,
        displayName: contact.display_name,
        status: contact.status,
        unreadCount: contact.unread_count,
        lastMessageAt: contact.last_message_at,
      },
      messages: messages.map((m) => ({
        id: m.id,
        lineMessageId: m.line_message_id,
        lineUserId: m.line_user_id,
        senderName: m.sender_name,
        direction: m.direction,
        type: m.message_type,
        text: m.text,
        meta: m.raw_meta ? JSON.parse(m.raw_meta) : null,
        hasMedia: Boolean(m.line_message_id && ["image", "video", "audio", "file"].includes(m.message_type)),
        createdAt: m.created_at,
      })),
    });
  });

  router.get("/messages/:messageId/content", async (req, res) => {
    if (!requireOwner(req, res)) return;
    const messageId = String(req.params.messageId ?? "").trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(messageId)) {
      return res.status(400).json({ error: "Invalid message id" });
    }
    const existing = db
      .prepare("SELECT message_type FROM line_support_messages WHERE line_message_id = ?")
      .get(messageId) as { message_type: string } | undefined;
    if (!existing) return res.status(404).json({ error: "Message not found" });
    const token = getToken(cfg);
    if (!token) return res.status(503).json({ error: "LINE_CHANNEL_ACCESS_TOKEN is not configured" });

    try {
      const upstream = await fetcher(`https://api-data.line.me/v2/bot/message/${encodeURIComponent(messageId)}/content`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!upstream.ok) {
        return res.status(502).json({ error: `LINE content fetch failed (HTTP ${upstream.status})` });
      }
      const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.set("Content-Type", contentType);
      res.set("Cache-Control", "private, max-age=300");
      return res.send(buf);
    } catch {
      return res.status(502).json({ error: "Could not fetch media from LINE" });
    }
  });

  router.post("/conversations/:sourceId/reply", async (req, res) => {
    if (!requireOwner(req, res)) return;
    const sourceId = String(req.params.sourceId ?? "").trim();
    const contact = db.prepare("SELECT * FROM line_support_contacts WHERE source_id = ?").get(sourceId) as LineContactRow | undefined;
    if (!contact) return res.status(404).json({ error: "Conversation not found" });

    const parsed = replySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Reply text is required (1–5000 chars)" });
    const token = getToken(cfg);
    if (!token) return res.status(503).json({ error: "LINE_CHANNEL_ACCESS_TOKEN is not configured" });

    const nowMs = nowFn();
    const canReplyFree = Boolean(
      contact.last_reply_token &&
        contact.last_reply_token_at &&
        nowMs - new Date(contact.last_reply_token_at).getTime() < REPLY_TOKEN_TTL_MS,
    );

    const messages = [{ type: "text", text: parsed.data.text }];
    let method: "reply" | "push" = "push";
    let sent = false;
    let lastStatus = 0;

    if (canReplyFree && contact.last_reply_token) {
      try {
        const resp = await fetcher("https://api.line.me/v2/bot/message/reply", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ replyToken: contact.last_reply_token, messages }),
          signal: AbortSignal.timeout(10_000),
        });
        lastStatus = resp.status;
        if (resp.ok) {
          method = "reply";
          sent = true;
        }
      } catch {
        // Fall through to pushMessage
      }
    }

    if (!sent) {
      try {
        const resp = await fetcher("https://api.line.me/v2/bot/message/push", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ to: sourceId, messages }),
          signal: AbortSignal.timeout(10_000),
        });
        lastStatus = resp.status;
        if (resp.ok) {
          method = "push";
          sent = true;
        }
      } catch {
        return res.status(502).json({ error: "Failed to reach LINE Messaging API" });
      }
    }

    if (!sent) {
      return res.status(502).json({ error: `LINE Messaging API rejected the message (HTTP ${lastStatus})` });
    }

    const atIso = new Date(nowMs).toISOString();
    const nextStatus = parsed.data.markResolved ? "resolved" : "replied";
    db.transaction(() => {
      db.prepare(
        `INSERT INTO line_support_messages (source_id, direction, message_type, text, created_at)
         VALUES (?, 'outbound', 'text', ?, ?)`,
      ).run(sourceId, parsed.data.text, atIso);
      db.prepare(
        `UPDATE line_support_contacts
         SET status = ?, unread_count = 0, last_reply_token = NULL, last_reply_token_at = NULL, last_message_at = ?
         WHERE source_id = ?`,
      ).run(nextStatus, atIso, sourceId);
    })();

    return res.json({ ok: true, method, status: nextStatus, sentAt: atIso });
  });

  router.patch("/conversations/:sourceId", (req, res) => {
    if (!requireOwner(req, res)) return;
    const sourceId = String(req.params.sourceId ?? "").trim();
    const parsed = statusPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid status" });
    const resetUnread = parsed.data.status !== "open" ? ", unread_count = 0" : "";
    const result = db
      .prepare(`UPDATE line_support_contacts SET status = ?${resetUnread} WHERE source_id = ?`)
      .run(parsed.data.status, sourceId);
    if (result.changes === 0) return res.status(404).json({ error: "Conversation not found" });
    return res.json({ ok: true, sourceId, status: parsed.data.status });
  });

  return router;
}
