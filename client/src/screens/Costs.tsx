import { useEffect, useState } from "react";
import { useT } from "../i18n.tsx";
import { getJSON } from "../api.ts";
import Icon from "../components/Icon.tsx";
import { ErrorBox, InfoTip } from "../components/ui.tsx";

export type CostEstimate = {
  campus: string;
  predegree?: boolean;
  rates?: {
    credit_fee: number;
    exam_fee: number;
    etesting_fee: number;
    retake_maintenance: number;
    retake_credit_fee: number;
    retake_exam_fee: number;
  };
  pending_retakes?: number;
  semester: {
    courses: number;
    credits: number;
    credit_fee: number;
    maintenance: number;
    it_fee: number;
    exam_fee: number;
    etesting_fee: number;
    retake_courses?: number;
    retake_credits?: number;
    retake_fee: number;
    total: number;
  };
  projection_unavailable_reason?: "UNSUPPORTED_COHORT" | null;
  projection: {
    required_credits: number;
    target_years: number;
    total_terms: number;
    enrollment_fees: number;
    term_fees_total: number;
    total_estimate: number;
  } | null;
};

function fmt(n: number): string {
  return n.toLocaleString("th-TH");
}

/** Build the retake line-item formula label from the returned rate table (or legacy fallback). */
export function formatRetakeSub(
  data: CostEstimate,
  retake: number,
  creditsPerCourse: number,
  t: (key: string) => string,
): string {
  const retakeCredits = data.semester.retake_credits ?? retake * creditsPerCourse;
  const r = data.rates ?? (data.campus === "regional"
    ? { retake_maintenance: 0, retake_credit_fee: 25, retake_exam_fee: 60 }
    : { retake_maintenance: 200, retake_credit_fee: data.predegree ? 50 : 25, retake_exam_fee: 0 });
  const parts: string[] = [];
  if (r.retake_maintenance > 0) parts.push(`฿${r.retake_maintenance}`);
  parts.push(`${retakeCredits} ${t("costs.credits")} × ฿${r.retake_credit_fee}`);
  if (r.retake_exam_fee > 0) parts.push(`${retake} ${t("costs.courses")} × ฿${r.retake_exam_fee}`);
  return parts.join(" + ");
}

export function StudentTypeToggle({
  predegree,
  onChange,
}: {
  predegree: boolean;
  onChange: (next: boolean) => void;
}) {
  const { t } = useT();
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 flex gap-1 rounded-xl p-1" style={{ backgroundColor: "var(--bg-surface)" }}>
        {([false, true] as const).map((pd) => (
          <button
            key={pd ? "predegree" : "regular"}
            type="button"
            onClick={() => onChange(pd)}
            aria-pressed={predegree === pd}
            className="flex-1 rounded-lg py-2 text-sm font-medium transition-all min-h-11"
            style={{
              background: predegree === pd ? "var(--accent)" : "transparent",
              color: predegree === pd ? "#fff" : "var(--text-secondary)",
            }}
          >
            {t(pd ? "costs.predegree" : "costs.regular")}
          </button>
        ))}
      </div>
      <InfoTip label={t("costs.predegreeInfoAria")}>
        {t("costs.predegreeInfoBody")}
      </InfoTip>
    </div>
  );
}

