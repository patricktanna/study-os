import { randomInt } from "node:crypto";

export const CJK_KANA_RE = /[\u4e00-\u9fff\u3040-\u30ff]/;

export function hasLeakedCjk(text: string): boolean {
  return CJK_KANA_RE.test(text);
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
