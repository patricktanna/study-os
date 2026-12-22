import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCourseSearchMiss } from "../courseSearchMiss.ts";
import { useT } from "../i18n.tsx";
import { getJSON, putJSON } from "../api.ts";
import { addHistoryCourse, findHistoryCourses, groupHistory, historyCredits, historySignature, historyTermLabel, normalizeCourseCode, summarizeLockedPasses, termsForHistoryEdit, type HistoryCourse, type HistoryRecord, type HistoryTerm } from "../passedHistory.ts";
import { CourseTitle } from "./CourseTitle.tsx";
import Icon from "./Icon.tsx";
import { InfoTip } from "./ui.tsx";
import "./passedPicker.css";

type HistoryResponse = {
  courses: (HistoryCourse & { inProgramme: boolean })[];
  entries: { code: string; term_id: string | null }[];
  lockedEntries: { code: string; term_id: string }[];
  transferredEntries?: { code: string; term_id: string | null }[];
  currentTerm: string;
  entryYear: number | null;
  entryTerm: "1" | "2" | "S";
  terms: HistoryTerm[];
  revision: string;
};
type Target = { year: string; semester: string; undated: boolean };
type Moving = { codes: string[]; target: Target };
const emptyTarget = (): Target => ({ year: "", semester: "", undated: false });
const asRecords = (data: HistoryResponse): HistoryRecord[] => data.entries.map(entry => ({ code: entry.code, term: entry.term_id }));
const courseName = (course: HistoryCourse, lang: string) => lang === "en" ? course.name_en || course.name_th || course.code : course.name_th || course.name_en || course.code;

function selectedTerm(target: Target, terms: HistoryTerm[]): string | null | undefined {
  if (target.undated) return null;
  return terms.find(term => String(term.academicYear) === target.year && term.term === target.semester)?.id;
}

function targetFor(term: string | null, terms: HistoryTerm[]): Target {
  if (!term) return { ...emptyTarget(), undated: true };
  const found = terms.find(item => item.id === term);
  return found ? { year: String(found.academicYear), semester: found.term, undated: false } : emptyTarget();
}

function TermFields({ value, onChange, terms, disabled = false }: {
  value: Target; onChange: (target: Target) => void; terms: HistoryTerm[]; disabled?: boolean;
}) {
  const { t, lang } = useT();
  const id = useId();
  const years = [...new Set(terms.map(term => term.academicYear))].sort((a, b) => b - a);
  const semesters = terms.filter(term => String(term.academicYear) === value.year);
  return <fieldset className="passed-term-fields" disabled={disabled}>
    <legend className="sr-only">{lang === "th" ? "ภาคเรียนที่ผ่าน" : "Term completed"}</legend>
    <div className="passed-term-grid">
      <label htmlFor={`${id}-year`}>
        <span id={`${id}-year-label`}>{lang === "th" ? "ปีการศึกษา (พ.ศ.)" : "Academic year (B.E.)"}</span>
        <select id={`${id}-year`} aria-labelledby={`${id}-year-label`} value={value.year} disabled={value.undated} onChange={event => {
          const year = event.target.value;
          onChange({ ...value, year, semester: terms.some(term => String(term.academicYear) === year && term.term === value.semester) ? value.semester : "" });
        }}>
          <option value="">{lang === "th" ? "เลือกปีการศึกษา" : "Choose a year"}</option>
          {years.map(year => <option key={year} value={year}>{year} / {year - 543}</option>)}
        </select>
      </label>
      <label htmlFor={`${id}-semester`}>
        <span id={`${id}-semester-label`}>{lang === "th" ? "ภาคเรียน" : "Term"}</span>
        <select id={`${id}-semester`} aria-labelledby={`${id}-semester-label`} value={value.semester} disabled={value.undated || !value.year} onChange={event => onChange({ ...value, semester: event.target.value })}>
          <option value="">{lang === "th" ? "เลือกภาคเรียน" : "Choose a term"}</option>
          {semesters.map(term => <option key={term.id} value={term.term}>{term.term === "S" ? (lang === "th" ? "ภาคฤดูร้อน" : "Summer") : (lang === "th" ? `ภาค ${term.term}` : `Term ${term.term}`)}</option>)}
        </select>
      </label>
    </div>
    {value.semester === "S" && !value.undated && <p className="passed-hint">{lang === "th" ? `ภาคฤดูร้อนปี ${value.year} ต่อจากภาค 2/${value.year} แม้เรียนในปีปฏิทินถัดไป` : `Summer ${value.year} follows term 2/${value.year}, even when classes fall in the next calendar year.`}</p>}
    <label className="passed-undated">
      <input type="checkbox" checked={value.undated} onChange={event => onChange({ ...value, undated: event.target.checked })} />
      <span>{lang === "th" ? "จำภาคเรียนไม่ได้ — ระบุภายหลัง" : "I don't remember the term — add it later"}</span>
    </label>
  </fieldset>;
}

