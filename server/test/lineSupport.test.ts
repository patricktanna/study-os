import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { findOrCreateUser } from "../src/auth.js";
import {
  createLineEventBus,
  createLineWebhookRouter,
  createOwnerLineRouter,
  DEFAULT_AUTO_ACK_TEXT,
  DEFAULT_THANK_YOU_REPLY_TEXT,
  DEFAULT_THANK_YOU_REPLY_TEXT_EN,
  deriveLineEventsToken,
  isThankYouMessage,
  isTrivialAckMessage,
  purgeExpiredLineMessages,
  verifyLineSignature,
} from "../src/lineSupport.js";

const SECRET = "test-line-channel-secret-1234";
const TOKEN = "test-line-access-token-5678";
const OWNER_EMAIL = "owner@termtrail.test";
const STUDENT_EMAIL = "student@termtrail.test";

let db: DB;
let server: Server;
let base = "";
let ownerId = "";
let studentId = "";
let fakeNow = Date.parse("2026-12-07T09:00:00.000Z");
const outboundCalls: Array<{ url: string; method: string; body?: unknown }> = [];

function sign(raw: string, secret = SECRET): string {
  return createHmac("sha256", secret).update(Buffer.from(raw, "utf8")).digest("base64");
}

const mockFetch: typeof fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const method = init?.method ?? "GET";
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  outboundCalls.push({ url, method, body });

  if (url.includes("/v2/bot/profile/U_STUDENT_1")) {
    return new Response(JSON.stringify({ userId: "U_STUDENT_1", displayName: "น้องมิน" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }
  if (url.includes("/v2/bot/message/IMG_1001/content")) {
    return new Response(Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
      status: 200,
      headers: { "content-type": "image/png" },
    });
  }
  if (url.endsWith("/v2/bot/message/reply") || url.endsWith("/v2/bot/message/push")) {
    return new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } });
  }
  return new Response("not found", { status: 404 });
}) as typeof fetch;

