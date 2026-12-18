import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getJSON, postJSON, type ApiError } from "../api.ts";
import { withBase } from "../base.ts";
import { useT } from "../i18n.tsx";
import { draftOwner } from "../noteDraft.ts";
import { setUnsaved } from "../unsaved.ts";
import { Card, ConfirmDialog, ErrorBox, InfoTip, Loading } from "./ui.tsx";
import { CourseSelect } from "./CourseSelect.tsx";
import { CourseTitle } from "./CourseTitle.tsx";
import { useAiConsent } from "./AiConsent.tsx";
import { useSubscription, handleSubscriptionError } from "./SubscriptionGate.tsx";
import { QuizAnswerReaction } from "./QuizMascot.tsx";
import ReportAiButton from "./ReportAiButton.tsx";
import { emitSpotRefresh } from "./spot/SpotContext.tsx";

const primary = "min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white disabled:opacity-50";
const secondary = "min-h-11 rounded-lg border border-[var(--border)] px-3 text-sm font-medium text-[var(--text-secondary)] disabled:opacity-50";
const selectClass = "mt-1 block min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]";
const textareaClass = "mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-60";
const subtle = "text-sm text-[var(--text-secondary)]";

type CatalogCourse = {
  code: string;
  name_th: string;
  name_en: string | null;
  lectures: Array<{ no: number; has_summary: boolean; has_transcript: boolean }>;
  has_official_notes: boolean;
  has_personal_content: boolean;
};

type PendingCourse = { code: string; name_th: string; name_en: string | null };

type LawCasePrompt = {
  id: number;
  course_code: string;
  name_th: string;
  name_en: string | null;
  topic: string;
  scenario: string;
  difficulty: 1 | 2 | 3;
  session_nos: number[];
};

type LawCaseGrade = {
  criterion_scores: { issues: number; principles: number; application: number; conclusion: number };
  criterion_feedback: { issues: string; principles: string; application: string; conclusion: string };
  strengths: string[];
  missing_points: string[];
  overall_feedback: string;
};

type LawCaseMeta = {
  kind: "law_case";
  session_nos: number[];
  issues: string[];
  legal_principles: string;
  application: string;
  conclusion: string;
  checklist: string[];
};

type LawCaseResult = {
  score_10: number | null;
  ai_score: number | null;
  grade: LawCaseGrade | null;
  model_answer: string;
  meta: LawCaseMeta | null;
  flashcardCreated: boolean;
};

type HistoryItem = {
  id: number;
  course_code: string;
  name_th: string;
  name_en: string | null;
  topic: string | null;
  scenario: string;
  difficulty: number;
  my_answer: string;
  ai_score: number | null;
  score_10: number | null;
  grade: LawCaseGrade | null;
  model_answer: string;
  meta: LawCaseMeta | null;
  created_at: string;
};

type CatalogResponse = {
  courses: CatalogCourse[];
  pendingCourses: PendingCourse[];
  chosenCodes: string[];
  history: HistoryItem[];
};

type Sections = { issues: string; principles: string; application: string; conclusion: string };
const EMPTY_SECTIONS: Sections = { issues: "", principles: "", application: "", conclusion: "" };

type SavedDraft = {
  activeCase: LawCasePrompt;
  mode: "guided" | "freeform";
  sections: Sections;
  freeAnswer: string;
  savedAt: number;
};

const draftKey = () => `studyos.lawCase:${draftOwner()}`;

function loadDraft(): SavedDraft | null {
  try {
    const raw = JSON.parse(localStorage.getItem(draftKey()) ?? "null") as SavedDraft | null;
    if (raw && raw.activeCase && typeof raw.activeCase.id === "number" && Date.now() - raw.savedAt < 24 * 60 * 60 * 1000) {
      return raw;
    }
  } catch { /* storage blocked or corrupted */ }
  return null;
}

