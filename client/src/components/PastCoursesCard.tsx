import { useEffect, useState } from "react";
import { getJSON } from "../api.ts";
import { shouldOfferPastCourses } from "../entryHistoryFlow.ts";
import { usePlanningChanged } from "../planningChanges.ts";
import { useT } from "../i18n.tsx";
import { Card, InfoTip } from "./ui.tsx";
import Icon from "./Icon.tsx";

export type HistorySummary = { entryYear: number | null; entryTerm: string; currentTerm: string; count: number; credits: number; undatedCount: number; transferredCount?: number; transferredCredits?: number; terms: { term_id: string | null; count: number; credits: number }[] };

/** The same saved history remains accessible even before an entry-year curriculum is ready. */
export default function PastCoursesCard({ onOpen, revision = 0, disabled = false, planningAvailable = true, lockedCount = 0 }: {
  onOpen: () => void; revision?: number; disabled?: boolean; planningAvailable?: boolean; lockedCount?: number;
}) {
  const { lang, t } = useT();
  const [summary, setSummary] = useState<HistorySummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const reload = () => { setLoading(true); setAttempt(value => value + 1); };
  usePlanningChanged(reload);
  useEffect(() => {
    let active = true;
    setFailed(false);
    setLoading(true);
    getJSON<HistorySummary>("/api/trail/history/summary").then(value => { if (active) setSummary(value); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision, attempt]);
  const canOpenHistory = summary !== null && shouldOfferPastCourses(summary.entryYear, summary.entryTerm, summary.currentTerm, summary.count);
  // Wait for the entry term before suggesting history to a new student. Recorded courses
  // remain accessible while a refresh is pending or fails, including after a profile change.
  if ((!summary && !failed) || (summary && !canOpenHistory) || (loading && !summary?.count)) return null;
  return <div data-tour="trail-passed-card"><Card>
    <div className="flex items-start gap-3">
      <span className="mt-1" style={{ color: "var(--accent-text)" }}><Icon name="check" size={22} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{lang === "th" ? "วิชาที่ผ่านแล้ว" : "Courses already passed"}</h2>
          <InfoTip label={t("passed.infoAria")}>{t("passed.infoBody")}</InfoTip>
        </div>
        {summary && <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          {summary.count
            ? lang === "th"
              ? `บันทึกไว้ ${summary.count} วิชา · ${summary.credits} หน่วยกิต${summary.transferredCount ? ` (รวมเทียบโอน ${summary.transferredCount} วิชา)` : ""}`
              : `${summary.count} ${summary.count === 1 ? "course" : "courses"} recorded · ${summary.credits} ${summary.credits === 1 ? "credit" : "credits"}${summary.transferredCount ? ` (incl. ${summary.transferredCount} transferred)` : ""}`
            : lang === "th" ? "เพิ่มวิชาที่ผ่านในเทอมก่อน รวมถึงซัมเมอร์ แล้วกลับมาแก้ไขได้ทุกเมื่อ" : "Add courses passed in earlier terms, including summers. You can edit them anytime."}
        </p>}
        {lockedCount > 0 && <p data-past-card-locked-note className="text-xs mt-1" style={{ color: "var(--accent-text)" }}>
          {lang === "th"
            ? `และอีก ${lockedCount} วิชาที่ทำเครื่องหมายผ่านในเทอมนี้หรือเทอมถัดไป (แก้ไขได้ที่ ปริญญา → เกรด → ผลการเรียน)`
            : `Plus ${lockedCount} ${lockedCount === 1 ? "course" : "courses"} marked passed in the current or a later term (edit under Degree → Grades → Results).`}
        </p>}
        {summary && summary.undatedCount > 0 && <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          {t("history.undatedCount", { n: summary.undatedCount })}
        </p>}
        {summary && summary.count > 0 && <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          {planningAvailable
            ? lang === "th" ? "แผนด้านล่างนับเฉพาะหน่วยกิตที่ตรงกับข้อกำหนดของหลักสูตรคุณ" : "Your degree progress counts the credits that meet your curriculum requirements."
            : lang === "th" ? "เก็บประวัติไว้ได้แล้ว การนับเข้าหมวดหลักสูตรจะแสดงเมื่อข้อมูลหลักสูตรและทางเลือกการเรียนของคุณพร้อม" : "Your history is saved. Degree allocation will appear when your curriculum and study choices are ready."}
        </p>}
        {failed && <p className="text-sm mt-1" role="status" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "โหลดจำนวนวิชาไม่สำเร็จ กรุณาลองอีกครั้ง" : "Could not load the summary. Please try again."}</p>}
        {failed && <button type="button" onClick={reload} disabled={loading} className="mt-2 block min-h-11 text-sm underline disabled:opacity-50" style={{ color: "var(--accent-text)" }}>{lang === "th" ? "ลองอีกครั้ง" : "Try again"}</button>}
        {canOpenHistory && <button type="button" onClick={onOpen} disabled={disabled} className="mt-3 rounded-xl border px-4 min-h-11 text-sm font-semibold disabled:opacity-50" style={{ color: "var(--accent-text)", borderColor: "var(--border)" }}>
          {summary?.count ? lang === "th" ? "เพิ่มหรือแก้ไขวิชาที่ผ่านแล้ว" : "Add or edit past courses" : lang === "th" ? "เพิ่มวิชาที่ผ่านแล้ว" : "Add past courses"}
        </button>}
        {canOpenHistory && <p className="text-xs mt-2" style={{ color: "var(--text-tertiary)" }}>{t("passed.gradeHint")}</p>}
      </div>
    </div>
  </Card></div>;
}
