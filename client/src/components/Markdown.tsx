/**
 * Minimal, safe Markdown renderer (no HTML injection, no external library).
 * Supports: # / ## / ### / #### headings, - bullets (nested by 2-space indent), **bold**,
 * *italic*, ***bold italic***, ==highlight==, <u>underline</u>, and plain paragraphs. Enough for AI summaries and bullet mind maps.
 */
import type { ReactNode } from "react";
import { emphasizeCueRuns, parseInlineRuns, renderInlineRun } from "../inlineMarkdown.tsx";
import { LectureSentences } from "./LectureSentences.tsx";

function renderInline(
  text: string,
  keyPrefix: string,
  renderText: (part: string) => ReactNode,
  options: { highlightKeyPoints?: boolean; isHeading?: boolean } = {},
): ReactNode[] {
  const parsed = parseInlineRuns(text);
  const runs = options.highlightKeyPoints && !options.isHeading ? emphasizeCueRuns(parsed) : parsed;
  return runs.map((run, i) =>
    renderInlineRun(run, run.text, `${keyPrefix}-r${i}`, renderText, options),
  );
}

export function Markdown({
  source,
  renderText = (part) => part,
  annotationKey,
  highlightKeyPoints = false,
}: {
  source: string;
  renderText?: (part: string) => ReactNode;
  annotationKey?: string;
  highlightKeyPoints?: boolean;
}) {
  const lines = source.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  const inline = (text: string, key: string, isHeading = false) => annotationKey
    ? <LectureSentences text={text} blockKey={`${annotationKey}:${key}`} bold highlightKeyPoints={highlightKeyPoints && !isHeading} isHeading={isHeading} renderText={renderText}/>
    : renderInline(text, key, renderText, { highlightKeyPoints, isHeading });

  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    if (line.trim() === "") return;

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const content = inline(heading[2], `h${idx}`, true);
      if (level === 1) {
        out.push(
          <h3 key={idx} className="font-bold mt-2" style={{ color: "var(--text-primary)" }}>
            {content}
          </h3>,
        );
      } else if (level === 2) {
        out.push(
          <h4 key={idx} className="font-semibold mt-2" style={{ color: "var(--text-primary)" }}>
            {content}
          </h4>,
        );
      } else if (level === 3) {
        out.push(
          <h5 key={idx} className="font-semibold text-sm mt-1.5" style={{ color: "var(--text-primary)" }}>
            {content}
          </h5>,
        );
      } else {
        out.push(
          <h6 key={idx} className="font-medium text-sm mt-1" style={{ color: "var(--text-primary)" }}>
            {content}
          </h6>,
        );
      }
      return;
    }

    const bullet = line.match(/^(\s*)[-*]\s+(.*)$/);
    if (bullet) {
      const level = Math.floor(bullet[1].length / 2);
      out.push(
        <div
          key={idx}
          className="flex gap-2 text-sm"
          style={{ paddingLeft: `${level * 16}px`, color: "var(--text-secondary)" }}
        >
          <span style={{ color: "var(--accent-text)" }}>•</span>
          <span>{inline(bullet[2], `li${idx}`)}</span>
        </div>,
      );
      return;
    }

    out.push(
      <p key={idx} className="text-sm" style={{ color: "var(--text-secondary)" }}>
        {inline(line, `p${idx}`)}
      </p>,
    );
  });

  return <div className="space-y-1">{out}</div>;
}
