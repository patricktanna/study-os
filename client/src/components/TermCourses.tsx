/**
 * "My courses this term": the picker that tells the app which courses a
 * student is actually taking. The timetable, exams, study plan and mock exams
 * show those and nothing else; until a student chooses, they are empty and
 * each shows `ChooseCoursesCard` instead.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n.tsx";
import { applyGraduatingTerm, type TermLimits } from "../termLoads.ts";
import { usePlanningChanged } from "../planningChanges.ts";
import { deleteJSON, getJSON, postJSON, putJSON, type ApiError, type RetakeExam, type RetakeOffering } from "../api.ts";
import { CourseChip } from "./CourseTitle.tsx";
import Icon from "./Icon.tsx";
import { Card, InfoTip, isTopDialog } from "./ui.tsx";
import PassedPicker from "./PassedPicker.tsx";
import { openTrackSelection } from "../trackSelection.ts";
import { ChoiceQuotaWarnings } from "./CreditWarnings.tsx";
import type { ChoiceQuotaGroup } from "../choiceQuotas.ts";
import {
  courseMatchesQuery,
  hasActiveExamDateFilter,
  isBackdropClick,
  isExamDateWithinFilter,
  isTermOptionVisible,
  optionMatchesExamDateFilter,
  pickedCoursesOutsideExamDateFilter,
  reconcileCourseDraft,
  untickPickedOutsideExamDateFilter,
} from "../coursePickerDraft.ts";
import { useCourseSearchMiss } from "../courseSearchMiss.ts";
import { entryTermRelation, normalizeEntryYear, shouldOfferPastCourses } from "../entryHistoryFlow.ts";
import type { HistorySummary } from "./PastCoursesCard.tsx";
import { minorExtraInfoKeys } from "./CurriculumControls.tsx";

const TERM_COURSES_PAGE_SIZE = 80;
/** Open the trail planner. (The event the app shell listens for; destinations.tsx imports this file, so its helper cannot be imported here.) */
const openTrail = () => window.dispatchEvent(new CustomEvent("studyos:navigate", { detail: "trail" }));
type TermCheck = { term: string; due: boolean; courses: { term_id: string; code: string; name_th: string; name_en: string | null }[] };
import { formatDate, formatShortDate, timeRange } from "../format.ts";
import TermPreview, { FitSummary, RuLink, type ExamWindows } from "./TermPreview.tsx";
import { meetings, sectionsOf } from "../termFit.ts";
import { RU_LINKS } from "../ruLinks.ts";

type Option = {
  code: string; name_th: string; name_en: string | null; category: string | null; credits?: number; group_id?: string | null; classes: string | null; note?: string | null; offering_status?: "listed" | "not_listed";
  // The final as the registrar prints it, and whether it can be taken early by e-Testing (server/src/termExams.ts).
  exam_date: string | null; exam_slot: "A" | "B" | null; exam_note: string | null; etesting: boolean; etesting_essay?: boolean;
  class_status?: 'known' | 'none' | 'unknown' | 'unverified';
  registration_warnings?: { kind: 'cohort' | 'programme'; name_th: string; name_en: string }[];
  degree_eligibility?: 'unverified';
  equivalent_to?: string;
  has_summary?: boolean;
  has_practice?: boolean;
  has_ondemand?: boolean;
  popular_open?: boolean;
  already_passed?: boolean;
};

type ReadinessFilter = "ALL" | "POPULAR_OPEN" | "SUMMARY" | "PRACTICE" | "ONDEMAND" | "ETESTING";
const ELECTIVE_GROUP_CATEGORIES = new Set(["FREE", "MAJOR_ELEC", "FACULTY_ELEC", "OTHER"]);
const readinessScore = (o: Pick<Option, "has_summary" | "has_practice" | "popular_open" | "etesting" | "has_ondemand">) =>
  (o.has_summary ? 4 : 0) + (o.has_practice ? 3 : 0) + (o.popular_open ? 2 : 0) + (o.etesting ? 1 : 0) + (o.has_ondemand ? 1 : 0);
const sortElectiveItems = <T extends Option>(items: T[]) =>
  [...items].sort((a, b) => readinessScore(b) - readinessScore(a) || a.code.localeCompare(b.code));
type CourseGroup = { id: string; category: string; name_th: string; name_en: string };
type Data = { creditLimit?: number; graduatingLimit?: number; termLimits?: TermLimits; term: string; facultyManaged?: boolean; separateSchedule?: boolean; facultyId?: string | null; chosen: string[]; chosenSections?: Record<string, string>; options: Option[]; groups?: CourseGroup[]; choiceGroups?: ChoiceQuotaGroup[]; windows: ExamWindows; planningState?: 'READY' | 'CHOOSE_TRACK' | 'UNSUPPORTED_COHORT'; programmeId?: string; trackId?: string | null };
type PickerGroup = { id: string; category: string; items: Option[]; name_th?: string; name_en?: string };

const CATEGORIES = ["GE", "CORE", "MAJOR_REQ", "MAJOR_ELEC", "FREE"];

export function CohortPlanningNotice({ chosen = 0 }: { chosen?: number }) {
  const { t } = useT();
  return <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{t(chosen > 0 ? 'tc.cohortPlanningOnly' : 'tc.cohortPlanningUnavailable')}</p>;
}

function TrackRequiredNotice({ onOpen = openTrackSelection }: { onOpen?: ()=>void }) {
  const { t }=useT();
  return <div className="space-y-2">
    <h2 className="font-semibold" style={{color:'var(--text-primary)'}}>{t('track.title')}</h2>
    <p className="text-sm" style={{color:'var(--text-secondary)'}}>{t('track.explanation')}</p>
    <button type="button" onClick={onOpen} className="rounded-xl px-4 min-h-11 text-sm font-semibold" style={{backgroundColor:'var(--accent)',color:'#fff'}}>{t('track.open')}</button>
  </div>;
}

/** Retain the source wording even when an advisory cannot interpret its conditions. */
const worthShowing = (note?: string | null): note is string => !!note?.trim();
const DAY_KEYS = ["", "cal.mon", "cal.tue", "cal.wed", "cal.thu", "cal.fri", "cal.sat", "cal.sun"];

type FailEffect = {
  failed: string[];
  movedTo: Record<string, string | null>;
  wasFinish: string | null;
  nowFinish: string | null;
  achievable: boolean;
  earliestTerm: string | null;
  aim: string | null;
  goal: { target: string; summers: boolean; maxPerTerm: number };
};

/**
 * After she says some of last term's courses were not passed: calmly, where they are in the plan
 * now and what it does to the finish, with one tap to aim for the new earliest finish when the
 * goal is out of reach. No advice on re-sits or e-Testing (owner: designed later with his partner).
 */
