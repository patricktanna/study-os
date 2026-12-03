/**
 * Pictures that carry what a phone hides in them, for the storage tests (storedImages.test.ts,
 * uploadFiles.test.ts, lectureAnnotations.test.ts): a camera name and a GPS position (13°45'N,
 * 100°37'E, near the university), plus readers that find them again. Every test first checks
 * that its fixture DOES carry them, so a broken fixture fails as loudly as a broken clean-up.
 */
import sharp from "sharp";
import { crc32 } from "node:zlib";

export const CAMERA = "TermtrailTestCam";
const EXIF = {
  IFD0: { Make: CAMERA },
  IFD3: { GPSLatitudeRef: "N", GPSLatitude: "13/1 45/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "100/1 37/1 0/1" },
};

/** A small picture with a camera name and a GPS position, in the format asked for. */
export async function withGps(
  format: "jpeg" | "png" | "webp" | "heif",
  opts: { width?: number; height?: number; orientation?: number; background?: string } = {},
): Promise<Buffer> {
  let image = sharp({ create: { width: opts.width ?? 40, height: opts.height ?? 20, channels: 3, background: opts.background ?? "#c33" } })
    .withExif(EXIF);
  if (opts.orientation) image = image.withMetadata({ orientation: opts.orientation });
  if (format === "jpeg") return image.jpeg().toBuffer();
  if (format === "png") return image.png().toBuffer();
  if (format === "webp") return image.webp().toBuffer();
  return image.heif({ compression: "av1" }).toBuffer();
}

/** The GPS position in a picture's EXIF, as [degrees, minutes, seconds] for each, or null. */
export async function gpsOf(buf: Buffer): Promise<{ lat: number[]; lon: number[] } | null> {
  let exif: Buffer | undefined;
  try { exif = (await sharp(buf).metadata()).exif; } catch { return null; }
  if (!exif) return null;
  // A small TIFF reader: the header ("Exif\0\0" first, in JPEG and WebP), IFD0, its GPS pointer (0x8825).
  const start = exif.toString("latin1", 0, 6) === "Exif\0\0" ? 6 : 0;
  const t = exif.subarray(start);
  const le = t.toString("latin1", 0, 2) === "II";
  const u16 = (o: number) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o));
  const u32 = (o: number) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o));
  const entries = (ifd: number) => Array.from({ length: u16(ifd) }, (_, i) => ifd + 2 + i * 12);
  const gpsEntry = entries(u32(4)).find((e) => u16(e) === 0x8825);
  if (gpsEntry === undefined) return null;
  const rationals = (e: number) => Array.from({ length: u32(e + 4) }, (_, i) => {
    const at = u32(e + 8) + i * 8;
    return u32(at) / u32(at + 4);
  });
  const gps = entries(u32(gpsEntry + 8));
  const lat = gps.find((e) => u16(e) === 2), lon = gps.find((e) => u16(e) === 4);
  return lat !== undefined && lon !== undefined ? { lat: rationals(lat), lon: rationals(lon) } : null;
}

/** The chunk types of a PNG, in order. */
export function pngChunks(buf: Buffer): string[] {
  const out: string[] = [];
  for (let i = 8; i + 12 <= buf.length;) {
    const type = buf.toString("latin1", i + 4, i + 8);
    out.push(type);
    i += 12 + buf.readUInt32BE(i);
    if (type === "IEND") break;
  }
  return out;
}

/** The markers of a JPEG's headers, up to its first scan (e.g. ["e1", "db", "c0", "c4", "da"]). */
export function jpegMarkers(buf: Buffer): string[] {
  const out: string[] = [];
  for (let i = 2; i + 4 <= buf.length;) {
    const m = buf[i + 1];
    out.push(m.toString(16));
    if (m === 0xda || m === 0xd9) break;
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return out;
}

/** A PNG chunk of the given type and content, with its CRC. */
export function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const chunk = Buffer.alloc(body.length + 8);
  chunk.writeUInt32BE(data.length, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), body.length + 4);
  return chunk;
}

/** The PNG with extra chunks put straight after its header (IHDR). */
export function pngWith(png: Buffer, ...chunks: Buffer[]): Buffer {
  const afterHeader = 8 + 12 + png.readUInt32BE(8);
  return Buffer.concat([png.subarray(0, afterHeader), ...chunks, png.subarray(afterHeader)]);
}

/** The JPEG with a comment segment (COM) straight after its start. */
export function jpegWithComment(jpeg: Buffer, text: string): Buffer {
  const body = Buffer.from(text, "latin1");
  const head = Buffer.from([0xff, 0xfe, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}

/** Raw pixels, to show a clean-up moved none. */
export async function pixels(buf: Buffer): Promise<Buffer> {
  return sharp(buf).raw().toBuffer();
}

export const has = (buf: Buffer, text: string) => buf.includes(Buffer.from(text, "latin1"));
