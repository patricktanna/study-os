import { type ReactNode } from "react";
import { emphasizeCueRuns, parseInlineRuns, renderInlineRun } from "../inlineMarkdown.tsx";

const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("th", { granularity: "sentence" }) : null;

/** Each sentence has a place for notes. Splitting the visible text first keeps bold/highlight/underline spans and timestamp links intact. */
export function LectureSentences({
  text,
  blockKey,
  bold = false,
  highlightKeyPoints = false,
  isHeading = false,
  renderText,
}: {
  text: string;
  blockKey: string;
  bold?: boolean;
  highlightKeyPoints?: boolean;
  isHeading?: boolean;
  renderText: (part: string) => ReactNode;
}) {
  const parsed = bold ? parseInlineRuns(text) : [{ text, bold: false, italic: false, highlight: false, underline: false }];
  const runs = bold && highlightKeyPoints && !isHeading ? emphasizeCueRuns(parsed) : parsed;
  const plain = runs.map((r) => r.text).join("");
  const sentences = segmenter ? Array.from(segmenter.segment(plain), part => part.segment)
    : plain.match(/[^.!?。！？]+[.!?。！？]*\s*|[.!?。！？]+\s*/gu) ?? [];
  let piece = 0, offset = 0;
  return <>{sentences.map((sentence, index) => {
    const out: ReactNode[] = [];
    let left = sentence.length;
    while (left > 0 && piece < runs.length) {
      const value = runs[piece].text.slice(offset, offset + left);
      if (value) {
        out.push(renderInlineRun(runs[piece], value, `${piece}:${offset}`, renderText, { highlightKeyPoints, isHeading }));
      }
      left -= value.length;
      offset += value.length;
      if (offset === runs[piece].text.length) { piece++; offset = 0; }
    }
    const key = `${blockKey}:${index}`;
    return <span data-annotation-block={key} key={key}>
      <span data-annotation-text="">{out}</span><span data-annotation-slot="" data-personal-passage="" />
    </span>;
  })}</>;
}
