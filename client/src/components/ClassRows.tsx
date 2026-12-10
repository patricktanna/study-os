/**
 * A list of classes: the course, its time, its room, and a clear "Prep" CTA.
 * - The room is a button that opens the campus map on its building (RoomLink).
 * - Tapping the class or its right-justified "Prep" button opens ClassPrepSheet
 *   with lecture summaries / On-Demand, notes, study plan tasks, quiz, and exam date.
 */
import { useState } from "react";
import type { ClassSession, CoursePrepSummary } from "../api.ts";
import { timeRange } from "../format.ts";
import { useT } from "../i18n.tsx";
import { CourseTitle } from "./CourseTitle.tsx";
import RoomLink from "./RoomLink.tsx";
import Icon from "./Icon.tsx";
import ClassPrepSheet from "./ClassPrepSheet.tsx";

export default function ClassRows({
  classes,
  coursePrep,
  onTaskToggled,
}: {
  classes: ClassSession[];
  coursePrep?: Record<string, CoursePrepSummary>;
  onTaskToggled?: () => void;
}) {
  const { t } = useT();
  const [active, setActive] = useState<ClassSession | null>(null);

  if (classes.length === 0) return null;

  const activePrep = active ? coursePrep?.[active.course_code] : undefined;

  return (
    <>
      <ul className="space-y-2.5">
        {classes.map((c, i) => {
          const prep = coursePrep?.[c.course_code];
          const openTasks = prep ? prep.todayTasks.filter((task) => !task.done).length : 0;
          const body = (
            <>
              <CourseTitle code={c.course_code} name_th={c.name_th} name_en={c.name_en} className="font-medium" kind="class" />
              <p className="text-xs mt-1 flex flex-wrap items-center gap-1.5" style={{ color: "var(--text-tertiary)" }}>
                <span>{timeRange(c.start_time, c.end_time)}</span>
                {c.section && (
                  <span
                    className="rounded px-1.5 py-0.5 text-[11px] font-medium"
                    style={{ backgroundColor: "var(--bg-base)", color: "var(--text-secondary)", border: "1px solid var(--border-light)" }}
                  >
                    {c.section}
                  </span>
                )}
                {prep && prep.summaries > 0 && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
                  >
                    <Icon name="bookOpen" size={11} />
                    {t("prep.summaryChip", { n: prep.summaries })}
                  </span>
                )}
                {prep && openTasks > 0 && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      background: "color-mix(in srgb, var(--mark-study) 14%, transparent)",
                      color: "var(--mark-study)",
                    }}
                  >
                    <Icon name="check" size={11} />
                    {openTasks}
                  </span>
                )}
              </p>
            </>
          );

          return (
            <li
              key={`${c.course_code}-${i}`}
              className="flex items-center justify-between gap-2.5 text-sm rounded-xl border px-3 py-2"
              style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-surface)" }}
            >
              {prep ? (
                <button
                  type="button"
                  onClick={() => setActive(c)}
                  aria-haspopup="dialog"
                  aria-label={t("prep.openClass", { code: c.course_code })}
                  className="flex-1 min-w-0 text-left py-0.5 rounded-lg"
                >
                  {body}
                </button>
              ) : (
                <div className="flex-1 min-w-0 py-0.5">{body}</div>
              )}
              <div className="flex flex-col items-end gap-1.5 sm:flex-row sm:items-center shrink-0">
                <RoomLink room={c.room} />
                {prep && (
                  <button
                    type="button"
                    data-tour="today-prep-btn"
                    onClick={() => setActive(c)}
                    aria-haspopup="dialog"
                    aria-label={t("prep.openClass", { code: c.course_code })}
                    className="inline-flex items-center gap-1 rounded-full px-3 min-h-11 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-85"
                    style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
                  >
                    <Icon name="bookOpen" size={14} />
                    {t("prep.cta")}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {active && activePrep && (
        <ClassPrepSheet
          session={active}
          prep={activePrep}
          onClose={() => setActive(null)}
          onTaskToggled={onTaskToggled}
        />
      )}
    </>
  );
}
