import { useCallback, useEffect, useMemo, useState } from "react";
import { useT } from "../i18n.tsx";
import { PolicyTransitionBanner } from "../components/PolicyUpdateModal.tsx";
import {
  getJSON,
  postJSON,
  type NoteListItem,
  type QuizQuestion,
  type AnswerResult,
  type ApiError,
  type Course,
  type Chapter,
} from "../api.ts";
import { Card, ConfirmDialog, ErrorBox, InfoTip, Loading } from "../components/ui.tsx";
import { draftOwner } from "../noteDraft.ts";
import { setUnsaved } from "../unsaved.ts";
import { emitSpotRefresh } from "../components/spot/SpotContext.tsx";
import Icon from "../components/Icon.tsx";
import { useSubscription, handleSubscriptionError } from "../components/SubscriptionGate.tsx";
import { useAiConsent } from "../components/AiConsent.tsx";
import LectureQuizzes from "../components/LectureQuizzes.tsx";
import LawCasePractice from "../components/LawCasePractice.tsx";
import { QuizAnswerReaction, QuizExplanationMascot, QuizResultMascot } from "../components/QuizMascot.tsx";
import ReportAiButton from "../components/ReportAiButton.tsx";
import { CourseSelect } from "../components/CourseSelect.tsx";
import { consumeCourseFocus } from "../courseFocus.ts";

type Phase = "setup" | "loading" | "quiz" | "done";

/**
 * A quiz in progress, kept in this browser so that tapping another tab, a
 * refresh or a locked phone does not throw away the questions (which cost an
 * AI call to make) or the student's place in them. One per student, dropped
 * when the quiz is finished or left, and ignored after a day.
 */
type Progress = { questions: QuizQuestion[]; idx: number; answer: string; result: AnswerResult | null; results: AnswerResult[]; savedAt: number };
const progressKey = () => `studyos.quiz:${draftOwner()}`;
function loadProgress(): Progress | null {
  try {
    const p = JSON.parse(localStorage.getItem(progressKey()) ?? "null") as Progress | null;
    const fresh = p && Array.isArray(p.questions) && p.questions.length > 0 && Date.now() - p.savedAt < 24 * 60 * 60 * 1000;
    return fresh ? p : null;
  } catch {
    return null;
  }
}
function saveProgress(p: Omit<Progress, "savedAt">) {
  try { localStorage.setItem(progressKey(), JSON.stringify({ ...p, savedAt: Date.now() })); } catch { /* storage full or blocked */ }
}
function clearProgress() {
  try { localStorage.removeItem(progressKey()); } catch { /* nothing to remove */ }
}

