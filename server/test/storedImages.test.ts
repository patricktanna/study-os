/**
 * Location and other hidden details are removed from every stored picture (owner 2026-12-02,
 * decision 4(c); server/src/storedImages.ts): note photos, handwritten pages, pictures uploaded as
 * documents (HEIC included, whose original is deleted), the ink of lecture marks, and, once, every
 * picture stored before this existed. Each case first checks its fixture carries the details.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const uploads = mkdtempSync(join(tmpdir(), "stored-images-"));
process.env.UPLOAD_DIR = uploads;
delete process.env.DEEPSEEK_API_KEY;

const express = (await import("express")).default;
const sharp = (await import("sharp")).default;
const { openDb } = await import("../src/db.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { createNotesRouter } = await import("../src/notes.js");
const { createMaterialsRouter } = await import("../src/materials.js");
const si = await import("../src/storedImages.js");
const { CAMERA, withGps, gpsOf, pngChunks, jpegMarkers, pngChunk, pngWith, jpegWithComment, pixels, has } = await import("./helpers/gpsPhoto.js");

const db = openDb(":memory:");
let server: Server, base = "", user = "";
beforeAll(async () => {
  user = findOrCreateUser(db, { email: "photos@example.test" });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: user }; next(); });
  app.use("/api", createNotesRouter(db), createMaterialsRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db.close(); rmSync(uploads, { recursive: true, force: true }); });

const stored = (path: string) => readFileSync(join(uploads, basename(path)));
const blob = (buf: Buffer) => new Blob([new Uint8Array(buf)]);
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs", "cICP"]);
const text = (s: string) => pngChunk("tEXt", Buffer.from(`Comment\0${s}`, "latin1"));

/** Nothing hidden: no GPS, no EXIF/XMP/IPTC at all, no camera name anywhere in the bytes. */
async function expectClean(buf: Buffer) {
  expect(await gpsOf(buf)).toBeNull();
  const meta = await sharp(buf).metadata();
  expect(meta.exif).toBeUndefined();
  expect(meta.xmp).toBeUndefined();
  expect(meta.iptc).toBeUndefined();
  expect(has(buf, CAMERA)).toBe(false);
  expect(si.hasHiddenDetails(buf)).toBe(false);
}

describe("the fixtures carry what a phone hides", () => {
  it("GPS and a camera name, in every format", async () => {
    for (const f of ["jpeg", "png", "webp", "heif"] as const) {
      const buf = await withGps(f);
      expect(await gpsOf(buf), f).toEqual({ lat: [13, 45, 0], lon: [100, 37, 0] });
      expect(has(buf, CAMERA), f).toBe(true);
    }
  });
});

