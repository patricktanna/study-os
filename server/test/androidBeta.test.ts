import { afterEach, beforeEach, describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { openDb, type DB } from "../src/db.js";
import { findOrCreateUser } from "../src/auth.js";
import { deleteAccount } from "../src/accountDelete.js";
import { ANDROID_BETA_CAP, createAndroidBetaRouter, PLAY_OPT_IN_URL, PLAY_STORE_URL } from "../src/androidBeta.js";

describe("Android closed-beta volunteer sign-up", () => {
  let db: DB;
  const servers: Server[] = [];

  beforeEach(() => {
    db = openDb(":memory:");
  });

  afterEach(async () => {
    while (servers.length) {
      const s = servers.pop()!;
      await new Promise<void>((r) => s.close(() => r()));
    }
    db.close();
  });

  async function startApp(userId: string) {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = { id: userId } as Express.User;
      next();
    });
    app.use("/api", createAndroidBetaRouter(db));
    const srv = await new Promise<Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    servers.push(srv);
    const { port } = srv.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;
    return {
      get: async (path: string) => {
        const res = await fetch(`${base}${path}`);
        return { status: res.status, body: (await res.json()) as Record<string, any> };
      },
      post: async (path: string, body: unknown) => {
        const res = await fetch(`${base}${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        return { status: res.status, body: (await res.json()) as Record<string, any> };
      },
    };
  }

  it("reports open spots, accepts valid Gmail sign-up, and rejects non-Gmail addresses", async () => {
    const u = findOrCreateUser(db, { email: "student1@rumail.ru.ac.th" });
    const api = await startApp(u);

    const s0 = await api.get("/api/android-beta/status");
    expect(s0.status).toBe(200);
    expect(s0.body).toMatchObject({
      signedUp: false,
      status: null,
      spotsTaken: 0,
      spotsCap: ANDROID_BETA_CAP,
      spotsRemaining: ANDROID_BETA_CAP,
      open: true,
      optInUrl: PLAY_OPT_IN_URL,
      playStoreUrl: PLAY_STORE_URL,
    });

    const bad = await api.post("/api/android-beta/signup", { playEmail: "student1@icloud.com" });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("GMAIL_REQUIRED");

    const ok = await api.post("/api/android-beta/signup", { playEmail: "Student.One@gmail.com" });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({
      signedUp: true,
      status: "pending",
      playEmail: "student.one@gmail.com",
      spotsTaken: 1,
      spotsRemaining: ANDROID_BETA_CAP - 1,
    });

    const upd = await api.post("/api/android-beta/signup", { playEmail: "student.alt@gmail.com" });
    expect(upd.status).toBe(200);
    expect(upd.body.playEmail).toBe("student.alt@gmail.com");
    expect(upd.body.spotsTaken).toBe(1);
  });

  it("enforces the 30-spot cap, prevents duplicate Gmail, supports activation, and cascades on account delete", async () => {
    const users: string[] = [];
    for (let i = 1; i <= ANDROID_BETA_CAP; i++) {
      const uid = findOrCreateUser(db, { email: `tester${i}@gmail.com` });
      users.push(uid);
      const api = await startApp(uid);
      const r = await api.post("/api/android-beta/signup", {});
      expect(r.status).toBe(201);
    }

    const extra = findOrCreateUser(db, { email: "extra@gmail.com" });
    const extraApi = await startApp(extra);
    const fullStatus = await extraApi.get("/api/android-beta/status");
    expect(fullStatus.body.open).toBe(false);
    expect(fullStatus.body.spotsRemaining).toBe(0);

    const fullRes = await extraApi.post("/api/android-beta/signup", {});
    expect(fullRes.status).toBe(409);
    expect(fullRes.body.code).toBe("BETA_FULL");

    const dupRes = await extraApi.post("/api/android-beta/signup", { playEmail: "tester1@gmail.com" });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe("EMAIL_TAKEN");

    db.prepare("UPDATE android_beta_signups SET status = 'activated', activated_at = datetime('now') WHERE user_id = ?").run(users[0]);
    const act = await (await startApp(users[0])).get("/api/android-beta/status");
    expect(act.body.status).toBe("activated");

    deleteAccount(db, users[0]);
    const afterDelete = await extraApi.get("/api/android-beta/status");
    expect(afterDelete.body.spotsTaken).toBe(ANDROID_BETA_CAP - 1);
    expect(afterDelete.body.open).toBe(true);
  });
});
