import { affectsCurrentCourses, usePlanningChanged } from "../planningChanges.ts";
import { useEffect, useId, useRef, useState } from "react";
import { useT } from "../i18n.tsx";
import Icon from "../components/Icon.tsx";
import {
  getJSON, postJSON, putJSON,
  type PlanSettings, type PlanScope, type CoursePacing, type PlanCourse, type StudyPlanData, type StudyTask, type CourseStatus,
} from "../api.ts";
import { Card, ErrorBox, InfoTip, Loading } from "../components/ui.tsx";
import { ServerFileLink } from "../components/ServerFile.tsx";
import { nativePlatform } from "../native.ts";
import { ChooseCoursesCard } from "../components/TermCourses.tsx";
import { CourseTitle } from "../components/CourseTitle.tsx";
import { formatDate } from "../format.ts";

type View = "setup" | "plan";

export default function StudyPlan() {
  const { t } = useT();
  const [view, setView] = useState<View>("plan");
  const [plan, setPlan] = useState<StudyPlanData | null>(null);
  const [loading, setLoading] = useState(true);

  const [failed, setFailed] = useState(false);
  // `quiet`: refresh what is shown without the loading screen (which would reset the plan view).
  const loadPlan = (quiet = false) => {
    setFailed(false);
    if (!quiet) setLoading(true);
    getJSON<StudyPlanData>("/api/studyplan")
      .then((d) => {
        setPlan(d);
        if (!d.plan) setView("setup");
        else if (!quiet) setView("plan");
      })
      .catch(() => setFailed(true)) // not "no plan yet": the plan could not be read
      .finally(() => setLoading(false));
  };

  useEffect(() => loadPlan(), []);
  usePlanningChanged(change => { if (affectsCurrentCourses(change)) loadPlan(true); });

  if (loading) return <Loading>{t("status.connecting")}</Loading>;
  if (failed) return <ErrorBox onRetry={() => loadPlan()} />;

  return (
    <div className="space-y-4">
      {/* A plan is built from the exams of the courses chosen for the term: ask for those first. */}
      <ChooseCoursesCard onChanged={() => loadPlan()} />
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div className="flex items-center gap-2">
          <h1 data-tour="studyplan-root" className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>{t("sp.title")}</h1>
          <InfoTip label={t("sp.infoAria")} align="left">{t("sp.infoBody")}</InfoTip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {plan?.plan && (
            <button
              data-tour="studyplan-settings-btn"
              // Back to the plan: read it again, since a changed setting can make it out of date.
              onClick={() => (view === "setup" ? loadPlan() : setView("setup"))}
              className="text-sm min-h-11 px-2"
              style={{ color: "var(--accent-text)" }}
            >
              {view === "setup" ? t("sp.viewPlan") : t("sp.settings")}
            </button>
          )}
        </div>
      </div>

      {view === "setup" ? (
        <StudyPlanSetup onGenerated={() => loadPlan()} hasPlan={!!plan?.plan} />
      ) : plan?.plan ? (
        <PlanView data={plan} onRefresh={() => loadPlan(true)} />
      ) : (
        <Card><p className="text-sm text-center py-4" style={{ color: "var(--text-tertiary)" }}>{t("sp.noPlan")}</p></Card>
      )}
    </div>
  );
}

export function shouldShowChaptersHint(
  courses: ReadonlyArray<Pick<PlanCourse, "chapters" | "lecture_count">>,
  hasPlan: boolean,
  dismissed: boolean,
): boolean {
  if (dismissed || courses.length === 0) return false;
  const anyMissing = courses.some((c) => c.chapters.length === 0 && (c.lecture_count ?? 0) === 0);
  const allMissing = courses.every((c) => c.chapters.length === 0 && (c.lecture_count ?? 0) === 0);
  return hasPlan ? allMissing : anyMissing;
}

const MAX_DAYS_OFF = 366;
export const MAX_DAYS_OFF_RANGE = 90;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseISODate(iso: string): Date | null {
  if (!ISO_DATE_RE.test(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) return null;
  return d;
}

/** Current YYYY-MM-DD in Thailand (UTC+7, fixed year-round). */
export function bangkokTodayISO(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Merge, deduplicate, validate, and sort YYYY-MM-DD blocked dates up to `limit`. */
export function mergeBlockedDates(
  existing: readonly string[],
  additions: readonly string[],
  limit = MAX_DAYS_OFF,
): string[] {
  const valid = new Set<string>();
  for (const raw of [...existing, ...additions]) {
    if (parseISODate(raw)) valid.add(raw);
  }
  return [...valid].sort().slice(0, limit);
}

/** Expand an inclusive YYYY-MM-DD range, guarding against reversed order or oversized spans. */
export function expandDateRange(
  startISO: string,
  endISO: string,
  maxDays = MAX_DAYS_OFF_RANGE,
): { dates: string[]; tooLong: boolean; invalidOrder: boolean } {
  const start = parseISODate(startISO);
  const end = parseISODate(endISO);
  if (!start || !end) return { dates: [], tooLong: false, invalidOrder: false };
  if (endISO < startISO) return { dates: [], tooLong: false, invalidOrder: true };
  const totalDays = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (totalDays > maxDays) return { dates: [], tooLong: true, invalidOrder: false };
  const dates: string[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(start.getTime() + i * 86_400_000);
    dates.push(d.toISOString().slice(0, 10));
  }
  return { dates, tooLong: false, invalidOrder: false };
}

/** Shift a "YYYY-MM" string by `delta` months. */
export function shiftMonthISO(month: string, delta: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) + delta;
  return new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 7);
}