export default function Quiz() {
  const { t } = useT();
  const [resumed] = useState(loadProgress);
  const [courseFocus] = useState(() => consumeCourseFocus("quiz"));
  const [phase, setPhase] = useState<Phase>(resumed ? "quiz" : "setup");
  const [source, setSource] = useState<"auto" | "transcripts" | "lawCase" | "personal">(
    resumed
      ? "personal"
      : courseFocus?.action === "personal-quiz"
        ? "personal"
        : courseFocus?.action === "law-case"
          ? "lawCase"
          : courseFocus?.action === "lecture-quiz"
            ? "transcripts"
            : "auto",
  );
  const selectedSource = source === "auto" ? "transcripts" : source;
  const onEmptyCatalog = useCallback(() => setSource(s => s === "auto" ? "personal" : s), []);
  const [takingLectureQuiz, setTakingLectureQuiz] = useState(false);
  const [takingLawCase, setTakingLawCase] = useState(false);
  const [questions, setQuestions] = useState<QuizQuestion[]>(resumed?.questions ?? []);
  const [results, setResults] = useState<AnswerResult[]>([]);

  // While the questions are being written, leaving would throw the request away.
  useEffect(() => {
    setUnsaved("quiz", phase === "loading" ? "leave.quizGenerating" : null);
    return () => setUnsaved("quiz", null);
  }, [phase]);

  function reset() {
    clearProgress();
    setQuestions([]);
    setResults([]);
    setPhase("setup");
  }

  return (
    <div data-tour="quiz-root" className="space-y-4">
      <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>{t("quiz.title")}</h1>

      {phase === "setup" && !takingLectureQuiz && !takingLawCase && (
        <div className="flex gap-1 rounded-xl p-1" role="tablist" aria-label={t("quiz.pickSource")}
          style={{ backgroundColor: "var(--bg-surface)" }}>
          {(["transcripts", "lawCase", "personal"] as const).map(id => (
            <button type="button" key={id} role="tab"
              data-tour={id === "transcripts" ? "quiz-lecture-tab" : id === "lawCase" ? "quiz-law-case-tab" : "quiz-notes-tab"}
              aria-selected={selectedSource === id} onClick={() => setSource(id)}
              className="min-h-11 flex-1 rounded-lg px-2 text-sm font-medium transition-colors"
              style={{ backgroundColor: selectedSource === id ? "var(--accent)" : "transparent", color: selectedSource === id ? "#fff" : "var(--text-secondary)" }}>
              {t(id === "transcripts" ? "quiz.transcripts" : id === "lawCase" ? "quiz.lawCase" : "quiz.personal")}
            </button>
          ))}
        </div>
      )}
      {phase === "setup" && selectedSource === "transcripts" && (
        <>
          <PolicyTransitionBanner scope="quizzes" />
          <LectureQuizzes initialCourseCode={courseFocus?.code} onTaking={setTakingLectureQuiz} onEmpty={onEmptyCatalog}/>
        </>
      )}
      {phase === "setup" && selectedSource === "lawCase" && <LawCasePractice initialCourseCode={courseFocus?.code} onTaking={setTakingLawCase} />}
      {source === "personal" && (phase === "setup" || phase === "loading") && (
        // Stay mounted while loading so the error message and picked source survive a failed request.
        <div hidden={phase === "loading"}>
          <Setup
            initialCourseCode={courseFocus?.code}
            onStart={(qs) => {
              setQuestions(qs);
              setResults([]);
              setPhase("quiz");
            }}
            onLoading={() => setPhase("loading")}
            onError={() => setPhase("setup")}
          />
        </div>
      )}
      {phase === "loading" && <Loading>{t("quiz.generating")}</Loading>}
      {phase === "quiz" && (
        <Runner
          questions={questions}
          resumed={resumed && resumed.questions === questions ? resumed : null}
          onLeave={reset}
          onComplete={(rs) => {
            clearProgress();
            setResults(rs);
            setPhase("done");
          }}
        />
      )}
      {phase === "done" && <Summary questions={questions} results={results} onAgain={reset} />}
    </div>
  );
}

