import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { filterCourseOptions } from "../courseSelect.ts";
import { lectureLabel, lectureLabelContext, partitionLectures } from "../lectureLabel";
import { useT } from "../i18n.tsx";
import Icon from "../components/Icon.tsx";
import {
  getJSON,
  postJSON,
  postForm,
  putJSON,
  deleteJSON,
  type Material,
  type MaterialPage,
  type Chapter,
  type Course,
  type ApiError,
} from "../api.ts";
import { useSubscription, handleSubscriptionError } from "../components/SubscriptionGate.tsx";
import { useAiConsent } from "../components/AiConsent.tsx";
import { AddButton, Card, ConfirmDialog, ErrorBox, InfoTip, Loading } from "../components/ui.tsx";
import { CourseChip } from "../components/CourseTitle.tsx";
import { CourseSelect } from "../components/CourseSelect.tsx";
import { OnDemandLinks } from "../components/OnDemandLinks.tsx";
import { hasPendingUpload, takePendingUpload } from "../shareIntake.ts";
import { BASE } from "../base.ts";
import { readLectureLink } from "../lectureLink.ts";
import { consumeCourseFocus } from "../courseFocus.ts";
import { inNativeApp } from "../native.ts";
import { affectsCurrentCourses, usePlanningChanged } from "../planningChanges.ts";
import ReportAiButton from "../components/ReportAiButton.tsx";
import { OfficialStudyNotes } from "../components/OfficialStudyNotes.tsx";
import { PolicyTransitionBanner } from "../components/PolicyUpdateModal.tsx";
import { SUPPORT_LINKS } from "../support/supportContact.ts";

import { AnnotationSearch } from "../components/AnnotationSearch.tsx";
import {
  SavedLecture,
  LectureShortcuts,
  buildWordHighlightRegex,
  loadLectureCourses,
  loadLectureList,
  type OpenLecture,
  type LectureCourse,
  type UnrecordedCourse,
  type LectureSearchHit,
} from "../components/SavedLecture.tsx";

type View = "list" | "detail" | "pages" | "transcript";

export default function Library() {
  const [target, setTarget] = useState(readLectureLink);
  if (target && target !== "1") {
    return <LinkedLecture target={target} onBack={() => setTarget(null)} />;
  }
  return <LibraryContents />;
}

function LinkedLecture({ target, onBack }: { target: string; onBack: () => void }) {
  const { t } = useT();
  const [which, setWhich] = useState<OpenLecture | null>(null);
  const [status, setStatus] = useState<"loading" | "missing" | "failed">("loading");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setStatus("loading");
    loadLectureCourses().then(courses => {
      if (!active) return;
      const [session, at] = target.split("@");
      const code = session.split("-")[0];
      const lecture = courses.find(c => c.code === code)?.lectures.find(l => `${code}-${l.no}` === session);
      if (at !== undefined && lecture?.transcript) {
        setWhich({ code, lecture, tab: "transcript", atMs: Number(at) });
      } else if (at === undefined && lecture?.has_summary) {
        setWhich({ code, lecture, tab: "notes" });
      } else {
        setStatus("missing");
      }
    }).catch(() => { if (active) setStatus("failed"); });
    return () => { active = false; };
  }, [target, retry]);

  return <div className="space-y-3">
    <button onClick={onBack} className="text-sm min-h-11" style={{ color: "var(--accent-text)" }}>
      ← {t("lib.lectures")}
    </button>
    {which ? <SavedLecture which={which} onDeleted={onBack} />
      : status === "loading" ? <Loading>{t("status.connecting")}</Loading>
      : status === "missing" ? (
        target.includes("@") ? (
          <ErrorBox>{t("lib.transcriptMissing")}</ErrorBox>
        ) : (
          <Card>
            <div className="space-y-2">
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("lec.summaryPendingNotice")}</p>
              <a
                href={SUPPORT_LINKS.friend}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 min-h-11 text-sm font-medium"
                style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
              >
                {t("lec.contactLineSupport")} ↗
              </a>
            </div>
          </Card>
        )
      )
      : <ErrorBox onRetry={() => setRetry(n => n + 1)}>{t("lib.loadFailed")}</ErrorBox>}
  </div>;
}

