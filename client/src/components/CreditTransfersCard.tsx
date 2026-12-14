import { useEffect, useState } from "react";
import { deleteJSON, getJSON, postJSON, type CreditExemptionRecord, type CreditTransfersData, type IisTransferPreviewData, type IisTransferVerdict } from "../api.ts";
import { useT } from "../i18n.tsx";
import { Card, InfoTip } from "./ui.tsx";
import Icon from "./Icon.tsx";
import { curriculumCategory } from "./CurriculumControls.tsx";

const CATEGORIES: CreditExemptionRecord["category"][] = [
  "GE", "CORE", "PROFESSIONAL", "MAJOR_REQ", "MAJOR_ELEC", "MINOR", "FACULTY_ELEC", "FREE",
];
const fieldStyle = { backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-primary)" };

function verdictStyle(verdict: IisTransferVerdict, lang: "th" | "en") {
  switch (verdict) {
    case "ge_exact":
      return { bg: "var(--success-bg)", color: "var(--success)", label: lang === "th" ? "เทียบ GE ของ IIS ได้ตรงรหัส" : "Matches IIS GE directly" };
    case "free_eligible":
      return { bg: "rgba(245, 158, 11, 0.14)", color: "var(--amber-text, #b45309)", label: lang === "th" ? "เข้าเลือกเสรีเท่านั้น (ไม่เกิน 6 นก.)" : "Free Elective only (6 cr. max)" };
    case "iis_exact":
      return { bg: "var(--bg-accent)", color: "var(--accent-text)", label: lang === "th" ? "วิชาในหลักสูตร IIS โดยตรง" : "Direct IIS programme course" };
    case "major_unverified":
      return { bg: "var(--danger-bg)", color: "var(--danger)", label: lang === "th" ? "ไม่ตรงรหัส IIS · สอบถาม IIS ก่อนลง" : "No IIS match · confirm with IIS first" };
    default:
      return { bg: "var(--bg-surface)", color: "var(--text-tertiary)", label: lang === "th" ? "ไม่พบรหัสวิชา" : "Course not found" };
  }
}

