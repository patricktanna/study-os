/**
 * The trail to the degree: the student sets when they want to graduate, the app
 * says whether that is achievable and lays out what to take each term to get
 * there. The planning is done on the server (server/src/trail.ts) from the
 * curriculum and from which terms each course has been offered in before.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../i18n.tsx";
import { getJSON, putJSON, type RetakeExam } from "../api.ts";
import { formatDate, formatSummerClassLine, timeRange, weekdayName } from "../format.ts";
import { Card, ErrorBox, InfoTip, Loading } from "../components/ui.tsx";
import { CourseChip, RetakeTag } from "../components/CourseTitle.tsx";
import TermCoursesPicker, { ChooseCoursesCard, EditCoursesButton } from "../components/TermCourses.tsx";
import Icon from "../components/Icon.tsx";
import PassedPicker from "../components/PassedPicker.tsx";
import PastCoursesCard from "../components/PastCoursesCard.tsx";
import CreditTransfersCard from "../components/CreditTransfersCard.tsx";
import TermPreview, { FitSummary, RuLink, etRegistrationOver, type ExamWindows } from "../components/TermPreview.tsx";
import { RU_LINKS } from "../ruLinks.ts";
import CurriculumControls, { CurriculumOutline, CurriculumProgress, ProgrammeSettings, curriculumCategory, type CourseMetaMap, type CurriculumGroup, type CurriculumView } from "../components/CurriculumControls.tsx";
import TermLoadEditor from "../components/TermLoadEditor.tsx";
import FutureTermPicker from "../components/FutureTermPicker.tsx";
import { termLimitsEqual, termOrder, type TermLimits } from "../termLoads.ts";
import { announcePlanningChanged, usePlanningChanged } from "../planningChanges.ts";
import { CreditAllocationNotice } from "../components/CreditWarnings.tsx";
import type { CreditAllocation } from "../choiceQuotas.ts";
import TrailHero from "../components/TrailHero.tsx";
import { detectTrailCelebration, type CelebrationEvent } from "../trailMilestones.ts";

type Category = "GE" | "CORE" | "PROFESSIONAL" | "MAJOR_REQ" | "MAJOR_ELEC" | "MINOR" | "FACULTY_ELEC" | "FREE" | "NON_CREDIT";
type Item = {
  type: "course" | "choice" | "free";
  code: string | null;
  credits: number;
  category: Category;
  alternatives?: string[];
  label?: string;
  offered: number | null;
  of: number;
  conditions?: string[];
  warnings?: string[];
  confirmed?: boolean;
  extra?: boolean;
  requirementId?: string;
};
type Term = { term: string; kind: "1" | "2" | "S"; max: number; credits: number; items: Item[]; manual?: boolean };
type TrailData =
  | { available: false; curriculum?: CurriculumView | null }
  | {
      available: true;
      curriculum?: CurriculumView | null;
      currentTerm: string;
      goal: { target: string; summers: boolean; maxPerTerm: number; isDefault: boolean; termLimits: TermLimits; termPlans?: Record<string, string[]> };
      targets: string[];
      limits: { regular: number; summer: number; regularMin: number; graduatingRegular?: number; graduatingSummer?: number };
      trail: {
        achievable: boolean;
        finishTerm: string | null;
        earliestTerm: string | null;
        target: string;
        credits: { total: number; done: number; thisTerm: number; left: number };
        creditAllocation?: CreditAllocation;
        planningPolicy?: { kind: "final_year"; entryYear: number | null; minimumEarnedCredits: number; note: { th: string; en: string } };
        pace: number;
        terms: Term[];
        unplaced: { code: string | null; category: Category; label?: string; details?: string[]; reason?: string }[];
        recorded: Record<"1" | "2" | "S", number>;
        conditional?: string[];
        requirementsComplete?: boolean;
        mandatorySummer?: boolean;
      };
      names: { code: string; name_th: string; name_en: string | null }[];
      history: string[];
      chosenThisTerm: number;
      passedCount: number;
      lockedPassedCodes?: string[];
      /** This term: what she registered for, and what the trail would have her take. */
      thisTerm: { term: string; courses: NowCourse[] };
      /** This term's finals fortnight and e-Testing window; later-term courses on an earlier e-Testing list. */
      examWindows: ExamWindows;
      etestingBefore: Record<string, string>;
      categories: { category: string; required: number; passed: number }[];
      exemptionSummary?: { credits: number; fullTotalCredits: number; byCategory: Record<string, number> };
      outline?: { groups: CurriculumGroup[]; courseMeta: CourseMetaMap };
      /** The same plan with summer terms switched the other way. */
      otherSummers: { summers: boolean; achievable: boolean; earliestTerm: string | null };
      /** For courses in a summer term of the plan: how each ran in the latest past summer. */
      lastSummer: Record<string, LastRun>;
      /** For future summer terms whose own ม.ร.30 is already published (e.g. S/69 Central). */
      publishedSummer?: Record<string, Record<string, LastRun>>;
    };
/** One of this term's courses on the trail screen: registered or suggested, with its classes and final. */
type NowCourse = {
  code: string; name_th: string; name_en: string | null; credits: number; category: string | null; registered: boolean; suggested: boolean;
  classes: string | null; exam_date: string | null; exam_slot: "A" | "B" | null; exam_note: string | null; etesting: boolean; etesting_essay?: boolean;
};
type LastRun = {
  term: string;
  classes: { days: number[]; start: string | null; end: string | null; room: string; kind: string; text: string }[];
  exam_date: string | null;
  exam_slot: string | null;
  exam_note: string | null;
};

/**
 * Split current-term rows into the primary visible list and pure unpicked suggestions.
 * Once at least one course is registered (`anyOn`), keep registered courses and freshly
 * unticked rows in the primary list while tucking unpicked suggestions behind a toggle.
 */
export function partitionCurrentTermCourses<T extends { code: string; on: boolean }>(
  nowCourses: T[],
  anyOn: boolean,
  dropped: Record<string, unknown>,
  ticked: Record<string, boolean>,
): { visible: T[]; hiddenSuggested: T[] } {
  if (!anyOn) {
    return { visible: nowCourses, hiddenSuggested: [] };
  }
  const visible: T[] = [];
  const hiddenSuggested: T[] = [];
  for (const c of nowCourses) {
    if (c.on || Boolean(dropped[c.code]) || ticked[c.code] === false) {
      visible.push(c);
    } else {
      hiddenSuggested.push(c);
    }
  }
  return { visible, hiddenSuggested };
}

/**
 * Format the current-term header credit readout so registered credits are clearly labeled
 * as selected (and include the active graduating or custom term cap when set).
 */
export function formatCurrentTermCreditReadout(
  opts: {
    ticking: boolean;
    anyOn: boolean;
    nowCredits: number;
    suggestedCredits: number;
    currentGraduating: boolean;
    currentTermCap: number | undefined;
    currentMaxCap: number;
  },
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  if (opts.ticking) return t("trail.replanning");
  if (!opts.anyOn) return t("trail.nowPlanCredits", { n: opts.suggestedCredits });
  const cap = opts.currentGraduating
    ? opts.currentMaxCap
    : opts.currentTermCap !== undefined && opts.currentTermCap > 0
      ? opts.currentTermCap
      : null;
  if (cap !== null) {
    return t("trail.nowSelectedOfCap", { n: opts.nowCredits, max: cap });
  }
  return t("trail.nowSelectedCredits", { n: opts.nowCredits });
}

/**
 * Determine the status text and tone shown under the Goal card controls.
 */
export function goalStatusText(
  opts: { saving: boolean; goalFailed: boolean; goalSaved: boolean; isDefault: boolean },
  t: (key: string, vars?: Record<string, string | number>) => string,
): { text: string; tone: "danger" | "success" | "muted" } {
  if (opts.saving) return { text: t("trail.replanning"), tone: "muted" };
  if (opts.goalFailed) return { text: t("trail.goalFailed"), tone: "danger" };
  if (opts.goalSaved) return { text: t("trail.goalSaved"), tone: "success" };
  if (opts.isDefault) return { text: t("trail.startingGoal"), tone: "muted" };
  return { text: "", tone: "muted" };
}

