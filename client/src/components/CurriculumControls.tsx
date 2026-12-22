import { useEffect, useId, useRef, useState } from "react";
import { getJSON, putJSON } from "../api.ts";
import { useT } from "../i18n.tsx";
import { Card, InfoTip } from "./ui.tsx";
import Icon from "./Icon.tsx";
import { consumeTrackFocus, TRACK_FOCUS_EVENT, requiresProgrammeTrack, validProgrammeTrack, programmeForYear, programmeCohortMatches } from "../trackSelection.ts";

export type Campus = "central" | "regional";
type Named = { id: string; name_th: string; name_en: string | null };
export type CohortVariantSummary = {
  name_th?: string;
  name_en?: string | null;
  entry_from: number;
  entry_to: number | null;
  entry_from_term?: string;
  entry_to_term?: string;
  total_credits: number;
  tracks: Named[];
};
export type CatalogProgramme = Named & { faculty_id: string; degree: string; total_credits: number; campus?: Campus; entry_from?: number | null; entry_to?: number | null; entry_from_term?: string; entry_to_term?: string; verification_pending?: boolean; tracks?: Named[]; cohort_variants?: CohortVariantSummary[] };
export type EntryYearChoices = { years: number[]; currentTerm: string };
export const fetchEntryYearChoices = () => getJSON<EntryYearChoices>("/api/catalog/entry-years");
export type CurriculumGroup = {
  id: string;
  name_th: string;
  name_en: string;
  category: string;
  kind?: "required" | "pool";
  required: number;
  earned: number;
  exemptCredits?: number;
  complete: boolean;
  missingCodes: string[];
  codes: string[];
  allowed: string[];
  satisfiedBy?: Record<string, string>;
};
export type CourseMetaMap = Record<string, { name_th: string; name_en: string | null; credits: number }>;
export type ProgramStructure = {
  totalCredits: number;
  coursePrefix?: string;
  revisionNote?: { th: string; en: string };
  scheduleNote?: { th: string; en: string };
  examNote?: { th: string; en: string };
  graduationConditions?: { th: string; en: string }[];
  categories: {
    id: string;
    name_th: string;
    name_en: string;
    credits: number;
    subgroups?: { name_th: string; name_en: string; credits: number }[];
  }[];
  contactNote?: { th: string; en: string };
  sources?: { url: string; pages: number[]; note?: string }[];
};
export type CurriculumView = {
  programme: Named & { campus: Campus; totalCredits: number; cohort: { entryFrom: number; entryTo?: number }; sources: { url: string; pages: number[]; note?: string }[] };
  tracks: Named[]; trackId: string | null; cohortSupported: boolean; verificationPending?: boolean; entryYear?: number | null; entryTerm?: string;
  selections: Record<string, string>;
  choices: (Named & { options: Named[]; selected: string | null })[];
  approvals: string[]; approvalOptions: Named[]; preferences: string[];
  groups: CurriculumGroup[];
  courseMeta?: CourseMetaMap;
  notes: { th: string; en: string }[]; unallocatedPassed: string[];
  structure?: ProgramStructure;
};

