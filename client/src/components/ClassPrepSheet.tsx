/**
 * Class prep sheet: opened by tapping a class row on Today or Timetable.
 * Brings together the course's lecture summaries / RU On-Demand links, personal notes (+ quick new note),
 * today's study plan task (tickable inline), practice quiz / due flashcards, and upcoming exam date.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n.tsx";
import { postJSON, type ClassSession, type CoursePrepSummary, type TodayStudyTask } from "../api.ts";
import { formatDate, timeRange } from "../format.ts";
import { CourseChip } from "./CourseTitle.tsx";
import RoomLink from "./RoomLink.tsx";
import Icon from "./Icon.tsx";
import { navigateTo } from "../destinations.tsx";
import { navigateToCourse } from "../courseFocus.ts";

export default function ClassPrepSheet({
  session,
  prep,
  onClose,
  onTaskToggled,
}: {
  session: ClassSession;
  prep: CoursePrepSummary;
  onClose: () => void;
  onTaskToggled?: () => void;
}) {
  const { t, lang } = useT();
  const [tasks, setTasks] = useState<TodayStudyTask[]>(prep.todayTasks);

  useEffect(() => {
    setTasks(prep.todayTasks);
  }, [prep.todayTasks]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const primaryTitle = lang === "en" && session.name_en ? session.name_en : (session.name_th || session.name_en || session.course_code);
  const secondaryTitle = lang === "en" ? (session.name_en && session.name_th ? session.name_th : null) : session.name_en;

  const hasLectures = prep.summaries > 0 || prep.recordings > 0 || prep.hasOnDemand;

  function toggleTask(id: number) {
    postJSON<{ id: number; done: number }>(`/api/studyplan/tasks/${id}/toggle`, {})
      .then((r) => {
        setTasks((prev) => prev.map((x) => (x.id === r.id ? { ...x, done: r.done } : x)));
        onTaskToggled?.();
      })
      .catch(() => onTaskToggled?.());
  }

  function examKindLabel(kind: NonNullable<CoursePrepSummary["nextExam"]>["kind"], slot: string | null) {
    if (kind === "etesting") return t("today.examEtesting");
    if (kind === "own") return t("today.examOwn");
    if (kind === "retake") return t("prep.examRetake");
    return slot ? t("cal.slot", { slot }) : null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
      style={{ background: "rgba(0,0,0,0.5)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("prep.ariaTitle", { code: session.course_code })}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg flex flex-col rounded-t-3xl md:rounded-3xl border animate-slide-up overflow-hidden"
        style={{
          maxHeight: "90dvh",
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-light)",
          boxShadow: "var(--shadow-lg)",
        }}
      >
        {/* Drag handle on mobile */}
        <div className="md:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full" style={{ backgroundColor: "var(--border)" }} />
        </div>

        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <CourseChip code={session.course_code} kind="class" />
                {session.section && (
                  <span
                    className="rounded px-1.5 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--bg-base)",
                      color: "var(--text-secondary)",
                      border: "1px solid var(--border-light)",
                    }}
                  >
                    {session.section}
                  </span>
                )}
              </div>
              <h2 className="text-base font-semibold mt-1.5 leading-snug" style={{ color: "var(--text-primary)" }}>
                {primaryTitle}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                {timeRange(session.start_time, session.end_time)}
                {secondaryTitle ? ` · ${secondaryTitle}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("uni.close")}
              className="w-11 h-11 -mr-2 -mt-1 rounded-full flex items-center justify-center shrink-0"
              style={{ color: "var(--text-tertiary)" }}
            >
              <Icon name="x" size={20} />
            </button>
          </div>

          {/* Room pill when present */}
          {session.room && (
            <div className="flex items-center gap-2">
              <RoomLink room={session.room} />
            </div>
          )}

          {/* Upcoming exam strip */}
          {prep.nextExam && (
            <button
              type="button"
              onClick={() => {
                onClose();
                navigateTo("exams");
              }}
              className="w-full flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left min-h-11"
              style={{
                background: "color-mix(in srgb, var(--mark-exam) 10%, transparent)",
                color: "var(--mark-exam)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon name="calendar" size={16} className="shrink-0" />
                <div className="min-w-0 text-xs">
                  <div className="font-semibold truncate">
                    {formatDate(prep.nextExam.date, lang)}
                    {(() => {
                      const extra = examKindLabel(prep.nextExam.kind, prep.nextExam.slot);
                      return extra ? ` · ${extra}` : "";
                    })()}
                  </div>
                  {prep.nextExam.seat && (
                    <div className="truncate opacity-85">
                      {t("exam.seat")}: {prep.nextExam.seat}
                    </div>
                  )}
                </div>
              </div>
              <span className="text-xs font-semibold whitespace-nowrap shrink-0">
                {prep.nextExam.daysLeft === 0
                  ? t("today.examToday")
                  : t("today.daysLeft", { n: prep.nextExam.daysLeft })}{" "}
                ›
              </span>
            </button>
          )}

          {/* Contextual today's study plan tasks for this course */}
          {tasks.length > 0 && (
            <div
              className="rounded-2xl border p-3 space-y-1.5"
              style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  {t("prep.studyTaskTitle")}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigateTo("studyplan");
                  }}
                  className="text-xs font-medium py-1 px-1"
                  style={{ color: "var(--accent-text)" }}
                >
                  {t("prep.openPlan")} ›
                </button>
              </div>
              <ul className="space-y-1">
                {tasks.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => toggleTask(task.id)}
                      aria-pressed={!!task.done}
                      className="w-full flex items-start gap-2.5 text-left min-h-11 py-1"
                    >
                      <Icon
                        name={task.done ? "checkCircle" : "square"}
                        size={19}
                        style={{
                          color: task.done ? "var(--success)" : "var(--text-tertiary)",
                          flexShrink: 0,
                          marginTop: 2,
                        }}
                      />
                      <span
                        className="flex-1 min-w-0 text-sm"
                        style={{
                          color: task.done ? "var(--text-tertiary)" : "var(--text-primary)",
                          textDecoration: task.done ? "line-through" : "none",
                        }}
                      >
                        {task.description}
                      </span>
                      <span className="text-xs whitespace-nowrap mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                        {t("today.minutes", { n: task.minutes })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Primary course study links */}
          <div
            className="rounded-2xl border divide-y overflow-hidden"
            style={{ borderColor: "var(--border-light)" }}
          >
            {/* 1. Lecture summaries & RU On-Demand */}
            {hasLectures && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigateToCourse("library", session.course_code);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-3 text-left min-h-11 transition-colors"
                style={{ backgroundColor: "var(--bg-surface)" }}
              >
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
                >
                  <Icon name={prep.summaries > 0 ? "bookOpen" : "watch"} size={18} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    {prep.summaries > 0
                      ? t("prep.summariesCount", { n: prep.summaries })
                      : t("prep.onDemandTitle")}
                  </span>
                  <span className="block text-xs truncate" style={{ color: "var(--text-tertiary)" }}>
                    {prep.summaries > 0 ? t("prep.summariesSub") : t("prep.onDemandSub")}
                  </span>
                </span>
                <Icon name="chevronRight" size={18} style={{ color: "var(--text-tertiary)", flexShrink: 0 }} />
              </button>
            )}

            {/* 2. Personal notes + 1-tap "+ New note" */}
            <div
              className="flex items-center gap-2 px-3.5 py-2.5"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}
            >
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigateToCourse("notes", session.course_code);
                }}
                className="flex-1 min-w-0 flex items-center gap-3 text-left min-h-11"
              >
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: "color-mix(in srgb, var(--mark-class) 14%, transparent)",
                    color: "var(--mark-class)",
                  }}
                >
                  <Icon name="notebook" size={18} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    {prep.notes > 0 ? t("prep.notesCount", { n: prep.notes }) : t("prep.notesTitle")}
                  </span>
                  <span className="block text-xs truncate" style={{ color: "var(--text-tertiary)" }}>
                    {prep.notes > 0 ? t("prep.notesSubExisting") : t("prep.notesSubEmpty")}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigateToCourse("notes", session.course_code, "new-note");
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded-xl px-3 min-h-10 text-xs font-semibold"
                style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
              >
                <Icon name="plus" size={14} />
                {t("prep.newNote")}
              </button>
            </div>

            {/* 3. Practice quiz (only when lecture quiz bank, notes, or chapters exist) */}
            {prep.quizReady && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigateToCourse(
                    "quiz",
                    session.course_code,
                    prep.hasLectureQuiz ? "lecture-quiz" : "personal-quiz",
                  );
                }}
                className="w-full flex items-center gap-3 px-3.5 py-3 text-left min-h-11 transition-colors"
                style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}
              >
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: "color-mix(in srgb, var(--mark-study) 14%, transparent)",
                    color: "var(--mark-study)",
                  }}
                >
                  <Icon name="target" size={18} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    {t("prep.quizTitle")}
                  </span>
                  <span className="block text-xs truncate" style={{ color: "var(--text-tertiary)" }}>
                    {prep.hasLectureQuiz ? t("prep.quizSubBank") : t("prep.quizSubNotes")}
                  </span>
                </span>
                <Icon name="chevronRight" size={18} style={{ color: "var(--text-tertiary)", flexShrink: 0 }} />
              </button>
            )}

            {/* 4. Due flashcards for this course (only when due > 0) */}
            {prep.dueCards > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigateTo("review");
                }}
                className="w-full flex items-center gap-3 px-3.5 py-3 text-left min-h-11 transition-colors"
                style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}
              >
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: "color-mix(in srgb, var(--mark-study) 14%, transparent)",
                    color: "var(--mark-study)",
                  }}
                >
                  <Icon name="refresh" size={18} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    {t("today.reviewCards", { n: prep.dueCards })}
                  </span>
                  <span className="block text-xs truncate" style={{ color: "var(--text-tertiary)" }}>
                    {t("prep.dueCardsSub")}
                  </span>
                </span>
                <Icon name="chevronRight" size={18} style={{ color: "var(--text-tertiary)", flexShrink: 0 }} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