/** Return Monday-first grid cells ("YYYY-MM-DD" or null padding) for a "YYYY-MM" month. */
export function monthGridDays(month: string): (string | null)[] {
  const first = parseISODate(`${month}-01`);
  if (!first) return [];
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const leading = (first.getUTCDay() + 6) % 7; // Monday = 0 .. Sunday = 6
  const cells: (string | null)[] = Array(leading).fill(null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(`${month}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function monthHeading(month: string, lang: "th" | "en"): string {
  const d = new Date(`${month}-15T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return month;
  const locale = lang === "th" ? "th-TH-u-ca-buddhist" : "en-GB";
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(d);
}

const WEEKDAY_KEYS = ["cal.mon", "cal.tue", "cal.wed", "cal.thu", "cal.fri", "cal.sat", "cal.sun"] as const;
const DAY_FULL_KEYS = ["sp.dayFull1", "sp.dayFull2", "sp.dayFull3", "sp.dayFull4", "sp.dayFull5", "sp.dayFull6", "sp.dayFull7"] as const;

export type HoursMode = "uniform" | "split" | "per_day";

const HOURS_MODE_OPTIONS: ReadonlyArray<{ value: HoursMode; labelKey: string }> = [
  { value: "uniform", labelKey: "sp.hoursModeUniform" },
  { value: "split", labelKey: "sp.hoursModeSplit" },
  { value: "per_day", labelKey: "sp.hoursModePerDay" },
];

const START_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Build a full Mon–Sun ("1".."7") start-time map seeded from weekday_start and weekend_start. */
export function normalizeDayStarts(
  dayStarts: Readonly<Record<string, string>> | null | undefined,
  weekdayStart = "19:00",
  weekendStart = "09:00",
): Record<string, string> {
  const out: Record<string, string> = {};
  for (let d = 1; d <= 7; d++) {
    const key = String(d);
    const custom = dayStarts?.[key];
    out[key] = custom && START_TIME_RE.test(custom) ? custom : (d >= 6 ? weekendStart : weekdayStart);
  }
  return out;
}

/** Shared Mon–Fri / Sat–Sun or per-weekday (Mon–Sun) start-time selector used in Setup and ICS export. */
export function StartTimesPicker({
  weekdayStart,
  weekendStart,
  dayStarts,
  labelSize = "sm",
  className = "",
  onChangeDefault,
  onChangeDayStarts,
}: {
  weekdayStart: string;
  weekendStart: string;
  dayStarts?: Readonly<Record<string, string>> | null;
  labelSize?: "xs" | "sm";
  className?: string;
  onChangeDefault: (field: "weekday_start" | "weekend_start", val: string) => void;
  onChangeDayStarts: (next: Record<string, string> | null) => void;
}) {
  const { t } = useT();
  const perDayActive = Boolean(dayStarts && Object.keys(dayStarts).length > 0);
  const inputStyle = { borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" };
  const labelClass = labelSize === "xs" ? "text-xs min-w-0" : "text-sm min-w-0";

  return (
    <div className={`space-y-3 ${className}`.trim()}>
      <label className={`flex items-center gap-2.5 cursor-pointer ${labelSize === "xs" ? "text-xs" : "text-sm"}`} style={{ color: "var(--text-secondary)" }}>
        <input
          type="checkbox"
          data-per-day-starts-toggle
          checked={perDayActive}
          onChange={(e) => {
            if (e.target.checked) {
              onChangeDayStarts(normalizeDayStarts(dayStarts, weekdayStart, weekendStart));
            } else {
              onChangeDayStarts(null);
            }
          }}
          className="w-4 h-4 rounded"
        />
        <span>{t("sp.perDayStartToggle")}</span>
      </label>

      {perDayActive ? (
        <div data-per-day-starts-grid className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {DAY_FULL_KEYS.map((dayKey, idx) => {
            const isoDay = idx + 1;
            const key = String(isoDay);
            const fallback = isoDay >= 6 ? weekendStart : weekdayStart;
            const val = dayStarts?.[key] && START_TIME_RE.test(dayStarts[key]) ? dayStarts[key] : fallback;
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
                style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}
              >
                <span className="text-xs font-medium shrink-0" style={{ color: "var(--text-secondary)" }}>
                  {t(dayKey)}
                </span>
                <input
                  type="time"
                  aria-label={`${t(dayKey)} (${t("sp.perDayStartToggle")})`}
                  value={val}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (!START_TIME_RE.test(nextVal)) return;
                    onChangeDayStarts({ ...normalizeDayStarts(dayStarts, weekdayStart, weekendStart), [key]: nextVal });
                  }}
                  className="rounded-lg border px-2.5 py-1 text-sm min-h-10"
                  style={inputStyle}
                />
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass} style={{ color: "var(--text-tertiary)" }}>
            {t("sp.weekdayStart")}
            <input
              type="time"
              value={weekdayStart}
              onChange={(e) => onChangeDefault("weekday_start", e.target.value)}
              className="mt-1 w-full min-w-0 rounded-lg border px-3 py-2 text-sm min-h-11"
              style={inputStyle}
            />
          </label>
          <label className={labelClass} style={{ color: "var(--text-tertiary)" }}>
            {t("sp.weekendStart")}
            <input
              type="time"
              value={weekendStart}
              onChange={(e) => onChangeDefault("weekend_start", e.target.value)}
              className="mt-1 w-full min-w-0 rounded-lg border px-3 py-2 text-sm min-h-11"
              style={inputStyle}
            />
          </label>
        </div>
      )}
    </div>
  );
}

export function DaysOffPicker({
  blockedDates,
  saving = false,
  onSave,
}: {
  blockedDates: readonly string[];
  saving?: boolean;
  onSave: (dates: string[]) => void;
}) {
  const { t, lang } = useT();
  const [dayOff, setDayOff] = useState("");
  const [multiDayOpen, setMultiDayOpen] = useState(false);
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [calMonth, setCalMonth] = useState(() => bangkokTodayISO().slice(0, 7));
  const [multiDayDraft, setMultiDayDraft] = useState<string[]>(() => mergeBlockedDates([], blockedDates));

  useEffect(() => {
    setMultiDayDraft(mergeBlockedDates([], blockedDates));
  }, [blockedDates]);

  const inputStyle = { borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" };
  const normalizedBlocked = mergeBlockedDates([], blockedDates);
  const rangeInfo = expandDateRange(rangeStart, rangeEnd);
  const multiDayDraftSet = new Set(multiDayDraft);
  const multiDayDirty =
    multiDayDraft.length !== normalizedBlocked.length ||
    multiDayDraft.some((d, i) => d !== normalizedBlocked[i]);

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t("sp.daysOff")}</p>
        <button
          type="button"
          data-multi-day-off-toggle
          aria-expanded={multiDayOpen}
          onClick={() => {
            if (!multiDayOpen) setMultiDayDraft(normalizedBlocked);
            setMultiDayOpen((v) => !v);
          }}
          className="text-xs font-medium min-h-9 px-2 rounded-lg transition-colors"
          style={{
            color: "var(--accent-text)",
            backgroundColor: multiDayOpen ? "var(--accent-light)" : "transparent",
          }}
        >
          {multiDayOpen ? t("sp.multiDayHide") : t("sp.multiDayToggle")}
        </button>
      </div>
      <div className="flex gap-2 mt-1">
        <input
          type="date"
          aria-label={t("sp.daysOff")}
          value={dayOff}
          onChange={(e) => setDayOff(e.target.value)}
          className="flex-1 min-w-0 rounded-lg border px-3 py-2 text-sm min-h-11"
          style={inputStyle}
        />
        <button
          type="button"
          onClick={() => {
            if (dayOff) {
              const next = mergeBlockedDates(normalizedBlocked, [dayOff]);
              if (next.length !== normalizedBlocked.length) onSave(next);
            }
            setDayOff("");
          }}
          disabled={!dayOff}
          className="px-4 rounded-lg text-sm min-h-11 disabled:opacity-50"
          style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-primary)" }}
        >
          {t("sp.addDayOff")}
        </button>
      </div>

      {multiDayOpen && (
        <div
          data-multi-day-off-panel
          className="mt-2.5 rounded-xl border p-3 space-y-3"
          style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}
        >
          {/* Batch-add a contiguous date range */}
          <div className="space-y-2">
            <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("sp.rangeTitle")}</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs min-w-0" style={{ color: "var(--text-tertiary)" }}>
                {t("sp.rangeStart")}
                <input
                  type="date"
                  aria-label={t("sp.rangeStart")}
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="mt-1 w-full min-w-0 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm min-h-10"
                  style={inputStyle}
                />
              </label>
              <label className="text-xs min-w-0" style={{ color: "var(--text-tertiary)" }}>
                {t("sp.rangeEnd")}
                <input
                  type="date"
                  aria-label={t("sp.rangeEnd")}
                  value={rangeEnd}
                  min={rangeStart || undefined}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="mt-1 w-full min-w-0 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm min-h-10"
                  style={inputStyle}
                />
              </label>
            </div>
            {rangeInfo.invalidOrder && (
              <p className="text-xs" style={{ color: "var(--danger)" }}>{t("sp.rangeInvalidOrder")}</p>
            )}
            {rangeInfo.tooLong && (
              <p className="text-xs" style={{ color: "var(--danger)" }}>{t("sp.rangeTooLong", { max: MAX_DAYS_OFF_RANGE })}</p>
            )}
            <button
              type="button"
              disabled={saving || rangeInfo.dates.length === 0}
              onClick={() => {
                onSave(mergeBlockedDates(normalizedBlocked, rangeInfo.dates));
                setRangeStart("");
                setRangeEnd("");
              }}
              className="w-full rounded-lg px-3 min-h-10 text-xs sm:text-sm font-medium disabled:opacity-50"
              style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
            >
              {rangeInfo.dates.length === 0
                ? t("sp.addRange")
                : rangeInfo.dates.length === 1
                  ? t("sp.addRangeOne")
                  : t("sp.addRangeCount", { count: rangeInfo.dates.length })}
            </button>
          </div>

          {/* Interactive multi-day month calendar */}
          <div className="pt-2.5 border-t space-y-2" style={{ borderColor: "var(--border-light)" }}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("sp.multiPickTitle")}</p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={t("fit.prevMonth")}
                  onClick={() => setCalMonth((m) => shiftMonthISO(m, -1))}
                  className="min-h-9 min-w-9 rounded-lg flex items-center justify-center border"
                  style={{ borderColor: "var(--border)", color: "var(--text-primary)", backgroundColor: "var(--bg-surface)" }}
                >
                  <Icon name="chevronLeft" size={14} />
                </button>
                <span className="text-xs font-semibold px-1.5 min-w-24 text-center" style={{ color: "var(--text-primary)" }}>
                  {monthHeading(calMonth, lang)}
                </span>
                <button
                  type="button"
                  aria-label={t("fit.nextMonth")}
                  onClick={() => setCalMonth((m) => shiftMonthISO(m, 1))}
                  className="min-h-9 min-w-9 rounded-lg flex items-center justify-center border"
                  style={{ borderColor: "var(--border)", color: "var(--text-primary)", backgroundColor: "var(--bg-surface)" }}
                >
                  <Icon name="chevronRight" size={14} />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_KEYS.map((k) => (
                <span key={k} className="text-[11px] font-medium py-0.5" style={{ color: "var(--text-tertiary)" }}>
                  {t(k)}
                </span>
              ))}
              {monthGridDays(calMonth).map((iso, i) => {
                if (!iso) return <span key={`pad-${i}`} className="h-9" />;
                const selected = multiDayDraftSet.has(iso);
                return (
                  <button
                    key={iso}
                    type="button"
                    aria-pressed={selected}
                    aria-label={formatDate(iso, lang)}
                    onClick={() =>
                      setMultiDayDraft((prev) =>
                        prev.includes(iso) ? prev.filter((x) => x !== iso) : mergeBlockedDates(prev, [iso]),
                      )
                    }
                    className="h-9 rounded-lg text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: selected ? "var(--accent)" : "var(--bg-surface)",
                      color: selected ? "#fff" : "var(--text-primary)",
                      border: `1px solid ${selected ? "var(--accent)" : "var(--border-light)"}`,
                    }}
                  >
                    {Number(iso.slice(8))}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {multiDayDraft.length === 1
                  ? t("sp.multiPickSelectedOne")
                  : t("sp.multiPickSelected", { count: multiDayDraft.length })}
              </span>
              <button
                type="button"
                disabled={saving || !multiDayDirty}
                onClick={() => onSave(multiDayDraft)}
                className="rounded-lg px-3.5 min-h-10 text-xs sm:text-sm font-semibold disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)", color: "#fff" }}
              >
                {t("sp.multiPickSave")}
              </button>
            </div>
          </div>
        </div>
      )}

      {normalizedBlocked.length > 0 && (
        <ul className="flex flex-wrap gap-2 mt-2">
          {normalizedBlocked.map((d) => (
            <li
              key={d}
              className="inline-flex items-center gap-1 rounded-full pl-3 text-sm"
              style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-secondary)" }}
            >
              {formatDate(d, lang)}
              <button
                type="button"
                onClick={() => onSave(normalizedBlocked.filter((x) => x !== d))}
                className="tap-area px-2"
                aria-label={t("sp.removeDayOff", { date: formatDate(d, lang) })}
              >
                <Icon name="x" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function WorkdayHoursLabel({ htmlFor }: { htmlFor?: string }) {
  const { t } = useT();
  return (
    <div className="flex items-center gap-1.5">
      <label htmlFor={htmlFor} className="text-sm" style={{ color: "var(--text-tertiary)" }}>
        {t("sp.workdayHours")}
      </label>
      <InfoTip label={t("sp.workdayInfoAria")} align="left">
        {t("sp.workdayInfoBody")}
      </InfoTip>
    </div>
  );
}

/** Concise caption + InfoTip clarifying that weekday/weekend start times apply to .ics export only. */
export function StudyStartTimesHint() {
  const { t } = useT();
  return (
    <div className="col-span-2 flex items-center justify-between gap-2 -mt-1">
      <span className="text-xs leading-snug" style={{ color: "var(--text-tertiary)" }}>
        {t("sp.startTimeHint")}
      </span>
      <InfoTip label={t("sp.startTimeInfoAria")}>
        {t("sp.startTimeInfoBody")}
      </InfoTip>
    </div>
  );
}

export function LectureTapesLabel({ htmlFor, showInfoTip = false }: { htmlFor?: string; showInfoTip?: boolean }) {
  const { t } = useT();
  return (
    <div className="flex-1 min-w-36 flex items-center gap-1.5">
      <label htmlFor={htmlFor} className="flex items-center gap-1.5">
        <Icon name="watch" size={14} style={{ color: "var(--accent-text)" }} />
        <span>{t("sp.lectureTapesLabel")}</span>
      </label>
      {showInfoTip && (
        <InfoTip label={t("sp.lectureTapesInfoAria")} align="left">
          {t("sp.lectureTapesInfoBody")}
        </InfoTip>
      )}
    </div>
  );
}

export function CoursesChaptersHeading({
  showHint = false,
  onDismissHint,
}: { showHint?: boolean; onDismissHint?: () => void } = {}) {
  const { t } = useT();
  return (
    <div className="mb-3 space-y-1.5">
      <div className="flex items-center gap-2">
        <h3 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("sp.coursesChapters")}</h3>
        <InfoTip label={t("sp.chaptersInfoAria")} align="left">{t("sp.chaptersInfoBody")}</InfoTip>
      </div>
      {showHint && (
        <div
          className="rounded-xl px-3 py-2 text-xs flex items-start justify-between gap-2"
          style={{ backgroundColor: "var(--bg-accent)", color: "var(--text-secondary)" }}
        >
          <span>{t("sp.chaptersInlineHint")}</span>
          {onDismissHint && (
            <button
              type="button"
              onClick={onDismissHint}
              aria-label={t("tc.dismissHint")}
              className="shrink-0 opacity-70 hover:opacity-100"
            >
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Number input with always-visible crisp up/down increment arrows (works consistently on desktop & mobile). */
function StepperInput({
  id,
  ariaLabel,
  value,
  placeholder,
  min,
  max,
  step = 1,
  onChange,
  onStep,
  onBlur,
  className = "w-24",
}: {
  id?: string;
  ariaLabel?: string;
  value: string;
  placeholder?: string;
  min: number;
  max: number;
  step?: number;
  onChange: (raw: string) => void;
  onStep: (next: number) => void;
  onBlur?: () => void;
  className?: string;
}) {
  const currentNum = Number(value);
  const bump = (delta: number) => {
    const base = value.trim() === "" || !Number.isFinite(currentNum) ? Math.max(0, min) : currentNum;
    const next = Math.round(Math.min(max, Math.max(min, base + delta)) * 100) / 100;
    onStep(next);
  };
  return (
    <div
      className={`${className} inline-flex items-stretch rounded-lg border overflow-hidden min-h-10`}
      style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
    >
      <input
        id={id}
        aria-label={ariaLabel}
        type="number"
        min={min}
        max={max}
        step={step}
        inputMode={step < 1 ? "decimal" : "numeric"}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        className="w-full min-w-0 bg-transparent px-2 py-1 text-right text-sm focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        style={{ color: "var(--text-primary)" }}
      />
      <div className="flex flex-col border-l shrink-0 w-7" style={{ borderColor: "var(--border)" }}>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Increase"
          onClick={() => bump(step)}
          className="flex-1 flex items-center justify-center border-b hover:opacity-80 active:opacity-60"
          style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)", color: "var(--text-secondary)" }}
        >
          <Icon name="chevronUp" size={12} />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Decrease"
          onClick={() => bump(-step)}
          className="flex-1 flex items-center justify-center hover:opacity-80 active:opacity-60"
          style={{ backgroundColor: "var(--bg-base)", color: "var(--text-secondary)" }}
        >
          <Icon name="chevronDown" size={12} />
        </button>
      </div>
    </div>
  );
}

export type StudyPaceEstimate = {
  status: "empty" | "on_track" | "tight" | "over";
  totalChapters: number;
  totalLectures: number;
  chaptersPerWeek: number;
  lecturesPerWeek: number;
  avgHoursPerStudyDay: number;
  usagePct: number;
  finishDaysBeforeLastExam: number;
  shortHours: number;
  extraHoursPerDay: number;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Estimate live weekly study pace, daily load, and pre-exam readiness from the student's
 * chosen study days, hours/day, chapters, and recorded lectures (reserving a 20% buffer
 * plus the final 7 days before each exam for review & practice exams — matching the server).
 */
export function estimateStudyPace(
  courses: ReadonlyArray<Pick<PlanCourse, "course_code" | "exam_date" | "chapters" | "lecture_count">>,
  opts: {
    todayISO: string;
    studyDays: readonly number[];
    weekdayHours: number;
    weekendHours: number;
    splitWeekend: boolean;
    dayHours?: Readonly<Record<string, number>> | null;
    blockedDates?: readonly string[];
    readingSpeed: number;
    lectureMinutes: number;
    pendingChapters?: Record<string, string>;
    pendingLectures?: Record<string, string>;
  },
): StudyPaceEstimate {
  const empty: StudyPaceEstimate = {
    status: "empty",
    totalChapters: 0,
    totalLectures: 0,
    chaptersPerWeek: 0,
    lecturesPerWeek: 0,
    avgHoursPerStudyDay: 0,
    usagePct: 0,
    finishDaysBeforeLastExam: 0,
    shortHours: 0,
    extraHoursPerDay: 0,
  };
  const today = parseISODate(opts.todayISO);
  if (!today || courses.length === 0) return empty;

  const speed = Math.max(1, opts.readingSpeed || 10);
  const lecMin = Math.max(15, opts.lectureMinutes || 60);
  const defaultChapterMins = Math.ceil((20 / speed) * 60) + 20;

  const upcoming = courses
    .filter((c) => c.exam_date > opts.todayISO)
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date));
  if (upcoming.length === 0) return empty;

  let totalChapters = 0;
  let totalLectures = 0;
  let totalWorkMins = 0;
  const workByCourse: Array<{ examMs: number; deadlineMs: number; mins: number }> = [];

  for (const c of upcoming) {
    const exam = parseISODate(c.exam_date);
    if (!exam) continue;
    const lecDraft = opts.pendingLectures?.[c.course_code];
    const lecCount = lecDraft !== undefined
      ? Math.min(80, Math.max(0, Math.round(Number(lecDraft) || 0)))
      : (c.lecture_count ?? 0);
    let chCount = c.chapters.length;
    let chMins = 0;
    if (chCount > 0) {
      for (const ch of c.chapters) {
        chMins += Math.ceil((Math.max(1, ch.page_count || 20) / speed) * 60) + 20;
      }
    } else {
      const pendingRaw = opts.pendingChapters?.[c.course_code];
      const pending = pendingRaw ? Math.min(40, Math.max(0, Math.round(Number(pendingRaw) || 0))) : 0;
      chCount = pending;
      chMins = pending * defaultChapterMins;
    }
    const mins = lecCount * lecMin + chMins;
    totalChapters += chCount;
    totalLectures += lecCount;
    totalWorkMins += mins;
    workByCourse.push({
      examMs: exam.getTime(),
      deadlineMs: exam.getTime() - 8 * 86_400_000,
      mins,
    });
  }

  if (totalWorkMins <= 0) return empty;

  const daySet = new Set(opts.studyDays);
  const blockedSet = new Set(opts.blockedDates ?? []);
  const wdH = Math.max(0, opts.weekdayHours);
  const weH = opts.splitWeekend ? Math.max(0, opts.weekendHours) : wdH;
  const latestExamMs = workByCourse[workByCourse.length - 1].examMs;
  const lastStudyMs = latestExamMs - 8 * 86_400_000;
  const startMs = today.getTime() + 86_400_000;

  const slots: Array<{ ms: number; budgetMins: number }> = [];
  let totalBudgetMins = 0;
  if (lastStudyMs >= startMs && daySet.size > 0) {
    for (let ms = startMs; ms <= lastStudyMs; ms += 86_400_000) {
      const d = new Date(ms);
      const iso = d.toISOString().slice(0, 10);
      if (blockedSet.has(iso)) continue;
      const utcDay = d.getUTCDay();
      const isoDay = utcDay === 0 ? 7 : utcDay;
      if (!daySet.has(isoDay)) continue;
      const custom = opts.dayHours?.[String(isoDay)];
      const hrs = typeof custom === "number" && Number.isFinite(custom) && custom >= 0
        ? Math.min(16, custom)
        : (isoDay >= 6 ? weH : wdH);
      const budgetMins = Math.floor(hrs * 60 * 0.8);
      if (budgetMins <= 0) continue;
      slots.push({ ms, budgetMins });
      totalBudgetMins += budgetMins;
    }
  }

  const weeksWindow = Math.max(1, (Math.max(startMs, lastStudyMs) - today.getTime()) / (7 * 86_400_000));
  const chaptersPerWeek = totalChapters > 0 ? Math.max(0.1, round1(totalChapters / weeksWindow)) : 0;
  const lecturesPerWeek = totalLectures > 0 ? Math.max(0.1, round1(totalLectures / weeksWindow)) : 0;

  // Check cumulative feasibility against each exam's pre-review deadline
  let cumWork = 0;
  let worstShortfall = 0;
  let worstSlotCount = Math.max(1, slots.length);
  for (const cw of workByCourse) {
    cumWork += cw.mins;
    let avail = 0;
    let count = 0;
    for (const s of slots) {
      if (s.ms > cw.deadlineMs) break;
      avail += s.budgetMins;
      count += 1;
    }
    if (cumWork - avail > worstShortfall) {
      worstShortfall = cumWork - avail;
      worstSlotCount = Math.max(1, count);
    }
  }
  if (totalWorkMins - totalBudgetMins > worstShortfall) {
    worstShortfall = totalWorkMins - totalBudgetMins;
    worstSlotCount = Math.max(1, slots.length);
  }

  const avgHoursPerStudyDay = slots.length > 0
    ? Math.max(0.1, round1(totalWorkMins / slots.length / 60))
    : round1(totalWorkMins / 60);
  const usagePct = totalBudgetMins > 0 ? Math.round((totalWorkMins / totalBudgetMins) * 100) : 100;

  if (worstShortfall > 0 || slots.length === 0) {
    const shortHours = Math.max(0.5, Math.ceil((worstShortfall / 60) * 2) / 2);
    const extraHoursPerDay = Math.max(0.5, Math.ceil((worstShortfall / worstSlotCount / (60 * 0.8)) * 2) / 2);
    return {
      status: "over",
      totalChapters,
      totalLectures,
      chaptersPerWeek,
      lecturesPerWeek,
      avgHoursPerStudyDay,
      usagePct,
      finishDaysBeforeLastExam: 0,
      shortHours,
      extraHoursPerDay,
    };
  }

  // Find when all work completes at the student's chosen daily budget
  let acc = 0;
  let finishMs = lastStudyMs;
  for (const s of slots) {
    acc += s.budgetMins;
    if (acc >= totalWorkMins) {
      finishMs = s.ms;
      break;
    }
  }
  const finishDaysBeforeLastExam = Math.max(7, Math.round((latestExamMs - finishMs) / 86_400_000));
  const status = usagePct > 85 ? "tight" : "on_track";

  return {
    status,
    totalChapters,
    totalLectures,
    chaptersPerWeek,
    lecturesPerWeek,
    avgHoursPerStudyDay,
    usagePct,
    finishDaysBeforeLastExam,
    shortHours: 0,
    extraHoursPerDay: 0,
  };
}

const PLAN_SCOPE_OPTIONS: ReadonlyArray<{ value: PlanScope; labelKey: string }> = [
  { value: "all", labelKey: "sp.scopeAll" },
  { value: "retake", labelKey: "sp.scopeRetake" },
  { value: "regular", labelKey: "sp.scopeRegular" },
];

export function PlanScopeSwitcher({
  value,
  disabled = false,
  onChange,
}: {
  value: PlanScope;
  disabled?: boolean;
  onChange: (scope: PlanScope) => void;
}) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2" data-plan-scope-switcher>
      <span className="text-xs font-medium" style={{ color: "var(--text-tertiary)" }}>
        {t("sp.scopeLabel")}
      </span>
      <div
        role="radiogroup"
        aria-label={t("sp.scopeLabel")}
        className="inline-flex flex-wrap rounded-xl border p-0.5 gap-0.5"
        style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-base)" }}
      >
        {PLAN_SCOPE_OPTIONS.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(opt.value)}
              className="rounded-lg px-2.5 min-h-9 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50"
              style={
                active
                  ? { backgroundColor: "var(--accent)", color: "#fff" }
                  : { color: "var(--text-secondary)" }
              }
            >
              {t(opt.labelKey)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const COURSE_PACING_OPTIONS: ReadonlyArray<{ value: CoursePacing; labelKey: string }> = [
  { value: "mix", labelKey: "sp.pacingMix" },
  { value: "block", labelKey: "sp.pacingBlock" },
  { value: "sequential", labelKey: "sp.pacingSequential" },
];

export function sortCoursesByPriority<T extends { course_code: string }>(
  courses: readonly T[],
  courseOrder: readonly string[] = [],
): T[] {
  if (courseOrder.length === 0) return [...courses];
  const rank = new Map(courseOrder.map((code, idx) => [code, idx]));
  return [...courses].sort((a, b) => {
    const ra = rank.get(a.course_code);
    const rb = rank.get(b.course_code);
    if (ra != null && rb != null) return ra - rb;
    if (ra != null) return -1;
    if (rb != null) return 1;
    return 0;
  });
}

export function CoursePacingPicker({
  pacing,
  blockDays,
  courseOrder,
  courses,
  disabled = false,
  onChangePacing,
  onChangeBlockDays,
  onChangeOrder,
}: {
  pacing: CoursePacing;
  blockDays: number;
  courseOrder: readonly string[];
  courses: ReadonlyArray<Pick<PlanCourse, "course_code" | "name_th" | "name_en">>;
  disabled?: boolean;
  onChangePacing: (next: CoursePacing) => void;
  onChangeBlockDays: (days: number) => void;
  onChangeOrder: (codes: string[]) => void;
}) {
  const { t, lang } = useT();
  const ordered = sortCoursesByPriority(courses, courseOrder);
  const moveCourse = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= ordered.length) return;
    const codes = ordered.map((c) => c.course_code);
    [codes[idx], codes[target]] = [codes[target], codes[idx]];
    onChangeOrder(codes);
  };

  return (
    <div className="space-y-2.5" data-course-pacing-picker>
      <div className="flex items-center gap-1.5">
        <span className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t("sp.coursePacingLabel")}</span>
        <InfoTip label={t("sp.coursePacingInfoAria")} align="left">{t("sp.coursePacingInfoBody")}</InfoTip>
      </div>
      <div
        role="radiogroup"
        aria-label={t("sp.coursePacingLabel")}
        className="grid grid-cols-3 rounded-xl border p-0.5 gap-0.5"
        style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-base)" }}
      >
        {COURSE_PACING_OPTIONS.map((opt) => {
          const active = pacing === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChangePacing(opt.value)}
              className="rounded-lg px-2 min-h-10 text-xs font-medium transition-colors disabled:opacity-50"
              style={
                active
                  ? { backgroundColor: "var(--accent)", color: "#fff" }
                  : { color: "var(--text-secondary)" }
              }
            >
              {t(opt.labelKey)}
            </button>
          );
        })}
      </div>

      {pacing === "block" && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>{t("sp.blockDaysLabel")}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {[2, 3, 5].map((preset) => {
              const active = blockDays === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => onChangeBlockDays(preset)}
                  className="rounded-lg border px-2.5 min-h-10 text-xs font-medium transition-colors disabled:opacity-50"
                  style={
                    active
                      ? { backgroundColor: "var(--accent)", borderColor: "var(--accent)", color: "#fff" }
                      : { backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-secondary)" }
                  }
                >
                  {t("sp.blockDaysPreset", { n: preset })}
                </button>
              );
            })}
            <StepperInput
              ariaLabel={t("sp.blockDaysLabel")}
              value={String(blockDays)}
              min={1}
              max={14}
              step={1}
              onChange={(raw) => {
                const n = Number(raw);
                if (Number.isInteger(n) && n >= 1 && n <= 14) onChangeBlockDays(n);
              }}
              onStep={(next) => onChangeBlockDays(Math.min(14, Math.max(1, Math.round(next))))}
              className="w-20"
            />
          </div>
        </div>
      )}

      {pacing !== "mix" && ordered.length > 1 && (
        <div
          className="rounded-xl border px-3 py-2.5 space-y-2"
          style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>{t("sp.courseOrderLabel")}</p>
              <p className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>{t("sp.courseOrderHint")}</p>
            </div>
            {courseOrder.length > 0 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChangeOrder([])}
                className="text-[11px] font-medium underline py-1 disabled:opacity-50"
                style={{ color: "var(--accent-text)" }}
              >
                {t("sp.courseOrderReset")}
              </button>
            )}
          </div>
          <ol className="space-y-1">
            {ordered.map((c, idx) => {
              const title = lang === "en" && c.name_en ? c.name_en : c.name_th;
              return (
                <li
                  key={c.course_code}
                  className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                  style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-surface)" }}
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="font-semibold tabular-nums shrink-0" style={{ color: "var(--accent-text)" }}>
                      {idx + 1}.
                    </span>
                    <span className="font-medium shrink-0" style={{ color: "var(--text-primary)" }}>{c.course_code}</span>
                    {title && (
                      <span className="truncate" style={{ color: "var(--text-tertiary)" }}>— {title}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={disabled || idx === 0}
                      aria-label={t("sp.moveCourseUp", { code: c.course_code })}
                      onClick={() => moveCourse(idx, -1)}
                      className="rounded border min-h-8 min-w-8 flex items-center justify-center disabled:opacity-35"
                      style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
                    >
                      <Icon name="chevronUp" size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || idx === ordered.length - 1}
                      aria-label={t("sp.moveCourseDown", { code: c.course_code })}
                      onClick={() => moveCourse(idx, 1)}
                      className="rounded border min-h-8 min-w-8 flex items-center justify-center disabled:opacity-35"
                      style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
                    >
                      <Icon name="chevronDown" size={14} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}

export function StudyPlanSetup({ onGenerated, hasPlan }: { onGenerated: () => void; hasPlan: boolean }) {
  const { t, lang } = useT();
  const workdayId = useId();
  const [saveFailed, setSaveFailed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [chapterCounts, setChapterCounts] = useState<Record<string, string>>({});
  const [editingChaptersOf, setEditingChaptersOf] = useState<string | null>(null);
  const [chapterEditDraft, setChapterEditDraft] = useState("");
  const [chapterBusyCode, setChapterBusyCode] = useState<string | null>(null);
  const [lectureDrafts, setLectureDrafts] = useState<Record<string, string>>({});
  const pendingLectureSaves = useRef<Set<Promise<void>>>(new Set());
  const loadCourses = () => getJSON<{ courses: PlanCourse[] }>("/api/studyplan/courses").then((c) => setCourses(c.courses ?? []));
  const [settings, setSettings] = useState<PlanSettings | null>(null);
  const [courses, setCourses] = useState<PlanCourse[]>([]);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<{ taskCount: number; feasibility: string; warnings: string[] } | null>(null);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [chaptersHintDismissed, setChaptersHintDismissed] = useState(false);
  const [hoursMode, setHoursMode] = useState<HoursMode>("uniform");
  const [dayHoursDrafts, setDayHoursDrafts] = useState<Record<string, string>>({});
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  usePlanningChanged(change => { if (affectsCurrentCourses(change)) void loadCourses().catch(() => {}); });

  const loadSetup = () => {
    setLoadFailed(false);
    Promise.all([
      getJSON<PlanSettings>("/api/studyplan/settings"),
      getJSON<{ courses: PlanCourse[] }>("/api/studyplan/courses"),
    ]).then(([s, c]) => {
      setSettings(s);
      setCourses(c.courses ?? []);
      setDayHoursDrafts({});
      // Keep per-day or Mon–Fri / Sat–Sun inputs visible if the user already has a customized or active split plan
      const hasPerDayHours = Boolean(s.day_hours && Object.keys(s.day_hours).length > 0);
      const shouldSplit = !hasPerDayHours && Boolean(
        s.has_custom_split ||
        (hasPlan && s.weekday_hours !== s.weekend_hours && s.weekday_hours > 0 && s.weekend_hours > 0),
      );
      setHoursMode(hasPerDayHours ? "per_day" : shouldSplit ? "split" : "uniform");
    }).catch(() => {
      setLoadFailed(true);
    });
  };

  useEffect(() => {
    loadSetup();
  }, []);

  if (loadFailed && !settings) return <ErrorBox onRetry={loadSetup} />;
  if (!settings) return <Loading>{t("status.connecting")}</Loading>;

  const saveDaysOff = (dates: string[]) => {
    const was = settings.blocked_dates;
    setSettings({ ...settings, blocked_dates: dates });
    setSaving(true);
    setSaveFailed(false);
    putJSON("/api/studyplan/settings", { blocked_dates: dates })
      .catch(() => { setSettings((s) => (s ? { ...s, blocked_dates: was } : s)); setSaveFailed(true); })
      .finally(() => setSaving(false));
  };
  /** No document uploaded for a course: student optionally says how many chapters. */
  const addChapters = async (code: string, explicitCount?: number) => {
    const raw = explicitCount ?? Number(chapterCounts[code] || 0);
    const n = Math.min(40, Math.max(1, Math.round(raw || 0)));
    if (!n) return;
    setSaveFailed(false);
    try {
      await postJSON("/api/chapters", { course_code: code, chapters: Array.from({ length: n }, (_, i) => ({ name: t("sp.chapterN", { n: i + 1 }) })) });
      setChapterCounts((prev) => ({ ...prev, [code]: "" }));
      await loadCourses();
    } catch { setSaveFailed(true); }
  };
  const updateChapterCount = async (code: string, rawCount: number) => {
    const count = Math.min(40, Math.max(0, Math.round(rawCount)));
    setChapterBusyCode(code);
    setSaveFailed(false);
    try {
      await putJSON(`/api/studyplan/courses/${encodeURIComponent(code)}/chapters`, { count, lang });
      await loadCourses();
      setEditingChaptersOf(null);
    } catch {
      setSaveFailed(true);
    } finally {
      setChapterBusyCode(null);
    }
  };
  const saveCourseLectures = (code: string, count: number): Promise<void> => {
    const clean = Math.min(80, Math.max(0, Math.round(count)));
    setSaveFailed(false);
    setLectureDrafts((prev) => ({ ...prev, [code]: clean > 0 ? String(clean) : "" }));
    const p = putJSON("/api/studyplan/lectures", { course_code: code, lecture_count: clean })
      .then(() => {
        setCourses((prev) => prev.map((c) => (c.course_code === code ? { ...c, lecture_count: clean } : c)));
      })
      .catch(() => {
        setSaveFailed(true);
      })
      .finally(() => {
        pendingLectureSaves.current.delete(p);
      });
    pendingLectureSaves.current.add(p);
    return p;
  };
  const saveFields = (patch: Partial<PlanSettings>) => {
    const updated = { ...settings, ...patch };
    setSettings(updated);
    setSaving(true);
    setSaveFailed(false);
    putJSON("/api/studyplan/settings", patch).catch(() => setSaveFailed(true)).finally(() => setSaving(false));
  };
  const saveField = <K extends keyof PlanSettings>(field: K, value: PlanSettings[K]) => {
    saveFields({ [field]: value } as Partial<PlanSettings>);
  };

  const studyDays: number[] = Array.isArray(settings.study_days) ? settings.study_days : [1, 2, 3, 4, 5, 6, 7];
  const splitWeekend = hoursMode === "split";
  const firstPositivePerDay = (() => {
    if (!settings.day_hours) return null;
    for (let d = 1; d <= 7; d++) {
      const h = settings.day_hours[String(d)];
      if (typeof h === "number" && h > 0) return h;
    }
    return null;
  })();
  const dailyHours = hoursMode === "per_day"
    ? (firstPositivePerDay ?? (settings.weekday_hours > 0 ? settings.weekday_hours : 2))
    : (settings.weekday_hours > 0 ? settings.weekday_hours : settings.weekend_hours > 0 ? settings.weekend_hours : 2);
  const effectiveHoursForWeekday = (isoDay: number): number => {
    if (hoursMode === "per_day") {
      if (!studyDays.includes(isoDay)) return 0;
      const custom = settings.day_hours?.[String(isoDay)];
      if (typeof custom === "number" && Number.isFinite(custom) && custom >= 0) return custom;
      return isoDay >= 6 ? settings.weekend_hours : settings.weekday_hours;
    }
    if (hoursMode === "split") return isoDay >= 6 ? settings.weekend_hours : settings.weekday_hours;
    return dailyHours;
  };
  const buildNormalizedDayHours = (): Record<string, number> => {
    const out: Record<string, number> = {};
    for (let d = 1; d <= 7; d++) {
      out[String(d)] = effectiveHoursForWeekday(d);
    }
    return out;
  };
  const blockedDates = Array.isArray(settings.blocked_dates) ? settings.blocked_dates : [];
  const planScope: PlanScope = settings.plan_scope ?? "all";
  const retakeCourses = courses.filter((c) => c.exam_kind === "retake");
  const regularCourses = courses.filter((c) => c.exam_kind !== "retake");
  const hasBothScopes = retakeCourses.length > 0 && regularCourses.length > 0;
  const scopedCourses = planScope === "retake" ? retakeCourses : planScope === "regular" ? regularCourses : courses;
  const pace = estimateStudyPace(scopedCourses, {
    todayISO: bangkokTodayISO(),
    studyDays,
    weekdayHours: splitWeekend ? settings.weekday_hours : dailyHours,
    weekendHours: splitWeekend ? settings.weekend_hours : dailyHours,
    splitWeekend,
    dayHours: hoursMode === "per_day" ? buildNormalizedDayHours() : undefined,
    blockedDates,
    readingSpeed: settings.reading_speed,
    lectureMinutes: settings.lecture_minutes ?? 60,
    pendingChapters: chapterCounts,
    pendingLectures: lectureDrafts,
  });
  const setUniformHours = (val: number) => {
    const clamped = Number.isFinite(val) ? Math.min(12, Math.max(0.5, val)) : 2;
    saveFields({ weekday_hours: clamped, weekend_hours: clamped, day_hours: null });
  };
  const switchHoursMode = (next: HoursMode) => {
    if (next === hoursMode) return;
    setDayHoursDrafts({});
    if (next === "per_day") {
      const initial: Record<string, number> = {};
      for (let d = 1; d <= 7; d++) {
        initial[String(d)] = studyDays.includes(d) ? effectiveHoursForWeekday(d) : 0;
      }
      setHoursMode("per_day");
      saveFields({ day_hours: initial });
      return;
    }
    if (next === "split") {
      let wd = settings.weekday_hours > 0 ? settings.weekday_hours : 2;
      let we = settings.weekend_hours > 0 ? settings.weekend_hours : 5;
      if (hoursMode === "per_day") {
        for (let d = 1; d <= 5; d++) {
          const h = effectiveHoursForWeekday(d);
          if (h > 0) { wd = h; break; }
        }
        for (let d = 6; d <= 7; d++) {
          const h = effectiveHoursForWeekday(d);
          if (h > 0) { we = h; break; }
        }
      }
      setHoursMode("split");
      saveFields({ weekday_hours: wd, weekend_hours: we, day_hours: null });
      return;
    }
    setHoursMode("uniform");
    setUniformHours(dailyHours);
  };
  const setPerDayHour = (isoDay: number, rawHours: number) => {
    const clamped = Number.isFinite(rawHours) ? Math.round(Math.min(16, Math.max(0, rawHours)) * 100) / 100 : 0;
    const nextDayHours = { ...buildNormalizedDayHours(), [String(isoDay)]: clamped };
    const nextStudyDays = clamped === 0
      ? studyDays.filter((d) => d !== isoDay)
      : (studyDays.includes(isoDay) ? studyDays : [...studyDays, isoDay].sort((a, b) => a - b));
    saveFields({ day_hours: nextDayHours, study_days: nextStudyDays });
  };
  const toggleStudyDay = (isoDay: number) => {
    const next = studyDays.includes(isoDay)
      ? studyDays.filter((d) => d !== isoDay)
      : [...studyDays, isoDay].sort((a, b) => a - b);
    const patch: Partial<PlanSettings> = { study_days: next };
    if (hoursMode === "per_day") {
      const nextMap = buildNormalizedDayHours();
      if (!next.includes(isoDay)) {
        nextMap[String(isoDay)] = 0;
      } else if ((nextMap[String(isoDay)] ?? 0) === 0) {
        nextMap[String(isoDay)] = dailyHours;
      }
      patch.day_hours = nextMap;
      setDayHoursDrafts((prev) => {
        const copy = { ...prev };
        delete copy[String(isoDay)];
        return copy;
      });
    } else {
      // If re-enabling a weekday or weekend that previously had 0h, restore dailyHours so that day actually gets scheduled.
      if (isoDay <= 5 && next.includes(isoDay) && settings.weekday_hours === 0) patch.weekday_hours = dailyHours;
      if (isoDay >= 6 && next.includes(isoDay) && settings.weekend_hours === 0) patch.weekend_hours = dailyHours;
    }
    saveFields(patch);
  };
  const weeklyHoursEstimate = (() => {
    let total = 0;
    for (const d of studyDays) {
      total += effectiveHoursForWeekday(d);
    }
    return Math.round(total * 10) / 10;
  })();
  const hasPerDayStarts = Boolean(settings.day_starts && Object.keys(settings.day_starts).length > 0);
  const advancedCustomizedCount =
    (settings.blocked_dates.length > 0 ? 1 : 0) +
    ((settings.weekday_start ?? "19:00") !== "19:00" || (settings.weekend_start ?? "09:00") !== "09:00" || hasPerDayStarts ? 1 : 0) +
    (settings.reading_speed !== 10 ? 1 : 0) +
    ((settings.lecture_minutes ?? 60) !== 60 || (settings.max_lectures_per_day ?? 0) !== 0 ? 1 : 0);

  const updateChapterPages = async (chapterId: number, pages: number) => {
    await putJSON(`/api/studyplan/chapters/${chapterId}`, { page_count: pages });
    setCourses((prev) =>
      prev.map((c) => ({
        ...c,
        chapters: c.chapters.map((ch) => (ch.id === chapterId ? { ...ch, page_count: pages } : ch)),
        total_pages: c.chapters.reduce((s, ch) => s + (ch.id === chapterId ? pages : ch.page_count), 0),
      })),
    );
  };

  const generate = async () => {
    setGenerating(true);
    setSaveFailed(false);
    try {
      if (pendingLectureSaves.current.size > 0) {
        await Promise.all([...pendingLectureSaves.current]);
      }
      const wdHours = Number.isFinite(settings.weekday_hours) ? Math.min(12, Math.max(0, settings.weekday_hours)) : 2;
      const weHours = splitWeekend
        ? (Number.isFinite(settings.weekend_hours) ? Math.min(16, Math.max(0, settings.weekend_hours)) : 5)
        : wdHours;
      await putJSON("/api/studyplan/settings", {
        weekday_hours: wdHours,
        weekend_hours: weHours,
        study_days: studyDays,
        day_hours: hoursMode === "per_day" ? buildNormalizedDayHours() : null,
        plan_scope: planScope,
        course_pacing: settings.course_pacing ?? "mix",
        block_days: settings.block_days ?? 3,
        course_order: settings.course_order ?? [],
      });
      for (const c of courses) {
        const raw = lectureDrafts[c.course_code];
        if (raw !== undefined) {
          const val = Math.min(80, Math.max(0, Math.round(Number(raw) || 0)));
          if (val !== (c.lecture_count ?? 0)) await saveCourseLectures(c.course_code, val);
        }
        // Auto-commit any chapter count the student typed without clicking "Add"
        if (c.chapters.length === 0) {
          const chRaw = chapterCounts[c.course_code];
          const chCount = chRaw ? Math.min(40, Math.max(0, Math.round(Number(chRaw) || 0))) : 0;
          if (chCount > 0) {
            await postJSON("/api/chapters", {
              course_code: c.course_code,
              chapters: Array.from({ length: chCount }, (_, i) => ({ name: t("sp.chapterN", { n: i + 1 }) })),
            });
          }
        }
      }
      const res = await postJSON<{ taskCount: number; feasibility: string; warnings: string[] }>(
        "/api/studyplan/generate", {},
      );
      setResult(res);
      onGenerated();
    } catch {
      // ignore
    } finally {
      setGenerating(false);
    }
  };

  const inputStyle = { borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" };

  const renderCourseRow = (c: PlanCourse, idx: number) => (
    <div
      key={c.course_code}
      className="pb-3 last:border-0 last:pb-0"
      style={{ borderBottom: "1px solid var(--border-light)" }}
    >
      <div className="flex justify-between items-center">
        <CourseTitle code={c.course_code} name_th={c.name_th} name_en={c.name_en} inline className="text-sm font-medium" />
        <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
          {t(c.exam_kind === "retake" ? "sp.examRetake" : c.exam_kind === "etesting" ? "sp.examEtesting" : c.exam_kind === "own" ? "sp.examOwn" : "sp.examDate")}: {formatDate(c.exam_date, lang)}
        </span>
      </div>
      {c.chapters.length > 0 ? (
        <div className="mt-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
              {c.chapters.length} {t("sp.chapters")} · {c.total_pages} {t("sp.pages")}
            </p>
            {editingChaptersOf !== c.course_code && (
              <button
                type="button"
                onClick={() => { setEditingChaptersOf(c.course_code); setChapterEditDraft(String(c.chapters.length)); }}
                className="text-xs font-medium underline py-1"
                style={{ color: "var(--accent-text)" }}
              >
                {t("sp.editChapterCount")}
              </button>
            )}
          </div>
          {editingChaptersOf === c.course_code && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)", color: "var(--text-secondary)" }}>
              <label htmlFor={`edit-chapters-${c.course_code}`} className="flex-1 min-w-32">{t("sp.chapterCountHint")}</label>
              <input
                id={`edit-chapters-${c.course_code}`}
                type="number" min="0" max="40" inputMode="numeric"
                value={chapterEditDraft}
                onChange={(e) => setChapterEditDraft(e.target.value)}
                className="w-16 rounded border px-2 py-1 text-right text-sm min-h-10"
                style={inputStyle}
              />
              <button
                type="button"
                disabled={chapterBusyCode === c.course_code || chapterEditDraft.trim() === ""}
                onClick={() => void updateChapterCount(c.course_code, Number(chapterEditDraft) || 0)}
                className="px-3 rounded-lg text-xs font-medium min-h-10 disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)", color: "#fff" }}
              >
                {t("sp.saveChapterCount")}
              </button>
              <button
                type="button"
                disabled={chapterBusyCode === c.course_code}
                onClick={() => setEditingChaptersOf(null)}
                className="px-2 text-xs min-h-10"
                style={{ color: "var(--text-tertiary)" }}
              >
                {t("sp.cancelChapterCount")}
              </button>
            </div>
          )}
        </div>
      ) : (
        // Nothing uploaded for it: optional textbook chapter count (editable with ▲/▼)
        <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-sm" style={{ color: "var(--text-secondary)" }}>
          <label htmlFor={`chapters-${c.course_code}`} className="flex-1 min-w-36">{t("sp.howManyChapters")}</label>
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            <StepperInput
              id={`chapters-${c.course_code}`}
              min={0}
              max={40}
              placeholder={t("sp.chaptersPlaceholder")}
              value={chapterCounts[c.course_code] ?? ""}
              onChange={(raw) => setChapterCounts((prev) => ({ ...prev, [c.course_code]: raw }))}
              onStep={(next) => setChapterCounts((prev) => ({ ...prev, [c.course_code]: next > 0 ? String(next) : "" }))}
              className="w-24"
            />
            <button
              onClick={() => void addChapters(c.course_code)}
              disabled={!Number(chapterCounts[c.course_code] || 0)}
              className="w-16 rounded-lg text-xs font-semibold min-h-10 shrink-0 disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)", color: "#fff" }}
            >
              {t("sp.addChapters")}
            </button>
          </div>
        </div>
      )}
      {c.chapters.length > 0 && (
        <ul className="mt-2 space-y-1">
          {c.chapters.map((ch) => (
            <li key={ch.id} className="flex items-center gap-2 text-sm">
              <span className="truncate flex-1" style={{ color: "var(--text-secondary)" }}>{ch.name}</span>
              <input aria-label={ch.name}
                type="number" min="1" value={ch.page_count}
                onChange={(e) => updateChapterPages(ch.id, Number(e.target.value) || 1)}
                className="w-16 rounded border px-2 py-1 text-right text-sm min-h-11"
                style={inputStyle}
              />
              <span className="w-6 text-xs" style={{ color: "var(--text-tertiary)" }}>{t("sp.pg")}</span>
              {ch.mastery > 0 && (
                <span style={{ color: masteryColor(ch.mastery) }}>
                  {Math.round(ch.mastery)}%
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs" style={{ color: "var(--text-secondary)" }}>
        <LectureTapesLabel htmlFor={`lectures-${c.course_code}`} showInfoTip={idx === 0} />
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {c.ondemand_lectures != null && c.ondemand_lectures > 0 && (c.lecture_count ?? 0) !== c.ondemand_lectures && (
            <button
              type="button"
              onClick={() => void saveCourseLectures(c.course_code, c.ondemand_lectures!)}
              className="rounded-lg border px-2.5 min-h-10 text-xs font-medium whitespace-nowrap"
              style={{ borderColor: "var(--border)", color: "var(--accent-text)" }}
            >
              {c.ondemand_term
                ? t("sp.useOnDemandCountTerm", { term: c.ondemand_term, n: c.ondemand_lectures })
                : t("sp.useOnDemandCount", { n: c.ondemand_lectures })}
            </button>
          )}
          <StepperInput
            id={`lectures-${c.course_code}`}
            min={0}
            max={80}
            placeholder="0"
            value={lectureDrafts[c.course_code] ?? (c.lecture_count != null ? String(c.lecture_count) : "0")}
            onChange={(raw) => setLectureDrafts((prev) => ({ ...prev, [c.course_code]: raw }))}
            onStep={(next) => void saveCourseLectures(c.course_code, next)}
            onBlur={() => {
              const raw = lectureDrafts[c.course_code];
              if (raw === undefined) return;
              const val = Math.min(80, Math.max(0, Math.round(Number(raw) || 0)));
              if (val !== (c.lecture_count ?? 0)) void saveCourseLectures(c.course_code, val);
            }}
            className="w-24"
          />
          <span className="w-16 text-xs shrink-0" style={{ color: "var(--text-tertiary)" }}>{t("sp.tapesUnit")}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {!hasPlan && !hintDismissed && courses.length > 0 && (
        <div className="rounded-xl px-3 py-2 text-xs flex items-start justify-between gap-2" style={{ backgroundColor: "var(--bg-accent)", color: "var(--text-primary)" }}>
          <span>{t("sp.setupHint")}</span>
          <button type="button" onClick={() => setHintDismissed(true)} aria-label={t("tc.dismissHint")} className="shrink-0 opacity-70 hover:opacity-100">
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
      <Card>
        <h3 className="font-semibold mb-3" style={{ color: "var(--text-primary)" }}>{t("sp.availability")}</h3>

        {/* Core simplified controls: 1) Hours per study day, 2) Which days of the week */}
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                {hoursMode === "per_day" ? t("sp.perDayHoursTitle") : t("sp.hoursPerDay")}
              </span>
              <button
                type="button"
                data-per-day-hours-toggle
                onClick={() => switchHoursMode(hoursMode === "per_day" ? "uniform" : "per_day")}
                className="text-xs font-medium min-h-8 px-2 rounded-lg transition-colors"
                style={{
                  color: "var(--accent-text)",
                  backgroundColor: hoursMode === "per_day" ? "var(--accent-light)" : "transparent",
                }}
              >
                {hoursMode === "per_day" ? t("sp.hoursModeUniform") : t("sp.hoursModePerDay")}
              </button>
            </div>

            {hoursMode === "uniform" && (
              <div className="flex flex-wrap items-center gap-2">
                <StepperInput
                  ariaLabel={t("sp.hoursPerDay")}
                  value={String(dailyHours)}
                  min={0.5}
                  max={12}
                  step={0.5}
                  onChange={(raw) => {
                    const n = Number(raw);
                    if (Number.isFinite(n) && n >= 0.5 && n <= 12) setUniformHours(n);
                  }}
                  onStep={(next) => setUniformHours(next)}
                  className="w-24"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4].map((preset) => {
                    const active = Math.abs(dailyHours - preset) < 0.01;
                    return (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setUniformHours(preset)}
                        className="rounded-lg border px-3 min-h-11 text-sm font-medium transition-colors"
                        style={
                          active
                            ? { backgroundColor: "var(--accent)", borderColor: "var(--accent)", color: "#fff" }
                            : { backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-secondary)" }
                        }
                      >
                        {preset}h
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {hoursMode === "split" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                  {t("sp.weekdayHours")}
                  <input
                    type="number" step="0.5" min="0" max="12"
                    value={settings.weekday_hours}
                    onChange={(e) => saveField("weekday_hours", Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                    style={inputStyle}
                  />
                </label>
                <label className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                  {t("sp.weekendHours")}
                  <input
                    type="number" step="0.5" min="0" max="16"
                    value={settings.weekend_hours}
                    onChange={(e) => saveField("weekend_hours", Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                    style={inputStyle}
                  />
                </label>
              </div>
            )}

            {hoursMode === "per_day" && (
              <div data-per-day-hours-grid className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DAY_FULL_KEYS.map((dayKey, idx) => {
                  const isoDay = idx + 1;
                  const key = String(isoDay);
                  const currentHours = effectiveHoursForWeekday(isoDay);
                  const draft = dayHoursDrafts[key];
                  const activeDay = studyDays.includes(isoDay) && currentHours > 0;
                  return (
                    <div
                      key={key}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 transition-opacity ${activeDay ? "" : "opacity-65"}`}
                      style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}
                    >
                      <span className="text-sm font-medium shrink-0" style={{ color: "var(--text-secondary)" }}>
                        {t(dayKey)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <StepperInput
                          ariaLabel={`${t(dayKey)} (${t("sp.hrsUnit")})`}
                          value={draft ?? String(currentHours)}
                          min={0}
                          max={16}
                          step={0.5}
                          onChange={(raw) => {
                            setDayHoursDrafts((prev) => ({ ...prev, [key]: raw }));
                            if (raw.trim() === "") return;
                            const n = Number(raw);
                            if (Number.isFinite(n) && n >= 0 && n <= 16) {
                              setDayHoursDrafts((prev) => {
                                const copy = { ...prev };
                                delete copy[key];
                                return copy;
                              });
                              setPerDayHour(isoDay, n);
                            }
                          }}
                          onStep={(next) => {
                            setDayHoursDrafts((prev) => {
                              const copy = { ...prev };
                              delete copy[key];
                              return copy;
                            });
                            setPerDayHour(isoDay, next);
                          }}
                          onBlur={() => {
                            const raw = dayHoursDrafts[key];
                            if (raw === undefined) return;
                            setDayHoursDrafts((prev) => {
                              const copy = { ...prev };
                              delete copy[key];
                              return copy;
                            });
                            if (raw.trim() === "") return;
                            const n = Number(raw);
                            if (Number.isFinite(n)) setPerDayHour(isoDay, n);
                          }}
                          className="w-24"
                        />
                        <span className="text-xs w-7" style={{ color: "var(--text-tertiary)" }}>
                          {t("sp.hrsUnit")}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t("sp.studyDays")}</span>
              {studyDays.length > 0 && (
                <span className="text-xs font-medium" style={{ color: "var(--accent-text)" }}>
                  {t("sp.studySummary", { days: studyDays.length, hours: weeklyHoursEstimate })}
                </span>
              )}
            </div>
            <div className="grid grid-cols-7 gap-1.5 mt-1.5">
              {WEEKDAY_KEYS.map((key, idx) => {
                const isoDay = idx + 1;
                const active = studyDays.includes(isoDay);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleStudyDay(isoDay)}
                    className="rounded-xl border min-h-11 text-xs sm:text-sm font-semibold transition-colors"
                    style={
                      active
                        ? { backgroundColor: "var(--accent)", borderColor: "var(--accent)", color: "#fff" }
                        : { backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-tertiary)" }
                    }
                  >
                    {t(key)}
                  </button>
                );
              })}
            </div>
            {studyDays.length === 0 && (
              <p className="text-xs mt-1.5" style={{ color: "var(--danger)" }}>{t("sp.studyDaysEmpty")}</p>
            )}
          </div>

          <CoursePacingPicker
            pacing={settings.course_pacing ?? "mix"}
            blockDays={settings.block_days ?? 3}
            courseOrder={settings.course_order ?? []}
            courses={scopedCourses}
            disabled={saving || generating}
            onChangePacing={(next) => saveField("course_pacing", next)}
            onChangeBlockDays={(days) => saveField("block_days", days)}
            onChangeOrder={(codes) => saveField("course_order", codes)}
          />

          {courses.length > 0 && studyDays.length > 0 && (
            <div
              data-study-pace-preview
              className="rounded-xl border px-3 py-2.5 text-xs space-y-1"
              style={{
                borderColor: "var(--border-light)",
                backgroundColor: "var(--bg-base)",
                color: "var(--text-secondary)",
              }}
            >
              {pace.status === "empty" ? (
                <p style={{ color: "var(--text-tertiary)" }}>{t("sp.paceEmpty")}</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                      {pace.totalChapters > 0 && pace.totalLectures > 0
                        ? t("sp.paceWorkBoth", { chapters: pace.chaptersPerWeek, lectures: pace.lecturesPerWeek })
                        : pace.totalLectures > 0
                          ? t("sp.paceWorkLectures", { lectures: pace.lecturesPerWeek })
                          : t("sp.paceWorkChapters", { chapters: pace.chaptersPerWeek })}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={
                        pace.status === "on_track"
                          ? { backgroundColor: "var(--success-bg)", color: "var(--success)" }
                          : pace.status === "tight"
                            ? { backgroundColor: "var(--warning-bg)", color: "var(--warning)" }
                            : { backgroundColor: "var(--danger-bg)", color: "var(--danger)" }
                      }
                    >
                      {t(pace.status === "on_track" ? "sp.paceOnTrack" : pace.status === "tight" ? "sp.paceTight" : "sp.paceOver")}
                    </span>
                  </div>
                  <p style={{ color: "var(--text-tertiary)" }}>
                    {t("sp.paceLoad", { pct: pace.usagePct, hrs: pace.avgHoursPerStudyDay })}
                  </p>
                  <p style={{ color: pace.status === "over" ? "var(--danger)" : "var(--text-secondary)" }}>
                    {pace.status === "over"
                      ? t("sp.paceNeedMore", { shortHrs: pace.shortHours, extra: pace.extraHoursPerDay })
                      : t("sp.paceFinishEarly", { days: pace.finishDaysBeforeLastExam })}
                  </p>
                </>
              )}
            </div>
          )}
        </div>

        {/* Collapsible More options: keeps advanced settings out of the way while preserving everything for power users */}
        <div className="mt-4 pt-3 border-t" style={{ borderColor: "var(--border-light)" }}>
          <button
            type="button"
            aria-expanded={showMoreOptions}
            onClick={() => setShowMoreOptions((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left py-1 text-sm font-medium"
            style={{ color: "var(--accent-text)" }}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span>{showMoreOptions ? t("sp.hideMoreOptions") : t("sp.moreOptions")}</span>
              {!showMoreOptions && advancedCustomizedCount > 0 && (
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
                >
                  {advancedCustomizedCount}
                </span>
              )}
            </span>
            <Icon name={showMoreOptions ? "chevronUp" : "chevronDown"} size={16} className="shrink-0" />
          </button>
          {!showMoreOptions && (
            <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
              {t("sp.moreOptionsHint")}
            </p>
          )}

          {showMoreOptions && (
            <div className="mt-3 space-y-4">
              <div className="space-y-1.5">
                <span className="text-sm block" style={{ color: "var(--text-tertiary)" }}>{t("sp.hoursModeLabel")}</span>
                <div
                  role="radiogroup"
                  aria-label={t("sp.hoursModeLabel")}
                  className="grid grid-cols-3 rounded-xl border p-0.5 gap-0.5"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-base)" }}
                >
                  {HOURS_MODE_OPTIONS.map((opt) => {
                    const active = hoursMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => switchHoursMode(opt.value)}
                        className="rounded-lg px-2 min-h-10 text-xs font-medium transition-colors"
                        style={
                          active
                            ? { backgroundColor: "var(--accent)", color: "#fff" }
                            : { color: "var(--text-secondary)" }
                        }
                      >
                        {t(opt.labelKey)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <StartTimesPicker
                  className="col-span-2"
                  weekdayStart={settings.weekday_start ?? "19:00"}
                  weekendStart={settings.weekend_start ?? "09:00"}
                  dayStarts={settings.day_starts}
                  onChangeDefault={(field, val) => saveField(field, val)}
                  onChangeDayStarts={(next) => saveField("day_starts", next)}
                />
                <StudyStartTimesHint />
                <label className="text-sm col-span-2" style={{ color: "var(--text-tertiary)" }}>
                  {t("sp.readingSpeed")}
                  <input
                    type="number" step="1" min="1" max="100"
                    value={settings.reading_speed}
                    onChange={(e) => saveField("reading_speed", Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                    style={inputStyle}
                  />
                </label>
                <label className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                  {t("sp.lectureMinutes")}
                  <input
                    type="number" step="5" min="15" max="240"
                    value={settings.lecture_minutes ?? 60}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n) && n >= 15 && n <= 240) saveField("lecture_minutes", Math.round(n));
                      else setSettings({ ...settings, lecture_minutes: e.target.value ? Math.round(Number(e.target.value)) : 60 });
                    }}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                    style={inputStyle}
                  />
                </label>
                <label className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                  {t("sp.lecturesPerDay")}
                  <select
                    value={settings.max_lectures_per_day ?? 0}
                    onChange={(e) => saveField("max_lectures_per_day", Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                    style={inputStyle}
                  >
                    <option value={0}>{t("sp.lecturesUnlimited")}</option>
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>{t("sp.lecturesPerDayOption", { n })}</option>
                    ))}
                  </select>
                </label>
                <div className="col-span-2">
                  <WorkdayHoursLabel htmlFor={workdayId} />
                  <input
                    id={workdayId}
                    type="number" step="0.5" min="0" max="12"
                    value={settings.workday_hours}
                    onChange={(e) => saveField("workday_hours", Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                    style={inputStyle}
                  />
                  <span className="block text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>{t("sp.workdayHint")}</span>
                </div>
              </div>

              {/* Days off: no study planned (a trip, a family day). */}
              <DaysOffPicker blockedDates={blockedDates} saving={saving} onSave={saveDaysOff} />
            </div>
          )}
        </div>

        {saveFailed && <p role="alert" className="text-sm mt-3" style={{ color: "var(--danger)" }}>{t("exams.saveFailed")}</p>}
      </Card>

      {courses.length > 0 ? (
        <Card>
          <CoursesChaptersHeading
            showHint={shouldShowChaptersHint(courses, hasPlan, chaptersHintDismissed)}
            onDismissHint={() => setChaptersHintDismissed(true)}
          />
          {(hasBothScopes || planScope !== "all") && (
            <div className="mb-3 pb-3 border-b" style={{ borderColor: "var(--border-light)" }}>
              <PlanScopeSwitcher
                value={planScope}
                disabled={saving || generating}
                onChange={(next) => saveField("plan_scope", next)}
              />
            </div>
          )}
          {hasBothScopes ? (
            <div className="space-y-4">
              {[
                { key: "retake" as const, title: t("sp.scopeGroupRetake", { n: retakeCourses.length }), list: retakeCourses, excluded: planScope === "regular" },
                { key: "regular" as const, title: t("sp.scopeGroupRegular", { n: regularCourses.length }), list: regularCourses, excluded: planScope === "retake" },
              ].map((grp) => (
                <section key={grp.key} data-course-group={grp.key} className={grp.excluded ? "opacity-55 transition-opacity" : "transition-opacity"}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h4 className="text-xs font-semibold" style={{ color: "var(--accent-text)" }}>
                      {grp.title}
                    </h4>
                    {grp.excluded && (
                      <span className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                        {t("sp.scopeExcluded")}
                      </span>
                    )}
                  </div>
                  <div className="space-y-3">
                    {grp.list.map((c, idx) => renderCourseRow(c, grp.key === "retake" ? idx : retakeCourses.length + idx))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {courses.map((c, idx) => renderCourseRow(c, idx))}
            </div>
          )}
        </Card>
      ) : (
        <Card>
          <p className="text-sm text-center py-4" style={{ color: "var(--text-tertiary)" }}>{t("sp.noCourses")}</p>
        </Card>
      )}

      {courses.length > 0 && (
        <button
          onClick={generate}
          disabled={generating}
          className="w-full font-medium rounded-xl py-3 disabled:opacity-50 min-h-11"
          style={{ backgroundColor: "var(--accent)", color: "#fff" }}
        >
          {generating ? t("sp.generating") : hasPlan ? t("sp.regenerate") : t("sp.generate")}
        </button>
      )}

      {result && (
        <Card>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {t("sp.generated").replace("{n}", String(result.taskCount))}
          </p>
          {result.feasibility !== "ok" && (
            <p
              className="text-sm mt-1"
              style={{ color: result.feasibility === "impossible" ? "var(--danger)" : "var(--warning)" }}
            >
              {result.feasibility === "impossible" ? t("sp.impossible") : t("sp.tight")}
            </p>
          )}
          {result.warnings.map((w, i) => (
            <p key={i} className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>{w}</p>
          ))}
        </Card>
      )}
    </div>
  );
}

/**
 * Derive live course status metrics from the local `tasks` list so toggling tasks
 * updates CourseStatusCard counts, progress bar, overdue count, and pace status
 * immediately without waiting for a full `/api/studyplan` refresh.
 * Matches `getCourseStatuses` in `server/src/studyplan.ts`.
 */
export function deriveCourseStatuses(
  statuses: readonly CourseStatus[],
  tasks: readonly StudyTask[],
  today: string,
): CourseStatus[] {
  const byCourse = new Map<string, StudyTask[]>();
  for (const task of tasks) {
    let list = byCourse.get(task.course_code);
    if (!list) {
      list = [];
      byCourse.set(task.course_code, list);
    }
    list.push(task);
  }

  return statuses.map((s) => {
    const courseTasks = byCourse.get(s.course_code);
    if (!courseTasks || courseTasks.length === 0) return s;

    let doneTasks = 0;
    let totalMinutes = 0;
    let doneMinutes = 0;
    let overdueTasks = 0;
    for (const task of courseTasks) {
      if (task.done) {
        doneTasks += 1;
        doneMinutes += task.minutes;
      } else if (today && task.date < today) {
        overdueTasks += 1;
      }
      totalMinutes += task.minutes;
    }

    const totalTasks = courseTasks.length;
    const daysLeft = s.days_left;
    const remainingMinutes = totalMinutes - doneMinutes;
    const minutesPerDay = daysLeft > 0 ? remainingMinutes / daysLeft : remainingMinutes;
    const expectedProgress = totalTasks > 0 ? doneTasks / totalTasks : 1;

    let status: CourseStatus["status"] = "on_track";
    let extraHours = 0;

    if (overdueTasks > 3) {
      status = "behind";
      extraHours = Math.max(0, (minutesPerDay - 120) / 60);
    }
    if (overdueTasks > 7 || (daysLeft < 14 && expectedProgress < 0.3)) {
      status = "critical";
      extraHours = Math.max(0, (minutesPerDay - 120) / 60);
    }

    return {
      ...s,
      total_tasks: totalTasks,
      done_tasks: doneTasks,
      total_minutes: totalMinutes,
      done_minutes: doneMinutes,
      overdue_tasks: overdueTasks,
      status,
      extra_hours_needed: Math.round(extraHours * 10) / 10,
    };
  });
}

export function PlanView({ data, onRefresh }: { data: StudyPlanData; onRefresh: () => void }) {
  const { t } = useT();
  const [tasks, setTasks] = useState(data.tasks ?? []);
  const [selectedDate, setSelectedDate] = useState(data.today ?? "");
  const [rescheduling, setRescheduling] = useState(false);
  const [noTime, setNoTime] = useState<string[]>([]);
  const [updating, setUpdating] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const planScope: PlanScope = data.plan?.plan_scope ?? data.plan_scope ?? "all";
  const hasBothScopes = Boolean(data.has_retake && data.has_regular);
  /** Make the plan again from what has changed; ticked tasks are kept (the server carries them over). */
  const update = async () => {
    setUpdating(true);
    setActionFailed(false);
    try { await postJSON("/api/studyplan/generate", {}); setNoTime([]); onRefresh(); } catch { setActionFailed(true); } finally { setUpdating(false); }
  };
  const switchScope = async (nextScope: PlanScope) => {
    if (nextScope === planScope || updating) return;
    setUpdating(true);
    setActionFailed(false);
    try {
      await putJSON("/api/studyplan/settings", { plan_scope: nextScope });
      await postJSON("/api/studyplan/generate", {});
      setNoTime([]);
      onRefresh();
    } catch {
      setActionFailed(true);
    } finally {
      setUpdating(false);
    }
  };
  // The quiet refresh brings new tasks: show them.
  useEffect(() => setTasks(data.tasks ?? []), [data.tasks]);

  const tasksByDate: Record<string, StudyTask[]> = {};
  for (const task of tasks) {
    (tasksByDate[task.date] ??= []).push(task);
  }
  const dates = [...new Set(tasks.map((t) => t.date))].sort();

  const todayIdx = dates.indexOf(data.today);
  const visibleDates = dates.filter((d) => {
    const diff = dates.indexOf(d) - (todayIdx >= 0 ? todayIdx : 0);
    return diff >= -2 && diff <= 14;
  });
  const activeDate = visibleDates.includes(selectedDate) ? selectedDate : (visibleDates[0] ?? selectedDate);

  const toggleTask = async (taskId: number) => {
    try {
      const res = await postJSON<{ id: number; done: number }>(`/api/studyplan/tasks/${taskId}/toggle`, {});
      setTasks((prev) => prev.map((t) => (t.id === res.id ? { ...t, done: res.done } : t)));
    } catch {
      // ignore
    }
  };

  const reschedule = async () => {
    setRescheduling(true);
    try {
      setActionFailed(false);
      const r = await postJSON<{ rescheduled: number; noTime: string[] }>("/api/studyplan/reschedule", {});
      setNoTime(r.noTime ?? []);
      if (r.rescheduled > 0) onRefresh();
    } catch {
      setActionFailed(true);
    } finally {
      setRescheduling(false);
    }
  };

  // Courses whose exam is over (or that she dropped) have nothing left to catch up for.
  const expired = new Set(data.expired ?? []);
  const overdueTasks = tasks.filter((t) => !t.done && t.date < data.today && !expired.has(t.course_code));
  const statuses = deriveCourseStatuses(data.statuses ?? [], tasks, data.today);
  const retakeStatuses = statuses.filter((s) => s.exam_kind === "retake");
  const regularStatuses = statuses.filter((s) => s.exam_kind !== "retake");
  const showStatusGroups = retakeStatuses.length > 0 && regularStatuses.length > 0;

  return (
    <div className="space-y-4">
      {(hasBothScopes || planScope !== "all") && (
        <div className="rounded-xl border px-3 py-2" style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-surface)" }}>
          <PlanScopeSwitcher value={planScope} disabled={updating} onChange={(next) => void switchScope(next)} />
        </div>
      )}
      {data.plan?.stale && (
        <div className="rounded-xl px-4 py-3 flex items-center justify-between gap-3" style={{ backgroundColor: "var(--bg-accent)" }}>
          <p className="text-sm" style={{ color: "var(--text-primary)" }}>{t("sp.stale")}</p>
          <button onClick={() => void update()} disabled={updating} className="text-sm px-3 rounded-lg min-h-11 whitespace-nowrap disabled:opacity-50"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
            {updating ? t("sp.generating") : t("sp.update")}
          </button>
        </div>
      )}
      {data.plan && data.plan.feasibility !== "ok" && (
        <div
          className="rounded-xl px-4 py-3 text-sm"
          style={{
            backgroundColor: data.plan.feasibility === "impossible" ? "var(--danger-bg)" : "var(--warning-bg)",
            color: data.plan.feasibility === "impossible" ? "var(--danger)" : "var(--warning)",
          }}
        >
          <p className="font-medium">
            {data.plan.feasibility === "impossible" ? t("sp.impossible") : t("sp.tight")}
          </p>
          {data.plan.warnings.map((w, i) => <p key={i} className="text-xs mt-1">{w}</p>)}
        </div>
      )}
      {data.plan && data.plan.feasibility === "ok" && data.plan.warnings.length > 0 && (
        <div className="rounded-xl px-4 py-3 text-xs space-y-1" style={{ backgroundColor: "var(--bg-accent)", color: "var(--text-primary)" }}>
          {data.plan.warnings.map((w, i) => <p key={i}>{w}</p>)}
        </div>
      )}

      {showStatusGroups ? (
        <div className="space-y-3">
          <section data-status-group="retake" className="space-y-2">
            <h3 className="text-xs font-semibold px-0.5" style={{ color: "var(--accent-text)" }}>
              {t("sp.scopeGroupRetake", { n: retakeStatuses.length })}
            </h3>
            {retakeStatuses.map((s) => (
              <CourseStatusCard key={s.course_code} status={s} />
            ))}
          </section>
          <section data-status-group="regular" className="space-y-2">
            <h3 className="text-xs font-semibold px-0.5" style={{ color: "var(--text-tertiary)" }}>
              {t("sp.scopeGroupRegular", { n: regularStatuses.length })}
            </h3>
            {regularStatuses.map((s) => (
              <CourseStatusCard key={s.course_code} status={s} />
            ))}
          </section>
        </div>
      ) : (
        <div className="space-y-2">
          {statuses.map((s) => (
            <CourseStatusCard key={s.course_code} status={s} />
          ))}
        </div>
      )}

      {overdueTasks.length > 0 && (
        <div
          className="rounded-xl px-4 py-3 flex items-center justify-between"
          style={{ backgroundColor: "var(--warning-bg)" }}
        >
          <div>
            <p className="text-sm font-medium" style={{ color: "var(--warning)" }}>
              {t("sp.overdue").replace("{n}", String(overdueTasks.length))}
            </p>
          </div>
          <button
            onClick={reschedule}
            disabled={rescheduling}
            className="text-sm px-3 py-1.5 rounded-lg disabled:opacity-50 min-h-11"
            style={{ backgroundColor: "var(--warning)", color: "var(--text-inverse)" }}
          >
            {t("sp.reschedule")}
          </button>
        </div>
      )}
      {actionFailed && <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>{t("exams.saveFailed")}</p>}
      {noTime.length > 0 && (
        <p className="text-sm" style={{ color: "var(--text-secondary)" }} aria-live="polite">{t("sp.noTimeLeft", { codes: noTime.join(", ") })}</p>
      )}

      <div className="flex gap-1 overflow-x-auto pb-1 -mx-4 px-4">
        {visibleDates.map((d) => {
          const dayTasks = tasksByDate[d] || [];
          const allDone = dayTasks.length > 0 && dayTasks.every((t) => t.done);
          const isToday = d === data.today;
          const isPast = d < data.today;

          let bg: string;
          let fg: string;
          if (d === activeDate) {
            bg = "var(--accent)"; fg = "#fff";
          } else if (allDone) {
            bg = "var(--success-bg)"; fg = "var(--success)";
          } else if (isPast) {
            bg = "var(--danger-bg)"; fg = "var(--danger)";
          } else {
            bg = "var(--bg-surface-hover)"; fg = "var(--text-tertiary)";
          }

          return (
            <button
              key={d}
              onClick={() => setSelectedDate(d)}
              className="shrink-0 px-3 py-2 rounded-lg text-xs font-medium transition-colors min-h-11"
              style={{ backgroundColor: bg, color: fg }}
            >
              <div>{formatShortDate(d)}</div>
              {isToday && <div className="text-xs opacity-70">{t("sp.today")}</div>}
            </button>
          );
        })}
      </div>

      <div className="space-y-2">
        {(tasksByDate[activeDate] || []).map((task) => (
          <TaskRow key={task.id} task={task} onToggle={toggleTask} />
        ))}
        {!(tasksByDate[activeDate]?.length) && (
          <Card><p className="text-sm text-center py-3" style={{ color: "var(--text-tertiary)" }}>{t("sp.noTasks")}</p></Card>
        )}
      </div>

      {/* In the Android app this saves through a one-time address, never her session (ServerFile.tsx).
          Not in the iPhone app: its web view cannot hand the file to the Calendar app (STORE_FIX_SPEC D20). */}
      {nativePlatform() !== "ios" && <IcsExportSection />}
    </div>
  );
}

function IcsExportSection() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [weekdayStart, setWeekdayStart] = useState("19:00");
  const [weekendStart, setWeekendStart] = useState("09:00");
  const [dayStarts, setDayStarts] = useState<Record<string, string> | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    getJSON<PlanSettings>("/api/studyplan/settings")
      .then((s) => {
        if (s.weekday_start) setWeekdayStart(s.weekday_start);
        if (s.weekend_start) setWeekendStart(s.weekend_start);
        if (s.day_starts && Object.keys(s.day_starts).length > 0) setDayStarts(s.day_starts);
      })
      .catch(() => {});
  }, []);

  const updateTime = (field: "weekday_start" | "weekend_start", val: string) => {
    if (field === "weekday_start") setWeekdayStart(val);
    else setWeekendStart(val);
    if (!START_TIME_RE.test(val)) return;
    setSaveFailed(false);
    putJSON("/api/studyplan/settings", { [field]: val }).catch(() => setSaveFailed(true));
  };

  const updateDayStarts = (next: Record<string, string> | null) => {
    setDayStarts(next);
    setSaveFailed(false);
    putJSON("/api/studyplan/settings", { day_starts: next }).catch(() => setSaveFailed(true));
  };

  const hasPerDayStarts = Boolean(dayStarts && Object.keys(dayStarts).length > 0);
  const summary = hasPerDayStarts ? t("sp.icsTimePerDaySummary") : `${weekdayStart} / ${weekendStart}`;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="text-xs font-medium tap-area text-left"
          style={{ color: "var(--accent-text)" }}
        >
          {t("sp.icsTimeToggle")} ({summary}) {open ? "▴" : "▾"}
        </button>
        <InfoTip label={t("sp.icsTimeInfoAria")}>{t("sp.icsTimeInfoBody")}</InfoTip>
      </div>
      {open && (
        <Card>
          <StartTimesPicker
            labelSize="xs"
            weekdayStart={weekdayStart}
            weekendStart={weekendStart}
            dayStarts={dayStarts}
            onChangeDefault={updateTime}
            onChangeDayStarts={updateDayStarts}
          />
          {saveFailed && <p role="alert" className="text-xs mt-2" style={{ color: "var(--danger)" }}>{t("exams.saveFailed")}</p>}
        </Card>
      )}
      <div className="flex gap-2">
        <ServerFileLink
          kind="studyplan.ics"
          href="/api/studyplan/ics"
          fileName="studyos-plan.ics"
          label={t("sp.exportICS")}
          appLabel={t("sp.saveICS")}
          className="w-full flex-1 inline-flex items-center justify-center text-sm font-medium border rounded-xl min-h-11"
          style={{ color: "var(--accent-text)", borderColor: "var(--accent-light)" }}
        />
      </div>
    </div>
  );
}

const TYPE_ICONS: Record<string, string> = { read: "bookOpen", watch: "watch", quiz: "penTool", review: "rotateCcw", mock: "clipboard" };

export function TaskRow({ task, onToggle }: { task: StudyTask; onToggle: (id: number) => void }) {
  const { t } = useT();
  return (
    <Card>
      <div className="flex items-start gap-3">
        <button
          onClick={() => onToggle(task.id)}
          className="tap-area mt-0.5 w-6 h-6 rounded-md border-2 shrink-0 flex items-center justify-center"
          style={task.done
            ? { backgroundColor: "var(--success)", borderColor: "var(--success)", color: "var(--text-inverse)" }
            : { borderColor: "var(--border)" }
          }
        >
          {task.done ? <Icon name="check" size={14} /> : ""}
        </button>
        <div className="flex-1 min-w-0">
          <p
            className={`text-sm ${task.done ? "line-through" : ""}`}
            style={{ color: task.done ? "var(--text-tertiary)" : "var(--text-primary)" }}
          >
            <span className="inline-flex items-center gap-1">{TYPE_ICONS[task.task_type] ? <Icon name={TYPE_ICONS[task.task_type]} size={14} className="inline" /> : null} {task.description}</span>
          </p>
          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
              {task.course_name} · {task.minutes} min
            </p>
            {task.exam_kind === "retake" && (
              <span
                className="text-[11px] font-medium px-1.5 py-0.5 rounded-full whitespace-nowrap"
                style={{ backgroundColor: "var(--bg-accent)", color: "var(--accent-text)" }}
              >
                {t("sp.examRetake")}
              </span>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

export function CourseStatusCard({ status }: { status: CourseStatus }) {
  const { t } = useT();
  const pct = status.total_tasks > 0 ? Math.round((status.done_tasks / status.total_tasks) * 100) : 0;

  const statusStyle: Record<string, { bg: string; text: string; bar: string }> = {
    on_track: { bg: "var(--success-bg)", text: "var(--success)", bar: "var(--success)" },
    behind: { bg: "var(--warning-bg)", text: "var(--warning)", bar: "var(--warning)" },
    critical: { bg: "var(--danger-bg)", text: "var(--danger)", bar: "var(--danger)" },
  };
  const ss = statusStyle[status.status] ?? statusStyle.on_track;
  const statusLabels = { on_track: t("sp.onTrack"), behind: t("sp.behind"), critical: t("sp.critical") };

  return (
    <Card>
      <div className="flex justify-between items-center gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}><CourseTitle code={status.course_code} name_th={status.name_th} name_en={status.name_en} inline /></p>
            {status.exam_kind === "retake" && (
              <span
                className="text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap shrink-0"
                style={{ backgroundColor: "var(--bg-accent)", color: "var(--accent-text)" }}
              >
                {t("sp.examRetake")}
              </span>
            )}
          </div>
          <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
            {t("sp.daysLeft").replace("{n}", String(status.days_left))} · {status.done_tasks}/{status.total_tasks} {t("sp.tasksDone")}
          </p>
        </div>
        <span
          className="text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0"
          style={{ backgroundColor: ss.bg, color: ss.text }}
        >
          {statusLabels[status.status]}
        </span>
      </div>
      <div className="rounded-full h-1.5 mt-2" style={{ backgroundColor: "var(--border-light)" }}>
        <div className="rounded-full h-1.5 transition-all" style={{ width: `${pct}%`, backgroundColor: ss.bar }} />
      </div>
      {status.status === "critical" && status.extra_hours_needed > 0 && (
        <p className="text-xs mt-1" style={{ color: "var(--danger)" }}>
          {t("sp.extraNeeded").replace("{n}", String(status.extra_hours_needed))}
        </p>
      )}
    </Card>
  );
}

function masteryColor(score: number): string {
  if (score >= 70) return "var(--success)";
  if (score >= 40) return "var(--warning)";
  return "var(--danger)";
}

function formatShortDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = d.getUTCDate();
  const months = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  return `${day} ${months[d.getUTCMonth()]}`;
}
