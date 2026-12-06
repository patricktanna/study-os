#!/usr/bin/env node
// Export approved, tagged store fields without adding headings or formatting to pasted text.
// Run: node scripts/export-store-listings.mjs [--check] [--zip]
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "native/store-listing");
const check = process.argv.includes("--check");
const zip = process.argv.includes("--zip");
if (process.argv.slice(2).some((arg) => !["--check", "--zip"].includes(arg))) {
  throw new Error("Usage: node scripts/export-store-listings.mjs [--check] [--zip]");
}

const sources = [
  { path: "native/ios/store/APP_STORE.md", marker: "store", prefix: "apple", locales: { th: "th", "en-GB": "en-US" } },
  { path: "native/android/store/LISTING.md", marker: "play", prefix: "play", locales: { th: "th", "en-US": "en-US" } },
];
const files = new Map();
for (const source of sources) {
  const text = readFileSync(resolve(root, source.path), "utf8");
  const marked = [...text.matchAll(new RegExp(`^<!-- ${source.marker}:([A-Za-z-]+):([a-z-]+) -->\\s*$`, "gm"))];
  const pattern = new RegExp(`^<!-- ${source.marker}:([A-Za-z-]+):([a-z-]+) -->\\n(?:\\n)*\x60\x60\x60text\\n([\\s\\S]*?)\\n\x60\x60\x60(?:\\n|$)`, "gm");
  const parsed = [...text.matchAll(pattern)];
  if (parsed.length !== marked.length || parsed.length === 0) throw new Error(`Malformed or missing tagged fields in ${source.path}`);
  for (const [, locale, field, body] of parsed) {
    const folder = source.locales[locale];
    if (!folder) throw new Error(`Unsupported locale ${locale} in ${source.path}`);
    const name = `${folder}/${source.prefix}-${field}.txt`;
    if (files.has(name)) throw new Error(`Duplicate field: ${name}`);
    if (!body.trim()) throw new Error(`Empty field: ${name}`);
    files.set(name, `${body}\n`);
  }
}

const textFieldCount = files.size;
const order = [
  ["01-trail.jpg", "วางเส้นทางสู่ปริญญา"],
  ["02-term-credits.jpg", "ปรับหน่วยกิตแต่ละเทอม"],
  ["03-passed-courses.jpg", "เพิ่มวิชาที่ผ่านแล้ว"],
  ["04-study-plan.jpg", "จัดเวลาอ่านก่อนสอบ"],
  ["05-timetable.jpg", "ดูตารางเรียน"],
  ["06-exams.jpg", "รู้วันสอบ"],
  ["07-notes.jpg", "เก็บโน้ตเลกเชอร์"],
  ["08-remaining-courses.jpg", "ดูวิชาที่ยังเหลือ"],
];
const sets = [
  { platform: "apple", device: "iphone", source: "native/ios/store/screenshots/th/iphone", width: 1206, height: 2622 },
  { platform: "apple", device: "iphone-large", source: "native/ios/store/screenshots/th/iphone-large", width: 1320, height: 2868 },
  { platform: "apple", device: "ipad", source: "native/ios/store/screenshots/th/ipad", width: 2064, height: 2752 },
  { platform: "play", device: "phone", source: "native/android/store/screenshots/th", width: 1080, height: 1920 },
];
const sharp = createRequire(resolve(root, "server/package.json"))("sharp");
const assets = [];
async function asset(source, destination, width, height, kind) {
  const bytes = readFileSync(resolve(root, source));
  const metadata = await sharp(bytes).metadata();
  if (metadata.width !== width || metadata.height !== height || metadata.hasAlpha && kind === "screenshot") {
    throw new Error(`Unexpected dimensions or screenshot transparency: ${source}`);
  }
  const entry = { source, archive: destination, width, height, kind, sha256: createHash("sha256").update(bytes).digest("hex") };
  assets.push(entry);
  return entry;
}
const screenshotSets = [];
for (const set of sets) {
  const images = [];
  for (const [filename, title] of order) {
    const image = await asset(`${set.source}/${filename}`, `screenshots/${set.platform}/th/${set.device}/${filename}`, set.width, set.height, "screenshot");
    images.push({ order: images.length + 1, title, ...image });
  }
  screenshotSets.push({ platform: set.platform, device: set.device, locale: "th", images });
}
const listingImages = [
  await asset("native/android/store/feature-graphic-th.png", "images/play/feature-graphic-th.png", 1024, 500, "feature-graphic"),
  await asset("native/android/store/play-icon-512.png", "images/play/play-icon-512.png", 512, 512, "store-icon"),
];
files.set("screenshots-manifest.json", JSON.stringify({ primaryLocale: "th", screenshotSets, listingImages }, null, 2) + "\n");
files.set("SCREENSHOTS.md", `# Thai screenshots and upload order

All current screenshots are Thai JPEGs. Use the numbered order below for every device set.
The separate sizes contain the same eight screens. Upload each set to its matching store/device
slot; do not mix device sizes in one slot. The larger iPhone set is supplied separately from
the standard iPhone set so the appropriate accepted size can be selected in App Store Connect.

| Order | File | Screen |
|---|---|---|
${order.map(([file, title], index) => `| ${index + 1} | ${file} | ${title} |`).join("\n")}

| Set | Size | Repository source | Folder inside the ZIP |
|---|---|---|---|
${sets.map((set) => `| ${set.platform} / ${set.device} | ${set.width} × ${set.height} | \`${set.source}/\` | \`screenshots/${set.platform}/th/${set.device}/\` |`).join("\n")}

