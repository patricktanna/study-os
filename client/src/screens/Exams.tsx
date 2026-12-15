import { affectsCurrentCourses, usePlanningChanged } from "../planningChanges.ts";
import { useEffect, useState } from "react";
import { useT } from "../i18n.tsx";
import {
  deleteJSON,
  getJSON,
  patchJSON,
  postJSON,
  putJSON,
  type ApiError,
  type EtestingBooking,
  type EtestingBookingsData,
  type EtestingStatus,
  type ExamsData,
  type MyExam,
  type RetakeExam,
  type RetakeOffering,
} from "../api.ts";
import { formatDate, timeRange } from "../format.ts";
import { Card, ErrorBox, InfoTip, Loading } from "../components/ui.tsx";
import { CourseTitle } from "../components/CourseTitle.tsx";
import { RuLink } from "../components/TermPreview.tsx";
import { RU_LINKS } from "../ruLinks.ts";
import TermCoursesPicker, { EditCoursesButton } from "../components/TermCourses.tsx";

const fieldStyle = { backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-primary)" };
const daysUntil = (today: string, date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
const isWeekendIso = (iso: string) => { const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); return d === 0 || d === 6; };

/** Dedicated e-Testing section on the Exams screen, separated from regular finals. */
function EtestingSection({
  etData,
  mine,
  today,
  defaultCampus,
  onChanged,
}: {
  etData: EtestingBookingsData | null;
  mine: Map<string, MyExam>;
  today: string;
  defaultCampus: "central" | "regional";
  onChanged: () => void;
}) {
  const { t, lang } = useT();
  const [formOpen, setFormOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [courseCode, setCourseCode] = useState("");
  const [centre, setCentre] = useState<"central" | "regional">(defaultCampus);
  const [date, setDate] = useState("");
  const [period, setPeriod] = useState<number>(0);
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!etData) return null;
  const eligible = etData.eligible ?? [];
  const bookings = etData.bookings ?? [];
  if (eligible.length === 0 && bookings.length === 0) return null;

  const eligibleMap = new Map(eligible.map((c) => [c.course_code, c]));
  const unbookedEligible = eligible.filter((c) => !bookings.some((b) => b.course_code === c.course_code));
  const days = etData.days[centre] ?? [];
  const periods = date ? (isWeekendIso(date) ? [1, 2, 3, 4] : [1, 2, 3]) : [];
  const dayLabel = (iso: string) => `${t(`fit.dow${new Date(`${iso}T00:00:00Z`).getUTCDay() || 7}`)} ${formatDate(iso, lang)}`;
  const centreLabel = (c: "central" | "regional") => t(c === "central" ? "et.central" : "et.regional");

  const openAdd = () => {
    setEditingCode(null);
    setCourseCode(unbookedEligible[0]?.course_code ?? eligible[0]?.course_code ?? "");
    setCentre(defaultCampus);
    setDate("");
    setPeriod(0);
    setLocation("");
    setErr(null);
    setFormOpen((v) => !v);
  };

  const openEdit = (b: EtestingBooking) => {
    setEditingCode(b.course_code);
    setCourseCode(b.course_code);
    setCentre(b.centre);
    setDate(b.date);
    setPeriod(b.period);
    setLocation(b.location ?? "");
    setErr(null);
    setFormOpen(true);
  };

  const notifyAll = () => {
    window.dispatchEvent(new Event("studyos:reminders-changed"));
    onChanged();
  };

  async function saveBooking(e: React.FormEvent) {
    e.preventDefault();
    const targetCode = (editingCode ?? courseCode).trim().toUpperCase();
    if (!targetCode || !date || !period) return;
    setBusy(true); setErr(null);
    try {
      await putJSON(`/api/etesting/bookings/${targetCode}`, {
        centre,
        date,
        period,
        location: location.trim() || null,
      });
      setFormOpen(false);
      setEditingCode(null);
      notifyAll();
    } catch (e2: unknown) {
      const why = (e2 as ApiError)?.code;
      setErr(why && t(`et.err.${why}`) !== `et.err.${why}` ? t(`et.err.${why}`) : t("exams.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(code: string, status: EtestingStatus) {
    setBusy(true); setErr(null);
    try {
      await patchJSON(`/api/etesting/bookings/${code}`, { status });
      notifyAll();
    } catch {
      setErr(t("exams.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function removeBooking(code: string) {
    setBusy(true); setErr(null);
    try {
      await deleteJSON(`/api/etesting/bookings/${code}`);
      notifyAll();
    } catch {
      setErr(t("exams.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-2 pt-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>{t("et.title")}</h2>
          <InfoTip label={t("et.infoAria")} align="left">
            <p>{t("et.infoBody")}</p>
            <p className="mt-2">
              <RuLink href={RU_LINKS.ETESTING_OFFICE}>{t("link.etInfo")}</RuLink>
            </p>
          </InfoTip>
        </div>
        {eligible.length > 0 && (
          <button
            type="button"
            onClick={openAdd}
            className="rounded-lg border px-3 min-h-10 text-xs font-medium"
            style={{ borderColor: "var(--border)", color: "var(--accent-text)" }}
          >
            {formOpen && !editingCode ? t("et.closeForm") : t("et.addBooking")}
          </button>
        )}
      </div>
      <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
        {bookings.length === 0 ? t("et.eligibleHint", { n: eligible.length }) : t("et.subtitle")}
      </p>

      {err && !formOpen && <p className="text-xs" style={{ color: "var(--danger)" }}>{err}</p>}

      {formOpen && (
        <Card>
          <form onSubmit={saveBooking} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {t("et.course")}
                <select
                  required
                  disabled={!!editingCode}
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10 disabled:opacity-70"
                  style={fieldStyle}
                >
                  <option value="">{t("et.chooseCourse")}</option>
                  {(editingCode ? eligible : (unbookedEligible.length ? unbookedEligible : eligible)).map((c) => (
                    <option key={c.course_code} value={c.course_code}>
                      {c.course_code} — {lang === "en" && c.name_en ? c.name_en : c.name_th}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {t("et.centre")}
                <select
                  value={centre}
                  onChange={(e) => {
                    setCentre(e.target.value as "central" | "regional");
                    setDate("");
                    setPeriod(0);
                  }}
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10"
                  style={fieldStyle}
                >
                  <option value="central">{t("et.central")}</option>
                  <option value="regional">{t("et.regional")}</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {t("et.day")}
                <select
                  required
                  value={date}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setDate(nextDate);
                    if (period === 4 && nextDate && !isWeekendIso(nextDate)) setPeriod(0);
                  }}
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10"
                  style={fieldStyle}
                >
                  <option value="">{t("et.chooseDay")}</option>
                  {days.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
                </select>
              </label>
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {t("et.period")}
                <select
                  required
                  disabled={!date}
                  value={period}
                  onChange={(e) => setPeriod(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10 disabled:opacity-50"
                  style={fieldStyle}
                >
                  <option value={0}>{t("et.choosePeriod")}</option>
                  {periods.map((p) => (
                    <option key={p} value={p}>
                      {p} · {timeRange(etData.periods[String(p)][0], etData.periods[String(p)][1])}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-xs" style={{ color: "var(--text-tertiary)" }}>
              {t("et.location")}
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={120}
                placeholder={etData.centres[centre] ?? t("et.locationPlaceholder")}
                className="mt-1 w-full rounded-lg border px-2.5 text-sm min-h-10"
                style={fieldStyle}
              />
            </label>
            {err && <p role="alert" className="text-xs" style={{ color: "var(--danger)" }}>{err}</p>}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy || !courseCode || !date || !period}
                className="px-4 rounded-lg text-sm font-medium min-h-10 disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)", color: "#fff" }}
              >
                {t("et.save")}
              </button>
              <button
                type="button"
                onClick={() => { setFormOpen(false); setEditingCode(null); setErr(null); }}
                className="px-3 text-sm min-h-10"
                style={{ color: "var(--text-tertiary)" }}
              >
                {t("et.cancel")}
              </button>
            </div>
          </form>
        </Card>
      )}

      {bookings.length > 0 && (
        <ul className="wide-grid space-y-2">
          {bookings.map((b) => {
            const c = eligibleMap.get(b.course_code);
            const m = mine.get(b.course_code);
            const times = etData.periods[String(b.period)];
            const dLeft = daysUntil(today, b.date);
            const defaultVenue = etData.centres[b.centre];
            const venueText = b.location
              ? `${centreLabel(b.centre)} · ${b.location}`
              : (defaultVenue || centreLabel(b.centre));
            const badgeText = b.status === "PASSED"
              ? t("et.statusPassed")
              : b.status === "FAILED"
                ? t("et.statusFailed")
                : `${t("et.statusPending")}${dLeft >= 0 ? ` · ${dLeft === 0 ? t("today.examToday") : t("today.daysLeft", { n: dLeft })}` : ""}`;
            return (
              <Card key={b.course_code}>
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <CourseTitle
                      code={b.course_code}
                      name_th={c?.name_th ?? m?.name_th ?? b.course_code}
                      name_en={c?.name_en ?? m?.name_en ?? null}
                      className="font-medium text-sm"
                      kind="etbooked"
                    />
                    <div className="text-xs mt-0.5" style={{ color: "var(--text-primary)" }}>
                      {dayLabel(b.date)} · {t("et.period")} {b.period} ({times ? timeRange(times[0], times[1]) : ""})
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      {venueText}
                      {c?.has_essay ? ` · ${t("et.essay")}` : ""}
                    </div>
                    {b.status === "PENDING" && m?.final && (
                      <div className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                        {t("et.backup", { date: formatDate(m.final.date, lang) })}
                      </div>
                    )}
                    {b.status === "FAILED" && m?.final && (
                      <div className="text-xs mt-0.5 font-medium" style={{ color: "var(--amber-text)" }}>
                        {t("exams.etFailedBanner")} ({formatDate(m.final.date, lang)})
                      </div>
                    )}
                  </div>
                  <span
                    className="text-xs font-semibold px-2 py-1 rounded-lg whitespace-nowrap"
                    style={{
                      backgroundColor: b.status === "PASSED" ? "var(--success-bg)" : b.status === "FAILED" ? "var(--danger-bg)" : "rgba(217,119,6,0.12)",
                      color: b.status === "PASSED" ? "var(--success)" : b.status === "FAILED" ? "var(--danger)" : "var(--amber-text)",
                    }}
                  >
                    {badgeText}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <button type="button" disabled={busy} onClick={() => openEdit(b)} className="tap-area" style={{ color: "var(--accent-text)" }}>
                    {t("et.edit")}
                  </button>
                  {b.status !== "PASSED" && (
                    <button type="button" disabled={busy} onClick={() => void updateStatus(b.course_code, "PASSED")} className="tap-area font-medium" style={{ color: "var(--success)" }}>
                      {t("et.markPassed")}
                    </button>
                  )}
                  {b.status !== "FAILED" && (
                    <button type="button" disabled={busy} onClick={() => void updateStatus(b.course_code, "FAILED")} className="tap-area" style={{ color: "var(--danger)" }}>
                      {t("et.markFailed")}
                    </button>
                  )}
                  {b.status !== "PENDING" && (
                    <button type="button" disabled={busy} onClick={() => void updateStatus(b.course_code, "PENDING")} className="tap-area" style={{ color: "var(--text-secondary)" }}>
                      {t("et.markPending")}
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={() => void removeBooking(b.course_code)} className="tap-area ml-auto" style={{ color: "var(--text-tertiary)" }}>
                    {t("et.remove")}
                  </button>
                </div>
              </Card>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * Her room and seat for an exam, copied from her exam timetable in e-Service (published about a
 * week before the finals). A quiet link until then; in the last ten days it says where to look.
 */
function SeatLine({ exam, date, today, onSaved }: { exam: MyExam; date: string; today: string; onSaved: (all: MyExam[]) => void }) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(exam.seat ?? "");
  const [failed, setFailed] = useState(false);
  const soon = daysUntil(today, date) <= 10 && daysUntil(today, date) >= 0;
  const save = () => {
    setFailed(false);
    putJSON<{ exams: MyExam[] }>(`/api/my-exams/${exam.course_code}`, { seat: value.trim() || null })
      .then((r) => { onSaved(r.exams); setEditing(false); })
      .catch(() => setFailed(true));
  };
  if (editing) {
    return (
      <div className="mt-2 space-y-1">
        <div className="flex gap-2">
          <input autoFocus aria-label={t("exam.seat")} value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} placeholder={t("exams.seatPlaceholder")}
            className="flex-1 min-w-0 rounded-lg border px-3 text-sm min-h-11" style={fieldStyle} />
          <button onClick={save} className="px-3 rounded-lg text-sm min-h-11" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>{t("et.save")}</button>
          <button onClick={() => { setEditing(false); setValue(exam.seat ?? ""); }} className="px-2 text-sm min-h-11" style={{ color: "var(--text-tertiary)" }}>{t("et.cancel")}</button>
        </div>
        {failed && <p className="text-xs" style={{ color: "var(--danger)" }}>{t("exams.saveFailed")}</p>}
      </div>
    );
  }
  return (
    <div className="mt-1 text-xs flex flex-wrap items-center gap-x-3">
      {exam.seat ? (
        <>
          <span style={{ color: "var(--text-secondary)" }}>{t("exam.seat")}: {exam.seat}</span>
          <button onClick={() => setEditing(true)} className="tap-area" style={{ color: "var(--accent-text)" }}>{t("et.edit")}</button>
        </>
      ) : (
        <>
          <button onClick={() => setEditing(true)} className="tap-area" style={{ color: soon ? "var(--accent-text)" : "var(--text-tertiary)" }}>+ {t("exams.addSeat")}</button>
          {soon && <RuLink href={RU_LINKS.EXAM_TIMETABLE}>{t("link.examTimetable")}</RuLink>}
        </>
      )}
    </div>
  );
}

/** The date of a faculty-arranged exam, as she found it out from the faculty or the lecturer. */
function OwnDate({ exam, onSaved }: { exam: MyExam; onSaved: (all: MyExam[]) => void }) {
  const { t, lang } = useT();
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(exam.own?.date ?? "");
  const [start, setStart] = useState(exam.own?.start ?? "");
  const [end, setEnd] = useState(exam.own?.end ?? "");
  const [failed, setFailed] = useState(false);
  const save = (clear = false) => {
    setFailed(false);
    putJSON<{ exams: MyExam[] }>(`/api/my-exams/${exam.course_code}`, clear ? { exam_date: null } : { exam_date: date || null, start_time: start || null, end_time: end || null })
      .then((r) => { onSaved(r.exams); setEditing(false); })
      .catch(() => setFailed(true));
  };
  if (editing) {
    return (
      <div className="mt-2 space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("exams.ownDate")}
            <input autoFocus type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full rounded-lg border px-2 text-sm min-h-11" style={fieldStyle} />
          </label>
          <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("exams.ownStart")}
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="mt-1 w-full rounded-lg border px-2 text-sm min-h-11" style={fieldStyle} />
          </label>
          <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("exams.ownEnd")}
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="mt-1 w-full rounded-lg border px-2 text-sm min-h-11" style={fieldStyle} />
          </label>
        </div>
        <div className="flex gap-2">
          <button onClick={() => save()} disabled={!date || (!!start && !!end && end <= start)} className="px-3 rounded-lg text-sm min-h-11 disabled:opacity-50" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>{t("et.save")}</button>
          {exam.own && <button onClick={() => save(true)} className="px-3 text-sm min-h-11" style={{ color: "var(--danger)" }}>{t("exams.ownClear")}</button>}
          <button onClick={() => setEditing(false)} className="px-2 text-sm min-h-11" style={{ color: "var(--text-tertiary)" }}>{t("et.cancel")}</button>
        </div>
        {!!start && !!end && end <= start && <p className="text-xs" style={{ color: "var(--danger)" }}>{t("rem.endAfterStart")}</p>}
        {failed && <p className="text-xs" style={{ color: "var(--danger)" }}>{t("exams.saveFailed")}</p>}
      </div>
    );
  }
  return exam.own ? (
    <div className="mt-1 text-xs flex flex-wrap items-center gap-x-3">
      <span style={{ color: "var(--text-primary)" }}>
        {formatDate(exam.own.date, lang)}{exam.own.start && exam.own.end ? ` · ${timeRange(exam.own.start, exam.own.end)}` : ""}
      </span>
      <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("exams.ownLabel")}</span>
      <button onClick={() => setEditing(true)} className="tap-area" style={{ color: "var(--accent-text)" }}>{t("et.edit")}</button>
    </div>
  ) : (
    <button onClick={() => setEditing(true)} className="mt-1 text-sm tap-area" style={{ color: "var(--accent-text)" }}>+ {t("exams.ownAdd")}</button>
  );
}

/** Switch a regular term course directly into the retake-exam tracker (hiding weekly classes). */
function SwitchToRetakeAction({ courseCode, hasPendingRetake, onSwitched }: { courseCode: string; hasPendingRetake: boolean; onSwitched: () => void }) {
  const { t } = useT();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (hasPendingRetake) {
    return <span className="mt-1 inline-block text-xs" style={{ color: "var(--amber-text)" }}>{t("exams.alreadyRetake")}</span>;
  }
  if (!confirming) {
    return (
      <button type="button" onClick={() => { setConfirming(true); setErr(null); }} className="mt-1 text-xs tap-area" style={{ color: "var(--text-tertiary)" }}>
        {t("exams.switchRetake")}
      </button>
    );
  }
  const confirm = async () => {
    setBusy(true); setErr(null);
    try {
      await postJSON("/api/retake-exams", {
        course_code: courseCode,
        original_term_id: "1/69",
        retake_cycle: "ซ่อม 1/69",
        switch_from_regular: true,
      });
      setConfirming(false);
      onSwitched();
    } catch (e: unknown) {
      setErr((e as { error?: string })?.error ?? t("exams.saveFailed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-2 rounded-xl border px-3 py-2 text-xs space-y-1.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-base)" }}>
      <p style={{ color: "var(--text-secondary)" }}>{t("exams.switchRetakeHint", { cycle: "ซ่อม 1/69" })}</p>
      {err && <p style={{ color: "var(--danger)" }}>{err}</p>}
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy} onClick={() => void confirm()} className="px-3 rounded-lg min-h-9 font-semibold disabled:opacity-50" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
          {t("exams.switchRetakeConfirm")}
        </button>
        <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="px-2 min-h-9" style={{ color: "var(--text-tertiary)" }}>
          {t("et.cancel")}
        </button>
      </div>
    </div>
  );
}

/** Dedicated retake-exam tracker (สอบซ่อม), kept separate from regular final exam dates. */
function RetakeExamsSection({ retakes, regularCodes, onChanged }: { retakes: RetakeExam[]; regularCodes: Set<string>; onChanged: () => void }) {
  const { t, lang } = useT();
  const [adding, setAdding] = useState(false);
  const [courseCode, setCourseCode] = useState("");
  const [originalTerm, setOriginalTerm] = useState("1/69");
  const [retakeCycle, setRetakeCycle] = useState("ซ่อม 1/69");
  const [examDate, setExamDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [seat, setSeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editSeat, setEditSeat] = useState("");
  const [gradeInput, setGradeInput] = useState<Record<number, string>>({});
  const [officialHit, setOfficialHit] = useState<RetakeOffering | null>(null);
  const [removeFromRegular, setRemoveFromRegular] = useState(true);
  const normalizedCode = courseCode.trim().toUpperCase();
  const isRegularCourse = regularCodes.has(normalizedCode);

  useEffect(() => {
    const code = courseCode.trim().toUpperCase();
    if (!adding || !/^[A-Z]{2,4}\d{4}$/.test(code)) { setOfficialHit(null); return; }
    let active = true;
    getJSON<{ offering: RetakeOffering | null }>(`/api/retake-offerings?code=${encodeURIComponent(code)}&cycle=${encodeURIComponent(retakeCycle.trim())}`)
      .then((res) => {
        if (!active) return;
        setOfficialHit(res.offering);
        if (res.offering?.exam_date) {
          setExamDate(res.offering.exam_date);
          setStartTime(res.offering.start_time ?? "");
          setEndTime(res.offering.end_time ?? "");
        }
      })
      .catch(() => { if (active) setOfficialHit(null); });
    return () => { active = false; };
  }, [adding, courseCode, retakeCycle]);

  async function addRetake(e: React.FormEvent) {
    e.preventDefault();
    if (!courseCode.trim() || !originalTerm.trim() || !retakeCycle.trim()) return;
    setBusy(true); setErr(null);
    try {
      await postJSON("/api/retake-exams", {
        course_code: normalizedCode,
        original_term_id: originalTerm.trim(),
        retake_cycle: retakeCycle.trim(),
        ...(examDate ? { exam_date: examDate, start_time: startTime || null, end_time: endTime || null } : {}),
        seat: seat.trim() || null,
        ...(isRegularCourse && removeFromRegular ? { switch_from_regular: true } : {}),
      });
      setCourseCode(""); setExamDate(""); setStartTime(""); setEndTime(""); setSeat(""); setOfficialHit(null);
      setAdding(false);
      onChanged();
    } catch (e2: unknown) {
      const msg = (e2 as { error?: string })?.error;
      setErr(msg ?? (lang === "th" ? "บันทึกการสอบซ่อมไม่สำเร็จ" : "Could not save retake exam"));
    } finally { setBusy(false); }
  }

  async function saveEdit(r: RetakeExam) {
    setBusy(true); setErr(null);
    try {
      await patchJSON(`/api/retake-exams/${r.id}`, {
        exam_date: editDate || null,
        start_time: editDate && editStart ? editStart : null,
        end_time: editDate && editEnd ? editEnd : null,
        seat: editSeat.trim() || null,
      });
      setEditingId(null);
      onChanged();
    } catch { setErr(lang === "th" ? "แก้ไขวันสอบซ่อมไม่สำเร็จ" : "Could not update retake exam"); }
    finally { setBusy(false); }
  }

  async function markStatus(r: RetakeExam, status: "PENDING" | "PASSED" | "FAILED") {
    setBusy(true); setErr(null);
    try {
      const grade = status === "PASSED" ? (gradeInput[r.id]?.trim().toUpperCase() || null) : null;
      await patchJSON(`/api/retake-exams/${r.id}`, { status, ...(status === "PASSED" ? { grade } : {}) });
      onChanged();
    } catch { setErr(lang === "th" ? "อัปเดตผลสอบซ่อมไม่สำเร็จ" : "Could not update retake outcome"); }
    finally { setBusy(false); }
  }

  async function remove(id: number) {
    setBusy(true); setErr(null);
    try {
      await deleteJSON(`/api/retake-exams/${id}`);
      onChanged();
    } catch { setErr(lang === "th" ? "ลบรายการสอบซ่อมไม่สำเร็จ" : "Could not delete retake exam"); }
    finally { setBusy(false); }
  }

  const statusLabel = (s: RetakeExam["status"]) =>
    s === "PASSED" ? (lang === "th" ? "ผ่านแล้ว" : "Passed")
      : s === "FAILED" ? (lang === "th" ? "ไม่ผ่าน" : "Not passed")
      : (lang === "th" ? "รอสอบ / รอผล" : "Pending");

  return (
    <section className="space-y-2 pt-2">
      <div data-tour="exams-retake-section" className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
            {lang === "th" ? "สอบซ่อม" : "Retake exams"}
          </h2>
          <InfoTip label={t("exams.retakeInfoAria")} align="left">
            <p>
              {lang === "th"
                ? "ตารางสอบซ่อมแยกจากวันสอบไล่ปกติ ระบบดึงวันสอบซ่อม 1/69 อัตโนมัติจากตาราง สวป. ทั้งส่วนกลางและส่วนภูมิภาค เพื่อแจ้งเตือน นับถอยหลัง วางแผนทบทวน และเช็กเวลาชนโดยไม่แสดงเวลาเรียนในตารางเรียน"
                : "Retake exams follow a separate schedule from regular finals. Official 1/69 Central & Regional retake dates auto-fill from RU's published timetable for countdowns, review planning, clash checks and reminders without showing class times."}
            </p>
            <p className="mt-1.5">
              {lang === "th"
                ? "ช่วงสอบซ่อม 1/69: ส่วนกลาง 21–26 ม.ค. 2570 · ส่วนภูมิภาค 30–31 ม.ค. และ 6–7 ก.พ. 2570 (กด + เพิ่มวิชาสอบซ่อม แล้วพิมพ์รหัสวิชาเพื่อดูวันและคาบสอบของแต่ละวิชาได้ทันที)"
                : "Retake 1/69 window: Central 21–26 Jan 2027 · Regional 30–31 Jan & 6–7 Feb 2027 (tap + Add retake and type a course code to preview its exact date and slot)."}
            </p>
            <p className="mt-1.5">
              {lang === "th"
                ? "สนามสอบ (ส่วนภูมิภาค: สาขาวิทยบริการฯ จังหวัดที่เลือก) อาคาร ห้องสอบ และที่นั่งสอบ จะประกาศใน RU e-Service ประมาณ 1–2 สัปดาห์ก่อนสอบ และนำมาบันทึกไว้ได้ที่ปุ่ม \"แก้วันสอบ/ที่นั่ง\" (แอปนี้ใช้สำหรับวางแผนและแจ้งเตือนเท่านั้น ไม่ได้ยื่นลงทะเบียนสอบซ่อมกับ ม.รามฯ แทน)"
                : "Your exact exam centre (Regional: your chosen provincial campus), building, room, and seat appear in RU e-Service about 1–2 weeks before the exam and can be saved via \"Edit date/seat\" (this app only tracks reminders and does not submit RU registration)."}
            </p>
            <p className="mt-1.5">
              {lang === "th"
                ? "เปิดแจ้งเตือนเด้งบนเครื่องได้ที่ วันนี้ → ต้องทำ → แจ้งเตือนแม้ปิดแอป (หรือซิงก์ปฏิทินได้ที่ ตั้งค่า → ปฏิทิน)"
                : "Turn on device alerts under Today → To-dos → Notify me when the app is closed (or sync your calendar under Settings → Calendars)."}
            </p>
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
              <RuLink href="http://www.regis.ru.ac.th/index.php/schedule/mr30_central">{lang === "th" ? "ตารางสอบซ่อม ม.รามฯ" : "RU retake timetable"}</RuLink>
              <RuLink href={RU_LINKS.E_SERVICE}>{lang === "th" ? "เช็กสนามสอบใน e-Service" : "Check venue in e-Service"}</RuLink>
            </p>
          </InfoTip>
        </div>
        <button type="button" data-tour="exams-add-retake" onClick={() => { setAdding((v) => !v); setErr(null); }}
          className="rounded-lg border px-3 min-h-10 text-xs font-medium"
          style={{ borderColor: "var(--border)", color: "var(--accent-text)" }}>
          {adding ? (lang === "th" ? "ปิดฟอร์ม" : "Close") : (lang === "th" ? "+ เพิ่มวิชาสอบซ่อม" : "+ Add retake")}
        </button>
      </div>
      <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
        {t("exams.retakeSubtitle")}
      </p>

      {err && <p className="text-xs" style={{ color: "var(--danger)" }}>{err}</p>}

      {adding && (
        <Card>
          <form onSubmit={addRetake} className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {lang === "th" ? "รหัสวิชา (เช่น LAW1101)" : "Course code"}
                <input required value={courseCode} onChange={(e) => setCourseCode(e.target.value)} maxLength={16} placeholder="LAW1101"
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10 uppercase" style={fieldStyle} />
              </label>
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {lang === "th" ? "ภาคเรียนเดิม (เช่น 1/69)" : "Original term (e.g. 1/69)"}
                <input required value={originalTerm} onChange={(e) => setOriginalTerm(e.target.value)} maxLength={8} placeholder="1/69"
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
              </label>
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {lang === "th" ? "รอบสอบซ่อม" : "Retake cycle"}
                <input required value={retakeCycle} onChange={(e) => setRetakeCycle(e.target.value)} maxLength={40} placeholder={lang === "th" ? "ซ่อม 1/69" : "Retake 1/69"}
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
              </label>
            </div>
            {officialHit && (
              <p className="text-xs rounded-lg px-2.5 py-1.5" style={{ backgroundColor: "var(--bg-base)", color: officialHit.exam_date ? "var(--success)" : "var(--amber-text)" }}>
                {officialHit.exam_date
                  ? (lang === "th"
                    ? `ดึงวันสอบซ่อมอัตโนมัติ (${officialHit.campus === "regional" ? "ส่วนภูมิภาค" : "ส่วนกลาง"}): ${formatDate(officialHit.exam_date, lang)}${officialHit.exam_slot ? ` คาบ ${officialHit.exam_slot}` : ""}${officialHit.start_time && officialHit.end_time ? ` (${timeRange(officialHit.start_time, officialHit.end_time)})` : ""}`
                    : `Official retake schedule (${officialHit.campus}): ${formatDate(officialHit.exam_date, lang)}${officialHit.exam_slot ? ` Slot ${officialHit.exam_slot}` : ""}`)
                  : (lang === "th"
                    ? `ในตารางสอบซ่อมระบุ "${officialHit.exam_note ?? "คณะจัดสอบเอง"}" — กรอกวันสอบเมื่อคณะประกาศ`
                    : `Official timetable notes "${officialHit.exam_note ?? "Faculty-arranged"}" — enter the date once announced.`)}
              </p>
            )}
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {lang === "th" ? "วันสอบซ่อม (ถ้าประกาศแล้ว)" : "Confirmed date (optional)"}
                <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
              </label>
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {lang === "th" ? "เริ่มสอบ" : "Start"}
                <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
              </label>
              <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {lang === "th" ? "สิ้นสุด" : "End"}
                <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
              </label>
            </div>
            <label className="block text-xs" style={{ color: "var(--text-tertiary)" }}>
              {lang === "th" ? "ห้องและที่นั่งสอบ (ไม่บังคับ)" : "Room & seat (optional)"}
              <input value={seat} onChange={(e) => setSeat(e.target.value)} maxLength={80} placeholder={lang === "th" ? "เช่น VPB 401 แถว 3 เลขที่ 12" : "e.g. VPB 401 seat 12"}
                className="mt-1 w-full rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
            </label>
            {isRegularCourse && (
              <label className="flex items-start gap-2 text-xs pt-1" style={{ color: "var(--text-secondary)" }}>
                <input type="checkbox" checked={removeFromRegular} onChange={(e) => setRemoveFromRegular(e.target.checked)} className="mt-0.5" />
                <span>
                  {lang === "th"
                    ? "นำออกจากตารางเรียนปกติเทอมนี้ด้วย (เปลี่ยนเป็นสอบซ่อมอย่างเดียว)"
                    : "Also remove from regular timetable this term (exam-only retake)"}
                </span>
              </label>
            )}
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="px-4 rounded-lg text-sm min-h-10 disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
                {lang === "th" ? "บันทึกวิชาสอบซ่อม" : "Save retake"}
              </button>
              <button type="button" onClick={() => setAdding(false)} className="px-3 text-sm min-h-10" style={{ color: "var(--text-tertiary)" }}>
                {lang === "th" ? "ยกเลิก" : "Cancel"}
              </button>
            </div>
          </form>
        </Card>
      )}

      {retakes.length > 0 && (
        <ul className="wide-grid space-y-2">
          {retakes.map((r) => (
            <Card key={r.id}>
              <div className="flex justify-between items-start gap-2">
                <div>
                  <CourseTitle code={r.course_code} name_th={r.name_th} name_en={r.name_en} className="font-medium text-sm" kind="exam" />
                  <div className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                    {lang === "th" ? `รอบ ${r.retake_cycle} · วิชาจากภาคเรียน ${r.original_term_id}` : `Cycle ${r.retake_cycle} · from term ${r.original_term_id}`}
                    {r.exam_date ? ` · ${formatDate(r.exam_date, lang)}` : ` · ${lang === "th" ? "ยังไม่ระบุวันสอบ" : "Date not set yet"}`}
                    {r.start_time && r.end_time ? ` ${timeRange(r.start_time, r.end_time)}` : ""}
                  </div>
                  {r.seat && <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "ห้อง/ที่นั่ง" : "Room/seat"}: {r.seat}</div>}
                </div>
                <span className="text-xs font-semibold px-2 py-1 rounded-lg whitespace-nowrap"
                  style={{
                    backgroundColor: r.status === "PASSED" ? "var(--success-bg)" : r.status === "FAILED" ? "var(--danger-bg)" : "var(--bg-base)",
                    color: r.status === "PASSED" ? "var(--success)" : r.status === "FAILED" ? "var(--danger)" : "var(--accent-text)",
                  }}>
                  {statusLabel(r.status)}{r.status === "PASSED" && r.grade ? ` (${r.grade})` : ""}
                  {r.status === "PENDING" && r.daysLeft !== null && r.daysLeft >= 0 ? ` · ${r.daysLeft === 0 ? (lang === "th" ? "วันนี้" : "Today") : (lang === "th" ? `อีก ${r.daysLeft} วัน` : `in ${r.daysLeft}d`)}` : ""}
                </span>
              </div>

              {editingId === r.id ? (
                <div className="mt-2 space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="rounded-lg border px-2 text-xs min-h-9" style={fieldStyle} />
                    <input type="time" value={editStart} onChange={(e) => setEditStart(e.target.value)} className="rounded-lg border px-2 text-xs min-h-9" style={fieldStyle} />
                    <input type="time" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} className="rounded-lg border px-2 text-xs min-h-9" style={fieldStyle} />
                  </div>
                  <input value={editSeat} onChange={(e) => setEditSeat(e.target.value)} maxLength={80} placeholder={lang === "th" ? "สนามสอบ / ห้อง / ที่นั่งสอบ (เช็กใน e-Service)" : "Exam centre / room / seat (from e-Service)"}
                    className="w-full rounded-lg border px-2 text-xs min-h-9" style={fieldStyle} />
                  <div className="flex gap-2">
                    <button type="button" disabled={busy} onClick={() => saveEdit(r)} className="px-3 rounded-lg text-xs min-h-9" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
                      {lang === "th" ? "บันทึก" : "Save"}
                    </button>
                    <button type="button" onClick={() => setEditingId(null)} className="px-2 text-xs min-h-9" style={{ color: "var(--text-tertiary)" }}>
                      {lang === "th" ? "ยกเลิก" : "Cancel"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <button type="button" onClick={() => { setEditingId(r.id); setEditDate(r.exam_date ?? ""); setEditStart(r.start_time ?? ""); setEditEnd(r.end_time ?? ""); setEditSeat(r.seat ?? ""); }}
                    className="tap-area" style={{ color: "var(--accent-text)" }}>
                    {lang === "th" ? "แก้วันสอบ/ที่นั่ง" : "Edit date/seat"}
                  </button>
                  {r.status !== "PASSED" && (
                    <span className="inline-flex items-center gap-1">
                      <input value={gradeInput[r.id] ?? ""} onChange={(e) => setGradeInput((m) => ({ ...m, [r.id]: e.target.value }))}
                        aria-label={lang === "th" ? "เกรด (ถ้ามี)" : "Optional grade"}
                        placeholder={lang === "th" ? "เกรด (ถ้ามี)" : "Grade"} maxLength={4}
                        className="w-24 min-w-[6rem] rounded border px-1.5 py-0.5 text-xs" style={fieldStyle} />
                      <button type="button" disabled={busy} onClick={() => markStatus(r, "PASSED")} className="tap-area font-medium" style={{ color: "var(--success)" }}>
                        {lang === "th" ? "สอบผ่าน" : "Mark passed"}
                      </button>
                    </span>
                  )}
                  {r.status !== "FAILED" && (
                    <button type="button" disabled={busy} onClick={() => markStatus(r, "FAILED")} className="tap-area" style={{ color: "var(--danger)" }}>
                      {lang === "th" ? "ไม่ผ่าน" : "Not passed"}
                    </button>
                  )}
                  {r.status !== "PENDING" && (
                    <button type="button" disabled={busy} onClick={() => markStatus(r, "PENDING")} className="tap-area" style={{ color: "var(--text-secondary)" }}>
                      {lang === "th" ? "ตั้งเป็นรอผล" : "Set pending"}
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={() => remove(r.id)} className="tap-area ml-auto" style={{ color: "var(--text-tertiary)" }}>
                    {lang === "th" ? "ลบ" : "Delete"}
                  </button>
                </div>
              )}
            </Card>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Exams() {
  const { t, lang } = useT();
  const [data, setData] = useState<ExamsData | null>(null);
  const [etData, setEtData] = useState<EtestingBookingsData | null>(null);
  const [error, setError] = useState(false);

  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  usePlanningChanged(change => { if (affectsCurrentCourses(change)) setAttempt(n => n + 1); });

  useEffect(() => {
    setError(false);
    getJSON<ExamsData>("/api/exams").then(setData).catch(() => setError(true));
    getJSON<EtestingBookingsData>("/api/etesting/bookings").then(setEtData).catch(() => setEtData(null));
  }, [attempt]);

  if (error) return <ErrorBox onRetry={() => setAttempt((n) => n + 1)} />;
  if (!data) return <Loading>{t("status.connecting")}</Loading>;
  const mine = new Map((data.mine ?? []).map((m) => [m.course_code, m]));
  const regularCodes = new Set(mine.keys());
  const pendingRetakeCodes = new Set((data.retakes ?? []).filter((r) => r.status === "PENDING").map((r) => r.course_code));
  const unconfirmed = (data.mine ?? []).filter(e => !e.final && !e.facultySet);
  // A saved date can change the clashes: read the page again; a seat only changes the one row.
  const saved = (all: MyExam[], reload = false) => { setData({ ...data, mine: all }); if (reload) setAttempt((n) => n + 1); };

  return (
    <div className="space-y-4">
      <div data-tour="exams-list" className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>{t("exams.title")}</h1>
        {data.chosen !== false && (
          <EditCoursesButton count={mine.size} onClick={() => setEditing(true)} tourTarget={false} compact />
        )}
      </div>

      {data.chosen === false ? (
        <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t("exams.chooseFirst")}</p>
      ) : data.clashes.length === 0 ? (
        <div className="rounded-xl text-sm px-4 py-2" style={{ backgroundColor: "var(--success-bg)", color: "var(--success)" }}>
          {t("exams.noClash")}
        </div>
      ) : (
        <div className="rounded-xl text-sm px-4 py-2 space-y-1" style={{ backgroundColor: "var(--danger-bg)", color: "var(--danger)" }}>
          <div className="font-semibold">{t("exams.clash")}</div>
          {data.clashes.map((c, i) => (
            <div key={i}>
              {t("exams.clashDetail", {
                date: formatDate(c.date, lang),
                courses: c.courses.join(", "),
              })}
            </div>
          ))}
        </div>
      )}

      <EtestingSection
        etData={etData}
        mine={mine}
        today={data.today}
        defaultCampus={data.campus === "regional" ? "regional" : "central"}
        onChanged={() => setAttempt((n) => n + 1)}
      />

      {data.chosen === false || (data.exams.length === 0 && ((data.facultyArranged?.length ?? 0) > 0 || unconfirmed.length > 0)) ? null : data.exams.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t("exams.empty")}</p>
      ) : (
        <section className="space-y-2 pt-1">
          <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>{t("exams.finalsTitle")}</h2>
          <ul className="wide-grid space-y-2">
            {data.exams.map((e, i) => {
              const b = mine.get(e.course_code)?.booking ?? null;
              const etPassed = b?.status === "PASSED";
              const etFailed = b?.status === "FAILED";
              return (
                <Card key={`${e.course_code}-${i}`} className={etPassed ? "opacity-70" : undefined}>
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <CourseTitle
                        code={e.course_code}
                        name_th={e.name_th}
                        name_en={e.name_en}
                        className={`font-medium text-sm${etPassed ? " line-through" : ""}`}
                        kind="exam"
                      />
                      <div className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                        {formatDate(e.date, lang)}
                        {e.slot ? ` · ${t("exams.slot", { slot: e.slot })}` : ""}
                        {e.start && e.end ? ` · ${timeRange(e.start.slice(11, 16), e.end.slice(11, 16))}` : ""}
                      </div>
                    </div>
                    {etPassed ? (
                      <span className="text-xs font-semibold px-2 py-1 rounded-lg whitespace-nowrap" style={{ backgroundColor: "var(--success-bg)", color: "var(--success)" }}>
                        {t("et.statusPassed")}
                      </span>
                    ) : (
                      <span className="text-sm font-semibold whitespace-nowrap" style={{ color: "var(--accent-text)" }}>
                        {e.daysLeft === 0 ? t("today.examToday") : t("today.daysLeft", { n: e.daysLeft })}
                      </span>
                    )}
                  </div>
                  {etPassed && (
                    <p className="text-xs mt-1" style={{ color: "var(--success)" }}>{t("exams.etPassedBanner")}</p>
                  )}
                  {etFailed && (
                    <p className="text-xs mt-1 font-medium" style={{ color: "var(--amber-text)" }}>{t("exams.etFailedBanner")}</p>
                  )}
                  {b && !etPassed && !etFailed && (
                    <p className="text-xs mt-1" style={{ color: "var(--mark-exam)" }}>
                      {t("exams.booked", { date: formatDate(b.date, lang), n: b.period, time: timeRange(b.start, b.end) })}
                      {b.location ? ` · ${b.location}` : ""}
                    </p>
                  )}
                  {!etPassed && mine.get(e.course_code) && <SeatLine exam={mine.get(e.course_code)!} date={e.date} today={data.today} onSaved={(all) => saved(all)} />}
                  {!etPassed && <SwitchToRetakeAction courseCode={e.course_code} hasPendingRetake={pendingRetakeCodes.has(e.course_code)} onSwitched={() => setAttempt((n) => n + 1)} />}
                </Card>
              );
            })}
          </ul>
        </section>
      )}

      {unconfirmed.length > 0 && <section className="space-y-2">
        <h2 className="text-base font-semibold pt-2" style={{ color: "var(--text-primary)" }}>{lang === "th" ? "วันสอบที่ยังต้องยืนยัน" : "Exam dates to confirm"}</h2>
        <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{lang === "th" ? "ประกาศยังไม่ระบุวันสอบ ตรวจสอบกับคณะหรือผู้สอน แล้วบันทึกวันที่ยืนยันแล้วได้ที่นี่" : "The published record has no exam date. Check with the faculty or lecturer and record the confirmed date here."}</p>
        <ul className="wide-grid space-y-2">{unconfirmed.map(e => <Card key={e.course_code}>
          <CourseTitle code={e.course_code} name_th={e.name_th} name_en={e.name_en} className="font-medium text-sm" kind="exam" />
          <OwnDate exam={e} onSaved={all => saved(all, true)} />
          {e.own && <SeatLine exam={e} date={e.own.date} today={data.today} onSaved={all => saved(all)} />}
          <SwitchToRetakeAction courseCode={e.course_code} hasPendingRetake={pendingRetakeCodes.has(e.course_code)} onSwitched={() => setAttempt((n) => n + 1)} />
        </Card>)}</ul>
      </section>}

      {(data.facultyArranged?.length ?? 0) > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-semibold pt-2" style={{ color: "var(--text-primary)" }}>{t("exams.facultyTitle")}</h2>
          <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("exams.facultyHint")}</p>
          <ul className="wide-grid space-y-2">
            {data.facultyArranged!.map((e) => (
              <Card key={e.course_code}>
                <CourseTitle code={e.course_code} name_th={e.name_th} name_en={e.name_en} className="font-medium text-sm" kind="exam" />
                <div className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>{e.note}</div>
                {mine.get(e.course_code) && <OwnDate exam={mine.get(e.course_code)!} onSaved={(all) => saved(all, true)} />}
                {mine.get(e.course_code)?.own && <SeatLine exam={mine.get(e.course_code)!} date={mine.get(e.course_code)!.own!.date} today={data.today} onSaved={(all) => saved(all)} />}
                <SwitchToRetakeAction courseCode={e.course_code} hasPendingRetake={pendingRetakeCodes.has(e.course_code)} onSwitched={() => setAttempt((n) => n + 1)} />
              </Card>
            ))}
          </ul>
        </section>
      )}
      <RetakeExamsSection retakes={data.retakes ?? []} regularCodes={regularCodes} onChanged={() => setAttempt((n) => n + 1)} />
      {editing && (
        <TermCoursesPicker
          onClose={() => {
            setEditing(false);
            setAttempt((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
