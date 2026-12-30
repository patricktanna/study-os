import { randomInt } from "node:crypto";

export const CJK_KANA_RE = /[\u4e00-\u9fff\u3040-\u30ff]/;

export function hasLeakedCjk(text: string): boolean {
  return CJK_KANA_RE.test(text);
}

/** Unexpected non-Thai scripts leaked by multilingual LLMs into Thai prose. */
export const UNEXPECTED_FOREIGN_SCRIPT_RE =
  /[\u0400-\u04ff\u0500-\u05ff\u0600-\u06ff\u0700-\u07ff\u0900-\u0dff\u1000-\u109f\u1100-\u11ff\u1780-\u17ff\u3040-\u30ff\u3130-\u318f\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;

/** Vietnamese-specific diacritic letters absent from Thai, English, Pinyin, and standard Western European loanwords. */
export const VIETNAMESE_DIACRITIC_RE =
  /[ăđơưĂĐƠƯảạằắẳẵặầấẩẫậẻẽẹềếểễệỉĩịỏọồốổỗộờớởỡợủũụừứửữựỷỹỵẢẠẰẮẲẴẶẦẤẨẪẬẺẼẸỀẾỂỄỆỈĨỊỎỌỒỐỔỖỘỜỚỞỠỢỦŨỤỪỨỬỮỰỶỸỴ]/;

const LEAKED_MALAY_WORDS = [
  "mengenai", "tersebut", "adalah", "dengan", "untuk", "dalam", "sebagai", "karena", "tidak", "bisa",
  "dari", "pada", "atau", "oleh", "sehingga", "namun", "tetapi", "berdasarkan", "peraturan", "undang",
  "hukum", "pasal", "kewajiban", "pengadilan", "gugatan", "terdakwa", "penggugat", "perjanjian", "serta",
  "terhadap", "bahwa", "apabila", "maka", "dapat", "harus", "wajib", "boleh", "dilarang", "merupakan",
  "memiliki", "mempunyai", "melakukan", "memberikan", "menggunakan", "menjadi", "membuat", "mengambil",
  "mendapatkan", "menunjukkan", "menyatakan", "menjelaskan", "mengatur", "menentukan", "memenuhi",
  "melanggar", "bertanggung", "sanksi", "pidana", "perdata", "denda", "penjara", "keputusan", "putusan",
  "banding", "kasasi", "yaitu", "yakni", "bagaimana", "mengapa", "kapan", "siapa", "dimana", "secara",
  "tentang", "kepada", "hingga", "sampai", "kecuali", "tanpa", "melalui", "selain", "misalnya",
  "contohnya", "artinya", "maksudnya", "sebelum", "sesudah", "setelah", "selama", "sejak", "ketika",
  "terjadi", "disebut", "termasuk", "antara", "misalkan", "seharusnya", "sebaiknya", "sebenarnya",
  "ternyata", "bahkan", "padahal", "meskipun", "walaupun", "sedangkan", "sebaliknya", "akibatnya",
  "selanjutnya", "kemudian", "akhirnya", "awalnya", "pertama", "kedua", "ketiga", "keempat", "kelima",
  "sesuai", "ketentuan", "syarat", "unsur", "kreditur", "debitur", "warisan", "wasiat", "piutang",
  "harta", "kekayaan", "hanya", "juga", "sudah", "telah", "akan", "sedang", "masih", "belum", "lagi",
  "sangat", "lebih", "paling", "semua", "setiap", "beberapa", "banyak", "sedikit", "seluruh", "sebagian",
  "masing", "sendiri", "bersama", "berikut", "berbeda", "serupa", "lainnya", "demikian", "begitu",
  "begini", "seperti", "bukan", "jangan", "supaya", "sebab", "akibat", "merasa", "mengetahui",
  "memahami", "berlaku", "diatur", "diberikan", "dilakukan", "digunakan", "dianggap", "terdiri",
].join("|");

export const LEAKED_MALAY_RE = new RegExp(
  `(?<![A-Za-z0-9_])(?:${LEAKED_MALAY_WORDS})(?![A-Za-z0-9_])`,
  "i",
);
// Keep lowercase-only for words whose capitalized forms can legitimately appear as names (e.g. Yang, Lain).
export const LEAKED_MALAY_LOWER_RE = /(?<![A-Za-z0-9_])(?:yang|lain)(?![A-Za-z0-9_])/;

export const LEAKED_THAI_ARTIFACT_RE =
  /(?:หมายเหตุ:\s*ผู้เขียนเฉลยควรตรวจ|ก่อนแจกนักศึกษา|ขอปรับเป็นข้อความไทย|(?<=[\u0e00-\u0e7f])(?:therefore|occurring)|(?:therefore|occurring)(?=[\u0e00-\u0e7f]))/iu;

const FOREIGN_LANGUAGE_COURSE_PREFIXES = [
  "CHN", "CHI", "JPN", "JAP", "KOR", "VIE", "MAL", "MLY", "IND", "INS",
  "BUR", "KHM", "LAO", "RUS", "ARA", "ARB", "FRE", "GER", "SPA", "ITA",
  "POR", "SAN", "PAL", "LIN",
];
const RAM_FOREIGN_LANGUAGE_CODES = new Set([
  "RAM1113", "RAM1114", "RAM1115", "RAM1116", "RAM1118", "RAM1119",
  "RAM1121", "RAM1122", "RAM1124", "RAM1125", "RAM1126", "RAM1127",
]);

export function isForeignLanguageCourse(courseCode?: string | null): boolean {
  if (!courseCode) return false;
  const code = courseCode.trim().toUpperCase();
  if (RAM_FOREIGN_LANGUAGE_CODES.has(code)) return true;
  return FOREIGN_LANGUAGE_COURSE_PREFIXES.some((prefix) => code.startsWith(prefix));
}

export function findLeakedForeignToken(text: string): string | null {
  for (const re of [
    UNEXPECTED_FOREIGN_SCRIPT_RE,
    VIETNAMESE_DIACRITIC_RE,
    LEAKED_MALAY_RE,
    LEAKED_MALAY_LOWER_RE,
    LEAKED_THAI_ARTIFACT_RE,
  ]) {
    const match = re.exec(text);
    if (match) return match[0];
  }
  return null;
}

export function hasLeakedForeignText(text: string): boolean {
  return findLeakedForeignToken(text) !== null;
}

export type BankQuestion = { options: string[]; correct_index: number; stem?: string; explanation?: string };
type RandomBelow = (max: number) => number;
const positional = /(?:ทั้ง\s*(?:ข้อ\s*)?[กขคงจA-E1-5๑-๕]\s*(?:และ|กับ|หรือ)\s*(?:ข้อ\s*)?[กขคงจA-E1-5๑-๕])|(?<![\p{L}\p{N}])(?:ข้อ|ตัวเลือก|คำตอบ)\s*[กขคงจA-E1-5๑-๕]\s*(?:[.)、,]|และ|กับ|หรือ|$)|\b(?:both\s+[a-e1-5]\s+and\s+[a-e1-5]|(?:option|choice|answer)\s+[a-e1-5](?:\b|[.)])|(?:first|second|third|fourth|fifth)\s+(?:option|choice|answer))\b/iu;
const aggregate = /^(?:ถูก(?:ต้อง)?ทุกข้อ(?:ข้างต้น|ที่กล่าวมา(?:ข้างต้น)?)?|ทุกข้อถูก(?:ต้อง)?|ทุกข้อ(?:ที่กล่าวมา)?ข้างต้น|ทั้งหมด(?:ที่กล่าวมา(?:ข้างต้น)?|ข้างต้น)|ไม่มีข้อใด(?:ข้างต้น)?ถูก(?:ต้อง)?|ไม่มีข้อใดข้างต้น|ไม่ถูกทุกข้อ|all(?:\s+of)?\s+(?:the\s+)?(?:above|these)|none(?:\s+of)?\s+(?:the\s+)?(?:above|these))[.!ฯ\s]*$/iu;