function saveDraft(draft: Omit<SavedDraft, "savedAt">) {
  try {
    localStorage.setItem(draftKey(), JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch { /* storage full or blocked */ }
}

function clearDraft() {
  try {
    localStorage.removeItem(draftKey());
  } catch { /* nothing to remove */ }
}

function combineSectionsText(s: Sections): string {
  return [
    s.issues.trim() ? `1. ประเด็นที่ต้องวินิจฉัย:\n${s.issues.trim()}` : "",
    s.principles.trim() ? `2. หลักกฎหมาย:\n${s.principles.trim()}` : "",
    s.application.trim() ? `3. ปรับบทเข้ากับข้อเท็จจริง:\n${s.application.trim()}` : "",
    s.conclusion.trim() ? `4. สรุป / ธงคำตอบ:\n${s.conclusion.trim()}` : "",
  ].filter(Boolean).join("\n\n");
}

export default function LawCasePractice({
  initialCourseCode,
  onTaking,
}: {
  initialCourseCode?: string;
  onTaking: (taking: boolean) => void;
}) {
  const { t, lang } = useT();
  const ai = useAiConsent();
  const { showPaywall } = useSubscription();

  const [initial] = useState(loadDraft);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const [courseCode, setCourseCode] = useState(initialCourseCode ?? "");
  const [scope, setScope] = useState<string>("course");
  const [difficulty, setDifficulty] = useState<1 | 2 | 3>(2);

  const [activeCase, setActiveCase] = useState<LawCasePrompt | null>(initial?.activeCase ?? null);
  const [mode, setMode] = useState<"guided" | "freeform">(initial?.mode ?? "guided");
  const [sections, setSections] = useState<Sections>(initial?.sections ?? EMPTY_SECTIONS);
  const [freeAnswer, setFreeAnswer] = useState<string>(initial?.freeAnswer ?? "");
  const [result, setResult] = useState<LawCaseResult | null>(null);
  const [submittedAnswer, setSubmittedAnswer] = useState<string>("");
  const [reviewItem, setReviewItem] = useState<HistoryItem | null>(null);

  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [unmarked, setUnmarked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    let alive = true;
    setLoadFailed(false);
    getJSON<CatalogResponse>("/api/quiz/law-case/catalog")
      .then((data) => {
        if (!alive) return;
        setCatalog(data);
        setCourseCode((prev) => {
          if (prev && (data.courses.some((c) => c.code === prev) || data.pendingCourses.some((c) => c.code === prev))) {
            return prev;
          }
          const termHit = data.courses.find((c) => data.chosenCodes.includes(c.code));
          return termHit?.code ?? data.courses[0]?.code ?? data.pendingCourses[0]?.code ?? "";
        });
      })
      .catch(() => {
        if (alive) setLoadFailed(true);
      });
    return () => { alive = false; };
  }, [refresh]);

  useEffect(() => {
    onTaking(activeCase !== null || reviewItem !== null);
  }, [activeCase, reviewItem, onTaking]);

  useEffect(() => {
    setUnsaved("law-case", generating ? "leave.quizGenerating" : null);
    return () => setUnsaved("law-case", null);
  }, [generating]);

  useEffect(() => {
    if (activeCase && !result) {
      saveDraft({ activeCase, mode, sections, freeAnswer });
    }
  }, [activeCase, mode, sections, freeAnswer, result]);

  const courseOptions = useMemo(() => {
    if (!catalog) return [];
    return [
      ...catalog.courses.map((c) => ({ code: c.code, name_th: c.name_th, name_en: c.name_en })),
      ...catalog.pendingCourses.map((c) => ({ code: c.code, name_th: c.name_th, name_en: c.name_en, tag: t("quiz.comingSoonTag") })),
    ];
  }, [catalog, t]);

  const selectedCourse = catalog?.courses.find((c) => c.code === courseCode) ?? null;
  const selectedPending = selectedCourse ? null : catalog?.pendingCourses.find((c) => c.code === courseCode) ?? null;

  const hasDraftText = useMemo(() => {
    if (mode === "guided") {
      return Boolean(sections.issues.trim() || sections.principles.trim() || sections.application.trim() || sections.conclusion.trim());
    }
    return Boolean(freeAnswer.trim());
  }, [mode, sections, freeAnswer]);

  const switchMode = useCallback((nextMode: "guided" | "freeform") => {
    if (nextMode === mode) return;
    if (nextMode === "freeform" && !freeAnswer.trim()) {
      const combined = combineSectionsText(sections);
      if (combined) setFreeAnswer(combined);
    }
    setMode(nextMode);
  }, [mode, freeAnswer, sections]);

  async function generateCase() {
    if (lock.current || !selectedCourse) return;
    lock.current = true;
    setError(null);
    setGenerating(true);
    try {
      const sessionNo = scope === "course" ? null : Number(scope);
      const r = await ai.runAi(() =>
        postJSON<{ case: LawCasePrompt }>("/api/quiz/law-case/generate", {
          course_code: selectedCourse.code,
          session_no: sessionNo,
          difficulty,
        }),
      );
      if (r) {
        setActiveCase(r.case);
        setSections(EMPTY_SECTIONS);
        setFreeAnswer("");
        setResult(null);
        setSubmittedAnswer("");
        setUnmarked(false);
        setReviewItem(null);
      }
    } catch (e) {
      const err = e as ApiError;
      if (!handleSubscriptionError(err, showPaywall)) {
        setError(err.error);
      }
    } finally {
      lock.current = false;
      setGenerating(false);
    }
  }

  function answerPayload() {
    if (!activeCase) return null;
    if (mode === "guided") {
      return { question_id: activeCase.id, sections };
    }
    return { question_id: activeCase.id, answer: freeAnswer };
  }

  function currentAnswerText(): string {
    return mode === "guided" ? combineSectionsText(sections) : freeAnswer.trim();
  }

  async function submitForGrading() {
    const payload = answerPayload();
    if (lock.current || !payload || !hasDraftText) return;
    lock.current = true;
    setError(null);
    setGrading(true);
    try {
      const r = await ai.runAi(() => postJSON<LawCaseResult>("/api/quiz/law-case/grade", payload), { passive: true });
      if (!r) {
        setUnmarked(true);
        return;
      }
      setSubmittedAnswer(currentAnswerText());
      setResult(r);
      clearDraft();
      emitSpotRefresh();
      setRefresh((n) => n + 1);
    } catch (e) {
      const err = e as ApiError;
      if (!handleSubscriptionError(err, showPaywall)) {
        setError(err.error);
      }
    } finally {
      lock.current = false;
      setGrading(false);
    }
  }

  async function revealForSelfCheck() {
    const payload = answerPayload();
    if (lock.current || !payload || !hasDraftText) return;
    lock.current = true;
    setError(null);
    setGrading(true);
    try {
      const r = await postJSON<LawCaseResult>("/api/quiz/law-case/reveal", payload);
      setSubmittedAnswer(currentAnswerText());
      setResult(r);
      clearDraft();
      emitSpotRefresh();
      setRefresh((n) => n + 1);
    } catch (e) {
      setError((e as ApiError).error);
    } finally {
      lock.current = false;
      setGrading(false);
    }
  }

  function leaveCase() {
    clearDraft();
    setActiveCase(null);
    setResult(null);
    setSubmittedAnswer("");
    setSections(EMPTY_SECTIONS);
    setFreeAnswer("");
    setUnmarked(false);
    setError(null);
    setConfirmLeave(false);
  }

  if (reviewItem) {
    return (
      <div className="space-y-4">
        <button type="button" className={secondary} onClick={() => setReviewItem(null)}>
          ← {t("lawCase.back")}
        </button>
        <Card>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--text-tertiary)" }}>
              <CourseTitle kind="exam" inline code={reviewItem.course_code} name_th={reviewItem.name_th} name_en={reviewItem.name_en} />
              <span>{new Date(reviewItem.created_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
            </div>
            {reviewItem.topic && <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>{reviewItem.topic}</h2>}
            <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: "var(--text-primary)" }}>{reviewItem.scenario}</p>
          </div>
        </Card>
        <EvaluationView
          questionId={reviewItem.id}
          courseCode={reviewItem.course_code}
          scenario={reviewItem.scenario}
          result={{
            score_10: reviewItem.score_10,
            ai_score: reviewItem.ai_score,
            grade: reviewItem.grade,
            model_answer: reviewItem.model_answer,
            meta: reviewItem.meta,
            flashcardCreated: false,
          }}
          submittedAnswer={reviewItem.my_answer}
          onNext={() => setReviewItem(null)}
          nextLabel={t("lawCase.back")}
        />
      </div>
    );
  }

  if (generating) return <Loading>{t("lawCase.generating")}</Loading>;
  if (grading) return <Loading>{t("quiz.grading")}</Loading>;

  if (activeCase) {
    const canLeaveDirectly = Boolean(result) || !hasDraftText;
    return (
      <div className="space-y-4" data-quiz-active="true">
        <button
          type="button"
          className={secondary}
          onClick={() => (canLeaveDirectly ? leaveCase() : setConfirmLeave(true))}
        >
          ← {t("lawCase.back")}
        </button>

        <Card>
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--text-tertiary)" }}>
              <CourseTitle kind="exam" inline code={activeCase.course_code} name_th={activeCase.name_th} name_en={activeCase.name_en} />
              <span>{t(`lawCase.diff.${activeCase.difficulty}`)}</span>
            </div>
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>{activeCase.topic}</h2>
            <div
              className="rounded-xl p-3.5 text-sm whitespace-pre-wrap leading-relaxed"
              style={{ backgroundColor: "var(--bg-base)", color: "var(--text-primary)", border: "1px solid var(--border-light)" }}
            >
              {activeCase.scenario}
            </div>
            {activeCase.session_nos.length > 0 && !result && (
              <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {t("lawCase.citations", { refs: activeCase.session_nos.map((n) => t("lawCase.sessionRef", { n })).join(", ") })}
              </p>
            )}
          </div>
        </Card>

        {!result ? (
          <Card>
            <div className="space-y-3">
              <div className="flex gap-1 rounded-xl p-1" style={{ backgroundColor: "var(--bg-base)" }}>
                {(["guided", "freeform"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMode(m)}
                    className="min-h-11 flex-1 rounded-lg px-2 text-xs font-medium transition-colors"
                    style={{
                      backgroundColor: mode === m ? "var(--accent)" : "transparent",
                      color: mode === m ? "#fff" : "var(--text-secondary)",
                    }}
                  >
                    {t(m === "guided" ? "lawCase.modeGuided" : "lawCase.modeFreeform")}
                  </button>
                ))}
              </div>

              {mode === "guided" ? (
                <div className="space-y-3">
                  <label className="block">
                    <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("lawCase.step.issues")}</span>
                    <textarea
                      rows={2}
                      value={sections.issues}
                      onChange={(e) => setSections((s) => ({ ...s, issues: e.target.value }))}
                      placeholder={t("lawCase.ph.issues")}
                      className={textareaClass}
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("lawCase.step.principles")}</span>
                    <textarea
                      rows={3}
                      value={sections.principles}
                      onChange={(e) => setSections((s) => ({ ...s, principles: e.target.value }))}
                      placeholder={t("lawCase.ph.principles")}
                      className={textareaClass}
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("lawCase.step.application")}</span>
                    <textarea
                      rows={4}
                      value={sections.application}
                      onChange={(e) => setSections((s) => ({ ...s, application: e.target.value }))}
                      placeholder={t("lawCase.ph.application")}
                      className={textareaClass}
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("lawCase.step.conclusion")}</span>
                    <textarea
                      rows={2}
                      value={sections.conclusion}
                      onChange={(e) => setSections((s) => ({ ...s, conclusion: e.target.value }))}
                      placeholder={t("lawCase.ph.conclusion")}
                      className={textareaClass}
                    />
                  </label>
                </div>
              ) : (
                <label className="block">
                  <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("quiz.yourAnswer")}</span>
                  <textarea
                    rows={8}
                    value={freeAnswer}
                    onChange={(e) => setFreeAnswer(e.target.value)}
                    placeholder={t("lawCase.ph.freeform")}
                    className={textareaClass}
                  />
                </label>
              )}

              {error && <ErrorBox>{error}</ErrorBox>}
              {unmarked && (
                <p role="status" className="text-sm" style={{ color: "var(--text-secondary)" }}>
                  {t("lawCase.aiOffNotice")}
                </p>
              )}

              {unmarked ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!hasDraftText}
                    onClick={() => { setUnmarked(false); void submitForGrading(); }}
                    className={`${secondary} flex-1`}
                  >
                    {t("ai.off.turnOn")}
                  </button>
                  <button
                    type="button"
                    disabled={!hasDraftText}
                    onClick={() => void revealForSelfCheck()}
                    className={`${primary} flex-1`}
                  >
                    {t("lawCase.revealSelf")}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!hasDraftText}
                  onClick={() => void submitForGrading()}
                  className={`${primary} w-full`}
                >
                  {t("lawCase.submit")}
                </button>
              )}

              <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("quiz.kept")}</p>
            </div>
          </Card>
        ) : (
          <EvaluationView
            questionId={activeCase.id}
            courseCode={activeCase.course_code}
            scenario={activeCase.scenario}
            result={result}
            submittedAnswer={submittedAnswer}
            onNext={leaveCase}
            nextLabel={t("lawCase.nextCase")}
          />
        )}

        {confirmLeave && (
          <ConfirmDialog
            title={t("lawCase.leaveTitle")}
            message={t("lawCase.leaveMsg")}
            confirmLabel={t("lawCase.leaveConfirm")}
            cancelLabel={t("lawCase.stay")}
            onConfirm={leaveCase}
            onCancel={() => setConfirmLeave(false)}
          />
        )}
      </div>
    );
  }

  if (loadFailed) return <ErrorBox onRetry={() => setRefresh((n) => n + 1)} />;
  if (!catalog) return <Loading>{t("status.connecting")}</Loading>;

  return (
    <div className="space-y-4">
      <Card>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("lawCase.title")}</h2>
            <InfoTip label={t("lawCase.infoAria")}>{t("lawCase.infoBody")}</InfoTip>
          </div>

          {courseOptions.length === 0 ? (
            <p className={subtle}>{t("lawCase.empty")}</p>
          ) : (
            <>
              <div>
                <label htmlFor="law-case-course" className={subtle}>{t("field.course")}</label>
                <CourseSelect
                  id="law-case-course"
                  ariaLabel={t("field.course")}
                  courses={courseOptions}
                  currentCodes={catalog.chosenCodes}
                  value={courseCode}
                  allowClear={false}
                  className="mt-1"
                  onChange={(code) => {
                    setCourseCode(code);
                    setScope("course");
                    setError(null);
                  }}
                />
              </div>

              {selectedPending ? (
                <div
                  className="rounded-xl border p-4 text-sm"
                  style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)", color: "var(--text-secondary)" }}
                >
                  {t("lawCase.pendingNotice", { code: selectedPending.code })}
                </div>
              ) : selectedCourse && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {selectedCourse.lectures.length > 0 && (
                      <div>
                        <label htmlFor="law-case-scope" className={subtle}>{t("quiz.chooseScope")}</label>
                        <select
                          id="law-case-scope"
                          value={scope}
                          onChange={(e) => setScope(e.target.value)}
                          className={selectClass}
                        >
                          <option value="course">{t("quiz.wholeCourse")}</option>
                          {selectedCourse.lectures.map((l) => (
                            <option key={l.no} value={String(l.no)}>
                              {t("quiz.lectureN", { n: l.no })}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label htmlFor="law-case-difficulty" className={subtle}>{t("lawCase.difficulty")}</label>
                      <select
                        id="law-case-difficulty"
                        value={String(difficulty)}
                        onChange={(e) => setDifficulty(Number(e.target.value) as 1 | 2 | 3)}
                        className={selectClass}
                      >
                        <option value="1">{t("lawCase.diff.1")}</option>
                        <option value="2">{t("lawCase.diff.2")}</option>
                        <option value="3">{t("lawCase.diff.3")}</option>
                      </select>
                    </div>
                  </div>

                  {error && <ErrorBox>{error}</ErrorBox>}

                  <button type="button" onClick={() => void generateCase()} className={`${primary} w-full`}>
                    {t("lawCase.generate")}
                  </button>
                </>
              )}
            </>
          )}

          <p className="text-xs text-center" style={{ color: "var(--warning)" }}>{t("quiz.disclaimer")}</p>
        </div>
      </Card>

      {catalog.history.length > 0 && (
        <Card>
          <div className="space-y-2">
            <h3 className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>{t("lawCase.historyTitle")}</h3>
            <ul className="divide-y divide-[var(--border-light)]">
              {catalog.history.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}>
                      {item.course_code} · {item.topic || item.name_th}
                    </p>
                    <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                      {new Date(item.created_at).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}
                      {item.score_10 !== null ? ` · ${t("lawCase.scoreOf10", { score: item.score_10 })}` : ` · ${t("lawCase.selfChecked")}`}
                    </p>
                  </div>
                  <button type="button" className={secondary} onClick={() => setReviewItem(item)}>
                    {t("lawCase.reviewPast")}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      )}
    </div>
  );
}

function EvaluationView({
  questionId,
  courseCode,
  scenario,
  result,
  submittedAnswer,
  onNext,
  nextLabel,
}: {
  questionId: number;
  courseCode: string;
  scenario: string;
  result: LawCaseResult;
  submittedAnswer: string;
  onNext: () => void;
  nextLabel: string;
}) {
  const { t } = useT();
  const { grade, meta, score_10 } = result;
  const outcome = score_10 === null ? "partial" : score_10 >= 8 ? "correct" : score_10 >= 4 ? "partial" : "incorrect";

  const criteria = grade
    ? [
        { key: "issues" as const, label: t("lawCase.step.issues"), score: grade.criterion_scores.issues, max: 2, fb: grade.criterion_feedback.issues },
        { key: "principles" as const, label: t("lawCase.step.principles"), score: grade.criterion_scores.principles, max: 3, fb: grade.criterion_feedback.principles },
        { key: "application" as const, label: t("lawCase.step.application"), score: grade.criterion_scores.application, max: 3, fb: grade.criterion_feedback.application },
        { key: "conclusion" as const, label: t("lawCase.step.conclusion"), score: grade.criterion_scores.conclusion, max: 2, fb: grade.criterion_feedback.conclusion },
      ]
    : [];

  return (
    <div className="space-y-4">
      {grade && score_10 !== null && (
        <Card>
          <div className="space-y-3">
            <QuizAnswerReaction
              outcome={outcome}
              seed={questionId}
              headline={
                <>
                  <span
                    className="text-sm font-bold rounded-full px-2.5 py-0.5"
                    style={{
                      backgroundColor: score_10 >= 8 ? "var(--success-bg)" : score_10 >= 4 ? "var(--warning-bg)" : "var(--danger-bg)",
                      color: score_10 >= 8 ? "var(--success)" : score_10 >= 4 ? "var(--warning)" : "var(--danger)",
                    }}
                  >
                    {score_10}/10
                  </span>
                  <span>{t("lawCase.rubricTitle")}</span>
                </>
              }
            >
              <p className="text-sm" style={{ color: "var(--text-primary)" }}>{grade.overall_feedback}</p>
            </QuizAnswerReaction>

            <div className="space-y-2">
              {criteria.map((c) => (
                <div
                  key={c.key}
                  className="rounded-lg p-2.5 text-sm"
                  style={{ backgroundColor: "var(--bg-base)", border: "1px solid var(--border-light)" }}
                >
                  <div className="flex items-center justify-between gap-2 font-medium" style={{ color: "var(--text-primary)" }}>
                    <span>{c.label}</span>
                    <span className="tabular-nums text-xs font-semibold" style={{ color: "var(--accent-text)" }}>
                      {c.score}/{c.max}
                    </span>
                  </div>
                  <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>{c.fb}</p>
                </div>
              ))}
            </div>

            {grade.strengths.length > 0 && (
              <div className="text-sm">
                <p className="text-xs font-semibold" style={{ color: "var(--success)" }}>{t("lawCase.strengths")}</p>
                <ul className="mt-1 list-disc pl-5 space-y-0.5 text-xs" style={{ color: "var(--text-primary)" }}>
                  {grade.strengths.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            )}

            {grade.missing_points.length > 0 && (
              <div className="text-sm">
                <p className="text-xs font-semibold" style={{ color: "var(--warning)" }}>{t("lawCase.missingPoints")}</p>
                <ul className="mt-1 list-disc pl-5 space-y-0.5 text-xs" style={{ color: "var(--text-primary)" }}>
                  {grade.missing_points.map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              </div>
            )}

            {/* Report only the AI's mark and feedback by question reference — never the student's written text. */}
            <ReportAiButton
              key={`marking-${questionId}`}
              kind="quiz_marking"
              excerpt={() => `↳ answer to question:${questionId}\n---\n${score_10}/10\n${grade.overall_feedback}`}
              ref={`question:${questionId}`}
            />

            {result.flashcardCreated && (
              <p className="text-xs" style={{ color: "var(--warning)" }}>{t("quiz.flashcardMade")}</p>
            )}
          </div>
        </Card>
      )}

      <Card>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("lawCase.modelTitle")}</h3>
            <ReportAiButton
              key={`question-${questionId}`}
              kind="quiz_question"
              excerpt={() => [scenario, result.model_answer].filter((x) => x.trim()).join("\n\n")}
              ref={`question:${questionId}`}
            />
          </div>

          {meta ? (
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs font-semibold" style={{ color: "var(--accent-text)" }}>{t("lawCase.step.issues")}</p>
                <ol className="mt-1 list-decimal pl-5 space-y-1" style={{ color: "var(--text-primary)" }}>
                  {meta.issues.map((issue, i) => <li key={i}>{issue}</li>)}
                </ol>
              </div>
              <div>
                <p className="text-xs font-semibold" style={{ color: "var(--accent-text)" }}>{t("lawCase.step.principles")}</p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed" style={{ color: "var(--text-primary)" }}>{meta.legal_principles}</p>
              </div>
              <div>
                <p className="text-xs font-semibold" style={{ color: "var(--accent-text)" }}>{t("lawCase.step.application")}</p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed" style={{ color: "var(--text-primary)" }}>{meta.application}</p>
              </div>
              <div>
                <p className="text-xs font-semibold" style={{ color: "var(--accent-text)" }}>{t("lawCase.step.conclusion")}</p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed font-medium" style={{ color: "var(--text-primary)" }}>{meta.conclusion}</p>
              </div>
              {meta.checklist.length > 0 && (
                <div className="rounded-lg p-3" style={{ backgroundColor: "var(--bg-base)", border: "1px solid var(--border-light)" }}>
                  <p className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{t("lawCase.checklistTitle")}</p>
                  <ul className="mt-1 list-disc pl-5 space-y-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                    {meta.checklist.map((pt, i) => <li key={i}>{pt}</li>)}
                  </ul>
                </div>
              )}
              {meta.session_nos.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {meta.session_nos.map((no) => (
                    <a
                      key={no}
                      href={withBase(`/?view=lectures&summary=${courseCode}-${no}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center min-h-11 rounded-lg px-2.5 text-xs font-medium underline"
                      style={{ color: "var(--accent-text)", backgroundColor: "var(--accent-light)" }}
                    >
                      {t("lawCase.openLecture", { n: no })}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: "var(--text-primary)" }}>{result.model_answer}</p>
          )}

          {submittedAnswer.trim() && (
            <details className="border-t pt-2" style={{ borderColor: "var(--border-light)" }}>
              <summary className="min-h-11 cursor-pointer py-2 text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                {t("lawCase.yourAnswer")}
              </summary>
              <p className="text-sm whitespace-pre-wrap leading-relaxed pb-2" style={{ color: "var(--text-secondary)" }}>
                {submittedAnswer}
              </p>
            </details>
          )}

          <button type="button" onClick={onNext} className={`${primary} w-full`}>
            {nextLabel}
          </button>
        </div>
      </Card>
    </div>
  );
}
