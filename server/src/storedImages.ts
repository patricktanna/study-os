/**
 * Every picture the server keeps goes through this file (owner 2026-12-02, decision 4(c)): what a
 * phone or camera hides inside a picture is removed before it is stored. That is where and when it
 * was taken (EXIF, GPS), the camera, XMP, IPTC and comments, and anything after the image itself
 * (some phones put a short video or a second picture there). Only the pixels and what is needed
 * to show their colours stay.
 *
 * - Note photos are re-made by sharp (notePhoto), which writes no metadata.
 * - Handwritten pages (pen pages) and the ink of lecture marks are cleaned WITHOUT re-making them
 *   (stripImageMetadata), so not one pixel moves: their stroke positions are stored separately.
 * - Pictures uploaded as documents (documentPicture): cleaned the same lossless way when they are
 *   upright JPEG or PNG; turned upright and re-made when the camera stored them sideways; any
 *   other kind (WEBP, HEIC/HEIF) becomes a JPEG.
 * - What was stored before this existed is cleaned once (cleanStoredImagesOnce, from retention.ts).
 *
 * Whatever path a picture takes, the result is checked by hasHiddenDetails before it is written:
 * if anything is left, nothing is stored. ai.ts uses the same check before a picture is sent to AI.
 * sharp writes NO metadata unless asked: never add withMetadata, keepMetadata, keepExif, withExif,
 * withXmp or keepIccProfile here (storedImages.test.ts fails if you do).
 * PDF and text files are kept as uploaded (a PDF's own details and pictures inside it stay).
 */
import sharp from "sharp";
import { readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { maintenanceDone, maintenanceRecord, markMaintenance, type DB } from "./db.js";
import { isUploadUsed, referencedUploadNames } from "./uploadFiles.js";

export type ImageFormat = "jpeg" | "png" | "webp" | "gif";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** The picture's format, read from its first bytes (never from its name). */
export function imageFormat(buf: Buffer): ImageFormat | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) return "png";
  if (buf.length >= 12 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (buf.length >= 4 && buf.toString("latin1", 0, 4) === "GIF8") return "gif";
  return null;
}

// ---------- JPEG ----------
type Part = { marker: number; start: number; end: number };

/**
 * The JPEG's parts from its start to its end marker (EOI); the compressed image data belongs to
 * the scan (SOS) before it. Throws on anything malformed or cut short.
 */
function jpegParts(buf: Buffer): { parts: Part[]; end: number } {
  if (imageFormat(buf) !== "jpeg") throw new Error("not a JPEG");
  const parts: Part[] = [];
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) throw new Error("bad JPEG");
    while (i + 1 < buf.length && buf[i + 1] === 0xff) i++; // fill bytes before a marker
    if (i + 1 >= buf.length) break;
    const m = buf[i + 1];
    if (m === 0xd9) {
      parts.push({ marker: m, start: i, end: i + 2 });
      return { parts, end: i + 2 };
    }
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) { parts.push({ marker: m, start: i, end: i + 2 }); i += 2; continue; }
    if (m === 0x00 || m === 0xd8 || i + 4 > buf.length) throw new Error("bad JPEG");
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) throw new Error("bad JPEG");
    let end = i + 2 + len;
    if (m === 0xda) {
      // Compressed data: a 0xFF in it is followed by 0x00 (a stuffed byte) or a restart marker.
      while (end < buf.length) {
        const ff = buf.indexOf(0xff, end); // native search: a large photo is read in milliseconds
        if (ff < 0) { end = buf.length; break; }
        end = ff;
        const next = buf[end + 1];
        if (next === 0x00 || (next !== undefined && next >= 0xd0 && next <= 0xd7)) { end += 2; continue; }
        break;
      }
    }
    parts.push({ marker: m, start: i, end });
    i = end;
  }
  throw new Error("JPEG cut short");
}

const jpegTag = (buf: Buffer, p: Part, n: number) => buf.toString("latin1", p.start + 4, p.start + 4 + n);
/** The JFIF header with no thumbnail: exactly 16 bytes of content, thumbnail size 0×0. */
const jfifPlain = (buf: Buffer, p: Part) => p.end - p.start === 18 && buf[p.start + 16] === 0 && buf[p.start + 17] === 0;

