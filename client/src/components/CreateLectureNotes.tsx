import { useEffect, useRef, useState } from "react";
import { getJSON, postJSON } from "../api.ts";
import { useT } from "../i18n.tsx";
import type { CreatedLectureNotes, LectureSources } from "../combinedLectureNotes.ts";
import { useAiConsent } from "./AiConsent.tsx";

/** "off": she has not said yes to AI, so the server did not place her notes (aiConsent.ts). */
type CombinedState = { status: "ready" | "pending" | "failed" | "off"; created: CreatedLectureNotes | null };

export function CreateLectureNotes({ path, sources, onCreated }: {
  path: string;
  sources: LectureSources;
  onCreated: (created: CreatedLectureNotes | null) => void;
}) {
  const { lang, t } = useT();
  const th = lang === "th";
  const ai = useAiConsent();
  const [status, setStatus] = useState<CombinedState["status"]>("ready");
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
        onCreated(result.created);
        if (result.status === "pending") timer = setTimeout(() => void check(), 1600);
      } catch {
        if (active) { setStatus("failed"); onCreated(null); }
      }
    }
    void check(retry !== tried.current);
    tried.current = retry;
    return () => { active = false; clearTimeout(timer); };
    // ai.runAi changes with her answer; reading again then places the notes.
  }, [path, sources, retry, onCreated, ai.state]);

  if (status === "ready") return null;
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