beforeAll(async () => {
  db = openDb(":memory:");
  ownerId = findOrCreateUser(db, { email: OWNER_EMAIL });
  studentId = findOrCreateUser(db, { email: STUDENT_EMAIL });

  const app = express();
  const eventBus = createLineEventBus();
  const cfg = {
    channelSecret: SECRET,
    channelAccessToken: TOKEN,
    ownerEmails: OWNER_EMAIL,
    autoAck: false,
    fetcher: mockFetch,
    now: () => fakeNow,
    eventBus,
    eventDebounceMs: 40,
  };
  app.use("/api/line", createLineWebhookRouter(db, cfg));
  app.use("/api/line-auto", createLineWebhookRouter(db, { ...cfg, autoAck: true }));
  app.use(express.json());
  app.use((req, _res, next) => {
    const uid = req.get("x-test-user");
    if (uid) (req as unknown as { user: { id: string } }).user = { id: uid };
    next();
  });
  app.use("/api/owner-line", createOwnerLineRouter(db, cfg));

  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

describe("LINE OA support webhook and owner triage API", () => {
  it("verifies HMAC-SHA256 signatures strictly", () => {
    const body = Buffer.from('{"events":[]}', "utf8");
    const valid = sign(body.toString("utf8"));
    expect(verifyLineSignature(body, valid, SECRET)).toBe(true);
    expect(verifyLineSignature(body, sign('{"events":[1]}'), SECRET)).toBe(false);
    expect(verifyLineSignature(body, valid, "wrong-secret")).toBe(false);
    expect(verifyLineSignature(body, undefined, SECRET)).toBe(false);
  });

  it("rejects bad signatures, accepts LINE Verify ping, stores text + image idempotently without auto-reply", async () => {
    const pingBody = JSON.stringify({ destination: "U_BOT", events: [] });
    const bad = await fetch(`${base}/api/line/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-line-signature": "invalid" },
      body: pingBody,
    });
    expect(bad.status).toBe(401);

    const pingOk = await fetch(`${base}/api/line/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-line-signature": sign(pingBody) },
      body: pingBody,
    });
    expect(pingOk.status).toBe(200);
    expect(await pingOk.json()).toEqual({ ok: true, received: 0, stored: 0 });

    const eventPayload = JSON.stringify({
      events: [
        {
          type: "message",
          replyToken: "REPLY_TOKEN_FRESH",
          timestamp: fakeNow,
          source: { type: "user", userId: "U_STUDENT_1" },
          message: { id: "TXT_1001", type: "text", text: "เทียบโอนวิชาเลือกเสรี 6 หน่วยกิตกรอกตรงไหนคะ" },
        },
        {
          type: "message",
          replyToken: "REPLY_TOKEN_FRESH_2",
          timestamp: fakeNow + 1000,
          source: { type: "user", userId: "U_STUDENT_1" },
          message: { id: "IMG_1001", type: "image" },
        },
      ],
    });
    outboundCalls.length = 0;
    const res1 = await fetch(`${base}/api/line/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-line-signature": sign(eventPayload) },
      body: eventPayload,
    });
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({ ok: true, received: 2, stored: 2 });

    // Wait a tick for async best-effort profile enrichment
    await new Promise((r) => setTimeout(r, 20));
    // Must NEVER auto-reply on webhook receipt
    expect(outboundCalls.some((c) => c.url.includes("/message/reply") || c.url.includes("/message/push"))).toBe(false);

    // Retry delivery of the exact same webhook is idempotent (stored: 0)
    const res2 = await fetch(`${base}/api/line/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-line-signature": sign(eventPayload) },
      body: eventPayload,
    });
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({ ok: true, received: 2, stored: 0 });
  });

  it("blocks non-owners and lets owners inspect conversations, stream screenshots, and reply (free reply then push)", async () => {
    const denied = await fetch(`${base}/api/owner-line/status`, {
      headers: { "x-test-user": studentId },
    });
    expect(denied.status).toBe(403);

    const statusRes = await fetch(`${base}/api/owner-line/status`, {
      headers: { "x-test-user": ownerId },
    });
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toMatchObject({
      configured: true,
      hasSecret: true,
      hasToken: true,
      counts: { total: 1, open: 1, replied: 0, resolved: 0 },
    });

    const convRes = await fetch(`${base}/api/owner-line/conversations?status=open`, {
      headers: { "x-test-user": ownerId },
    });
    const convBody = (await convRes.json()) as any;
    expect(convBody.conversations).toHaveLength(1);
    expect(convBody.conversations[0]).toMatchObject({
      sourceId: "U_STUDENT_1",
      displayName: "น้องมิน",
      status: "open",
      canFreeReply: true,
    });

    // Media streaming works for stored messageId and rejects unknown messageId (SSRF protection)
    const mediaOk = await fetch(`${base}/api/owner-line/messages/IMG_1001/content`, {
      headers: { "x-test-user": ownerId },
    });
    expect(mediaOk.status).toBe(200);
    expect(mediaOk.headers.get("content-type")).toBe("image/png");

    const mediaUnknown = await fetch(`${base}/api/owner-line/messages/UNKNOWN_ID/content`, {
      headers: { "x-test-user": ownerId },
    });
    expect(mediaUnknown.status).toBe(404);

    // Reply within 50s uses free replyMessage
    fakeNow += 5000;
    outboundCalls.length = 0;
    const reply1 = await fetch(`${base}/api/owner-line/conversations/U_STUDENT_1/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": ownerId },
      body: JSON.stringify({ text: "กรอกในข้อ 2 ได้เลยครับ" }),
    });
    expect(reply1.status).toBe(200);
    expect(await reply1.json()).toMatchObject({ ok: true, method: "reply", status: "replied" });
    expect(outboundCalls.at(-1)?.url).toContain("/v2/bot/message/reply");

    // Second reply (replyToken now consumed) falls back to pushMessage and can mark resolved
    outboundCalls.length = 0;
    const reply2 = await fetch(`${base}/api/owner-line/conversations/U_STUDENT_1/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": ownerId },
      body: JSON.stringify({ text: "หากติดตรงไหนแจ้งเพิ่มได้เลยนะครับ", markResolved: true }),
    });
    expect(reply2.status).toBe(200);
    expect(await reply2.json()).toMatchObject({ ok: true, method: "push", status: "resolved" });
    expect(outboundCalls.at(-1)?.url).toContain("/v2/bot/message/push");

    // Verify chronological messages include both inbound and outbound
    const msgRes = await fetch(`${base}/api/owner-line/conversations/U_STUDENT_1/messages`, {
      headers: { "x-test-user": ownerId },
    });
    const msgBody = (await msgRes.json()) as any;
    expect(msgBody.messages.map((m: any) => `${m.direction}:${m.type}`)).toEqual([
      "inbound:text",
      "inbound:image",
      "outbound:text",
      "outbound:text",
    ]);
  });

  it("purges messages older than 30 days", () => {
    const purged = purgeExpiredLineMessages(db, fakeNow + 31 * 86_400_000);
    expect(purged).toBe(4);
    expect((db.prepare("SELECT COUNT(*) n FROM line_support_contacts").get() as { n: number }).n).toBe(0);
  });

  it("classifies stickers and brief Thai/English thank-yous as trivial acks without suppressing real questions", () => {
    expect(isTrivialAckMessage("sticker", null)).toBe(true);
    expect(isTrivialAckMessage("text", "ขอบคุณค่ะ")).toBe(true);
    expect(isTrivialAckMessage("text", "ขอบคุณค่าา")).toBe(true);
    expect(isTrivialAckMessage("text", "ขอบคุณมากๆๆนะคะ")).toBe(true);
    expect(isTrivialAckMessage("text", "ขอบคุณมากเลยนะคะ 🙏")).toBe(true);
    expect(isTrivialAckMessage("text", "ขอบคุณมากนะครับพี่ทำให้ผมมีกำลังใจเรียนต่อ😭😭😭")).toBe(true);
    expect(isTrivialAckMessage("text", "ขอบคุณครับ เว็บดีมากเลย ช่วยจัดตารางง่ายขึ้นเยอะครับ 🙏")).toBe(true);
    expect(isTrivialAckMessage("text", "กริ๊ดดด เร็วมากกก ขอบคุณมากๆๆนะคะ🫶🏻🫶🏻")).toBe(true);
    expect(isTrivialAckMessage("text", "ขอบคุณมากครับ แก้ไขเร็วมาก")).toBe(true);
    expect(isTrivialAckMessage("text", "ได้แล้วค่า ขอบคุณนะคะ")).toBe(true);
    expect(isTrivialAckMessage("text", "โอเคได้แล้วครับ")).toBe(true);
    expect(isTrivialAckMessage("text", "ok thanks!")).toBe(true);
    expect(isTrivialAckMessage("text", "(bow) 🙏✨")).toBe(true);
    expect(isTrivialAckMessage("image", null)).toBe(false);
    expect(isTrivialAckMessage("text", "เทียบโอนวิชาเลือกเสรี 6 หน่วยกิตกรอกตรงไหนคะ")).toBe(false);
    expect(isTrivialAckMessage("text", "ขอบคุณครับ แต่ยังมีอีกคำถาม")).toBe(false);
    expect(isTrivialAckMessage("text", "ขอบคุณครับ รบกวนสอบถามเรื่องเทียบโอนเพิ่มหน่อยครับ")).toBe(false);
    expect(isTrivialAckMessage("text", "ขอบคุณมากครับ แล้วถ้าเปลี่ยนสาขาล่ะครับ")).toBe(false);
    expect(isTrivialAckMessage("text", "สวัสดีค่า ได้ลองใช้ Termtrail แล้วรู้สึกว่ามีประโยชน์มากๆ เลยค่ะ แต่อยากเสนอไอเดีย")).toBe(false);
    expect(isTrivialAckMessage("text", "ได้แล้วไหมคะ?")).toBe(false);

    // Pure thank-you classifier (eligible for instant Nong Term "you're welcome" auto-reply)
    expect(isThankYouMessage("text", "ขอบคุณค่ะ")).toBe(true);
    expect(isThankYouMessage("text", "ขอบคุณค่าา")).toBe(true);
    expect(isThankYouMessage("text", "ขอบคุณมากๆๆนะคะ")).toBe(true);
    expect(isThankYouMessage("text", "ขอบคุณคร้าบ")).toBe(true);
    expect(isThankYouMessage("text", "กริ๊ดดด เร็วมากกก ขอบคุณมากๆๆนะคะ🫶🏻🫶🏻")).toBe(true);
    expect(isThankYouMessage("text", "ได้แล้วค่า ขอบคุณนะคะ")).toBe(true);
    expect(isThankYouMessage("text", "ขอบคุณนะคะพี่ (Brown bow)")).toBe(true);
    expect(isThankYouMessage("text", "ขอบคุณมากครับ แก้ไขเร็วมาก")).toBe(true);
    expect(isThankYouMessage("text", "Thank you so much!!")).toBe(true);
    expect(isThankYouMessage("text", "ok thanks!")).toBe(true);
    expect(isThankYouMessage("text", "tysm")).toBe(true);
    expect(isThankYouMessage("sticker", null)).toBe(false);
    expect(isThankYouMessage("image", null)).toBe(false);
    expect(isThankYouMessage("text", "โอเคได้แล้วครับ")).toBe(false);
    expect(isThankYouMessage("text", "ขอบคุณล่วงหน้านะคะ")).toBe(false);
    expect(isThankYouMessage("text", "ขอบคุณครับ แต่ยังมีอีกคำถาม")).toBe(false);
    expect(isThankYouMessage("text", "ขอบคุณครับ รบกวนสอบถามเรื่องเทียบโอนเพิ่มหน่อยครับ")).toBe(false);
  });

  it("sends exactly one free replyToken auto-ack per pending turn, auto-welcomes thank-yous without reopening for triage, and keeps open issues open", async () => {
    const postAuto = async (payloadObj: unknown) => {
      const raw = JSON.stringify(payloadObj);
      return fetch(`${base}/api/line-auto/webhook`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-line-signature": sign(raw) },
        body: raw,
      });
    };

    // 1. Sticker / non-thanks ack / group message must NOT trigger auto-ack
    outboundCalls.length = 0;
    await postAuto({
      events: [
        {
          type: "message",
          replyToken: "TOK_STICKER",
          timestamp: fakeNow,
          source: { type: "user", userId: "U_TRIVIAL" },
          message: { id: "STK_1", type: "sticker", packageId: "1", stickerId: "2" },
        },
        {
          type: "message",
          replyToken: "TOK_OK",
          timestamp: fakeNow + 500,
          source: { type: "user", userId: "U_TRIVIAL" },
          message: { id: "OK_1", type: "text", text: "โอเคได้แล้วค่ะ" },
        },
        {
          type: "message",
          replyToken: "TOK_GROUP",
          timestamp: fakeNow + 1000,
          source: { type: "group", groupId: "G_ROOM_1", userId: "U_MEMBER" },
          message: { id: "GRP_1", type: "text", text: "สอบถามเรื่องลงทะเบียนครับ" },
        },
      ],
    });
    await new Promise((r) => setTimeout(r, 25));
    expect(outboundCalls.filter((c) => c.url.includes("/message/reply"))).toHaveLength(0);

    // 2. First substantive 1:1 message sends exactly 1 free replyToken auto-ack and keeps status = open
    outboundCalls.length = 0;
    const firstBatch = {
      events: [
        {
          type: "message",
          replyToken: "TOK_AUTO_1",
          timestamp: fakeNow + 2000,
          source: { type: "user", userId: "U_AUTO_USER" },
          message: { id: "AUTO_MSG_1", type: "text", text: "ดูตารางสอบไม่ขึ้นครับ" },
        },
      ],
    };
    expect((await postAuto(firstBatch)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 25));

    const ackCalls = outboundCalls.filter((c) => c.url.includes("/message/reply"));
    expect(ackCalls).toHaveLength(1);
    expect(ackCalls[0].body).toEqual({
      replyToken: "TOK_AUTO_1",
      messages: [{ type: "text", text: DEFAULT_AUTO_ACK_TEXT }],
    });

    const msgRes1 = await fetch(`${base}/api/owner-line/conversations/U_AUTO_USER/messages`, {
      headers: { "x-test-user": ownerId },
    });
    const msgBody1 = (await msgRes1.json()) as any;
    expect(msgBody1.conversation.status).toBe("open");
    expect(msgBody1.conversation.unreadCount).toBe(1);
    expect(msgBody1.messages.map((m: any) => `${m.direction}:${m.type}`)).toEqual([
      "inbound:text",
      "outbound:auto_ack",
    ]);

    // 3. Rapid follow-up screenshot, duplicate delivery, OR thank-you while STILL OPEN do NOT double-ack or prematurely close
    fakeNow += 60_000;
    outboundCalls.length = 0;
    await postAuto(firstBatch); // duplicate
    await postAuto({
      events: [
        {
          type: "message",
          replyToken: "TOK_AUTO_2",
          timestamp: fakeNow,
          source: { type: "user", userId: "U_AUTO_USER" },
          message: { id: "AUTO_IMG_2", type: "image" },
        },
        {
          type: "message",
          replyToken: "TOK_AUTO_THX_OPEN",
          timestamp: fakeNow + 500,
          source: { type: "user", userId: "U_AUTO_USER" },
          message: { id: "AUTO_THX_OPEN", type: "text", text: "ขอบคุณค่ะ" },
        },
      ],
    });
    await new Promise((r) => setTimeout(r, 25));
    expect(outboundCalls.filter((c) => c.url.includes("/message/reply"))).toHaveLength(0);
    const stillOpen = (await (await fetch(`${base}/api/owner-line/conversations/U_AUTO_USER/messages`, { headers: { "x-test-user": ownerId } })).json()) as any;
    expect(stillOpen.conversation.status).toBe("open");

    // 4. Owner replies & resolves
    fakeNow += 120_000;
    outboundCalls.length = 0;
    const ownerReply = await fetch(`${base}/api/owner-line/conversations/U_AUTO_USER/reply`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": ownerId },
      body: JSON.stringify({ text: "ดูให้เรียบร้อยแล้วครับ ลองรีเฟรชหน้าได้เลยนะครับ", markResolved: true }),
    });
    expect(ownerReply.status).toBe(200);
    expect(await ownerReply.json()).toMatchObject({ ok: true, method: "push", status: "resolved" });

    // 5. User replies "ขอบคุณค่าา" after resolve -> gets Nong Term's free you're-welcome reply, stays resolved & unread=0 (triage won't pick it up!)
    fakeNow += 30_000;
    outboundCalls.length = 0;
    await postAuto({
      events: [
        {
          type: "message",
          replyToken: "TOK_AUTO_3",
          timestamp: fakeNow,
          source: { type: "user", userId: "U_AUTO_USER" },
          message: { id: "AUTO_THX_3", type: "text", text: "ขอบคุณค่าา" },
        },
      ],
    });
    await new Promise((r) => setTimeout(r, 25));
    const welcomeCalls = outboundCalls.filter((c) => c.url.includes("/message/reply"));
    expect(welcomeCalls).toHaveLength(1);
    expect(welcomeCalls[0].body).toEqual({
      replyToken: "TOK_AUTO_3",
      messages: [{ type: "text", text: DEFAULT_THANK_YOU_REPLY_TEXT }],
    });
    const afterThanks = (await (await fetch(`${base}/api/owner-line/conversations/U_AUTO_USER/messages`, { headers: { "x-test-user": ownerId } })).json()) as any;
    expect(afterThanks.conversation.status).toBe("resolved");
    expect(afterThanks.conversation.unreadCount).toBe(0);
    expect(afterThanks.messages.at(-1)).toMatchObject({ direction: "outbound", type: "auto_welcome", text: DEFAULT_THANK_YOU_REPLY_TEXT });

    // 5b. Immediate second thank-you bubble within 15 min -> NO duplicate auto-welcome and stays resolved & unread=0
    fakeNow += 10_000;
    outboundCalls.length = 0;
    await postAuto({
      events: [
        {
          type: "message",
          replyToken: "TOK_AUTO_3B",
          timestamp: fakeNow,
          source: { type: "user", userId: "U_AUTO_USER" },
          message: { id: "AUTO_THX_3B", type: "text", text: "ขอบคุณมากๆๆนะคะ 🙏" },
        },
      ],
    });
    await new Promise((r) => setTimeout(r, 25));
    expect(outboundCalls.filter((c) => c.url.includes("/message/reply"))).toHaveLength(0);
    const afterThanks2 = (await (await fetch(`${base}/api/owner-line/conversations/U_AUTO_USER/messages`, { headers: { "x-test-user": ownerId } })).json()) as any;
    expect(afterThanks2.conversation.status).toBe("resolved");
    expect(afterThanks2.conversation.unreadCount).toBe(0);

    // 5c. English thank-you on a brand-new user -> gets English Nong Term welcome & stays resolved (unread=0)
    outboundCalls.length = 0;
    await postAuto({
      events: [
        {
          type: "message",
          replyToken: "TOK_EN_THX",
          timestamp: fakeNow + 500,
          source: { type: "user", userId: "U_EN_USER" },
          message: { id: "EN_THX_1", type: "text", text: "Thank you so much!" },
        },
      ],
    });
    await new Promise((r) => setTimeout(r, 25));
    const enWelcome = outboundCalls.filter((c) => c.url.includes("/message/reply"));
    expect(enWelcome).toHaveLength(1);
    expect(enWelcome[0].body).toEqual({
      replyToken: "TOK_EN_THX",
      messages: [{ type: "text", text: DEFAULT_THANK_YOU_REPLY_TEXT_EN }],
    });
    const enState = (await (await fetch(`${base}/api/owner-line/conversations/U_EN_USER/messages`, { headers: { "x-test-user": ownerId } })).json()) as any;
    expect(enState.conversation.status).toBe("resolved");
    expect(enState.conversation.unreadCount).toBe(0);

    // 6. User asks a brand-new question after being answered -> reopens to open & gets a fresh auto-ack!
    fakeNow += 60_000;
    outboundCalls.length = 0;
    await postAuto({
      events: [
        {
          type: "message",
          replyToken: "TOK_AUTO_4",
          timestamp: fakeNow,
          source: { type: "user", userId: "U_AUTO_USER" },
          message: { id: "AUTO_Q_4", type: "text", text: "ขอถามเรื่องเทียบโอนเพิ่มอีกนิดครับ" },
        },
      ],
    });
    await new Promise((r) => setTimeout(r, 25));
    const ackCalls2 = outboundCalls.filter((c) => c.url.includes("/message/reply"));
    expect(ackCalls2).toHaveLength(1);
    expect(ackCalls2[0].body).toEqual({
      replyToken: "TOK_AUTO_4",
      messages: [{ type: "text", text: DEFAULT_AUTO_ACK_TEXT }],
    });
    const reopened = (await (await fetch(`${base}/api/owner-line/conversations/U_AUTO_USER/messages`, { headers: { "x-test-user": ownerId } })).json()) as any;
    expect(reopened.conversation.status).toBe("open");
    expect(reopened.conversation.unreadCount).toBe(1);
  });

  it("streams debounced SSE events on loopback + owner routes and blocks proxied or unauthenticated requests", async () => {
    const eventsToken = deriveLineEventsToken(SECRET);

    // Proxied request (e.g. via Cloudflare Tunnel) is always rejected with 404
    const proxied = await fetch(`${base}/api/line/events`, {
      headers: {
        authorization: `Bearer ${eventsToken}`,
        "x-forwarded-proto": "https",
        "cf-ray": "9999999999999999-BKK",
      },
    });
    expect(proxied.status).toBe(404);

    // Missing or invalid bearer token -> 401
    const unauth = await fetch(`${base}/api/line/events`);
    expect(unauth.status).toBe(401);
    const badTok = await fetch(`${base}/api/line/events`, {
      headers: { authorization: `Bearer ${"0".repeat(64)}` },
    });
    expect(badTok.status).toBe(401);

    // Non-owner on /api/owner-line/events -> 403
    const nonOwner = await fetch(`${base}/api/owner-line/events`, {
      headers: { "x-test-user": studentId },
    });
    expect(nonOwner.status).toBe(403);

    // Connect both loopback SSE and owner SSE
    const ac1 = new AbortController();
    const ac2 = new AbortController();
    const sse1 = await fetch(`${base}/api/line/events`, {
      headers: { authorization: `Bearer ${eventsToken}` },
      signal: ac1.signal,
    });
    const sse2 = await fetch(`${base}/api/owner-line/events`, {
      headers: { "x-test-user": ownerId },
      signal: ac2.signal,
    });
    expect(sse1.status).toBe(200);
    expect(sse2.status).toBe(200);

    const readEvents = (res: Response) => {
      const received: Array<{ event: string; data: any }> = [];
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      const pump = (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            while (buf.includes("\n\n")) {
              const idx = buf.indexOf("\n\n");
              const chunk = buf.slice(0, idx);
              buf = buf.slice(idx + 2);
              let ev = "message";
              let dataLine = "";
              for (const line of chunk.split("\n")) {
                if (line.startsWith("event:")) ev = line.slice(6).trim();
                else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
              }
              if (dataLine) received.push({ event: ev, data: JSON.parse(dataLine) });
            }
          }
        } catch {
          // Aborted at end of test
        }
      })();
      return { received, pump };
    };

    const s1 = readEvents(sse1);
    const s2 = readEvents(sse2);
    await new Promise((r) => setTimeout(r, 30));

    // Initial snapshot arrives immediately on connect
    expect(s1.received[0]?.event).toBe("snapshot");
    expect(s2.received[0]?.event).toBe("snapshot");

    // Two rapid messages from the same student coalesce into ONE debounced inbound event
    const sendAuto = (id: string, text: string) => {
      const body = JSON.stringify({
        events: [
          {
            type: "message",
            replyToken: `TOK_${id}`,
            timestamp: fakeNow,
            source: { type: "user", userId: "U_SSE_USER" },
            message: { id, type: "text", text },
          },
        ],
      });
      return fetch(`${base}/api/line-auto/webhook`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-line-signature": sign(body) },
        body,
      });
    };

    await sendAuto("SSE_MSG_1", "พี่คะ");
    await new Promise((r) => setTimeout(r, 15));
    await sendAuto("SSE_MSG_2", "เข้าหน้ารายวิชาไม่ได้ค่ะ");
    await new Promise((r) => setTimeout(r, 90));

    const inbound1 = s1.received.filter((e) => e.event === "inbound" && e.data.sourceId === "U_SSE_USER");
    const inbound2 = s2.received.filter((e) => e.event === "inbound" && e.data.sourceId === "U_SSE_USER");
    expect(inbound1).toHaveLength(1);
    expect(inbound2).toHaveLength(1);
    expect(inbound1[0].data.unreadCount).toBe(2);

    // Pure thank-you on a brand-new user (closed automatically) must NOT fire an inbound event
    const thxBody = JSON.stringify({
      events: [
        {
          type: "message",
          replyToken: "TOK_SSE_THX",
          timestamp: fakeNow,
          source: { type: "user", userId: "U_SSE_THANKS" },
          message: { id: "SSE_THX_1", type: "text", text: "ขอบคุณมากๆ ค่ะ" },
        },
      ],
    });
    await fetch(`${base}/api/line-auto/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-line-signature": sign(thxBody) },
      body: thxBody,
    });
    await new Promise((r) => setTimeout(r, 80));
    expect(s1.received.filter((e) => e.event === "inbound" && e.data.sourceId === "U_SSE_THANKS")).toHaveLength(0);

    // Standalone sticker must NOT open the thread, send any auto-reply, or fire an inbound SSE event
    outboundCalls.length = 0;
    const stickerBody = JSON.stringify({
      events: [
        {
          type: "message",
          replyToken: "TOK_SSE_STICKER",
          timestamp: fakeNow,
          source: { type: "user", userId: "U_SSE_STICKER" },
          message: { id: "SSE_STK_1", type: "sticker", packageId: "1", stickerId: "2" },
        },
      ],
    });
    await fetch(`${base}/api/line-auto/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-line-signature": sign(stickerBody) },
      body: stickerBody,
    });
    await new Promise((r) => setTimeout(r, 80));
    expect(outboundCalls.filter((c) => c.url.includes("/message/reply"))).toHaveLength(0);
    expect(s1.received.filter((e) => e.event === "inbound" && e.data.sourceId === "U_SSE_STICKER")).toHaveLength(0);
    const stkState = (await (await fetch(`${base}/api/owner-line/conversations/U_SSE_STICKER/messages`, { headers: { "x-test-user": ownerId } })).json()) as any;
    expect(stkState.conversation.status).toBe("resolved");
    expect(stkState.conversation.unreadCount).toBe(0);

    ac1.abort();
    ac2.abort();
    await Promise.all([s1.pump, s2.pump]);
  });

  it("silences muted contacts completely (logs message, sends zero auto-replies, fires zero SSE events)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "termtrail-line-muted-"));
    const mutedPath = join(dir, "muted_sources.json");
    writeFileSync(mutedPath, JSON.stringify({ U_MUTED_1: "Muted by owner" }), "utf8");
    const localBus = createLineEventBus();
    const seenEvents: unknown[] = [];
    localBus.on("inbound", (ev) => seenEvents.push(ev));
    const localApp = express();
    localApp.use(
      "/api/line",
      createLineWebhookRouter(db, {
        channelSecret: SECRET,
        channelAccessToken: TOKEN,
        autoAck: true,
        fetcher: mockFetch,
        now: () => fakeNow,
        eventBus: localBus,
        eventDebounceMs: 20,
        mutedSourcesPath: mutedPath,
      }),
    );
    const srv = localApp.listen(0, "127.0.0.1");
    await new Promise((r) => srv.once("listening", r));
    const localBase = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    try {
      outboundCalls.length = 0;
      const body = JSON.stringify({
        events: [
          {
            type: "message",
            replyToken: "TOK_MUTED_1",
            timestamp: fakeNow,
            source: { type: "user", userId: "U_MUTED_1" },
            message: { id: "MUTED_MSG_1", type: "text", text: "สวัสดีครับ ขอสอบถามหน่อยครับ" },
          },
        ],
      });
      const res = await fetch(`${localBase}/api/line/webhook`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-line-signature": sign(body) },
        body,
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true, received: 1, stored: 1 });
      await new Promise((r) => setTimeout(r, 60));

      // Zero auto_ack / auto_welcome / push replies and zero SSE wakeups
      expect(outboundCalls.filter((c) => c.url.includes("/message/reply") || c.url.includes("/message/push"))).toHaveLength(0);
      expect(seenEvents).toHaveLength(0);

      // Message is still logged in DB, contact stays closed (unread_count=0)
      const contact = db
        .prepare("SELECT status, unread_count FROM line_support_contacts WHERE source_id = 'U_MUTED_1'")
        .get() as { status: string; unread_count: number };
      expect(contact).toEqual({ status: "resolved", unread_count: 0 });
    } finally {
      srv.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
