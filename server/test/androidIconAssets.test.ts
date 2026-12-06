import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import sharp from "sharp";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url));
const RES = "native/android/app/src/main/res";

/** Render the generated Android paths, including their group transforms, rather than checking
 * generator constants. This catches wrong placement, size and clipping in the shipped assets. */
function vectorSvg(xml: string): string {
  const attr = (tag: string, name: string, fallback: string) =>
    new RegExp(`android:${name}="([^"]*)"`).exec(tag)?.[1] ?? fallback;
  expect(xml).not.toMatch(/<(?:clip-path|inset|bitmap)\b/);
  const content = xml.replace(/<\?xml[^>]*\?>|<!--[\s\S]*?-->/g, "")
    .replace(/<vector\b[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 108 108">')
    .replace(/<\/vector>/, "</svg>")
    .replace(/<group\b[^>]*>/g, (tag) => {
      const px = Number(attr(tag, "pivotX", "0")), py = Number(attr(tag, "pivotY", "0"));
      const tx = Number(attr(tag, "translateX", "0")), ty = Number(attr(tag, "translateY", "0"));
      return `<g transform="translate(${tx + px} ${ty + py}) rotate(${attr(tag, "rotation", "0")}) scale(${attr(tag, "scaleX", "1")} ${attr(tag, "scaleY", "1")}) translate(${-px} ${-py})">`;
    })
    .replace(/<\/group>/g, "</g>")
    .replace(/<path\b[^>]*\/>/g, (tag) =>
      `<path fill="${attr(tag, "fillColor", "#000000")}" fill-opacity="${attr(tag, "fillAlpha", "1")}" d="${attr(tag, "pathData", "")}"/>`);
  return content;
}

describe("Android and Play icon assets", () => {
  it.each(["ic_launcher_foreground", "ic_launcher_monochrome"])("%s has a 48–66dp design box and centred artwork wholly inside the safe circle", async (name) => {
    const xml = read(`${RES}/drawable/${name}.xml`).toString();
    for (const property of ["width", "height"]) expect(xml).toContain(`android:${property}="108dp"`);
    for (const property of ["viewportWidth", "viewportHeight"]) expect(xml).toContain(`android:${property}="108"`);
    // Apply the 48–66dp sizing guidance to the square source design box, preserving this mark's
    // proportions. Check visible size, centring and clipping separately instead of forcing both
    // nontransparent ink dimensions to be square.
    const source = read(`docs/brand/${name.endsWith("monochrome") ? "mark-cairn-small.svg" : "mark-cairn.svg"}`).toString();
    const viewBox = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(source)!;
    const group = /<group\b[^>]*>/.exec(xml)![0];
    const sx = Number(/android:scaleX="([\d.]+)"/.exec(group)![1]);
    const sy = Number(/android:scaleY="([\d.]+)"/.exec(group)![1]);
    expect(sx).toBe(sy);
    for (const size of [Number(viewBox[1]) * sx, Number(viewBox[2]) * sy]) {
      expect(size).toBeGreaterThanOrEqual(48);
      expect(size).toBeLessThanOrEqual(66);
    }
    const { data, info } = await sharp(Buffer.from(vectorSvg(xml))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(info.channels).toBe(4);
    let left = info.width, top = info.height, right = -1, bottom = -1, radius = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (!data[(y * info.width + x) * 4 + 3]) continue;
        left = Math.min(left, x); top = Math.min(top, y);
        right = Math.max(right, x); bottom = Math.max(bottom, y);
        radius = Math.max(radius, Math.hypot((x + 0.5) / 10 - 54, (y + 0.5) / 10 - 54));
      }
    }
    expect(Math.max(right - left + 1, bottom - top + 1) / 10).toBeGreaterThanOrEqual(48);
    expect(Math.abs((left + right + 1) / 20 - 54)).toBeLessThanOrEqual(0.15);
    expect(Math.abs((top + bottom + 1) / 20 - 54)).toBeLessThanOrEqual(0.15);
    expect(radius).toBeLessThanOrEqual(33);
    if (name.endsWith("monochrome")) {
      expect([...xml.matchAll(/android:fillColor="([^"]+)"/g)].map((match) => match[1].toUpperCase()))
        .toEqual(["#FFFFFF", "#FFFFFF", "#FFFFFF"]);
      expect(xml).not.toContain("android:fillAlpha");
    }
  });

  it("uses complete adaptive layers for both launcher shapes, with the monochrome theme layer", () => {
    const manifest = read("native/android/app/src/main/AndroidManifest.xml").toString();
    expect(manifest).toContain('android:icon="@mipmap/ic_launcher"');
    expect(manifest).toContain('android:roundIcon="@mipmap/ic_launcher_round"');
    for (const name of ["ic_launcher", "ic_launcher_round"]) {
      const xml = read(`${RES}/mipmap-anydpi-v26/${name}.xml`).toString();
      expect(xml).toContain('<background android:drawable="@color/ic_launcher_background"/>');
      expect(xml).toContain('<foreground android:drawable="@drawable/ic_launcher_foreground"/>');
      expect(xml).toContain('<monochrome android:drawable="@drawable/ic_launcher_monochrome"/>');
    }
    expect(read(`${RES}/values/ic_launcher_background.xml`).toString()).toMatch(/#4F46E5/i);
  });

  it("ships a 512px sRGB 32-bit Play PNG with full-bleed corners and no transparency", async () => {
    const input = read("native/android/store/play-icon-512.png");
    const metadata = await sharp(input).metadata();
    expect(metadata).toMatchObject({ format: "png", width: 512, height: 512, space: "srgb", channels: 4, depth: "uchar", hasAlpha: true, hasProfile: true });
    expect(metadata.icc?.length).toBeGreaterThan(0);
    expect(input.length).toBeLessThanOrEqual(1024 * 1024);
    expect((await sharp(input).stats()).isOpaque).toBe(true);
    const { data } = await sharp(input).raw().toBuffer({ resolveWithObject: true });
    for (const [x, y] of [[0, 0], [511, 0], [0, 511], [511, 511]]) {
      expect([...data.subarray((y * 512 + x) * 4, (y * 512 + x) * 4 + 4)]).toEqual([79, 70, 229, 255]);
    }
  });

  it("keeps legacy square and round resources at every launcher density", async () => {
    for (const [density, size] of [["mdpi", 48], ["hdpi", 72], ["xhdpi", 96], ["xxhdpi", 144], ["xxxhdpi", 192]] as const) {
      for (const name of ["ic_launcher", "ic_launcher_round"]) {
        const input = read(`${RES}/mipmap-${density}/${name}.png`);
        expect(await sharp(input).metadata()).toMatchObject({ format: "png", width: size, height: size });
        const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        expect(data[3]).toBe(0); // Legacy corners are shaped here; adaptive and Play assets are not.
        const centre = (Math.floor(size / 2) * info.width + Math.floor(size / 2)) * 4;
        expect(data[centre + 3]).toBe(255);
      }
    }
  });
});
