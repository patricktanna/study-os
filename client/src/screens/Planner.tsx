import { affectsCurrentCourses, usePlanningChanged } from "../planningChanges.ts";
import { useEffect, useState } from "react";
import { useT } from "../i18n.tsx";
import Icon from "../components/Icon.tsx";
import {
  getJSON,
  postJSON,
  putJSON,
  type PlanData,
  type PlanItem,
  type PlanTerm,
  type PlanGradeScale,
  type RetakeExam,
  type WhatIfResult,
} from "../api.ts";
import { formatDate } from "../format.ts";
import { Card, ErrorBox, InfoTip, Loading } from "../components/ui.tsx";
import { CourseTitle } from "../components/CourseTitle.tsx";
import { navigateTo } from "../destinations.tsx";
import { NongTerm } from "../components/NongTerm.tsx";
import { recordCourseOrTermPass, type CelebrationEvent } from "../trailMilestones.ts";
import { evaluateTargetGpa } from "../targetGpa.ts";

/**
 * Grades: how each course went, term by term, the grade average, a "what if" calculator and the
 * grade scale. The plan to graduate, its verdict and the progress through the curriculum are the
 * trail's (Trail.tsx); marking a course passed here is the same record the trail reads.
 */
export default function Planner() {
  const { t, lang } = useT();
  const [data, setData] = useState<PlanData | null>(null);
  const [retakes, setRetakes] = useState<RetakeExam[]>([]);
  const [tab, setTab] = useState<"plan" | "whatif" | "scale">("plan");
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);

  const [failed, setFailed] = useState(false);
  function load() {
    setFailed(false);
    Promise.all([
      getJSON<PlanData>("/api/plan"),
      getJSON<{ retakes: RetakeExam[] }>("/api/retake-exams").catch(() => ({ retakes: [] as RetakeExam[] })),
    ]).then(([plan, rt]) => {
      setData(plan);
      setRetakes(rt.retakes ?? []);
    }).catch(() => setFailed(true));
  }
  useEffect(load, []);
  usePlanningChanged(change => { if (change.external && affectsCurrentCourses(change)) load(); });

  async function setStatus(courseCode: string, status: string, grade: string | null | undefined, termId?: string) {
    const prevTerm = termId ? data?.terms.find((tm) => tm.term_id === termId) : undefined;
    const prevItem = prevTerm?.items.find((it) => it.course_code === courseCode);
    const newlyPassed = status === "PASSED" && prevItem?.status !== "PASSED";
    try {
      await postJSON("/api/enrollments", { course_code: courseCode, status, grade, term_id: termId });
      if (newlyPassed) {
        const realItems = (prevTerm?.items ?? []).filter((it) => !!it.course_code);
        const termNowComplete = realItems.length > 0 && realItems.every((it) => it.course_code === courseCode || it.status === "PASSED");
        setCelebration(recordCourseOrTermPass({ courseCode, termId, termNowComplete }));
      }
      load();
    } catch { /* ignore */ }
  }

  async function scheduleRetake(courseCode: string, originalTermId: string) {
    const [part, yy] = originalTermId.split("/");
    const cycle = part === "1" ? `ซ่อม 1/${yy}` : `ซ่อม 2,S/${yy}`;
    const res = await postJSON<{ retakes: RetakeExam[] }>("/api/retake-exams", {
      course_code: courseCode,
      original_term_id: originalTermId,
      retake_cycle: cycle,
    });
    setRetakes(res.retakes);
  }

  if (failed && !data) return <ErrorBox onRetry={load} />;
  if (!data) return <Loading>{t("status.connecting")}</Loading>;

  const tabs = [
    { id: "plan" as const, label: t("grades.results") },
    { id: "whatif" as const, label: t("plan.whatIf") },
    { id: "scale" as const, label: t("plan.gradeScale") },
  ];

  return (
    <div data-tour="planner-root" className="wide-grid space-y-4">
      <div className="span-all flex items-center gap-1.5">
        <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>{t("grades.title")}</h1>
        <InfoTip label={t("grades.infoAria")} align="left">
          {t("grades.infoBody")}
        </InfoTip>
      </div>
      <div className="span-all flex gap-1 rounded-lg p-1" style={{ backgroundColor: "var(--bg-surface-hover)" }}>
        {tabs.map((tb) => (
          <button
            key={tb.id}
            data-tour={tb.id === "plan" ? "planner-grades-tab" : tb.id === "whatif" ? "planner-whatif-tab" : undefined}
            onClick={() => setTab(tb.id)}
            className="flex-1 text-sm rounded-md py-1.5 font-medium transition-colors min-h-11"
            style={{
              backgroundColor: tab === tb.id ? "var(--bg-surface)" : "transparent",
              color: tab === tb.id ? "var(--accent-text)" : "var(--text-tertiary)",
              boxShadow: tab === tb.id ? "var(--shadow-sm)" : "none",
            }}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {celebration && (
        <div
          role="status"
          className="span-all rounded-2xl border px-3.5 pt-3 pb-2.5 flex items-end gap-3 sm:gap-4 animate-fade-in"
          style={{
            backgroundColor: "color-mix(in srgb, var(--success) 10%, var(--bg-surface))",
            borderColor: "color-mix(in srgb, var(--success) 34%, var(--border))",
          }}
        >
          <div className="w-14 sm:w-16 shrink-0 self-end -mb-2.5">
            <NongTerm pose={celebration.tier === "term" ? "excited" : "wink"} motion="celebrate" className="w-full nt-fade" />
          </div>
          <div className="min-w-0 flex-1 space-y-1 pb-0.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold" style={{ color: "var(--success)" }}>
                {celebration.tier === "term"
                  ? (lang === "th" ? `จบแผนภาค ${celebration.label ?? ""} ครบแล้ว!! 💛` : `Whole term ${celebration.label ?? ""} plan complete!! 💛`)
                  : (lang === "th" ? `ผ่านวิชา ${celebration.label ?? ""} แล้ว!! ✨` : `Passed ${celebration.label ?? ""}!! ✨`)}
              </p>
              <button
                type="button"
                onClick={() => setCelebration(null)}
                aria-label={lang === "th" ? "ปิด" : "Dismiss"}
                className="tap-area text-xs px-1.5 py-0.5 rounded-lg shrink-0"
                style={{ color: "var(--text-tertiary)" }}
              >
                ✕
              </button>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {celebration.tier === "term"
                ? (lang === "th"
                  ? "เก่งมากเลยที่สู้จนครบทุกวิชาของเทอมนี้ น้องเทอมภูมิใจในตัวเธอสุดๆ และดีใจมากที่ได้อยู่เห็นความสำเร็จนี้ไปด้วยกัน!"
                  : "You finished every course you planned for the term! I'm so proud of you — and so glad I got to be right here to see it!")
                : (lang === "th"
                  ? "น้องเทอมภูมิใจในตัวเธอมากเลยนะ ดีใจที่ได้อยู่เห็นทุกก้าวไปด้วยกัน!"
                  : "I'm so proud of you — and so glad I got to be right here with you to see it!")}
            </p>
            <button
              type="button"
              onClick={() => navigateTo("trail")}
              className="inline-flex items-center gap-1 text-xs font-semibold pt-0.5 underline underline-offset-2"
              style={{ color: "var(--accent-text)" }}
            >
              {lang === "th" ? "ดูความก้าวหน้าบนภูเขาของเธอ →" : "See your climb on My Trail →"}
            </button>
          </div>
        </div>
      )}

      {tab === "plan" && <ResultsTab data={data} retakes={retakes} onSetStatus={setStatus} onScheduleRetake={scheduleRetake} />}
      {tab === "whatif" && <WhatIfTab data={data} />}
      {tab === "scale" && <GradeScaleTab scale={data.gradeScale} onSaved={load} />}
    </div>
  );
}

type SetStatus = (code: string, status: string, grade: string | null | undefined, termId?: string) => void;
type ScheduleRetake = (code: string, originalTermId: string) => Promise<void>;

export function ResultsTab({ data, retakes, onSetStatus, onScheduleRetake }: { data: PlanData; retakes: RetakeExam[]; onSetStatus: SetStatus; onScheduleRetake: ScheduleRetake }) {
  const { t, lang } = useT();
  const nothing = data.terms.length === 0 && data.before.length === 0;
  return (
    <>
      <Card className="span-all">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("plan.gpa")}</h2>
          <span className="text-2xl font-bold" style={{ color: "var(--accent-text)" }}>
            {data.gpa.gpa != null ? data.gpa.gpa.toFixed(2) : "–"}
          </span>
        </div>
        <p className="text-sm mt-1" style={{ color: "var(--text-tertiary)" }}>
          {data.gpa.gpa == null ? t("plan.gpaNoData") : t("grades.gpaOver", { n: data.gpa.courseCount, credits: data.gpa.totalCredits })}
        </p>
        {(data.ungradedTransferCredits ?? 0) > 0 && (
          <p className="text-xs mt-1.5" style={{ color: "var(--text-secondary)" }}>
            {lang === "th"
              ? `ไม่รวมหน่วยกิตเทียบโอน/ยกเว้นที่ไม่มีเกรด (+${data.ungradedTransferCredits} หน่วยกิต) ซึ่งนับครบในหน้า "ปริญญา"`
              : `Excludes +${data.ungradedTransferCredits} ungraded transfer/exemption credits (counted toward graduation in Trail).`}
          </p>
        )}
      </Card>

      {nothing && (
        <Card className="span-all">
          <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t("grades.empty")}</p>
          <button onClick={() => navigateTo("trail")} className="mt-2 rounded-xl border px-4 min-h-11 text-sm font-semibold inline-flex items-center gap-1.5" style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
            <Icon name="flag" size={15} />
            {t("grades.toTrail")}
          </button>
        </Card>
      )}

      {data.blocked.length > 0 && (
        <div className="span-all rounded-xl text-sm px-4 py-3 space-y-1" style={{ backgroundColor: "var(--danger-bg)", color: "var(--danger)" }}>
          <div className="font-semibold">{t("plan.blocked")}</div>
          {data.blocked.map((b) => (
            <div key={`b${b.course_code}`}>
              {t("plan.blockedDueTo", { course: b.name_th || b.name_en || b.course_code, due: b.dueTo.join(", ") })}
            </div>
          ))}
        </div>
      )}

      {/* Latest term first: that is the one she is filling in. */}
      {[...data.terms].reverse().map((term) => (
        <TermCard key={term.term_id} term={term} retakes={retakes} gradeScale={data.gradeScale} onSetStatus={onSetStatus} onScheduleRetake={onScheduleRetake} />
      ))}

      {data.before.length > 0 && (
        <Card>
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="font-semibold" style={{ color: "var(--accent-text)" }}>{t("grades.before")}</h2>
              <InfoTip label={t("grades.beforeEditAria")} align="left">
                {t("grades.beforeEditBody")}
              </InfoTip>
            </div>
            <button
              type="button"
              onClick={() => navigateTo("trail")}
              className="tap-area text-xs font-medium shrink-0 rounded-lg px-2 py-1 hover:underline underline-offset-2"
              style={{ color: "var(--accent-text)" }}
            >
              {t("grades.editCourses")}
            </button>
          </div>
          <ul className="space-y-1.5">
            {data.before.map((c) => (
              <li key={c.course_code} className="flex items-center gap-2 text-sm rounded-md px-2 py-1" style={{ borderLeft: "4px solid var(--success)", backgroundColor: "color-mix(in srgb, var(--success-bg) 40%, transparent)" }}>
                <CourseTitle code={c.course_code} name_th={c.name_th} name_en={c.name_en} className="flex-1" />
                <GradeSelect code={c.course_code} value={c.grade} gradeScale={data.gradeScale} onChange={(g) => onSetStatus(c.course_code, "PASSED", g)} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      {!nothing && <p className="span-all text-xs" style={{ color: "var(--text-tertiary)" }}>{t("grades.hint")}</p>}
    </>
  );
}

function GradeSelect({ code, value, gradeScale, onChange }: { code: string; value: string | null; gradeScale: PlanGradeScale[]; onChange: (grade: string | null) => void }) {
  const { t } = useT();
  return (
    <select
      aria-label={t("plan.gradeOf", { code })}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className="text-sm rounded border pl-2.5 w-20 min-h-11"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-primary)" }}
    >
      <option value="">{t("plan.selectGrade")}</option>
      {gradeScale.map((g) => <option key={g.grade} value={g.grade}>{g.grade}</option>)}
    </select>
  );
}

function TermCard({ term, retakes, gradeScale, onSetStatus, onScheduleRetake }: { term: PlanTerm; retakes: RetakeExam[]; gradeScale: PlanGradeScale[]; onSetStatus: SetStatus; onScheduleRetake: ScheduleRetake }) {
  const { t } = useT();
  const isSummer = term.term_id.startsWith("S/");

  return (
    <Card>
      <div className="flex justify-between items-baseline mb-2">
        <h2 className="font-semibold flex items-center gap-1.5" style={{ color: "var(--accent-text)" }}>
          {isSummer && <Icon name="sun" size={16} style={{ color: "var(--accent-2, var(--accent-text))" }} />}
          {term.term_id}
        </h2>
        <div className="text-right">
          <span className="text-sm whitespace-nowrap" style={{ color: "var(--text-tertiary)" }}>{t("trail.credits", { n: term.credits })}</span>
          {term.gpa != null && (
            <div className="text-xs font-medium" style={{ color: "var(--accent-text)" }}>
              {t("plan.termGpa", { gpa: term.gpa.toFixed(2) })}
            </div>
          )}
        </div>
      </div>
      <ul className="space-y-1.5">
        {term.items.map((it, i) => (
          <ItemRow key={i} item={it} termId={term.term_id} retakes={retakes} gradeScale={gradeScale} onSetStatus={onSetStatus} onScheduleRetake={onScheduleRetake} />
        ))}
      </ul>
    </Card>
  );
}

function ItemRow({ item, termId, retakes, gradeScale, onSetStatus, onScheduleRetake }: { item: PlanItem; termId: string; retakes: RetakeExam[]; gradeScale: PlanGradeScale[]; onSetStatus: SetStatus; onScheduleRetake: ScheduleRetake }) {
  const { t, lang } = useT();
  const [retakeBusy, setRetakeBusy] = useState(false);

  if (!item.course_code) {
    return (
      <li className="text-sm italic px-2 py-1" style={{ color: "var(--text-tertiary)" }}>
        {item.placeholder_label} · {t("plan.placeholder")}
      </li>
    );
  }
  const code = item.course_code;
  const pendingRetake = retakes.find((r) => r.course_code === code && r.status === "PENDING");
  const statusBg = item.status === "PASSED"
    ? { borderLeft: "4px solid var(--success)", backgroundColor: "color-mix(in srgb, var(--success-bg) 40%, transparent)" }
    : item.status === "FAILED"
      ? { borderLeft: "4px solid var(--danger)", backgroundColor: "color-mix(in srgb, var(--danger-bg) 40%, transparent)" }
      : {};

  return (
    <li className="rounded-md px-2 py-1 space-y-1.5" style={statusBg}>
      <div className="flex items-center gap-2 text-sm">
        <CourseTitle code={code} name_th={item.name_th} name_en={item.name_en} className="flex-1" />
        {item.status === "PASSED" && (
          <GradeSelect code={code} value={item.grade} gradeScale={gradeScale} onChange={(g) => onSetStatus(code, "PASSED", g, termId)} />
        )}
        <select aria-label={t("plan.statusOf", { code })}
          value={item.status ?? "PLANNED"}
          // Changing the result keeps the grade already chosen (the server keeps it when none is sent).
          onChange={(e) => onSetStatus(code, e.target.value, undefined, termId)}
          className="text-sm rounded border pl-2.5 min-h-11"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-primary)" }}
        >
          <option value="PLANNED">{t("plan.status.PLANNED")}</option>
          <option value="PASSED">{t("plan.status.PASSED")}</option>
          <option value="FAILED">{t("plan.status.FAILED")}</option>
        </select>
      </div>
      {item.status === "FAILED" && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
          {pendingRetake ? (
            <>
              <span style={{ color: "var(--amber-text)" }}>
                {lang === "th"
                  ? `บันทึกสอบซ่อมแล้ว (${pendingRetake.retake_cycle}${pendingRetake.exam_date ? ` · ${formatDate(pendingRetake.exam_date, lang)}${pendingRetake.exam_slot ? ` (${pendingRetake.exam_slot})` : ""}` : ""})`
                  : `Retake scheduled (${pendingRetake.retake_cycle}${pendingRetake.exam_date ? ` · ${formatDate(pendingRetake.exam_date, lang)}` : ""})`}
              </span>
              <button type="button" onClick={() => navigateTo("exams")} className="underline font-medium" style={{ color: "var(--accent-text)" }}>
                {lang === "th" ? "ดูในหน้าสอบ" : "View in Exams"}
              </button>
            </>
          ) : (
            <>
              <span style={{ color: "var(--text-secondary)" }}>
                {lang === "th" ? "ลงสอบซ่อมรอบถัดไปไหม?" : "Taking the next retake exam?"}
              </span>
              <button
                type="button"
                disabled={retakeBusy}
                onClick={async () => {
                  setRetakeBusy(true);
                  try { await onScheduleRetake(code, termId); } catch { /* ignore duplicate */ } finally { setRetakeBusy(false); }
                }}
                className="rounded-lg border px-2.5 py-1 font-medium min-h-8 disabled:opacity-50"
                style={{ borderColor: "var(--accent-text)", color: "var(--accent-text)", backgroundColor: "var(--bg-surface)" }}
              >
                {lang === "th" ? "+ เพิ่มในสอบซ่อม" : "+ Add retake exam"}
              </button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

type HypoEntry = { course_code: string; grade: string };

function TargetGpaCard({ data }: { data: PlanData }) {
  const { t } = useT();
  const plannedUnpassedCredits = data.terms.reduce(
    (sum, term) =>
      sum +
      term.items
        .filter((it) => it.status !== "PASSED" && it.credits > 0)
        .reduce((s, it) => s + it.credits, 0),
    0,
  );
  const defaultTarget = data.gpa.gpa != null
    ? (data.gpa.gpa < 2.5 ? "2.50" : data.gpa.gpa < 3.0 ? "3.00" : data.gpa.gpa < 3.25 ? "3.25" : "3.60")
    : "3.00";
  const defaultCredits = plannedUnpassedCredits > 0 ? String(plannedUnpassedCredits) : "18";

  const [targetInput, setTargetInput] = useState(defaultTarget);
  const [creditsInput, setCreditsInput] = useState(defaultCredits);

  const parsedTarget = Number.parseFloat(targetInput);
  const parsedCredits = Number.parseInt(creditsInput, 10);
  const evaluation = evaluateTargetGpa({
    currentCredits: data.gpa.totalCredits,
    currentPoints: data.gpa.totalPoints,
    targetGpa: parsedTarget,
    futureCredits: parsedCredits,
    gradeScale: data.gradeScale,
  });

  const targetPresets = [
    { value: "2.00", label: t("plan.targetPresetPass") },
    { value: "2.50", label: "2.50" },
    { value: "3.00", label: "3.00" },
    { value: "3.25", label: t("plan.targetPresetHonors2") },
    { value: "3.60", label: t("plan.targetPresetHonors1") },
  ];
  const creditPresets = [
    ...(plannedUnpassedCredits > 0
      ? [{ value: String(plannedUnpassedCredits), label: t("plan.targetPlannedChip", { n: plannedUnpassedCredits }) }]
      : []),
    ...[12, 18, 24, 36]
      .filter((n) => n !== plannedUnpassedCredits)
      .map((n) => ({ value: String(n), label: `${n}` })),
  ];

  const inputStyle = { borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" };

  const isStretch = evaluation?.status === "achievable" && evaluation.requiredAvg >= 3.5;
  const pose = evaluation?.status === "guaranteed"
    ? "excited" as const
    : evaluation?.status === "maintain"
      ? "wink" as const
      : evaluation?.status === "unreachable" || isStretch
        ? "determined" as const
        : "wink" as const;
  const motion = evaluation?.status === "guaranteed" || evaluation?.status === "maintain"
    ? "celebrate" as const
    : isStretch
      ? "determined" as const
      : "encourage" as const;
  const accentTone = evaluation?.status === "unreachable"
    ? "var(--warning, #d97706)"
    : evaluation?.status === "guaranteed" || evaluation?.status === "maintain"
      ? "var(--success)"
      : "var(--accent-text)";

  const encouragement = evaluation
    ? evaluation.status === "guaranteed"
      ? t("plan.targetMsgGuaranteed", { target: evaluation.targetGpa.toFixed(2) })
      : evaluation.status === "maintain"
        ? t("plan.targetMsgMaintain", { target: evaluation.targetGpa.toFixed(2), avg: evaluation.requiredAvg.toFixed(2), credits: evaluation.futureCredits })
        : evaluation.status === "unreachable"
          ? t("plan.targetMsgUnreachable", { credits: evaluation.futureCredits, maxGpa: evaluation.maxPossibleGpa.toFixed(2) })
          : isStretch
            ? t("plan.targetMsgStretch", { avg: evaluation.requiredAvg.toFixed(2), credits: evaluation.futureCredits })
            : t("plan.targetMsgAchievable", { avg: evaluation.requiredAvg.toFixed(2), credits: evaluation.futureCredits })
    : null;

  return (
    <Card>
      <div className="flex items-start justify-between gap-2 mb-1">
        <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("plan.targetTitle")}</h2>
        <span className="text-xs font-medium shrink-0" style={{ color: "var(--text-tertiary)" }}>
          {t("plan.whatIfCurrent", { gpa: data.gpa.gpa != null ? data.gpa.gpa.toFixed(2) : "–" })}
        </span>
      </div>
      <p className="text-sm mb-3" style={{ color: "var(--text-tertiary)" }}>{t("plan.targetSubtitle")}</p>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {targetPresets.map((p) => {
          const active = Math.abs(parsedTarget - Number.parseFloat(p.value)) < 0.005;
          return (
            <button
              key={p.value}
              type="button"
              onClick={() => setTargetInput(p.value)}
              className="text-xs px-2.5 py-1.5 rounded-full border font-medium transition-colors"
              style={{
                borderColor: active ? "var(--accent)" : "var(--border)",
                backgroundColor: active ? "var(--accent)" : "var(--bg-surface)",
                color: active ? "#fff" : "var(--text-secondary)",
              }}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("plan.targetGpaLabel")}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            max="4"
            step="0.05"
            value={targetInput}
            onChange={(e) => setTargetInput(e.target.value)}
            className="w-full text-sm border rounded-lg px-3 py-2 min-h-11"
            style={inputStyle}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("plan.targetCreditsLabel")}</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="200"
            step="1"
            value={creditsInput}
            onChange={(e) => setCreditsInput(e.target.value)}
            className="w-full text-sm border rounded-lg px-3 py-2 min-h-11"
            style={inputStyle}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-1.5 mt-2">
        {creditPresets.map((cp) => {
          const active = String(parsedCredits) === cp.value;
          return (
            <button
              key={cp.value}
              type="button"
              onClick={() => setCreditsInput(cp.value)}
              className="text-xs px-2.5 py-1 rounded-full border transition-colors"
              style={{
                borderColor: active ? "var(--accent)" : "var(--border)",
                backgroundColor: active ? "color-mix(in srgb, var(--accent) 14%, var(--bg-surface))" : "transparent",
                color: active ? "var(--accent-text)" : "var(--text-tertiary)",
              }}
            >
              {cp.label}
            </button>
          );
        })}
      </div>

      {evaluation && encouragement && (
        <div
          role="status"
          className="mt-4 rounded-2xl border px-3.5 pt-3 pb-2.5 flex items-end gap-3 sm:gap-4 animate-fade-in"
          style={{
            backgroundColor: `color-mix(in srgb, ${accentTone} 9%, var(--bg-surface))`,
            borderColor: `color-mix(in srgb, ${accentTone} 32%, var(--border))`,
          }}
        >
          <div className="w-16 sm:w-20 shrink-0 self-end -mb-2.5">
            <NongTerm pose={pose} motion={motion} className="w-full nt-fade" />
          </div>
          <div className="min-w-0 flex-1 space-y-1 pb-0.5">
            <p className="text-sm sm:text-base font-bold" style={{ color: accentTone }}>
              {evaluation.status === "unreachable"
                ? t("plan.targetMaxPossible", { credits: evaluation.futureCredits, maxGpa: evaluation.maxPossibleGpa.toFixed(2) })
                : evaluation.status === "guaranteed"
                  ? `GPA ≥ ${evaluation.targetGpa.toFixed(2)} ✓`
                  : evaluation.gradeBand
                    ? t("plan.targetNeedAvg", { avg: evaluation.requiredAvg.toFixed(2), band: evaluation.gradeBand })
                    : t("plan.targetNeedAvgOnly", { avg: evaluation.requiredAvg.toFixed(2) })}
            </p>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {encouragement}
            </p>
            {evaluation.status === "unreachable" && evaluation.minCreditsAtMax != null && (
              <p className="text-xs font-medium pt-0.5" style={{ color: "var(--text-primary)" }}>
                {t("plan.targetMinCredits", { target: evaluation.targetGpa.toFixed(2), n: evaluation.minCreditsAtMax })}
              </p>
            )}
          </div>
        </div>
      )}

      {Number.isFinite(parsedTarget) && parsedTarget >= 3.25 && (
        <p className="text-xs mt-2.5" style={{ color: "var(--text-tertiary)" }}>
          {t("plan.targetHonorsNote")}
        </p>
      )}
    </Card>
  );
}

function WhatIfTab({ data }: { data: PlanData }) {
  const { gradeScale, gpa } = data;
  const currentGpa = gpa.gpa;
  const { t } = useT();
  const [entries, setEntries] = useState<HypoEntry[]>([{ course_code: "", grade: "" }]);
  const [result, setResult] = useState<WhatIfResult | null>(null);
  const [loading, setLoading] = useState(false);

  function updateEntry(i: number, field: keyof HypoEntry, val: string) {
    setEntries((prev) => prev.map((e, idx) => (idx === i ? { ...e, [field]: val } : e)));
  }
  function addEntry() { setEntries((prev) => [...prev, { course_code: "", grade: "" }]); }
  function removeEntry(i: number) { setEntries((prev) => prev.filter((_, idx) => idx !== i)); }

  async function calculate() {
    const valid = entries.filter((e) => e.course_code && e.grade);
    if (valid.length === 0) return;
    setLoading(true);
    try {
      const r = await postJSON<WhatIfResult>("/api/plan/what-if", { courses: valid });
      setResult(r);
    } catch { /* ignore */ } finally { setLoading(false); }
  }

  const inputStyle = { borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" };

  return (
    <div className="span-all max-w-5xl space-y-4">
      <div data-tour="planner-target-gpa"><TargetGpaCard data={data} /></div>

      <Card>
        <h2 className="font-semibold mb-1" style={{ color: "var(--text-primary)" }}>{t("plan.whatIfSectionTitle")}</h2>
        <p className="text-sm mb-3" style={{ color: "var(--text-tertiary)" }}>
          {t("plan.whatIfCurrent", { gpa: currentGpa != null ? currentGpa.toFixed(2) : "–" })}
        </p>
        <div className="space-y-2">
          {entries.map((entry, i) => (
            <div key={i} className="flex gap-2 items-center">
              <input
                type="text"
                value={entry.course_code}
                onChange={(e) => updateEntry(i, "course_code", e.target.value.toUpperCase())}
                placeholder="MKT2101"
                className="flex-1 text-sm border rounded px-2 py-1.5 min-h-11"
                style={inputStyle}
              />
              <select aria-label={t("field.grade")}
                value={entry.grade}
                onChange={(e) => updateEntry(i, "grade", e.target.value)}
                className="text-sm border rounded pl-2.5 w-20 min-h-11"
                style={inputStyle}
              >
                <option value="">{t("plan.grade")}</option>
                {gradeScale.map((g) => <option key={g.grade} value={g.grade}>{g.grade}</option>)}
              </select>
              {entries.length > 1 && (
                <button onClick={() => removeEntry(i)} className="text-lg leading-none min-h-11" style={{ color: "var(--text-tertiary)" }}>×</button>
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-3">
          <button
            onClick={addEntry}
            className="flex-1 text-sm border border-dashed rounded-lg py-1.5 min-h-11"
            style={{ borderColor: "var(--border)", color: "var(--text-tertiary)" }}
          >
            + {t("plan.whatIfAdd")}
          </button>
          <button
            onClick={calculate}
            disabled={loading}
            className="flex-1 text-sm rounded-lg py-1.5 font-medium disabled:opacity-50 min-h-11"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            {t("plan.whatIfCalc")}
          </button>
        </div>
      </Card>

      {result && (
        <Card>
          <div className="flex justify-between items-center">
            <span className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {t("plan.whatIfCurrent", { gpa: result.currentGpa?.toFixed(2) ?? "–" })}
            </span>
          </div>
          <div className="flex justify-between items-center mt-2">
            <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              {t("plan.whatIfResult", {
                gpa: result.whatIfGpa?.toFixed(2) ?? "–",
                change: result.change != null ? `${result.change >= 0 ? "+" : ""}${result.change.toFixed(2)}` : "–",
              })}
            </span>
            <span
              className="text-xl font-bold"
              style={{ color: result.change != null && result.change >= 0 ? "var(--success)" : "var(--danger)" }}
            >
              {result.whatIfGpa?.toFixed(2) ?? "–"}
            </span>
          </div>
        </Card>
      )}

      {!result && (
        <p className="text-center text-sm py-4" style={{ color: "var(--text-tertiary)" }}>{t("plan.whatIfEmpty")}</p>
      )}
    </div>
  );
}

function GradeScaleTab({ scale, onSaved }: { scale: PlanGradeScale[]; onSaved: () => void }) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PlanGradeScale[]>(scale);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setDraft(scale); }, [scale]);

  function updateDraft(i: number, points: number) {
    setDraft((prev) => prev.map((g, idx) => (idx === i ? { ...g, points } : g)));
  }

  async function save() {
    setSaving(true);
    try {
      await putJSON("/api/plan/grade-scale", { scale: draft });
      setEditing(false);
      onSaved();
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  return (
    <Card>
      <div className="flex justify-between items-center mb-3">
        <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("plan.gradeScale")}</h2>
        {!editing ? (
          <button onClick={() => setEditing(true)} className="text-sm min-h-11 px-1" style={{ color: "var(--accent-text)" }}>
            {t("plan.editScale")}
          </button>
        ) : (
          <button
            onClick={save} disabled={saving}
            className="text-sm rounded-lg px-3 py-1.5 font-medium disabled:opacity-50 min-h-11"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            {t("plan.saveScale")}
          </button>
        )}
      </div>
      <div className="space-y-1.5">
        {draft.map((g, i) => (
          <div key={g.grade} className="flex items-center justify-between text-sm">
            <span className="font-medium w-10" style={{ color: "var(--text-primary)" }}>{g.grade}</span>
            {editing ? (
              <input aria-label={t("plan.pointsOf", { grade: g.grade })}
                type="number" step="0.5" min="0" max="4" value={g.points}
                onChange={(e) => updateDraft(i, parseFloat(e.target.value) || 0)}
                className="w-20 text-right border rounded px-2 py-1 text-sm min-h-11"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
              />
            ) : (
              <span style={{ color: "var(--text-tertiary)" }}>{g.points.toFixed(1)} {t("plan.points")}</span>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
