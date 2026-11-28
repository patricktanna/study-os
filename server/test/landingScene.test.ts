import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// The front page's city round the mountain, by day and by night (client/src/landing/futureScene.js
// and sceneTime.ts). Client code, tested here because the client has no test runner of its own.
type Layers = { sky: string; far: string; mid: string; near: string; top: string; css: string };
type DayLook = { sky: string; ridges: { fill: string; opacity?: number; rim?: string }[] };
const at = (path: string) => new URL(`../../client/src/landing/${path}`, import.meta.url);
const { drawScene } = (await import(at("futureScene.js").href)) as {
  drawScene: { (a: Record<string, unknown>): Layers; DAY: DayLook };
};
const { DAY_LOOK, clockSceneTime, sceneTimeFor } = (await import(at("sceneTime.ts").href)) as {
  DAY_LOOK: DayLook;
  clockSceneTime: (now?: Date) => "day" | "night";
  sceneTimeFor: (theme: "light" | "dark" | "system", clock?: "day" | "night") => "day" | "night";
};

// The mountain's geometry, as Trail.tsx works it out for a first screen W wide and H tall with
// the live sign-in column (676 tall). Only the scene's inputs matter here, not the exact page.
const NIGHT_FILLS = ["#4b4692", "#3a3577", "#24243e"];
const RIDGES = [
  [[0, 190], [150, 140], [290, 185], [440, 120], [590, 170], [660, 140], [790, 150], [880, 120], [1010, 170], [1160, 125], [1310, 180], [1440, 150]],
  [[0, 250], [140, 195], [280, 240], [420, 170], [560, 215], [720, 20], [880, 200], [1020, 160], [1180, 230], [1320, 185], [1440, 225]],
  [[0, 340], [180, 305], [360, 330], [560, 290], [720, 315], [900, 285], [1080, 325], [1260, 298], [1440, 330]],
];
function api(W: number, H: number, day?: boolean) {
  const phone = W < 640, hasMock = W >= 768;
  const colW = phone ? W - 48 : 384, colH = 676;
  const colX = hasMock ? (W - (384 + 64 + 270)) / 2 : (W - colW) / 2;
  const colY = Math.max(40, 40 + (H - 264 - colH) / 2);
  const peak = { x: colX + colW / 2, y: Math.min(colY + colH + 28, H - 180) };
  const ky = (H - peak.y) / 400;
  const kx = Math.max(Math.max(peak.x, W - peak.x) / 720, ky * 1.25);
  const place = (gx: number, gy: number) => ({ x: peak.x + (gx - 720) * kx, y: peak.y + (gy - 20) * ky });
  const ridgeY = (i: number, gx: number) => {
    const p = RIDGES[i];
    if (gx <= p[0][0]) return p[0][1];
    for (let k = 0; k < p.length - 1; k++) {
      if (gx <= p[k + 1][0]) return p[k][1] + ((gx - p[k][0]) / (p[k + 1][0] - p[k][0])) * (p[k + 1][1] - p[k][1]);
    }
    return p[p.length - 1][1];
  };
  return {
    W, H, phone, kx, ky, s: ky, place, ridgeY, peak,
    gxMin: 720 - peak.x / kx, gxMax: 720 + (W - peak.x) / kx, trailBand: [590, 830],
    column: { x: colX, y: colY, w: colW, h: colH },
    climb: [[770, 400], [610, 330], [800, 250], [655, 170], [745, 95], [721, 58]].map(([x, y]) => place(x, y)),
    mock: hasMock ? { x: colX + 448, y: colY + colH / 2 - 283, w: 270, h: 566 } : null,
    ...(day === undefined ? {} : { day, ridgeFills: day ? DAY_LOOK.ridges.map((r) => r.fill) : NIGHT_FILLS }),
  };
}
const SIZES: [number, number][] = [[375, 940], [390, 940], [768, 1024], [820, 1180], [1024, 940], [1440, 940], [1920, 1080]];
const whole = (r: Layers) => r.sky + r.far + r.mid + r.near + r.top;
const count = (s: string) => (s.match(/<[a-zA-Z]/g) ?? []).length;

describe("the front page's day and night", () => {
  it("follows the visitor's clock: day from six until six", () => {
    const on = (h: number, m = 0) => clockSceneTime(new Date(2026, 10, 27, h, m));
    expect(on(5, 59)).toBe("night");
    expect(on(6)).toBe("day");
    expect(on(12)).toBe("day");
    expect(on(17, 59)).toBe("day");
    expect(on(18)).toBe("night");
    expect(on(0)).toBe("night");
  });

  it("takes its light from the theme button: light is day, dark is night, system is the clock", () => {
    expect(sceneTimeFor("light", "night")).toBe("day");
    expect(sceneTimeFor("dark", "day")).toBe("night");
    expect(sceneTimeFor("system", "day")).toBe("day");
    expect(sceneTimeFor("system", "night")).toBe("night");
  });

  it("paints the day's sky and ridges exactly as the scene was drawn for", () => {
    // sceneTime.ts repeats these so that the page can paint before the scene's code has loaded.
    expect(DAY_LOOK).toEqual(drawScene.DAY);
  });

  it("keeps the scene's own copy of the day sky in step with it", () => {
    // The scene works out how bright the sky is behind each thing it draws from this copy.
    const source = readFileSync(at("futureScene.js"), "utf8");
    const copy = JSON.parse(source.match(/const SKY = (\[\[.*?\]\]);/)![1]) as number[][];
    const stops = [...drawScene.DAY.sky.matchAll(/rgb\((\d+),(\d+),(\d+)\) (\d+)%/g)].map((m) => [Number(m[4]) / 100, Number(m[1]), Number(m[2]), Number(m[3])]);
    expect(stops.length).toBeGreaterThan(1);
    expect(copy).toEqual(stops);
  });

  it("keeps the nearest ridge dark by day: it is the seam to the rest of the page", () => {
    expect(drawScene.DAY.ridges[2]).toEqual({ fill: NIGHT_FILLS[2] });
  });
});