const fieldStyle = { backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)", color: "var(--text-primary)" };
const fieldClass = "w-full rounded-xl border px-3 py-2 text-sm min-h-11 disabled:opacity-50";
export function campusName(campus: Campus, lang: string) {
  return campus === "regional" ? (lang === "th" ? "ส่วนภูมิภาค" : "Regional") : (lang === "th" ? "ส่วนกลาง" : "Central");
}
export function curriculumCategory(category: string, lang: string) {
  const labels: Record<string, [string, string]> = {
    GE: ["ศึกษาทั่วไป", "General education"], CORE: ["วิชาแกนและพื้นฐาน", "Core and foundation"],
    FOUNDATION: ["วิชาพื้นฐาน", "Foundation"],
    PROFESSIONAL: ["วิชาชีพและฝึกประสบการณ์", "Professional studies and training"],
    MAJOR_REQ: ["วิชาเอกบังคับ", "Required major courses"], MAJOR_ELEC: ["วิชาเอกเลือก", "Major electives"],
    MINOR: ["วิชาโท", "Minor"], FACULTY_ELEC: ["วิชาเลือกคณะ", "Faculty electives"],
    FREE: ["วิชาเลือกเสรี", "Free electives"], NON_CREDIT: ["ภาระงานภาคบังคับไม่นับหน่วยกิต", "Compulsory non-credit work"],
  };
  return labels[category]?.[lang === "th" ? 0 : 1] ?? category;
}
/** I18n keys explaining synthetic minor `/top-up` and `/replacement` pool groups. */
export function minorExtraInfoKeys(groupId: string): {
  aria: "trail.minorTopUpAria" | "trail.minorReplacementAria";
  body: "trail.minorTopUpBody" | "trail.minorReplacementBody";
  hint: "trail.minorTopUpHint" | "trail.minorReplacementHint";
} | null {
  if (groupId.endsWith("/top-up")) {
    return { aria: "trail.minorTopUpAria", body: "trail.minorTopUpBody", hint: "trail.minorTopUpHint" };
  }
  if (groupId.endsWith("/replacement")) {
    return { aria: "trail.minorReplacementAria", body: "trail.minorReplacementBody", hint: "trail.minorReplacementHint" };
  }
  return null;
}
export function programmeTracksSummary(p: CatalogProgramme, lang: string): string {
  const tracks = p.tracks ?? [];
  if (tracks.length <= 1) return "";
  const title = lang === "en" ? (p.name_en || p.name_th) : p.name_th;
  if (title.includes("(")) return "";
  const names = tracks.map(tr => lang === "en" ? (tr.name_en || tr.name_th) : tr.name_th);
  return names.join(" / ");
}
function renamedCohortVariants(p: CatalogProgramme): CohortVariantSummary[] {
  return (p.cohort_variants ?? []).filter(
    v => (v.name_th && v.name_th !== p.name_th) || (v.name_en && v.name_en !== p.name_en),
  );
}
function cohortYearLabel(v: Pick<CohortVariantSummary, "entry_from" | "entry_to">, lang: string): string {
  const from = lang === "th" ? String(v.entry_from).slice(-2) : String(v.entry_from);
  const to = v.entry_to ? (lang === "th" ? String(v.entry_to).slice(-2) : String(v.entry_to)) : "";
  if (v.entry_to && v.entry_to !== v.entry_from) return lang === "th" ? `รหัส ${from}–${to}` : `${from}–${to}`;
  return lang === "th" ? `รหัส ${from}` : from;
}
export function programmeOptionLabel(p: CatalogProgramme, lang: string, year: string, term = "1", showDegree = false): string {
  const y = entryYearBE(year);
  const resolved = programmeForYear(p, y, term);
  const baseName = lang === "en" && p.name_en ? p.name_en : p.name_th;
  let title = baseName;
  if (y !== null && resolved && programmeCohortMatches(resolved, y, term)) {
    title = lang === "en" && resolved.name_en ? resolved.name_en : resolved.name_th;
  } else {
    const renamed = renamedCohortVariants(p);
    if (renamed.length) {
      const aliases = renamed.map(v => `${lang === "en" && v.name_en ? v.name_en : v.name_th || p.name_th} (${cohortYearLabel(v, lang)})`);
      title = `${baseName} / ${aliases.join(" · ")}`;
    }
  }
  const trs = programmeTracksSummary(resolved ?? p, lang);
  const credits = resolved?.total_credits ?? p.total_credits;
  const hasCredits = !!year && (programmeYearSupported(p, year, term) || p.verification_pending);
  const suffix = showDegree
    ? ` (${p.degree}${hasCredits ? `, ${credits} ${lang === "th" ? "หน่วยกิต" : "credits"}` : ""})`
    : hasCredits ? ` (${credits})` : "";
  return `${title}${trs ? ` — ${trs}` : ""}${suffix}`;
}
export function MultiTrackFacultyHint({ programs }: { programs: CatalogProgramme[] }) {
  const { lang } = useT();
  const multi = programs
    .map(p => ({ p, summary: programmeTracksSummary(p, lang) }))
    .filter(({ p, summary }) => summary && !(p.tracks ?? []).every(tr => /^แผน\s*[กขค]/.test(tr.name_th)));
  const renamed = programs.flatMap(p => renamedCohortVariants(p).map(v => ({ p, v })));
  if (!multi.length && !renamed.length) return null;
  return (
    <div className="space-y-1 mt-1.5">
      {multi.length > 0 && (
        <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
          {lang === "th" ? "หาเอกไม่เจอ? " : "Looking for a specific major? "}
          {multi.map(({ p, summary }, idx) => (
            <span key={p.id}>
              {idx > 0 ? " · " : ""}
              {lang === "th"
                ? <><strong>{p.name_th}</strong> รวมเอก {summary.replaceAll(" / ", " · ")}</>
                : <><strong>{p.name_en || p.name_th}</strong> includes {summary.replaceAll(" / ", " · ")}</>}
            </span>
          ))}
        </p>
      )}
      {renamed.map(({ p, v }) => {
        const former = lang === "en" && v.name_en ? v.name_en : v.name_th || p.name_th;
        const current = lang === "en" && p.name_en ? p.name_en : p.name_th;
        const years = v.entry_to && v.entry_to !== v.entry_from ? `${v.entry_from}–${v.entry_to}` : String(v.entry_from);
        return (
          <p key={`${p.id}-${years}`} className="text-xs" style={{ color: "var(--text-tertiary)" }}>
            {lang === "th"
              ? <>รหัส {years} หลักสูตร <strong>{former}</strong>: เลือก <strong>{current}</strong> แล้วระบุปีที่เข้าจริงด้านล่าง ระบบจะปรับเป็น {v.total_credits} หน่วยกิตให้อัตโนมัติ</>
              : <>Cohorts {years} (<strong>{former}</strong>): choose <strong>{current}</strong> and enter your actual entry year below to load the {v.total_credits}-credit curriculum automatically.</>}
          </p>
        );
      })}
    </div>
  );
}
export function CampusField({ value, onChange, disabled }: { value: Campus; onChange: (value: Campus) => void; disabled?: boolean }) {
  const { t, lang } = useT();
  const id = useId();
  return <div className="block text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
    <div className="flex items-center gap-1.5 mb-1.5">
      <label htmlFor={id}>{lang === "th" ? "ส่วนที่ศึกษา" : "Campus"}</label>
      <InfoTip label={t("campus.infoAria")} align="left">{t("campus.infoBody")}</InfoTip>
    </div>
    <select id={id} aria-label={lang === "th" ? "ส่วนที่ศึกษา" : "Campus"} value={value} disabled={disabled} onChange={e => onChange(e.target.value as Campus)} className={fieldClass} style={fieldStyle}>
      <option value="central">{campusName("central", lang)}</option>
      <option value="regional">{campusName("regional", lang)}</option>
    </select>
  </div>;
}
export function entryYearBE(value: string): number | null {
  const normalized = value.trim().replace(/[๐-๙]/g, digit => String(digit.charCodeAt(0) - 0x0e50));
  if (!/^(?:20|25)?\d{2}$/.test(normalized)) return null;
  const n = Number(normalized); return n < 100 ? n + 2500 : n < 2100 ? n + 543 : n;
}
export function entryYearAllowed(value: string, choices: EntryYearChoices | null, existing?: string): boolean {
  const year = entryYearBE(value);
  return year !== null && choices !== null && (choices.years.includes(year) || (existing !== undefined && year === entryYearBE(existing) && year < Math.min(...choices.years)));
}
export function programmeYearSupported(programme: CatalogProgramme | undefined, value: string, term="1"): boolean {
  if (programme?.verification_pending) return false;
  programme=programmeForYear(programme,entryYearBE(value),term);
  if (!programme?.entry_from && !programme?.entry_to) return true;
  const year = entryYearBE(value);
  return programmeCohortMatches(programme,year,term);
}
export function programmeTrackRequired(programme: CatalogProgramme | undefined, year: string, term="1"): boolean {
  return requiresProgrammeTrack(programme,entryYearBE(year),term);
}
export function programmeTrackValid(programme: CatalogProgramme | undefined, year: string, track: string, term="1"): boolean {
  return validProgrammeTrack(programme,entryYearBE(year),track,term);
}
export function ProgrammeTrackField({ tracks, value, onChange, disabled, id: customId }: { tracks: Named[]; value: string; onChange: (value: string)=>void; disabled?: boolean; id?: string }) {
  const { t, lang } = useT(); const generatedId=useId(); const id = customId ?? generatedId;
  return <div>
    <label htmlFor={id} className="block text-sm font-medium mb-1.5" style={{color:'var(--text-secondary)'}}>{t('track.label')}</label>
    <select id={id} required value={value} disabled={disabled} onChange={e=>onChange(e.target.value)} className={fieldClass} style={{...fieldStyle, borderColor: !value ? 'var(--accent)' : fieldStyle.borderColor}}>
      <option value="" disabled>{t('track.placeholder')}</option>
      {tracks.map(track=><option key={track.id} value={track.id}>{lang==='en'&&track.name_en?track.name_en:track.name_th}</option>)}
    </select>
    {!value && <p className="text-xs mt-1.5" style={{color:'var(--accent-text)'}}>{t('track.pickHint')}</p>}
  </div>;
}

