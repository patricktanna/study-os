import { affectsCurrentCourses, usePlanningChanged } from "../planningChanges.ts";
import { useEffect, useState } from "react";
import { useT } from "../i18n.tsx";
import { getJSON, type WeekData, type ClassSession } from "../api.ts";
import { weekdayName } from "../format.ts";
import ClassRows from "../components/ClassRows.tsx";
import { Card, ErrorBox, InfoTip, Loading } from "../components/ui.tsx";
import { CourseTitle } from "../components/CourseTitle.tsx";
import TermCoursesPicker, { EditCoursesButton } from "../components/TermCourses.tsx";

export function NoScheduledLectures({ courses }: { courses: NonNullable<WeekData['noScheduledLectures']> }) {
  const { t } = useT();
  if (!courses.length) return null;
  return <section className="span-all"><Card>
    <h2 className="font-semibold" style={{ color: 'var(--text-primary)' }}>{t('week.noScheduledLecture')}</h2>
    <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>{t('week.noScheduledLectureHint')}</p>
    <ul className="space-y-3 mt-3">{courses.map(course => <li key={course.course_code}><CourseTitle code={course.course_code} name_th={course.name_th} name_en={course.name_en} /></li>)}</ul>
  </Card></section>;
}

export function UnscheduledCourses({ courses, campus, separateSchedule }: { courses: NonNullable<WeekData['unscheduledCourses']>; campus?: WeekData['campus']; separateSchedule?: boolean }) {
  const { t } = useT();
  if (!courses.length) return null;
  const hintKey = separateSchedule ? 'week.unscheduledHintSpecial' : campus === 'regional' ? 'week.unscheduledHintRegional' : 'week.unscheduledHint';
  return <section className="span-all"><Card>
    <h2 className="font-semibold" style={{ color: 'var(--text-primary)' }}>{t('week.unscheduledTitle')}</h2>
    <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>{t(hintKey)}</p>
    <ul className="space-y-3 mt-3">{courses.map(course => <li key={course.course_code}><CourseTitle code={course.course_code} name_th={course.name_th} name_en={course.name_en} /></li>)}</ul>
  </Card></section>;
}

export default function Week() {
  const { t, lang } = useT();
  const [data, setData] = useState<WeekData | null>(null);
  const [error, setError] = useState(false);

  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  usePlanningChanged(change => { if (affectsCurrentCourses(change)) setAttempt(n => n + 1); });

  useEffect(() => {
    setError(false);
    getJSON<WeekData>("/api/schedule/week").then(setData).catch(() => setError(true));
  }, [attempt]);

  if (error) return <ErrorBox onRetry={() => setAttempt((n) => n + 1)} />;
  if (!data) return <Loading>{t("status.connecting")}</Loading>;

  const chosenCount = new Set([
    ...data.classes.map((c) => c.course_code),
    ...(data.noScheduledLectures ?? []).map((c) => c.course_code),
    ...(data.unscheduledCourses ?? []).map((c) => c.course_code),
  ]).size;

  const byDay = new Map<number, ClassSession[]>();
  for (const c of data.classes) {
    const list = byDay.get(c.weekday) ?? [];
    list.push(c);
    byDay.set(c.weekday, list);
  }
  const days = [...byDay.keys()].sort((a, b) => a - b);

  return (
    <div className={editing ? "space-y-4" : "wide-grid space-y-4"}>
      <div className="span-all flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>{t("week.title")}</h1>
          <InfoTip label={t("week.infoAria")} align="left">{t("week.infoBody")}</InfoTip>
        </div>
        {!editing && data.chosen !== false && (
          <EditCoursesButton count={chosenCount} onClick={() => setEditing(true)} tourTarget={false} compact />
        )}
      </div>

      {editing ? (
        <TermCoursesPicker
          inline
          onClose={() => {
            setEditing(false);
            setAttempt((n) => n + 1);
          }}
        />
      ) : days.length === 0 && !data.noScheduledLectures?.length && !data.unscheduledCourses?.length ? (
        <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{t(data.chosen === false ? "week.chooseFirst" : "week.empty")}</p>
      ) : (
        days.map((wd) => (
          <Card key={wd}>
            <h2 className="font-semibold mb-2" style={{ color: "var(--accent-text)" }}>{weekdayName(wd, lang)}</h2>
            <ClassRows
              classes={byDay.get(wd)!}
              coursePrep={data.coursePrep}
              onTaskToggled={() => setAttempt((n) => n + 1)}
            />
          </Card>
        ))
      )}
      {!editing && <NoScheduledLectures courses={data.noScheduledLectures ?? []} />}
      {!editing && <UnscheduledCourses courses={data.unscheduledCourses ?? []} campus={data.campus} separateSchedule={data.separateSchedule} />}
    </div>
  );
}