function FailSheet({ effect, onClose }: { effect: FailEffect; onClose: () => void }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && isTopDialog(sheet.current) && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const termName = (id: string) => { const [k, yy] = id.split("/"); return k === "S" ? t("trail.summerOf", { year: `25${yy}` }) : t("trail.termOf", { n: k, year: `25${yy}` }); };
  const aim = async () => {
    if (!effect.aim) return;
    setBusy(true);
    setFailed(false);
    try {
      await putJSON("/api/trail/goal", { ...effect.goal, target: effect.aim });
      onClose();
    } catch {
      setFailed(true); // stays open: the goal was not changed
      setBusy(false);
    }
  };
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" style={{ background: "rgba(0,0,0,0.5)" }}>
      <div ref={sheet} role="dialog" aria-modal="true" aria-label={t("tc.failTitle")} className="w-full md:max-w-lg flex flex-col rounded-t-3xl md:rounded-3xl border animate-slide-up" style={{ maxHeight: "92dvh", backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}>
        <div className="px-5 pt-5 pb-2 space-y-3 overflow-y-auto">
          <h2 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>{t("tc.failTitle")}</h2>
          <ul className="space-y-1 text-sm" style={{ color: "var(--text-secondary)" }}>
            {effect.failed.map((c) => (
              <li key={c}>
                <CourseChip code={c} className="mr-1.5" />
                {effect.movedTo[c] ? t("tc.failMovedTo", { term: termName(effect.movedTo[c]!) }) : t("tc.failSeeTrail")}
              </li>
            ))}
          </ul>
          <p className="text-sm" style={{ color: "var(--text-primary)" }}>
            {effect.achievable && effect.nowFinish
              ? effect.wasFinish && effect.wasFinish !== effect.nowFinish
                ? t("tc.failFinishMoved", { was: termName(effect.wasFinish), now: termName(effect.nowFinish) })
                : t("tc.failFinishSame", { term: termName(effect.nowFinish) })
              : effect.earliestTerm
                ? t("tc.failOutOfReach", { target: termName(effect.goal.target), earliest: termName(effect.earliestTerm) })
                : t("tc.failNoFinish")}
          </p>
        </div>
        <div className="px-5 py-3 border-t flex flex-col gap-2" style={{ borderColor: "var(--border-light)", paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
          {failed && <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>{t("trail.goalFailed")}</p>}
          {!effect.achievable && effect.aim && (
            <button onClick={() => void aim()} disabled={busy} className="w-full rounded-xl min-h-11 font-semibold disabled:opacity-50" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
              {t("trail.aimFor", { term: termName(effect.aim) })}
            </button>
          )}
          <button onClick={onClose} disabled={busy} className="w-full rounded-xl min-h-11 font-semibold border" style={!effect.achievable && effect.aim ? { borderColor: "var(--border)", color: "var(--text-primary)" } : { backgroundColor: "var(--accent)", color: "#fff", borderColor: "var(--accent)" }}>
            {t(!effect.achievable && effect.aim ? "tc.failKeep" : "tc.failOk")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Set by the app when onboarding has just finished: the picker then opens by itself, once. */
export const JUST_ONBOARDED = "studyos.justOnboarded";
/** The term for which this device has already opened the picker by itself. */
const PROMPTED = "studyos.coursesPrompted";

/**
 * The call to choose courses. It asks the server itself, and shows:
 * nothing if the student cannot choose (no catalogue for their university);
 * a card with one button while nothing is chosen; and after that nothing:
 * changing the choice is on the trail screen only ("This term", Edit courses).
 * `onChanged` runs after the picker closes, so the screen can reload.
 */
/**
 * The button that opens this term's course list again, to add or take away courses.
 * It used to be a quiet "8 courses this term ›" link, which the owner did not find.
 */
export function EditCoursesButton({
  count,
  onClick,
  disabled = false,
  compact = false,
  tourTarget = true,
}: {
  count: number;
  onClick: () => void;
  disabled?: boolean;
  compact?: boolean;
  tourTarget?: boolean;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      data-tour={tourTarget ? "trail-courses-btn" : undefined}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap disabled:opacity-50 ${compact ? "px-2.5 min-h-11 text-xs" : "px-3 min-h-11 text-sm"}`}
      style={{ borderColor: "var(--accent-text)", color: "var(--accent-text)" }}
    >
      <Icon name="edit" size={compact ? 13 : 15} />
      {t("tc.edit", { n: count })}
    </button>
  );
}

/** Compact trigger for editing this term's courses directly from Timetable or Exams once chosen. */
export function ManageTermCoursesButton({ onChanged }: { onChanged?: () => void }) {
  const [state, setState] = useState<{ chosen: number; options: number; needsTrack: boolean } | null>(null);
  const [choosing, setChoosing] = useState(false);

  const load = useCallback(() => {
    getJSON<Data>("/api/term-courses")
      .then((d) => setState({ chosen: d.chosen.length, options: d.options.length, needsTrack: d.planningState === "CHOOSE_TRACK" }))
      .catch(() => setState(null));
  }, []);

  useEffect(() => { load(); }, [load]);
  usePlanningChanged(() => { if (!choosing) load(); });

  if (!state || state.needsTrack || state.options === 0 || state.chosen === 0) return null;

  return (
    <>
      <EditCoursesButton count={state.chosen} onClick={() => setChoosing(true)} />
      {choosing && (
        <TermCoursesPicker
          onClose={() => {
            setChoosing(false);
            load();
            onChanged?.();
          }}
        />
      )}
    </>
  );
}

export function ChooseCoursesCard({ onChanged, onTrail = false }: { onChanged?: () => void; /** On the trail screen itself: no prompt or button, since the screen has its own "this term" card; only the new-term question. */ onTrail?: boolean }) {
  const { t, lang } = useT();
  const [state, setState] = useState<{ chosen: number; options: number; planningAvailable: boolean; needsTrack: boolean } | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [returning, setReturning] = useState<"earlier" | "older" | undefined>(undefined);
  // After the new-term answer, when something was not passed: what that changed in the plan.
  const [effect, setEffect] = useState<FailEffect | null>(null);
  // A new term has started: first ask which of last term's courses were passed.
  const [check, setCheck] = useState<TermCheck | null>(null);
  const [kept, setKept] = useState<Set<string>>(new Set());
  const load = useCallback(
    async () => {
      const c = await getJSON<TermCheck>("/api/trail/term-check").catch(() => null);
      if (c?.due) { setCheck(c); setKept(new Set(c.courses.map((x) => x.code))); return; }
      setCheck(null);
      return Promise.all([
        getJSON<Data>("/api/term-courses"),
        getJSON<{ entry_year?: string | null; entry_term?: string | null; curriculum_support?: { status: string } }>("/api/profile"),
      ]).then(([d, profile]) => {
          const planningAvailable = d.planningState !== 'UNSUPPORTED_COHORT' && profile.curriculum_support?.status !== "unsupported_cohort";
          const needsTrack=d.planningState==='CHOOSE_TRACK';
          setState({ chosen: d.chosen.length, options: d.options.length, planningAvailable, needsTrack });
          if (needsTrack) {
            setChoosing(false); setReturning(undefined);
            try { sessionStorage.removeItem(JUST_ONBOARDED); } catch { /* storage is optional */ }
            return;
          }
          // Nobody should have to find the button: with nothing chosen, the picker opens by
          // itself straight after onboarding, and once per term on a device that has not
          // shown it yet (a student who onboarded before this existed). After that, the card.
          // Not on the trail screen, which shows no picker of its own here: there the flags are
          // left for the next screen that does.
          if (onTrail) return;
          let fresh = false, shown = true;
          try {
            fresh = sessionStorage.getItem(JUST_ONBOARDED) === "1";
            sessionStorage.removeItem(JUST_ONBOARDED);
            shown = localStorage.getItem(PROMPTED) === d.term;
          } catch { /* ok */ }
          if (d.chosen.length === 0 && d.options.length > 0 && (fresh || !shown)) {
            setChoosing(true);
            try { localStorage.setItem(PROMPTED, d.term); } catch { /* ok */ }
            // Straight after onboarding, someone who started before this term has passed courses
            // already: the picker asks for those first, so the plan does not suggest them again.
            if (fresh) {
              getJSON<{ count: number }>("/api/trail/history/summary").then(history => {
                if (history.count > 0) return;
                if (entryTermRelation(profile.entry_year, profile.entry_term, d.term) === 'prior') {
                  setReturning((normalizeEntryYear(profile.entry_year) ?? 2565) < 2565 ? 'older' : 'earlier');
                }
              }).catch(() => {});
            }
          }
        })
        .catch(() => setState(null));
    },
    [onTrail],
  );
  useEffect(() => { load(); }, [load]);
  usePlanningChanged(() => { if (!check && !choosing) void load(); });

  if (check) {
    const answer = async () => {
      const r = await postJSON<{ effect: FailEffect | null }>("/api/trail/term-check", { codes: [...kept] }).catch(() => null);
      if (r?.effect && r.effect.failed.length > 0) { setCheck(null); setEffect(r.effect); return; }
      await load();
      onChanged?.();
    };
    return createPortal(
      <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" style={{ background: "rgba(0,0,0,0.5)" }}>
        <div role="dialog" aria-modal="true" aria-label={t("tc.newTermTitle", { term: check.term })} className="w-full md:max-w-lg flex flex-col rounded-t-3xl md:rounded-3xl border animate-slide-up" style={{ maxHeight: "92dvh", backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}>
          <div className="px-5 pt-5">
            <h2 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>{t("tc.newTermTitle", { term: check.term })}</h2>
            <p className="text-sm mt-0.5" style={{ color: "var(--text-secondary)" }}>{t("tc.newTermHint")}</p>
          </div>
          <ul className="pick-list flex-1 overflow-y-auto px-3 py-2">
            {check.courses.map((c) => {
              const on = kept.has(c.code);
              return (
                <li key={c.code}>
                  <button
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => setKept((k) => { const n = new Set(k); if (n.has(c.code)) n.delete(c.code); else n.add(c.code); return n; })}
                    className="pick-row"
                  >
                    <span className="mt-0.5 w-6 h-6 shrink-0 rounded-md flex items-center justify-center" style={{ border: `2px solid ${on ? "var(--accent)" : "var(--text-tertiary)"}`, backgroundColor: on ? "var(--accent)" : "transparent", color: "#fff" }}>
                      {on && <Icon name="check" size={14} />}
                    </span>
                    <span className="flex-1 min-w-0 text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                      <CourseChip code={c.code} className="mr-1.5" />
                      {lang === "en" && c.name_en ? c.name_en : (c.name_th || c.name_en)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="px-5 py-3 border-t" style={{ borderColor: "var(--border-light)", paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
            <button onClick={answer} className="w-full rounded-xl min-h-11 font-semibold" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
              {t("tc.newTermSave", { n: kept.size })}
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );
  }
  if (effect) {
    return <FailSheet effect={effect} onClose={async () => { setEffect(null); await load(); onChanged?.(); }} />;
  }
  if (!state || onTrail) return null;
  if (state.needsTrack) return <Card><TrackRequiredNotice /></Card>;
  if(state.options===0)return null;
  return (
    <>
      {!state.planningAvailable && <Card>
        <CohortPlanningNotice chosen={state.chosen} />
        <div className="mt-3"><EditCoursesButton count={state.chosen} onClick={()=>setChoosing(true)} /></div>
      </Card>}
      {state.planningAvailable && state.chosen === 0 ? (
        <Card>
          <div className="flex items-start gap-3">
            <Icon name="graduationCap" size={22} style={{ color: "var(--accent-2, var(--accent-text))", marginTop: 2 }} />
            <div className="flex-1 min-w-0 space-y-2">
              <p className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("tc.promptTitle")}</p>
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("tc.prompt")}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setChoosing(true)}
                  className="rounded-xl px-4 min-h-11 text-sm font-semibold"
                  style={{ backgroundColor: "var(--accent)", color: "#fff" }}
                >
                  {t("tc.choose")}
                </button>
                {!onTrail && (
                  <button
                    onClick={openTrail}
                    className="rounded-xl border px-4 min-h-11 text-sm font-semibold inline-flex items-center gap-1.5"
                    style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
                  >
                    <Icon name="flag" size={15} />
                    {t("tc.trail")}
                  </button>
                )}
              </div>
            </div>
          </div>
        </Card>
      ) : null}
      {choosing && (
        <TermCoursesPicker
          returning={returning}
          onClose={() => {
            setChoosing(false);
            setReturning(undefined);
            load();
            onChanged?.();
          }}
        />
      )}
    </>
  );
}

/**
 * `returning`: set when the picker opens straight after onboarding for a student whose entry year
 * is before this term's ("earlier"), or before 2565 ("older": ID 62-64 follow an older curriculum
 * the app does not have, docs/OPEN_ITEMS.md). Then the passed courses come first.
 */
export default function TermCoursesPicker({ onClose, returning, inline = false }: { onClose: () => void; returning?: "earlier" | "older"; inline?: boolean }) {
  const { t, lang } = useT();
  const [data, setData] = useState<Data | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sections, setSections] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [showPassed, setShowPassed] = useState(false);
  const [readinessFilter, setReadinessFilter] = useState<ReadinessFilter>("ALL");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedWarnings, setSavedWarnings] = useState<{ code: string; reasons: string[]; kind?: string }[]>([]);
  // What the trail planner would take this term. Shown first, and already ticked when
  // nothing is chosen yet, so choosing can be one tap on Save.
  const [suggested, setSuggested] = useState<string[]>([]);
  const loadVersion = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const pendingRetakesRef = useRef<Set<string>>(new Set());
  const hasLoaded = useRef(false);
  const picksEdited = useRef(false);
  const loadedTrack=useRef<string|null>(null);
  const [markingPassed, setMarkingPassed] = useState(false);
  const [historyAvailable, setHistoryAvailable] = useState(false);
  // The term preview (TermPreview.tsx): how the ticked courses' week and finals look.
  const [previewing, setPreviewing] = useState(false);
  // Pending retake-only courses ("ลงสอบซ่อม (สอบอย่างเดียว)") and official ซ่อม 1/69 schedule lookup.
  const [retakes, setRetakes] = useState<RetakeExam[]>([]);
  const [retakeOfferings, setRetakeOfferings] = useState<Record<string, RetakeOffering>>({});
  const [retakeCycle, setRetakeCycle] = useState("ซ่อม 1/69");
  const [retakeBusyCode, setRetakeBusyCode] = useState<string | null>(null);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [graduatingDraft, setGraduatingDraft] = useState(false);
  const [baseTermLimits, setBaseTermLimits] = useState<TermLimits>({});
  const initialGraduating = useRef(false);
  const [examFrom, setExamFrom] = useState("");
  const [excludedExamDates, setExcludedExamDates] = useState<Set<string>>(() => new Set());
  const [showExamFilter, setShowExamFilter] = useState(false);
  const [untickedOutsideCount, setUntickedOutsideCount] = useState(0);
  const [visibleLimit, setVisibleLimit] = useState(TERM_COURSES_PAGE_SIZE);
  useEffect(() => { setVisibleLimit(TERM_COURSES_PAGE_SIZE); }, [query, onlyPicked, readinessFilter, showPassed, examFrom, excludedExamDates]);
  useEffect(() => { setUntickedOutsideCount(0); }, [examFrom, excludedExamDates]);
  const pickedCourses = useMemo(
    () => (data?.options ?? []).filter((o) => picked.has(o.code)).map((o) => ({ ...o, section: sections[o.code] ?? null })),
    [data, picked, sections],
  );
  const pendingRetakeByCode = useMemo(() => new Map(retakes.filter((r) => r.status === "PENDING").map((r) => [r.course_code, r])), [retakes]);
  const pendingRetakeCodes = useMemo(() => new Set(pendingRetakeByCode.keys()), [pendingRetakeByCode]);
  const hiddenPassedCount = useMemo(
    () => (data?.options ?? []).filter((o) => o.already_passed && !picked.has(o.code) && !pendingRetakeByCode.has(o.code)).length,
    [data, picked, pendingRetakeByCode],
  );
  const availableExamDates = useMemo(() => {
    const dates = new Set<string>();
    for (const o of data?.options ?? []) {
      if (o.exam_date) dates.add(o.exam_date);
    }
    return [...dates].sort();
  }, [data]);
  const examDateFilter = useMemo(
    () => ({ examFrom, excludedDates: excludedExamDates }),
    [examFrom, excludedExamDates],
  );
  const examDateFilterActive = hasActiveExamDateFilter(examDateFilter);
  const chipExamDates = useMemo(
    () => availableExamDates.filter((d) => !examFrom || d >= examFrom || excludedExamDates.has(d)),
    [availableExamDates, examFrom, excludedExamDates],
  );
  const resetExamDateFilter = useCallback(() => {
    setExamFrom("");
    setExcludedExamDates(new Set());
  }, []);
  const toggleExcludedExamDate = useCallback((iso: string) => {
    setExcludedExamDates((prev) => {
      const next = new Set(prev);
      if (next.has(iso)) next.delete(iso);
      else next.add(iso);
      return next;
    });
  }, []);
  const pickedOutsideExamFilter = useMemo(
    () => pickedCoursesOutsideExamDateFilter(data?.options ?? [], examDateFilter, picked),
    [data, examDateFilter, picked],
  );
  const untickPickedOutsideExamFilter = useCallback(() => {
    if (pickedOutsideExamFilter.length === 0) return;
    picksEdited.current = true;
    setHintDismissed(true);
    setPicked((prev) => untickPickedOutsideExamDateFilter(prev, data?.options ?? [], examDateFilter));
    setUntickedOutsideCount(pickedOutsideExamFilter.length);
  }, [pickedOutsideExamFilter.length, data, examDateFilter]);

  const load = useCallback((preservePicks = false) => {
    const version = ++loadVersion.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
    setError("");
    const termReq = getJSON<Data>("/api/term-courses", { signal: controller.signal })
      .finally(() => window.clearTimeout(timeoutId));
    const termStateReq = termReq.then((d) => {
      if (version !== loadVersion.current) return null;
      const offered = new Set(d.options.map((o) => o.code));
      const trackKey = `${d.programmeId ?? ""}/${d.trackId ?? ""}`;
      const resetPicks = !preservePicks || !hasLoaded.current || !picksEdited.current || loadedTrack.current !== trackKey;
      setData(d);
      const normalLimit = d.creditLimit ?? (d.term.startsWith("S/") ? 9 : 22);
      const limits = d.termLimits ?? {};
      const isGrad = (limits[d.term] ?? 0) > normalLimit;
      setBaseTermLimits(limits);
      if (resetPicks) {
        setPicked(new Set(d.chosen));
        setSections(d.chosenSections ?? {});
        setGraduatingDraft(isGrad);
        initialGraduating.current = isGrad;
        picksEdited.current = false;
        setUntickedOutsideCount(0);
      } else {
        setPicked((previous) => reconcileCourseDraft(previous, offered));
      }
      hasLoaded.current = true;
      loadedTrack.current = trackKey;
      return {
        d,
        offered,
        alreadyPassed: new Set(d.options.filter((o) => o.already_passed).map((o) => o.code)),
        applySuggested: resetPicks && d.chosen.length === 0,
      };
    });
    termStateReq.catch((err) => {
      if (version !== loadVersion.current) return;
      setError((err as ApiError)?.code === "OFFLINE" ? (err as ApiError).error : t("status.error"));
    });

    getJSON<{ codes: string[] }>("/api/trail/suggested", { signal: controller.signal })
      .catch(() => ({ codes: [] as string[] }))
      .then(async (s) => {
        const state = await termStateReq.catch(() => null);
        if (!state || version !== loadVersion.current) return;
        const mine = s.codes.filter((c) => state.offered.has(c));
        setSuggested(mine);
        if (state.applySuggested && !picksEdited.current) {
          setPicked(new Set(mine.filter((c) => !pendingRetakesRef.current.has(c) && !state.alreadyPassed.has(c))));
        }
      });

    getJSON<HistorySummary>("/api/trail/history/summary", { signal: controller.signal })
      .catch(() => null)
      .then((history) => {
        if (version !== loadVersion.current || !history) return;
        setHistoryAvailable(shouldOfferPastCourses(history.entryYear, history.entryTerm, history.currentTerm, history.count));
      });

    getJSON<{ cycle?: string; retakes: RetakeExam[] }>("/api/retake-exams", { signal: controller.signal })
      .catch(() => ({ cycle: undefined as string | undefined, retakes: [] as RetakeExam[] }))
      .then(async (rt) => {
        if (version !== loadVersion.current) return;
        const list = rt.retakes ?? [];
        setRetakes(list);
        const pendingSet = new Set(list.filter((r) => r.status === "PENDING").map((r) => r.course_code));
        pendingRetakesRef.current = pendingSet;
        if (rt.cycle) setRetakeCycle((prev) => prev || rt.cycle!);
        const state = await termStateReq.catch(() => null);
        if (state && version === loadVersion.current && state.applySuggested && !picksEdited.current && pendingSet.size > 0) {
          setPicked((prev) => {
            let changed = false;
            const next = new Set<string>();
            for (const c of prev) {
              if (pendingSet.has(c)) changed = true;
              else next.add(c);
            }
            return changed ? next : prev;
          });
        }
      });

    getJSON<{ cycle?: string; offerings: Record<string, RetakeOffering> }>("/api/retake-offerings", { signal: controller.signal })
      .catch(() => ({ cycle: undefined as string | undefined, offerings: {} as Record<string, RetakeOffering> }))
      .then((ro) => {
        if (version !== loadVersion.current) return;
        setRetakeOfferings(ro.offerings ?? {});
        if (ro.cycle) setRetakeCycle(ro.cycle);
      });
  }, [t]);
  useEffect(() => {
    load();
    return () => {
      loadVersion.current++;
      abortRef.current?.abort();
    };
  }, [load]);
  // A refreshed recommendation must not overwrite courses already ticked in this open editor.
  usePlanningChanged(() => { if (!busy) load(true); });

  // Escape closes the picker only when it is on top (not under the preview or the passed list).
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && isTopDialog(sheet.current) && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const readinessChips = useMemo(() => {
    const opts = data?.options ?? [];
    const items: { id: ReadinessFilter; label: string }[] = [];
    if (opts.some((o) => o.popular_open)) items.push({ id: "POPULAR_OPEN", label: t("tc.readinessFilterSuggested") });
    if (opts.some((o) => o.has_summary)) items.push({ id: "SUMMARY", label: t("tc.readinessFilterSummary") });
    if (opts.some((o) => o.has_practice)) items.push({ id: "PRACTICE", label: t("tc.readinessFilterPractice") });
    if (opts.some((o) => o.has_ondemand)) items.push({ id: "ONDEMAND", label: t("tc.readinessFilterOndemand") });
    if (opts.some((o) => o.etesting)) items.push({ id: "ETESTING", label: t("tc.readinessFilterEtesting") });
    return items.length > 0 ? [{ id: "ALL" as const, label: t("tc.readinessFilterAll") }, ...items] : [];
  }, [data, t]);

  const { searchMatches, examFilteredOutCount } = useMemo(() => {
    const options = data?.options ?? [];
    const q = query.trim();
    const matched: Option[] = [];
    let hiddenByExam = 0;
    for (const o of options) {
      if (q && !courseMatchesQuery(o, q)) continue;
      if (readinessFilter === "POPULAR_OPEN" && !o.popular_open) continue;
      if (readinessFilter === "SUMMARY" && !o.has_summary) continue;
      if (readinessFilter === "PRACTICE" && !o.has_practice) continue;
      if (readinessFilter === "ONDEMAND" && !o.has_ondemand) continue;
      if (readinessFilter === "ETESTING" && !o.etesting) continue;
      if (!isTermOptionVisible(o, { query: q, showPassed, picked, pendingRetakes: pendingRetakeCodes })) continue;
      if (!optionMatchesExamDateFilter(o, examDateFilter, { picked, pendingRetakes: pendingRetakeCodes })) {
        hiddenByExam++;
        continue;
      }
      matched.push(o);
    }
    return { searchMatches: matched, examFilteredOutCount: hiddenByExam };
  }, [data, query, readinessFilter, showPassed, picked, pendingRetakeCodes, examDateFilter]);

  const groups = useMemo<PickerGroup[]>(() => {
    const list = onlyPicked
      ? searchMatches.filter((o) => picked.has(o.code) || pendingRetakeByCode.has(o.code))
      : searchMatches;
    if (data?.groups) {
      const groupIds = new Set(data.groups.map((g) => g.id));
      const byGroup = new Map<string, Option[]>();
      const otherOffered: Option[] = [];
      const unlisted: Option[] = [];
      for (const o of list) {
        if (o.group_id && groupIds.has(o.group_id)) {
          let bucket = byGroup.get(o.group_id);
          if (!bucket) { bucket = []; byGroup.set(o.group_id, bucket); }
          bucket.push(o);
        } else if (o.offering_status === "not_listed") {
          unlisted.push(o);
        } else {
          otherOffered.push(o);
        }
      }
      const own = data.groups.map((group) => {
        const items = byGroup.get(group.id) ?? [];
        return { ...group, items: ELECTIVE_GROUP_CATEGORIES.has(group.category) ? sortElectiveItems(items) : items };
      });
      return [
        ...own,
        { id: "OTHER", category: "OTHER", name_th: "วิชาอื่นที่เปิดสอน", name_en: "Other offered courses", items: sortElectiveItems(otherOffered) },
        { id: "UNLISTED", category: "UNLISTED", name_th: "วิชาที่เคยเลือก แต่ไม่พบในประกาศเปิดสอนเทอมนี้", name_en: "Previously selected, not listed this term", items: unlisted },
      ].filter((group) => group.items.length > 0);
    }
    // Legacy degrees retain their existing group layout.
    const suggestedSet = new Set(suggested);
    const fromTrail: Option[] = [];
    const byCat = new Map<string, Option[]>();
    const other: Option[] = [];
    for (const o of list) {
      if (suggestedSet.has(o.code)) {
        fromTrail.push(o);
      } else if (o.category && CATEGORIES.includes(o.category)) {
        let bucket = byCat.get(o.category);
        if (!bucket) { bucket = []; byCat.set(o.category, bucket); }
        bucket.push(o);
      } else {
        other.push(o);
      }
    }
    return [
      { id: "TRAIL", category: "TRAIL", items: fromTrail },
      ...CATEGORIES.map((c) => {
        const items = byCat.get(c) ?? [];
        return { id: c, category: c, items: ELECTIVE_GROUP_CATEGORIES.has(c) ? sortElectiveItems(items) : items };
      }),
      { id: "OTHER", category: "OTHER", items: sortElectiveItems(other) },
    ].filter((g) => g.items.length > 0);
  }, [data, searchMatches, onlyPicked, onlyPicked ? picked : null, onlyPicked ? pendingRetakeByCode : null, suggested]);

  const { visibleGroups, totalFilteredItems, renderedItems } = useMemo(() => {
    const total = groups.reduce((n, g) => n + g.items.length, 0);
    if (onlyPicked || total <= visibleLimit) {
      return { visibleGroups: groups, totalFilteredItems: total, renderedItems: total };
    }
    const capped: PickerGroup[] = [];
    let remaining = visibleLimit;
    let rendered = 0;
    for (const g of groups) {
      if (remaining <= 0) break;
      const items = g.items.length <= remaining ? g.items : g.items.slice(0, remaining);
      capped.push({ ...g, totalCount: g.items.length, items } as PickerGroup & { totalCount?: number });
      remaining -= items.length;
      rendered += items.length;
    }
    return { visibleGroups: capped, totalFilteredItems: total, renderedItems: rendered };
  }, [groups, onlyPicked, visibleLimit]);

  useCourseSearchMiss("term_courses", query, groups.length, Boolean(data) && !onlyPicked);

  function toggle(code: string) {
    picksEdited.current = true;
    setHintDismissed(true);
    setUntickedOutsideCount(0);
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function toggleRetakeOnly(code: string) {
    setRetakeBusyCode(code);
    setError("");
    try {
      const existing = pendingRetakeByCode.get(code);
      if (existing) {
        const res = await deleteJSON<{ retakes: RetakeExam[] }>(`/api/retake-exams/${existing.id}`);
        setRetakes(res.retakes);
      } else {
        const res = await postJSON<{ retakes: RetakeExam[] }>("/api/retake-exams", {
          course_code: code,
          original_term_id: "1/69",
          retake_cycle: retakeCycle,
          switch_from_regular: true,
        });
        setRetakes(res.retakes);
        setHintDismissed(true);
        // Retake-only hides class times from the timetable: uncheck from regular plan_items immediately.
        if (picked.has(code)) {
          picksEdited.current = true;
          setPicked((p) => { const next = new Set(p); next.delete(code); return next; });
        }
        setData((prev) => prev ? { ...prev, chosen: prev.chosen.filter((c) => c !== code) } : prev);
      }
    } catch (e) {
      setError((e as ApiError)?.error ?? t("status.error"));
    } finally {
      setRetakeBusyCode(null);
    }
  }

  /** "1 08:30-11:00;3 13:00-15:00" -> "Mon 08:30–11:00, Wed 13:00–15:00" */
  /** "1 08:30-11:00|SEC. 1;3 13:00-15:00|" -> "Mon 08:30–11:00 (SEC. 1), Wed 13:00–15:00" */
  const when = (course: Option) =>
    course.classes
      ? course.classes.split(";").map((c) => {
          const [slot, kind = ""] = c.split("|");
          const [day, time] = slot.split(" ");
          const [start, end] = time.split("-");
          return `${t(DAY_KEYS[Number(day)] ?? "")} ${timeRange(start, end)}${/^SEC\b/i.test(kind) ? ` (${kind})` : ""}`;
        }).join(", ")
      : t(course.class_status === 'none' ? 'week.noScheduledLecture' : 'tc.lectureUnknown');

  const pickedCredits = (data?.options ?? []).reduce((sum, course) => sum + (picked.has(course.code) ? course.credits ?? 0 : 0), 0);
  const normalCreditLimit = data?.creditLimit ?? (data?.term.startsWith("S/") ? 9 : 22);
  const graduatingCreditCap = data?.graduatingLimit ?? (data?.term.startsWith("S/") ? 18 : 30);
  const effectiveGraduatingCap = (baseTermLimits[data?.term ?? ""] ?? 0) > normalCreditLimit
    ? Math.min(graduatingCreditCap, baseTermLimits[data!.term])
    : graduatingCreditCap;

  function chooseSection(code: string, sec: string) {
    picksEdited.current = true;
    setSections((prev) => {
      const next = { ...prev };
      if (next[code] === sec) delete next[code];
      else next[code] = sec;
      return next;
    });
  }

  async function save() {
    if(data?.planningState==='CHOOSE_TRACK')return;
    setBusy(true);
    setError("");
    setSavedWarnings([]);
    const pickedSections: Record<string, string> = {};
    for (const code of picked) {
      if (sections[code]) pickedSections[code] = sections[code];
    }
    try {
      const res = await putJSON<{ warnings?: { code: string; reasons: string[]; kind?: string }[] }>("/api/term-courses", { codes: [...picked], sections: pickedSections });
      if (data && graduatingDraft !== initialGraduating.current && (!graduatingDraft || pickedCredits <= graduatingCreditCap)) {
        const nextLimits = applyGraduatingTerm(
          baseTermLimits,
          data.term,
          graduatingDraft,
          normalCreditLimit,
          normalCreditLimit,
          graduatingCreditCap,
          graduatingCreditCap,
        );
        await putJSON("/api/trail/term-limits", { termLimits: nextLimits });
        setBaseTermLimits(nextLimits);
        initialGraduating.current = graduatingDraft;
      }
      const eligibility = (res?.warnings ?? []).filter(w => w.kind !== "credit_limit");
      if (eligibility.length > 0) {
        setSavedWarnings(eligibility);
        setBusy(false);
        return;
      }
      onClose();
    } catch (e) {
      setError((e as ApiError)?.error ?? t("status.error"));
      setBusy(false);
    }
  }

  const content = (
    <div
      ref={sheet}
      role={inline ? undefined : "dialog"}
      aria-modal={inline ? undefined : true}
      aria-label={inline ? undefined : t("tc.title")}
      onClick={inline ? undefined : (e) => e.stopPropagation()}
      className={
        inline
          ? "w-full flex flex-col rounded-2xl border"
          : "w-full md:max-w-2xl flex flex-col overflow-hidden rounded-t-3xl md:rounded-3xl border animate-slide-up"
      }
      style={
        inline
          ? { backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }
          : { height: "min(92dvh, 780px)", backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }
      }
    >
        <div className="shrink-0 flex items-start justify-between gap-2 px-5 pt-4 md:pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>{t("tc.title")}</h2>
            <p className="text-sm mt-0.5" style={{ color: "var(--text-secondary)" }}>{t("tc.hint", { term: data?.term ?? "" })}</p>
            {/* Termtrail plans; the university registers. Say so, and point to how. */}
            <p className="text-xs mt-0.5 flex flex-wrap items-center gap-x-2" style={{ color: "var(--text-tertiary)" }}>
              {data?.facultyManaged ? t(data.separateSchedule && data.facultyId === "fac-pol" ? "tc.facultyManagedPolSpecial" : data.separateSchedule && data.facultyId === "fac-law" ? "tc.facultyManagedLawSpecial" : data.facultyId === "fac-nurs" ? "tc.facultyManagedNurs" : data.facultyId === "fac-iis" ? "tc.facultyManagedIis" : data.facultyId === "fac-finearts" ? "tc.facultyManagedFineArts" : data.facultyId === "fac-opto" ? "tc.facultyManagedOpto" : "tc.facultyManagedEng") : <>{t("tc.notRegistering")} <RuLink href={RU_LINKS.REGISTER_GUIDE}>{t("link.registerCourses")}</RuLink></>}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0 -mt-1 -mr-2">
            <InfoTip label={t("tc.infoAria")}>{t("tc.infoBody")}</InfoTip>
            <button onClick={onClose} aria-label={t("uni.close")} className="w-11 h-11 shrink-0 flex items-center justify-center rounded-full" style={{ color: "var(--text-secondary)" }}>
              <Icon name="x" size={20} />
            </button>
          </div>
        </div>

        {data && !hintDismissed && !returning && ((data.chosen.length === 0 && suggested.length > 0) || data.chosen.length > 0) && (
          <div className="shrink-0 mx-5 mt-2 rounded-xl px-3 py-2 text-xs flex items-start justify-between gap-2" style={{ backgroundColor: "var(--bg-accent)", color: "var(--text-primary)" }}>
            <span>{data.chosen.length === 0 ? t("tc.prefillHint") : t("tc.editHint", { n: data.chosen.length })}</span>
            <button type="button" onClick={() => setHintDismissed(true)} aria-label={t("tc.dismissHint")} className="shrink-0 opacity-70 hover:opacity-100">
              <Icon name="x" size={14} />
            </button>
          </div>
        )}

        {returning && (
          <div className="shrink-0 mx-5 mt-2 rounded-xl px-3 py-2 text-sm space-y-2" style={{ backgroundColor: "var(--bg-accent)", color: "var(--text-primary)" }}>
            <p>{t("tc.returning")}</p>
            {returning === "older" && <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{t("tc.olderCurriculum")}</p>}
            <button onClick={() => setMarkingPassed(true)} className="rounded-lg px-3 min-h-11 text-sm font-semibold" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
              {t("tc.returningButton")}
            </button>
          </div>
        )}

        {data?.planningState==='UNSUPPORTED_COHORT' && <div className="shrink-0 px-5 pt-2"><CohortPlanningNotice chosen={picked.size} /></div>}
        {data?.planningState!=='CHOOSE_TRACK' && <div className="shrink-0 px-5 pt-2.5 pb-1.5 flex gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("tc.search")}
            aria-label={t("tc.search")}
            className="flex-1 min-w-0 rounded-xl border px-3 py-2.5 min-h-11"
            style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-primary)" }}
          />
          <button
            onClick={() => { setHintDismissed(true); setOnlyPicked((v) => !v); }}
            aria-pressed={onlyPicked}
            className="shrink-0 rounded-xl border px-3 min-h-11 text-sm font-medium"
            style={{
              borderColor: onlyPicked ? "var(--accent-text)" : "var(--border)",
              backgroundColor: onlyPicked ? "var(--accent-light)" : "transparent",
              color: "var(--text-primary)",
            }}
          >
            {t("tc.picked", { n: picked.size })}
          </button>
        </div>}

        {data?.planningState!=='CHOOSE_TRACK' && readinessChips.length > 0 && (
          <div className="shrink-0 px-5 pb-2 flex items-center gap-1.5 overflow-x-auto">
            {readinessChips.map((chip) => {
              const active = readinessFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setReadinessFilter(chip.id)}
                  aria-pressed={active}
                  className="shrink-0 rounded-full px-3 py-1 text-xs font-medium border transition-colors"
                  style={{
                    backgroundColor: active ? "var(--accent)" : "var(--bg-base)",
                    borderColor: active ? "var(--accent)" : "var(--border-light)",
                    color: active ? "#fff" : "var(--text-secondary)",
                  }}
                >
                  {chip.label}
                </button>
              );
            })}
            <InfoTip label={t("tc.readinessInfoAria")} align="right">
              {t("tc.readinessInfoBody")}
            </InfoTip>
          </div>
        )}

        {data && data.planningState !== "CHOOSE_TRACK" && ((!onlyPicked && !query.trim() && hiddenPassedCount > 0) || availableExamDates.length > 0 || examDateFilterActive) && (
          <div className="shrink-0 px-5 pb-2 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {!onlyPicked && !query.trim() && hiddenPassedCount > 0 && (
                <button
                  type="button"
                  data-passed-courses-toggle
                  aria-pressed={showPassed}
                  onClick={() => setShowPassed((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                  style={{
                    borderColor: showPassed ? "var(--accent-text)" : "var(--border-light)",
                    backgroundColor: showPassed ? "var(--accent-light)" : "var(--bg-base)",
                    color: showPassed ? "var(--accent-text)" : "var(--text-secondary)",
                  }}
                >
                  <span>
                    {showPassed ? t("tc.hidePassed") : t("tc.showPassed", { n: hiddenPassedCount })}
                  </span>
                  <Icon
                    name="chevronDown"
                    size={13}
                    className={showPassed ? "rotate-180 transition-transform" : "transition-transform"}
                  />
                </button>
              )}
              {(availableExamDates.length > 0 || examDateFilterActive) && (
                <button
                  type="button"
                  data-exam-date-filter-toggle
                  aria-expanded={showExamFilter}
                  aria-pressed={examDateFilterActive}
                  onClick={() => setShowExamFilter((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                  style={{
                    borderColor: examDateFilterActive || showExamFilter ? "var(--accent-text)" : "var(--border-light)",
                    backgroundColor: examDateFilterActive ? "var(--accent-light)" : "var(--bg-base)",
                    color: examDateFilterActive ? "var(--accent-text)" : "var(--text-secondary)",
                  }}
                >
                  <Icon name="calendar" size={13} />
                  <span>
                    {examDateFilterActive
                      ? [
                          examFrom ? t("tc.examDateFromChip", { date: formatDate(examFrom, lang) }) : "",
                          excludedExamDates.size > 0 ? t("tc.examDateExcludedChip", { n: excludedExamDates.size }) : "",
                        ].filter(Boolean).join(" · ")
                      : t("tc.examDateFilter")}
                  </span>
                  <Icon
                    name="chevronDown"
                    size={13}
                    className={showExamFilter ? "rotate-180 transition-transform" : "transition-transform"}
                  />
                </button>
              )}
              {examDateFilterActive && (
                <button
                  type="button"
                  data-exam-date-filter-reset
                  onClick={resetExamDateFilter}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium"
                  style={{ borderColor: "var(--border-light)", color: "var(--text-secondary)" }}
                >
                  <Icon name="x" size={12} />
                  <span>{t("tc.examDateResetShort")}</span>
                </button>
              )}
            </div>

            {showExamFilter && availableExamDates.length > 0 && (
              <div
                data-exam-date-filter-panel
                className="rounded-xl border p-2.5 space-y-2"
                style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                    <span>{t("tc.examDateFromLabel")}</span>
                    <InfoTip label={t("tc.examDateInfoAria")} align="left">
                      {t("tc.examDateInfoBody")}
                    </InfoTip>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={t("tc.examDateFromLabel")}
                      data-exam-date-from-select
                      value={examFrom}
                      onChange={(e) => setExamFrom(e.target.value)}
                      className="rounded-lg border px-2.5 py-1 text-xs min-h-8"
                      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                    >
                      <option value="">{t("tc.examDateAny")}</option>
                      {availableExamDates.map((d) => (
                        <option key={d} value={d}>{formatDate(d, lang)}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {chipExamDates.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                      {t("tc.examDateExcludeLabel")}
                    </p>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {chipExamDates.map((d) => {
                        const excluded = excludedExamDates.has(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            data-exam-date-chip={d}
                            aria-pressed={excluded}
                            onClick={() => toggleExcludedExamDate(d)}
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${excluded ? "line-through" : ""}`}
                            style={{
                              borderColor: excluded ? "var(--danger)" : "var(--border-light)",
                              backgroundColor: excluded ? "var(--warning-bg, var(--bg-surface))" : "var(--bg-surface)",
                              color: excluded ? "var(--danger)" : "var(--text-secondary)",
                            }}
                          >
                            {formatShortDate(d, lang)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {examDateFilterActive && examFilteredOutCount > 0 && (
                  <p className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                    {t("tc.examDateHiddenHint", { n: examFilteredOutCount })}
                  </p>
                )}

                {examDateFilterActive && pickedOutsideExamFilter.length > 0 && (
                  <div
                    data-exam-outside-picked-notice
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
                    style={{
                      borderColor: "var(--amber-text)",
                      backgroundColor: "var(--warning-bg, var(--bg-surface))",
                      color: "var(--amber-text)",
                    }}
                  >
                    <span className="min-w-0 flex-1">
                      {t("tc.examDateOutsidePickedHint", { n: pickedOutsideExamFilter.length })}
                    </span>
                    <button
                      type="button"
                      data-exam-outside-untick-all
                      onClick={untickPickedOutsideExamFilter}
                      className="shrink-0 rounded-md border px-2.5 py-1 font-semibold transition-colors"
                      style={{
                        borderColor: "var(--amber-text)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--amber-text)",
                      }}
                    >
                      {t("tc.examDateOutsideUntickAll", { n: pickedOutsideExamFilter.length })}
                    </button>
                  </div>
                )}

                {examDateFilterActive && pickedOutsideExamFilter.length === 0 && untickedOutsideCount > 0 && (
                  <p
                    data-exam-outside-unticked-feedback
                    role="status"
                    className="text-[11px] font-medium"
                    style={{ color: "var(--success, var(--accent-text))" }}
                  >
                    {t("tc.examDateOutsideUntickedDone", { n: untickedOutsideCount })}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className={inline ? "px-3 pb-3" : "flex-1 min-h-36 overflow-y-auto px-3 pb-2"}>
          {!data && !error && <p className="text-sm text-center py-8" style={{ color: "var(--text-tertiary)" }}>{t("status.connecting")}</p>}
          {!data && error && (
            <div className="py-8 px-4 text-center space-y-3">
              <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>{error}</p>
              <button
                type="button"
                onClick={() => load()}
                className="inline-flex items-center justify-center rounded-xl border px-4 min-h-11 text-sm font-semibold"
                style={{ borderColor: "var(--accent-text)", color: "var(--accent-text)" }}
              >
                {t("status.retry")}
              </button>
            </div>
          )}
          {data?.planningState==='CHOOSE_TRACK' ? <div className="px-2 py-5"><TrackRequiredNotice onOpen={()=>{onClose();openTrackSelection();}} /></div>
            : data && groups.length === 0 && (
              <div className="py-8 px-4 text-center space-y-2.5">
                <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                  {onlyPicked && query.trim() ? t("tc.noneInPicked") : t("tc.none")}
                </p>
                {!onlyPicked && query.trim() && (
                  <p className="text-xs leading-relaxed max-w-sm mx-auto" style={{ color: "var(--text-tertiary)" }}>
                    {t("tc.noneHint")}
                  </p>
                )}
                {onlyPicked && (
                  <button
                    type="button"
                    onClick={() => setOnlyPicked(false)}
                    className="inline-flex items-center justify-center rounded-xl border px-3.5 min-h-10 text-sm font-medium"
                    style={{ borderColor: "var(--accent-text)", color: "var(--accent-text)" }}
                  >
                    {t("tc.searchAll")}
                  </button>
                )}
                {!onlyPicked && !query.trim() && !showPassed && hiddenPassedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPassed(true)}
                    className="inline-flex items-center justify-center rounded-xl border px-3.5 min-h-10 text-sm font-medium"
                    style={{ borderColor: "var(--accent-text)", color: "var(--accent-text)" }}
                  >
                    {t("tc.showPassed", { n: hiddenPassedCount })}
                  </button>
                )}
                {examDateFilterActive && (
                  <button
                    type="button"
                    onClick={resetExamDateFilter}
                    className="inline-flex items-center justify-center rounded-xl border px-3.5 min-h-10 text-sm font-medium"
                    style={{ borderColor: "var(--accent-text)", color: "var(--accent-text)" }}
                  >
                    {t("tc.examDateReset")}
                  </button>
                )}
              </div>
            )}
          {visibleGroups.map((g) => {
            const groupTotal = (g as PickerGroup & { totalCount?: number }).totalCount ?? g.items.length;
            const minorExtra = minorExtraInfoKeys(g.id);
            return (
            <section key={g.id} className="mb-2">
              {g.category === "TRAIL" ? (
                <div className="sticky top-0 z-10 px-2 py-1.5 flex items-center gap-2 flex-wrap" style={{ backgroundColor: "var(--bg-surface)" }}>
                  <h3 className="text-xs font-semibold flex items-center gap-1.5" style={{ color: "var(--accent-text)" }}>
                    <Icon name="flag" size={13} />
                    {t("tc.fromTrail")} · {groupTotal}
                  </h3>
                  <button onClick={() => { openTrail(); onClose(); }} className="tap-area text-xs underline" style={{ color: "var(--accent-text)" }}>
                    {t("tc.whatsThis")}
                  </button>
                  <button
                    onClick={() => { picksEdited.current = true; setPicked((p) => new Set([...p, ...g.items.map((o) => o.code)])); }}
                    disabled={g.items.every((o) => picked.has(o.code))}
                    className="ml-auto rounded-lg border px-2.5 min-h-9 text-xs font-semibold disabled:opacity-40"
                    style={{ borderColor: "var(--accent-text)", color: "var(--accent-text)" }}
                  >
                    {t("tc.selectAll")}
                  </button>
                </div>
              ) : (
                <>
                  <h3 className="sticky top-0 px-2 py-1.5 text-xs font-semibold" style={{ backgroundColor: "var(--bg-surface)", color: "var(--text-tertiary)" }}>
                    {g.name_th ? lang === "en" && g.name_en ? g.name_en : (g.name_th || g.name_en) : g.category === "OTHER" ? t("tc.other") : t(`cat.${g.category}`)} · {groupTotal}
                  </h3>
                  {minorExtra && (
                    <p className="px-2 pb-1 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                      {t(minorExtra.hint)}
                    </p>
                  )}
                </>
              )}
              <ul className="pick-list">
                {g.items.map((o) => {
                  const on = picked.has(o.code);
                  const courseMeetings = meetings(o);
                  const courseSections = sectionsOf(courseMeetings);
                  const chosenSection = sections[o.code] ?? null;
                  const activeRetake = pendingRetakeByCode.get(o.code);
                  const officialRetake = retakeOfferings[o.code];
                  const retakeDate = activeRetake?.exam_date ?? officialRetake?.exam_date ?? null;
                  const retakeSlot = activeRetake?.exam_slot ?? officialRetake?.exam_slot ?? null;
                  return (
                    <li key={o.code} className="space-y-1">
                      <button
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => toggle(o.code)}
                        className="pick-row"
                      >
                        <span
                          className="mt-0.5 w-6 h-6 shrink-0 rounded-md flex items-center justify-center"
                          style={{
                            border: `2px solid ${on ? "var(--accent)" : "var(--text-tertiary)"}`,
                            backgroundColor: on ? "var(--accent)" : "transparent",
                            color: "#fff",
                          }}
                        >
                          {on && <Icon name="check" size={14} />}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                            <CourseChip code={o.code} className="mr-1.5" />
                            {lang === "en" && o.name_en ? o.name_en : (o.name_th || o.name_en)}
                            {o.equivalent_to && (
                              <span className="ml-1.5 text-xs font-normal" style={{ color: "var(--text-tertiary)" }}>
                                ({lang === "th" ? "เทียบเท่า" : "eq."} {o.equivalent_to})
                              </span>
                            )}
                            {o.already_passed && (
                              <span
                                data-passed-badge
                                className="ml-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium align-middle"
                                style={{ backgroundColor: "var(--success-bg)", color: "var(--success)" }}
                              >
                                {t("tc.alreadyPassedBadge")}
                              </span>
                            )}
                            {data?.groups && suggested.includes(o.code) && <span className="block text-xs mt-1" style={{ color: "var(--accent-text)" }}>{t("tc.fromTrail")}</span>}
                          </span>
                          <span className="block text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                            {when(o)}
                            {/* Its final, as the registrar prints it; and, quietly, whether e-Testing is possible. */}
                            {" · "}
                            {o.exam_date && o.exam_slot ? t("tc.final", { date: formatDate(o.exam_date, lang), slot: o.exam_slot }) : o.exam_note ? t("tc.finalFaculty") : ""}
                            {o.etesting && (
                              <span className="ml-1.5 inline-block rounded-full border px-1.5 leading-4 align-middle" style={{ borderColor: "rgba(245,158,11,0.55)", color: "var(--amber-text)" }}>e-Testing</span>
                            )}
                            {examDateFilterActive && !isExamDateWithinFilter(o.exam_date, examDateFilter) && (
                              <span
                                data-exam-outside-badge
                                className="ml-1.5 inline-block rounded-full px-1.5 leading-4 align-middle font-medium"
                                style={{ backgroundColor: "var(--warning-bg, var(--bg-base))", color: "var(--amber-text)" }}
                              >
                                {t("tc.examDateOutsideBadge")}
                              </span>
                            )}
                          </span>
                          {(o.has_summary || o.has_practice || o.has_ondemand || o.popular_open) && (
                            <span className="flex flex-wrap items-center gap-1 mt-1 text-[11px]">
                              {o.has_summary && (
                                <span className="rounded-full px-2 py-0.5 font-medium" style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}>
                                  {t("tc.tagSummary")}
                                </span>
                              )}
                              {o.has_practice && (
                                <span className="rounded-full px-2 py-0.5 font-medium" style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-primary)" }}>
                                  {t("tc.tagPractice")}
                                </span>
                              )}
                              {o.has_ondemand && (
                                <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-secondary)" }}>
                                  {t("tc.tagOndemand")}
                                </span>
                              )}
                              {o.popular_open && (
                                <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: "var(--warning-bg, var(--bg-surface-hover))", color: "var(--amber-text, var(--text-secondary))" }}>
                                  {t("tc.tagPopularOpen")}
                                </span>
                              )}
                            </span>
                          )}
                          {/* The registrar's own note on who may register, as printed. */}
                          {worthShowing(o.note) && <span className="block text-xs mt-0.5 whitespace-pre-line" style={{ color: "var(--text-secondary)" }}>{o.note}</span>}
                          {o.degree_eligibility === 'unverified' && <span className="block text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>{lang === 'th' ? 'วิชานี้เปิดสอน แต่ยังไม่ยืนยันการนับหน่วยกิตในหลักสูตรของคุณ ตรวจสอบกับคณะได้ และยังบันทึกวิชาที่ลงทะเบียนจริงได้' : 'This course is offered, but its degree credit has not been verified for your programme. Check with your faculty; you can still save an actual registration.'}</span>}
                          {o.registration_warnings?.map(warning => <span key={warning.kind} className="block text-xs mt-1 rounded-lg px-2 py-1" style={{ color: 'var(--amber-text)', backgroundColor: 'var(--warning-bg, var(--bg-base))' }}>{lang === 'en' ? warning.name_en : warning.name_th}</span>)}
                          {o.offering_status === "not_listed" && <span className="block text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "วิชาที่บันทึกไว้เดิม ยังไม่อยู่ในประกาศเปิดสอนของส่วนที่เลือกในเทอมนี้" : "Previously saved course; not listed for this campus and term."}</span>}
                        </span>
                      </button>
                      <div className="pl-11 pr-2 pb-1 flex flex-wrap items-center gap-2">
                        {on && courseSections.length > 1 && (
                          <div className="w-full flex flex-wrap items-center gap-1.5 mb-0.5" role="group" aria-label={lang === "th" ? `เลือกกลุ่มเรียน ${o.code}` : `Choose section for ${o.code}`}>
                            <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                              {t("tc.sectionLabel")}
                              <InfoTip label={t("tc.sectionInfoAria")} align="left">
                                {t("tc.sectionInfoBody")}
                              </InfoTip>
                            </span>
                            {courseSections.map((sec) => {
                              const active = chosenSection === sec;
                              const slots = courseMeetings
                                .filter((m) => m.kind === sec)
                                .map((m) => `${t(DAY_KEYS[m.weekday] ?? "")} ${timeRange(m.start, m.end)}`)
                                .join(", ");
                              return (
                                <button
                                  key={sec}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => chooseSection(o.code, sec)}
                                  className="rounded-lg border px-2.5 py-1 text-xs font-medium min-h-8"
                                  style={{
                                    borderColor: active ? "var(--accent)" : "var(--border)",
                                    backgroundColor: active ? "var(--accent)" : "transparent",
                                    color: active ? "#fff" : "var(--text-primary)",
                                  }}
                                >
                                  {sec}{slots ? ` · ${slots}` : ""}
                                </button>
                              );
                            })}
                            {!chosenSection && (
                              <span className="w-full text-xs" style={{ color: "var(--text-tertiary)" }}>
                                {t("tc.sectionPickHint")}
                              </span>
                            )}
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={retakeBusyCode === o.code}
                          aria-pressed={!!activeRetake}
                          onClick={() => toggleRetakeOnly(o.code)}
                          className="rounded-lg border px-2.5 py-1 text-xs font-medium min-h-8 disabled:opacity-50"
                          style={{
                            borderColor: activeRetake ? "var(--amber-text)" : "var(--border)",
                            backgroundColor: activeRetake ? "var(--warning-bg, var(--bg-base))" : "transparent",
                            color: activeRetake ? "var(--amber-text)" : "var(--text-secondary)",
                          }}
                        >
                          {activeRetake
                            ? (lang === "th" ? `✓ ลงสอบซ่อม (สอบอย่างเดียว · ไม่แสดงเวลาเรียน)` : "✓ Retake only (hides class times)")
                            : (lang === "th" ? "ลงสอบซ่อม (สอบอย่างเดียว)" : "Retake only (exam only)")}
                        </button>
                        {activeRetake && (
                          <span className="text-xs" style={{ color: "var(--amber-text)" }}>
                            {retakeDate
                              ? `${retakeCycle}: ${formatDate(retakeDate, lang)}${retakeSlot ? ` (${retakeSlot})` : ""}`
                              : (officialRetake?.exam_note ?? (lang === "th" ? `${retakeCycle}: กรอกวันสอบในหน้าสอบ` : `${retakeCycle}: set date in Exams`))}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
            );
          })}
          {!onlyPicked && totalFilteredItems > renderedItems && (
            <div className="px-2 py-2">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + TERM_COURSES_PAGE_SIZE)}
                className="w-full rounded-xl border min-h-11 text-sm font-medium"
                style={{ borderColor: "var(--border)", color: "var(--accent-text)" }}
              >
                {lang === "th"
                  ? `แสดงวิชาเพิ่ม (เหลืออีก ${totalFilteredItems - renderedItems} วิชา)`
                  : `Show more (${totalFilteredItems - renderedItems} remaining)`}
              </button>
            </div>
          )}
        </div>

        {data?.planningState!=='CHOOSE_TRACK' && (
          <div
            className={
              inline
                ? "sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-0 z-20 px-5 pt-3 pb-3 border-t rounded-b-2xl shadow-lg"
                : "shrink-0 px-5 pt-2.5 border-t"
            }
            style={{
              borderColor: "var(--border-light)",
              backgroundColor: "var(--bg-surface)",
              ...(inline ? {} : { paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }),
            }}
          >
          {data && error && <p role="alert" className="text-sm mb-2" style={{ color: "var(--danger)" }}>{error}</p>}
          {(savedWarnings.length > 0 || (data && !returning) || data?.creditLimit != null || data?.choiceGroups) && (
            <div data-tc-notices className="max-h-[min(8.5rem,20dvh)] overflow-y-auto space-y-2 mb-2 pr-0.5">
              {savedWarnings.length > 0 && (
                <div role="status" className="text-xs rounded-xl border p-2.5 space-y-1.5" style={{ color: "var(--amber-text)", borderColor: "var(--amber-text)", backgroundColor: "var(--warning-bg, var(--bg-base))" }}>
                  <p className="font-semibold">
                    {lang === "th"
                      ? "บันทึกวิชาที่ลงทะเบียนแล้ว — หมายเหตุตามเงื่อนไขหลักสูตร (ไม่บล็อกการบันทึก):"
                      : "Registration saved — curriculum notes (not blocking):"}
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {savedWarnings.map((w, idx) => (
                      <li key={`${w.code}-${idx}`}>{w.code ? `${w.code}: ` : ""}{w.reasons.join(" · ")}</li>
                    ))}
                  </ul>
                  <p style={{ color: "var(--text-secondary)" }}>
                    {lang === "th"
                      ? "หากผ่านวิชาบังคับก่อนแล้วแต่ยังไม่ได้บันทึกประวัติ หรือลงเรียนควบคู่/ได้รับอนุมัติจากคณะ สามารถใช้งานต่อได้ทันที"
                      : "If you already passed the prerequisite without logging it yet, or have concurrent/faculty approval, you can continue right away."}
                  </p>
                  <button type="button" onClick={onClose} className="mt-1 rounded-lg px-3 min-h-9 text-xs font-semibold" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
                    {lang === "th" ? "เสร็จสิ้น" : "Done"}
                  </button>
                </div>
              )}
              {data && !returning && (
                <div className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2" style={{ borderColor: graduatingDraft ? "var(--amber-text)" : "var(--border-light)", backgroundColor: graduatingDraft ? "var(--warning-bg, var(--bg-base))" : "var(--bg-base)" }}>
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer flex-1 min-w-0" style={{ color: graduatingDraft ? "var(--amber-text)" : "var(--text-primary)" }}>
                    <input
                      type="checkbox"
                      checked={graduatingDraft}
                      disabled={busy}
                      onChange={(e) => setGraduatingDraft(e.target.checked)}
                      className="w-4 h-4 accent-current shrink-0"
                    />
                    <span className="truncate">{t("tc.graduatingToggle", { term: data.term, n: graduatingCreditCap })}</span>
                  </label>
                  <InfoTip label={t("tc.graduatingInfoAria", { term: data.term })}>
                    {t("tc.graduatingInfoBody", { term: data.term })}
                  </InfoTip>
                </div>
              )}
              {data?.creditLimit != null && (graduatingDraft ? (
                pickedCredits > effectiveGraduatingCap ? (
                  <p role="status" className="text-xs rounded-xl border p-2.5" style={{ color: 'var(--amber-text)', borderColor: 'var(--border-light)' }}>
                    {t("tc.graduatingOverCap", { picked: pickedCredits, max: effectiveGraduatingCap })}
                  </p>
                ) : (
                  <p role="status" className="text-xs px-1" style={{ color: 'var(--amber-text)' }}>
                    {t("tc.graduatingStatus", { term: data.term, picked: pickedCredits, max: effectiveGraduatingCap })}
                  </p>
                )
              ) : (
                pickedCredits > data.creditLimit && <p role="status" className="text-xs rounded-xl border p-2.5" style={{ color: 'var(--amber-text)', borderColor: 'var(--border-light)' }}>
                  {lang === 'th' ? `เลือก ${pickedCredits} หน่วยกิต เกินเกณฑ์ปกติ ${data.creditLimit} หน่วยกิตต่อภาคเรียน (กรณีขอจบหรือได้รับอนุมัติจากมหาวิทยาลัย สามารถกดบันทึกวิชาที่ลงทะเบียนจริงได้เลย · การบันทึกใน Termtrail ไม่ใช่การอนุมัติจากมหาวิทยาลัย)` : `You selected ${pickedCredits} credits, above the normal ${data.creditLimit}-credit term limit (graduating or university-approved registrations can still be saved here · saving in Termtrail is not university approval).`}{" "}
                  <button type="button" onClick={() => setGraduatingDraft(true)} className="underline font-medium" style={{ color: "var(--accent-text)" }}>
                    {t("tc.graduatingQuickEnable", { term: data.term, n: graduatingCreditCap })}
                  </button>
                </p>
              ))}
              {data?.choiceGroups && <ChoiceQuotaWarnings groups={data.choiceGroups} selected={picked} courses={data.options} contained />}
            </div>
          )}
          {/* Live as she ticks: how the week and the finals look, and a full preview before saving. */}
          {data && pickedCourses.length > 0 && <div className="mb-2"><FitSummary courses={pickedCourses} windows={data.windows} onPreview={() => setPreviewing(true)} /></div>}
          <p className="text-xs mb-2" style={{ color: "var(--text-tertiary)" }}>
            {picked.size === 0 ? t("tc.noneMeansEmpty") : t("tc.savedMeans")}{" "}
            {/* Suggestions are only right if the app knows what she has already passed. */}
            {historyAvailable && <button onClick={() => setMarkingPassed(true)} className="tap-area underline" style={{ color: "var(--accent-text)" }}>{t("tc.markPassed")}</button>}
          </p>

          <div className="flex gap-2">
            <button onClick={save} disabled={busy || !data} className="flex-1 rounded-xl min-h-11 font-semibold disabled:opacity-40" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
              {t("tc.save", { n: picked.size })}
            </button>
            {picked.size > 0 && (
              <button onClick={() => { picksEdited.current = true; setUntickedOutsideCount(0); setPicked(new Set()); }} className="px-3 min-h-11 text-sm" style={{ color: "var(--text-secondary)" }}>
                {t("tc.clear")}
              </button>
            )}
          </div>
        </div>
        )}
    </div>
  );

  const subModals = (
    <>
      {markingPassed && <PassedPicker onClose={() => { setMarkingPassed(false); load(true); }} />}
      {previewing && data && (
        <TermPreview
          courses={pickedCourses}
          windows={data.windows}
          // Bookings can be recorded for courses already saved as registered, when nothing is changed.
          canBook={data.chosen.length > 0 && data.chosen.length === picked.size && data.chosen.every((c) => picked.has(c))}
          onClose={() => setPreviewing(false)}
        />
      )}
    </>
  );

  if (inline) {
    return (
      <>
        {content}
        {subModals}
      </>
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" style={{ background: "rgba(0,0,0,0.5)" }} onClick={event => { if (isBackdropClick(event)) onClose(); }}>
      {content}
      {subModals}
    </div>,
    document.body,
  );
}