export default function Trail() {
  const { t, lang } = useT();
  const [data, setData] = useState<TrailData | null>(null);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [curriculumSaving, setCurriculumSaving] = useState(false);
  // A goal change shows at once (the switch moves, the menu shows the new choice) while the plan
  // is worked out again; a save that fails is said in the goal card and the old goal comes back.
  const [pendingGoal, setPendingGoal] = useState<Partial<{ target: string; summers: boolean; maxPerTerm: number }> | null>(null);
  const [goalFailed, setGoalFailed] = useState(false);
  const [goalSaved, setGoalSaved] = useState(false);
  // The term preview: this term's week and finals (TermPreview.tsx).
  const [previewing, setPreviewing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  // This term's courses: the full list ("Edit courses"), and a tick being saved.
  const [editing, setEditing] = useState(false);
  const [ticking, setTicking] = useState<string | null>(null);
  // A tick shows at once; the plan below catches up when the save comes back.
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  // Courses unticked during this visit. One the trail does not suggest would otherwise drop out
  // of the list once unticked, and a slip could not be undone on the card.
  const [dropped, setDropped] = useState<Record<string, NowCourse>>({});
  // A save that failed: said inside the card, not by blanking the whole screen.
  const [tickFailed, setTickFailed] = useState(false);
  const [choiceFailed, setChoiceFailed] = useState(false);
  const [loadEditor, setLoadEditor] = useState<string | null>(null);
  const [loadsSaved, setLoadsSaved] = useState(false);
  const [futureEditing, setFutureEditing] = useState<string | null>(null);
  const [resettingTerm, setResettingTerm] = useState<string | null>(null);
  const [pendingRetakes, setPendingRetakes] = useState<Set<string>>(new Set());
  const [setupOpen, setSetupOpen] = useState<boolean | null>(null);
  const [showUpcomingTerms, setShowUpcomingTerms] = useState(false);
  const [showUnpickedSuggestions, setShowUnpickedSuggestions] = useState(false);
  const [transferOpenSignal, setTransferOpenSignal] = useState(0);
  const [pendingScrollTarget, setPendingScrollTarget] = useState<"trail-setup-panel" | "trail-credit-transfers" | null>(null);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);

  // Every request for the plan takes a number; only the latest one's answer is shown, so a slow
  // answer can never put an older plan back on screen after a newer one. `inflight` is the newest
  // request: a save waits for it (not just its own), so the screen is never unlocked on old data.
  const latest = useRef(0);
  const inflight = useRef<Promise<unknown>>(Promise.resolve());
  /** Ask for the plan. `inline`: a failure is reported by the caller (inside its card), not by blanking the screen. */
  const load = useCallback((inline = false): Promise<boolean> => {
    const n = ++latest.current;
    if (!inline) setError(false);
    const p = Promise.all([
      getJSON<TrailData>("/api/trail"),
      getJSON<{ retakes: RetakeExam[] }>("/api/retake-exams").catch(() => ({ retakes: [] as RetakeExam[] })),
    ]).then(
      ([d, rt]) => {
        if (n === latest.current) {
          setData(d);
          setPendingRetakes(new Set((rt.retakes ?? []).filter((r) => r.status === "PENDING").map((r) => r.course_code)));
        }
        return true;
      },
      () => { if (n === latest.current && !inline) setError(true); return false; },
    );
    inflight.current = p;
    return p;
  }, []);
  /** Wait until the newest request for the plan, whichever started it, has answered. */
  const settled = async () => { let p; do { p = inflight.current; await p; } while (p !== inflight.current); };
  useEffect(() => { load(); }, [load]);
  usePlanningChanged(change => { if (change.external) void load(true); });
  useEffect(() => {
    if (!goalSaved) return;
    const timer = setTimeout(() => setGoalSaved(false), 4500);
    return () => clearTimeout(timer);
  }, [goalSaved]);

  /** "2/72" -> "Term 2/2572"; "S/71" -> "Summer 2571". */
  const termName = useCallback(
    (id: string) => {
      const [kind, yy] = id.split("/");
      return kind === "S" ? t("trail.summerOf", { year: `25${yy}` }) : t("trail.termOf", { n: kind, year: `25${yy}` });
    },
    [t],
  );
  const names = useMemo(() => new Map((data?.available ? data.names : []).map((n) => [n.code, n])), [data]);
  const nameOf = (code: string) => {
    const n = names.get(code);
    return n ? (lang === "en" && n.name_en ? n.name_en : (n.name_th || n.name_en)) : "";
  };

  // Detect newly earned milestones (passed courses, 100% categories, 25/50/75/100% climb) once per account.
  useEffect(() => {
    if (!data || !data.available) return;
    const isComplete = data.curriculum ? data.trail.requirementsComplete === true : data.trail.credits.left === 0;
    const completedCategories = data.curriculum
      ? data.curriculum.groups
          .filter((g) => g.required > 0 && (g.complete || g.earned >= g.required))
          .map((g) => ({ id: g.id, name: lang === "th" ? g.name_th : (g.name_en || g.name_th) }))
      : data.categories
          .filter((c) => c.required > 0 && c.passed >= c.required)
          .map((c) => ({ id: c.category, name: t(`cat.${c.category}`) }));
    const ev = detectTrailCelebration({
      totalCredits: data.trail.credits.total,
      doneCredits: data.trail.credits.done,
      passedCount: data.passedCount,
      completedCategories,
      complete: isComplete,
    });
    if (ev) setCelebration(ev);
  }, [data, lang, t]);

  const needsCurriculumSelection = !!(
    data?.available &&
    data.curriculum &&
    ((data.curriculum.tracks.length > 0 && !data.curriculum.trackId) ||
      data.curriculum.choices.some((c) => !c.selected))
  );
  const isSetupComplete = !!(
    data?.available &&
    !needsCurriculumSelection &&
    (data.chosenThisTerm > 0 || data.passedCount > 0 || !data.goal.isDefault)
  );
  const showSetup = setupOpen ?? (!isSetupComplete || goalFailed || choiceFailed);

  useEffect(() => {
    if (!pendingScrollTarget || !data?.available || !showSetup) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const raf = requestAnimationFrame(() => {
      if (cancelled) return;
      const el = document.getElementById(pendingScrollTarget);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        setPendingScrollTarget(null);
      } else {
        timer = setTimeout(() => {
          if (cancelled) return;
          document.getElementById(pendingScrollTarget)?.scrollIntoView({ behavior: "smooth", block: "start" });
          setPendingScrollTarget(null);
        }, 60);
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [pendingScrollTarget, showSetup, data]);

  if (error) return <ErrorBox onRetry={() => load()} />;
  if (!data) return <Loading>{t("status.connecting")}</Loading>;
  if (!data.available) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>{t("trail.title")}</h1>
        {data.curriculum && !data.curriculum.cohortSupported && <ChooseCoursesCard onChanged={()=>load()} />}
        {data.curriculum && <PastCoursesCard onOpen={() => setPicking(true)} revision={historyRevision} planningAvailable={false} />}
        <CreditTransfersCard onChanged={() => { setHistoryRevision(n => n + 1); load(); }} />
        {data.curriculum ? <>
          <CurriculumControls view={data.curriculum} onChanged={() => load()} />
          <ProgrammeSettings showCurriculum={false} onSaved={() => load()} />
        </> : <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t("trail.unavailable")}</p>}
        {picking && <PassedPicker onClose={() => { setPicking(false); setHistoryRevision(n => n + 1); load(); }} />}
      </div>
    );
  }

  const { trail } = data;
  const categoryName = (category: string) => data.curriculum ? curriculumCategory(category, lang) : t(`cat.${category}`);
  const complete = data.curriculum ? trail.requirementsComplete === true : trail.credits.left === 0;
  async function preferCourse(code: string, alternatives: string[]) {
    if (!data?.available || !data.curriculum || saving || ticking || curriculumSaving) return;
    setCurriculumSaving(true); setChoiceFailed(false);
    const view = data.curriculum;
    try {
      await putJSON("/api/curriculum", { trackId: view.trackId, selections: view.selections, approvals: view.approvals, preferences: [...view.preferences.filter(c => !alternatives.includes(c) && c !== code), code] });
      if (!(await load(true))) setChoiceFailed(true);
    } catch { setChoiceFailed(true); } finally { setCurriculumSaving(false); }
  }
  // What the controls show: the saved goal, with a change being saved on top.
  const goal = { ...data.goal, ...pendingGoal };
  const termLimits = data.goal.termLimits ?? {};
  const customizedTerms = Object.keys(termLimits).sort((a, b) => termOrder(a) - termOrder(b));
  async function saveTermLimits(draft: TermLimits): Promise<boolean> {
    if (!data?.available || saving || ticking || curriculumSaving) return false;
    const n = ++latest.current;
    setSaving(true); setLoadsSaved(false);
    try {
      const fresh = await putJSON<TrailData & { ok: true }>("/api/trail/term-limits", { termLimits: draft });
      if (fresh?.available && n === latest.current) setData(fresh);
      else if (!(await load(true))) return false;
      setLoadsSaved(true);
      return true;
    } catch {
      // A lost response may follow a successful write: recover the saved plan, while
      // leaving the editor's draft available for another explicit save.
      const recoveryNumber = ++latest.current;
      const recovery = getJSON<TrailData>("/api/trail").then(fresh => {
        if (recoveryNumber === latest.current) setData(fresh);
        return fresh;
      }).catch(() => null);
      inflight.current = recovery;
      const recovered = await recovery;
      const confirmed = !!recovered?.available && termLimitsEqual(recovered.goal.termLimits ?? {}, draft);
      if (confirmed) announcePlanningChanged("/api/trail/term-limits");
      setLoadsSaved(confirmed);
      return confirmed;
    } finally { await settled(); setSaving(false); }
  }
  async function setGoal(next: Partial<{ target: string; summers: boolean; maxPerTerm: number }>) {
    if (!data || !data.available || saving || ticking || curriculumSaving) return;
    const n = ++latest.current;
    // A starting goal stays one when only the ceiling or summers change: the server works it out
    // again for them (null), instead of pinning a target she never chose.
    const wanted = { target: data.goal.isDefault && !next.target ? null : goal.target, summers: goal.summers, maxPerTerm: goal.maxPerTerm, ...next };
    setPendingGoal(next);
    setGoalFailed(false);
    setGoalSaved(false);
    setSaving(true);
    try {
      // The answer IS the new plan: shown straight from it, not from a second request.
      const fresh = await putJSON<TrailData & { ok: true }>("/api/trail/goal", wanted);
      // Shown unless another request for the plan started meanwhile: then ask again, after both.
      if (fresh && fresh.available && n === latest.current) {
        setData(fresh);
        setGoalSaved(true);
      } else if (await load(true)) {
        setGoalSaved(true);
      } else {
        setGoalFailed(true);
      }
    } catch {
      setGoalFailed(true);
      // It may have been saved before the answer was lost, and an earlier request's answer was
      // set aside for this one: show what the server holds now.
      await load(true);
    } finally {
      await settled();
      setPendingGoal(null);
      setSaving(false);
    }
  }
  /** Tick or untick one of this term's courses: saved at once, and the plan re-made around it. */
  async function toggleThisTerm(code: string) {
    if (!data || !data.available || ticking || saving || curriculumSaving) return;
    const mine = new Set(nowCourses.filter((c) => c.on).map((c) => c.code));
    const row = nowCourses.find((c) => c.code === code);
    const on = !mine.has(code);
    if (on) mine.add(code); else mine.delete(code);
    setTicked((m) => ({ ...m, [code]: on }));
    setTicking(code);
    setTickFailed(false);
    try {
      await putJSON("/api/term-courses", { codes: [...mine] });
      // The shared API helper refreshes planning and registration consumers.
      if (row) setDropped((d) => { const n = { ...d }; if (on) delete n[code]; else n[code] = { ...row, registered: false }; return n; });
      if (!(await load(true))) setTickFailed(true);
      await settled();
      setTicked({});
    } catch {
      setTicked((m) => { const n = { ...m }; delete n[code]; return n; });
      setTickFailed(true);
    } finally {
      setTicking(null);
    }
  }
  // A goal change and a tick are never saved at the same time: each waits for the other.
  const busy = saving || !!ticking || curriculumSaving;
  const listed = new Set(data.thisTerm.courses.map((c) => c.code));
  const nowCourses = [...data.thisTerm.courses, ...Object.values(dropped).filter((c) => !listed.has(c.code))]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((c) => ({ ...c, on: ticked[c.code] ?? c.registered }));
  const anyOn = nowCourses.some((c) => c.on);
  const { visible: visibleNowCourses, hiddenSuggested: hiddenSuggestedCourses } = partitionCurrentTermCourses(
    nowCourses,
    anyOn,
    dropped,
    ticked,
  );
  // What the preview shows: the registered courses; before any are registered, the trail's suggestions.
  const previewCourses = anyOn ? nowCourses.filter((c) => c.on) : nowCourses.filter((c) => c.suggested);
  // e-Testing this term, while its registration is still ahead or open.
  const et = data.examWindows?.etesting ?? null;
  const etOpen = !!et && !etRegistrationOver(et);
  const etHere = previewCourses.filter((c) => c.etesting).length;
  const regSpan = !et ? "" : et.registration_start.slice(0, 7) === et.registration_end.slice(0, 7)
    ? `${Number(et.registration_start.slice(8))}–${formatDate(et.registration_end, lang)}`
    : `${formatDate(et.registration_start, lang)} – ${formatDate(et.registration_end, lang)}`;
  const nowCredits = nowCourses.filter((c) => c.on).reduce((n, c) => n + c.credits, 0);
  const registeredCount = nowCourses.filter((c) => c.on).length;
  const currentNormalCap = data.currentTerm.startsWith("S/") ? data.limits.summer : data.limits.regular;
  const currentTermCap = termLimits[data.currentTerm];
  const currentMaxCap = Math.max(currentNormalCap, currentTermCap ?? 0);
  const currentGraduating = currentTermCap !== undefined && currentTermCap > currentNormalCap;
  const suggestedCredits = nowCourses.filter((c) => c.suggested).reduce((n, c) => n + c.credits, 0);
  // With nothing registered, the plan's first term IS this term: its course places are in the
  // card above, so the card below would repeat them. Its elective places (no course) stay.
  const planNow = trail.terms.find((x) => x.term === data.currentTerm);
  const placesNow = planNow ? planNow.items.filter((i) => !i.code) : [];
  const laterTerms = trail.terms.filter((x) => x.term !== data.currentTerm);
  const laterHasPendingRetake = laterTerms.some((term) =>
    term.items.some((item) => !!item.code && pendingRetakes.has(item.code)),
  );
  /** The later term the plan now puts a course in, if any. */
  const plannedFor = (code: string) => laterTerms.find((x) => x.items.some((i) => i.code === code))?.term ?? null;

  /** Order of terms: 2/69 < S/69 < 1/70. */
  const ord = (id: string) => { const [k, yy] = id.split("/"); return +yy * 10 + (k === "1" ? 1 : k === "2" ? 2 : 3); };
  // "Aim for": the earliest finish in the target list (supports current term & summers).
  const aimTerm = trail.earliestTerm ? data.targets.find((x) => ord(x) >= ord(trail.earliestTerm!)) ?? null : null;
  const other = data.otherSummers;
  const summerLine = !other.earliestTerm
    ? null
    : !trail.earliestTerm
      ? t(other.summers ? "trail.withSummers" : "trail.withoutSummers", { term: termName(other.earliestTerm) })
      : other.earliestTerm === trail.earliestTerm
      ? t("trail.summersSame")
      : t(other.summers ? "trail.withSummers" : "trail.withoutSummers", { term: termName(other.earliestTerm) });
  // Multiples of 3 from the university's minimum, and its limit itself (22).
  const maxChoices = [...new Set([...Array.from({ length: 8 }, (_, i) => data.limits.regularMin + i * 3).filter((n) => n < data.limits.regular), data.limits.regular])];
  const classLine = (c: LastRun["classes"][number]) => formatSummerClassLine(c, lang);
  const kindName = (k: "1" | "2" | "S") => t(k === "S" ? "trail.kindS" : k === "1" ? "trail.kind1" : "trail.kind2");
  const fieldStyle = { backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-primary)" };
  const programmeLabel = data.curriculum
    ? `${lang === "en" && data.curriculum.programme.name_en ? data.curriculum.programme.name_en : data.curriculum.programme.name_th}${data.curriculum.entryYear ? ` (${data.curriculum.entryYear})` : ""}`
    : null;
  const scrollToTerm = (termId: string) => {
    const targetId = `trail-term-${termId.replace(/[^\w-]/g, "_")}`;
    if (data?.available && termId !== data.currentTerm) {
      setShowUpcomingTerms(true);
      requestAnimationFrame(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      return;
    }
    const el = document.getElementById(targetId);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const openCreditTransfers = () => {
    setSetupOpen(true);
    setTransferOpenSignal((n) => n + 1);
    setPendingScrollTarget("trail-credit-transfers");
  };
  const renderNowCourseRow = (c: (typeof nowCourses)[number]) => (
    <li key={c.code}>
      <button role="checkbox" aria-checked={c.on} disabled={busy} onClick={() => toggleThisTerm(c.code)} className="pick-row disabled:opacity-70">
        <span
          className="mt-0.5 w-6 h-6 shrink-0 rounded-md flex items-center justify-center"
          style={{ border: `2px solid ${c.on ? "var(--accent)" : "var(--text-tertiary)"}`, backgroundColor: c.on ? "var(--accent)" : "transparent", color: "#fff" }}
        >
          {c.on && <Icon name="check" size={14} />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium" style={{ color: "var(--text-primary)" }}>
            <CourseChip code={c.code} className="mr-1.5" />
            {lang === "en" && c.name_en ? c.name_en : (c.name_th || c.name_en)}
          </span>
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>
            {/* What it is now, in words as well as the tick. Registered; or, before
                anything is registered, what the trail suggests; or not registered,
                with the later term the plan has moved it to. */}
            {c.on ? (
              <span className="rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: "var(--success-bg)", color: "var(--success)" }}>{t("trail.registered")}</span>
            ) : !anyOn && c.suggested ? (
              <span className="rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: "color-mix(in srgb, var(--accent-2, var(--accent)) 16%, transparent)", color: "var(--accent-2, var(--accent-text))" }}>{t("trail.suggestedTag")}</span>
            ) : (
              <span className="rounded-full px-2 py-0.5 font-semibold" style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-secondary)" }}>
                {plannedFor(c.code) ? t("trail.notRegisteredFor", { term: termName(plannedFor(c.code)!) }) : t("trail.notRegistered")}
              </span>
            )}
            {pendingRetakes.has(c.code) && <RetakeTag />}
            <span>{t("trail.credits", { n: c.credits })}</span>
            {c.category && <span>· {categoryName(c.category)}</span>}
          </span>
        </span>
      </button>
    </li>
  );

  const goalStatus = goalStatusText({ saving, goalFailed, goalSaved, isDefault: data.goal.isDefault }, t);

  const setupSection = (
    <div id="trail-setup-panel" data-tour="trail-setup-panel" className="space-y-4 scroll-mt-20">
      <PastCoursesCard onOpen={() => setPicking(true)} revision={historyRevision} disabled={busy} lockedCount={data.lockedPassedCodes?.length ?? 0} />
      <CreditTransfersCard id="trail-credit-transfers" openSignal={transferOpenSignal} onChanged={() => { setHistoryRevision(n => n + 1); load(); }} disabled={busy} />
      {data.curriculum && <CurriculumControls view={data.curriculum} onChanged={() => load()} disabled={saving || !!ticking} onBusyChange={setCurriculumSaving} />}
      {choiceFailed && <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>{lang === "th" ? "เปลี่ยนวิชาที่ต้องการไม่สำเร็จ ลองอีกครั้ง" : "Could not update your preferred course. Please try again."}</p>}

      {/* The goal (+ term-by-term limits) */}
      <div data-tour="trail-goal-card">
      <Card>
        <div className="grid gap-4 md:grid-cols-3 md:items-end">
          <label className="flex flex-col justify-end min-w-0">
            <span className="flex items-center h-7 text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              <span className="truncate">{t("trail.goal")}</span>
            </span>
            <select
              value={goal.target}
              disabled={busy}
              onChange={(e) => setGoal({ target: e.target.value })}
              className="w-full h-11 rounded-xl border pl-3.5 text-sm"
              style={fieldStyle}
            >
              {data.targets.map((id) => <option key={id} value={id}>{termName(id)}</option>)}
            </select>
          </label>
          <label className="flex flex-col justify-end min-w-0">
            <span className="flex items-center h-7 text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              <span className="truncate">{t("trail.maxPerTerm")}</span>
            </span>
            <select
              value={goal.maxPerTerm}
              disabled={busy}
              onChange={(e) => setGoal({ maxPerTerm: Number(e.target.value) })}
              className="w-full h-11 rounded-xl border pl-3.5 text-sm"
              style={fieldStyle}
            >
              {maxChoices.map((n) => (
                <option key={n} value={n}>{n === data.limits.regular ? t("trail.maxLimit", { n }) : t("trail.credits", { n })}</option>
              ))}
            </select>
          </label>
          <div className="flex flex-col justify-end min-w-0">
            <div className="flex items-center justify-between gap-1.5 h-7 text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              <span className="inline-flex items-center gap-1 min-w-0">
                <Icon name="sun" size={14} style={{ color: "var(--accent-2, var(--accent-text))", flexShrink: 0 }} />
                <span className="truncate">{t("trail.summers")}</span>
              </span>
              <InfoTip label={t("trail.summersInfoAria")}>
                {t("trail.summersInfoBody", { regular: data.limits.summer, grad: data.limits.graduatingSummer ?? 18 })}
              </InfoTip>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={goal.summers}
              aria-label={t("trail.summers")}
              disabled={busy}
              onClick={() => setGoal({ summers: !goal.summers })}
              className="w-full h-11 rounded-xl border px-3.5 flex items-center justify-between gap-2 text-sm disabled:opacity-50"
              style={goal.summers ? { borderColor: "var(--accent-text)", backgroundColor: "var(--accent-light)", color: "var(--text-primary)" } : fieldStyle}
            >
              <span className="truncate">{t(goal.summers ? "trail.summersOn" : "trail.summersOff")}</span>
              <span className="relative inline-block w-11 h-6 shrink-0 rounded-full transition-colors" style={{ backgroundColor: goal.summers ? "var(--accent)" : "color-mix(in srgb, var(--text-tertiary) 38%, transparent)" }}>
                <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-all" style={{ left: goal.summers ? 22 : 2 }} />
              </span>
            </button>
          </div>
        </div>
        {/* Said while the plan is worked out again, briefly after saving, and if the change could not be saved. */}
        <p
          data-goal-status
          className="text-sm mt-2 min-h-5"
          aria-live="polite"
          style={{
            color:
              goalStatus.tone === "danger"
                ? "var(--danger)"
                : goalStatus.tone === "success"
                  ? "var(--success)"
                  : "var(--text-tertiary)",
          }}
        >
          {goalStatus.text}
        </p>
        {!saving && !goalFailed && !trail.achievable && !complete && (
          <p data-goal-off-target className="text-xs mt-1 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {t("trail.goalOffTargetHint", { max: data.limits.regular })}{" "}
            <button
              type="button"
              data-goal-scroll-summary
              onClick={() => document.getElementById("trail-hero")?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="font-medium underline underline-offset-2"
              style={{ color: "var(--accent-text)" }}
            >
              {t("trail.goalSeeSummaryAbove")}
            </button>
          </p>
        )}
        <div className="border-t pt-3 mt-2" style={{ borderColor: "var(--border-light)" }}>
          <button data-tour="trail-term-limits-btn" disabled={busy} onClick={() => setLoadEditor("")} aria-haspopup="dialog" className="min-h-11 px-3 rounded-xl border text-sm font-medium disabled:opacity-50" style={fieldStyle}>{t("trail.termLoadTitle")}</button>
          <p className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>{t(customizedTerms.length ? "trail.termLoadSummary" : "trail.termLoadStart", { n: customizedTerms.length })}</p>
          {customizedTerms.length > 0 && <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>{customizedTerms.map(term => <li key={term}><button disabled={busy} onClick={() => setLoadEditor(term)} className="min-h-11 underline disabled:opacity-50">{termName(term)} · {t(termLimits[term] === 0 ? "trail.termLoadSkip" : "trail.credits", { n: termLimits[term] })}</button></li>)}</ul>}
          {loadsSaved && <p role="status" className="text-sm mt-2" style={{ color: "var(--success)" }}>{t("trail.termLoadSaved")}</p>}
        </div>
      </Card>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>{t("trail.title")}</h1>
        <button
          type="button"
          data-tour="trail-setup-toggle"
          onClick={() => {
            const next = !showSetup;
            setSetupOpen(next);
            if (next && isSetupComplete) {
              setPendingScrollTarget("trail-setup-panel");
            } else if (!next) {
              setPendingScrollTarget(null);
            }
          }}
          aria-expanded={showSetup}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 min-h-10 text-xs font-semibold transition-colors"
          style={{
            backgroundColor: showSetup ? "var(--accent-light)" : "var(--bg-surface)",
            borderColor: showSetup ? "var(--accent-text)" : "var(--border)",
            color: showSetup ? "var(--accent-text)" : "var(--text-primary)",
          }}
        >
          <Icon name="settings" size={14} />
          <span>{lang === "th" ? "ตั้งค่าแผนและวิชาที่ผ่าน" : "Edit plan & past courses"}</span>
          <Icon name="chevronDown" size={14} className={showSetup ? "rotate-180 transition-transform" : "transition-transform"} />
        </button>
      </div>

      {/* Compact 1-line summary & quick-action bar once setup is done so the Mountain Hero takes center stage */}
      {isSetupComplete && (
        <div
          className="rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1" style={{ color: "var(--text-secondary)" }}>
            {programmeLabel && <span className="font-semibold" style={{ color: "var(--text-primary)" }}>{programmeLabel}</span>}
            {programmeLabel && <span>·</span>}
            <span>{t("trail.goal")}: <strong style={{ color: "var(--text-primary)" }}>{termName(goal.target)}</strong></span>
            <span>·</span>
            <span>{t("trail.credits", { n: goal.maxPerTerm })}</span>
            <span>·</span>
            <span>{t("trail.summers")}: {t(goal.summers ? "trail.summersOn" : "trail.summersOff")}</span>
          </div>
          {!showSetup && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-tour="trail-passed-card"
              disabled={busy}
              onClick={() => setPicking(true)}
              className="rounded-full border px-2.5 py-1 text-xs font-medium disabled:opacity-50"
              style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
            >
              {lang === "th" ? `วิชาที่ผ่าน (${data.passedCount})` : `Past courses (${data.passedCount})`}
            </button>
            <button
              type="button"
              data-tour="trail-transfers-card"
              disabled={busy}
              onClick={openCreditTransfers}
              className="rounded-full border px-2.5 py-1 text-xs font-medium disabled:opacity-50"
              style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
            >
              {t("trail.creditTransfersPill")}
            </button>
            <button
              type="button"
              data-tour="trail-term-limits-btn"
              disabled={busy}
              onClick={() => setLoadEditor("")}
              className="rounded-full border px-2.5 py-1 text-xs font-medium disabled:opacity-50"
              style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
            >
              {t("trail.termLoadTitle")}
            </button>
          </div>
          )}
        </div>
      )}

      {/* First-time setup stays above the hero; once set up, setup opens below Journey so far */}
      {!isSetupComplete && showSetup && setupSection}

      {/* The plan counts this term's courses as done: ask for them if they are not chosen. */}
      <ChooseCoursesCard onChanged={() => load()} onTrail />

      {trail.planningPolicy && (
        <div className="space-y-1 text-xs leading-relaxed">
          <p data-planning-policy style={{ color: "var(--text-tertiary)" }}>{trail.planningPolicy.note[lang]}</p>
          {!trail.achievable && !complete && (
            <p data-planning-policy-accelerated style={{ color: "var(--text-secondary)" }}>
              {t("trail.planningPolicyAcceleratedHint")}
            </p>
          )}
        </div>
      )}

      <div className="space-y-4 transition-opacity" style={{ opacity: saving ? 0.55 : 1 }} aria-busy={saving}>

      {/* Mountain Climb Hero: visual journey, hiking Nong Termie & robot buddies, celebrations, off-trail coach, and crisp progress bar */}
      <div id="trail-hero" data-tour="trail-hero" className="scroll-mt-20">
      <TrailHero
        credits={trail.credits}
        currentTerm={data.currentTerm}
        terms={trail.terms}
        achievable={trail.achievable}
        complete={complete}
        finishTerm={trail.finishTerm}
        earliestTerm={trail.earliestTerm}
        target={trail.target}
        pace={trail.pace}
        customizedTermCount={customizedTerms.length}
        summersOn={goal.summers}
        otherSummersEarliest={data.otherSummers.earliestTerm}
        aimTerm={aimTerm}
        pendingRetakeCount={pendingRetakes.size}
        unplacedCount={trail.unplaced.length}
        busy={busy}
        celebration={celebration}
        onDismissCelebration={() => setCelebration(null)}
        onSelectTerm={scrollToTerm}
        onEnableSummers={() => setGoal({ summers: true })}
        onAimForTerm={(termId) => setGoal({ target: termId })}
        onOpenTermLimits={() => setLoadEditor("")}
        termName={termName}
        progressInfoAria={t("trail.progressInfoAria")}
        progressInfoBody={t("trail.progressInfoBody", { total: trail.credits.total })}
        progressSummaryText={t("trail.progress", { done: Math.max(0, trail.credits.done), now: Math.max(0, trail.credits.thisTerm), left: Math.max(0, trail.credits.left), total: trail.credits.total })}
        exemptionSummary={data.exemptionSummary}
      >
        <CreditAllocationNotice
          allocation={trail.creditAllocation}
          phase="passed"
          courses={data.names}
          unallocatedPassed={data.curriculum?.unallocatedPassed}
          courseMeta={data.curriculum?.courseMeta}
          lockedPassedCodes={data.lockedPassedCodes}
        />
        {/* Passed credits in each part of the curriculum */}
        <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-light)" }}>
          {data.curriculum ? (
            <CurriculumProgress
              view={data.curriculum}
              onOpenPassedCourses={() => setPicking(true)}
              onOpenCreditTransfers={openCreditTransfers}
            />
          ) : <>
            {(["GE", "CORE", "MAJOR_REQ", "MAJOR_ELEC", "FREE"] as const).map((cat) => {
              const c = data.categories.find((item) => item.category === cat);
              const exempt = data.exemptionSummary?.byCategory?.[cat] ?? 0;
              if (!c && exempt <= 0) return null;
              const displayRequired = (c?.required ?? 0) + exempt;
              const displayPassed = (c?.passed ?? 0) + exempt;
              const catPct = displayRequired > 0 ? Math.min(Math.max(0, displayPassed / displayRequired) * 100, 100) : 0;
              return (
                <div key={cat}>
                  <div className="flex justify-between text-xs" style={{ color: "var(--text-tertiary)" }}>
                    <span>{categoryName(cat)}</span>
                    <span>
                      {Math.max(0, displayPassed)}/{displayRequired}
                      {exempt > 0 && <span className="ml-1" style={{ color: "var(--success)" }}>{t("trail.categoryExemptNote", { n: exempt })}</span>}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden mt-0.5" style={{ backgroundColor: "var(--border-light)" }}>
                    <div className="h-full rounded-full" style={{ width: `${catPct}%`, backgroundColor: catPct >= 100 ? "#ffc940" : "var(--success)" }} />
                  </div>
                </div>
              );
            })}
            {data.outline && (
              <div data-tour="trail-curriculum-outline">
                <CurriculumOutline
                  groups={data.outline.groups}
                  courseMeta={data.outline.courseMeta}
                  totalCredits={data.exemptionSummary?.fullTotalCredits ?? trail.credits.total}
                  onOpenPassedCourses={() => setPicking(true)}
                  onOpenCreditTransfers={openCreditTransfers}
                />
              </div>
            )}
          </>}
        </div>
      </TrailHero>
      </div>

      {/* Once setup is complete, expanded setup + Goal + Credit transfers live cleanly right under Journey so far */}
      {isSetupComplete && showSetup && setupSection}

      {!!trail.conditional?.length && <div className="rounded-xl px-4 py-3 text-sm" style={{ backgroundColor: "var(--warning-bg, var(--bg-surface))", color: "var(--text-secondary)" }}>
        <p className="font-medium">{lang === "th" ? "แผนนี้ยังขึ้นอยู่กับเงื่อนไขต่อไปนี้" : "This plan depends on these conditions"}</p>
        <ul className="mt-2 list-disc pl-5 space-y-1">{trail.conditional.map(condition => <li key={condition}>{condition}</li>)}</ul>
      </div>}
      {trail.mandatorySummer && !goal.summers && <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "แผนการเรียนทางการมีวิชาในภาคฤดูร้อน เปิดใช้ภาคฤดูร้อนเพื่อวางแผนตามนั้น" : "The official study plan includes summer study. Enable summer terms to include it."}</p>}
      {/* e-Testing: an extra, earlier chance at this term's finals. Quiet: one line, never above the hero. */}
      {trail.credits.left > 0 && etOpen && etHere > 0 && (
        <p className="text-sm flex gap-2" style={{ color: "var(--text-secondary)" }}>
          <Icon name="clock" size={16} style={{ marginTop: 2, flexShrink: 0, color: "#b45309" }} />
          <span>{t("trail.etChance", { n: etHere, reg: regSpan })} <RuLink href={RU_LINKS.E_SERVICE}>{t("link.etBook")}</RuLink></span>
        </p>
      )}
      {trail.unplaced.length > 0 && (
        <div className="rounded-xl px-4 py-3 text-sm" style={{ backgroundColor: "var(--danger-bg)", color: "var(--danger)" }}>
          <p className="font-semibold">{t("trail.unplacedTitle")}</p>
          {data.curriculum ? <ul className="mt-2 space-y-2">{trail.unplaced.map((u, i) => <li key={`${u.code ?? u.category}-${i}`}>
            <p>{u.code ?? u.label ?? categoryName(u.category)}</p>
            {u.reason === "CHOOSE_REQUIREMENT" && <p className="text-xs">{lang === "th" ? "เลือกวิชาเอกหรือวิชาโทในส่วนหลักสูตรด้านบนก่อน" : "Choose the required track or minor above."}</p>}
            {!!u.details?.length && <p className="text-xs mt-1">{u.details.join(" · ")}</p>}
          </li>)}</ul> : <p className="mt-0.5">
            {trail.unplaced.map((u) => u.code ?? categoryName(u.category)).join(", ")}. {t(data.goal.summers ? "trail.unplacedHint" : "trail.unplacedHintSummer")}
          </p>}
        </div>
      )}

      {/* This term: registered courses ticked and marked, the trail's suggestions not. Ticking
          or unticking saves at once, and every term below is planned again around the result. */}
      <div id={`trail-term-${data.currentTerm.replace(/[^\w-]/g, "_")}`} data-tour="trail-current-term" className="scroll-mt-20">
      <Card>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--accent-2, var(--accent-text))" }}>{t("trail.nowLabel")}</p>
            <h2 className="font-semibold flex items-center gap-1.5 flex-wrap" style={{ color: "var(--accent-text)" }}>
              <span>{termName(data.currentTerm)}</span>
              {currentGraduating && (
                <span className="text-xs font-semibold rounded-full px-2 py-0.5" style={{ backgroundColor: "var(--warning-bg, var(--bg-base))", color: "var(--amber-text)" }}>
                  {t("trail.graduatingTag", { n: currentTermCap })}
                </span>
              )}
            </h2>
          </div>
          <span className="text-sm whitespace-nowrap mt-4" style={{ color: "var(--text-tertiary)" }} aria-live="polite">
            {formatCurrentTermCreditReadout(
              {
                ticking: !!ticking,
                anyOn,
                nowCredits,
                suggestedCredits,
                currentGraduating,
                currentTermCap,
                currentMaxCap,
              },
              t,
            )}
          </span>
        </div>
        <p className="text-xs mt-1 mb-3" style={{ color: "var(--text-tertiary)" }}>
          {nowCourses.length === 0 ? t("trail.nowHintEmpty") : anyOn ? t("trail.nowHint") : t("trail.nowHintNone")}
        </p>
        {!ticking && <CreditAllocationNotice allocation={trail.creditAllocation} phase="current" courses={data.names} />}
        <div className="mb-3 flex flex-wrap gap-x-3 gap-y-2 items-center justify-between">
          <div className="inline-flex items-center gap-1.5 min-w-0 flex-1 basis-52">
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{anyOn ? t("trail.termLoadRegistered") : t("trail.termLoadApplied", { courses: planNow?.items.length ?? 0, credits: planNow?.credits ?? suggestedCredits, max: planNow?.max ?? termLimits[data.currentTerm] ?? (data.currentTerm.startsWith("S/") ? data.limits.summer : goal.maxPerTerm) })}</p>
            {!anyOn && (
              <InfoTip label={t("trail.nowInfoAria")} align="left">
                {t("trail.nowInfoBody")}
              </InfoTip>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <EditCoursesButton count={registeredCount} onClick={() => setEditing(true)} disabled={busy} compact />
            <button type="button" disabled={busy} onClick={() => setLoadEditor(data.currentTerm)} aria-haspopup="dialog" className="min-h-11 px-2 text-sm font-medium disabled:opacity-50" style={{ color: "var(--accent-text)" }}>{t("trail.adjustTermLoad")}</button>
          </div>
        </div>
        {!ticking && anyOn && nowCredits > currentMaxCap && (
          <div
            data-current-over-limit-hint
            role="status"
            className="mb-3 rounded-xl border px-3 py-2.5 text-xs space-y-1.5"
            style={{
              borderColor: "color-mix(in srgb, var(--amber-text) 45%, transparent)",
              backgroundColor: "color-mix(in srgb, var(--amber-text) 7%, var(--bg-surface))",
              color: "var(--text-primary)",
            }}
          >
            <p className="font-semibold" style={{ color: "var(--amber-text)" }}>
              {t("trail.nowOverLimitTitle", { credits: nowCredits, max: currentMaxCap })}
            </p>
            <p style={{ color: "var(--text-secondary)" }}>
              {t("trail.nowOverLimitBody", { term: termName(data.currentTerm) })}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => setPicking(true)}
              className="font-medium underline underline-offset-2 disabled:opacity-50"
              style={{ color: "var(--accent-text)" }}
            >
              {t("trail.nowOverLimitPassedBtn")}
            </button>
          </div>
        )}
        {tickFailed && (
          <p role="alert" className="text-sm mb-3" style={{ color: "var(--danger)" }}>{t("trail.tickFailed")}</p>
        )}
        {visibleNowCourses.length > 0 && (
          <ul className="pick-list" aria-busy={!!ticking}>
            {visibleNowCourses.map(renderNowCourseRow)}
          </ul>
        )}
        {hiddenSuggestedCourses.length > 0 && (
          <div className="mt-2 pt-2 border-t" style={{ borderColor: "var(--border-light)" }}>
            <button
              type="button"
              data-unpicked-suggestions-toggle
              aria-expanded={showUnpickedSuggestions}
              onClick={() => setShowUnpickedSuggestions((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 min-h-11 text-xs font-medium transition-colors"
              style={{
                color: showUnpickedSuggestions ? "var(--accent-text)" : "var(--text-secondary)",
                backgroundColor: showUnpickedSuggestions ? "var(--accent-light)" : "transparent",
              }}
            >
              <span>
                {showUnpickedSuggestions
                  ? t("trail.hideUnpickedSuggestions")
                  : t("trail.showUnpickedSuggestions", { count: hiddenSuggestedCourses.length })}
              </span>
              <Icon
                name="chevronDown"
                size={14}
                className={showUnpickedSuggestions ? "rotate-180 transition-transform" : "transition-transform"}
              />
            </button>
            {showUnpickedSuggestions && (
              <ul className="pick-list mt-1" aria-busy={!!ticking}>
                {hiddenSuggestedCourses.map(renderNowCourseRow)}
              </ul>
            )}
          </div>
        )}
        {placesNow.length > 0 && (
          <ul className="mt-3 space-y-1.5 text-sm" style={{ color: "var(--text-secondary)" }}>
            {placesNow.map((p, i) => (
              <li key={i}>+ {p.label ?? t("trail.freeElective")} · {categoryName(p.category)} · {t("trail.credits", { n: p.credits })}</li>
            ))}
          </ul>
        )}
        {/* How this term's week and finals look, with a full preview. */}
        {previewCourses.length > 0 && data.examWindows && (
          <div className="mt-3"><FitSummary courses={previewCourses} windows={data.examWindows} onPreview={() => setPreviewing(true)} /></div>
        )}
      </Card>
      </div>

      {/* Upcoming / other semesters stay collapsed by default so Pathways focuses on the current term first. */}
      {laterTerms.length > 0 && (
        <div data-upcoming-terms-section className="space-y-4">
          <div
            className="rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                {lang === "th"
                  ? `แผนการเรียนภาคถัดไป (${laterTerms.length} ภาค)`
                  : `Upcoming semester plans (${laterTerms.length} ${laterTerms.length === 1 ? "term" : "terms"})`}
              </p>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                {laterTerms.length === 1
                  ? termName(laterTerms[0].term)
                  : `${termName(laterTerms[0].term)} – ${termName(laterTerms[laterTerms.length - 1].term)}`}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <InfoTip label={t("trail.upcomingInfoAria")} align="right">
                {t("trail.upcomingInfoBody")}
              </InfoTip>
              <button
                type="button"
                data-upcoming-terms-toggle
                aria-expanded={showUpcomingTerms}
                onClick={() => setShowUpcomingTerms((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 min-h-11 text-xs font-semibold shrink-0 transition-colors"
                style={{
                  backgroundColor: showUpcomingTerms ? "var(--accent-light)" : "var(--bg-base)",
                  borderColor: showUpcomingTerms ? "var(--accent-text)" : "var(--border)",
                  color: showUpcomingTerms ? "var(--accent-text)" : "var(--text-primary)",
                }}
              >
                <span>
                  {showUpcomingTerms
                    ? (lang === "th" ? "ซ่อนแผนเทอมถัดไป" : "Hide upcoming terms")
                    : (lang === "th" ? "ดูแผนเทอมถัดไป" : "Show upcoming terms")}
                </span>
                <Icon name="chevronDown" size={14} className={showUpcomingTerms ? "rotate-180 transition-transform" : "transition-transform"} />
              </button>
            </div>
          </div>

          {showUpcomingTerms && (
            <>
              {laterHasPendingRetake && (
                <p
                  data-upcoming-retake-note
                  className="text-xs leading-relaxed px-1"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {t("trail.upcomingRetakeNote")}
                </p>
              )}
              {/* Prompt right where students look for summer terms when summer is currently switched off. */}
              {!complete && !goal.summers && (
                <div
                  className="rounded-xl border border-dashed px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: "color-mix(in srgb, var(--accent) 42%, var(--border))", backgroundColor: "var(--bg-surface)" }}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <Icon name="sun" size={18} style={{ marginTop: 2, flexShrink: 0, color: "var(--accent-2, var(--accent-text))" }} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>{t("trail.summerHiddenTitle")}</p>
                      <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>{t("trail.summerHiddenHint", { n: data.limits.summer })}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setGoal({ summers: true })}
                    className="rounded-xl px-3.5 min-h-10 text-sm font-semibold shrink-0 disabled:opacity-50"
                    style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)", border: "1px solid color-mix(in srgb, var(--accent) 32%, transparent)" }}
                  >
                    + {t("trail.enableSummers")}
                  </button>
                </div>
              )}

              {/* The terms after this one */}
              {laterTerms.map((term, termIndex) => (
        <div key={term.term} id={`trail-term-${term.term.replace(/[^\w-]/g, "_")}`} data-tour={termIndex === 0 ? "trail-future-term" : undefined} className="scroll-mt-20">
        <Card>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <h2 className="font-semibold flex items-center gap-1.5 flex-wrap" style={{ color: "var(--accent-text)" }}>
              {term.kind === "S" && <Icon name="sun" size={16} style={{ color: "var(--accent-2, var(--accent-text))" }} />}
              <span>{termName(term.term)}</span>
              {term.manual && (
                <span className="text-xs font-medium rounded-full px-2 py-0.5" style={{ backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)", color: "var(--accent-text)" }}>
                  {t("trail.futureManualTag")}
                </span>
              )}
            </h2>
            <span className="text-sm whitespace-nowrap" style={{ color: "var(--text-tertiary)" }}>{t("trail.credits", { n: term.credits })}</span>
          </div>
          <div className="flex flex-wrap gap-x-3 items-center justify-between mb-2">
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("trail.termLoadApplied", { courses: term.items.length, credits: term.credits, max: term.max })}</p>
            <button disabled={busy} onClick={() => setLoadEditor(term.term)} aria-haspopup="dialog" className="min-h-11 px-2 text-sm font-medium disabled:opacity-50" style={{ color: "var(--accent-text)" }}>{t("trail.adjustTermLoad")}</button>
          </div>
          {/* A summer, as the university's regulation sets it (server/src/trail.ts, CREDIT_LIMITS). */}
          {term.kind === "S" && term.max === 0 && <p className="text-xs mb-2.5" style={{ color: "var(--text-secondary)" }}>{t("trail.termLoadSkipped")}</p>}
          {term.kind === "S" && term.max > 0 && (
            <div className="flex items-start gap-1.5 -mt-1 mb-2.5">
              <p className="text-xs flex-1 min-w-0" style={{ color: "var(--text-tertiary)" }}>{t("trail.summerFacts", { n: data.limits.summer })}</p>
              {data.publishedSummer?.[term.term] ? (
                <InfoTip label={t("trail.summerOfficialInfoAria")}>
                  {t("trail.summerOfficialInfoBody", { term: termName(term.term) })}
                </InfoTip>
              ) : (
                <InfoTip label={t("trail.summerScheduleInfoAria")}>
                  {t("trail.summerScheduleInfoBody", { term: termName(term.term) })}
                </InfoTip>
              )}
            </div>
          )}
          {((term.kind !== "S" && term.max > data.limits.regular) || (term.kind === "S" && term.max > data.limits.summer)) && (
            <div className="text-xs mb-2.5 rounded-lg px-2.5 py-2 space-y-0.5" style={{ color: "var(--amber-text)", backgroundColor: "var(--warning-bg, var(--bg-base))" }}>
              <p>
                {term.kind === "S"
                  ? (lang === "th"
                    ? `โควตาภาคฤดูร้อนที่กาขอจบ (เกินเกณฑ์ปกติ ${data.limits.summer} หน่วยกิต) — สำหรับภาคสุดท้ายที่กาขอจบการศึกษาเท่านั้น (หน่วยกิตคงเหลือต้องไม่เกิน 30 นก. และลงได้สูงสุด ${data.limits.graduatingSummer ?? 18} นก.)`
                    : `Graduating summer cap (above the normal ${data.limits.summer}-credit limit) — for graduating summer terms only (remaining degree credits must be ≤ 30, max ${data.limits.graduatingSummer ?? 18} credits).`)
                  : (lang === "th"
                    ? `โควตาภาคที่คาดว่าจะจบ (เกินเกณฑ์ปกติ ${data.limits.regular} หน่วยกิต) — ต้องยื่นคำร้องขออนุมัติลงทะเบียนเกินเกณฑ์จากคณะ/คณบดี (เพดานอาจต่างกันตามคณะ)`
                    : `Graduating-term cap (above the normal ${data.limits.regular}-credit limit) — requires faculty/dean approval, and exact caps may vary by faculty.`)}
              </p>
              {trail.finishTerm && term.term !== trail.finishTerm && (
                <p style={{ color: "var(--text-secondary)" }}>
                  {lang === "th"
                    ? "หมายเหตุ: แผนยังมีวิชาในภาคถัดไป สิทธิ์ลงทะเบียนเกินเกณฑ์ปกติใช้ได้เฉพาะภาคสุดท้ายที่คาดว่าจะจบการศึกษาเท่านั้น"
                    : "Note: courses still remain in a later term; over-limit approval normally applies only to your graduating term."}
                </p>
              )}
            </div>
          )}
          <ul className="space-y-2.5">
            {term.items.map((item, i) => (
              <li key={`${item.code ?? item.category}-${i}`}>
                <div className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                  {item.code ? (
                    <>
                      <CourseChip code={item.code} className="mr-1.5" />
                      {nameOf(item.code)}
                    </>
                  ) : (
                    <span className="font-normal" style={{ color: "var(--text-secondary)" }}>{item.label ?? t("trail.freeElective")}</span>
                  )}
                </div>
                {/* Kept short: the category, whether it is hers to choose, and a warning only
                    when the course has NOT run in every recorded term of this kind. */}
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                  {item.code && pendingRetakes.has(item.code) && <RetakeTag />}
                  <span>
                    {categoryName(item.category)}
                    {data.curriculum && ` · ${t("trail.credits", { n: item.credits })}`}
                    {item.extra && ` · ${lang === "th" ? "วิชาเพิ่มเติมตามบุพวิชา" : "Additional prerequisite course"}`}
                    {item.type === "choice" && ` · ${data.curriculum ? (lang === "th" ? "วิชาที่แนะนำ เปลี่ยนได้" : "Suggested choice, changeable") : t("trail.yourChoice")}`}
                    {item.type === "free" && ` · ${t("trail.anyCourse")}`}
                    {/* A later term's e-Testing list is announced each term: say only what was offered before. */}
                    {item.code && data.etestingBefore?.[item.code] && ` · ${t("trail.etBefore", { term: termName(data.etestingBefore[item.code]) })}`}
                    {item.code && (item.offered === null || item.offered < item.of) && (
                      <span style={{ color: "var(--warning, var(--danger))" }}>
                        {" · "}
                        {item.offered === null ? t("trail.noRecord") : t("trail.offered", { k: item.offered, n: item.of, kind: kindName(term.kind) })}
                      </span>
                    )}
                  </span>
                </div>
                {!!item.conditions?.length && <p className="text-xs mt-1" style={{ color: "var(--warning, var(--text-secondary))" }}>{item.conditions.join(" · ")}</p>}
                {!!item.warnings?.length && <p className="text-xs mt-1" style={{ color: "var(--amber-text, var(--warning, var(--danger)))" }}>{item.warnings.join(" · ")}</p>}
                {/* In a summer: official ม.ร.30 schedule when published (e.g. S/69 Central), otherwise past-summer reference. */}
                {term.kind === "S" && item.code && (() => {
                  const officialForTerm = data.publishedSummer?.[term.term];
                  const run = officialForTerm ? officialForTerm[item.code] : data.lastSummer[item.code];
                  if (!run) return null;
                  const isOfficial = !!officialForTerm;
                  const examPart = run.exam_date
                    ? t(isOfficial ? "trail.officialSummerExam" : "trail.lastSummerExam", { date: formatDate(run.exam_date, lang), slot: run.exam_slot ?? "" })
                    : run.exam_note
                      ? (run.exam_note === "คณะจัดสอบเอง" ? t("exams.facultyTitle") : run.exam_note)
                      : "";
                  const details = [...run.classes.map(classLine), examPart].filter(Boolean).join(" · ");
                  return (
                    <div
                      {...(isOfficial ? { "data-official-summer-schedule": "" } : { "data-last-summer-ref": "" })}
                      className="text-xs mt-1 rounded-lg px-2.5 py-1.5"
                      style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-secondary)" }}
                    >
                      <span className="font-medium">
                        {t(isOfficial ? "trail.officialSummer" : "trail.lastSummer", { term: termName(run.term) })}
                      </span>
                      {details ? ` ${details}` : ""}
                    </div>
                  );
                })()}
                {item.type === "choice" && (item.alternatives?.length ?? 0) > 0 && (
                  <details className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                    <summary className="tap-area cursor-pointer" style={{ color: "var(--accent-text)" }}>
                      {t("trail.alternatives", { n: item.alternatives!.length })}
                    </summary>
                    <ul className="mt-1 space-y-1">
                      {item.alternatives!.map((code) => (
                        <li key={code} className="flex flex-wrap items-center gap-1"><CourseChip code={code} className="mr-1.5" /><span className="flex-1">{nameOf(code)}</span>{data.curriculum && <button disabled={busy} onClick={() => preferCourse(code, [item.code ?? "", ...(item.alternatives ?? [])])} className="min-h-11 px-2 rounded-lg disabled:opacity-50" style={{ color: "var(--accent-text)" }}>{lang === "th" ? "ต้องการวิชานี้" : "Prefer this course"}</button>}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
          {term.max > 0 && (
            <div className="mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-2" style={{ borderColor: "var(--border-light)" }}>
              {term.manual ? (
                <button
                  type="button"
                  disabled={busy || resettingTerm === term.term}
                  onClick={async () => {
                    setResettingTerm(term.term);
                    const id = ++latest.current;
                    try {
                      const updated = await putJSON<TrailData>("/api/trail/term-plan", { term: term.term, codes: null });
                      if (id === latest.current) setData(updated);
                    } finally {
                      setResettingTerm(null);
                    }
                  }}
                  className="min-h-11 px-2 text-xs font-medium disabled:opacity-50"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {resettingTerm === term.term ? t("trail.replanning") : t("trail.futureResetAuto")}
                </button>
              ) : <span />}
              <button
                type="button"
                data-tour={termIndex === 0 ? "trail-future-edit-btn" : undefined}
                disabled={busy || resettingTerm !== null}
                onClick={() => setFutureEditing(term.term)}
                aria-haspopup="dialog"
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 min-h-11 text-xs font-semibold disabled:opacity-50"
                style={{ borderColor: "var(--border)", color: "var(--accent-text)", backgroundColor: "var(--bg-base)" }}
              >
                <Icon name="edit" size={14} />
                <span>{t("trail.futureEdit")}</span>
              </button>
            </div>
          )}
        </Card>
        </div>
      ))}
            </>
          )}
        </div>
      )}
      </div>

      {/* What it is based on, and what it cannot know */}
      <p className="text-xs flex gap-2" style={{ color: "var(--text-tertiary)" }}>
        <Icon name="info" size={14} style={{ marginTop: 2, flexShrink: 0 }} />
        <span>
          {t("trail.basis", { n: data.history.length, from: termName(data.history[0] ?? data.currentTerm), to: termName(data.history.at(-1) ?? data.currentTerm) })}
        </span>
      </p>

      {picking && <PassedPicker onClose={() => { setPicking(false); setHistoryRevision(n => n + 1); load(); }} />}
      {editing && <TermCoursesPicker onClose={() => { setEditing(false); load(); }} />}
      {previewing && data.examWindows && <TermPreview courses={previewCourses} windows={data.examWindows} canBook={anyOn} onClose={() => { setPreviewing(false); load(); }} />}
      {loadEditor !== null && <TermLoadEditor saved={termLimits} terms={trail.terms} currentTerm={data.currentTerm} currentRegistered={nowCredits} defaultRegular={goal.maxPerTerm} summers={goal.summers} regularMin={data.limits.regularMin} regularMax={data.limits.regular} graduatingMax={data.limits.graduatingRegular ?? 30} summerMax={data.limits.summer} graduatingSummerMax={data.limits.graduatingSummer ?? 18} focusTerm={loadEditor || undefined} busy={busy} onCancel={() => setLoadEditor(null)} onSave={saveTermLimits} />}
      {futureEditing !== null && (
        <FutureTermPicker
          term={futureEditing}
          termName={termName}
          pendingRetakes={pendingRetakes}
          onClose={() => setFutureEditing(null)}
          onAdjustLimit={() => {
            const target = futureEditing;
            setFutureEditing(null);
            setLoadEditor(target);
          }}
          onSaved={(updated) => {
            latest.current++;
            setData(updated as TrailData);
          }}
        />
      )}
    </div>
  );
}