/** Pre-degree -> IIS-RU transferability checker so students know which MR30 courses match IIS before enrolling. */
function IisTransferChecker({ lang, refreshKey }: { lang: "th" | "en"; refreshKey: number }) {
  const [programId, setProgramId] = useState<string>("");
  const [codesInput, setCodesInput] = useState("");
  const [preview, setPreview] = useState<IisTransferPreviewData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams();
      if (programId) params.set("program_id", programId);
      if (codesInput.trim()) params.set("codes", codesInput.trim());
      getJSON<IisTransferPreviewData>(`/api/credit-transfers/iis-preview?${params.toString()}`)
        .then((res) => {
          if (!active) return;
          setPreview(res);
          if (!programId && res.selectedProgramId) setProgramId(res.selectedProgramId);
        })
        .catch(() => {})
        .finally(() => { if (active) setLoading(false); });
    }, 150);
    return () => { active = false; clearTimeout(timer); };
  }, [programId, codesInput, refreshKey]);

  return (
    <div className="rounded-xl border p-3 space-y-2.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-base)" }}>
      <div className="space-y-1">
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          {lang === "th" ? "เช็กวิชาพรีดีกรี → เทียบโอนเข้าภาคอินเตอร์ (IIS-RU)" : "Pre-degree → IIS-RU International transfer check"}
        </h3>
        <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
          {lang === "th"
            ? "เลือกหลักสูตร IIS เป้าหมาย แล้วพิมพ์รหัสวิชาพรีดีกรีที่สนใจ (หรือดูจากวิชาที่คุณผ่าน/เลือกไว้) เพื่อดูว่าวิชาใดตรงกับหมวดศึกษาทั่วไปของ IIS หรือเข้าเลือกเสรีได้"
            : "Pick your target IIS programme and enter Pre-degree course codes (or review your passed/selected courses) to see which match IIS General Education or Free Electives."}
        </p>
      </div>

      {preview && preview.programs.length > 0 && (
        <>
          <select
            aria-label={lang === "th" ? "เลือกหลักสูตร IIS เป้าหมาย" : "Select target IIS programme"}
            value={programId || preview.selectedProgramId || ""}
            onChange={(e) => setProgramId(e.target.value)}
            className="w-full rounded-lg border px-2 text-xs min-h-9"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-primary)" }}
          >
            {preview.programs.map((p) => (
              <option key={p.id} value={p.id}>
                {lang === "en" ? `${p.name_en} (${p.total_credits} cr.)` : `${p.name_th} (${p.total_credits} นก.)`}
              </option>
            ))}
          </select>

          <div className="space-y-1">
            <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
              {lang === "th"
                ? `วิชาศึกษาทั่วไป (GE) ของหลักสูตรนี้ที่เก็บจาก ม.ร.30 พรีดีกรีได้ตรงรหัส (${preview.geCredits} นก. + เลือกเสรี ${preview.freeCredits} นก.):`
                : `Matching RAM* GE courses you can take in regular MR30 (${preview.geCredits} cr. + ${preview.freeCredits} cr. Free Electives):`}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {preview.geCourses.map((c) => (
                <span key={c.code} title={lang === "en" && c.name_en ? c.name_en : c.name_th}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium"
                  style={{
                    borderColor: c.status === "passed" ? "var(--success)" : "var(--border)",
                    backgroundColor: c.status === "passed" ? "var(--success-bg)" : "var(--bg-surface)",
                    color: c.status === "passed" ? "var(--success)" : "var(--text-primary)",
                  }}>
                  {c.code}
                  {c.status === "passed" ? " ✓" : c.status === "current" ? " •" : ""}
                </span>
              ))}
            </div>
          </div>

          <input
            value={codesInput}
            onChange={(e) => setCodesInput(e.target.value)}
            placeholder={lang === "th" ? "พิมพ์รหัสวิชาเพื่อเช็กเพิ่ม (เช่น RAM1101, RAM1211, LAW1101)" : "Check course codes (e.g. RAM1101, RAM1211, LAW1101)"}
            className="w-full rounded-lg border px-2.5 text-xs min-h-9 uppercase"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-primary)" }}
          />

          {loading && <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{lang === "th" ? "กำลังตรวจสอบ..." : "Checking..."}</p>}

          {preview.results.length > 0 && (
            <ul className="space-y-1.5 max-h-52 overflow-y-auto">
              {preview.results.map((r) => {
                const badge = verdictStyle(r.verdict, lang);
                return (
                  <li key={r.code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                    style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-surface)" }}>
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold" style={{ color: "var(--text-primary)" }}>{r.code}</span>
                      {(r.name_th || r.name_en) && (
                        <span className="ml-1.5" style={{ color: "var(--text-secondary)" }}>
                          {lang === "en" && r.name_en ? r.name_en : r.name_th}
                          {r.credits ? ` (${r.credits})` : ""}
                        </span>
                      )}
                      {r.userStatus && (
                        <span className="ml-1.5 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                          · {r.userStatus === "passed" ? (lang === "th" ? "ผ่านแล้ว" : "Passed") : (lang === "th" ? "เลือกเทอมนี้" : "Current term")}
                        </span>
                      )}
                    </div>
                    <span className="rounded px-2 py-0.5 text-[11px] font-medium shrink-0" style={{ backgroundColor: badge.bg, color: badge.color }}>
                      {badge.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-tertiary)" }}>
            {lang === "th"
              ? "หมายเหตุ: การเทียบโอนจากพรีดีกรี ม.รามฯ ใช้เกรดจริงตามที่สอบได้ (IIS มีค่าธรรมเนียมบริการเทียบโอน 2,000 บาท) วิชาเฉพาะของภาคภาษาไทยอาจไม่ตรงรหัสวิชาภาษาอังกฤษของ IIS ผลเทียบโอนจริงขึ้นอยู่กับการอนุมัติของสถาบันการศึกษานานาชาติ (iis.ru.ac.th · 02-310-8000 ต่อ 5402–5404)"
              : "Note: RU Pre-degree transfers carry earned grades (IIS charges a 2,000 THB Credit Transfer Service Fee). Thai-programme major courses may not match IIS English-medium codes; final equivalency is subject to IIS-RU approval (iis.ru.ac.th · +66 2-310-8000 ext. 5402–5404)."}
          </p>
        </>
      )}
    </div>
  );
}

/** Dedicated credit-transfer and category-level exemption panel (การเทียบโอนและยกเว้นหมวดวิชา). */
export default function CreditTransfersCard({ onChanged, disabled = false, embedded = false, id = "trail-credit-transfers", openSignal = 0 }: { onChanged?: () => void; disabled?: boolean; embedded?: boolean; id?: string; openSignal?: number }) {
  const { lang } = useT();
  const [data, setData] = useState<CreditTransfersData | null>(null);
  const [open, setOpen] = useState(openSignal > 0);
  const [iisOpen, setIisOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (openSignal > 0) setOpen(true);
  }, [openSignal]);

  // Course transfer form
  const [courseCode, setCourseCode] = useState("");
  const [suggestions, setSuggestions] = useState<Array<{ code: string; name_th: string; name_en: string | null; credits: number; equivalent_codes?: string[] }>>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [transferType, setTransferType] = useState<"external" | "internal">("external");
  const [countsInGpa, setCountsInGpa] = useState(false);
  const [grade, setGrade] = useState("");
  const [sourceInst, setSourceInst] = useState("");
  const [sourceCode, setSourceCode] = useState("");

  // Category exemption form
  const [exCategory, setExCategory] = useState<CreditExemptionRecord["category"]>("GE");
  const [exCredits, setExCredits] = useState("6");
  const [exSource, setExSource] = useState("");
  const [exNote, setExNote] = useState("");
  const [hintDismissed, setHintDismissed] = useState(false);
  const [exemptionHintDismissed, setExemptionHintDismissed] = useState(false);

  const load = () => getJSON<CreditTransfersData>("/api/credit-transfers").then((d) => { setData(d); setRefreshKey((k) => k + 1); }).catch(() => {});
  useEffect(() => { load(); }, []);

  useEffect(() => {
    const q = courseCode.trim();
    if (!showSuggestions || q.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      getJSON<{ courses: Array<{ code: string; name_th: string; name_en: string | null; credits: number; equivalent_codes?: string[] }> }>(
        `/api/credit-transfers/search?q=${encodeURIComponent(q)}`,
      )
        .then((res) => setSuggestions(res.courses))
        .catch(() => setSuggestions([]));
    }, 150);
    return () => clearTimeout(timer);
  }, [courseCode, showSuggestions]);

  async function addCourseTransfer(e: React.FormEvent) {
    e.preventDefault();
    const normalized = courseCode.normalize("NFKC").replace(/\s+/g, "").toUpperCase();
    if (!normalized) return;
    setBusy(true); setErr(null);
    try {
      const next = await postJSON<CreditTransfersData>("/api/credit-transfers/courses", {
        course_code: normalized,
        transfer_type: transferType,
        counts_in_gpa: countsInGpa,
        grade: grade.trim().toUpperCase() || null,
        source_institution: sourceInst.trim() || null,
        source_course_code: sourceCode.trim() || null,
      });
      setData(next);
      setCourseCode(""); setGrade(""); setSourceCode(""); setSuggestions([]); setShowSuggestions(false);
      onChanged?.();
    } catch (e2: unknown) {
      setErr((e2 as { error?: string })?.error ?? (lang === "th" ? "บันทึกการเทียบโอนไม่สำเร็จ" : "Could not save transfer"));
    } finally { setBusy(false); }
  }

  async function removeCourseTransfer(code: string) {
    setBusy(true); setErr(null);
    try {
      const next = await deleteJSON<CreditTransfersData>(`/api/credit-transfers/courses/${encodeURIComponent(code)}`);
      setData(next);
      onChanged?.();
    } catch { setErr(lang === "th" ? "ลบรายการเทียบโอนไม่สำเร็จ" : "Could not delete transfer"); }
    finally { setBusy(false); }
  }

  async function addExemption(e: React.FormEvent) {
    e.preventDefault();
    const cr = Number(exCredits);
    if (!Number.isInteger(cr) || cr <= 0) return;
    setBusy(true); setErr(null);
    try {
      const next = await postJSON<CreditTransfersData>("/api/credit-transfers/exemptions", {
        category: exCategory,
        credits: cr,
        source_institution: exSource.trim() || null,
        note: exNote.trim() || null,
      });
      setData(next);
      setExNote("");
      onChanged?.();
    } catch (e2: unknown) {
      setErr((e2 as { error?: string })?.error ?? (lang === "th" ? "บันทึกการยกเว้นหมวดวิชาไม่สำเร็จ" : "Could not save exemption"));
    } finally { setBusy(false); }
  }

  async function removeExemption(id: number) {
    setBusy(true); setErr(null);
    try {
      const next = await deleteJSON<CreditTransfersData>(`/api/credit-transfers/exemptions/${id}`);
      setData(next);
      onChanged?.();
    } catch { setErr(lang === "th" ? "ลบรายการยกเว้นไม่สำเร็จ" : "Could not delete exemption"); }
    finally { setBusy(false); }
  }

  const summary = data?.summary;
  const content = (
      <div className="space-y-3">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <h2 className={embedded ? "text-sm font-semibold" : "font-semibold"} style={{ color: "var(--text-primary)" }}>
              {lang === "th" ? "เทียบโอนหน่วยกิตและยกเว้นหมวดวิชา" : "Credit transfers & category exemptions"}
            </h2>
            <InfoTip
              label={lang === "th" ? "วิธีใช้การเทียบโอนและย้ายคณะ" : "About credit transfers and faculty changes"}
              align="left"
            >
              {lang === "th"
                ? "รองรับทั้งเทียบโอนจากสถาบันอื่น/วุฒิ ปวส. (เทียบโอนตรง) และย้ายคณะภายใน ม.รามฯ — กด \"จัดการ\" หากใบเทียบโอนระบุรหัสวิชา ม.รามฯ ให้กรอกในข้อ 1 เพื่อให้ระบบรู้วิชาที่ผ่านแล้วและไม่จัดซ้ำ ส่วนข้อ 2 ใช้เฉพาะกรณีไม่ระบุรหัสวิชา (อย่ากรอกซ้ำทั้งข้อ 1 ข้อ 2 และวิชาที่ผ่านแล้ว) · สามารถกรอกวิชาที่คาดว่าจะเทียบโอนเพื่อวางแผนล่วงหน้าก่อนทำเรื่องกับ ม.รามฯ เสร็จได้ (แก้ไข/ลบทีหลังได้) โดยต้องยื่นเรื่องเทียบโอนจริงกับทางมหาวิทยาลัยด้วยนะคะ · นักศึกษาพรีดีกรีที่เตรียมเข้าภาคอินเตอร์สามารถกด \"เช็กเข้าภาคอินเตอร์ (IIS)\" เพื่อตรวจสอบรายวิชาได้"
                : "Supports external/diploma direct transfers and internal RU faculty changes — tap \"Manage\", enter specific RU course codes in section 1 so Trail skips them accurately, or use section 2 only for uncoded block exemptions (avoid duplicating credits). You can also log expected transfers anytime to plan ahead before RU paperwork is finalized (and edit or remove them later), though official transfer requests still must be submitted with RU. Pre-degree students targeting IIS-RU can tap \"Pre-degree → IIS\" to preview transferable courses."}
            </InfoTip>
          </div>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {summary && summary.totalCredits > 0
              ? (lang === "th"
                  ? `เทียบโอนรายวิชา ${summary.transferCount} วิชา (${summary.transferCredits} นก.) · ยกเว้นรายหมวด ${summary.exemptionCredits} นก.`
                  : `${summary.transferCount} transferred courses (${summary.transferCredits} cr.) · ${summary.exemptionCredits} cr. category exemptions`)
              : (lang === "th"
                  ? "บันทึกวิชาเทียบโอนจากสถาบันอื่น ย้ายคณะ/สาขาภายใน ม.รามฯ หรือยกเว้นรายหมวด"
                  : "Record external transfers, internal RU faculty changes, or category block exemptions.")}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button type="button" disabled={disabled} onClick={() => setOpen((v) => !v)}
              className="rounded-xl border px-3 min-h-10 text-xs font-semibold shrink-0 disabled:opacity-50"
              style={{ borderColor: "var(--border)", color: "var(--accent-text)" }}>
              {open ? (lang === "th" ? "ซ่อน" : "Hide") : (lang === "th" ? "จัดการ" : "Manage")}
            </button>
            <button type="button" disabled={disabled} onClick={() => {
              if (open && iisOpen) { setIisOpen(false); }
              else { setOpen(true); setIisOpen(true); }
            }}
              className="rounded-xl border px-2.5 min-h-10 text-xs font-medium shrink-0 disabled:opacity-50"
              style={{ borderColor: iisOpen && open ? "var(--accent)" : "var(--border)", color: "var(--accent-text)" }}>
              {lang === "th" ? "เช็กเข้าภาคอินเตอร์ (IIS)" : "Pre-degree → IIS"}
            </button>
          </div>
        </div>

        {open && (
          <div className="space-y-4 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
            {err && <p className="text-xs" style={{ color: "var(--danger)" }}>{err}</p>}
            {iisOpen && <IisTransferChecker lang={lang} refreshKey={refreshKey} />}

            {/* Course-level transfers */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                {lang === "th" ? "1. เทียบโอนรายวิชา (รหัสวิชาของ ม.รามฯ ที่ได้รับอนุมัติ)" : "1. Course-level transfers (approved RU course code)"}
              </h3>
              <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {lang === "th"
                  ? "วิชาที่เทียบโอนจะถูกนับเป็นวิชาที่ผ่าน ใช้ผ่านเงื่อนไขวิชาบังคับก่อน และแสดงในรายการ \"วิชาที่ผ่านแล้ว\" อัตโนมัติ โดยไม่นำเกรดจากสถาบันอื่นมาคำนวณ GPA สะสม"
                  : "Transferred courses automatically count as passed for graduation & prerequisites and appear in \"Courses already passed\", without adding external grades to cumulative GPA."}
              </p>
              <p className="text-xs rounded-lg px-2.5 py-1.5" style={{ backgroundColor: "var(--bg-base)", color: "var(--text-secondary)" }}>
                {lang === "th"
                  ? "ไม่มีรหัสวิชา (เช่น \"วิชาเลือกเสรี 6 หน่วยกิต (ไม่ระบุวิชา)\" หรือโอนเหมาหมวด)? ให้กรอกในข้อ 2 ด้านล่าง"
                  : "No RU course code (e.g. \"6 cr. Free Electives\" or block transfer)? Enter it in section 2 below."}
              </p>
              {(data?.transfers.length ?? 0) === 0 && !hintDismissed && (
                <div className="rounded-lg px-2.5 py-2 text-xs flex items-start justify-between gap-2" style={{ backgroundColor: "var(--bg-accent)", color: "var(--text-primary)" }}>
                  <span>
                    {lang === "th"
                      ? "ย้ายคณะหรือเปลี่ยนสาขาภายใน ม.รามฯ? เลือกประเภท \"เทียบโอนภายใน ม.รามฯ\" เพื่อนำวิชาและเกรดเดิมมานับรวมในคณะใหม่"
                      : "Changed faculty or major within RU? Choose \"Internal RU transfer\" to carry prior courses and approved grades."}
                  </span>
                  <button type="button" onClick={() => setHintDismissed(true)} aria-label={lang === "th" ? "ซ่อนคำแนะนำ" : "Dismiss hint"} className="shrink-0 opacity-70 hover:opacity-100">
                    <Icon name="x" size={14} />
                  </button>
                </div>
              )}
              <form onSubmit={addCourseTransfer} className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="relative">
                    <input required value={courseCode}
                      onFocus={() => setShowSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                      onChange={(e) => { setCourseCode(e.target.value); setShowSuggestions(true); }} maxLength={32}
                      placeholder={lang === "th" ? "รหัสหรือชื่อวิชา (เช่น RAM1000)" : "RU code or name (e.g. RAM1000)"}
                      autoComplete="off"
                      className="w-full rounded-lg border px-2 text-sm min-h-10 uppercase" style={fieldStyle} />
                    {showSuggestions && suggestions.length > 0 && (
                      <ul className="absolute left-0 right-0 z-20 mt-1 max-h-48 overflow-y-auto rounded-lg border shadow-lg text-xs"
                        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)" }}>
                        {suggestions.map((c) => (
                          <li key={c.code}>
                            <button type="button"
                              onMouseDown={(ev) => {
                                ev.preventDefault();
                                setCourseCode(c.code);
                                setShowSuggestions(false);
                                setSuggestions([]);
                              }}
                              className="w-full text-left px-2.5 py-2 hover:opacity-80 flex items-center justify-between gap-2 border-b last:border-b-0"
                              style={{ borderColor: "var(--border-light)", color: "var(--text-primary)" }}>
                              <span className="truncate">
                                <span className="font-semibold">{c.code}</span> · {lang === "en" && c.name_en ? c.name_en : c.name_th}
                                {c.equivalent_codes && c.equivalent_codes.length > 0 && (
                                  <span className="ml-1" style={{ color: "var(--text-tertiary)" }}>
                                    ({lang === "th" ? "เทียบเท่า" : "eq."} {c.equivalent_codes.join(", ")})
                                  </span>
                                )}
                              </span>
                              <span className="shrink-0" style={{ color: "var(--text-tertiary)" }}>{c.credits} {lang === "th" ? "นก." : "cr."}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <select value={transferType} onChange={(e) => {
                    const next = e.target.value as "external" | "internal";
                    setTransferType(next);
                    setCountsInGpa(next === "internal");
                  }} className="rounded-lg border px-2 text-sm min-h-10" style={fieldStyle}>
                    <option value="external">{lang === "th" ? "เทียบโอนจากสถาบันอื่น" : "External institution"}</option>
                    <option value="internal">{lang === "th" ? "เทียบโอนภายใน ม.รามฯ" : "Internal RU transfer"}</option>
                  </select>
                  <input value={grade} onChange={(e) => setGrade(e.target.value)} maxLength={4}
                    placeholder={lang === "th" ? "เกรด (ไม่บังคับ)" : "Grade (optional)"}
                    className="rounded-lg border px-2 text-sm min-h-10 uppercase" style={fieldStyle} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={sourceInst} onChange={(e) => setSourceInst(e.target.value)} maxLength={160}
                    placeholder={lang === "th" ? "สถาบันเดิม / แหล่งที่มา (ไม่บังคับ)" : "Prior institution (optional)"}
                    className="rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
                  <input value={sourceCode} onChange={(e) => setSourceCode(e.target.value)} maxLength={40}
                    placeholder={lang === "th" ? "รหัสวิชาเดิม (ไม่บังคับ)" : "Original course code (optional)"}
                    className="rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
                </div>
                <label className="flex items-center gap-2 text-xs" style={{ color: "var(--text-secondary)" }}>
                  <input type="checkbox" checked={countsInGpa} onChange={(e) => setCountsInGpa(e.target.checked)} />
                  {lang === "th" ? "นำเกรดวิชานี้ไปคำนวณ GPA สะสม (ตามผลอนุมัติเทียบโอน)" : "Include grade in cumulative GPA (per official transfer result)"}
                </label>
                <button type="submit" disabled={busy || disabled} className="px-4 rounded-lg text-sm min-h-10 disabled:opacity-50"
                  style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
                  {lang === "th" ? "บันทึกวิชาเทียบโอน" : "Save course transfer"}
                </button>
              </form>

              {(data?.transfers.length ?? 0) > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {data!.transfers.map((tr) => (
                    <li key={tr.id} className="flex items-center justify-between gap-2 text-xs rounded-lg px-2.5 py-2" style={{ backgroundColor: "var(--bg-base)" }}>
                      <div className="min-w-0">
                        <span className="font-semibold" style={{ color: "var(--text-primary)" }}>{tr.course_code}</span>{" "}
                        <span style={{ color: "var(--text-secondary)" }}>{lang === "en" && tr.name_en ? tr.name_en : tr.name_th} ({tr.credits} {lang === "th" ? "นก." : "cr."})</span>
                        <div style={{ color: "var(--text-tertiary)" }}>
                          {tr.transfer_type === "external" ? (lang === "th" ? "ต่างสถาบัน" : "External") : (lang === "th" ? "ภายใน ม.รามฯ" : "Internal RU")}
                          {tr.counts_in_gpa ? (lang === "th" ? ` · คิด GPA${tr.grade ? ` (${tr.grade})` : ""}` : ` · In GPA${tr.grade ? ` (${tr.grade})` : ""}`) : (lang === "th" ? " · ไม่คิด GPA" : " · Excluded from GPA")}
                          {tr.source_institution ? ` · ${tr.source_institution}` : ""}
                          {tr.source_course_code ? ` (${tr.source_course_code})` : ""}
                        </div>
                      </div>
                      <button type="button" disabled={busy} onClick={() => removeCourseTransfer(tr.course_code)} className="text-xs shrink-0" style={{ color: "var(--danger)" }}>
                        {lang === "th" ? "ลบ" : "Remove"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Category-level / block exemptions */}
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
              <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                {lang === "th" ? "2. เทียบโอนแบบเหมาหมวด / ไม่ระบุรหัสวิชา (เช่น วิชาเลือกเสรี, ศึกษาทั่วไป)" : "2. Block / uncoded credit transfers & exemptions (e.g. Free Electives, GE)"}
              </h3>
              <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                {lang === "th"
                  ? "ใช้กรอกหน่วยกิตเทียบโอนหรือยกเว้นที่ใบเทียบโอนไม่ได้ระบุรหัสวิชา เช่น \"วิชาเลือกเสรี 6 หน่วยกิต (ไม่ระบุวิชา)\" หรือยกเว้นหมวดศึกษาทั่วไป ระบบจะหักหน่วยกิตที่เหลือในหมวดนั้นให้โดยไม่คิดเกรดใน GPA และไม่สมมติรหัสวิชาบังคับก่อน"
                  : "Use for approved transfers/exemptions with no RU course code (e.g. \"6 cr. Free Electives\" or GE block exemptions). Remaining credits in that category are reduced without affecting GPA or fabricating prerequisite passes."}
              </p>
              {(summary?.transferCount ?? 0) > 0 && (
                <p className="text-xs rounded-lg px-2.5 py-2" style={{ backgroundColor: "rgba(245, 158, 11, 0.12)", color: "var(--warning, #b45309)" }}>
                  {lang === "th"
                    ? "หมายเหตุ: หน่วยกิตยกเว้นรายหมวดจะบวกเพิ่มจากรายวิชาที่เทียบโอนในข้อ 1 — อย่ากรอกซ้ำทั้งรายวิชาและเหมาหมวดสำหรับรายการเดียวกัน"
                    : "Note: Category exemptions stack on top of course transfers in section 1 — do not enter the same transferred credits in both places."}
                </p>
              )}
              {(summary?.exemptionCount ?? 0) > 0 && (summary?.transferCount ?? 0) === 0 && !exemptionHintDismissed && (
                <div className="rounded-lg px-2.5 py-2 text-xs flex items-start justify-between gap-2" style={{ backgroundColor: "var(--bg-accent)", color: "var(--text-primary)" }}>
                  <span>
                    {lang === "th"
                      ? "ถ้าใบเทียบโอนหรือคู่มือระบุรหัสวิชา ม.รามฯ ชัดเจน (เช่น RAM1101, DBC2101) แนะนำให้ลบแบบเหมาหมวดแล้วกรอกรายวิชาในข้อ 1 แทน เพื่อให้ระบบรู้วิชาที่ผ่านแล้วและไม่จัดซ้ำค่ะ"
                      : "If your transfer sheet or handbook lists specific RU course codes (e.g. RAM1101, DBC2101), remove the block exemption and enter them in section 1 instead so Trail skips those courses accurately."}
                  </span>
                  <button type="button" onClick={() => setExemptionHintDismissed(true)} aria-label={lang === "th" ? "ซ่อนคำแนะนำ" : "Dismiss hint"} className="shrink-0 opacity-70 hover:opacity-100">
                    <Icon name="x" size={14} />
                  </button>
                </div>
              )}
              <form onSubmit={addExemption} className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select value={exCategory} onChange={(e) => setExCategory(e.target.value as CreditExemptionRecord["category"])}
                    className="rounded-lg border px-2 text-sm min-h-10" style={fieldStyle}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{curriculumCategory(c, lang)}</option>)}
                  </select>
                  <input type="number" min={1} max={150} required value={exCredits} onChange={(e) => setExCredits(e.target.value)}
                    placeholder={lang === "th" ? "จำนวนหน่วยกิต" : "Credits"}
                    className="rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
                  <input value={exSource} onChange={(e) => setExSource(e.target.value)} maxLength={160}
                    placeholder={lang === "th" ? "วุฒิ/สถาบันเดิม (ไม่บังคับ)" : "Prior degree/institution"}
                    className="rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
                </div>
                <input value={exNote} onChange={(e) => setExNote(e.target.value)} maxLength={300}
                  placeholder={lang === "th" ? "หมายเหตุ (เช่น เทียบโอน ปวส. / ปริญญาตรีใบที่ 2)" : "Note (e.g. second degree / diploma block exemption)"}
                  className="w-full rounded-lg border px-2 text-sm min-h-10" style={fieldStyle} />
                <button type="submit" disabled={busy || disabled} className="px-4 rounded-lg text-sm min-h-10 disabled:opacity-50"
                  style={{ backgroundColor: "var(--accent)", color: "#fff" }}>
                  {lang === "th" ? "เพิ่มการยกเว้นหมวดวิชา" : "Add category exemption"}
                </button>
              </form>

              {(data?.exemptions.length ?? 0) > 0 && (
                <ul className="space-y-1.5 pt-1">
                  {data!.exemptions.map((ex) => (
                    <li key={ex.id} className="flex items-center justify-between gap-2 text-xs rounded-lg px-2.5 py-2" style={{ backgroundColor: "var(--bg-base)" }}>
                      <div className="min-w-0">
                        <span className="font-semibold" style={{ color: "var(--text-primary)" }}>{curriculumCategory(ex.category, lang)}</span>{" "}
                        <span style={{ color: "var(--accent-text)" }}>+{ex.credits} {lang === "th" ? "หน่วยกิต" : "credits"}</span>
                        {(ex.source_institution || ex.note) && (
                          <div style={{ color: "var(--text-tertiary)" }}>{[ex.source_institution, ex.note].filter(Boolean).join(" · ")}</div>
                        )}
                      </div>
                      <button type="button" disabled={busy} onClick={() => removeExemption(ex.id)} className="text-xs shrink-0" style={{ color: "var(--danger)" }}>
                        {lang === "th" ? "ลบ" : "Remove"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
  );
  if (embedded) {
    return (
      <div id={id} data-tour="trail-transfers-card" className="border-t pt-3 mt-3 scroll-mt-20" style={{ borderColor: "var(--border-light)" }}>
        {content}
      </div>
    );
  }
  return <div id={id} data-tour="trail-transfers-card" className="scroll-mt-20"><Card>{content}</Card></div>;
}