describe("the front page's city", () => {
  it("draws the same night whether or not the page says which it is", () => {
    for (const [w, h] of SIZES) {
      expect(drawScene(api(w, h, false)), `${w}x${h}`).toEqual(drawScene(api(w, h)));
    }
  });

  it("has not changed by night", () => {
    // The night city is live and was checked by eye. Working on the day must not move it: if the
    // night is changed on purpose, look at it on the page and then put the new figure here.
    const hash = createHash("sha256");
    for (const [w, h] of SIZES) {
      const r = drawScene(api(w, h));
      hash.update(whole(r)).update(r.css);
    }
    expect(hash.digest("hex")).toBe("efe4d5366e584dd4e269ebbba3d7915e429401d93c2dfcbd61db3f276e364fe0");
  });

  it("draws a different city by day, the same every time", () => {
    for (const [w, h] of SIZES) {
      const day = drawScene(api(w, h, true));
      expect(day, `${w}x${h}`).toEqual(drawScene(api(w, h, true)));
      expect(whole(day)).not.toBe(whole(drawScene(api(w, h, false))));
      // By day nothing of the morning light runs below the first screen into the page under it.
      expect(day.sky, `${w}x${h}`).toContain('clip-path="url(#fv-dk)"');
      // The people on the trail are the page's own: the same by day and by night.
      expect(day.top).toBe(drawScene(api(w, h, false)).top);
      // The day's patches that hide things inside the mountain are painted in the day ridges' own
      // colours (the fills the page passes), never the night's.
      expect(whole(day), `${w}x${h}`).not.toContain(NIGHT_FILLS[1]);
      const other = drawScene({ ...api(w, h, true), ridgeFills: [NIGHT_FILLS[0], "#123456", NIGHT_FILLS[2]] });
      expect(whole(other)).not.toBe(whole(day));
    }
  });

  for (const day of [true, false]) {
    it(`is well formed ${day ? "by day" : "by night"}`, () => {
      for (const [w, h] of SIZES) {
        const r = drawScene(api(w, h, day));
        const all = whole(r), tag = `${w}x${h}`;
        expect(/NaN|undefined|Infinity|null/.test(all + r.css), tag).toBe(false);
        // No text, filters or images: shapes only, and nothing that could be read as words.
        expect(/<text|<filter|<image|<foreignObject|filter=/.test(all), tag).toBe(false);
        // Nothing moves except by the CSS below: no SMIL, no transitions, no filters in the styles.
        expect(/<animate|<set\b/.test(all), tag).toBe(false);
        expect(/transition|filter\s*:/.test(r.css), tag).toBe(false);
        for (const m of all.matchAll(/style="([^"]*)"/g)) {
          expect(/(^|;)\s*(animation|transition)\s*:/.test(m[1]), `${tag} ${m[1]}`).toBe(false);
          for (const name of m[1].matchAll(/animation-name:\s*([\w-]+)/g)) expect(name[1].startsWith("fv-"), name[1]).toBe(true);
        }
        const ids = [...all.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
        expect(new Set(ids).size, tag).toBe(ids.length);
        for (const m of all.matchAll(/url\(#([^)]+)\)/g)) expect(ids, tag).toContain(m[1]);
        for (const id of ids) expect(id.startsWith("fv-"), id).toBe(true);
        for (const m of all.matchAll(/class="([^"]+)"/g)) {
          for (const c of m[1].split(/\s+/)) expect(c.startsWith("fv-"), c).toBe(true);
        }
        // Only transform and opacity move, so the browser never repaints the city to animate it.
        for (const m of r.css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) {
          expect(m[1].startsWith("fv-"), m[1]).toBe(true);
          for (const block of m[2].matchAll(/\{([^{}]*)\}/g)) {
            for (const decl of block[1].split(";")) {
              const prop = decl.split(":")[0].trim();
              if (prop) expect(["transform", "opacity"], `${m[1]} animates ${prop}`).toContain(prop);
            }
          }
        }
        expect(r.css, tag).toContain("prefers-reduced-motion: reduce");
        // Light enough for a phone: the city may not grow past what was measured to run smoothly.
        // (Static shapes; raised on 2026-11-27 by the 29 of น้องเทอม walking the trail. What moves is
        // budgeted apart in the design rounds: 56 animated on a phone, 94 wider, and she adds none.)
        expect(count(all), tag).toBeLessThanOrEqual(w < 640 ? 380 : 625);
      }
    });
  }
});