/** Explicit letter/number references need editorial review. Runtime preserves their
 * complete original order; a new publication may not silently bless them as shuffle-safe.
 */
export function optionOrderPolicy(question: BankQuestion) {
  const referenced = [question.stem ?? "", question.explanation ?? "", ...question.options].some(text => positional.test(text));
  const labelled = question.options.some(text => /^\s*(?:[กขคงจA-E][.)]|[1-5][.)]\s)/u.test(text));
  const anchors = question.options.flatMap((text, i) => aggregate.test(text.trim()) ? [i] : []);
  return { mode: referenced || labelled ? "fixed" as const : "shuffle" as const, anchors,
    reviewReason: referenced ? "positional_reference" : labelled ? "printed_option_labels" : null };
}
function shuffle<T>(items: T[], randomBelow: RandomBelow): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) { const j = randomBelow(i + 1); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}
/** Segments stay on their original side of an aggregate, so “above” retains the
 * exact same referents. An aggregate in the final position remains there.
 */
function segments(question: BankQuestion): number[][] {
  const policy = optionOrderPolicy(question), identity = question.options.map((_, i) => i);
  if (policy.mode === "fixed") return identity.map(i => [i]);
  const result: number[][] = []; let start = 0;
  for (const end of [...policy.anchors, identity.length]) {
    if (end > start) result.push(identity.slice(start, end));
    if (end < identity.length) result.push([end]);
    start = end + 1;
  }
  return result;
}
export function safeOptionOrder(question: BankQuestion, randomBelow: RandomBelow = randomInt): number[] {
  return segments(question).flatMap(segment => shuffle(segment, randomBelow));
}
/** Balance a whole new attempt while randomizing both target keys and distractors.
 * Anchors and fixed questions constrain the permitted positions; meaning wins.
 */
