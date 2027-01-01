import { Fragment, type ReactNode } from "react";

export type InlineRun = {
  text: string;
  bold: boolean;
  italic: boolean;
  highlight: boolean;
  underline: boolean;
};

type InlineFlags = {
  bold: boolean;
  italic: boolean;
  highlight: boolean;
  underline: boolean;
};

const INLINE_TOKEN = /(\*\*\*(?!\s|\*)(.+?)(?<!\s|\*)\*\*\*|\*\*(.+?)\*\*|(?<!\*)\*(?!\s|\*)((?:[^*]|\*\*[^*]+?\*\*|(?<=\s)\*(?=\s))+?)(?<!\s|\*)\*(?!\*)|==(.+?)==|<u>(.+?)<\/u>)/g;
const KEY_CUE_PREFIX = /^((?:สรุปสำคัญ|สรุป|สำคัญ|ข้อควรจำ|หลักสำคัญ|ประเด็นสำคัญ|หัวใจสำคัญ|นิยาม|หมายเหตุสำคัญ)\s*[:：]\s*[^.!?。\n]{1,100})/;

function collectRuns(text: string, flags: InlineFlags, out: InlineRun[]) {
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_TOKEN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      out.push({ text: text.slice(lastIndex, start), ...flags });
    }
    if (match[2] !== undefined) {
      collectRuns(match[2], { ...flags, bold: true, italic: true }, out);
    } else if (match[3] !== undefined) {
      collectRuns(match[3], { ...flags, bold: true }, out);
    } else if (match[4] !== undefined) {
      collectRuns(match[4], { ...flags, italic: true }, out);
    } else if (match[5] !== undefined) {
      collectRuns(match[5], { ...flags, highlight: true }, out);
    } else if (match[6] !== undefined) {
      collectRuns(match[6], { ...flags, underline: true }, out);
    }
    lastIndex = start + match[0].length;
  }
  if (lastIndex < text.length) {
    out.push({ text: text.slice(lastIndex), ...flags });
  }
}

/** Parse ***bold italic***, **bold**, *italic*, ==highlight==, and <u>underline</u> into flat runs whose concatenation equals plain text. */
export function parseInlineRuns(text: string): InlineRun[] {
  const out: InlineRun[] = [];
  collectRuns(text, { bold: false, italic: false, highlight: false, underline: false }, out);
  return out;
}

/**
 * When key-point highlighting is enabled on a body line that has no explicit bold/italic/highlight/underline
 * markers, emphasize a leading Thai takeaway cue (e.g. "สรุป:", "ข้อควรจำ:", "หลักสำคัญ:").
 */
export function emphasizeCueRuns(runs: InlineRun[]): InlineRun[] {
  if (runs.length === 0 || runs.some((r) => r.bold || r.italic || r.highlight || r.underline)) return runs;
  const full = runs.map((r) => r.text).join("");
  const match = full.match(KEY_CUE_PREFIX);
  if (!match) return runs;
  const cue = match[1];
  const rest = full.slice(cue.length);
  const out: InlineRun[] = [{ text: cue, bold: false, italic: false, highlight: true, underline: true }];
  if (rest) out.push({ text: rest, bold: false, italic: false, highlight: false, underline: false });
  return out;
}

export function renderInlineRun(
  run: Pick<InlineRun, "bold" | "highlight" | "underline"> & { italic?: boolean },
  value: string,
  key: string | number,
  renderText: (part: string) => ReactNode,
  options: { highlightKeyPoints?: boolean; isHeading?: boolean } = {},
): ReactNode {
  const content = renderText(value);
  const emphasizeBold = Boolean(run.bold && options.highlightKeyPoints && !options.isHeading);
  const classes: string[] = [];
  if (run.bold) classes.push("font-semibold");
  if (run.italic) classes.push("italic");
  if (emphasizeBold) {
    classes.push("summary-key-emphasis");
  } else {
    if (run.highlight) classes.push("summary-key-highlight");
    if (run.underline) classes.push("summary-key-underline");
  }
  const className = classes.join(" ") || undefined;
  const style = run.bold ? { color: "var(--text-primary)" } : undefined;

  if (run.highlight) {
    return (
      <mark key={key} className={className} style={style}>
        {content}
      </mark>
    );
  }
  if (run.underline) {
    return (
      <u key={key} className={className} style={style}>
        {content}
      </u>
    );
  }
  if (run.bold) {
    return (
      <strong key={key} className={className} style={style}>
        {content}
      </strong>
    );
  }
  if (run.italic) {
    return (
      <em key={key} className={className} style={style}>
        {content}
      </em>
    );
  }
  return <Fragment key={key}>{content}</Fragment>;
}
