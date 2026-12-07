import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const ROOT = resolve(import.meta.dirname, "../..");
const SCRATCH = "/Users/patricktanna/.gemini/antigravity/brain/61d73df8-0c5e-4ca5-968c-fef57de93b09/scratch/ru-retake";
const CYCLE = "ซ่อม 1/69";

const MONTHS = { JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06", JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12" };

async function parseCentral(pdfPath) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdfPath)), verbosity: 0 }).promise;
  const rows = [];
  const seen = new Set();
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    const codes = [];
    const dates = [];
    for (const it of content.items) {
      if (!("str" in it)) continue;
      const str = it.str.trim();
      if (!str) continue;
      const x = Math.round(it.transform[4]);
      const y = Math.round(it.transform[5]);
      const cm = str.match(/^([A-Z]{2,4}\d{4})\((\d+)\)$/);
      if (cm && x >= 90 && x <= 180) {
        codes.push({ code: cm[1], credits: Number(cm[2]), y });
      } else if (x >= 185 && x <= 380 && y < 730) {
        dates.push({ text: str, y });
      }
    }
    for (const c of codes) {
      const match = dates.find((d) => Math.abs(d.y - c.y) <= 4);
      if (!match) throw new Error(`Central p.${p}: no date cell matched for ${c.code} at y=${c.y}`);
      let exam_date = null, exam_slot = null, start_time = null, end_time = null, exam_note = null;
      const dm = match.text.match(/^(?:[A-Z]+)\s+(\d{1,2})\s+([A-Z]{3})\.?\s+(\d{4})\s+([AB])$/);
      if (dm) {
        const day = dm[1].padStart(2, "0");
        const mon = MONTHS[dm[2]];
        if (!mon) throw new Error(`Unknown month ${dm[2]} for ${c.code}`);
        exam_date = `${dm[3]}-${mon}-${day}`;
        exam_slot = dm[4];
        start_time = exam_slot === "A" ? "09:30" : "14:00";
        end_time = exam_slot === "A" ? "12:00" : "16:30";
      } else if (match.text.includes("คณะจัดสอบเอง") || match.text.includes("คณะ")) {
        exam_note = match.text;
      } else {
        throw new Error(`Central p.${p}: unrecognised exam cell "${match.text}" for ${c.code}`);
      }
      if (!seen.has(c.code)) {
        seen.add(c.code);
        rows.push({ retake_cycle: CYCLE, campus: "central", course_code: c.code, exam_date, exam_slot, start_time, end_time, exam_note });
      }
    }
  }
  return rows;
}

async function parseRegional(pdfPath) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdfPath)), verbosity: 0 }).promise;
  const page = await doc.getPage(19);
  const content = await page.getTextContent();
  let lastY = null, lines = [], cur = [];
  for (const item of content.items) {
    if (!("str" in item)) continue;
    const y = Math.round(item.transform[5]);
    if (lastY !== null && Math.abs(y - lastY) > 4) {
      lines.push(cur.join(" ").replace(/\s+/g, " ").trim());
      cur = [];
    }
    cur.push(item.str);
    lastY = y;
  }
  if (cur.length) lines.push(cur.join(" ").replace(/\s+/g, " ").trim());

  const dateMap = [
    { re: /30\s*ม\.ค\.\s*2570/, iso: "2027-01-30" },
    { re: /3\s*1\s*ม\.ค\.\s*2570/, iso: "2027-01-31" },
    { re: /6\s*ก\.\s*พ\.\s*25\s*70/, iso: "2027-02-06" },
    { re: /7\s*ก\.\s*พ\s*\.\s*25\s*70/, iso: "2027-02-07" },
  ];

  let currentDate = null;
  let currentSlot = null;
  const rows = [];
  const seen = new Set();

  for (const line of lines.filter(Boolean)) {
    if (line.startsWith("*") || line.startsWith("ส่วนภูมิภาค")) break;
    const foundDate = dateMap.find((d) => d.re.test(line));
    if (foundDate) { currentDate = foundDate.iso; continue; }
    if (line === "เช้า") { currentSlot = "A"; continue; }
    if (line === "บ่าย") { currentSlot = "B"; continue; }
    if (!currentDate || !currentSlot) continue;
    // Extract all course codes (including parenthesised legacy equivalents like LAW 1101( LAW 1001))
    for (const m of line.matchAll(/\b([A-Z]{2,4})\s*(\d{4})\b/g)) {
      const code = `${m[1]}${m[2]}`;
      if (seen.has(code)) continue;
      seen.add(code);
      rows.push({
        retake_cycle: CYCLE,
        campus: "regional",
        course_code: code,
        exam_date: currentDate,
        exam_slot: currentSlot,
        start_time: currentSlot === "A" ? "09:00" : "13:00",
        end_time: currentSlot === "A" ? "11:30" : "15:30",
        exam_note: null,
      });
    }
  }
  return rows;
}