/** May this part stay? The image itself and its colour data only. */
function jpegPartAllowed(buf: Buffer, p: Part): boolean {
  const m = p.marker;
  if (m === 0xd9 || (m >= 0xd0 && m <= 0xd7)) return true; // end, restart
  if (m >= 0xc0 && m <= 0xcf && m !== 0xc8) return true; // frame headers, Huffman and arithmetic tables
  if (m >= 0xda && m <= 0xdf) return true; // scan with its data, quantisation tables, restart interval…
  if (m === 0xe0) return jpegTag(buf, p, 5) === "JFIF\0" && jfifPlain(buf, p);
  if (m === 0xe2) return jpegTag(buf, p, 12) === "ICC_PROFILE\0"; // colours (not a second picture: MPF)
  if (m === 0xee) return jpegTag(buf, p, 5) === "Adobe"; // colour transform
  return false; // EXIF/GPS, XMP, IPTC/Photoshop, comments, maker data, JFXX thumbnails, anything unknown
}

/** A JPEG without its hidden details, the compressed image copied byte for byte (no pixel changes). */
export function stripJpegMetadata(buf: Buffer): Buffer {
  const { parts } = jpegParts(buf);
  const out: Buffer[] = [Buffer.from([0xff, 0xd8])];
  for (const p of parts) {
    if (p.marker === 0xe0 && jpegTag(buf, p, 5) === "JFIF\0" && p.end - p.start >= 18) {
      // Keep the header, drop any thumbnail in it (a thumbnail can show what was cropped away).
      out.push(Buffer.from([0xff, 0xe0, 0x00, 0x10]), buf.subarray(p.start + 4, p.start + 16), Buffer.from([0, 0]));
    } else if (jpegPartAllowed(buf, p)) {
      out.push(buf.subarray(p.start, p.end));
    }
  }
  return Buffer.concat(out); // nothing after the end marker is copied
}

// ---------- PNG ----------
/** Chunks that are the image or its colours. Everything else goes (eXIf, tEXt, zTXt, iTXt, tIME…). */
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs", "cICP"]);

function pngChunks(buf: Buffer): { type: string; start: number; end: number }[] {
  if (imageFormat(buf) !== "png") throw new Error("not a PNG");
  const chunks: { type: string; start: number; end: number }[] = [];
  for (let i = 8; i < buf.length;) {
    if (i + 12 > buf.length) throw new Error("PNG cut short");
    const type = buf.toString("latin1", i + 4, i + 8);
    const end = i + 12 + buf.readUInt32BE(i);
    if (end > buf.length) throw new Error("PNG cut short");
    chunks.push({ type, start: i, end });
    if (type === "IEND") return chunks;
    i = end;
  }
  throw new Error("PNG has no end");
}

/** A PNG without its hidden details; the image chunks are copied byte for byte (each carries its own CRC). */
export function stripPngMetadata(buf: Buffer): Buffer {
  const kept = pngChunks(buf).filter((c) => PNG_KEEP.has(c.type)).map((c) => buf.subarray(c.start, c.end));
  return Buffer.concat([PNG_SIGNATURE, ...kept]);
}

// ---------- WebP ----------
const WEBP_KEEP = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ANIM", "ANMF", "ICCP"]);
const VP8X_EXIF = 0x08, VP8X_XMP = 0x04;

function webpChunks(buf: Buffer): { chunks: { type: string; start: number; end: number }[]; end: number } {
  if (imageFormat(buf) !== "webp") throw new Error("not a WebP");
  const end = 8 + buf.readUInt32LE(4);
  if (end > buf.length || end < 12) throw new Error("WebP cut short");
  const chunks: { type: string; start: number; end: number }[] = [];
  for (let i = 12; i < end;) {
    if (i + 8 > end) throw new Error("bad WebP");
    const size = buf.readUInt32LE(i + 4);
    const next = i + 8 + size + (size % 2);
    if (next > end) throw new Error("WebP cut short");
    chunks.push({ type: buf.toString("latin1", i, i + 4), start: i, end: next });
    i = next;
  }
  return { chunks, end };
}

/** A WebP without EXIF and XMP (and the header's flags for them cleared); the image copied byte for byte. */
export function stripWebpMetadata(buf: Buffer): Buffer {
  const kept = webpChunks(buf).chunks.filter((c) => WEBP_KEEP.has(c.type)).map((c) => {
    const chunk = Buffer.from(buf.subarray(c.start, c.end));
    if (c.type === "VP8X") chunk[8] &= ~(VP8X_EXIF | VP8X_XMP);
    return chunk;
  });
  const body = Buffer.concat(kept);
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "latin1");
  header.writeUInt32LE(body.length + 4, 4);
  header.write("WEBP", 8, "latin1");
  return Buffer.concat([header, body]);
}

// ---------- one check for everything ----------
/**
 * Does the picture carry anything beyond its pixels and colours (where and when it was taken, the
 * camera, comments, anything after the image)? Read from the bytes themselves, because sharp does
 * not report everything (a JPEG comment, for one). Anything that cannot be read counts as "yes".
 */