describe("cleaning without moving a pixel", () => {
  it("JPEG: EXIF/GPS, comments, a thumbnail in the header and anything after the image go", async () => {
    const gps = await withGps("jpeg", { width: 64, height: 48 });
    const withAll = Buffer.concat([jpegWithComment(gps, "COMMENT-MARKER"), Buffer.from("....ftypmp42 VIDEO-MARKER")]);
    expect(si.hasHiddenDetails(withAll)).toBe(true);
    const out = si.stripJpegMetadata(withAll);
    await expectClean(out);
    expect(has(out, "COMMENT-MARKER") || has(out, "VIDEO-MARKER")).toBe(false);
    expect(await pixels(out)).toEqual(await pixels(gps));
    // A progressive JPEG (several scans) too.
    const progressive = await sharp(gps).jpeg({ progressive: true }).withExif({ IFD0: { Make: CAMERA } }).toBuffer();
    const p = si.stripImageMetadata(progressive);
    await expectClean(p);
    expect(await pixels(p)).toEqual(await pixels(progressive));
    // A JFIF header with a 1×1 thumbnail keeps the header, loses the thumbnail.
    const plain = await sharp(gps).jpeg().toBuffer();
    const jfif = Buffer.from([0xff, 0xe0, 0, 19, ...Buffer.from("JFIF\0", "latin1"), 1, 1, 0, 0, 1, 0, 1, 1, 1, 0xab, 0xcd, 0xef]);
    const thumb = Buffer.concat([plain.subarray(0, 2), jfif, plain.subarray(2)]);
    expect(si.hasHiddenDetails(thumb)).toBe(true);
    const t = si.stripImageMetadata(thumb);
    expect(t.includes(Buffer.from([0xab, 0xcd, 0xef]))).toBe(false);
    expect(jpegMarkers(t)[0]).toBe("e0");
    expect(await pixels(t)).toEqual(await pixels(plain));
  });

  it("PNG: eXIf, text and time chunks and anything after the end go", async () => {
    const gps = await withGps("png");
    const tagged = Buffer.concat([pngWith(gps, text("GPS 13.75 100.62"), pngChunk("tIME", Buffer.alloc(7))), Buffer.from("TRAILER")]);
    expect(pngChunks(tagged)).toEqual(expect.arrayContaining(["eXIf", "tEXt", "tIME"]));
    const out = si.stripPngMetadata(tagged);
    await expectClean(out);
    expect(pngChunks(out).every((c) => PNG_KEEP.has(c))).toBe(true);
    expect(has(out, "GPS 13.75") || has(out, "TRAILER")).toBe(false);
    expect(await pixels(out)).toEqual(await pixels(gps));
  });

  it("WebP: EXIF and XMP go and the header says so", async () => {
    const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description>XMP-MARKER</rdf:Description></rdf:RDF></x:xmpmeta>';
    const webp = await sharp(await withGps("webp")).withExif({ IFD0: { Make: CAMERA } }).withXmp(xmp).webp({ lossless: true }).toBuffer();
    expect(has(webp, "XMP-MARKER")).toBe(true);
    const out = si.stripImageMetadata(webp);
    await expectClean(out);
    expect(has(out, "XMP-MARKER")).toBe(false);
    expect(await pixels(out)).toEqual(await pixels(webp));
  });

  it("leaves a picture with nothing hidden byte for byte, and refuses what it cannot read", async () => {
    const plain = sharp({ create: { width: 30, height: 20, channels: 3, background: "#123" } });
    for (const buf of [await plain.clone().jpeg().toBuffer(), await plain.clone().png().toBuffer(), await plain.clone().webp().toBuffer()]) {
      expect(si.hasHiddenDetails(buf)).toBe(false);
      expect(si.stripImageMetadata(buf).equals(buf)).toBe(true);
    }
    const jpeg = await plain.clone().jpeg().toBuffer();
    for (const bad of [Buffer.from("%PDF-1.4 not a picture"), jpeg.subarray(0, jpeg.length - 40), Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff]), (await plain.clone().png().toBuffer()).subarray(0, 30)]) {
      expect(() => si.stripImageMetadata(bad)).toThrow();
      expect(si.hasHiddenDetails(bad)).toBe(true);
    }
  });

  it("sharp is never asked to keep or write metadata in storedImages.ts", () => {
    const source = readFileSync(new URL("../src/storedImages.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(source).not.toMatch(/withMetadata|keepMetadata|keepExif|withExif|withXmp|keepXmp|keepIccProfile|withIccProfile|keepIptc/);
  });
});