function LibraryContents() {
  const { t } = useT();
  const [focusedCourse] = useState(() => consumeCourseFocus("library")?.code);
  const [view, setView] = useState<View>("list");
  const [materials, setMaterials] = useState<Material[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [currentCodes, setCurrentCodes] = useState<string[]>([]);
  const [selected, setSelected] = useState<Material | null>(null);
  const [transcript, setTranscript] = useState<OpenLecture | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      setLoading(true);
      const [m, c] = await Promise.all([
        getJSON<{ materials: Material[] }>("/api/materials"),
        getJSON<{ courses: Course[]; currentCodes?: string[] }>("/api/courses"),
      ]);
      setMaterials(m.materials);
      setCourses(c.courses);
      setCurrentCodes(c.currentCodes ?? []);
    } catch {
      setError(t("lib.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Loading>{t("status.connecting")}</Loading>;

  return (
    <div className="space-y-3">
      {view !== "list" && (
        <button
          onClick={() => { setView("list"); setSelected(null); }}
          className="text-sm min-h-11"
          style={{ color: "var(--accent-text)" }}
        >
          ← {t("lib.title")}
        </button>
      )}

      {view === "list" && <div data-tour="library-lectures-tab"><LectureLinks initialCourse={transcript?.code ?? focusedCourse} onRead={(tr) => { setTranscript(tr); setView("transcript"); }} /></div>}
      {view === "list" && <div data-tour="library-official-notes"><OfficialStudyNotes /></div>}
      {view === "transcript" && transcript && (
        <SavedLecture which={transcript} onDeleted={() => { setView("list"); setTranscript(null); }} />
      )}
      {view === "list" && (
        <div data-tour="library-docs-tab">
          <MaterialList
            materials={materials}
            courses={courses}
            currentCodes={currentCodes}
            error={error}
            onSelect={(m) => { setSelected(m); setView("detail"); }}
            onReload={load}
          />
        </div>
      )}
      {view === "detail" && selected && (
        <MaterialDetail
          material={selected}
          onViewPages={() => setView("pages")}
          onOpenLecture={(tr) => { setTranscript(tr); setView("transcript"); }}
          onReload={load}
          onBack={() => { setView("list"); setSelected(null); }}
        />
      )}
      {view === "pages" && selected && (
        <PageViewer materialId={selected.id} filename={selected.filename} />
      )}
    </div>
  );
}

/**
 * The university's recorded lectures for the student's courses.
 * - "Watch" opens the lecture on the RU site (the student signs in there).
 * - A student can import their own transcripts: the collector script
 *   (/collector/ru-vod.js) runs on the RU site in their signed-in browser and
 *   saves a .json file, which is imported here. See docs/LECTURE_TRANSCRIPTS_PLAN.md.
 */
export function LectureLinks({ onRead, initialCourse, showOnDemand = true }: { onRead: (t: OpenLecture) => void; initialCourse?: string; showOnDemand?: boolean }) {
  const { t } = useT();
  const [courses, setCourses] = useState<LectureCourse[]>([]);
  const [unrecorded, setUnrecorded] = useState<UnrecordedCourse[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [courseQuery, setCourseQuery] = useState("");
  const [topicHits, setTopicHits] = useState<LectureSearchHit[]>([]);
  const [topicLoading, setTopicLoading] = useState(false);
  const [topicError, setTopicError] = useState(false);
  const [topicResolvedQuery, setTopicResolvedQuery] = useState("");
  const [open, setOpen] = useState<string | null>(initialCourse ?? null);
  const [showOthers, setShowOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bookmarkRef = useRef<HTMLAnchorElement>(null);
  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      const result = await loadLectureList();
      if (sequence !== loadSequence.current) return;
      setCourses(result.courses);
      setUnrecorded(result.unrecorded);
      setLoadFailed(false);
    } catch {
      if (sequence !== loadSequence.current) return;
      setLoadFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  usePlanningChanged(change => { if (affectsCurrentCourses(change)) void load(); });
  // A course opened from elsewhere (back from a lecture, a link, an import) that sits in
  // "Other subjects" opens that group too, once.
  useEffect(() => {
    if (open !== null && courses.some((c) => c.code === open && !c.mine)) setShowOthers(true);
  }, [open, courses]);

  useEffect(() => {
    const trimmed = courseQuery.trim();
    const looksLikeCourseCode = /^[A-Za-z]{2,4}[\s-]?\d{1,4}$/.test(trimmed);
    const hasCourseMatch = looksLikeCourseCode && filterCourseOptions([...courses, ...unrecorded], trimmed).length > 0;
    if (trimmed.length < 2 || hasCourseMatch) {
      setTopicHits([]);
      setTopicLoading(false);
      setTopicError(false);
      setTopicResolvedQuery(trimmed);
      return;
    }
    let alive = true;
    setTopicLoading(true);
    setTopicError(false);
    const timer = setTimeout(() => {
      getJSON<{ hits: LectureSearchHit[] }>(`/api/lectures/search?q=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          if (!alive) return;
          setTopicHits(res.hits);
          setTopicResolvedQuery(trimmed);
          setTopicLoading(false);
          setTopicError(false);
        })
        .catch(() => {
          if (!alive) return;
          setTopicHits([]);
          setTopicLoading(false);
          setTopicError(true);
        });
    }, 220);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [courseQuery, courses, unrecorded]);

  // Inside the apps there is no bookmark bar and no RU page to run it on: no transcript import,
  // no collector bookmark (STORE_FIX_SPEC D20). The website keeps both.
  const inApp = inNativeApp();
  // React refuses javascript: links in JSX, so the bookmark's address is set here.
  useEffect(() => {
    if (inNativeApp()) return;
    const src = `${window.location.origin}${BASE}/collector/ru-vod.js`;
    bookmarkRef.current?.setAttribute(
      "href",
      `javascript:(function(){var s=document.createElement('script');s.src='${src}?'+Date.now();document.body.appendChild(s)})()`,
    );
  }, [showHelp]);

  async function importFile(file: File) {
    setBusy(true);
    setMessage(null);
    try {
      const bundle = JSON.parse(await file.text());
      const r = await postJSON<{ courses: string[]; saved: number }>("/api/lectures/transcripts/import", bundle);
      setMessage({ ok: true, text: t("lib.importDone", { n: r.saved, course: r.courses.join(", ") }) });
      setOpen(r.courses[0] ?? null);
      await load();
    } catch (e) {
      setMessage({ ok: false, text: (e as ApiError)?.error ?? t("lib.importBad") });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  if (courses.length === 0 && (!showOnDemand || unrecorded.length === 0) && !loadFailed) return null;
  const mine = courses.filter((c) => c.mine);
  const visibleUnrecorded = showOnDemand ? unrecorded : [];
  const grouped = mine.length > 0 || visibleUnrecorded.length > 0;

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("lib.lectures")}</h2>
        <InfoTip label={t("lib.lecturesInfoAria")}>{t("lib.lecturesInfoBody")}</InfoTip>
      </div>
      {loadFailed && <ErrorBox onRetry={load}>{t("lib.loadFailed")}</ErrorBox>}
      <p className="text-xs mt-0.5 mb-2" style={{ color: "var(--text-tertiary)" }}>{t("lib.lecturesHint")}</p>
      <div className="mb-2.5"><PolicyTransitionBanner scope="lectures" /></div>
      {!grouped && !loadFailed && (
        <p className="text-xs rounded-xl px-3 py-2 mb-2" style={{ backgroundColor: "var(--bg-accent)", color: "var(--text-secondary)" }}>
          {t("lib.lecturesPickHint")}
        </p>
      )}

      <AnnotationSearch onOpen={(code, no, annotationId, source) => {
        const lecture = courses.find((c) => c.code === code)?.lectures.find((l) => l.no === no);
        if (lecture && (source === "transcript" ? lecture.transcript : lecture.has_summary)) {
          onRead({ code, lecture, tab: source === "transcript" ? "transcript" : "notes", annotationId });
        }
      }}/>

      {(courses.length > 0 || visibleUnrecorded.length > 0) && (
        <LectureCourseList
          courses={courses}
          unrecorded={visibleUnrecorded}
          query={courseQuery}
          onQueryChange={setCourseQuery}
          open={open}
          onOpenChange={setOpen}
          showOthers={showOthers}
          onShowOthersChange={setShowOthers}
          onRead={onRead}
          showOnDemand={showOnDemand}
          loadFailed={loadFailed}
          topicHits={topicHits}
          topicLoading={topicLoading}
          topicError={topicError}
          topicResolvedQuery={topicResolvedQuery}
        />
      )}

      {/* Import a transcript file made by the collector (the website only) */}
      {!inApp && <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="rounded-lg border px-3 min-h-11 text-sm font-medium disabled:opacity-50"
          style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
        >
          {busy ? t("lib.importing") : t("lib.importTranscripts")}
        </button>
        <button
          onClick={() => setShowHelp((v) => !v)}
          aria-expanded={showHelp}
          className="text-sm min-h-11 px-1"
          style={{ color: "var(--accent-text)" }}
        >
          {t("lib.howToGet")}
        </button>
      </div>}
      {message && (
        <p role="status" className="text-sm mt-2" style={{ color: message.ok ? "var(--success)" : "var(--danger)" }}>
          {message.text}
        </p>
      )}
      {!inApp && showHelp && <TranscriptImportHelp bookmarkRef={bookmarkRef} />}
    </Card>
  );
}

function highlightSnippetText(text: string, regex: RegExp | null) {
  if (!regex) return text;
  return text.split(regex).map((part, i) =>
    i % 2 ? <mark key={i} className="lecture-highlight">{part}</mark> : part,
  );
}

function LectureTopicHitList({
  hits,
  query,
  courses = [],
  showCourseChip = true,
  onRead,
}: {
  hits: readonly LectureSearchHit[];
  query: string;
  courses?: readonly LectureCourse[];
  showCourseChip?: boolean;
  onRead: (t: OpenLecture) => void;
}) {
  const { t } = useT();
  const regex = useMemo(() => buildWordHighlightRegex(query), [query]);
  const courseMap = useMemo(() => new Map(courses.map((c) => [c.code, c])), [courses]);

  return (
    <ul className="space-y-1.5">
      {hits.map((hit, idx) => {
        const matchedCourse = courseMap.get(hit.course_code);
        const labelCtx = matchedCourse ? lectureLabelContext(matchedCourse.lectures.map((l) => l.no)) : undefined;
        const lecture = matchedCourse?.lectures.find((l) => l.no === hit.session_no) ?? {
          no: hit.session_no,
          url: hit.url,
          has_summary: hit.has_summary,
          transcript: hit.transcript,
        };
        const sourceBadge =
          hit.source === "summary"
            ? t("lib.topicSourceSummary")
            : t("lib.topicSourceTranscript", { time: hit.time_label ?? "" });

        return (
          <li key={`${hit.course_code}-${hit.session_no}-${hit.source}-${hit.cue_index ?? hit.line ?? idx}`}>
            <button
              type="button"
              onClick={() =>
                onRead({
                  code: hit.course_code,
                  lecture,
                  tab: hit.source === "summary" ? "notes" : "transcript",
                  summaryLine: hit.line,
                  atMs: hit.startMs,
                  cueIndex: hit.cue_index,
                  searchQuery: query.trim(),
                })
              }
              className="w-full text-left rounded-xl border px-3 py-2.5 min-h-11 transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{ borderColor: "var(--border-light)", background: "var(--bg-surface)" }}
            >
              <span className="flex flex-wrap items-center gap-1.5 text-xs">
                {showCourseChip && <CourseChip code={hit.course_code} />}
                <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                  {lectureLabel(t, hit.session_no, labelCtx)}
                </span>
                <span
                  className="rounded-md px-1.5 py-0.5 font-medium tabular-nums"
                  style={{ background: "var(--accent-light)", color: "var(--accent-text)" }}
                >
                  {sourceBadge}
                </span>
              </span>
              {hit.heading && (
                <span className="block text-xs font-medium mt-1" style={{ color: "var(--text-primary)" }}>
                  {highlightSnippetText(hit.heading, regex)}
                </span>
              )}
              <span className="block text-xs mt-0.5 line-clamp-2" style={{ color: "var(--text-secondary)" }}>
                {highlightSnippetText(hit.snippet, regex)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Filterable course & topic search list for LectureLinks.
 * Current-term courses sit first; the rest fold under "Other subjects" when browsing,
 * and auto-expand with matching results while searching by course code, title, or lecture topic.
 */
export function LectureCourseList({
  courses,
  unrecorded,
  query,
  onQueryChange,
  open,
  onOpenChange,
  showOthers,
  onShowOthersChange,
  onRead,
  showOnDemand = true,
  loadFailed = false,
  topicHits = [],
  topicLoading = false,
  topicError = false,
  topicResolvedQuery = "",
}: {
  courses: readonly LectureCourse[];
  unrecorded: readonly UnrecordedCourse[];
  query: string;
  onQueryChange: (value: string) => void;
  open: string | null;
  onOpenChange: (code: string | null) => void;
  showOthers: boolean;
  onShowOthersChange: (value: boolean) => void;
  onRead: (t: OpenLecture) => void;
  showOnDemand?: boolean;
  loadFailed?: boolean;
  topicHits?: readonly LectureSearchHit[];
  topicLoading?: boolean;
  topicError?: boolean;
  topicResolvedQuery?: string;
}) {
  const { t, lang } = useT();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mine = useMemo(() => courses.filter((c) => c.mine), [courses]);
  const visibleUnrecorded = useMemo(() => (showOnDemand ? unrecorded : []), [showOnDemand, unrecorded]);
  const grouped = mine.length > 0 || visibleUnrecorded.length > 0;
  const allMine = useMemo(
    () => [...mine, ...visibleUnrecorded].sort((x, y) => x.code.localeCompare(y.code)),
    [mine, visibleUnrecorded],
  );
  const allOthers = useMemo(
    () => (grouped ? courses.filter((c) => !c.mine) : courses),
    [courses, grouped],
  );
  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length > 0;
  const filteredMine = useMemo(
    () => (isSearching ? filterCourseOptions(allMine, query) : allMine),
    [allMine, isSearching, query],
  );
  const filteredOthers = useMemo(
    () => (isSearching ? filterCourseOptions(allOthers, query) : allOthers),
    [allOthers, isSearching, query],
  );
  const totalMatches = filteredMine.length + filteredOthers.length;
  const hasTopicHits = isSearching && topicHits.length > 0;
  const waitingTopics = isSearching && topicLoading && trimmedQuery.length >= 2;
  const showTopicSection = isSearching && (hasTopicHits || waitingTopics || topicError);
  const nothingFound = isSearching && totalMatches === 0 && !hasTopicHits && !waitingTopics && !topicError;
  const othersOpen = !grouped || isSearching || showOthers;

  const courseItem = (c: LectureCourse) => (
    <LectureCourseItem
      key={c.code}
      course={c}
      isOpen={open === c.code}
      onToggle={() => onOpenChange(open === c.code ? null : c.code)}
      onRead={onRead}
      showOnDemand={showOnDemand}
      loadFailed={loadFailed}
    />
  );

  return (
    <div className="space-y-2">
      <div className="space-y-1.5">
        <div className="relative flex items-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] transition-colors focus-within:border-[var(--accent)]">
          <span className="pl-3 pr-2 flex items-center shrink-0 pointer-events-none text-[var(--text-tertiary)]">
            <Icon name="search" size={16} />
          </span>
          <input
            ref={searchInputRef}
            type="text"
            inputMode="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault();
                onQueryChange("");
              }
            }}
            placeholder={t("lib.courseSearch")}
            aria-label={t("lib.courseSearch")}
            className="flex-1 min-w-0 min-h-11 bg-transparent py-2 pr-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus-visible:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange("");
                searchInputRef.current?.focus();
              }}
              aria-label={t("lib.courseSearchClear")}
              className="w-11 h-11 flex items-center justify-center shrink-0 rounded-r-lg text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
            >
              <Icon name="x" size={16} />
            </button>
          )}
        </div>
        {isSearching && totalMatches > 0 && (
          <p role="status" className="text-xs text-[var(--text-tertiary)]">
            {t("lib.courseSearchCount", { n: totalMatches })}
          </p>
        )}
      </div>

      {nothingFound ? (
        <p role="status" className="text-sm py-2" style={{ color: "var(--text-tertiary)" }}>
          {t("lib.courseSearchEmpty", { q: trimmedQuery })}
        </p>
      ) : (
        <>
          {grouped && filteredMine.length > 0 && (
            <ul className="space-y-1.5">
              {filteredMine.map((c) => "lectures" in c ? courseItem(c as LectureCourse) : (
                <li key={c.code} className="rounded-xl border px-3 py-3" style={{ borderColor: "var(--border-light)" }}>
                  <span className="block text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                    <CourseChip code={c.code} className="mr-1.5" />
                    {lang === "en" && c.name_en ? c.name_en : (c.name_th || c.name_en)}
                  </span>
                  <span className="block text-xs mt-1 mb-2" style={{ color: "var(--text-tertiary)" }}>
                    {t("lec.summaryPendingNotice")}{" "}
                    <a href={SUPPORT_LINKS.friend} target="_blank" rel="noreferrer" className="underline font-medium" style={{ color: "var(--accent-text)" }}>
                      {t("lec.contactLineSupport")} ↗
                    </a>
                  </span>
                  <OnDemandLinks code={c.code} data={c.onDemand ?? null} refreshFailed={loadFailed}/>
                </li>
              ))}
            </ul>
          )}

          {grouped && filteredOthers.length > 0 && (
            isSearching ? (
              <p className="pt-1 text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
                {t("lib.otherSubjects", { n: filteredOthers.length })}
              </p>
            ) : (
              <button onClick={() => {
                // Folding the group also closes a course left open inside it, so it stays folded.
                if (othersOpen && open !== null && allOthers.some((c) => c.code === open)) onOpenChange(null);
                onShowOthersChange(!othersOpen);
              }} aria-expanded={othersOpen}
                className="mt-3 w-full flex items-center gap-2 text-left text-sm font-medium min-h-11"
                style={{ color: "var(--text-secondary)" }}>
                <span className="flex-1">{t("lib.otherSubjects", { n: filteredOthers.length })}</span>
                <span aria-hidden style={{ color: "var(--text-tertiary)" }}>{othersOpen ? "▾" : "▸"}</span>
              </button>
            )
          )}
          {othersOpen && filteredOthers.length > 0 && (
            <ul className="space-y-1.5">
              {filteredOthers.map(courseItem)}
            </ul>
          )}

          {showTopicSection && (
            <div className="pt-1 space-y-1.5" data-lecture-topic-hits="">
              {waitingTopics ? (
                <p role="status" className="text-xs text-[var(--text-tertiary)]">
                  {t("lib.topicSearchLoading")}
                </p>
              ) : topicError && totalMatches === 0 ? (
                <p role="alert" className="text-xs" style={{ color: "var(--danger)" }}>
                  {t("lib.topicSearchFailed")}
                </p>
              ) : hasTopicHits ? (
                <>
                  <p role="status" className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                    {t("lib.topicSearchCount", { n: topicHits.length })}
                  </p>
                  <LectureTopicHitList
                    hits={topicHits}
                    query={topicResolvedQuery || trimmedQuery}
                    courses={courses}
                    showCourseChip
                    onRead={onRead}
                  />
                </>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Expandable recorded-lecture course card, including RU On Demand links for retakes or other sections. */
export function LectureCourseItem({
  course,
  isOpen,
  onToggle,
  onRead,
  showOnDemand = true,
  loadFailed = false,
  defaultOtherSectionsOpen = false,
}: {
  course: LectureCourse;
  isOpen: boolean;
  onToggle: () => void;
  onRead: (t: OpenLecture) => void;
  showOnDemand?: boolean;
  loadFailed?: boolean;
  defaultOtherSectionsOpen?: boolean;
}) {
  const { t, lang } = useT();
  const [showOtherSections, setShowOtherSections] = useState(defaultOtherSectionsOpen);
  const [inCourseQuery, setInCourseQuery] = useState("");
  const [courseTopicHits, setCourseTopicHits] = useState<LectureSearchHit[]>([]);
  const [courseTopicLoading, setCourseTopicLoading] = useState(false);
  const [courseTopicError, setCourseTopicError] = useState(false);
  const [courseTopicResolved, setCourseTopicResolved] = useState("");
  const inCourseInputRef = useRef<HTMLInputElement>(null);
  const canSearchCourseTopics =
    course.lectures.length >= 2 && course.lectures.some((l) => l.has_summary || l.transcript);

  useEffect(() => {
    const trimmed = inCourseQuery.trim();
    if (!isOpen || !canSearchCourseTopics || trimmed.length < 2) {
      setCourseTopicHits([]);
      setCourseTopicLoading(false);
      setCourseTopicError(false);
      setCourseTopicResolved(trimmed);
      return;
    }
    let alive = true;
    setCourseTopicLoading(true);
    setCourseTopicError(false);
    const timer = setTimeout(() => {
      getJSON<{ hits: LectureSearchHit[] }>(
        `/api/lectures/search?q=${encodeURIComponent(trimmed)}&course=${encodeURIComponent(course.code)}`,
      )
        .then((res) => {
          if (!alive) return;
          setCourseTopicHits(res.hits);
          setCourseTopicResolved(trimmed);
          setCourseTopicLoading(false);
          setCourseTopicError(false);
        })
        .catch(() => {
          if (!alive) return;
          setCourseTopicHits([]);
          setCourseTopicLoading(false);
          setCourseTopicError(true);
        });
    }, 220);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [isOpen, canSearchCourseTopics, inCourseQuery, course.code]);

  const saved = course.lectures.filter((l) => l.transcript).length;
  const summaries = course.lectures.filter((l) => l.has_summary).length;
  const labelCtx = lectureLabelContext(course.lectures.map((l) => l.no));
  const { currentTerm, previousTerm } = partitionLectures(course.lectures);
  const hasCurrentOnDemand = course.onDemand?.status === "current";
  const directOnDemand = Boolean(course.onDemand?.retakeTerm) || (currentTerm.length === 0 && hasCurrentOnDemand);

  const renderLectureRow = (l: LectureCourse["lectures"][number]) => (
    <li key={l.no} className="flex flex-wrap items-center gap-2">
      <span className="basis-full sm:basis-auto sm:flex-1 min-w-0 text-sm" style={{ color: "var(--text-primary)" }}>
        {lectureLabel(t, l.no, labelCtx)}
        {l.transcript && (
          <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
            {" · "}{t("lib.minutes", { n: l.transcript.minutes })}
          </span>
        )}
      </span>
      <LectureShortcuts code={course.code} lecture={l} onOpen={onRead}/>
      {l.transcript && (
        <button
          onClick={() => onRead({ code: course.code, lecture: l, tab: "transcript" })}
          aria-label={t("lec.transcript")} title={t("lec.transcript")}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 min-h-11 min-w-11 justify-center text-sm font-medium"
          style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
        >
          <Icon name="transcript" size={18}/>
          {/* Icon alone on a phone; icon and label from iPad width up (owner 2026-11-16). */}
          <span className="hidden sm:inline" aria-hidden>{t("lec.transcript")}</span>
        </button>
      )}
      <a
        href={l.url}
        target="_blank"
        rel="noreferrer"
        aria-label={t("lib.watchExternal")} title={t("lib.watchExternal")}
        className="inline-flex items-center gap-1.5 rounded-lg px-3 min-h-11 min-w-11 justify-center text-sm font-medium"
        style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
      >
        <Icon name="watch" size={18}/>
        <span className="hidden sm:inline" aria-hidden>{t("lib.watch")} ↗</span>
      </a>
    </li>
  );

  return (
    <li className="rounded-xl border" style={{ borderColor: "var(--border-light)" }}>
      <button
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full flex items-center gap-2 px-3 py-3 text-left min-h-11"
      >
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium" style={{ color: "var(--text-primary)" }}>
            <CourseChip code={course.code} className="mr-1.5" />
            {lang === "en" && course.name_en ? course.name_en : (course.name_th || course.name_en)}
          </span>
          <span className="block text-xs" style={{ color: "var(--text-tertiary)" }}>
            {t("lib.lectureCount", { n: course.lectures.length })}
            {summaries > 0 && ` · ${t("lib.summaryCount", { n: summaries })}`}
            {saved > 0 && ` · ${t("lib.transcriptCount", { n: saved })}`}
          </span>
        </span>
        <span aria-hidden style={{ color: "var(--text-tertiary)" }}>{isOpen ? "▾" : "▸"}</span>
      </button>
      {isOpen && (
        <div className="px-3 pb-3 space-y-2.5">
          {canSearchCourseTopics && (
            <div className="relative flex items-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] transition-colors focus-within:border-[var(--accent)]">
              <span className="pl-2.5 pr-1.5 flex items-center shrink-0 pointer-events-none text-[var(--text-tertiary)]">
                <Icon name="search" size={14} />
              </span>
              <input
                ref={inCourseInputRef}
                type="text"
                inputMode="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={inCourseQuery}
                onChange={(e) => setInCourseQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && inCourseQuery) {
                    e.preventDefault();
                    setInCourseQuery("");
                  }
                }}
                placeholder={t("lib.courseTopicSearch")}
                aria-label={t("lib.courseTopicSearch")}
                className="flex-1 min-w-0 min-h-11 bg-transparent py-1.5 pr-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus-visible:outline-none"
              />
              {inCourseQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setInCourseQuery("");
                    inCourseInputRef.current?.focus();
                  }}
                  aria-label={t("lib.courseSearchClear")}
                  className="w-11 h-11 flex items-center justify-center shrink-0 rounded-r-lg text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  <Icon name="x" size={14} />
                </button>
              )}
            </div>
          )}
          {inCourseQuery.trim().length >= 2 ? (
            courseTopicLoading ? (
              <p role="status" className="text-xs text-[var(--text-tertiary)]">
                {t("lib.topicSearchLoading")}
              </p>
            ) : courseTopicError ? (
              <p role="alert" className="text-xs" style={{ color: "var(--danger)" }}>
                {t("lib.topicSearchFailed")}
              </p>
            ) : courseTopicHits.length > 0 ? (
              <div className="space-y-1.5" data-course-topic-hits={course.code}>
                <p role="status" className="text-xs text-[var(--text-tertiary)]">
                  {t("lib.topicSearchCount", { n: courseTopicHits.length })}
                </p>
                <LectureTopicHitList
                  hits={courseTopicHits}
                  query={courseTopicResolved || inCourseQuery.trim()}
                  courses={[course]}
                  showCourseChip={false}
                  onRead={onRead}
                />
              </div>
            ) : (
              <p role="status" className="text-xs py-1" style={{ color: "var(--text-tertiary)" }}>
                {t("lib.courseTopicSearchEmpty", { q: inCourseQuery.trim() })}
              </p>
            )
          ) : currentTerm.length > 0 ? (
            <>
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                  {t("lib.currentTermLectures")}
                </p>
                <InfoTip label={t("lib.termLecturesInfoAria")} align="left">
                  {t("lib.termLecturesInfoBody")}
                </InfoTip>
              </div>
              <ul className="space-y-1.5">
                {currentTerm.map(renderLectureRow)}
              </ul>
              {previousTerm.length > 0 && (
                <>
                  <p className="text-xs font-medium pt-1" style={{ color: "var(--text-tertiary)" }}>
                    {t("lib.previousTermLectures")}
                  </p>
                  <ul className="space-y-1.5">
                    {previousTerm.map(renderLectureRow)}
                  </ul>
                </>
              )}
            </>
          ) : previousTerm.length > 0 && hasCurrentOnDemand ? (
            <>
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-medium" style={{ color: "var(--text-tertiary)" }}>
                  {t("lib.previousTermLectures")}
                </p>
                <InfoTip label={t("lib.termLecturesInfoAria")} align="left">
                  {t("lib.termLecturesInfoBody")}
                </InfoTip>
              </div>
              <ul className="space-y-1.5">
                {previousTerm.map(renderLectureRow)}
              </ul>
            </>
          ) : (
            <ul className="space-y-1.5">
              {course.lectures.map(renderLectureRow)}
            </ul>
          )}
          {showOnDemand && course.onDemand && (
            directOnDemand ? (
              <div className="pt-2 border-t" style={{ borderColor: "var(--border-light)" }}>
                <OnDemandLinks code={course.code} data={course.onDemand} refreshFailed={loadFailed} />
              </div>
            ) : (
              <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--border-light)" }}>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowOtherSections((v) => !v)}
                    aria-expanded={showOtherSections}
                    className="inline-flex items-center gap-1.5 text-left text-xs font-medium min-h-11"
                    style={{ color: "var(--accent-text)" }}
                  >
                    <span>{t("lib.otherSectionsOnDemand")}</span>
                    <span aria-hidden>{showOtherSections ? "▾" : "▸"}</span>
                  </button>
                  <InfoTip label={t("lib.otherSectionsInfoAria")} align="left">
                    {t("lib.otherSectionsInfoBody")}
                  </InfoTip>
                </div>
                {showOtherSections && (
                  <OnDemandLinks code={course.code} data={course.onDemand} refreshFailed={loadFailed} showSearch />
                )}
              </div>
            )
          )}
        </div>
      )}
    </li>
  );
}

/** Step-by-step desktop bookmarklet guide for importing sub-demo.ru.ac.th subtitles. */
export function TranscriptImportHelp({
  bookmarkRef,
}: {
  bookmarkRef?: RefObject<HTMLAnchorElement | null>;
}) {
  const { t } = useT();
  const [clickedBookmark, setClickedBookmark] = useState(false);

  return (
    <div className="mt-2 rounded-xl p-3 text-sm space-y-2" style={{ backgroundColor: "var(--bg-base)", color: "var(--text-secondary)" }}>
      <p>{t("lib.help.intro")}</p>
      <ol className="list-decimal pl-5 space-y-1.5">
        <li>
          {t("lib.help.step1")}{" "}
          <a
            ref={bookmarkRef}
            onClick={(e) => {
              e.preventDefault();
              setClickedBookmark(true);
            }}
            title={t("lib.help.dragTitle")}
            className="inline-block rounded-lg px-2 py-1 font-medium cursor-grab"
            style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
          >
            {t("app.name")}: {t("lib.help.bookmark")}
          </a>
          {clickedBookmark && (
            <span role="status" className="block text-xs mt-1 font-medium" style={{ color: "var(--accent-text)" }}>
              {t("lib.help.clickNotice")}
            </span>
          )}
        </li>
        <li>{t("lib.help.step2")}</li>
        <li>{t("lib.help.step3")}</li>
        <li>{t("lib.help.step4")}</li>
      </ol>
      <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("lib.help.privacy")}</p>
    </div>
  );
}

function MaterialList({
  materials, courses, currentCodes, error, onSelect, onReload,
}: {
  materials: Material[];
  courses: Course[];
  currentCodes?: readonly string[];
  error: string;
  onSelect: (m: Material) => void;
  onReload: () => void;
}) {
  const { t } = useT();
  // Opens on the upload form when a document was just shared into the app.
  const [showUpload, setShowUpload] = useState(hasPendingUpload);
  const sectionRef = useRef<HTMLDivElement>(null);

  return (
    <>
      <div ref={sectionRef} className="flex items-center justify-between gap-2 scroll-mt-4">
        <div className="inline-flex items-center gap-1.5">
          <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>{t("lib.title")}</h1>
          <InfoTip label={t("lib.infoAria")} align="left">
            {t("lib.infoBody")}
          </InfoTip>
        </div>
        <div data-tour="library-upload-btn">
          <AddButton
            label={t("lib.upload")}
            expanded={showUpload}
            onClick={() => {
              const opening = !showUpload;
              setShowUpload(opening);
              if (opening) requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
            }}
          />
        </div>
      </div>

      {error && <ErrorBox onRetry={onReload}>{error}</ErrorBox>}
      {showUpload && <UploadForm courses={courses} currentCodes={currentCodes} onDone={() => { setShowUpload(false); onReload(); }} />}

      {materials.length === 0 ? (
        <p className="text-sm text-center py-8" style={{ color: "var(--text-tertiary)" }}>{t("lib.empty")}</p>
      ) : (
        <ul className="wide-grid space-y-2">
          {materials.map((m) => (
            <li key={m.id}>
              <button onClick={() => onSelect(m)} className="w-full text-left min-h-11">
                <Card>
                  <div className="flex items-center gap-3">
                    <Icon name={m.file_type === "pdf" ? "fileText" : m.file_type === "image" ? "image" : "edit"} size={22} style={{ color: "var(--accent-text)" }} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate" style={{ color: "var(--text-primary)" }}>{m.filename}</p>
                      <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                        {m.course_name ?? m.course_code} · {t(`lib.kind.${m.material_kind}`)}
                      </p>
                    </div>
                    <StatusBadge status={m.upload_status} pagesDone={m.pages_done} totalPages={m.total_pages} />
                  </div>
                </Card>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function StatusBadge({ status, pagesDone, totalPages }: { status: string; pagesDone: number; totalPages: number | null }) {
  const { t } = useT();

  const styles: Record<string, { bg: string; text: string }> = {
    pending: { bg: "var(--bg-surface-hover)", text: "var(--text-tertiary)" },
    processing: { bg: "var(--warning-bg)", text: "var(--warning)" },
    done: { bg: "var(--success-bg)", text: "var(--success)" },
    error: { bg: "var(--danger-bg)", text: "var(--danger)" },
  };
  const s = styles[status] ?? styles.pending;

  return (
    <span
      className="text-xs font-semibold px-2 py-0.5 rounded-full"
      style={{ backgroundColor: s.bg, color: s.text }}
    >
      {status === "processing" && totalPages
        ? t("lib.pages").replace("{done}", String(pagesDone)).replace("{total}", String(totalPages))
        : t(`lib.status.${status}`)}
    </span>
  );
}

const ACCEPT_UPLOAD = /\.(pdf|jpe?g|png|heic|heif|webp|txt)$/i;
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export function partitionUploadFiles(incoming: File[]): { valid: File[]; invalid: File[] } {
  return {
    valid: incoming.filter((f) => ACCEPT_UPLOAD.test(f.name)),
    invalid: incoming.filter((f) => !ACCEPT_UPLOAD.test(f.name)),
  };
}

export type BatchUploadResult =
  | { ok: true }
  | {
      ok: false;
      kind: "too_large" | "unreadable" | "request";
      uploadedCount: number;
      remaining: File[];
      failedFile: File;
      cause?: unknown;
    };

export async function uploadMaterialBatch(opts: {
  files: File[];
  courseCode: string;
  kind: string;
  uploadOne: (fd: FormData) => Promise<unknown>;
  onProgress?: (done: number, total: number) => void;
}): Promise<BatchUploadResult> {
  const { files, courseCode, kind, uploadOne, onProgress } = opts;
  for (const file of files) {
    if (file.size > MAX_UPLOAD_BYTES) {
      return { ok: false, kind: "too_large", uploadedCount: 0, remaining: files, failedFile: file };
    }
    // iCloud / Files placeholders on iPad/iPhone can reject once read starts; surface a clear hint early.
    if (typeof file.slice === "function") {
      try {
        await file.slice(0, 1).arrayBuffer();
      } catch {
        return { ok: false, kind: "unreadable", uploadedCount: 0, remaining: files, failedFile: file };
      }
    }
  }
  let uploadedCount = 0;
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      onProgress?.(i + 1, files.length);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("course_code", courseCode);
      fd.append("material_kind", kind);
      await uploadOne(fd);
      uploadedCount += 1;
    }
    return { ok: true };
  } catch (cause) {
    return {
      ok: false,
      kind: "request",
      uploadedCount,
      remaining: files.slice(uploadedCount),
      failedFile: files[uploadedCount],
      cause,
    };
  }
}

export function UploadForm({ courses, currentCodes, onDone }: { courses: Course[]; currentCodes?: readonly string[]; onDone: () => void }) {
  const { t } = useT();
  const [courseCode, setCourseCode] = useState("");
  const [kind, setKind] = useState("textbook");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  function syncInputFiles(files: File[]) {
    if (!fileRef.current) return;
    if (files.length === 0) {
      fileRef.current.value = "";
      return;
    }
    if (typeof DataTransfer !== "undefined") {
      const dt = new DataTransfer();
      for (const f of files) dt.items.add(f);
      fileRef.current.files = dt.files;
    }
  }

  function applyFiles(incoming: File[]) {
    const { valid, invalid } = partitionUploadFiles(incoming);
    setSelectedFiles(valid);
    syncInputFiles(valid);
    if (invalid.length > 0) {
      setErr(incoming.length > 1 ? `${invalid[0].name}: ${t("lib.uploadType")}` : t("lib.uploadType"));
    } else {
      setErr("");
    }
  }

  function removeFile(index: number) {
    const next = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(next);
    syncInputFiles(next);
    if (next.length === 0) setErr("");
  }

  // A document shared from another app: put it in the file field, ready to upload.
  const [sharedName, setSharedName] = useState("");
  useEffect(() => {
    const file = takePendingUpload();
    if (!file || !fileRef.current) return;
    syncInputFiles([file]);
    setSharedName(file.name);
    setSelectedFiles([file]);
  }, []);

  /** Why the server refused the file, in her language (its own text is Thai only). */
  function uploadError(e: ApiError & { pages?: number; max?: number }): string {
    const key = ({
      UPLOAD_TYPE: "lib.uploadType", IMAGE_UNREADABLE: "lib.imageUnreadable", PDF_UNREADABLE: "lib.pdfUnreadable",
      PDF_TOO_LONG: "lib.pdfTooLong", TEXT_UNREADABLE: "lib.textUnreadable", FILE_TOO_LARGE: "lib.fileTooLarge",
      UPLOAD_INCOMPLETE: "lib.uploadIncomplete", UPLOAD_NETWORK_FAILED: "lib.uploadNetworkFailed",
    } as Record<string, string>)[e?.code ?? ""];
    if (key) return t(key, { pages: String(e.pages ?? ""), max: String(e.max ?? "") });
    return e?.error ?? t("lib.uploadFailed");
  }

  const readyToUpload = Boolean(courseCode && selectedFiles.length > 0);

  async function handleUpload() {
    const files = selectedFiles.length > 0 ? selectedFiles : Array.from(fileRef.current?.files ?? []);
    if (!courseCode) { setErr(t("lib.needCourseHint")); return; }
    if (files.length === 0) { setErr(t("lib.needFileHint")); return; }
    setUploading(true);
    setErr("");
    try {
      const result = await uploadMaterialBatch({
        files,
        courseCode,
        kind,
        uploadOne: (fd) => postForm<{ id: number }>("/api/materials/upload", fd),
        onProgress: (done, total) => setUploadProgress({ done, total }),
      });
      if (result.ok) {
        onDone();
        return;
      }
      if (result.kind === "too_large") {
        setErr(files.length > 1 ? `${result.failedFile.name}: ${t("lib.fileTooLarge")}` : t("lib.fileTooLarge"));
        return;
      }
      if (result.kind === "unreadable") {
        if (files.length === 1) setErr(t("lib.fileUnreadable"));
        else setErr(`${result.failedFile.name}: ${t("lib.fileUnreadable")}`);
        return;
      }
      const msg = uploadError(result.cause as ApiError & { pages?: number; max?: number });
      setSelectedFiles(result.remaining);
      syncInputFiles(result.remaining);
      if (result.uploadedCount > 0) {
        setErr(t("lib.uploadPartialFailed", { done: result.uploadedCount, name: result.failedFile.name, error: msg }));
      } else {
        setErr(files.length > 1 ? `${result.failedFile.name}: ${msg}` : msg);
      }
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  const selectStyle = { backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-primary)" };

  // On a computer: drop files onto the form instead of using the file picker.
  const [dragging, setDragging] = useState(false);
  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length === 0) return;
    applyFiles(files);
  }

  return (
    <div
      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={onDrop}
      className="relative rounded-2xl"
      style={dragging ? { outline: "2px dashed var(--accent-text)", outlineOffset: 2 } : undefined}
    >
    {dragging && (
      <div
        className="absolute inset-0 z-10 rounded-2xl flex items-center justify-center text-lg font-semibold pointer-events-none"
        style={{ backgroundColor: "color-mix(in srgb, var(--accent-light) 92%, transparent)", color: "var(--accent-text)" }}
      >
        {t("lib.dropHere")}
      </div>
    )}
    <Card>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("lib.upload")}</h3>
          <InfoTip label={t("lib.uploadInfoAria")}>{t("lib.uploadInfoBody")}</InfoTip>
        </div>
        {err && <ErrorBox>{err}</ErrorBox>}
        <CourseSelect
          ariaLabel={t("field.course")}
          courses={courses}
          currentCodes={currentCodes}
          value={courseCode}
          disabled={uploading}
          onChange={(code) => { setCourseCode(code); setErr(""); }}
          placeholder={t("lib.selectCourse")}
        />
        <select aria-label={t("lib.pickKind")}
          value={kind}
          disabled={uploading}
          onChange={(e) => setKind(e.target.value)}
          className="w-full rounded-lg border p-2 text-sm min-h-11"
          style={selectStyle}
        >
          {(["textbook", "past_exam", "notes", "other"] as const).map((k) => (
            <option key={k} value={k}>{t(`lib.kind.${k}`)}</option>
          ))}
        </select>
        {/* No HEIC in the list: an iPhone then hands over a JPEG it made itself. A HEIC that still
            arrives (dragged in, or shared) is converted by the server, or refused if it cannot be read. */}
        <input
          ref={fileRef}
          type="file"
          multiple
          disabled={uploading}
          aria-label={t("lib.pickFile")}
          accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,application/pdf,image/jpeg,image/png,image/webp,text/plain"
          onChange={(e) => applyFiles(Array.from(e.target.files ?? []))}
          className="w-full text-sm min-h-11 file:mr-3 file:rounded-lg file:border file:border-[var(--border)] file:bg-[var(--bg-base)] file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-[var(--text-primary)] file:cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
        />
        {selectedFiles.length > 0 && (
          <div className="rounded-lg border p-2.5 space-y-1.5 text-xs" style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}>
            {selectedFiles.length > 1 && (
              <p className="font-medium" style={{ color: "var(--text-secondary)" }}>
                {t("lib.filesSelected", { n: selectedFiles.length })}
              </p>
            )}
            <ul className="space-y-1 max-h-36 overflow-y-auto">
              {selectedFiles.map((f, idx) => (
                <li key={`${f.name}-${f.size}-${idx}`} className="flex items-center justify-between gap-2">
                  <span className="truncate" style={{ color: "var(--text-primary)" }}>{f.name}</span>
                  {!uploading && (
                    <button
                      type="button"
                      aria-label={t("lib.removeFile", { name: f.name })}
                      onClick={() => removeFile(idx)}
                      className="shrink-0 px-1.5 py-0.5 rounded hover:opacity-80"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {sharedName && <p role="status" className="text-sm" style={{ color: "var(--text-primary)" }}>{t("lib.sharedFile", { name: sharedName })}</p>}
        <p className="pointer-fine-only text-xs" style={{ color: "var(--text-tertiary)" }}>{t("lib.dropHint")}</p>
        {(!courseCode || selectedFiles.length === 0) && (
          <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
            {t(!courseCode ? "lib.needCourseHint" : "lib.needFileHint")}
          </p>
        )}
        <button
          onClick={handleUpload}
          disabled={!readyToUpload || uploading}
          className="w-full rounded-lg py-2 text-sm font-semibold disabled:cursor-not-allowed min-h-11"
          style={
            readyToUpload
              ? { backgroundColor: "var(--accent)", color: "#fff", opacity: uploading ? 0.65 : 1 }
              : { backgroundColor: "var(--bg-surface-hover)", color: "var(--text-secondary)", border: "1px solid var(--border)" }
          }
        >
          {uploading
            ? (selectedFiles.length > 1 && uploadProgress
                ? t("lib.uploadingProgress", { done: uploadProgress.done, total: uploadProgress.total })
                : t("lib.uploading"))
            : t("lib.upload")}
        </button>
      </div>
    </Card>
    </div>
  );
}

function MaterialDetail({
  material, onViewPages, onOpenLecture, onReload, onBack,
}: {
  material: Material;
  onViewPages: () => void;
  onOpenLecture: (tr: OpenLecture) => void;
  onReload: () => void;
  onBack: () => void;
}) {
  const { t } = useT();
  const { showPaywall } = useSubscription();
  const ai = useAiConsent();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [parsed, setParsed] = useState<number | null>(null);
  const [showToNote, setShowToNote] = useState(false);
  const [noteTitle, setNoteTitle] = useState(() => material.filename.replace(/\.[^.]{1,8}$/, "").trim() || material.filename);
  const [courseLectures, setCourseLectures] = useState<LectureCourse["lectures"]>([]);
  const [selectedLectureNo, setSelectedLectureNo] = useState<string>("");
  const [startPage, setStartPage] = useState<string>("");
  const [endPage, setEndPage] = useState<string>("");
  const [createdNote, setCreatedNote] = useState<{
    id: number;
    title: string;
    lectureNo: number | null;
    aiOff: boolean;
  } | null>(null);

  useEffect(() => {
    setNoteTitle(material.filename.replace(/\.[^.]{1,8}$/, "").trim() || material.filename);
    setSelectedLectureNo("");
    setStartPage("");
    setEndPage("");
    setCreatedNote(null);
    setShowToNote(false);
  }, [material.id, material.filename]);

  useEffect(() => {
    if (!showToNote) return;
    let active = true;
    loadLectureCourses()
      .then((list) => {
        if (!active) return;
        const found = list.find((c) => c.code === material.course_code);
        setCourseLectures(found?.lectures ?? []);
      })
      .catch(() => { /* optional lecture picker */ });
    return () => { active = false; };
  }, [showToNote, material.course_code]);

  useEffect(() => {
    if (material.upload_status !== "processing") return;
    const iv = setInterval(async () => {
      try {
        const s = await getJSON<{ upload_status: string; pages_done: number }>(`/api/materials/${material.id}/status`);
        if (s.upload_status !== "processing") {
          clearInterval(iv);
          onReload();
        }
      } catch { /* ignore */ }
    }, 2000);
    return () => clearInterval(iv);
  }, [material.id, material.upload_status, onReload]);

  async function handleExtract() {
    setBusy("extract");
    setErr("");
    try {
      // A picture is read only by AI: without her yes she is shown the AI notice first.
      if ((await ai.runAi(() => postJSON(`/api/materials/${material.id}/process`, {}))) !== null) onReload();
    } catch (e) {
      setErr((e as ApiError)?.error ?? t("status.failed"));
    } finally {
      setBusy("");
    }
  }

  async function handleParseExam() {
    setBusy("parse");
    setErr("");
    try {
      const res = await ai.runAi(() => postJSON<{ parsed: number }>(`/api/materials/${material.id}/parse-exam`, {}));
      if (res) setParsed(res.parsed);
    } catch (e) {
      const err2 = e as ApiError;
      if (handleSubscriptionError(err2, showPaywall)) { setBusy(""); return; }
      setErr(err2?.error ?? t("status.failed"));
    } finally {
      setBusy("");
    }
  }

  async function handleAddToNote() {
    setBusy("to_note");
    setErr("");
    try {
      const lecNo = selectedLectureNo ? Number(selectedLectureNo) : null;
      const sp = startPage.trim() ? Number(startPage) : null;
      const ep = endPage.trim() ? Number(endPage) : null;
      const res = await postJSON<{
        id: number;
        title: string;
        lecture_no: number | null;
        ai_off?: boolean;
      }>(`/api/materials/${material.id}/to-note`, {
        title: noteTitle.trim() || undefined,
        lecture_no: lecNo,
        start_page: sp,
        end_page: ep,
        combine: lecNo !== null,
      });
      setCreatedNote({
        id: res.id,
        title: res.title,
        lectureNo: res.lecture_no ?? null,
        aiOff: Boolean(res.ai_off),
      });
      setShowToNote(false);
    } catch (e) {
      const err2 = e as ApiError;
      if (handleSubscriptionError(err2, showPaywall)) { setBusy(""); return; }
      setErr(err2?.error ?? t("status.failed"));
    } finally {
      setBusy("");
    }
  }

  const [confirmDelete, setConfirmDelete] = useState(false);
  async function handleDelete() {
    setConfirmDelete(false);
    try {
      await deleteJSON(`/api/materials/${material.id}`);
      onReload();
      onBack();
    } catch (e) {
      setErr((e as ApiError)?.error ?? t("status.failed"));
    }
  }

  const sizeKB = Math.round(material.file_size / 1024);

  return (
    <div className="space-y-3">
      <Card>
        <h2 className="font-bold text-lg truncate" style={{ color: "var(--text-primary)" }}>{material.filename}</h2>
        <div className="flex flex-wrap gap-2 text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>
          <CourseChip code={material.course_code} />
          <span>·</span>
          <span>{t(`lib.kind.${material.material_kind}`)}</span>
          <span>·</span>
          <span>{sizeKB > 1024 ? `${(sizeKB / 1024).toFixed(1)} MB` : `${sizeKB} KB`}</span>
          {material.total_pages && (
            <>
              <span>·</span>
              <span>{material.total_pages} หน้า</span>
            </>
          )}
        </div>
        <div className="mt-2">
          <StatusBadge status={material.upload_status} pagesDone={material.pages_done} totalPages={material.total_pages} />
        </div>
      </Card>

      {err && <ErrorBox>{err}</ErrorBox>}
      {parsed !== null && (
        <div
          className="rounded-xl text-sm px-4 py-3 text-center"
          style={{ backgroundColor: "var(--success-bg)", color: "var(--success)" }}
        >
          {t("lib.parsedN").replace("{n}", String(parsed))}
        </div>
      )}
      {createdNote && (
        <div
          role="status"
          className="rounded-xl text-sm px-4 py-3 space-y-2"
          style={{ backgroundColor: "var(--success-bg)", color: "var(--success)" }}
        >
          <p className="font-medium">
            {createdNote.lectureNo
              ? t("lib.toNoteSavedLecture", {
                  title: createdNote.title,
                  lecture: lectureLabel(t, createdNote.lectureNo, lectureLabelContext(courseLectures.map((l) => l.no))),
                })
              : t("lib.toNoteSaved", { title: createdNote.title })}
          </p>
          {createdNote.aiOff && (
            <p className="text-xs opacity-90">{t("lib.toNoteSavedAiOff")}</p>
          )}
          <div className="flex flex-wrap gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("studyos:navigate", { detail: "notes" }))}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold min-h-9"
              style={{ backgroundColor: "var(--bg-surface)", color: "var(--accent-text)" }}
            >
              {t("lib.toNoteOpenNotes")}
            </button>
            {createdNote.lectureNo !== null && (() => {
              const targetLecture = courseLectures.find((l) => l.no === createdNote.lectureNo);
              if (!targetLecture?.has_summary) return null;
              return (
                <button
                  type="button"
                  onClick={() => onOpenLecture({ code: material.course_code, lecture: targetLecture, tab: "notes" })}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold min-h-9"
                  style={{ backgroundColor: "var(--bg-surface)", color: "var(--accent-text)" }}
                >
                  {t("lib.toNoteOpenLecture")}
                </button>
              );
            })()}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {material.upload_status === "pending" && (
          <button
            onClick={handleExtract}
            disabled={!!busy}
            className="rounded-lg py-2 text-sm font-medium disabled:opacity-50 min-h-11"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            {busy === "extract" ? t("lib.extracting") : t("lib.extract")}
          </button>
        )}
        {material.upload_status === "pending" && ai.available && ai.state !== "on" && ai.state !== "loading" && (
          <p className="col-span-2 text-xs" style={{ color: "var(--text-tertiary)" }}>{t("ai.off.scanned")}</p>
        )}
        {material.upload_status === "done" && (
          <button
            type="button"
            onClick={() => { setShowToNote((v) => !v); setErr(""); }}
            disabled={!!busy}
            className="rounded-lg py-2 text-sm font-medium disabled:opacity-50 min-h-11"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            {t("lib.toNote")}
          </button>
        )}
        {material.upload_status === "done" && (
          <button
            onClick={onViewPages}
            className="rounded-lg py-2 text-sm font-medium min-h-11"
            style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-primary)" }}
          >
            {t("lib.viewPages")}
          </button>
        )}
        {material.upload_status === "done" && material.material_kind === "past_exam" && (
          <button
            onClick={handleParseExam}
            disabled={!!busy}
            className="rounded-lg py-2 text-sm font-medium disabled:opacity-50 min-h-11"
            style={{ backgroundColor: "var(--warning)", color: "var(--text-inverse)" }}
          >
            {busy === "parse" ? t("lib.parsing") : t("lib.parseExam")}
          </button>
        )}
        {confirmDelete && (
          <ConfirmDialog
            title={t("lib.deleteDocTitle")}
            message={t("lib.deleteDocMsg")}
            confirmLabel={t("confirm.delete")}
            cancelLabel={t("nav.cancel")}
            onConfirm={handleDelete}
            onCancel={() => setConfirmDelete(false)}
          />
        )}
        <button
          onClick={() => setConfirmDelete(true)}
          className="rounded-lg py-2 text-sm font-medium min-h-11"
          style={{ backgroundColor: "var(--danger-bg)", color: "var(--danger)" }}
        >
          {t("lib.delete")}
        </button>
      </div>

      {material.upload_status === "done" && showToNote && (
        <Card>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>{t("lib.toNoteTitle")}</h3>
              <InfoTip label={t("lib.toNoteInfoAria")}>{t("lib.toNoteInfoBody")}</InfoTip>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("lib.toNoteNameLabel")}</span>
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                maxLength={200}
                className="w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                style={{ backgroundColor: "var(--bg-input)", borderColor: "var(--border)", color: "var(--text-primary)" }}
              />
            </label>
            {courseLectures.length > 0 && (
              <label className="block space-y-1">
                <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("lib.toNoteLectureLabel")}</span>
                <select
                  value={selectedLectureNo}
                  onChange={(e) => setSelectedLectureNo(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                  style={{ backgroundColor: "var(--bg-input)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                >
                  <option value="">{t("lib.toNoteStandalone")}</option>
                  {(() => {
                    const ctx = lectureLabelContext(courseLectures.map((l) => l.no));
                    const { currentTerm, previousTerm } = partitionLectures(courseLectures);
                    return [...currentTerm, ...previousTerm].map((l) => (
                      <option key={l.no} value={String(l.no)}>
                        {t("lib.toNoteLectureOption", { lecture: lectureLabel(t, l.no, ctx) })}
                      </option>
                    ));
                  })()}
                </select>
              </label>
            )}
            {(material.total_pages ?? 1) > 1 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs" style={{ color: "var(--text-secondary)" }}>
                  <span className="font-medium">{t("lib.toNotePagesLabel")}</span>
                  <span style={{ color: "var(--text-tertiary)" }}>{t("lib.toNotePagesAll", { total: material.total_pages ?? 1 })}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={material.total_pages ?? 500}
                    placeholder={t("lib.toNotePageFrom")}
                    aria-label={t("lib.toNotePageFrom")}
                    value={startPage}
                    onChange={(e) => setStartPage(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                    style={{ backgroundColor: "var(--bg-input)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                  />
                  <input
                    type="number"
                    min={1}
                    max={material.total_pages ?? 500}
                    placeholder={t("lib.toNotePageTo")}
                    aria-label={t("lib.toNotePageTo")}
                    value={endPage}
                    onChange={(e) => setEndPage(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                    style={{ backgroundColor: "var(--bg-input)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                  />
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={handleAddToNote}
              disabled={busy === "to_note"}
              className="w-full rounded-lg py-2 text-sm font-medium disabled:opacity-50 min-h-11"
              style={{ backgroundColor: "var(--accent)", color: "#fff" }}
            >
              {busy === "to_note" ? t("lib.toNoteSaving") : t("lib.toNoteSave")}
            </button>
          </div>
        </Card>
      )}

      {material.upload_status === "done" && (
        <ChapterManager courseCode={material.course_code} materialId={material.id} />
      )}
    </div>
  );
}

function PageViewer({ materialId, filename }: { materialId: number; filename: string }) {
  const { t } = useT();
  const [pages, setPages] = useState<MaterialPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await getJSON<{ pages: MaterialPage[] }>(`/api/materials/${materialId}/pages`);
        setPages(res.pages);
      } catch { /* ignore */ }
      setLoading(false);
    })();
  }, [materialId]);

  async function saveEdit(pageNum: number) {
    try {
      await putJSON(`/api/materials/${materialId}/pages/${pageNum}`, { text: editText });
      setPages((prev) =>
        prev.map((p) => (p.page_num === pageNum ? { ...p, extracted_text: editText, extraction_method: "manual" } : p)),
      );
      setEditing(null);
    } catch { /* ignore */ }
  }

  if (loading) return <Loading>{t("status.connecting")}</Loading>;

  const inputStyle = { borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" };

  return (
    <div className="space-y-3">
      <h2 className="font-bold text-lg truncate" style={{ color: "var(--text-primary)" }}>{filename}</h2>
      {pages.map((p) => (
        <Card key={p.page_num}>
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
              {t("lib.page").replace("{n}", String(p.page_num))}
            </span>
            <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
              {p.extraction_method ? t(`lib.method.${p.extraction_method}`) : ""}
              {p.confidence ? ` (${Math.round(p.confidence * 100)}%)` : ""}
            </span>
          </div>
          {editing === p.page_num ? (
            <div className="space-y-2">
              <textarea aria-label={t("lib.pageText")}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                rows={6}
                className="w-full border rounded-lg p-2 text-sm"
                style={inputStyle}
              />
              <div className="flex gap-2">
                <button
                  onClick={() => saveEdit(p.page_num)}
                  className="text-sm px-3 py-1 rounded-lg min-h-11"
                  style={{ backgroundColor: "var(--accent)", color: "#fff" }}
                >
                  {t("lib.saveText")}
                </button>
                <button onClick={() => setEditing(null)} className="text-sm min-h-11" style={{ color: "var(--text-tertiary)" }}>
                  ยกเลิก
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-sm whitespace-pre-wrap line-clamp-6" style={{ color: "var(--text-secondary)" }}>
                {p.extracted_text || t("lib.noText")}
              </p>
              <div className="flex flex-wrap items-center gap-x-3">
                <button
                  onClick={() => { setEditing(p.page_num); setEditText(p.extracted_text ?? ""); }}
                  className="text-xs mt-1 min-h-11"
                  style={{ color: "var(--accent-text)" }}
                >
                  {t("lib.editText")}
                </button>
                {/* Only a page the AI read (never text taken from the PDF or typed by her). */}
                {p.extraction_method === "ai_ocr" && p.extracted_text && (
                  <ReportAiButton kind="document_reading" excerpt={p.extracted_text} ref={`material:${materialId}:${p.page_num}`} className="mt-1" />
                )}
              </div>
            </>
          )}
        </Card>
      ))}
    </div>
  );
}

function ChapterManager({ courseCode, materialId }: { courseCode: string; materialId: number }) {
  const { t } = useT();
  const { showPaywall } = useSubscription();
  const ai = useAiConsent();
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [suggested, setSuggested] = useState<Array<{ name: string; start_page?: number }> | null>(null);
  const [newName, setNewName] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await getJSON<{ chapters: Chapter[] }>(`/api/chapters?course_code=${courseCode}`);
      setChapters(res.chapters);
    } catch { /* ignore */ }
    setLoading(false);
  }, [courseCode]);

  useEffect(() => { load(); }, [load]);

  async function suggestChapters() {
    setBusy("suggest");
    try {
      const res = await ai.runAi(() => postJSON<{ suggested: Array<{ name: string; start_page?: number }> }>("/api/chapters/suggest", {
        material_id: materialId,
      }));
      if (res) setSuggested(res.suggested);
    } catch (e) {
      const err2 = e as ApiError;
      if (err2?.code) handleSubscriptionError(err2, showPaywall);
    }
    setBusy("");
  }

  async function addSuggested() {
    if (!suggested) return;
    setBusy("add");
    try {
      await postJSON("/api/chapters", { course_code: courseCode, chapters: suggested });
      setSuggested(null);
      await load();
    } catch { /* ignore */ }
    setBusy("");
  }

  async function addManual() {
    if (!newName.trim()) return;
    await postJSON("/api/chapters", { course_code: courseCode, chapters: [{ name: newName.trim() }] });
    setNewName("");
    await load();
  }

  const [removing, setRemoving] = useState<{ id: number; name: string } | null>(null);
  async function deleteChapter(id: number) {
    setRemoving(null);
    await deleteJSON(`/api/chapters/${id}`);
    await load();
  }

  if (loading) return <Loading>{t("status.connecting")}</Loading>;

  return (
    <Card>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("chap.title")}</h3>
          <button
            onClick={suggestChapters}
            disabled={!!busy}
            className="text-xs px-2 py-1 rounded-lg disabled:opacity-50 min-h-11"
            style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
          >
            {busy === "suggest" ? t("chap.suggesting") : t("chap.suggest")}
          </button>
        </div>

        {suggested && (
          <div className="space-y-1 rounded-lg p-2" style={{ backgroundColor: "var(--accent-light)" }}>
            {suggested.map((s, i) => (
              <p key={i} className="text-sm" style={{ color: "var(--accent-text)" }}>{s.name}</p>
            ))}
            <div className="flex flex-wrap items-center gap-x-3">
              <button
                onClick={addSuggested}
                disabled={busy === "add"}
                className="text-sm px-3 py-1 rounded-lg mt-1 min-h-11"
                style={{ backgroundColor: "var(--accent)", color: "#fff" }}
              >
                {t("chap.addAll")}
              </button>
              <ReportAiButton kind="chapter_suggestion" excerpt={suggested.map((s) => s.name).join("\n")} ref={`course:${courseCode}`} className="mt-1" />
            </div>
          </div>
        )}

        {chapters.length === 0 && !suggested && (
          <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t("chap.empty")}</p>
        )}

        <ul className="space-y-1">
          {chapters.map((ch) => (
            <li key={ch.id} className="flex items-center justify-between text-sm">
              <span style={{ color: "var(--text-primary)" }}>{ch.name}</span>
              <button
                onClick={() => setRemoving({ id: ch.id, name: ch.name })}
                aria-label={`${t("confirm.delete")}: ${ch.name}`}
                className="w-11 h-11 -mr-2 flex items-center justify-center text-lg"
                style={{ color: "var(--danger)" }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        {removing && (
          <ConfirmDialog
            title={t("lib.deleteChapterTitle", { name: removing.name })}
            message={t("confirm.cannotUndo")}
            confirmLabel={t("confirm.delete")}
            cancelLabel={t("nav.cancel")}
            onConfirm={() => deleteChapter(removing.id)}
            onCancel={() => setRemoving(null)}
          />
        )}

        <div className="flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("chap.name")}
            className="flex-1 border rounded-lg px-2 py-1 text-sm min-h-11"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            onKeyDown={(e) => e.key === "Enter" && addManual()}
          />
          <button
            onClick={addManual}
            disabled={!newName.trim()}
            className="text-sm px-3 py-1 rounded-lg disabled:opacity-50 min-h-11"
            style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-primary)" }}
          >
            +
          </button>
        </div>
      </div>
    </Card>
  );
}