export function hasHiddenDetails(buf: Buffer): boolean {
  try {
    switch (imageFormat(buf)) {
      case "jpeg": {
        const { parts, end } = jpegParts(buf);
        return end !== buf.length || parts.some((p) => !jpegPartAllowed(buf, p));
      }
      case "png": {
        const chunks = pngChunks(buf);
        return chunks[chunks.length - 1].end !== buf.length || chunks.some((c) => !PNG_KEEP.has(c.type));
      }
      case "webp": {
        const { chunks, end } = webpChunks(buf);
        if (end !== buf.length) return true;
        if (chunks.some((c) => !WEBP_KEEP.has(c.type))) return true;
        const vp8x = chunks.find((c) => c.type === "VP8X");
        return !!vp8x && (buf[vp8x.start + 8] & (VP8X_EXIF | VP8X_XMP)) !== 0;
      }
      default:
        return true; // GIF and anything else: always re-made, never kept or sent as it is
    }
  } catch {
    return true;
  }
}

/** The picture itself, if nothing hidden is left in it; otherwise an error (and nothing is stored). */
export function assertClean(buf: Buffer): Buffer {
  if (hasHiddenDetails(buf)) throw new Error("the picture still carries hidden details");
  return buf;
}

/** A JPEG, PNG or WebP without its hidden details, pixels untouched. Throws on anything else. */
export function stripImageMetadata(buf: Buffer): Buffer {
  const format = imageFormat(buf);
  const out = format === "jpeg" ? stripJpegMetadata(buf)
    : format === "png" ? stripPngMetadata(buf)
    : format === "webp" ? stripWebpMetadata(buf)
    : null;
  if (!out) throw new Error("not a JPEG, PNG or WebP");
  return assertClean(out);
}

// ---------- what is stored ----------
/** A note photo as stored: upright, on white, at most 4800 px, JPEG. Nothing but pixels. */
export async function notePhoto(buf: Buffer): Promise<Buffer> {
  const out = await sharp(buf).rotate().flatten({ background: "#fff" })
    .resize({ width: 4800, height: 4800, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 91 }).toBuffer();
  return assertClean(out);
}

/** The picture formats a document upload may be (as sharp reads them: HEIC/HEIF/AVIF are "heif"). */
const DOCUMENT_PICTURES = new Set(["jpeg", "png", "webp", "heif"]);

/**
 * A picture uploaded as a document, as stored. An upright JPEG or PNG keeps every pixel (only the
 * hidden details go); one the camera stored sideways is turned upright and re-made; WEBP and
 * HEIC/HEIF become JPEG. Throws when the picture cannot be read (it is then refused and deleted).
 */
export async function documentPicture(buf: Buffer): Promise<{ data: Buffer; ext: "jpg" | "png" }> {
  const meta = await sharp(buf).metadata();
  if (!meta.format || !DOCUMENT_PICTURES.has(meta.format) || (meta.pages ?? 1) !== 1) throw new Error("not a single picture");
  await sharp(buf).resize(1, 1).raw().toBuffer(); // the whole picture can be decoded, not only its header
  const format = imageFormat(buf);
  const upright = (meta.orientation ?? 1) === 1;
  if (format === "jpeg" && upright) return { data: stripImageMetadata(buf), ext: "jpg" };
  if (format === "png" && upright) return { data: stripImageMetadata(buf), ext: "png" };
  if (format === "png") return { data: assertClean(await sharp(buf).rotate().png().toBuffer()), ext: "png" };
  const data = await sharp(buf).rotate().flatten({ background: "#fff" }).jpeg({ quality: 92 }).toBuffer();
  return { data: assertClean(data), ext: "jpg" };
}

/** Re-make a picture in its own format (used only when the lossless clean cannot read it). */
async function remake(buf: Buffer, upright: boolean): Promise<Buffer> {
  const pipeline = upright ? sharp(buf).rotate() : sharp(buf);
  const format = imageFormat(buf);
  const out = format === "png" ? await pipeline.png().toBuffer()
    : format === "webp" ? await pipeline.webp({ quality: 92 }).toBuffer()
    : await pipeline.jpeg({ quality: 92 }).toBuffer();
  return assertClean(out);
}

export const IMAGE_CLEAN_MARK = "image-metadata-2026-12";
/** Unfinished runs of the clean-up so far (`settings`, counts only). */
export const IMAGE_CLEAN_TRIES = "image-metadata-2026-12-tries";
/** After this many hourly runs, a stored file that still cannot be cleaned is deleted. */
export const IMAGE_CLEAN_MAX_TRIES = 5;

