/**
 * A list of classes: the course, its time, and its room.
 * - The room is a button that opens the campus map on its building (RoomLink).
 * - When per-course prep data is supplied (Today & Timetable), tapping the class opens
 *   a ClassPrepSheet with lecture summaries / On-Demand, notes, study plan tasks, quiz, and exam date.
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
      <ul className="space-y-2">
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
            <li key={`${c.course_code}-${i}`} className="flex items-center justify-between gap-2 text-sm">
              {prep ? (
                <button
                  type="button"
                  onClick={() => setActive(c)}
                  aria-haspopup="dialog"
                  aria-label={t("prep.openClass", { code: c.course_code })}
                  className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left rounded-xl border px-3 py-2 min-h-11 transition-colors hover:bg-[var(--bg-surface-hover)]"
                  style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-surface)" }}
                >
                  <div className="min-w-0 flex-1">{body}</div>
                  <Icon name="chevronRight" size={16} style={{ color: "var(--text-tertiary)", flexShrink: 0 }} />
                </button>
              ) : (
                <div className="flex-1 min-w-0 py-1">{body}</div>
              )}
              <RoomLink room={c.room} />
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