describe("what a student stores", () => {
  const postNote = (form: FormData) => fetch(`${base}/notes`, { method: "POST", body: form });
  const upload = async (buf: Buffer, name: string) => {
    const form = new FormData();
    form.append("course_code", "ACC1101");
    form.append("file", blob(buf), name);
    return fetch(`${base}/materials/upload`, { method: "POST", body: form });
  };

  it("a note photo", async () => {
    const form = new FormData();
    form.append("raw_text", "photo note");
    form.append("images", blob(await withGps("jpeg")), "camera.jpg");
    const r = await postNote(form);
    expect(r.status).toBe(201);
    const { image_paths } = (await r.json()) as { image_paths: string[] };
    await expectClean(stored(image_paths[0]));
  });

  it("a handwritten PNG page keeps every pixel and its stroke positions", async () => {
    const page = await withGps("png", { width: 50, height: 30, background: "#fff" });
    const tagged = pngWith(page, text("GPS 13.75 100.62"));
    const form = new FormData();
    form.append("images", blob(tagged), "handwriting.png");
    form.append("handwriting_image_index", "0");
    form.append("handwriting_strokes", "[[0.1,0.2,0.8,0.9]]");
    const r = await postNote(form);
    expect(r.status).toBe(201);
    const note = (await r.json()) as { id: number; image_paths: string[] };
    const out = stored(note.image_paths[0]);
    await expectClean(out);
    expect(pngChunks(out).every((c) => PNG_KEEP.has(c))).toBe(true);
    expect(await pixels(out)).toEqual(await pixels(page));
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([50, 30]);
    expect(db.prepare("SELECT stroke_bounds FROM sketch_pages WHERE note_id = ?").get(note.id)).toEqual({ stroke_bounds: "[[0.1,0.2,0.8,0.9]]" });
  });

  it("a handwritten JPEG page keeps every pixel", async () => {
    const page = await withGps("jpeg", { width: 48, height: 32 });
    const form = new FormData();
    form.append("images", blob(page), "handwriting.jpg");
    form.append("handwriting_image_index", "0");
    const r = await postNote(form);
    expect(r.status).toBe(201);
    const out = stored(((await r.json()) as { image_paths: string[] }).image_paths[0]);
    await expectClean(out);
    expect(jpegMarkers(out)).not.toContain("e1");
    expect(await pixels(out)).toEqual(await pixels(page));
  });

  it("an unreadable photo saves nothing and leaves no file", async () => {
    const before = readdirSync(uploads).length;
    const form = new FormData();
    form.append("raw_text", "x");
    form.append("images", blob(Buffer.from("not a photo")), "x.jpg");
    const r = await postNote(form);
    expect(r.status).toBe(415);
    expect(((await r.json()) as { code: string }).code).toBe("PHOTO_UNREADABLE");
    expect(readdirSync(uploads).length).toBe(before);
  });

  it("document pictures: JPEG, PNG and WEBP, stored clean, the original gone", async () => {
    for (const [format, name, ext] of [["jpeg", "scan.jpg", "jpg"], ["png", "scan.png", "png"], ["webp", "scan.webp", "jpg"]] as const) {
      const before = new Set(readdirSync(uploads));
      const original = await withGps(format, { width: 60, height: 40 });
      const r = await upload(original, name);
      expect(r.status, name).toBe(201);
      const id = ((await r.json()) as { id: number }).id;
      const { file_path, file_size } = db.prepare("SELECT file_path, file_size FROM materials WHERE id = ?").get(id) as { file_path: string; file_size: number };
      expect(file_path.endsWith(`.${ext}`), name).toBe(true);
      const out = stored(file_path);
      await expectClean(out);
      expect(file_size).toBe(out.length);
      if (format !== "webp") expect(await pixels(out), name).toEqual(await pixels(original)); // upright JPEG and PNG: lossless
      expect(readdirSync(uploads).filter((f) => !before.has(f)), name).toEqual([basename(file_path)]);
    }
  });

  it("a HEIC/HEIF picture becomes a JPEG and its original is deleted", async () => {
    const before = new Set(readdirSync(uploads));
    const r = await upload(await withGps("heif"), "IMG_0001.HEIC");
    expect(r.status).toBe(201);
    const { file_path } = db.prepare("SELECT file_path FROM materials WHERE id = ?").get(((await r.json()) as { id: number }).id) as { file_path: string };
    expect(file_path).toMatch(/\.jpg$/);
    await expectClean(stored(file_path));
    const added = readdirSync(uploads).filter((f) => !before.has(f));
    expect(added).toEqual([basename(file_path)]);
    expect(added.some((f) => /\.(heic|heif|part)$/i.test(f))).toBe(false);
  });

  it("a picture the camera stored sideways is turned upright before its details go", async () => {
    const r = await upload(await withGps("jpeg", { width: 40, height: 20, orientation: 6 }), "sideways.jpg");
    expect(r.status).toBe(201);
    const { file_path } = db.prepare("SELECT file_path FROM materials WHERE id = ?").get(((await r.json()) as { id: number }).id) as { file_path: string };
    const out = stored(file_path);
    await expectClean(out);
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height, meta.orientation ?? 1]).toEqual([20, 40, 1]);
  });
});