/**
 * Once: clean every picture stored before this file existed, in the upload folder and in the
 * database (the ink of lecture marks). The file names stay, so every row still points at its
 * file. Note photos and pen pages are cleaned without re-making them; a document picture the
 * camera stored sideways is turned upright. A file that a student deletes while this runs is not
 * brought back. Recorded as done in `settings` with counts only, and ONLY when nothing is left with
 * hidden details: otherwise it runs again every hour (it changes only what still has them). A file
 * that neither the lossless strip nor sharp can clean in IMAGE_CLEAN_MAX_TRIES runs is deleted (a
 * picture nothing here can read, which would otherwise keep where it was taken for good); the
 * retention log line counts it, and the server warns at start while any is left
 * (`imageCleanWarning`).
 */
export async function cleanStoredImagesOnce(
  db: DB,
  root: string,
): Promise<{ status: "done" | "already" | "retry"; cleaned: number; failed: number; removed: number }> {
  if (maintenanceDone(db, IMAGE_CLEAN_MARK)) return { status: "already", cleaned: 0, failed: 0, removed: 0 };
  const tries = Number(maintenanceRecord(db, IMAGE_CLEAN_TRIES)?.tries ?? 0) + 1;
  const lastTry = tries >= IMAGE_CLEAN_MAX_TRIES;
  let cleaned = 0, failed = 0, removed = 0;
  // Document pictures as uploaded: the only stored files that may still be sideways.
  const documents = new Set(
    (db.prepare("SELECT file_path FROM materials WHERE file_type = 'image' AND file_path IS NOT NULL").pluck().all() as string[])
      .map((p) => p.split("/").pop() ?? ""),
  );
  for (const name of referencedUploadNames(db)) {
    await new Promise((resolve) => setImmediate(resolve)); // one file at a time: requests are answered in between
    const path = join(root, name);
    let buf: Buffer;
    try { buf = readFileSync(path); } catch { continue; } // gone already
    if (!imageFormat(buf) || !hasHiddenDetails(buf)) continue; // a PDF or text file, or clean already
    let out: Buffer | null = null;
    try {
      const sideways = documents.has(name) && ((await sharp(buf).metadata()).orientation ?? 1) !== 1;
      out = sideways ? await remake(buf, true) : stripImageMetadata(buf);
    } catch {
      try { out = await remake(buf, documents.has(name)); } catch { out = null; }
    }
    if (!out || hasHiddenDetails(out)) {
      // Nothing here can clean it. After the last try it goes: a picture that keeps where it was taken
      // must not stay stored (decision 4(c)); one nothing can read is not one anyone can see either.
      if (lastTry) { try { unlinkSync(path); removed++; } catch { failed++; } } else failed++;
      continue;
    }
    const temp = `${path}.cleaning`;
    try {
      writeFileSync(temp, out, { mode: 0o600 });
      // Synchronous from here: a note deleted meanwhile keeps its photo deleted.
      if (isUploadUsed(db, name)) { renameSync(temp, path); cleaned++; } else unlinkSync(temp);
    } catch {
      failed++;
      try { unlinkSync(temp); } catch { /* not written */ }
    }
  }
  // The ink of lecture marks, stored in the database.
  const ids = db.prepare("SELECT id FROM lecture_annotations").pluck().all() as number[];
  const read = db.prepare("SELECT png FROM lecture_annotations WHERE id = ?").pluck();
  const write = db.prepare("UPDATE lecture_annotations SET png = ? WHERE id = ? AND png = ?");
  for (const id of ids) {
    const png = read.get(id) as Buffer | undefined;
    if (!png || !hasHiddenDetails(png)) continue;
    try {
      if (write.run(stripImageMetadata(png), id, png).changes) cleaned++;
    } catch {
      failed++;
    }
  }
  if (failed === 0) {
    markMaintenance(db, IMAGE_CLEAN_MARK, { cleaned, removed, tries });
    db.prepare("DELETE FROM settings WHERE key = 'maintenance:' || ?").run(IMAGE_CLEAN_TRIES);
    return { status: "done", cleaned, failed, removed };
  }
  markMaintenance(db, IMAGE_CLEAN_TRIES, { tries, failed });
  return { status: "retry", cleaned, failed, removed };
}

/** For the start-up log: stored pictures that still carry hidden details after an unfinished clean-up. */
export function imageCleanWarning(db: DB): string | null {
  if (maintenanceDone(db, IMAGE_CLEAN_MARK)) return null;
  const left = maintenanceRecord(db, IMAGE_CLEAN_TRIES);
  if (!left || !Number(left.failed)) return null;
  return `${Number(left.failed)} stored picture(s) still carry hidden details (where and when taken) after ${Number(left.tries)} clean-up run(s); the hourly job keeps trying (server/src/storedImages.ts).`;
}
