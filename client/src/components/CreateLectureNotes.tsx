import { useEffect, useRef, useState } from "react";
import { getJSON, postJSON } from "../api.ts";
import { useT } from "../i18n.tsx";
import type { CreatedLectureNotes, LectureSources } from "../combinedLectureNotes.ts";
import { useAiConsent } from "./AiConsent.tsx";
import ReportAiButton from "./ReportAiButton.tsx";

/** "off": she has not said yes to AI, so the server did not place her notes (aiConsent.ts). */
type CombinedState = { status: "ready" | "pending" | "failed" | "off"; created: CreatedLectureNotes | null };

/**
 * What the AI did in combined notes: it put each of her passages under a summary line. The report
 * carries each line that got passages and, under it, which passage went there ("↳ note:12"), never
 * the passage's words: a report holds the AI's output only, her own notes go in by reference
 * (review fix 2026-12-03). The source and id find the passage again together with the lecture ref.
 * Once she has edited the summary the lines are her text (the server places against the edited
 * summary), so each goes in by its number ("summary line 3") instead.
 */
function placementText(created: CreatedLectureNotes | null, summaryEdited: boolean): string {
  if (created?.mode !== "combined") return "";
  const out: string[] = [];
  let line = "";
  let number = 0;
  let shown = false;
  for (const block of created.blocks) {
    if (block.kind === "summary") {
      number++;
      line = summaryEdited ? "summary line " + number : block.text;
      shown = false;
      continue;
    }
    if (!shown) { out.push(line); shown = true; }
    out.push("↳ " + block.source + ":" + block.id);
  }
  return out.join("\n");
}

/** `/api/lectures/<code>/<no>/combined-notes` → `lecture:<code>-<no>`; none for any other address. */
function lectureRef(path: string): string | undefined {
  const m = /\/api\/lectures\/([^/]+)\/(\d+)\/combined-notes$/.exec(path);
  return m ? `lecture:${m[1]}-${m[2]}` : undefined;
}

export function CreateLectureNotes({ path, sources, summaryEdited, onCreated }: {
  path: string;
  sources: LectureSources;
  /** She has edited the lecture summary: its lines are hers, not the AI's. */
  summaryEdited: boolean;
  onCreated: (created: CreatedLectureNotes | null) => void;
}) {
  const { lang, t } = useT();
  const th = lang === "th";
  const ai = useAiConsent();
  const [status, setStatus] = useState<CombinedState["status"]>("ready");
  const [created, setCreated] = useState<CreatedLectureNotes | null>(null);
  const [retry, setRetry] = useState(0);
  const tried = useRef(0);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function check(again = false) {
      try {
        // Asking again is AI: without her yes she is shown the AI notice; after a no, stay as it is.
        const result = again
          ? await ai.runAi(() => postJSON<CombinedState>(path + "/retry", {}))
          : await getJSON<CombinedState>(path);
        if (!active || !result) return;
        setStatus(result.status);
        setCreated(result.created);
        onCreated(result.created);
        if (result.status === "pending") timer = setTimeout(() => void check(), 1600);
      } catch {
        if (active) { setStatus("failed"); setCreated(null); onCreated(null); }
      }
    }
    void check(retry !== tried.current);
    tried.current = retry;
    return () => { active = false; clearTimeout(timer); };
    // ai.runAi changes with her answer; reading again then places the notes.
  }, [path, sources, retry, onCreated, ai.state]);

  if (status === "ready") {
    // Combined notes are the AI's placement of her passages: one report for the whole placement.
    const placed = placementText(created, summaryEdited);
    return placed ? <ReportAiButton key={path} kind="lecture_notes" excerpt={placed} ref={lectureRef(path)}/> : null;
  }
  if (status === "off") {
    // She said no: nothing to say. Not asked yet (or the server has no AI): say why, offer to turn it on.
    if (ai.state !== "ask" || !ai.available) return null;
    return <p role="status" className="text-sm">
      {t("ai.off.combined")}{" "}
      <button type="button" className="underline min-h-11" onClick={() => setRetry(n => n + 1)}>{t("ai.off.turnOn")}</button>
    </p>;
  }
  if (status === "pending") return <p role="status" className="text-sm">
    {th ? "กำลังหาข้อความในสรุปที่เกี่ยวข้อง…" : "Finding related summary passages…"}
  </p>;
  return <p role="alert" className="text-sm">
    {th ? "บันทึกโน้ตแล้ว แต่ค้นหาข้อความที่เกี่ยวข้องไม่สำเร็จ" : "Your notes are saved. Couldn’t find related summary passages."}{" "}
    <button type="button" className="underline min-h-11" onClick={() => setRetry(n => n + 1)}>
      {th ? "ลองอีกครั้ง" : "Try again"}
    </button>
  </p>;
}