export function attemptOptionOrders(questions: BankQuestion[], randomBelow: RandomBelow = randomInt): number[][] {
  const counts: number[] = [], orders: number[][] = [];
  // Constrained questions first avoids spending all target positions before them.
  const pending = shuffle(questions.map((question, i) => ({ question, i, groups: segments(question) })), randomBelow)
    .sort((a, b) => a.groups.find(g => g.includes(a.question.correct_index))!.length - b.groups.find(g => g.includes(b.question.correct_index))!.length);
  for (const { question, i, groups } of pending) {
    const targets = shuffle(groups.find(g => g.includes(question.correct_index))!, randomBelow);
    targets.sort((a, b) => (counts[a] ?? 0) - (counts[b] ?? 0));
    const target = targets[0], order = safeOptionOrder(question, randomBelow);
    const source = order.indexOf(question.correct_index);
    [order[target], order[source]] = [order[source], order[target]];
    counts[target] = (counts[target] ?? 0) + 1; orders[i] = order;
  }
  return orders;
}
export function assertBankBalance(questions: BankQuestion[], label: string): number[] {
  if (!questions.length) throw new Error(`${label}: empty question pool`);
  const counts: number[] = [];
  for (const [i, question] of questions.entries()) {
    if (!Number.isInteger(question.correct_index) || question.correct_index < 0 || question.correct_index >= question.options.length) throw new Error(`${label}/${i + 1}: invalid answer key`);
    const policy = optionOrderPolicy(question);
    if (policy.reviewReason) throw new Error(`${label}/${i + 1}: needs editorial review (${policy.reviewReason})`);
    counts[question.correct_index] = (counts[question.correct_index] ?? 0) + 1;
  }
  if (counts.some(count => count / questions.length > .35)) throw new Error(`${label}: one answer position exceeds 35% (${counts.map(n => n ?? 0).join(",")})`);
  return counts;
}