const central = await parseCentral(`${SCRATCH}/re169_central.pdf`);
const regional = await parseRegional(`${SCRATCH}/pv_269_manual.pdf`);

console.log(`Parsed Central ซ่อม 1/69: ${central.length} courses (${central.filter((r) => r.exam_date).length} dated, ${central.filter((r) => r.exam_note).length} faculty-arranged)`);
console.log(`Parsed Regional ซ่อม 1/69: ${regional.length} courses across ${new Set(regional.map((r) => r.exam_date)).size} dates`);

if (central.length !== 2587) throw new Error(`Expected 2587 central courses, got ${central.length}`);
if (regional.length < 180) throw new Error(`Expected >=180 regional courses, got ${regional.length}`);

const esc = (v) => (v == null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const all = [...central, ...regional];

const sql = [
  "-- Official RU retake exam timetables (ตารางสอบซ่อม 1/2569) for Central and Regional campuses.",
  "-- Sources:",
  "--   Central (2,587 courses, 21–26 Jan 2027): http://www.regis.ru.ac.th/document/6_regis_examSV/MorLor30/20260302_mr30_re169.pdf",
  "--   Regional (2 weekends, 30–31 Jan & 6–7 Feb 2027): http://www.regis.ru.ac.th/document/6_regis_examSV/20261008_269PV_Manual.pdf p.19",
  "",
  "CREATE TABLE IF NOT EXISTS retake_offerings (",
  "  retake_cycle TEXT NOT NULL,",
  "  campus TEXT NOT NULL CHECK (campus IN ('central', 'regional')),",
  "  course_code TEXT NOT NULL,",
  "  exam_date TEXT,",
  "  exam_slot TEXT,",
  "  start_time TEXT,",
  "  end_time TEXT,",
  "  exam_note TEXT,",
  "  PRIMARY KEY (retake_cycle, campus, course_code)",
  ");",
  "CREATE INDEX IF NOT EXISTS idx_retake_offerings_lookup ON retake_offerings(campus, course_code, retake_cycle);",
  "",
  ...all.map(
    (r) =>
      `INSERT OR REPLACE INTO retake_offerings (retake_cycle, campus, course_code, exam_date, exam_slot, start_time, end_time, exam_note) VALUES (${esc(r.retake_cycle)}, ${esc(r.campus)}, ${esc(r.course_code)}, ${esc(r.exam_date)}, ${esc(r.exam_slot)}, ${esc(r.start_time)}, ${esc(r.end_time)}, ${esc(r.exam_note)});`
  ),
  "",
].join("\n");

const outPath = resolve(ROOT, "server/migrations/093_retake_offerings_1_69.sql");
writeFileSync(outPath, sql, "utf8");
console.log("Wrote:", outPath);
console.log("Sample Central:", central.slice(0, 4));
console.log("Sample Regional:", regional.filter((r) => ["ACC1101", "RAM1111", "LAW1101", "MKT2101"].includes(r.course_code)));