function Setup({
  initialCourseCode,
  onStart,
  onLoading,
  onError,
}: {
  initialCourseCode?: string;
  onStart: (qs: QuizQuestion[]) => void;
  onLoading: () => void;
  onError: () => void;
}) {
  const { t } = useT();
  const { showPaywall } = useSubscription();
  const ai = useAiConsent();
  const [notes, setNotes] = useState<NoteListItem[] | null>(null);
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [currentCodes, setCurrentCodes] = useState<string[]>([]);
  const [mode, setMode] = useState<"note" | "course" | "material">(initialCourseCode ? "course" : "note");
  const [noteId, setNoteId] = useState("");
  const [courseCode, setCourseCode] = useState(initialCourseCode ?? "");
  const [error, setError] = useState<string | null>(null);

  const [matCourseCode, setMatCourseCode] = useState(initialCourseCode ?? "");
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [chapterId, setChapterId] = useState("");
  const [difficulty, setDifficulty] = useState("0");
  const [qType, setQType] = useState("mixed");
  const [count, setCount] = useState("10");

  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setLoadFailed(false);
    Promise.all([
      getJSON<{ notes: NoteListItem[] }>("/api/notes"),
      getJSON<{ courses: Course[]; currentCodes?: string[] }>("/api/courses"),
    ]).then(([n, c]) => {
      setNotes(n.notes);
      setAllCourses(c.courses);
      setCurrentCodes(c.currentCodes ?? []);
      if (initialCourseCode) {
        const hasNoteForCourse = n.notes.some((item) => item.course_code === initialCourseCode);
        if (!hasNoteForCourse) {
          setMode("material");
          setMatCourseCode(initialCourseCode);
        }
      }
    }).catch(() => setLoadFailed(true));
  }, [attempt]);

  useEffect(() => {
    if (!matCourseCode) { setChapters([]); return; }
    getJSON<{ chapters: Chapter[] }>(`/api/chapters?course_code=${matCourseCode}`)
      .then((d) => setChapters(d.chapters))
      .catch(() => setChapters([]));
  }, [matCourseCode]);

  const courses = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of notes ?? []) if (n.course_code) map.set(n.course_code, n.course_name || n.course_name_en || n.course_code);
    return [...map.entries()];
  }, [notes]);

  const noteCourseOptions = useMemo(
    () => courses.map(([code, name]) => ({ code, name_th: name, name_en: null })),
    [courses],
  );

  if (!notes) return loadFailed ? <ErrorBox onRetry={() => setAttempt(n => n + 1)}/> : <Loading>{t("status.connecting")}</Loading>;

  async function start() {
    setError(null);
    onLoading();
    try {
      if (mode === "material") {
        if (!matCourseCode) { onError(); return; }
        const body: Record<string, unknown> = {
          course_code: matCourseCode,
          type: qType,
          count: Number(count),
        };
        if (chapterId) body.chapter_id = Number(chapterId);
        if (difficulty !== "0") body.difficulty = Number(difficulty);
        // Without her yes to AI the server refuses: she is shown the AI notice first.
        const r = await ai.runAi(() => postJSON<{ questions: QuizQuestion[] }>("/api/quiz/generate-from-material", body));
        if (r) onStart(r.questions); else onError();
      } else {
        const body =
          mode === "note"
            ? { source: "note", note_id: Number(noteId), type: qType }
            : { source: "course", course_code: courseCode, type: qType };
        if (mode === "note" && !noteId) { onError(); return; }
        if (mode === "course" && !courseCode) { onError(); return; }
        const r = await ai.runAi(() => postJSON<{ questions: QuizQuestion[] }>("/api/quiz/generate", body));
        if (r) onStart(r.questions); else onError();
      }
    } catch (e) {
      const err = e as ApiError;
      if (handleSubscriptionError(err, showPaywall)) { onError(); return; }
      setError(err.error);
      onError();
    }
  }

  const modes = [
    { id: "note" as const, label: t("quiz.byNote") },
    { id: "course" as const, label: t("quiz.byCourse") },
    { id: "material" as const, label: t("quiz.fromMaterial") },
  ];

  const selectStyle = {
    backgroundColor: "var(--bg-surface)",
    borderColor: "var(--border)",
    color: "var(--text-primary)",
  };

  const formatSelect = (
    <div>
      <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("quiz.format")}</label>
      <select aria-label={t("quiz.format")} value={qType} onChange={(e) => setQType(e.target.value)} className="w-full rounded-lg border px-2 py-1 text-sm min-h-11" style={selectStyle}>
        <option value="mixed">{t("quiz.format.mixed")}</option>
        <option value="mcq">{t("quiz.format.mcq")}</option>
        <option value="short">{t("quiz.format.short")}</option>
      </select>
    </div>
  );

  return (
    <Card>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("quiz.pickSource")}</h2>
          <InfoTip label={t("quiz.infoAria")}>{t("quiz.infoBody")}</InfoTip>
        </div>

        <div className="flex gap-2">
          {modes.map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className="flex-1 rounded-lg py-2 text-sm font-medium transition-colors min-h-11"
              style={{
                backgroundColor: mode === m.id ? "var(--accent)" : "var(--bg-surface-hover)",
                color: mode === m.id ? "var(--text-inverse)" : "var(--text-tertiary)",
              }}
            >
              {m.label}
            </button>
          ))}
        </div>

        {mode === "note" && (
          <select aria-label={t("quiz.pickNote")}
            value={noteId}
            onChange={(e) => setNoteId(e.target.value)}
            className="w-full rounded-lg border px-3 py-2 text-sm min-h-11"
            style={selectStyle}
          >
            <option value="">{t("quiz.selectNote")}</option>
            {(notes ?? []).map((n) => (
              <option key={n.id} value={n.id}>
                {n.title || n.course_name || n.course_name_en || `#${n.id}`}
              </option>
            ))}
          </select>
        )}

        {mode === "course" && (
          <CourseSelect
            ariaLabel={t("field.course")}
            courses={noteCourseOptions}
            currentCodes={currentCodes}
            value={courseCode}
            onChange={setCourseCode}
            placeholder={t("quiz.selectCourse")}
          />
        )}

        {mode !== "material" && formatSelect}

        {mode === "material" && (
          <div className="space-y-2">
            <CourseSelect
              ariaLabel={t("field.course")}
              courses={allCourses}
              currentCodes={currentCodes}
              value={matCourseCode}
              onChange={(code) => { setMatCourseCode(code); setChapterId(""); }}
              placeholder={t("quiz.selectCourse")}
            />
            {chapters.length > 0 && (
              <select aria-label={t("quiz.pickChapter")}
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm min-h-11"
                style={selectStyle}
              >
                <option value="">{t("quiz.selectChapter")}</option>
                {chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>{ch.name}</option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("quiz.difficulty")}</label>
                <select aria-label={t("quiz.difficulty")} value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="w-full rounded-lg border px-2 py-1 text-sm min-h-11" style={selectStyle}>
                  <option value="0">ทุกระดับ</option>
                  <option value="1">{t("quiz.diff.1")}</option>
                  <option value="2">{t("quiz.diff.2")}</option>
                  <option value="3">{t("quiz.diff.3")}</option>
                </select>
              </div>
              {formatSelect}
              <div>
                <label className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("quiz.count")}</label>
                <select aria-label={t("quiz.count")} value={count} onChange={(e) => setCount(e.target.value)} className="w-full rounded-lg border px-2 py-1 text-sm min-h-11" style={selectStyle}>
                  {[5, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {loadFailed && <ErrorBox onRetry={() => setAttempt((n) => n + 1)} />}
        {error && <ErrorBox>{error}</ErrorBox>}

        <button
          onClick={start}
          className="w-full font-medium rounded-lg py-2 min-h-11"
          style={{ backgroundColor: "var(--accent)", color: "#fff" }}
        >
          {t("quiz.start")}
        </button>

        <p className="text-xs text-center" style={{ color: "var(--warning)" }}>{t("quiz.disclaimer")}</p>
      </div>
    </Card>
  );
}

function Runner({
  questions,
  resumed,
  onLeave,
  onComplete,
}: {
  questions: QuizQuestion[];
  /** Where the student was, when this quiz is being picked up again. */
  resumed: Progress | null;
  onLeave: () => void;
  onComplete: (results: AnswerResult[]) => void;
}) {
  const { t } = useT();
  const { showPaywall } = useSubscription();
  const ai = useAiConsent();
  const [idx, setIdx] = useState(resumed ? Math.min(resumed.idx, questions.length - 1) : 0);
  /** A written answer she chose not to have marked by AI (she said no to AI): she may go on. */
  const [unmarked, setUnmarked] = useState(false);
  const [answer, setAnswer] = useState(resumed?.answer ?? "");
  const [result, setResult] = useState<AnswerResult | null>(resumed?.result ?? null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<AnswerResult[]>(resumed?.results ?? []);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  // Keep the place: every answer typed, every question graded, every step forward.
  useEffect(() => {
    saveProgress({ questions, idx, answer, result, results });
  }, [questions, idx, answer, result, results]);

  const q = questions[idx];
  const answered = result !== null;
  const canSubmit = answer.trim().length > 0 && !answered;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      // A written answer is marked by AI: without her yes she is asked once; after a no she is not
      // asked again for each answer (it says "not marked", with its own "Turn on AI").
      const r = await ai.runAi(() => postJSON<AnswerResult>("/api/quiz/answer", {
        question_id: q.id,
        my_answer: answer,
      }), { passive: true });
      if (!r) { setUnmarked(true); return; }
      setResult(r);
      setResults((prev) => [...prev, r]);
    } catch (e) {
      const err = e as ApiError;
      if (handleSubscriptionError(err, showPaywall)) return;
      setError(err.error);
    } finally {
      setBusy(false);
    }
  }

  function next() {
    if (idx + 1 >= questions.length) {
      emitSpotRefresh();
      onComplete(results);
    } else {
      setIdx(idx + 1);
      setAnswer("");
      setResult(null);
      setError(null);
      setUnmarked(false);
    }
  }

  if (busy) return <Loading>{t("quiz.grading")}</Loading>;

  return (
    <div data-quiz-active="true">
    <Card>
      <div className="space-y-3">
        <div className="text-xs" style={{ color: "var(--text-tertiary)" }}>
          {t("quiz.question", { n: idx + 1, total: questions.length })}
          {q.topic ? ` · ${q.topic}` : ""}
        </div>
        <p className="font-medium" style={{ color: "var(--text-primary)" }}>{q.question}</p>

        {q.type === "mcq" ? (
          <div className="space-y-2">
            {q.choices.map((c, i) => (
              <label
                key={i}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer ${answered ? "opacity-70" : ""}`}
                style={{
                  borderColor: answer === c ? "var(--accent)" : "var(--border)",
                  backgroundColor: answer === c ? "var(--accent-light)" : "transparent",
                }}
              >
                <input
                  type="radio"
                  name={`q${q.id}`}
                  value={c}
                  checked={answer === c}
                  disabled={answered}
                  onChange={() => setAnswer(c)}
                />
                {c}
              </label>
            ))}
          </div>
        ) : (
          <label className="block">
            <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("quiz.yourAnswer")}</span>
            <textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              disabled={answered}
              rows={3}
              placeholder={t("quiz.answerPlaceholder")}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm disabled:opacity-60"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            />
          </label>
        )}

        {error && <ErrorBox>{error}</ErrorBox>}
        {unmarked && !answered && <p role="status" className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("ai.off.shortAnswer")}</p>}

        {answered && result && (
          <div className="space-y-2 pt-1">
            {/* The AI wrote this question (and its model answer and explanation): reportable once answered. */}
            <ReportAiButton
              key={`question-${q.id}`}
              kind="quiz_question"
              excerpt={() => [q.question, ...q.choices.map((c, i) => `${i + 1}. ${c}`), result.modelAnswer, result.explanation ?? ""].filter((x) => x.trim()).join("\n")}
              ref={`question:${q.id}`}
            />
            <QuizAnswerReaction
              outcome={result.score === 2 ? "correct" : result.score === 1 ? "partial" : "incorrect"}
              seed={q.id}
              headline={
                <>
                  <ScoreBadge score={result.score} />
                  <span>{t(result.score === 2 ? "quiz.correct" : "quiz.incorrect")}</span>
                </>
              }
            >
              {result.feedback && (
                <p className="text-sm" style={{ color: "var(--text-primary)" }}>{result.feedback}</p>
              )}
            </QuizAnswerReaction>
            {/* A written answer is marked by AI: its marking is reportable on its own. Her answer goes in
                by reference only, never its words (review fix 2026-12-03): it is saved with the attempt on this question. */}
            {q.type === "short" && (
              <ReportAiButton
                key={`marking-${q.id}`}
                kind="quiz_marking"
                excerpt={() => `↳ answer to question:${q.id}\n---\n${result.score}/2\n${result.feedback}`}
                ref={`question:${q.id}`}
              />
            )}
            <div className="text-sm rounded-lg px-3 py-2" style={{ backgroundColor: "var(--bg-surface-hover)" }}>
              <span className="text-xs font-medium" style={{ color: "var(--text-tertiary)" }}>{t("quiz.modelAnswer")}: </span>
              <span style={{ color: "var(--text-primary)" }}>{result.modelAnswer}</span>
            </div>
            {result.explanation?.trim() ? (
              <QuizExplanationMascot>
                <p style={{ color: "var(--text-primary)" }}>{result.explanation}</p>
              </QuizExplanationMascot>
            ) : q.type === "mcq" && (
              <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("quiz.explanationUnavailable")}</p>
            )}
            {result.sourceRef && (
              <div className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {t("quiz.source")}:
                {result.sourceRef.chapter_name && ` ${t("quiz.sourceChapter").replace("{name}", result.sourceRef.chapter_name)}`}
                {result.sourceRef.source_page && ` ${t("quiz.sourcePage").replace("{page}", String(result.sourceRef.source_page))}`}
              </div>
            )}
            {result.flashcardCreated && (
              <div className="text-xs" style={{ color: "var(--warning)" }}>{t("quiz.flashcardMade")}</div>
            )}
          </div>
        )}

        {unmarked && !answered ? (
          <div className="flex gap-2">
            <button
              onClick={() => { setUnmarked(false); void submit(); }}
              className="flex-1 font-medium rounded-lg py-2 min-h-11 border"
              style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
            >
              {t("ai.off.turnOn")}
            </button>
            <button
              onClick={next}
              className="flex-1 font-medium rounded-lg py-2 min-h-11"
              style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
            >
              {idx + 1 >= questions.length ? t("quiz.finish") : t("quiz.next")}
            </button>
          </div>
        ) : !answered ? (
          <button
            onClick={submit}
            disabled={!canSubmit}
            className="w-full font-medium rounded-lg py-2 disabled:opacity-40 min-h-11"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            {t("quiz.submit")}
          </button>
        ) : (
          <button
            onClick={next}
            className="w-full font-medium rounded-lg py-2 min-h-11"
            style={{ backgroundColor: "var(--text-primary)", color: "var(--text-inverse)" }}
          >
            {idx + 1 >= questions.length ? t("quiz.finish") : t("quiz.next")}
          </button>
        )}

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("quiz.kept")}</p>
          <button onClick={() => setLeaving(true)} className="shrink-0 px-2 min-h-11 text-sm" style={{ color: "var(--text-secondary)" }}>
            {t("quiz.leave")}
          </button>
        </div>
        {leaving && (
          <ConfirmDialog
            title={t("quiz.leaveTitle")}
            message={t("quiz.leaveMsg", { n: questions.length - results.length })}
            confirmLabel={t("quiz.leave")}
            cancelLabel={t("quiz.stay")}
            onConfirm={onLeave}
            onCancel={() => setLeaving(false)}
          />
        )}
      </div>
    </Card>
    </div>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const bg = score === 2 ? "var(--success-bg)" : score === 1 ? "var(--warning-bg)" : "var(--danger-bg)";
  const fg = score === 2 ? "var(--success)" : score === 1 ? "var(--warning)" : "var(--danger)";
  return (
    <span className="text-sm font-bold rounded-full px-2 py-0.5" style={{ backgroundColor: bg, color: fg }}>
      {score}/2
    </span>
  );
}

function Summary({
  questions,
  results,
  onAgain,
}: {
  questions: QuizQuestion[];
  results: AnswerResult[];
  onAgain: () => void;
}) {
  const { t } = useT();
  const total = results.reduce((s, r) => s + r.score, 0);
  const max = questions.length * 2;
  const cards = results.filter((r) => r.flashcardCreated).length;

  return (
    <Card>
      <div className="space-y-3 py-3">
        <div className="flex flex-col items-center text-center space-y-2">
          <div style={{ color: "var(--accent-text)" }}><Icon name="trophy" size={36} /></div>
          <h2 className="text-xl font-bold" style={{ color: "var(--text-primary)" }}>{t("quiz.doneTitle")}</h2>
          <p className="font-semibold text-lg" style={{ color: "var(--accent-text)" }}>
            {t("quiz.totalScore", { score: total, max })}
          </p>
        </div>
        <div className="max-w-md mx-auto">
          <QuizResultMascot score={total} total={max} />
        </div>
        <div className="text-center space-y-2">
          <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t("quiz.cardsMade", { n: cards })}</p>
          <button
            onClick={onAgain}
            className="mt-1 font-medium rounded-lg py-2 px-6 min-h-11"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            {t("quiz.again")}
          </button>
        </div>
      </div>
    </Card>
  );
}