/** One local draft: changes reach the account only after the student presses Save. */
export default function PassedPicker({ onClose, onSaved }: { onClose: () => void; onSaved?: (count: number) => void }) {
  const { t, lang } = useT();
  const id = useId();
  const overlay = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  const saving = useRef(false);
  const closeAction = useRef<() => void>(() => {});
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [baseline, setBaseline] = useState("[]");
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"load" | "save" | "conflict" | "invalid" | "forbidden" | "protected" | "term" | null>(null);
  const [view, setView] = useState<"add" | "review">("add");
  const [target, setTarget] = useState<Target>(emptyTarget);
  const [moving, setMoving] = useState<Moving | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(40);
  const [confirm, setConfirm] = useState<"close" | "reload" | null>(null);
  const [notice, setNotice] = useState("");
  const [removed, setRemoved] = useState<HistoryRecord | null>(null);
  const dirty = historySignature(records) !== baseline;

  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    getJSON<HistoryResponse>("/api/trail/history").then(response => {
      if (!active) return;
      const saved = asRecords(response);
      setData(response); setRecords(saved); setBaseline(historySignature(saved));
      setView(saved.length || (response.transferredEntries?.length ?? 0) ? "review" : "add"); setTarget(emptyTarget());
      setMoving(null); setRemoved(null); setNotice(""); setQuery("");
    }).catch((err: { code?: string }) => {
      if (active) setError(err.code === "RU_REQUIRED" ? "forbidden" : "load");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadAttempt]);

  // Trap focus and restore the underlying page when this sheet closes.
  useEffect(() => {
    mounted.current = true;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const background = [...document.body.children].filter((node): node is HTMLElement => node instanceof HTMLElement && node !== overlay.current);
    const inertBefore = background.map(node => node.inert);
    background.forEach(node => { node.inert = true; });
    document.body.style.overflow = "hidden";
    heading.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeAction.current(); }
      if (event.key !== "Tab") return;
      const focusable = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]') ?? [])]
        .filter(node => node.getClientRects().length > 0 && !node.closest("[inert]"));
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (!first || !last) { event.preventDefault(); dialog.current?.focus(); return; }
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !focusable.includes(active as HTMLElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !dialog.current?.contains(active))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key, true);
    return () => {
      mounted.current = false;
      document.removeEventListener("keydown", key, true);
      document.body.style.overflow = previousOverflow;
      background.forEach((node, index) => { node.inert = inertBefore[index]; });
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  useEffect(() => { if (confirm) keepEditing.current?.focus(); }, [confirm]);
  useEffect(() => { if (moving) reviewHeading.current?.focus(); }, [moving?.codes.join(",")]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function close() {
    if (saving.current) return;
    if (confirm) { setConfirm(null); requestAnimationFrame(() => heading.current?.focus()); return; }
    if (moving) { setMoving(null); requestAnimationFrame(() => heading.current?.focus()); return; }
    if (dirty) setConfirm("close"); else onClose();
  }
  closeAction.current = close;

  const courses = useMemo(() => (data?.courses ?? []).map(course => ({ ...course, recommended: course.inProgramme })), [data]);
  const courseMap = useMemo(() => new Map<string, HistoryCourse>(courses.map(course => [course.code, course])), [courses]);
  const transferredRecords = useMemo<HistoryRecord[]>(() => (data?.transferredEntries ?? []).map(entry => ({ code: entry.code, term: entry.term_id })), [data]);
  const picked = useMemo(() => new Set([...records.map(record => record.code), ...(data?.lockedEntries ?? []).map(entry => entry.code), ...transferredRecords.map(entry => entry.code)]), [records, data, transferredRecords]);
  const found = useMemo(() => findHistoryCourses(courses, query, picked), [courses, query, picked]);
  useCourseSearchMiss("passed_courses", query, found.length, Boolean(data) && !loading && view === "add");
  const groups = useMemo(() => groupHistory(records), [records]);
  const totals = useMemo(() => historyCredits(records, courseMap), [records, courseMap]);
  const transferredTotals = useMemo(() => historyCredits(transferredRecords, courseMap), [transferredRecords, courseMap]);
  const lockedSummary = useMemo(
    () => (data ? summarizeLockedPasses(data.lockedEntries, data.currentTerm, courseMap, lang) : null),
    [data, courseMap, lang],
  );
  // Older existing records can be retained, but not used to date a different course.
  const addTerms = useMemo(() => data ? termsForHistoryEdit(data.terms, data.currentTerm, []) : [], [data]);
  const moveTerms = useMemo(() => data && moving ? termsForHistoryEdit(data.terms, data.currentTerm, asRecords(data), moving.codes) : addTerms, [moving, data, addTerms]);
  const addTerm = selectedTerm(target, addTerms);
  const moveTerm = moving ? selectedTerm(moving.target, moveTerms) : undefined;
  const targetRecords = records.filter(record => addTerm !== undefined && record.term === addTerm);
  const targetTotals = historyCredits(targetRecords, courseMap);
  const countLabel = (count: number, credits: number) => lang === "th" ? `${count} วิชา · ${credits} หน่วยกิต` : `${count} ${count === 1 ? "course" : "courses"} · ${credits} credits`;
  const termLabel = (term: string | null) => historyTermLabel(term, lang);
  const creditLabel = (credits: number | null | undefined) => credits == null ? (lang === "th" ? "ยังไม่ระบุหน่วยกิต" : "Credits not recorded") : (lang === "th" ? `${credits} หน่วยกิต` : `${credits} credits`);

  function add(course: HistoryCourse) {
    if (addTerm === undefined || picked.has(course.code) || busy) return;
    setRecords(previous => addHistoryCourse(previous, course.code, addTerm));
    setNotice(lang === "th" ? `เพิ่ม ${course.code} ใน${termLabel(addTerm)}แล้ว` : `Added ${course.code} to ${termLabel(addTerm)}.`);
    setRemoved(null);
    if (document.activeElement === search.current && normalizeCourseCode(query) === course.code) search.current?.select();
  }
  function remove(record: HistoryRecord) {
    setRecords(previous => previous.filter(item => item.code !== record.code));
    setRemoved(record);
    setNotice(lang === "th" ? `นำ ${record.code} ออกจากรายการแล้ว` : `Removed ${record.code} from this list.`);
  }
  function startMove(items: HistoryRecord[]) {
    setMoving({ codes: items.map(item => item.code), target: targetFor(items[0].term, data?.terms ?? []) });
    setRemoved(null); setNotice("");
  }
  function applyMove() {
    if (!moving || moveTerm === undefined) return;
    const codes = new Set(moving.codes);
    setRecords(previous => previous.map(record => codes.has(record.code) ? { ...record, term: moveTerm } : record));
    setNotice(lang === "th" ? `เปลี่ยนภาคเรียนของ ${codes.size} วิชาแล้ว` : `Updated the term for ${codes.size} ${codes.size === 1 ? "course" : "courses"}.`);
    setMoving(null); heading.current?.focus();
  }
  async function save() {
    if (saving.current || loading || !data || moving || error === "conflict") return;
    if (!dirty) { onClose(); return; }
    saving.current = true; setBusy(true); setError(null);
    try {
      const response = await putJSON<HistoryResponse>("/api/trail/history", { entries: records.map(record => ({ code: record.code, term_id: record.term })), revision: data.revision });
      if (!mounted.current) return;
      setBaseline(historySignature(asRecords(response)));
      onSaved?.(response.entries.length);
      onClose();
    } catch (err) {
      if (!mounted.current) return;
      const code = (err as { code?: string }).code;
      setError(code === "HISTORY_CHANGED" ? "conflict"
        : code === "RU_REQUIRED" ? "forbidden"
          : code === "PROTECTED_RESULT" ? "protected"
            : code === "NOT_PAST_TERM" || code === "TERM_OUT_OF_RANGE" ? "term"
              : code === "BAD_HISTORY" || code === "DUPLICATE_COURSE" || code === "UNKNOWN_COURSE" ? "invalid" : "save");
    } finally { saving.current = false; if (mounted.current) setBusy(false); }
  }

  const errorText = error === "conflict"
    ? (lang === "th" ? "ประวัตินี้มีการแก้ไขจากที่อื่น โหลดรายการที่บันทึกไว้ใหม่ก่อนบันทึกอีกครั้ง" : "This history changed elsewhere. Reload the saved list before saving again.")
    : error === "protected"
      ? (lang === "th" ? "วิชาบางวิชามีผลการเรียนในภาคปัจจุบัน โปรดแก้ไขผลนั้นที่ ปริญญา → เกรด → ผลการเรียน แล้วโหลดประวัติใหม่" : "A course has a current-term result. Manage that result under Degree → Grades → Results, then reload this history.")
      : error === "term"
        ? (lang === "th" ? "ภาคเรียนที่เลือกไม่อยู่ในช่วงที่บันทึกประวัติได้ โปรดเลือกภาคเรียนที่ผ่านมาในรายการ" : "A selected term is outside the history range. Choose one of the available past terms.")
    : error === "invalid"
      ? (lang === "th" ? "บันทึกไม่สำเร็จ โปรดตรวจสอบวิชาและภาคเรียน หรือลองโหลดรายการใหม่" : "Couldn't save these courses and terms. Check your changes, or reload the saved list.")
      : error === "forbidden"
        ? (lang === "th" ? "เลือกหลักสูตรของมหาวิทยาลัยรามคำแหงก่อนเพิ่มประวัติการเรียน" : "Choose a Ramkhamhaeng programme before adding your course history.")
        : error === "load"
          ? (lang === "th" ? "โหลดประวัติไม่สำเร็จ ลองอีกครั้งได้เลย" : "Couldn't load your history. Please try again.")
          : (lang === "th" ? "ยังบันทึกไม่สำเร็จ การแก้ไขของคุณยังอยู่ ลองอีกครั้งได้เลย" : "Couldn't save yet. Your changes are still here. Please try again.");

  return createPortal(
    <div ref={overlay} className={`passed-overlay${confirm ? " passed-overlay-confirm" : ""}`} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div ref={dialog} role={confirm ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={confirm ? `${id}-confirm-hint` : undefined} tabIndex={-1} className={`passed-dialog animate-slide-up${confirm ? " passed-dialog-confirm" : ""}`} aria-busy={busy || loading}>
        {confirm ? <div className="passed-confirm">
          <h2 id={`${id}-title`}>{lang === "th" ? "ละทิ้งการแก้ไขที่ยังไม่ได้บันทึก?" : "Discard unsaved changes?"}</h2>
          <p id={`${id}-confirm-hint`}>{lang === "th" ? "การเพิ่ม ลบ หรือเปลี่ยนภาคเรียนในครั้งนี้จะไม่ถูกบันทึก" : "Courses you've added, removed or moved in this session won't be saved."}</p>
          <div className="passed-confirm-actions">
            <button ref={keepEditing} className="passed-secondary" onClick={() => { setConfirm(null); requestAnimationFrame(() => heading.current?.focus()); }}>{lang === "th" ? "แก้ไขต่อ" : "Keep editing"}</button>
            <button className="passed-primary passed-danger" onClick={() => {
              if (confirm === "reload") { setConfirm(null); setLoadAttempt(attempt => attempt + 1); }
              else onClose();
            }}>{confirm === "reload" ? (lang === "th" ? "ละทิ้งและโหลดใหม่" : "Discard and reload") : (lang === "th" ? "ละทิ้งการแก้ไข" : "Discard changes")}</button>
          </div>
        </div> : <>
          <header className="passed-header">
            <div>
              <h2 ref={heading} tabIndex={-1} id={`${id}-title`}>{lang === "th" ? "วิชาที่ผ่านแล้ว" : "Courses you've passed"}</h2>
              <p>{lang === "th" ? "เลือกภาคเรียน แล้วเพิ่มวิชาที่คุณสอบผ่าน แก้ไขภายหลังได้เสมอ (วิชาเทียบโอน/ยกเว้นหมวดวิชา กรอกที่ เส้นทาง → เทียบโอนหน่วยกิต)" : "Choose a term, then add the courses you passed. You can update this anytime (enter credit transfers or category exemptions under Trail → Credit transfers)."}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0 -mt-2 -mr-2">
              <InfoTip label={t("passed.infoAria")}>{t("passed.infoBody")}</InfoTip>
              <button className="passed-icon" aria-label={lang === "th" ? "ปิด" : "Close"} onClick={close} disabled={busy}><Icon name="x" size={20} /></button>
            </div>
          </header>
          {data && !loading && !moving && <div className="passed-nav" aria-label={lang === "th" ? "จัดการประวัติการเรียน" : "Manage course history"}>
            <button aria-pressed={view === "add"} disabled={busy} onClick={() => setView("add")}>{lang === "th" ? "เพิ่มวิชา" : "Add courses"}</button>
            <button aria-pressed={view === "review"} disabled={busy} onClick={() => setView("review")}>{lang === "th" ? "ตรวจรายการ" : "Review"}<span>{records.length + transferredRecords.length + (lockedSummary?.records.length ?? 0)}</span></button>
          </div>}
          <div className="passed-body">
            {loading ? <p className="passed-empty" role="status">{lang === "th" ? "กำลังโหลดประวัติ…" : "Loading your history…"}</p> : !data ? <div className="passed-empty">
              <p role="alert">{errorText}</p>
              {error !== "forbidden" && <button className="passed-secondary" onClick={() => setLoadAttempt(attempt => attempt + 1)}>{lang === "th" ? "ลองอีกครั้ง" : "Try again"}</button>}
            </div> : moving ? <section className="passed-moving">
              <h3 ref={reviewHeading} tabIndex={-1}>{moving.codes.length === 1 ? (lang === "th" ? `เปลี่ยนภาคเรียนของ ${moving.codes[0]}` : `Change term for ${moving.codes[0]}`) : (lang === "th" ? `เปลี่ยนภาคเรียนของ ${moving.codes.length} วิชา` : `Change term for ${moving.codes.length} courses`)}</h3>
              <p>{moving.codes.join(" · ")}</p>
              <TermFields value={moving.target} terms={moveTerms} disabled={busy} onChange={next => setMoving({ ...moving, target: next })} />
              <p className="passed-hint">{lang === "th" ? "กดใช้ภาคเรียนนี้ แล้วบันทึกประวัติเมื่อแก้ไขเสร็จ" : "Apply this term, then save your history when you're done."}</p>
            </section> : view === "add" ? <>
              <div className="passed-add-tools">
                <TermFields value={target} onChange={setTarget} terms={addTerms} disabled={busy} />
                <p className="passed-target" aria-live="polite">{addTerm === undefined
                  ? (lang === "th" ? "เลือกปีและภาคเรียนก่อนเพิ่มวิชา" : "Choose a year and term before adding courses.")
                  : `${termLabel(addTerm)} · ${countLabel(targetRecords.length, targetTotals.credits)}`}</p>
                <label htmlFor={`${id}-search`} className="passed-search-label">{lang === "th" ? "ค้นหาจากรหัสหรือชื่อวิชา" : "Search by course code or name"}</label>
                <div className="passed-search">
                  <Icon name="search" size={18} />
                  <input ref={search} id={`${id}-search`} type="search" value={query} disabled={busy} onChange={event => { setQuery(event.target.value); setLimit(40); }} onKeyDown={event => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      const exact = found.find(course => course.code === normalizeCourseCode(query));
                      if (exact) { event.preventDefault(); add(exact); }
                    }
                  }} placeholder={lang === "th" ? "เช่น RAM 1101, LAW 1101 หรือชื่อวิชา" : "e.g. RAM 1101, LAW 1101, or course name"} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="done" />
                </div>
                <p className="passed-hint">{lang === "th" ? "ค้นหาได้ทุกวิชา รวมวิชาศึกษาทั่วไป (พิมพ์รหัสนำหน้า เช่น RAM เพื่อดูทั้งหมด · รายการเริ่มต้นเรียงวิชาในหลักสูตรก่อน)" : "Search all courses including General Education (type a prefix like RAM to list them all · programme courses appear first)."}</p>
              </div>
              <ul className="passed-results pick-list" aria-label={lang === "th" ? "ผลการค้นหาวิชา" : "Course search results"}>
                {found.slice(0, limit).map(course => {
                  const existing = records.find(record => record.code === course.code);
                  const locked = data.lockedEntries.find(record => record.code === course.code);
                  const transferred = transferredRecords.find(record => record.code === course.code);
                  const added = picked.has(course.code);
                  return <li key={course.code}>
                    <button className="pick-row passed-course-result" data-added={added} disabled={busy || added || addTerm === undefined} onPointerDown={event => { if (document.activeElement === search.current) event.preventDefault(); }} onClick={() => add(course)} aria-label={added ? `${course.code}, ${lang === "th" ? "เพิ่มแล้ว" : "already added"}` : (lang === "th" ? `เพิ่ม ${course.code} ${courseName(course, lang)}` : `Add ${course.code} ${courseName(course, lang)}`)}>
                      <span className="passed-course-copy">
                        <CourseTitle code={course.code} name_th={course.name_th} name_en={course.name_en} className="passed-course-title" />
                        <span className="passed-course-meta">{creditLabel(course.credits)}{course.equivalent_codes && course.equivalent_codes.length > 0 ? ` · ${lang === "th" ? "เทียบเท่า" : "eq."} ${course.equivalent_codes.join(", ")}` : ""}{added && <span className="passed-added"> · {transferred ? (lang === "th" ? "เทียบโอนแล้ว" : "Transferred") : (lang === "th" ? "เพิ่มแล้ว" : "Added")}{existing ? ` — ${termLabel(existing.term)}` : locked ? ` — ${termLabel(locked.term_id)}` : ""}</span>}</span>
                      </span>
                      <span className={`passed-add-mark${added ? " is-added" : ""}`} aria-hidden="true"><Icon name={added ? "check" : "plus"} size={18} /></span>
                    </button>
                  </li>;
                })}
              </ul>
              {found.length === 0 && <p className="passed-empty" role="status">{lang === "th" ? "ไม่พบวิชาที่ตรงกัน ลองใช้รหัสวิชาหรือคำค้นอื่น" : "No matching courses. Try a course code or another spelling."}</p>}
              {found.length > limit && <button className="passed-more passed-secondary" disabled={busy} onClick={() => setLimit(value => value + 40)}>{lang === "th" ? `ดูเพิ่ม (${found.length - limit} วิชา)` : `Show more (${found.length - limit} courses)`}</button>}
            </> : <div className="passed-review">
              {groups.length === 0 && transferredRecords.length === 0 && !lockedSummary ? <div className="passed-empty">
                <Icon name="graduationCap" size={32} />
                <p>{lang === "th" ? "ยังไม่มีวิชาในประวัติ เพิ่มวิชาที่คุณผ่านแล้วได้เลย" : "Your past-course list is empty. Add the courses you've already passed."}</p>
                <button className="passed-secondary" onClick={() => setView("add")}>{lang === "th" ? "เพิ่มวิชา" : "Add courses"}</button>
              </div> : <>
              {transferredRecords.length > 0 && <section className="passed-group">
                <div className="passed-group-heading">
                  <div>
                    <h3>{lang === "th" ? "เทียบโอนหน่วยกิต" : "Transferred credits"}</h3>
                    <p>{countLabel(transferredRecords.length, transferredTotals.credits)} · {lang === "th" ? "นับเป็นวิชาที่ผ่านแล้ว · จัดการในส่วนเทียบโอน" : "Counted as passed · Managed in Credit Transfers"}</p>
                  </div>
                </div>
                <ul>{transferredRecords.map(record => {
                  const course = courseMap.get(record.code);
                  return <li key={record.code} className="passed-review-row">
                    <div className="passed-course-copy">
                      <CourseTitle code={record.code} name_th={course?.name_th} name_en={course?.name_en} className="passed-course-title" />
                      <span className="passed-course-meta">{creditLabel(course?.credits)} · <span className="passed-added">{lang === "th" ? "เทียบโอน" : "Transferred"}</span></span>
                    </div>
                  </li>;
                })}</ul>
              </section>}
              {lockedSummary && <section className="passed-group" data-locked-passes>
                <div className="passed-group-heading">
                  <div>
                    <h3>{lockedSummary.groupTitle}</h3>
                    <p>{lockedSummary.groupSubtitle}</p>
                  </div>
                </div>
                <ul>{lockedSummary.records.map(record => {
                  const course = courseMap.get(record.code);
                  return <li key={`${record.code}-${record.term ?? ""}`} className="passed-review-row">
                    <div className="passed-course-copy">
                      <CourseTitle code={record.code} name_th={course?.name_th} name_en={course?.name_en} className="passed-course-title" />
                      <span className="passed-course-meta">{creditLabel(course?.credits)} · <span className="passed-added">{termLabel(record.term)}</span></span>
                    </div>
                  </li>;
                })}</ul>
              </section>}
              {groups.map(group => {
                const total = historyCredits(group.records, courseMap);
                return <section key={group.term ?? "undated"} className="passed-group">
                  <div className="passed-group-heading">
                    <div><h3>{termLabel(group.term)}</h3><p>{countLabel(group.records.length, total.credits)}{total.unknown > 0 ? (lang === "th" ? ` · อีก ${total.unknown} วิชายังไม่ระบุหน่วยกิต` : ` · ${total.unknown} with credits not recorded`) : ""}</p></div>
                    <button className="passed-text-button" disabled={busy} onClick={() => startMove(group.records)}>{group.term ? (lang === "th" ? "เปลี่ยนภาคเรียน" : "Change term") : (lang === "th" ? "ระบุภาคเรียน" : "Assign term")}</button>
                  </div>
                  <ul>{group.records.map(record => {
                    const course = courseMap.get(record.code);
                    return <li key={record.code} className="passed-review-row">
                      <div className="passed-course-copy"><CourseTitle code={record.code} name_th={course?.name_th} name_en={course?.name_en} className="passed-course-title" /><span className="passed-course-meta">{creditLabel(course?.credits)}</span></div>
                      <div className="passed-row-actions">
                        <button className="passed-icon" disabled={busy} onClick={() => startMove([record])} aria-label={lang === "th" ? `เปลี่ยนภาคเรียนของ ${record.code}` : `Change term for ${record.code}`} title={lang === "th" ? "เปลี่ยนภาคเรียน" : "Change term"}><Icon name="calendar" size={18} /></button>
                        <button className="passed-icon" disabled={busy} onClick={() => remove(record)} aria-label={lang === "th" ? `นำ ${record.code} ออกจากรายการ` : `Remove ${record.code}`} title={lang === "th" ? "นำออก" : "Remove"}><Icon name="x" size={19} /></button>
                      </div>
                    </li>;
                  })}</ul>
                </section>;
              })}
              </>}
            </div>}
          </div>
          <footer className="passed-footer">
            <div className="passed-feedback" role="status" aria-live="polite">
              {notice && <span>{notice}</span>}
              {removed && <button disabled={busy} className="passed-text-button" onClick={() => {
                setRecords(previous => addHistoryCourse(previous, removed.code, removed.term));
                setNotice(lang === "th" ? `คืน ${removed.code} ในรายการแล้ว` : `Restored ${removed.code}.`); setRemoved(null);
              }}>{lang === "th" ? "เลิกทำ" : "Undo"}</button>}
            </div>
            {data && error && <div className="passed-error" role="alert"><p>{errorText}</p>{(error === "conflict" || error === "invalid" || error === "protected" || error === "term") && <button disabled={busy} className="passed-text-button" onClick={() => dirty ? setConfirm("reload") : setLoadAttempt(attempt => attempt + 1)}>{lang === "th" ? "โหลดประวัติที่บันทึกไว้ใหม่" : "Reload saved history"}</button>}</div>}
            {data && !loading && <div className="passed-summary"><strong>{countLabel(records.length + transferredRecords.length, totals.credits + transferredTotals.credits)}</strong><span>{dirty ? (lang === "th" ? "ยังไม่ได้บันทึก" : "Unsaved changes") : (lang === "th" ? "บันทึกแล้ว" : "Saved")}</span>{lockedSummary && <small data-passed-locked-hint style={{ color: "var(--accent-text)" }}>{lockedSummary.footerHint}</small>}{totals.unknown > 0 && <small>{lang === "th" ? `${totals.unknown} วิชายังไม่ระบุหน่วยกิต` : `${totals.unknown} ${totals.unknown === 1 ? "course has" : "courses have"} no recorded credits`}</small>}<small>{t("passed.gradeHint")}</small></div>}
            <div className="passed-footer-actions">
              <button className="passed-secondary" disabled={busy} onClick={close}>{moving ? (lang === "th" ? "ยกเลิกการเปลี่ยน" : "Cancel move") : (lang === "th" ? "ยกเลิก" : "Cancel")}</button>
              {moving ? <button className="passed-primary" disabled={busy || moveTerm === undefined} onClick={applyMove}>{lang === "th" ? "ใช้ภาคเรียนนี้" : "Apply term"}</button> : <button className="passed-primary" disabled={busy || loading || !data || error === "conflict"} onClick={save}>{busy ? (lang === "th" ? "กำลังบันทึก…" : "Saving…") : dirty ? (lang === "th" ? "บันทึกประวัติ" : "Save history") : (lang === "th" ? "เสร็จสิ้น" : "Done")}</button>}
            </div>
          </footer>
        </>}
      </div>
    </div>, document.body,
  );
}
