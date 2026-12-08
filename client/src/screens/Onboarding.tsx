import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n.tsx";
import { getJSON, putJSON } from "../api.ts";
import Icon from "../components/Icon.tsx";
import { listUniversities } from "../data/universityList.ts";
import { useUniversity } from "../components/UniversityPicker.tsx";
import { PolicyLink } from "../components/LegalDoc.tsx";
import { InfoTip } from "../components/ui.tsx";
import { CampusField, MultiTrackFacultyHint, ProgrammeTrackField, programmeTracksSummary, programmeTrackRequired, programmeTrackValid, entryYearBE, entryYearAllowed, fetchEntryYearChoices, programmeYearSupported, type Campus, type CatalogProgramme, type EntryYearChoices } from "../components/CurriculumControls.tsx";
import PassedPicker from "../components/PassedPicker.tsx";
import type { HistorySummary } from "../components/PastCoursesCard.tsx";
import { programmeForYear } from "../trackSelection.ts";
import { shouldOfferPastCourses } from "../entryHistoryFlow.ts";

// Only this university has a course catalogue (faculties, programs, schedules).
const CATALOG_UNIVERSITY = "ru";

type Faculty = { id: string; code: string; name_th: string; name_en: string | null };
type Program = CatalogProgramme;

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const { t, lang } = useT();
  const [loginUni, rememberUni] = useUniversity();
  const [universityId, setUniversityId] = useState(loginUni?.id ?? "");
  const hasCatalog = universityId === CATALOG_UNIVERSITY;
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [facultyId, setFacultyId] = useState("");
  const [campus, setCampus] = useState<Campus>("central");
  const [programId, setProgramId] = useState("");
  const [trackId,setTrackId]=useState('');
  const [entryYear, setEntryYear] = useState("");
  const [entryTerm, setEntryTerm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [yearChoices, setYearChoices] = useState<EntryYearChoices | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [pickingHistory, setPickingHistory] = useState(false);
  const [historyCount, setHistoryCount] = useState(0);
  const [existingYear, setExistingYear] = useState("");
  const restoredProgram = useRef<string | null>(null);
  const profileLoaded = useRef(false);
  const selectedProgramme = programmeForYear(programs.find(p => p.id === programId),entryYearBE(entryYear),entryTerm);
  const yearOK = !hasCatalog || entryYearAllowed(entryYear, yearChoices, existingYear);
  const curriculumReady = programmeYearSupported(selectedProgramme, entryYear, entryTerm);
  const needsTrack=hasCatalog&&programmeTrackRequired(selectedProgramme,entryYear,entryTerm);
  const trackOK=programmeTrackValid(selectedProgramme,entryYear,trackId,entryTerm);
  const termOK = entryTerm === "1" || entryTerm === "2" || entryTerm === "S";
  const offerPastHistory = hasCatalog && shouldOfferPastCourses(entryYear, entryTerm, yearChoices?.currentTerm, historyCount);
  const canContinue = !loadingProfile && !profileError && !!universityId && (!hasCatalog || (!!facultyId && !!selectedProgramme && yearOK && termOK && trackOK));

  useEffect(() => {
    let active = true;
    setLoadingProfile(true);
    setProfileError(false);
    Promise.all([fetchEntryYearChoices(), getJSON<{ university_id?: string; faculty_id?: string; program_id?: string; campus?: Campus; entry_year?: string; entry_term?: string; curriculum_track?: string | null }>("/api/profile")])
      .then(([choices, profile]) => {
        if (!active) return;
        setYearChoices(choices);
        if (profileLoaded.current) return;
        profileLoaded.current = true;
        if (profile.university_id) setUniversityId(profile.university_id);
        if (profile.campus) setCampus(profile.campus);
        if (profile.faculty_id) setFacultyId(profile.faculty_id);
        restoredProgram.current = profile.program_id ?? null;
        setTrackId(profile.curriculum_track??'');
        const savedYear = profile.entry_year ? String(entryYearBE(profile.entry_year) ?? profile.entry_year) : "";
        setEntryYear(savedYear); setExistingYear(savedYear);
        if (savedYear && profile.entry_term) setEntryTerm(profile.entry_term);
      }).catch(() => { if (active) setProfileError(true); })
      .finally(() => { if (active) setLoadingProfile(false); });
    return () => { active = false; };
  }, [retry]);

  useEffect(() => {
    if (!hasCatalog || loadingProfile) return;
    let active = true;
    getJSON<HistorySummary>("/api/trail/history/summary").then(summary => { if (active) setHistoryCount(summary.count); }).catch(() => {});
    return () => { active = false; };
  }, [hasCatalog, loadingProfile, pickingHistory]);

  useEffect(() => {
    if (loadingProfile) return;
    let active = true;
    setError(false); setFaculties([]);
    getJSON<Faculty[]>(`/api/catalog/faculties?campus=${campus}`).then((f) => {
      if (!active) return;
      setFaculties(f);
      if (f.length === 1) setFacultyId(f[0].id);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [campus, retry, loadingProfile]);

  useEffect(() => {
    if (loadingProfile) return;
    if (!facultyId) {
      setPrograms([]);
      setProgramId("");
      return;
    }
    let active = true;
    setPrograms([]);
    getJSON<Program[]>(`/api/catalog/programs?faculty_id=${encodeURIComponent(facultyId)}&campus=${campus}`).then((p) => {
      if (!active) return;
      setPrograms(p);
      if (restoredProgram.current && p.some(program => program.id === restoredProgram.current)) {
        setProgramId(restoredProgram.current); restoredProgram.current = null;
      } else setProgramId(previous => p.some(program => program.id === previous) ? previous : p.length === 1 ? p[0].id : "");
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [facultyId, campus, retry, loadingProfile]);

  async function saveProfile(finish: boolean) {
    if (!canContinue || busy || (!finish && !offerPastHistory)) return;
    setBusy(true); setError(false);
    try {
      await putJSON("/api/profile", {
      university_id: universityId,
      faculty_id: hasCatalog ? facultyId : undefined,
      program_id: hasCatalog ? programId : undefined,
      curriculum_track: hasCatalog && curriculumReady ? trackId||null : null,
      campus: hasCatalog ? campus : undefined,
      entry_year: entryYear || undefined,
      entry_term: entryTerm || undefined,
      finish_onboarding: finish,
      });
      rememberUni(universityId);
      if (finish) onDone();
      else setPickingHistory(true);
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await saveProfile(true);
  }

  // The university already chosen on the login page comes first; then the one
  // whose curriculum the app has (Ramkhamhaeng), so it is at the top for everyone else.
  const universities = listUniversities(lang, loginUni?.id ?? null, "", undefined, [CATALOG_UNIVERSITY]);
  const name = (f: Faculty | Program) => (lang === "en" && f.name_en ? f.name_en : f.name_th);

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-6" style={{ backgroundColor: "var(--bg-base)" }}>
      <div className="w-full max-w-sm animate-slide-up">
        <div className="text-center mb-8">
          <div className="inline-block mb-3" style={{ color: "var(--accent-text)" }}>
            <Icon name="graduationCap" size={48} />
          </div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
            {t("onboard.title")}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {t("onboard.subtitle")}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-5" aria-busy={busy || loadingProfile}>
          {/* University */}
          <div>
            <label htmlFor="ob-university" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              {t("onboard.university")}
            </label>
            <select id="ob-university"
              value={universityId}
              onChange={(e) => setUniversityId(e.target.value)}
              required
              disabled={busy || loadingProfile}
              className="w-full rounded-xl border px-4 py-3 text-sm min-h-11"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-light)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">{t("onboard.select_university")}</option>
              {universities.map((u) => (
                <option key={u.id} value={u.id}>{lang === "th" ? u.nameTh : u.nameEn}</option>
              ))}
            </select>
            {universityId && !hasCatalog && (
              <p className="text-sm mt-2 rounded-xl px-3 py-2" style={{ backgroundColor: "var(--bg-surface)", color: "var(--text-secondary)" }}>
                {t("onboard.no_catalog")}
              </p>
            )}
          </div>

          {hasCatalog && (<>
          <CampusField value={campus} disabled={busy || loadingProfile} onChange={value => { restoredProgram.current = null; setCampus(value); setFacultyId(""); setProgramId(""); setTrackId(''); setPrograms([]); }} />
          {/* Faculty */}
          <div>
            <label htmlFor="ob-faculty" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              {t("onboard.faculty")}
            </label>
            <select id="ob-faculty"
              value={facultyId}
              onChange={(e) => { restoredProgram.current = null; setProgramId(""); setTrackId(''); setFacultyId(e.target.value); }}
              required
              disabled={busy || loadingProfile}
              className="w-full rounded-xl border px-4 py-3 text-sm min-h-11"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-light)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">{t("onboard.select_faculty")}</option>
              {faculties.map((f) => (
                <option key={f.id} value={f.id}>{name(f)}</option>
              ))}
            </select>
          </div>

          {/* Program */}
          <div>
            <label htmlFor="ob-program" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              {t("onboard.program")}
            </label>
            <select id="ob-program"
              value={programId}
              onChange={(e) => {setProgramId(e.target.value);setTrackId('');}}
              required
              disabled={!facultyId || busy || loadingProfile}
              className="w-full rounded-xl border px-4 py-3 text-sm disabled:opacity-40 min-h-11"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-light)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">{t("onboard.select_program")}</option>
              {programs.map((p) => {
                const trs = programmeTracksSummary(p, lang);
                return (
                  <option key={p.id} value={p.id}>
                    {name(p)}{trs ? ` — ${trs}` : ""} ({p.degree}{entryYear && (programmeYearSupported(p, entryYear, entryTerm) || p.verification_pending) ? `, ${programmeForYear(p,entryYearBE(entryYear),entryTerm)?.total_credits ?? p.total_credits} ${lang === "th" ? "หน่วยกิต" : "credits"}` : ""})
                  </option>
                );
              })}
            </select>
            {facultyId && <MultiTrackFacultyHint programs={programs} />}
          </div>

          {needsTrack && <ProgrammeTrackField id="ob-track" tracks={selectedProgramme!.tracks!} value={trackId} onChange={setTrackId} disabled={busy || loadingProfile} />}
          </>)}

          {/* Entry year + term */}
          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="ob-year" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                {t("onboard.entry_year")}
              </label>
              {hasCatalog ? <select id="ob-year" value={entryYear} onChange={e => setEntryYear(e.target.value)} required disabled={busy || loadingProfile || !yearChoices}
                className="w-full rounded-xl border px-4 py-3 text-sm min-h-11"
                style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", color: "var(--text-primary)" }}>
                <option value="">{lang === "th" ? "เลือกปีที่เข้าเรียน" : "Choose entry year"}</option>
                {existingYear && yearChoices && !yearChoices.years.includes(Number(existingYear)) && <option value={existingYear}>{existingYear}</option>}
                {yearChoices?.years.map(year => <option key={year} value={year}>{year} ({year - 543})</option>)}
              </select> : <input id="ob-year"
                type="text"
                value={entryYear}
                onChange={(e) => setEntryYear(e.target.value)}
                placeholder={lang === "th" ? "เช่น 2569" : "e.g. 2569"}
                inputMode="numeric"
                maxLength={4}
                disabled={busy || loadingProfile}
                className="w-full rounded-xl border px-4 py-3 text-sm min-h-11"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-light)",
                  color: "var(--text-primary)",
                }}
              />}
            </div>
            <div className="w-28">
              <label htmlFor="ob-term" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                {t("onboard.entry_term")}
              </label>
              <select id="ob-term"
                value={entryTerm}
                onChange={(e) => setEntryTerm(e.target.value)}
                required={hasCatalog}
                disabled={busy || loadingProfile}
                className="w-full rounded-xl border px-4 py-3 text-sm min-h-11"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-light)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">{lang === "th" ? "เลือกภาคที่เข้า" : "Choose term"}</option>
                <option value="1">{lang === "th" ? "เทอม 1" : "Sem 1"}</option>
                <option value="2">{lang === "th" ? "เทอม 2" : "Sem 2"}</option>
                <option value="S">{lang === "th" ? "ซัมเมอร์" : "Summer"}</option>
              </select>
            </div>
          </div>

          {hasCatalog && yearOK && termOK && !curriculumReady && <p role="status" className="text-sm rounded-xl p-3" style={{ backgroundColor: "var(--bg-surface)", color: "var(--text-secondary)" }}>
            {lang === "th" ? "สร้างบัญชีและบันทึกวิชาที่ผ่านแล้วได้ ข้อกำหนดหลักสูตรสำหรับปีที่คุณเข้าเรียนยังอยู่ระหว่างตรวจสอบ จึงยังไม่แสดงแผนจบการศึกษาอัตโนมัติ" : "You can continue and save your passed courses. Graduation planning for your entry year will become available once its curriculum requirements are verified."}
          </p>}
          {offerPastHistory && <div className="rounded-2xl border p-4" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{lang === "th" ? "เคยผ่านวิชามาแล้ว?" : "Already earned some credits?"}</h2>
              <InfoTip label={t("passed.infoAria")}>{t("passed.infoBody")}</InfoTip>
            </div>
            <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
              {historyCount > 0
                ? lang === "th" ? `บันทึกแล้ว ${historyCount} วิชา เพิ่มหรือแก้ไขได้ทุกเมื่อ` : `${historyCount} ${historyCount === 1 ? "course" : "courses"} saved. You can add or edit them anytime.`
                : t("onboard.historyHint", { trail: t("nav.trail") })}
            </p>
            <button type="button" onClick={() => saveProfile(false)} disabled={!canContinue || busy} className="w-full mt-3 rounded-xl border px-3 min-h-11 text-sm font-semibold disabled:opacity-40" style={{ borderColor: "var(--border)", color: "var(--accent-text)" }}>
              {historyCount > 0 ? lang === "th" ? "เพิ่มหรือแก้ไขวิชาที่ผ่านแล้ว" : "Add or edit past courses" : lang === "th" ? "เพิ่มวิชาที่ผ่านแล้ว" : "Add past courses"}
            </button>
            {!canContinue && !loadingProfile && !profileError && (
              needsTrack && !trackOK ? (
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById("ob-track");
                    el?.scrollIntoView({ behavior: "smooth", block: "center" });
                    el?.focus();
                  }}
                  className="w-full text-xs mt-1.5 text-center underline underline-offset-2 min-h-8"
                  style={{ color: "var(--accent-text)" }}
                >
                  {t("onboard.needTrack")}
                </button>
              ) : (
                <p className="text-xs mt-1.5 text-center" style={{ color: "var(--text-tertiary)" }}>
                  {t(!facultyId ? "onboard.needFaculty" : !selectedProgramme ? "onboard.needProgram" : "onboard.needYearTerm")}
                </p>
              )
            )}
          </div>}
          {(error || profileError) && <div role="alert" className="text-sm" style={{ color: "var(--danger)" }}>
            <p>{lang === "th" ? "โหลดหรือบันทึกข้อมูลไม่สำเร็จ ลองอีกครั้ง" : "Could not load or save your details. Please try again."}</p>
            <button type="button" onClick={() => setRetry(n => n + 1)} className="min-h-11 underline">{lang === "th" ? "โหลดตัวเลือกอีกครั้ง" : "Reload options"}</button>
          </div>}

          <button
            type="submit"
            disabled={busy || !canContinue}
            className="w-full font-semibold rounded-xl py-3 transition-all active:scale-[0.98] disabled:opacity-40 min-h-11"
            style={{
              backgroundColor: "var(--accent)",
              color: "#fff",
            }}
          >
            {t("onboard.start")}
          </button>
        </form>
        {/* The privacy policy, in a sheet (owner 2026-12-02, decision 4(h)). */}
        <p className="text-center mt-6">
          <PolicyLink doc="privacy" className="inline-flex items-center min-h-11 px-3 text-sm underline underline-offset-2" style={{ color: "var(--text-secondary)" }}>
            {t("legal.privacy")}
          </PolicyLink>
        </p>
      </div>
      {pickingHistory && <PassedPicker onClose={() => setPickingHistory(false)} onSaved={setHistoryCount} />}
    </div>
  );
}
