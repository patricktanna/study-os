/** Verify the generated files shipped to iOS, rather than just the generator's source.
 * Apple permits asset-catalog PNGs and recommends transparent dark / grayscale tinted variants:
 * https://developer.apple.com/documentation/xcode/configuring-your-app-icon
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import sharp from "sharp";

const root = new URL("../../", import.meta.url);
const directory = "native/ios/App/App/Assets.xcassets/AppIcon.appiconset/";
const files = {
  default: "AppIcon-512@2x.png",
  dark: "AppIcon-dark.png",
  tinted: "AppIcon-tinted.png",
} as const;
type Appearance = keyof typeof files;
const input = (appearance: Appearance) => readFileSync(new URL(directory + files[appearance], root));
const pixels = async (appearance: Appearance) => sharp(input(appearance)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

describe("iOS app icon appearances", () => {
  it("wires a distinct single-size asset for default, dark and tinted appearances", () => {
    const catalog = JSON.parse(readFileSync(new URL(directory + "Contents.json", root), "utf8"));
    expect(catalog.images).toHaveLength(3);
    for (const appearance of Object.keys(files) as Appearance[]) {
      const matching = catalog.images.filter((image: { appearances?: { appearance: string; value: string }[] }) =>
        appearance === "default" ? !image.appearances?.length
          : image.appearances?.some((entry) => entry.appearance === "luminosity" && entry.value === appearance));
      expect(matching, appearance).toHaveLength(1);
      expect(matching[0]).toMatchObject({ filename: files[appearance], idiom: "universal", platform: "ios", size: "1024x1024" });
    }
    const project = readFileSync(new URL("native/ios/App/App.xcodeproj/project.pbxproj", root), "utf8");
    const selected = [...project.matchAll(/ASSETCATALOG_COMPILER_APPICON_NAME\s*=\s*([^;]+);/g)].map((match) => match[1].trim());
    expect(selected.length).toBeGreaterThanOrEqual(2); // Debug and Release must both select this set.
    expect(selected.every((name) => name === "AppIcon")).toBe(true);
  });

  it.each(Object.keys(files) as Appearance[])("%s is a 1024px, 8-bit PNG with an embedded sRGB profile", async (appearance) => {
    const metadata = await sharp(input(appearance)).metadata();
    expect(metadata).toMatchObject({ format: "png", width: 1024, height: 1024, space: "srgb", depth: "uchar", hasProfile: true });
    expect(metadata.icc?.length).toBeGreaterThan(0);
  });

  it("keeps the default/App Store icon opaque and full-bleed, leaving masking to iOS", async () => {
    expect(await sharp(input("default")).metadata()).toMatchObject({ channels: 3, hasAlpha: false });
    expect((await sharp(input("default")).stats()).isOpaque).toBe(true);
    const { data, info } = await pixels("default");
    for (let offset = 0; offset < info.width; offset++) {
      for (const [x, y] of [[offset, 0], [offset, info.height - 1], [0, offset], [info.width - 1, offset]]) {
        const position = (y * info.width + x) * 4;
        expect([...data.subarray(position, position + 4)]).toEqual([79, 70, 229, 255]);
      }
    }
  });

  it("keeps the dark asset's background transparent, with visible coloured foreground artwork", async () => {
    expect(await sharp(input("dark")).metadata()).toMatchObject({ channels: 4, hasAlpha: true });
    const { data, info } = await pixels("dark");
    let transparent = 0, opaque = 0, coloured = 0;
    for (let offset = 0; offset < data.length; offset += 4) {
      if (data[offset + 3] === 0) transparent++;
      if (data[offset + 3] === 255) opaque++;
      if (data[offset + 3] > 0 && (data[offset] !== data[offset + 1] || data[offset + 1] !== data[offset + 2])) coloured++;
    }
    expect(transparent).toBeGreaterThan(info.width * info.height / 2);
    expect(opaque).toBeGreaterThan(info.width * info.height / 20);
    expect(coloured).toBeGreaterThan(0);
    for (let offset = 0; offset < info.width; offset++) {
      for (const [x, y] of [[offset, 0], [offset, info.height - 1], [0, offset], [info.width - 1, offset]]) {
        expect(data[(y * info.width + x) * 4 + 3]).toBe(0);
      }
    }
  });

  it("provides an opaque grayscale tinted asset without leaking the default brand colours", async () => {
    expect(await sharp(input("tinted")).metadata()).toMatchObject({ channels: 3, hasAlpha: false });
    const { data } = await pixels("tinted");
    let coloured = 0, transparent = 0, black = 0, white = 0;
    for (let offset = 0; offset < data.length; offset += 4) {
      if (data[offset] !== data[offset + 1] || data[offset + 1] !== data[offset + 2]) coloured++;
      if (data[offset + 3] !== 255) transparent++;
      if (data[offset] === 0) black++;
      if (data[offset] === 255) white++;
    }
    expect(coloured).toBe(0);
    expect(transparent).toBe(0);
    expect(black).toBeGreaterThan(0);
    expect(white).toBeGreaterThan(0);
  });

  it("preserves the same centered book silhouette across all appearances", async () => {
    const masks: Uint8Array[] = [];
    const bounds: number[][] = [];
    for (const appearance of Object.keys(files) as Appearance[]) {
      const { data, info } = await pixels(appearance);
      const mask = new Uint8Array(info.width * info.height);
      let left = info.width, top = info.height, right = 0, bottom = 0;
      for (let pixel = 0; pixel < mask.length; pixel++) {
        const offset = pixel * 4;
        const visible = appearance === "dark" ? data[offset + 3] > 2
          : appearance === "tinted" ? data[offset] > 2
            : Math.max(Math.abs(data[offset] - 79), Math.abs(data[offset + 1] - 70), Math.abs(data[offset + 2] - 229)) > 2;
        if (!visible) continue;
        mask[pixel] = 1;
        const x = pixel % info.width, y = Math.floor(pixel / info.width);
        left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
      }
      expect(left).toBeGreaterThan(100);
      expect(top).toBeGreaterThan(100);
      expect(right).toBeLessThan(info.width - 100);
      expect(bottom).toBeLessThan(info.height - 100);
      expect(Math.abs((left + right) / 2 - info.width / 2)).toBeLessThan(25);
      expect(Math.abs((top + bottom) / 2 - info.height / 2)).toBeLessThan(25);
      masks.push(mask);
      bounds.push([left, top, right, bottom]);
    }
    expect(bounds[1]).toEqual(bounds[0]);
    expect(bounds[2]).toEqual(bounds[0]);
    for (const mask of masks.slice(1)) {
      const changed = mask.reduce((sum, value, index) => sum + Number(value !== masks[0][index]), 0);
      // Ignore a few anti-aliased edge pixels; reject a changed shape, scale or position.
      expect(changed / mask.length).toBeLessThan(0.001);
    }
  });
});