export function CostBreakdownCard({
  data,
  courses,
  etesting,
  retake,
  creditsPerCourse,
}: {
  data: CostEstimate;
  courses: number;
  etesting: number;
  retake: number;
  creditsPerCourse: number;
}) {
  const { t } = useT();
  const creditRate = data.rates?.credit_fee ?? (data.predegree || data.campus === "regional" ? 50 : 25);
  const examRate = data.rates?.exam_fee ?? (data.campus === "regional" ? 60 : 0);
  const etestingRate = data.rates?.etesting_fee ?? (data.campus === "regional" ? 300 : 200);

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ background: "var(--bg-surface)", borderColor: "var(--border-light)" }}
    >
      <div
        className="px-4 py-3 flex items-center gap-2"
        style={{ borderBottom: "1px solid var(--border-light)", background: "var(--bg-surface-hover)" }}
      >
        <Icon name="calendar" size={18} style={{ color: "var(--accent-text)" }} />
        <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>
          {t("costs.semesterBreakdown")}
        </h2>
      </div>
      <div className="px-4 py-3 space-y-2">
        <CostRow label={t("costs.creditFee")} sub={`${data.semester.credits} ${t("costs.credits")} × ฿${creditRate}`} amount={data.semester.credit_fee} />
        <CostRow label={t("costs.maintenance")} amount={data.semester.maintenance} />
        <CostRow label={t("costs.itFee")} amount={data.semester.it_fee} />
        {data.semester.exam_fee > 0 && (
          <CostRow label={t("costs.examFee")} sub={`${courses} ${t("costs.courses")} × ฿${examRate}`} amount={data.semester.exam_fee} />
        )}
        {data.semester.etesting_fee > 0 && (
          <CostRow label={t("costs.etestingFee")} sub={`${etesting} ${t("costs.courses")} × ฿${etestingRate}`} amount={data.semester.etesting_fee} />
        )}
        {data.semester.retake_fee > 0 && (
          <CostRow
            label={t("costs.retakeFee")}
            sub={formatRetakeSub(data, retake, creditsPerCourse, t)}
            amount={data.semester.retake_fee}
          />
        )}
        <div
          className="flex items-center justify-between pt-2 mt-2"
          style={{ borderTop: "1px solid var(--border-light)" }}
        >
          <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
            {t("costs.semesterTotal")}
          </span>
          <span className="text-lg font-bold" style={{ color: "var(--accent-text)" }}>
            ฿{fmt(data.semester.total)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Costs() {
  const { t, lang } = useT();
  const [campus, setCampus] = useState<"central" | "regional" | null>(null);
  const [predegree, setPredegree] = useState(false);
  const [courses, setCourses] = useState(7);
  const [etesting, setEtesting] = useState(0);
  const [retake, setRetake] = useState(0);
  const [pendingRetakes, setPendingRetakes] = useState(0);
  const [retakeTouched, setRetakeTouched] = useState(false);
  const [creditsPerCourse, setCreditsPerCourse] = useState(3);
  const [data, setData] = useState<CostEstimate | null>(null);

  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      getJSON<{ campus?: "central" | "regional" }>("/api/profile"),
      getJSON<{ retakes?: { status: string }[] }>("/api/retake-exams").catch(() => ({ retakes: [] as { status: string }[] })),
    ]).then(([profile, rt]) => {
      if (!active) return;
      setCampus(chosen => chosen ?? profile.campus ?? "central");
      const count = (rt.retakes ?? []).filter((r) => r.status === "PENDING").length;
      setPendingRetakes(count);
      if (!retakeTouched && count > 0) setRetake(count);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt, retakeTouched]);

  useEffect(() => {
    if (!campus) return;
    let active = true;
    setFailed(false);
    setData(null);
    getJSON<CostEstimate>(
      `/api/cost-estimate?campus=${campus}&predegree=${predegree ? 1 : 0}&courses=${courses}&etesting=${etesting}&retake=${retake}&credits_per_course=${creditsPerCourse}`,
    ).then(estimate => { if (active) setData(estimate); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [campus, predegree, courses, etesting, retake, creditsPerCourse, attempt]);

  return (
    <div className="space-y-4">
      <h1 data-tour="costs-root" className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
        {t("costs.title")}
      </h1>

      {failed && <ErrorBox onRetry={() => setAttempt((n) => n + 1)} />}

      {/* Campus toggle */}
      <div className="flex gap-1 rounded-xl p-1" style={{ backgroundColor: "var(--bg-surface)" }}>
        {(["central", "regional"] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCampus(c)}
            aria-pressed={campus === c}
            className="flex-1 rounded-lg py-2.5 text-sm font-medium transition-all min-h-11"
            style={{
              background: campus === c ? "var(--accent)" : "transparent",
              color: campus === c ? "#fff" : "var(--text-secondary)",
            }}
          >
            {t(`costs.${c}`)}
          </button>
        ))}
      </div>

      {/* Student type toggle (Regular Bachelor's vs Pre-degree) */}
      <StudentTypeToggle predegree={predegree} onChange={setPredegree} />

      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
        {t("costs.subtitle")}
      </p>

      {/* Input sliders */}
      <div
        className="rounded-2xl border p-4 space-y-4"
        style={{ background: "var(--bg-surface)", borderColor: "var(--border-light)" }}
      >
        <SliderInput
          label={t("costs.numCourses")}
          value={courses}
          onChange={setCourses}
          min={1}
          max={12}
          suffix={t("costs.courses")}
        />
        <SliderInput
          label={lang === "en" ? "Average credits per course" : "หน่วยกิตเฉลี่ยต่อวิชา"}
          value={creditsPerCourse}
          onChange={setCreditsPerCourse}
          min={0}
          max={9}
          suffix={t("costs.credits")}
        />
        <SliderInput
          label={t("costs.numEtesting")}
          value={etesting}
          onChange={setEtesting}
          min={0}
          max={courses}
          suffix={t("costs.courses")}
        />
        <SliderInput
          label={t("costs.numRetake")}
          value={retake}
          onChange={(v) => { setRetakeTouched(true); setRetake(v); }}
          min={0}
          max={12}
          suffix={t("costs.courses")}
        />
        {pendingRetakes > 0 && (
          <p className="text-xs" style={{ color: "var(--accent-text)" }}>
            {lang === "en"
              ? `Auto-filled from ${pendingRetakes} pending retake exam${pendingRetakes === 1 ? "" : "s"} in your list.`
              : `ดึงจำนวนอัตโนมัติจากรายการสอบซ่อมที่รอสอบ ${pendingRetakes} วิชา`}
          </p>
        )}
      </div>

      {/* Semester breakdown */}
      {data && (
        <>
          <CostBreakdownCard
            data={data}
            courses={courses}
            etesting={etesting}
            retake={retake}
            creditsPerCourse={creditsPerCourse}
          />

          {/* Graduation projection */}
          {data.projection ? <div
            className="rounded-2xl border overflow-hidden"
            style={{ background: "var(--bg-surface)", borderColor: "var(--border-light)" }}
          >
            <div
              className="px-4 py-3 flex items-center gap-2"
              style={{ borderBottom: "1px solid var(--border-light)", background: "var(--bg-surface-hover)" }}
            >
              <Icon name="graduationCap" size={18} style={{ color: "var(--accent-text)" }} />
              <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>
                {t("costs.graduationProjection")}
              </h2>
            </div>
            <div className="px-4 py-3 space-y-2">
              <CostRow label={t("costs.enrollmentFees")} amount={data.projection.enrollment_fees} />
              <CostRow
                label={t("costs.termFeesTotal")}
                sub={`${data.projection.total_terms} ${t("costs.terms")}`}
                amount={data.projection.term_fees_total}
              />
              <div
                className="flex items-center justify-between pt-2 mt-2"
                style={{ borderTop: "1px solid var(--border-light)" }}
              >
                <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                  {t("costs.totalEstimate")}
                </span>
                <span className="text-lg font-bold" style={{ color: "var(--accent-text)" }}>
                  ฿{fmt(data.projection.total_estimate)}
                </span>
              </div>
              <p className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>
                {t("costs.disclaimer")}
              </p>
              {predegree && (
                <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                  {t("costs.predegreeProjectionNote")}
                </p>
              )}
            </div>
          </div> : <div className="rounded-2xl border p-4 text-sm" role="status" style={{ background: "var(--bg-surface)", borderColor: "var(--border-light)", color: "var(--text-secondary)" }}>
            {lang === "th" ? "ยังไม่แสดงค่าใช้จ่ายจนจบการศึกษา เพราะข้อกำหนดหลักสูตรสำหรับปีที่คุณเข้าศึกษายังไม่ได้รับการตรวจสอบ คุณยังเปรียบเทียบค่าใช้จ่ายรายภาคด้านบนได้" : "A graduation cost projection is unavailable until the curriculum for your entry year is verified. You can still compare semester costs above."}
          </div>}
        </>
      )}
    </div>
  );
}

function SliderInput({
  label,
  value,
  onChange,
  min,
  max,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  suffix: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm" style={{ color: "var(--text-secondary)" }}>{label}</span>
        <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          {value} {suffix}
        </span>
      </div>
      <input aria-label={label}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-11 accent-[var(--accent-text)]"
      />
    </div>
  );
}

function CostRow({ label, sub, amount }: { label: string; sub?: string; amount: number }) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <span className="text-sm" style={{ color: "var(--text-primary)" }}>{label}</span>
        {sub && (
          <span className="text-xs ml-1" style={{ color: "var(--text-tertiary)" }}>({sub})</span>
        )}
      </div>
      <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
        ฿{fmt(amount)}
      </span>
    </div>
  );
}
