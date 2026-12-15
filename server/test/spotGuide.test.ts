import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { createSpotGuideRouter } from "../src/spotGuide.js";

describe("private Spot guide route (/api/spot-guide)", () => {
  let server: Server;
  let baseUrl = "";

  beforeAll(async () => {
    const app = express();
    app.use((req, _res, next) => {
      const email = req.get("x-test-email");
      if (email) {
        (req as unknown as { user?: { id: string; email: string } }).user = {
          id: `user:${email}`,
          email,
        };
      }
      next();
    });
    app.use("/api", createSpotGuideRouter());
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr === "object") baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  it("blocks unauthenticated requests with 401", async () => {
    const r1 = await fetch(`${baseUrl}/api/spot-guide`);
    expect(r1.status).toBe(401);
    const r2 = await fetch(`${baseUrl}/api/spot-guide/media/clip_1_doghouse_run_out.mp4`);
    expect(r2.status).toBe(401);
    const r3 = await fetch(`${baseUrl}/api/spot-guide/media/mobile_clip_1_doghouse_run_out.mp4`);
    expect(r3.status).toBe(401);
  });

  it("blocks non-allowlisted signed-in users (including students and other admins) with 403", async () => {
    for (const other of ["student@gmail.com", "namploy601@gmail.com"]) {
      const r1 = await fetch(`${baseUrl}/api/spot-guide`, { headers: { "x-test-email": other } });
      expect(r1.status).toBe(403);
      const r2 = await fetch(`${baseUrl}/api/spot-guide/media/shot_01_pouch_overview.png`, {
        headers: { "x-test-email": other },
      });
      expect(r2.status).toBe(403);
      const r3 = await fetch(`${baseUrl}/api/spot-guide/media/mobile_shot_01_pouch_overview.png`, {
        headers: { "x-test-email": other },
      });
      expect(r3.status).toBe(403);
    }
  });

  it("serves the Thai guide and media files only to Amsima and the owner with private headers", async () => {
    for (const okEmail of ["Amsima809@gmail.com", "patrick.tanna@gmail.com"]) {
      const r1 = await fetch(`${baseUrl}/api/spot-guide`, { headers: { "x-test-email": okEmail } });
      expect(r1.status).toBe(200);
      expect(r1.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      expect(r1.headers.get("cache-control")).toContain("no-store");
      const json = (await r1.json()) as { ok: boolean; guide: { sections: unknown[] } };
      expect(json.ok).toBe(true);
      expect(json.guide.sections.length).toBe(4);
    }

    const pngRes = await fetch(`${baseUrl}/api/spot-guide/media/shot_01_pouch_overview.png`, {
      headers: { "x-test-email": "amsima809@gmail.com" },
    });
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers.get("content-type")).toContain("image/png");
    expect(pngRes.headers.get("cache-control")).toContain("private");

    const mp4Range = await fetch(`${baseUrl}/api/spot-guide/media/clip_1_doghouse_run_out.mp4`, {
      headers: { "x-test-email": "amsima809@gmail.com", Range: "bytes=0-1023" },
    });
    expect(mp4Range.status).toBe(206);
    expect(mp4Range.headers.get("content-type")).toContain("video/mp4");
    const buf = await mp4Range.arrayBuffer();
    expect(buf.byteLength).toBe(1024);

    const mobilePngRes = await fetch(`${baseUrl}/api/spot-guide/media/mobile_shot_01_pouch_overview.png`, {
      headers: { "x-test-email": "amsima809@gmail.com" },
    });
    expect(mobilePngRes.status).toBe(200);
    expect(mobilePngRes.headers.get("content-type")).toContain("image/png");

    const mobileMp4Range = await fetch(`${baseUrl}/api/spot-guide/media/mobile_clip_1_doghouse_run_out.mp4`, {
      headers: { "x-test-email": "amsima809@gmail.com", Range: "bytes=0-1023" },
    });
    expect(mobileMp4Range.status).toBe(206);
    expect(mobileMp4Range.headers.get("content-type")).toContain("video/mp4");
    const mobileBuf = await mobileMp4Range.arrayBuffer();
    expect(mobileBuf.byteLength).toBe(1024);
  });

  it("rejects unknown or traversal filenames with 404 even when authenticated", async () => {
    const bad = await fetch(`${baseUrl}/api/spot-guide/media/..%2Fstudyos.db`, {
      headers: { "x-test-email": "amsima809@gmail.com" },
    });
    expect(bad.status).toBe(404);
  });
});