/** Shared curriculum choices; a faculty condition is confirmed by the student, never pre-ticked. */
export default function CurriculumControls({ view, onChanged, disabled = false, progress = false, onBusyChange, showTrack = true }: {
  view: CurriculumView; onChanged: () => Promise<unknown> | void; disabled?: boolean; progress?: boolean; onBusyChange?: (busy: boolean) => void; showTrack?: boolean;
}) {
  const { t, lang } = useT();
  const id = useId();
  const [current, setCurrent] = useState(view);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [courseNames, setCourseNames] = useState<Record<string, { name_th: string; name_en: string | null }>>({});
  const trackSelect=useRef<HTMLSelectElement>(null);
  useEffect(()=>{
    const focus=()=>{ if(trackSelect.current&&consumeTrackFocus()){trackSelect.current.scrollIntoView({block:'center'});trackSelect.current.focus({preventScroll:true});} };
    focus(); window.addEventListener(TRACK_FOCUS_EVENT,focus);
    return ()=>window.removeEventListener(TRACK_FOCUS_EVENT,focus);
  },[current.programme.id,current.cohortSupported,showTrack]);
  useEffect(() => { setCurrent(view); }, [view]);
  useEffect(() => {
    let active = true;
    getJSON<{ code: string; name_th: string; name_en: string | null }[]>(`/api/catalog/courses?program_id=${encodeURIComponent(view.programme.id)}`).then(rows => {
      if (active) setCourseNames(Object.fromEntries(rows.map(row => [row.code, row])));
    }).catch(() => { if (active) setCourseNames({}); });
    return () => { active = false; };
  }, [view.programme.id, view.trackId, view.selections]);
  const name = (item: { name_th: string; name_en: string | null }) => lang === "en" && item.name_en ? item.name_en : item.name_th || item.name_en || "";
  async function save(change: Partial<Pick<CurriculumView, "trackId" | "selections" | "approvals" | "preferences">>) {
    if (busy || disabled || !current.cohortSupported) return;
    setBusy(true); onBusyChange?.(true); setError(false);
    try {
      const updated = await putJSON<CurriculumView>("/api/curriculum", {
        trackId: current.trackId, selections: current.selections, approvals: current.approvals, preferences: current.preferences, ...change,
      });
      setCurrent(updated);
      await onChanged();
    } catch { setError(true); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  const sources = [...new Map(current.programme.sources.map(s => [s.url, s])).values()];
  const selectedCredits = current.groups.reduce((sum, group) => sum + group.required, 0);
  const gePreferenceGroups = current.groups.filter(group => group.category === "GE" && group.required === 3 && group.allowed.length > 1 && !group.complete);
  return <Card>
    <div className="space-y-3" aria-busy={busy}>
      <div>
        <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{lang === "th" ? "หลักสูตรและทางเลือก" : "Curriculum and choices"}</h2>
        <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>{name(current.programme)} · {campusName(current.programme.campus, lang)}</p>
      </div>
      {selectedCredits > current.programme.totalCredits && <p className="text-sm rounded-xl p-3" style={{ backgroundColor: "var(--bg-base)", color: "var(--text-secondary)" }}>
        {lang === "th" ? `วิชาโทหรือทางเลือกที่คุณเลือกต้องเรียนรวม ${selectedCredits} หน่วยกิต สูงกว่าขั้นต่ำของหลักสูตรที่ ${current.programme.totalCredits} หน่วยกิต` : `Your selected minor or study options require ${selectedCredits} credits. The degree’s official minimum is ${current.programme.totalCredits} credits.`}
      </p>}
      {!current.cohortSupported && <div role="status" className="rounded-xl p-3 text-sm flex items-start gap-2" style={{ backgroundColor: "var(--warning-bg, var(--bg-base))", color: "var(--text-primary)" }}>
        <p className="flex-1">
          {current.verificationPending
            ? (lang === "th"
              ? `ยังไม่มีแผนการเรียนสำหรับรุ่นที่เข้าศึกษา${current.entryYear ? ` (${current.entryTerm ?? "1"}/${current.entryYear})` : ""} และยังไม่มีรายวิชาเฉพาะหลักสูตรในระบบ ตอนนี้แสดงเฉพาะโครงสร้างหน่วยกิต — ยังบันทึกวิชาที่ผ่านแล้ว เลือกวิชาที่เรียนเทอมนี้ และกรอกวันสอบเองได้ตามปกติค่ะ`
              : `No cohort study plan or major course list is available for your admission term${current.entryYear ? ` (${current.entryTerm ?? "1"}/${current.entryYear})` : ""} yet — only the credit structure is shown for now. You can still save past courses, choose offered courses, and enter your own exam dates.`)
            : (lang === "th"
              ? `บันทึกประวัติวิชาที่ผ่านและเลือกวิชาที่เรียนเทอมนี้ได้ แต่ยังไม่ได้ตรวจสอบข้อกำหนดหลักสูตรสำหรับปีและภาคที่คุณเข้าศึกษา${current.entryYear ? ` (${current.entryTerm ?? "1"}/${current.entryYear})` : ""} จึงยังไม่แสดงแผนเรียนหรือความครบถ้วนสำหรับจบการศึกษา`
              : `You can save past courses and choose this term’s courses. Degree requirements have not yet been verified for your admission year and term${current.entryYear ? ` (${current.entryTerm ?? "1"}/${current.entryYear})` : ""}, so a graduation plan and degree progress are not available yet.`)}
        </p>
        <InfoTip label={lang === "th" ? (current.verificationPending ? "สถานะหลักสูตร" : "ปีที่เข้าศึกษาที่รองรับ") : (current.verificationPending ? "Programme status" : "Supported admission years")} align="right">
          {current.verificationPending
            ? (lang === "th"
              ? "หลักสูตรนี้ยังรอแผนการศึกษาและรายวิชาประจำรุ่นจากสาขาวิชาหรือนักศึกษา หากมีรูปแผนการศึกษาสามารถส่งให้ทีมงานทาง LINE เพื่อเพิ่มรายวิชาให้ตรงรุ่นได้ค่ะ ส่วนแผนอ่านหนังสือ ตารางเรียน ตารางสอบ (กรอกวันสอบเอง) และคลังเอกสารใช้งานได้ตามปกติค่ะ"
              : "This programme is awaiting an official cohort study plan and course list from the department or students. You can send your cohort’s study plan via LINE so we can add the courses for your entry year. Study Plan, Timetable, Exams (manual dates), and Library work normally.")
            : (lang === "th"
              ? `ตอนนี้หลักสูตรนี้ตรวจสอบแล้วสำหรับรหัสปี ${current.programme.cohort.entryFrom}${current.programme.cohort.entryTo ? `–${current.programme.cohort.entryTo}` : " เป็นต้นไป"} ค่ะ ยังใช้งานแผนอ่านหนังสือ ตารางเรียน ตารางสอบ สรุปบทเรียน และแบบฝึกหัดได้ตามปกติ — หรือหากใช้หลักสูตรใหม่ สามารถปรับปีที่เข้าศึกษาด้านล่างได้เลยค่ะ`
              : `Verified degree rules currently cover admission years ${current.programme.cohort.entryFrom}${current.programme.cohort.entryTo ? `–${current.programme.cohort.entryTo}` : "+"}. Study Plan, Timetable, Exams, Summaries, and Quizzes still work normally — or adjust your entry year below if following a newer curriculum.`)}
        </InfoTip>
      </div>}
      {!current.cohortSupported && current.structure && (
        <details open className="rounded-xl border px-3 py-2.5 text-xs space-y-2" style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}>
          <summary className="cursor-pointer font-semibold flex items-center justify-between gap-2 min-h-8" style={{ color: "var(--accent-text)" }}>
            <span>{lang === "th" ? "โครงสร้างหน่วยกิตหลักสูตร" : "Curriculum credit structure"}</span>
            <span className="shrink-0 font-normal" style={{ color: "var(--text-tertiary)" }}>
              {current.structure.totalCredits} {lang === "th" ? "นก." : "cr."}
            </span>
          </summary>
          <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--border-light)" }}>
            {current.structure.revisionNote && (
              <p style={{ color: "var(--text-tertiary)" }}>
                {lang === "en" ? current.structure.revisionNote.en : current.structure.revisionNote.th}
              </p>
            )}
            {current.structure.scheduleNote && (
              <p style={{ color: "var(--text-secondary)" }}>
                {lang === "en" ? current.structure.scheduleNote.en : current.structure.scheduleNote.th}
              </p>
            )}
            <ul className="space-y-1.5">
              {current.structure.categories.map((cat) => (
                <li key={cat.id} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2 font-semibold" style={{ color: "var(--text-primary)" }}>
                    <span>{lang === "en" ? cat.name_en : cat.name_th}</span>
                    <span className="shrink-0">{cat.credits} {lang === "th" ? "นก." : "cr."}</span>
                  </div>
                  {cat.subgroups && cat.subgroups.length > 0 && (
                    <ul className="pl-3 space-y-0.5" style={{ color: "var(--text-secondary)" }}>
                      {cat.subgroups.map((sub, idx) => (
                        <li key={idx} className="flex items-center justify-between gap-2">
                          <span>• {lang === "en" ? sub.name_en : sub.name_th}</span>
                          <span className="shrink-0">{sub.credits} {lang === "th" ? "นก." : "cr."}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            {current.structure.graduationConditions && current.structure.graduationConditions.length > 0 && (
              <div className="pt-1 border-t space-y-0.5" style={{ borderColor: "var(--border-light)", color: "var(--text-secondary)" }}>
                <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  {lang === "th" ? "เงื่อนไขจบการศึกษาเพิ่มเติม" : "Additional graduation requirements"}
                </div>
                {current.structure.graduationConditions.map((cond, idx) => (
                  <p key={idx}>• {lang === "en" ? cond.en : cond.th}</p>
                ))}
              </div>
            )}
            {current.structure.examNote && (
              <p style={{ color: "var(--text-tertiary)" }}>
                {lang === "en" ? current.structure.examNote.en : current.structure.examNote.th}
              </p>
            )}
            {current.structure.contactNote && (
              <p style={{ color: "var(--text-tertiary)" }}>
                {lang === "en" ? current.structure.contactNote.en : current.structure.contactNote.th}
              </p>
            )}
          </div>
        </details>
      )}
      {current.cohortSupported && <>
      {showTrack && current.tracks.length > 1 && <div className="text-sm">
        <label htmlFor={`${id}-track`} className="block font-medium mb-1" style={{ color: "var(--text-secondary)" }}>{t('track.label')}</label>
        <select ref={trackSelect} id={`${id}-track`} required value={current.trackId ?? ""} disabled={busy || disabled} onChange={e => save({ trackId: e.target.value, selections: {}, approvals: [], preferences: [] })} className={fieldClass} style={fieldStyle}>
          <option value="" disabled>{t('track.placeholder')}</option>
          {current.tracks.map(track => <option key={track.id} value={track.id}>{name(track)}</option>)}
        </select>
      </div>}
      {current.choices.map(choice => <label key={choice.id} className="block text-sm">
        <span className="block font-medium mb-1" style={{ color: "var(--text-secondary)" }}>{name(choice)}</span>
        <select aria-label={name(choice)} value={choice.selected ?? ""} disabled={busy || disabled} onChange={e => {
          const selections = Object.fromEntries(Object.entries(current.selections).filter(([key]) => !key.startsWith(choice.id + "/")));
          // A different minor/route can remove earlier course choices and faculty conditions.
          save({ selections: { ...selections, [choice.id]: e.target.value }, approvals: [], preferences: [] });
        }} className={fieldClass} style={fieldStyle}>
          <option value="" disabled>{lang === "th" ? "เลือกตามหลักสูตรของคุณ" : "Choose for your curriculum"}</option>
          {choice.options.map(option => <option key={option.id} value={option.id}>{name(option)}</option>)}
        </select>
      </label>)}
      {gePreferenceGroups.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
                {t("curriculum.gePrefsTitle")}
              </h3>
              <InfoTip label={t("curriculum.gePrefsInfoAria")} align="left">
                {t("curriculum.gePrefsInfoBody")}
              </InfoTip>
            </div>
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
              {t("curriculum.gePrefsHint")}
            </p>
          </div>
          {gePreferenceGroups.map(group => <label key={group.id} className="block text-sm">
            <span className="block font-medium mb-1" style={{ color: "var(--text-secondary)" }}>{lang === "en" ? group.name_en : group.name_th}</span>
            <select aria-label={lang === "en" ? group.name_en : group.name_th} value={current.preferences.find(code => group.allowed.includes(code)) ?? ""} disabled={busy || disabled} onChange={e => save({ preferences: [...current.preferences.filter(code => !group.allowed.includes(code)), ...(e.target.value ? [e.target.value] : [])] })} className={fieldClass} style={fieldStyle}>
              <option value="">{lang === "th" ? "ยังไม่เลือก — ดูวิชาที่แผนแนะนำ" : "Not chosen — see plan suggestions"}</option>
              {group.allowed.map(code => <option key={code} value={code}>{code}{courseNames[code] ? ` · ${name(courseNames[code])}` : ""}</option>)}
            </select>
          </label>)}
        </div>
      )}
      {current.approvalOptions.length > 0 && <fieldset className="space-y-2">
        <legend className="text-sm font-medium mb-1" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "เงื่อนไขจากคณะ" : "Faculty conditions"}</legend>
        <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{lang === "th" ? "ยืนยันเฉพาะเงื่อนไขที่คุณผ่านหรือได้รับอนุมัติแล้ว" : "Confirm only conditions you have met or approvals you have received."}</p>
        {current.approvalOptions.map(option => <label key={option.id} className="flex gap-3 items-start min-h-11 py-2 text-sm" style={{ color: "var(--text-primary)" }}>
          <input type="checkbox" className="mt-1 w-5 h-5 shrink-0" checked={current.approvals.includes(option.id)} disabled={busy || disabled} onChange={e => save({ approvals: e.target.checked ? [...current.approvals, option.id] : current.approvals.filter(a => a !== option.id) })} />
          <span>{name(option)}</span>
        </label>)}
      </fieldset>}
      {current.notes.map((note, i) => <p key={i} className="text-xs" style={{ color: "var(--text-tertiary)" }}>{lang === "th" ? note.th : note.en}</p>)}
      <p role={error ? "alert" : "status"} className="text-sm" style={{ color: error ? "var(--danger)" : "var(--text-tertiary)" }}>
        {error ? (lang === "th" ? "บันทึกไม่สำเร็จ ลองอีกครั้ง" : "Could not save. Please try again.") : busy ? (lang === "th" ? "กำลังบันทึกและวางแผนใหม่…" : "Saving and updating your plan…") : ""}
      </p>
      {progress && <CurriculumProgress view={current} />}
      </>}
      {sources.length > 0 && <details className="text-xs" style={{ color: "var(--text-secondary)" }}>
        <summary className="cursor-pointer min-h-11 flex items-center" style={{ color: "var(--accent-text)" }}>{lang === "th" ? "เอกสารหลักสูตรที่ใช้" : "Curriculum sources"}</summary>
        <ul className="space-y-2">
          {sources.map((source, i) => <li key={source.url}><a href={source.url + (source.url.includes("#") || !source.pages.length ? "" : `#page=${Math.min(...source.pages)}`)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{lang === "th" ? `เอกสารมหาวิทยาลัย ${i + 1}` : `University document ${i + 1}`}</a></li>)}
        </ul>
      </details>}
    </div>
  </Card>;
}

export function CurriculumOutline({ groups, courseMeta = {}, totalCredits, onOpenPassedCourses, onOpenCreditTransfers }: {
  groups: CurriculumGroup[];
  courseMeta?: CourseMetaMap;
  totalCredits?: number;
  onOpenPassedCourses?: () => void;
  onOpenCreditTransfers?: () => void;
}) {
  const { lang, t } = useT();
  if (!groups.length) return null;
  const hasActions = Boolean(onOpenPassedCourses || onOpenCreditTransfers);
  const courseTitle = (code: string) => {
    const meta = courseMeta[code];
    if (!meta) return "";
    return lang === "en" && meta.name_en ? meta.name_en : meta.name_th;
  };
  return (
    <details className="mt-3 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}>
      <summary className="cursor-pointer font-semibold flex items-center justify-between gap-2 min-h-9" style={{ color: "var(--accent-text)" }}>
        <span>{lang === "th" ? "ดูโครงสร้างและรายวิชาทั้งหมดในหลักสูตร" : "View all curriculum courses"}</span>
        {totalCredits ? <span className="shrink-0 font-normal" style={{ color: "var(--text-tertiary)" }}>{totalCredits} {lang === "th" ? "นก." : "cr."}</span> : null}
      </summary>
      <div className="mt-2 pt-2 border-t space-y-3" style={{ borderColor: "var(--border-light)" }}>
        <div className="space-y-2">
          <p style={{ color: "var(--text-tertiary)" }}>
            {lang === "th"
              ? "รายวิชาทั้งหมดในหลักสูตรที่เลือก เทียบกับวิชาที่บันทึกว่าผ่านหรือเทียบโอนแล้ว (✓)"
              : "All courses in your selected curriculum compared with what you have passed or transferred (✓)."}
          </p>
          <div className="rounded-lg px-2.5 py-2 space-y-2" style={{ backgroundColor: "var(--bg-surface)", color: "var(--text-secondary)" }}>
            <p>{t(hasActions ? "trail.outlineReadOnlyHint" : "trail.outlineReadOnlyHintNoActions")}</p>
            {hasActions && (
              <div className="flex flex-wrap gap-1.5">
                {onOpenPassedCourses && (
                  <button
                    type="button"
                    onClick={onOpenPassedCourses}
                    className="inline-flex items-center rounded-full border px-2.5 min-h-9 text-xs font-medium"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-base)", color: "var(--accent-text)" }}
                  >
                    {t("trail.outlineOpenPassed")}
                  </button>
                )}
                {onOpenCreditTransfers && (
                  <button
                    type="button"
                    onClick={onOpenCreditTransfers}
                    className="inline-flex items-center rounded-full border px-2.5 min-h-9 text-xs font-medium"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-base)", color: "var(--accent-text)" }}
                  >
                    {t("trail.outlineOpenTransfers")}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        {groups.map((group) => {
          const passedSet = new Set(group.codes);
          const satisfiedBy = group.satisfiedBy ?? {};
          const satisfiedTargets = new Set(Object.keys(satisfiedBy));
          const isOpenFree = (group.category === "FREE" && group.allowed.length === 0) || group.allowed.length > 120;
          const allCodes = isOpenFree
            ? [...new Set(group.codes)].sort()
            : [...new Set([...group.codes, ...group.missingCodes, ...group.allowed.filter((c) => !satisfiedTargets.has(c) || passedSet.has(c))])].sort();
          const requiredCount = group.kind === "required" ? allCodes.length : null;
          const passedCount = allCodes.filter((c) => passedSet.has(c)).length;
          const minorExtra = minorExtraInfoKeys(group.id);
          return (
            <div key={group.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 font-semibold" style={{ color: "var(--text-primary)" }}>
                <span>
                  {lang === "en" ? group.name_en : group.name_th}
                  {group.kind === "required" && requiredCount !== null
                    ? <span className="font-normal ml-1.5" style={{ color: "var(--text-tertiary)" }}>({passedCount}/{requiredCount} {lang === "th" ? "วิชา" : "courses"})</span>
                    : !isOpenFree && allCodes.length > 0
                      ? <span className="font-normal ml-1.5" style={{ color: "var(--text-tertiary)" }}>({lang === "th" ? `เลือกจาก ${allCodes.length} วิชา` : `choose from ${allCodes.length}`})</span>
                      : null}
                </span>
                <span className="shrink-0" style={{ color: group.complete ? "var(--success)" : "var(--text-secondary)" }}>
                  {group.required === 0 ? (group.complete ? (lang === "th" ? "ผ่าน" : "Done") : (lang === "th" ? "บังคับ" : "Req.")) : `${group.earned}/${group.required} ${lang === "th" ? "นก." : "cr."}`}
                  {(group.exemptCredits ?? 0) > 0 && ` ${t("trail.categoryExemptNote", { n: group.exemptCredits! })}`}
                </span>
              </div>
              {minorExtra && (
                <p style={{ color: "var(--text-tertiary)" }}>
                  {t(minorExtra.hint)}
                </p>
              )}
              {isOpenFree && (
                <p style={{ color: "var(--text-tertiary)" }}>
                  {lang === "th"
                    ? "เลือกเรียนวิชาใดก็ได้ที่เปิดสอนในมหาวิทยาลัย (ยกเว้นวิชาต้องห้ามในหลักสูตร)"
                    : "Choose any university course (excluding curriculum-restricted courses)."}
                </p>
              )}
              {allCodes.length > 0 && (
                <ul className="space-y-1 pl-1">
                  {allCodes.map((code) => {
                    const done = passedSet.has(code);
                    const meta = courseMeta[code];
                    const title = courseTitle(code);
                    const targets = Object.entries(satisfiedBy)
                      .filter(([, src]) => src === code)
                      .map(([target]) => target);
                    return (
                      <li key={code} className="flex items-start justify-between gap-2 py-0.5" style={{ color: done ? "var(--text-primary)" : "var(--text-secondary)" }}>
                        <span className="min-w-0">
                          <span className="inline-block w-4 font-bold" style={{ color: done ? "var(--success)" : "var(--text-tertiary)" }} aria-hidden="true">
                            {done ? "✓" : "○"}
                          </span>
                          <span className="font-semibold">{code}</span>
                          {title ? ` ${title}` : ""}
                          {targets.length > 0 && (
                            <span className="ml-1 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                              ({lang === "th" ? "เทียบเท่า" : "eq."} {targets.join(", ")})
                            </span>
                          )}
                        </span>
                        {meta ? <span className="shrink-0" style={{ color: "var(--text-tertiary)" }}>{meta.credits} {lang === "th" ? "นก." : "cr."}</span> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </details>
  );
}

export function CurriculumProgress({ view, onOpenPassedCourses, onOpenCreditTransfers }: {
  view: CurriculumView;
  onOpenPassedCourses?: () => void;
  onOpenCreditTransfers?: () => void;
}) {
  const { lang, t } = useT();
  const unallocatedCredits = view.unallocatedPassed.reduce((sum, code) => sum + (view.courseMeta?.[code]?.credits ?? 0), 0);
  return <div className="space-y-3">
    {view.groups.map(group => {
      const minorExtra = minorExtraInfoKeys(group.id);
      return <div key={group.id}>
      <div className="flex justify-between gap-3 text-sm" style={{ color: "var(--text-secondary)" }}>
        <span className="inline-flex items-center gap-1.5 flex-wrap min-w-0">
          <span>{lang === "en" ? group.name_en : group.name_th}</span>
          {minorExtra && <InfoTip label={t(minorExtra.aria)} align="left">{t(minorExtra.body)}</InfoTip>}
        </span>
        <span className="shrink-0">
          {group.required === 0 ? (group.complete ? (lang === "th" ? "ผ่านแล้ว" : "Complete") : (lang === "th" ? "ยังไม่ครบ" : "Required")) : `${group.earned}/${group.required}`}
          {(group.exemptCredits ?? 0) > 0 && <span className="ml-1 text-xs" style={{ color: "var(--success)" }}>{t("trail.categoryExemptNote", { n: group.exemptCredits! })}</span>}
        </span>
      </div>
      {group.required > 0 ? <progress className="w-full h-1.5" style={{ accentColor: "var(--success)" }} max={group.required} value={Math.min(group.earned, group.required)} aria-label={lang === "en" ? group.name_en : group.name_th} /> : <p className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>{lang === "th" ? "งานภาคบังคับ ไม่นับหน่วยกิต" : "Compulsory work, carrying no credits"}</p>}
      {group.missingCodes.length > 0 && <details className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>
        <summary className="cursor-pointer py-1">{lang === "th" ? `ยังต้องผ่าน ${group.missingCodes.length} วิชา` : `${group.missingCodes.length} required courses remaining`}</summary>
        <p className="break-words mt-1">{group.missingCodes.join(", ")}</p>
      </details>}
    </div>;
    })}
    <CurriculumOutline
      groups={view.groups}
      courseMeta={view.courseMeta}
      totalCredits={view.programme.totalCredits}
      onOpenPassedCourses={onOpenPassedCourses}
      onOpenCreditTransfers={onOpenCreditTransfers}
    />
    {view.unallocatedPassed.length > 0 && (
      <details
        id="curriculum-unallocated-passed"
        data-unallocated-passed
        className="group rounded-xl border px-3 py-2 text-xs"
        style={{
          borderColor: "color-mix(in srgb, var(--amber-text) 38%, var(--border-light))",
          backgroundColor: "color-mix(in srgb, var(--amber-text) 5%, var(--bg-base))",
        }}
      >
        <summary
          className="cursor-pointer list-none [&::-webkit-details-marker]:hidden font-medium flex items-center justify-between gap-2 min-h-9"
          style={{ color: "var(--amber-text)" }}
        >
          <span>{lang === "th" ? "วิชาที่ผ่านแล้วและยังไม่ถูกนับในกลุ่มข้างต้น" : "Passed courses not allocated to these requirements"}</span>
          <span className="shrink-0 inline-flex items-center gap-1.5">
            <span
              className="rounded-full px-2 py-0.5 font-semibold tabular-nums"
              style={{
                backgroundColor: "color-mix(in srgb, var(--amber-text) 14%, transparent)",
                color: "var(--amber-text)",
              }}
            >
              {lang === "th"
                ? `${view.unallocatedPassed.length} วิชา${unallocatedCredits > 0 ? ` · ${unallocatedCredits} นก.` : ""}`
                : `${view.unallocatedPassed.length} ${view.unallocatedPassed.length === 1 ? "course" : "courses"}${unallocatedCredits > 0 ? ` · ${unallocatedCredits} cr.` : ""}`}
            </span>
            <Icon name="chevronDown" size={14} className="shrink-0 transition-transform group-open:rotate-180" />
          </span>
        </summary>
        <div className="mt-2 pt-2 border-t space-y-2" style={{ borderColor: "var(--border-light)" }}>
          <p style={{ color: "var(--text-secondary)" }}>
            {lang === "th"
              ? "ประวัติและเกรดของวิชาเหล่านี้ยังบันทึกไว้ครบถ้วน แต่ยังไม่ถูกนับเข้ายอดผ่านแล้วของหลักสูตร (เช่น หมวด/กลุ่มวิชาครบเกณฑ์แล้ว ยังไม่ได้เลือกทางเลือกในหลักสูตร หรือวิชาไม่เข้าเกณฑ์วิชาเลือกเสรี)"
              : "Your passed history and grades are kept in full. These courses aren't counted toward the degree total above yet (for example, that group or category is already full, a curriculum choice isn't selected yet, or the course isn't eligible as a free elective)."}
          </p>
          <ul className="space-y-1">
            {view.unallocatedPassed.map((code) => {
              const meta = view.courseMeta?.[code];
              const title = meta ? (lang === "en" && meta.name_en ? meta.name_en : meta.name_th) : "";
              return (
                <li key={code} className="flex items-start justify-between gap-2 py-0.5" style={{ color: "var(--text-primary)" }}>
                  <span className="min-w-0">
                    <span className="font-semibold">{code}</span>
                    {title ? ` ${title}` : ""}
                  </span>
                  {meta ? <span className="shrink-0" style={{ color: "var(--text-tertiary)" }}>{meta.credits} {lang === "th" ? "นก." : "cr."}</span> : null}
                </li>
              );
            })}
          </ul>
        </div>
      </details>
    )}
  </div>;
}

type Profile = { university_id?: string; program_id?: string; faculty_id?: string; campus?: Campus; entry_year?: string; entry_term?: string; curriculum_track?: string | null; program_name?: string | null; program_name_en?: string | null };
/** Compact one-line summary of the saved campus, programme, and entry term for the collapsed Settings card. */
export function formatSavedProgrammeSummary(
  opts: { campus?: Campus; programName?: string | null; entryYear?: string | null; entryTerm?: string | null },
  lang: "th" | "en",
): string {
  const parts: string[] = [];
  if (opts.campus) parts.push(campusName(opts.campus, lang));
  if (opts.programName) parts.push(opts.programName);
  const year = opts.entryYear ? String(entryYearBE(opts.entryYear) ?? opts.entryYear) : "";
  if (year) parts.push(opts.entryTerm ? `${opts.entryTerm}/${year}` : year);
  return parts.join(" · ");
}
/** Changing a programme updates the profile; it never calls the account reset endpoint. */
export function ProgrammeSettings({ onSaved, showCurriculum = true }: { onSaved?: () => Promise<unknown> | void; showCurriculum?: boolean }) {
  const { t, lang } = useT();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [programmes, setProgrammes] = useState<CatalogProgramme[]>([]);
  const [faculties, setFaculties] = useState<Named[]>([]);
  const [campus, setCampus] = useState<Campus>("central");
  const [faculty, setFaculty] = useState(""); const [programme, setProgramme] = useState("");
  const [year, setYear] = useState(""); const [term, setTerm] = useState("1");
  const [trackId,setTrackId]=useState('');
  const [entryYears, setEntryYears] = useState<EntryYearChoices | null>(null);
  const [curriculum, setCurriculum] = useState<CurriculumView | null>(null);
  const [error, setError] = useState(false); const [busy, setBusy] = useState(false); const [saved, setSaved] = useState(false);
  const [savedCampusChanged, setSavedCampusChanged] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    Promise.all([getJSON<Profile>("/api/profile"), getJSON<CatalogProgramme[]>("/api/catalog/programs"), getJSON<Named[]>("/api/catalog/faculties"), getJSON<CurriculumView | null>("/api/curriculum"), fetchEntryYearChoices()]).then(([p, ps, fs, c, years]) => {
      if (!active) return;
      setProfile(p); setProgrammes(ps); setFaculties(fs); setCurriculum(c); setEntryYears(years);
      setCampus(p.campus ?? ps.find(x => x.id === p.program_id)?.campus ?? "central");
      setFaculty(p.faculty_id ?? ""); setProgramme(p.program_id ?? "");
      setYear(p.entry_year ? String(entryYearBE(p.entry_year) ?? p.entry_year) : ""); setTerm(p.entry_term ?? "1");
      setTrackId(p.curriculum_track??'');
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [retry]);
  const refreshCurriculum = async () => { const updated=await getJSON<CurriculumView | null>("/api/curriculum"); setCurriculum(updated); if(updated?.programme.id===programme)setTrackId(updated.trackId??''); await onSaved?.(); };
  const selected = programmeForYear(programmes.find(p => p.id === programme),entryYearBE(year),term);
  const yearOK = entryYearAllowed(year, entryYears, profile?.entry_year);
  const cohortSupported = programmeYearSupported(selected, year, term);
  const needsTrack=programmeTrackRequired(selected,year,term), trackOK=programmeTrackValid(selected,year,trackId,term);
  const savedYear = profile?.entry_year ? entryYearBE(profile.entry_year) : null;
  const yearOptions = [...new Set([...(entryYears?.years ?? []), ...(savedYear ? [savedYear] : [])])].sort((a, b) => b - a);
  const inCampus = programmes.filter(p => (p.campus ?? "central") === campus);
  const availableFaculty = new Set(inCampus.map(p => p.faculty_id));
  const name = (n: Named) => lang === "en" && n.name_en ? n.name_en : n.name_th;
  const savedCampus: Campus = profile?.campus ?? programmes.find(x => x.id === profile?.program_id)?.campus ?? "central";
  const savedProgramme = programmeForYear(programmes.find(p => p.id === profile?.program_id), profile?.entry_year ? entryYearBE(profile.entry_year) : null, profile?.entry_term ?? "1");
  const savedProgrammeName = savedProgramme
    ? (lang === "en" && savedProgramme.name_en ? savedProgramme.name_en : savedProgramme.name_th)
    : (lang === "en" && profile?.program_name_en ? profile.program_name_en : profile?.program_name) ?? "";
  const savedSummary = profile?.program_id
    ? formatSavedProgrammeSummary({
        campus: savedCampus,
        programName: savedProgrammeName,
        entryYear: profile.entry_year,
        entryTerm: profile.entry_term,
      }, lang)
    : "";
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy || !programme || !faculty || !yearOK || !trackOK) return;
    const campusDidChange = savedCampus !== campus;
    setBusy(true); setError(false); setSaved(false); setSavedCampusChanged(false);
    try {
      await putJSON("/api/profile", { university_id: "ru", faculty_id: faculty, program_id: programme, campus, entry_year: year, entry_term: term, curriculum_track:cohortSupported?trackId||null:null });
      setProfile(p => ({
        ...p,
        program_id: programme,
        faculty_id: faculty,
        campus,
        entry_year: year,
        entry_term: term,
        curriculum_track: cohortSupported ? trackId || null : null,
        program_name: selected?.name_th ?? p?.program_name ?? null,
        program_name_en: selected?.name_en ?? p?.program_name_en ?? null,
      }));
      await refreshCurriculum(); setSaved(true); setSavedCampusChanged(campusDidChange);
    } catch { setError(true); } finally { setBusy(false); }
  }
  if (profile?.university_id && profile.university_id !== "ru") return null;
  if (!profile) return error ? <Card><p className="text-sm" role="alert">{lang === "th" ? "โหลดข้อมูลหลักสูตรไม่สำเร็จ" : "Could not load programme details."}</p><button onClick={() => setRetry(n => n + 1)} className="min-h-11 text-sm" style={{ color: "var(--accent-text)" }}>{lang === "th" ? "ลองอีกครั้ง" : "Try again"}</button></Card> : null;
  return <div className="space-y-4">
    <Card>
      <details open={showCurriculum&&needsTrack&&!profile.curriculum_track?true:undefined}>
        <summary className="cursor-pointer min-h-11 font-semibold" style={{ color: "var(--text-primary)" }}>
          {lang === "th" ? "ข้อมูลหลักสูตรและปีที่เข้าศึกษา" : "Programme and entry year"}
          {savedSummary && (
            <span data-saved-programme-summary className="block text-xs font-normal mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {savedSummary}
            </span>
          )}
        </summary>
        <form onSubmit={submit} className="space-y-3 mt-2">
          <CampusField value={campus} disabled={busy} onChange={value => { setCampus(value); setFaculty(""); setProgramme(""); setTrackId(''); setSaved(false); setSavedCampusChanged(false); }} />
          <label className="block text-sm"><span className="block mb-1" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "คณะ" : "Faculty"}</span><select value={faculty} required disabled={busy} onChange={e => { setFaculty(e.target.value); setProgramme(""); setTrackId(''); setSaved(false); setSavedCampusChanged(false); }} className={fieldClass} style={fieldStyle}><option value="">{lang === "th" ? "เลือกคณะ" : "Choose a faculty"}</option>{faculties.filter(f => availableFaculty.has(f.id)).map(f => <option key={f.id} value={f.id}>{name(f)}</option>)}</select></label>
          <label className="block text-sm"><span className="block mb-1" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "หลักสูตร" : "Programme"}</span><select value={programme} required disabled={busy || !faculty} onChange={e => { setProgramme(e.target.value); setTrackId(''); setSaved(false); setSavedCampusChanged(false); }} className={fieldClass} style={fieldStyle}><option value="">{lang === "th" ? "เลือกหลักสูตร" : "Choose a programme"}</option>{inCampus.filter(p => p.faculty_id === faculty).map(p => <option key={p.id} value={p.id}>{programmeOptionLabel(p, lang, year, term)}</option>)}</select></label>
          {faculty && <MultiTrackFacultyHint programs={inCampus.filter(p => p.faculty_id === faculty)} />}
          {needsTrack && <ProgrammeTrackField tracks={selected!.tracks!} value={trackId} disabled={busy} onChange={value=>{setTrackId(value);setSaved(false);setSavedCampusChanged(false);}} />}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm"><span className="block mb-1" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "ปีที่เข้า (พ.ศ.)" : "Entry year (B.E.)"}</span><select value={year} disabled={busy} required onChange={e => { setYear(e.target.value); setSaved(false); setSavedCampusChanged(false); }} className={fieldClass} style={fieldStyle}><option value="">{lang === "th" ? "เลือกปีที่เข้าจริง" : "Choose your actual year"}</option>{yearOptions.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
            <label className="block text-sm"><span className="block mb-1" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "ภาคที่เข้า" : "Entry term"}</span><select value={term} disabled={busy} onChange={e => { setTerm(e.target.value); setSaved(false); setSavedCampusChanged(false); }} className={fieldClass} style={fieldStyle}><option value="1">{lang === "th" ? "ภาค 1" : "Term 1"}</option><option value="2">{lang === "th" ? "ภาค 2" : "Term 2"}</option><option value="S">{lang === "th" ? "ฤดูร้อน" : "Summer"}</option></select></label>
          </div>
          {yearOK && !cohortSupported && <p role="status" className="text-sm" style={{ color: "var(--text-secondary)" }}>{lang === "th" ? "บันทึกปีและภาคที่เข้าศึกษาจริง รวมถึงประวัติวิชาที่ผ่านได้ แผนเรียนสำหรับปีและภาคที่คุณเข้าจะยังไม่แสดงจนกว่าจะตรวจสอบข้อกำหนดครบ" : "You can save your actual admission year and term, and your passed-course history. A degree plan will become available once the requirements for that admission period are verified."}</p>}
          <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{lang === "th" ? "วิชาที่ผ่านและโน้ตของคุณยังอยู่ ระบบจะแสดงความคืบหน้าตามหลักสูตรเมื่อมีข้อกำหนดที่ตรวจสอบตรงกับปีที่เข้า" : "Your passed courses and notes stay saved. Degree progress is shown when verified rules cover your entry year."}</p>
          <button type="submit" disabled={busy || !programme || !yearOK || !trackOK} className="rounded-xl px-4 min-h-11 text-sm font-semibold disabled:opacity-50" style={{ backgroundColor: "var(--accent)", color: "#fff" }}>{busy ? (lang === "th" ? "กำลังบันทึก…" : "Saving…") : (lang === "th" ? "บันทึกข้อมูลหลักสูตร" : "Save programme")}</button>
          {(error || saved) && <p role={error ? "alert" : "status"} className="text-sm" style={{ color: error ? "var(--danger)" : "var(--success)" }}>{error ? (lang === "th" ? "บันทึกไม่สำเร็จ ตรวจสอบข้อมูลแล้วลองอีกครั้ง" : "Could not save. Check the details and try again.") : (lang === "th" ? "บันทึกแล้ว" : "Saved")}</p>}
          {saved && savedCampusChanged && (
            <p data-campus-studyplan-hint role="status" className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {t("profile.campusStudyPlanHint")}
            </p>
          )}
        </form>
      </details>
    </Card>
    {showCurriculum && curriculum && <CurriculumControls view={curriculum} onChanged={refreshCurriculum} progress showTrack={false} />}
  </div>;
}
