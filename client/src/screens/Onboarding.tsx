import { useEffect, useState } from "react";
import { useT } from "../i18n.tsx";
import { getJSON, putJSON } from "../api.ts";
import Icon from "../components/Icon.tsx";
import { listUniversities } from "../data/universityList.ts";
import { useUniversity } from "../components/UniversityPicker.tsx";
import { PolicyLink } from "../components/LegalDoc.tsx";
import { CampusField, programmeYearSupported, type Campus, type CatalogProgramme } from "../components/CurriculumControls.tsx";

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
  const [entryYear, setEntryYear] = useState("");
  const [entryTerm, setEntryTerm] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const selectedProgramme = programs.find(p => p.id === programId);
  const yearOK = programmeYearSupported(selectedProgramme, entryYear);

  useEffect(() => {
    let active = true;
    setError(false); setFaculties([]);
    getJSON<Faculty[]>(`/api/catalog/faculties?campus=${campus}`).then((f) => {
      if (!active) return;
      setFaculties(f);
      if (f.length === 1) setFacultyId(f[0].id);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [campus, retry]);

  useEffect(() => {
    if (!facultyId) {
      setPrograms([]);
      setProgramId("");
      return;
    }
    let active = true;
    setPrograms([]); setProgramId("");
    getJSON<Program[]>(`/api/catalog/programs?faculty_id=${encodeURIComponent(facultyId)}&campus=${campus}`).then((p) => {
      if (!active) return;
      setPrograms(p);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [facultyId, campus, retry]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!universityId || (hasCatalog && (!facultyId || !programId || !yearOK))) return;
    setBusy(true); setError(false);
    try {
      await putJSON("/api/profile", {
      university_id: universityId,
      faculty_id: hasCatalog ? facultyId : undefined,
      program_id: hasCatalog ? programId : undefined,
      campus: hasCatalog ? campus : undefined,
      entry_year: entryYear || undefined,
      entry_term: entryTerm,
      });
      rememberUni(universityId);
      onDone();
    } catch { setError(true); }
    finally { setBusy(false); }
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

        <form onSubmit={submit} className="space-y-5">
          {/* University */}
          <div>
            <label htmlFor="ob-university" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              {t("onboard.university")}
            </label>
            <select id="ob-university"
              value={universityId}
              onChange={(e) => setUniversityId(e.target.value)}
              required
              className="w-full rounded-xl border px-4 py-3 text-sm appearance-none min-h-11"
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
          <CampusField value={campus} disabled={busy} onChange={value => { setCampus(value); setFacultyId(""); setProgramId(""); setPrograms([]); }} />
          {/* Faculty */}
          <div>
            <label htmlFor="ob-faculty" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              {t("onboard.faculty")}
            </label>
            <select id="ob-faculty"
              value={facultyId}
              onChange={(e) => setFacultyId(e.target.value)}
              required
              className="w-full rounded-xl border px-4 py-3 text-sm appearance-none min-h-11"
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
              onChange={(e) => setProgramId(e.target.value)}
              required
              disabled={!facultyId}
              className="w-full rounded-xl border px-4 py-3 text-sm appearance-none disabled:opacity-40 min-h-11"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-light)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">{t("onboard.select_program")}</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {name(p)} ({p.degree}, {p.total_credits} {lang === "th" ? "หน่วยกิต" : "credits"})
                </option>
              ))}
            </select>
          </div>

          </>)}

          {/* Entry year + term */}
          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="ob-year" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                {t("onboard.entry_year")}
              </label>
              <input id="ob-year"
                type="text"
                value={entryYear}
                onChange={(e) => setEntryYear(e.target.value)}
                placeholder={lang === "th" ? "เช่น 2569" : "e.g. 2569"}
                inputMode="numeric"
                maxLength={4}
                required={hasCatalog && !!selectedProgramme?.entry_from}
                className="w-full rounded-xl border px-4 py-3 text-sm min-h-11"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-light)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
            <div className="w-28">
              <label htmlFor="ob-term" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                {t("onboard.entry_term")}
              </label>
              <select id="ob-term"
                value={entryTerm}
                onChange={(e) => setEntryTerm(e.target.value)}
                className="w-full rounded-xl border px-4 py-3 text-sm appearance-none min-h-11"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-light)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="1">{lang === "th" ? "เทอม 1" : "Sem 1"}</option>
                <option value="2">{lang === "th" ? "เทอม 2" : "Sem 2"}</option>
                <option value="S">{lang === "th" ? "ซัมเมอร์" : "Summer"}</option>
              </select>
            </div>
          </div>

          {hasCatalog && !yearOK && <p role="status" className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {lang === "th" ? `ข้อมูลหลักสูตรนี้รองรับผู้เข้าศึกษาปี ${selectedProgramme?.entry_from}${selectedProgramme?.entry_to ? `–${selectedProgramme.entry_to}` : " เป็นต้นไป"} กรุณาระบุปีที่เข้าศึกษาจริง` : `This curriculum covers entry years ${selectedProgramme?.entry_from}${selectedProgramme?.entry_to ? `–${selectedProgramme.entry_to}` : " onward"}. Enter your actual entry year.`}
          </p>}
          {error && <div role="alert" className="text-sm" style={{ color: "var(--danger)" }}>
            <p>{lang === "th" ? "โหลดหรือบันทึกข้อมูลไม่สำเร็จ ลองอีกครั้ง" : "Could not load or save your details. Please try again."}</p>
            <button type="button" onClick={() => setRetry(n => n + 1)} className="min-h-11 underline">{lang === "th" ? "โหลดตัวเลือกอีกครั้ง" : "Reload options"}</button>
          </div>}

          <button
            type="submit"
            disabled={busy || !universityId || (hasCatalog && (!facultyId || !programId || !yearOK))}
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
    </div>
  );
}
