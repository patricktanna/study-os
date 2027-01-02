import { useEffect, useState } from "react";
import { getJSON } from "../api.ts";
import { useCourseSearchMiss } from "../courseSearchMiss.ts";
import { useT } from "../i18n.tsx";
import { Card, ErrorBox, Loading } from "./ui.tsx";
import { Markdown } from "./Markdown.tsx";
import ReportAiButton from "./ReportAiButton.tsx";
import { HighlightKeyPointsToggle, useHighlightKeyPoints } from "../highlightKeyPoints.tsx";

type Note = { course_code: string; source_title: string; source_url: string; edition_note: string; page_count: number; section_count: number };
type Section = { title: string; page_from: number; page_to: number; summary_md: string; limitations: string[]; document?: { url: string; title: string } };
type Detail = Note & { sections: Section[] };

/** Original-document links and page references, never video timestamps or claimed lecture coverage. */
export function OfficialStudyNotes() {
  const { lang } = useT();
  const th = lang === "th";
  const [highlightKeyPoints, toggleHighlightKeyPoints] = useHighlightKeyPoints();
  const [notes, setNotes] = useState<Note[]>([]);
  const [query, setQuery] = useState("");
  const [code, setCode] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    getJSON<{ notes: Note[] }>("/api/study-notes").then(r => { if (active) setNotes(r.notes); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    setDetail(null);
    if (code) {
      setError(false);
      getJSON<{ note: Detail }>(`/api/study-notes/${encodeURIComponent(code)}`)
        .then(r => { if (active) setDetail(r.note); }).catch(() => { if (active) setError(true); });
    }
    return () => { active = false; };
  }, [code, retry]);
  const filtered = notes.filter(n => `${n.course_code} ${n.source_title}`.toLowerCase().includes(query.trim().toLowerCase()));
  useCourseSearchMiss("study_notes", query, filtered.length, notes.length > 0);
  if (!notes.length) return error ? <ErrorBox>{th ? "โหลดสรุปจากเอกสารไม่สำเร็จ กรุณาลองเปิดหน้านี้อีกครั้ง" : "Could not load document study notes. Please reopen this page."}</ErrorBox> : null;
  return <Card>
    <details open>
      <summary className="cursor-pointer min-h-11 font-semibold py-2">{th ? "สรุปอ่านไวตามโครงสร้างวิชาและเอกสารการเรียน" : "Syllabus Study Guides & Official Notes"} ({notes.length})</summary>
      <p className="text-sm mt-2" style={{ color: "var(--text-secondary)" }}>
        {th ? "สรุปอ่านไวตามโครงสร้างรายวิชา (10-Minute Study Guides) และสรุปเอกสารการเรียน — เราเชื่อมลิงก์ตรงไปยัง RU On Demand เพื่อให้รับชมคำบรรยายบนเว็บไซต์มหาวิทยาลัยอย่างถูกต้อง ควบคู่กับสรุปอ่านไวครบทุกบทที่นี่" : "Original chapter-by-chapter Syllabus Study Guides and document notes — direct links to RU On Demand open on the university's official site, paired with quick-read study guides here."}
      </p>
      <label className="block text-sm mt-3">
        {th ? "ค้นหารหัสวิชา" : "Search course code"}
        <input value={query} onChange={e => setQuery(e.target.value)} className="w-full mt-1 min-h-11 rounded-xl border px-3" style={{ background: "var(--bg-base)", color: "var(--text-primary)", borderColor: "var(--border)" }} type="search" />
      </label>
      <div className="flex flex-wrap gap-2 my-3">
        {filtered.map(n => <button key={n.course_code} type="button" aria-pressed={code === n.course_code}
          onClick={() => setCode(n.course_code)} className="min-h-11 rounded-xl px-3 text-sm border"
          style={{ color: "var(--accent-text)", borderColor: "var(--border)", background: code === n.course_code ? "var(--accent-light)" : "transparent" }}>
          {n.course_code}
        </button>)}
        {!filtered.length && <p className="text-sm">{th ? "ยังไม่มีสรุปจากเอกสารของวิชานี้" : "No document study notes for this course yet."}</p>}
      </div>
      {code && !detail && (error ? <ErrorBox onRetry={() => setRetry(n => n + 1)}>{th ? "โหลดสรุปไม่สำเร็จ" : "Could not load study notes"}</ErrorBox> : <Loading>{th ? "กำลังโหลด…" : "Loading…"}</Loading>)}
      {detail && <div className="space-y-3">
        <h3 className="font-semibold">{detail.course_code} · {detail.source_title}</h3>
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{detail.edition_note}</p>
        {detail.source_url && <>
          <a className="inline-flex min-h-11 items-center text-sm" style={{ color: "var(--accent-text)" }} href={detail.source_url} target="_blank" rel="noreferrer">
            {th ? "เปิดเอกสารต้นฉบับ RU" : "Open original RU document"} ↗
          </a>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{th ? "เลขหน้าอ้างอิงนับจากหน้าแรกของไฟล์ PDF ซึ่งอาจต่างจากเลขที่พิมพ์ในหนังสือ" : "Page references count from the first PDF page and may differ from printed page numbers."}</p>
        </>}
        <div>
          <HighlightKeyPointsToggle enabled={highlightKeyPoints} onToggle={toggleHighlightKeyPoints} />
        </div>
        {detail.sections.map((section, i) => <details key={`${detail.course_code}:${i}`} className="border-t py-2" style={{ borderColor: "var(--border)" }}>
          <summary className="cursor-pointer min-h-11 text-sm font-medium py-2">
            {section.title}{detail.source_url ? ` · ${th ? "หน้า PDF" : "PDF pages"} ${section.page_from}–${section.page_to}` : ""}
          </summary>
          {section.document && <a className="inline-flex min-h-11 items-center text-sm" style={{ color: "var(--accent-text)" }} href={section.document.url} target="_blank" rel="noreferrer">{section.document.title} ↗</a>}
          <Markdown source={section.summary_md} highlightKeyPoints={highlightKeyPoints} />
          {section.limitations.length > 0 && <div className="text-sm mt-3" style={{ color: "var(--text-secondary)" }}>
            <p className="font-medium">{th ? "ข้อจำกัดของการสรุปช่วงหน้านี้" : "Limitations of this section’s summary"}</p>
            {section.limitations.map((limit, n) => <p key={n}>{limit}</p>)}
          </div>}
          <ReportAiButton kind="course_summary" excerpt={section.summary_md} ref={`document:${detail.course_code}:${i}:${section.page_from}`} />
        </details>)}
      </div>}
    </details>
  </Card>;
}