The ZIP also includes the Thai Play feature graphic (1024 × 500) and Play icon (512 × 512)
in \`images/play/\`. Apple's app icon comes from the uploaded app build, so no separate
App Store icon image is required by this pack.

\`screenshots-manifest.json\` lists every source file, archive path, dimensions and SHA-256.
In the repository the pack references the source images above; the ZIP includes their actual
bytes and can be used on its own. The old fourteen Android PNGs are preserved under
\`native/android/store/screenshots/legacy-2026-12-02/{th,en}/\` and are not included in the ZIP.
There is no current English screenshot set in this pack; English text remains available.
`);

files.set("README.md", `# Termtrail store listing upload pack

Thai is the primary language for both stores. Each UTF-8 \`.txt\` file contains only the text
for one field, ready to paste. The \`apple-\` files are for App Store Connect; \`play-\` files
are for Google Play Console.

- \`th/\`: Thai fields for both stores.
- \`en-US/\`: secondary English pack. **Google Play uses en-US. Apple text comes from the
  en-GB (English U.K.) localisation and keeps British spelling; paste the Apple files into
  English (U.K.) in App Store Connect.** The shared folder name does not change that locale.
- The repository's \`en-US/apple-review-notes.txt\` contains English reviewer instructions,
  not public description text. **This file is excluded from the ZIP.** Enter reviewer credentials
  only in the consoles' secure sign-in fields; none are in this pack.
- \`SCREENSHOTS.md\` gives the upload order, device sizes and image locations.
  \`screenshots-manifest.json\` records the current 32 Thai screenshots and two Play listing images.

The source documents are \`native/ios/store/APP_STORE.md\` and
\`native/android/store/LISTING.md\`. Edit their tagged fields, then regenerate from the repository
root with \`node scripts/export-store-listings.mjs\`. Use
\`node scripts/export-store-listings.mjs --check\` to check that this pack still matches them.
Run \`node scripts/export-store-listings.mjs --zip\` to produce the self-contained archive
\`native/build/termtrail-store-listing-th-primary.zip\`, containing public Thai/English text,
current Thai screenshots, the Thai Play feature graphic and Play icon, and these instructions.
The archive excludes reviewer notes, credentials, demo databases and legacy screenshots.
Field limits and listing claims are checked by
\`npm run test --workspace server -- --run test/storeListing.test.ts\`.

Thai default links: [support](https://termtrail.com/support/),
[privacy](https://termtrail.com/privacy/), and [account deletion](https://termtrail.com/delete-account/).
Each offers English too.

This pack does not submit, publish or release either app. Apple Thai metadata has been saved as
a draft; no store review submission is recorded by this pack. Before using the review notes,
complete and verify the release prerequisites in the Apple source document, including Apple
sign-in, public registration, reviewer access and AI reports.
`);

const stale = [];
for (const [name, text] of files) {
  const path = resolve(output, name);
  if (check) {
    let current;
    try { current = readFileSync(path, "utf8"); } catch { current = undefined; }
    if (current !== text) stale.push(name);
  } else {
    mkdirSync(resolve(path, ".."), { recursive: true });
    writeFileSync(path, text);
  }
}
if (stale.length) throw new Error(`Store text pack is missing or stale: ${stale.join(", ")}. Run node scripts/export-store-listings.mjs.`);
console.log(`${check ? "Checked" : "Exported"} ${textFieldCount} store text fields, instructions and manifest for ${assets.length} images in native/store-listing.`);

if (zip) {
  const staging = mkdtempSync(resolve(tmpdir(), "termtrail-store-listing-"));
  const archive = resolve(root, "native/build/termtrail-store-listing-th-primary.zip");
  const next = archive + ".partial.zip";
  try {
    const archiveFiles = [];
    for (const [name, text] of files) {
      if (name.endsWith("-review-notes.txt")) continue;
      const path = resolve(staging, name);
      mkdirSync(resolve(path, ".."), { recursive: true });
      writeFileSync(path, text);
      archiveFiles.push(name);
    }
    for (const item of assets) {
      const path = resolve(staging, item.archive);
      mkdirSync(resolve(path, ".."), { recursive: true });
      copyFileSync(resolve(root, item.source), path);
      archiveFiles.push(item.archive);
    }
    mkdirSync(resolve(archive, ".."), { recursive: true });
    if (existsSync(next)) rmSync(next);
    execFileSync("zip", ["-q", "-X", next, ...archiveFiles.sort()], { cwd: staging });
    // Replacing the ZIP is safe only after the complete temporary archive passes integrity checks.
    execFileSync("unzip", ["-tqq", next]);
    renameSync(next, archive);
    console.log(`Created native/build/termtrail-store-listing-th-primary.zip (${archiveFiles.length} files).`);
  } finally {
    rmSync(staging, { recursive: true, force: true });
    if (existsSync(next)) rmSync(next);
  }
}