describe("what was stored before this existed is cleaned once", () => {
  it("note photos, pen pages, documents, page images and the ink of lecture marks", async () => {
    const dir = mkdtempSync(join(tmpdir(), "stored-images-old-"));
    const old = openDb(":memory:");
    const u = findOrCreateUser(old, { email: "old@example.test" });
    const put = (name: string, buf: Buffer) => { writeFileSync(join(dir, name), buf); return `/api/uploads/${name}`; };
    const photo = put("note_photo.jpg", await withGps("jpeg"));
    const penSource = await withGps("png", { width: 30, height: 30, background: "#fff" });
    const pen = put("note_pen.png", pngWith(penSource, text("GPS 13.75 100.62")));
    const webp = put("mat_old.webp", await withGps("webp"));
    const sideways = put("mat_side.jpg", await withGps("jpeg", { width: 40, height: 20, orientation: 6 }));
    const pagePic = put("mat_9_p1.jpg", await withGps("jpeg"));
    const pdf = put("mat_doc.pdf", Buffer.from(`%PDF-1.4 ${CAMERA}`));
    put("stray.jpg", await withGps("jpeg")); // no row names it: the sweep's job, not this one
    old.prepare("INSERT INTO notes (user_id, created_at, image_paths, handwriting_image_index) VALUES (?, datetime('now'), ?, 1)").run(u, JSON.stringify([photo, pen]));
    const mat = (path: string, type: string) => Number(old.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'f', ?, ?, datetime('now'))").run(u, type, path).lastInsertRowid);
    mat(webp, "image"); mat(sideways, "image");
    old.prepare("INSERT INTO material_pages (material_id, page_num, image_path, created_at) VALUES (?, 1, ?, datetime('now'))").run(mat(pdf, "pdf"), pagePic);
    const inkSource = await sharp({ create: { width: 8, height: 8, channels: 4, background: "#00668880" } }).png().toBuffer();
    old.prepare("INSERT INTO lecture_annotations (user_id, lecture_id, client_key, quote, prefix, suffix, mark, png, colors) VALUES (?, 1, 'k', 'q', '', '', 'underline', ?, '[]')")
      .run(u, pngWith(inkSource, text("GPS 13.75 100.62")));
    const stray = readFileSync(join(dir, "stray.jpg"));
    const names = ["note_photo.jpg", "note_pen.png", "mat_old.webp", "mat_side.jpg", "mat_9_p1.jpg"];

    const first = await si.cleanStoredImagesOnce(old, dir);
    expect(first).toEqual({ status: "done", cleaned: 6, failed: 0, removed: 0 });
    for (const n of names) await expectClean(readFileSync(join(dir, n)));
    expect(await pixels(readFileSync(join(dir, "note_pen.png")))).toEqual(await pixels(penSource));
    const side = await sharp(readFileSync(join(dir, "mat_side.jpg"))).metadata();
    expect([side.width, side.height]).toEqual([20, 40]);
    const ink = old.prepare("SELECT png FROM lecture_annotations").pluck().get() as Buffer;
    await expectClean(ink);
    expect(await pixels(ink)).toEqual(await pixels(inkSource));
    expect(readFileSync(join(dir, "mat_doc.pdf")).toString()).toContain(CAMERA); // PDFs are kept as uploaded
    expect(readFileSync(join(dir, "stray.jpg")).equals(stray)).toBe(true);
    expect(readdirSync(dir).some((f) => f.endsWith(".cleaning"))).toBe(false);

    const times = names.map((n) => statSync(join(dir, n)).mtimeMs);
    expect(await si.cleanStoredImagesOnce(old, dir)).toEqual({ status: "already", cleaned: 0, failed: 0, removed: 0 });
    expect(names.map((n) => statSync(join(dir, n)).mtimeMs)).toEqual(times);
    old.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("is not marked done while a picture still carries its location: it tries again, then deletes what nothing can clean", async () => {
    const dir = mkdtempSync(join(tmpdir(), "stored-images-corrupt-"));
    const d = openDb(":memory:");
    const u = findOrCreateUser(d, { email: "corrupt@example.test" });
    // A JPEG that carries GPS in its EXIF but whose image data is broken: neither the byte strip nor sharp can clean it.
    const good = await withGps("jpeg");
    const sos = good.indexOf(Buffer.from([0xff, 0xda]));
    const corrupt = Buffer.concat([good.subarray(0, sos), Buffer.from([0xff, 0xda, 0x00])]);
    expect(si.hasHiddenDetails(corrupt)).toBe(true);
    writeFileSync(join(dir, "note_broken.jpg"), corrupt);
    d.prepare("INSERT INTO notes (user_id, created_at, image_paths) VALUES (?, datetime('now'), ?)").run(u, JSON.stringify(["/api/uploads/note_broken.jpg"]));
    for (let run = 1; run < si.IMAGE_CLEAN_MAX_TRIES; run++) {
      expect(await si.cleanStoredImagesOnce(d, dir)).toEqual({ status: "retry", cleaned: 0, failed: 1, removed: 0 });
      expect(readdirSync(dir)).toEqual(["note_broken.jpg"]);
      expect(si.imageCleanWarning(d)).toMatch(/1 stored picture\(s\) still carry hidden details/);
    }
    expect(await si.cleanStoredImagesOnce(d, dir)).toEqual({ status: "done", cleaned: 0, failed: 0, removed: 1 });
    expect(readdirSync(dir)).toEqual([]);
    expect(si.imageCleanWarning(d)).toBeNull();
    expect(await si.cleanStoredImagesOnce(d, dir)).toMatchObject({ status: "already" });
    d.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("never brings back a picture its owner deleted while the clean-up was running", async () => {
    const dir = mkdtempSync(join(tmpdir(), "stored-images-race-"));
    const d = openDb(":memory:");
    const u = findOrCreateUser(d, { email: "race@example.test" });
    writeFileSync(join(dir, "mat_race.jpg"), await withGps("jpeg"));
    d.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'f', 'image', '/api/uploads/mat_race.jpg', datetime('now'))").run(u);
    const running = si.cleanStoredImagesOnce(d, dir); // stops at its first await (reading the picture)
    d.prepare("DELETE FROM materials").run(); // she deletes the document meanwhile…
    rmSync(join(dir, "mat_race.jpg")); // …and its file goes
    await running;
    expect(readdirSync(dir)).toEqual([]);
    d.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
