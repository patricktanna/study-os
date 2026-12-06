// Build the app icons from the logo mark.
// Run from the repo root after changing the mark or its colours:  node scripts/make-icons.mjs
// The mark is drawn by docs/brand/tools/cairn-books.cjs, which writes docs/brand/mark-cairn.svg
// (and -small.svg, the solid drawing for small sizes) and the paths the app uses.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const require = createRequire(process.cwd() + "/server/package.json");
const sharp = require("sharp");
// The icon colours (docs/brand/): an indigo tile, white books, and amber for the top book.
const TILE = "#4f46e5", BOOKS = "#ffffff", TOP = "#fbbf24";
const mark = (file) =>
  readFileSync(`docs/brand/${file}`, "utf8")
    .replace(/^[\s\S]*?<svg[^>]*>\s*/, "").replace(/\s*<\/svg>\s*$/, "").replace(/<!--[\s\S]*?-->\s*/g, "")
    .replace(/var\(--logo-accent, currentColor\)/g, TOP).replace(/currentColor/g, BOOKS);
const FULL = mark("mark-cairn.svg"), SMALL = mark("mark-cairn-small.svg");
// `scale` = how much of the square the 64-unit mark box fills. Home-screen icons are
// cropped to circles and squircles by the system ("maskable"), so the mark stays
// inside the safe middle (within the central 80% circle) and the colour runs to the edge.
// The stack sits a little low in its box, so it is lifted 2 units to look centred.
const svg = (body, scale, radius, label = "", background = TILE) => {
  const box = 96 * scale, off = (96 - box) / 2, k = box / 64, f = (v) => +v.toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"${label ? ` role="img" aria-label="${label}"` : ""}>
  ${background === null ? "" : `<rect width="96" height="96" rx="${radius}" fill="${background}"/>`}
  <g transform="translate(${f(off)} ${f(off - 2 * k)}) scale(${f(k)})">
${body}
  </g>
</svg>
`;
};
const png = async (file, size, body, scale, radius, dir = "client/public", options = {}) => {
  const { background = TILE, opaque = dir.startsWith("native/ios") || dir === "native/www", profile = false, rgba = false } = options;
  let image = sharp(Buffer.from(svg(body, scale, radius, "", background)), { density: 72 * (size / 96) * 2 }).resize(size, size);
  // The default iOS/App Store icon is opaque. A dark appearance deliberately keeps its alpha
  // so iOS can supply the background, as Apple's asset-catalog guidance recommends.
  if (opaque) image = image.flatten({ background: background ?? TILE }).removeAlpha();
  if (rgba) image = image.ensureAlpha();
  if (profile) image = image.withIccProfile("srgb");
  await image.png().toFile(`${dir}/${file}`);
  console.log(file, size);
};
await png("pwa-192x192.png", 192, FULL, 0.74, 0);
await png("pwa-512x512.png", 512, FULL, 0.74, 0);
await png("apple-touch-icon.png", 180, FULL, 0.78, 0);    // iOS rounds the corners itself
await png("favicon-32x32.png", 32, SMALL, 0.8, 22);        // small: solid books, filling more of the tile
// Browser tabs show this at 16 to 32 pixels, so it uses the solid drawing too.
writeFileSync("client/public/favicon.svg", svg(SMALL, 0.8, 22, "App icon"));
// For documents and stores: the full drawing on the rounded tile.
writeFileSync("docs/brand/icon-cairn.svg", svg(FULL, 0.76, 22, "App icon: a cairn of three books, the top one amber"));
console.log("favicon.svg, docs/brand/icon-cairn.svg");
// The iOS app (native/): one square icon (iOS cuts the corners itself) and the launch screen (a big
// square that the phone crops to its own shape, so the mark is small and in the middle).
const IOS = "native/ios/App/App/Assets.xcassets";
const ICON_SET = `${IOS}/AppIcon.appiconset`;
await png("AppIcon-512@2x.png", 1024, FULL, 0.72, 0, ICON_SET, { profile: true });
await png("AppIcon-dark.png", 1024, FULL, 0.72, 0, ICON_SET, { background: null, opaque: false, profile: true });
await png("AppIcon-tinted.png", 1024, FULL.replaceAll(TOP, BOOKS), 0.72, 0, ICON_SET, { background: "#000000", profile: true });
writeFileSync(`${ICON_SET}/Contents.json`, JSON.stringify({
  images: [
    { filename: "AppIcon-512@2x.png", idiom: "universal", platform: "ios", size: "1024x1024" },
    ...["dark", "tinted"].map((value) => ({
      appearances: [{ appearance: "luminosity", value }],
      filename: `AppIcon-${value}.png`, idiom: "universal", platform: "ios", size: "1024x1024",
    })),
  ],
  info: { author: "xcode", version: 1 },
}, null, 2) + "\n");
for (const file of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) await png(file, 2732, FULL, 0.16, 0, `${IOS}/Splash.imageset`);
// The picture on both apps' own "cannot connect" page (native/www/index.html), written INTO the
// page: the Android app serves only the page itself from inside the app, and would look for a file
// beside it on the network, which is exactly what is missing then.
const offlinePage = "native/www/index.html";
const offlineIcon = await sharp(Buffer.from(svg(FULL, 0.74, 0)), { density: 72 * (192 / 96) * 2 })
  .resize(192, 192).flatten({ background: TILE }).png().toBuffer();
writeFileSync(offlinePage, readFileSync(offlinePage, "utf8")
  .replace(/(<img id="icon" src=")[^"]*(")/, `$1data:image/png;base64,${offlineIcon.toString("base64")}$2`));
console.log("native/www/index.html (its icon)");

// The Android app (native/android). Android draws its icon in layers: the indigo tile is the
// background colour (values/ic_launcher_background.xml) and the logo a vector drawing made from
// the SAME paths as the SVGs, so it is sharp at every size. Every launcher cuts the icon to its own
// shape (circle, squircle, teardrop) and keeps at least the middle 66 of its 108 units. The mark's
// square design box is 61.44dp; centre the actual artwork within the safe circle without forcing
// this naturally wider logo to fill a square. The same drawing is the launch
// screen's icon (Android shows it inside a circle two-thirds as wide, which it also fits). A
// one-colour copy from the solid drawing is for Android 13's themed icons (only its shape counts).
const ANDROID = "native/android/app/src/main/res";
const vectorOf = (file, colourOf) => {
  const raw = readFileSync(`docs/brand/${file}`, "utf8");
  // Both source drawings share these bounds. Their visible mark is about 50x42dp, centred at
  // (54,54); androidIconAssets.test.ts checks the actual rendered paths and safe circle.
  const k = 0.96, centreX = 32, centreY = 34.7, f = (v) => +v.toFixed(3);
  const groups = [...raw.matchAll(/<g(?: transform="rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)")?>([\s\S]*?)<\/g>/g)].map(([, angle, x, y, body]) => {
    const paths = [...body.matchAll(/<path([^>]*)\/>/g)].map(([, attrs]) => {
      const attr = (name) => new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1];
      const alpha = attr("opacity") ? ` android:fillAlpha="${attr("opacity")}"` : "";
      return `      <path android:fillColor="${colourOf(attr("fill"))}"${alpha} android:pathData="${attr("d")}"/>`;
    });
    const open = angle ? `    <group android:rotation="${angle}" android:pivotX="${x}" android:pivotY="${y}">` : "    <group>";
    return [open, ...paths, "    </group>"].join("\n");
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- GENERATED by scripts/make-icons.mjs from docs/brand/${file}: do not edit by hand. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
  <group android:translateX="${f(54 - centreX * k)}" android:translateY="${f(54 - centreY * k)}" android:scaleX="${f(k)}" android:scaleY="${f(k)}">
${groups.join("\n")}
  </group>
</vector>
`;
};
const brandColour = (fill) => (fill?.startsWith("var(--logo-accent") ? TOP : BOOKS);
writeFileSync(`${ANDROID}/drawable/ic_launcher_foreground.xml`, vectorOf("mark-cairn.svg", brandColour));
writeFileSync(`${ANDROID}/drawable/ic_launcher_monochrome.xml`, vectorOf("mark-cairn-small.svg", () => "#FFFFFF"));
console.log("ic_launcher_foreground.xml, ic_launcher_monochrome.xml");
// Android 7 has no layered icons: a square tile with soft corners, and a round one.
for (const [dpi, size] of [["mdpi", 48], ["hdpi", 72], ["xhdpi", 96], ["xxhdpi", 144], ["xxxhdpi", 192]]) {
  await png("ic_launcher.png", size, FULL, 0.7, 16, `${ANDROID}/mipmap-${dpi}`);
  await png("ic_launcher_round.png", size, FULL, 0.66, 48, `${ANDROID}/mipmap-${dpi}`);
}
// For the Google Play listing (not in the app): a full square; Play rounds the corners itself.
await png("play-icon-512.png", 512, FULL, 0.66, 0, "native/android/store", { opaque: false, rgba: true, profile: true });
