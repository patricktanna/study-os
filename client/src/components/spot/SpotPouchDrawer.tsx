/**
 * Compact Spot (Robodog) Pouch, Treat Shop, Weekly Streak & Early-Bird Exam Bonus drawer,
 * plus inline pet rename, prominent points hero, color selector, and Nong Term's hints.
 */
import { useEffect, useState } from "react";
import { useT } from "../../i18n.tsx";
import { resolvePetName, useSpot } from "./SpotContext.tsx";
import { SPOT_BASE_COAT_OPTIONS, type SpotBaseCoat } from "./spotArtwork.ts";
import { SpotSweaterIcon, SpotTreatIcon } from "./SpotTreatIcons.tsx";

const TREAT_COPY: Record<string, { th: string; en: string; descTh: string; descEn: string; dot: string }> = {
  bolt_kibble: { th: "คิบเบิ้ลน็อตกรอบ", en: "Bolt-Kibble", descTh: "กรอบอร่อย เติมพลังไว กระดิกหางดีใจ", descEn: "Crunchy recharge + happy tail wag", dot: "#94a3b8" },
  pandan_biscuit: { th: "บิสกิตใบเตยไบต์", en: "Pandan Byte-Biscuit", descTh: "หอมใบเตย หมุนตัวกระโดด 360°!", descEn: "Pandan puff + 360° happy spin!", dot: "#34d399" },
  electro_treat: { th: "อิเล็กโทรทรีต", en: "Electro-Treat", descTh: "หางกระดิกเทอร์โบ + ประกายไฟ!", descEn: "Turbo tail wag + cyan sparks!", dot: "#38bdf8" },
  mooping_skewer: { th: "หมูปิ้งเซอร์โว", en: "Moo-Ping Servo Skewer", descTh: "หอมกรุ่น เลียปากแผล็บๆ ดีใจสุดๆ", descEn: "Warm street-food steam + chop-lick", dot: "#fb923c" },
  somtum_spark: { th: "ส้มตำสปาร์ค", en: "Som-Tum Spark Crunch", descTh: "แซ่บ! ตาหยี > < ควันออกหู", descEn: "Spicy! > < visor eyes + ear steam!", dot: "#f87171" },
  chayen_cell: { th: "แบตชาเย็น", en: "Cha-Yen Energy Cell", descTh: "วิ่งซูมมี่ทั่วหน้าจอแบบความเร็วสูง!", descEn: "High-speed full-screen zoomies!", dot: "#f97316" },
  matcha_zen: { th: "แคปซูลมัทฉะเซน", en: "Matcha Zen Capsule", descTh: "ลอยตัวงีบเซนสุดสงบขณะอ่านหนังสือ", descEn: "Levitating emerald zen-nap aura", dot: "#22c55e" },
  boba_plasma: { th: "ชานมไข่มุกพลาสมา", en: "Boba Plasma Cup", descTh: "กระโดดงับฟองไข่มุกเรืองแสง!", descEn: "Pops floating purple boba pearls!", dot: "#a855f7" },
  mango_sticky_byte: { th: "ข้าวเหนียวมะม่วงไบต์", en: "Mango Sticky-Byte", descTh: "แปลงร่างเป็นสีทอง 30 นาที!", descEn: "Turns GOLD for 30 min!", dot: "#facc15" },
  galaxy_durian: { th: "แกนทุเรียนกาแล็กซี", en: "Galaxy Durian Core", descTh: "ร่างโฮโลออโรรา + มงกุฎดาว 30 นาที!", descEn: "Holo-Aurora coat + star crown (30 min)!", dot: "#c084fc" },
};

function getNongTermHint(
  tab: string,
  isTh: boolean,
  ballCourse: string | null,
  ballFound: boolean,
  messCount: number,
  petName: string,
): string {
  if (messCount > 0) {
    return isTh
      ? `น้อง ${petName} ทำน็อต/คราบน้ำหล่อเย็นหลุดไว้ ${messCount} จุดที่ขอบล่าง! แตะเก็บไปรีไซเคิลได้ +5 แต้มต่อชิ้นเลยนะ`
      : `${petName} dropped ${messCount} spare nut/coolant spot${messCount > 1 ? "s" : ""} near the bottom edge — tap to recycle for +5 pts each!`;
  }
  if (tab === "studyplan" || tab === "stats") {
    return isTh
      ? `หน้านี้คือมุมโปรดของ ${petName} เลย! น้องจะแวะมาขดตัวนอนพักชาร์จแบตข้างๆ เวลาพี่อ่านหนังสือ`
      : `This is ${petName}’s favorite cozy spot — he loves curling up to nap beside you while you study!`;
  }
  if (tab === "quiz" || tab === "mock" || tab === "review") {
    return isTh
      ? `${petName} ยอมกินขนมเฉพาะหน้าฝึกทำเท่านั้น! ลองให้ Electro-Treat หรือข้าวเหนียวมะม่วงไบต์ดูสิ`
      : `${petName} only willingly eats treats on the Practice / Quizzes screens! Try Electro-Treat or Mango Sticky-Byte here.`;
  }
  if (!ballFound && ballCourse) {
    return isTh
      ? `เหมือนน้อง ${petName} แอบเอาลูกบอลโฮโลแกรมไปซ่อนไว้ในโน้ตเลกเชอร์วิชา ${ballCourse} สัปดาห์นี้นะ! ลองไปหาดู (+25 แต้ม)`
      : `Psst — ${petName} hid his glowing Holo-Ball inside ${ballCourse}’s Lecture Notes this week! Find it for +25 pts.`;
  }
  return isTh
    ? `รู้ไหม? ${petName} ชอบขดตัวนอนที่หน้า แผนอ่าน, ยอมกินขนมเฉพาะหน้า ฝึกทำ และชอบซ่อนลูกบอลใน โน้ตเลกเชอร์ ประจำสัปดาห์!`
    : `Tip: ${petName} loves napping on Study Plan, only eats treats on Quizzes, and hides a glowing Holo-Ball in one of this week’s Lecture Notes!`;
}

export function SpotPouchDrawer({ tab }: { tab: string }) {
  const {
    state,
    pouchOpen,
    setPouchOpen,
    dismissForSession,
    setEnabled,
    setBaseCoat,
    renamePet,
    updateSweater,
    showToast,
    feedTreat,
    buyTreat,
  } = useSpot();
  const { lang } = useT();
  const isTh = lang === "th";
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [draftName, setDraftName] = useState(resolvePetName(state?.petName, lang));
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (state?.petName) setDraftName(resolvePetName(state.petName, lang));
  }, [state?.petName, lang]);

  if (!pouchOpen || !state?.available) return null;

  const petName = resolvePetName(state.petName, lang);
  const nameDirty = draftName.trim() !== "" && draftName.trim() !== petName;
  const isQuizScreen = tab === "quiz" || tab === "review" || tab === "mock";
  const hint = getNongTermHint(tab, isTh, state.weeklyBall.courseCode, state.weeklyBall.found, state.messes.length, petName);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (!draftName.trim()) return;
    setBusyId("rename");
    setNameError(null);
    const res = await renamePet(draftName);
    setBusyId(null);
    if (res.ok) {
      showToast(
        isTh ? `ตั้งชื่อน้องเป็น “${draftName.trim()}” แล้ว!` : `Renamed your pup to “${draftName.trim()}”!`,
        3200,
      );
    } else {
      setNameError(isTh ? (res.errorTh ?? "ตั้งชื่อนี้ไม่ได้ค่ะ") : (res.errorEn ?? "Cannot use that name."));
    }
  }

  async function handleColorPick(color: SpotBaseCoat) {
    if (!state || busyId !== null || state.baseCoat === color) return;
    setBusyId(`coat:${color}`);
    try {
      await setBaseCoat(color);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSweaterClick() {
    if (!state) return;
    setBusyId("sweater");
    setFeedback(null);
    const res = state.sweaterOwned
      ? await updateSweater("toggle", !state.sweaterOn)
      : await updateSweater("buy");
    setBusyId(null);
    if (!res.ok) {
      setFeedback(
        isTh
          ? `ต้องใช้ ${state.sweaterCost} แต้มเพื่อแลกเสื้อไหมพรมปักชื่อของ ${petName} ค่ะ`
          : `You need ${state.sweaterCost} pts to unlock ${petName}’s Cozy Name Sweater!`,
      );
    }
  }

  async function handleTreatClick(treatId: string) {
    setBusyId(treatId);
    setFeedback(null);
    try {
      if (isQuizScreen) {
        const res = await feedTreat(treatId, tab, true);
        if (res.ok) {
          setPouchOpen(false);
        } else {
          setFeedback(isTh ? "แต้มยังไม่พอสำหรับขนมชิ้นนี้ค่ะ ลองทำแบบฝึกหัดหรืออ่านสรุปเพิ่มนะ!" : "Not enough study points yet — pass a quiz or review notes to earn more!");
        }
      } else {
        const res = await feedTreat(treatId, tab, false);
        if (res.code === "WRONG_SCREEN_FOR_FEED") {
          setFeedback(
            isTh
              ? `${petName} ดมแล้วส่ายหัว! น้องยอมกินขนมเฉพาะตอนอยู่หน้า “ฝึกทำ” (Quizzes) เท่านั้นนะ`
              : `${petName} sniffs and shakes his head — he only willingly eats treats on the Quizzes screen!`,
          );
        } else {
          const bought = await buyTreat(treatId);
          setFeedback(
            bought
              ? isTh ? `เก็บใส่กระเป๋าแล้ว! พา ${petName} ไปหน้า “ฝึกทำ” เพื่อป้อนขนมได้เลย` : `Saved to pouch! Visit Quizzes to feed it to ${petName}.`
              : isTh ? "แต้มยังไม่พอค่ะ" : "Not enough points yet.",
          );
        }
      }
    } finally {
      setBusyId(null);
    }
  }

  const specialCoatBadge =
    state.activeCoat === "gold"
      ? isTh ? "ร่างทอง (30 นาที)" : "Gleaming Gold"
      : state.activeCoat === "aurora"
        ? isTh ? "ร่างโฮโลออโรรา" : "Holo-Aurora"
        : null;

  const ebPct = Math.min(100, Math.round((state.earlyBird.readyTwoWeeks / Math.max(1, state.earlyBird.targetCourses)) * 100));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTh ? `กระเป๋าขนมและแต้มเรียนของ ${petName}` : `${petName}'s Treat Pouch & Study Streaks`}
      onClick={() => setPouchOpen(false)}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: "rgba(10, 10, 22, 0.58)", backdropFilter: "blur(4px)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[86dvh] overflow-y-auto rounded-2xl border p-4 sm:p-5 space-y-4 shadow-2xl"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", color: "var(--text-primary)" }}
      >
        {/* Top Header: Inline editable name right at the top + close button */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <form onSubmit={(e) => void handleSaveName(e)} className="flex items-center gap-2 flex-1 min-w-0">
              <label htmlFor="spot-top-name-input" className="sr-only">
                {isTh ? "ชื่อน้องหมา" : "Pup’s name"}
              </label>
              <input
                id="spot-top-name-input"
                type="text"
                value={draftName}
                maxLength={18}
                onChange={(e) => {
                  setDraftName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder={isTh ? "ตั้งชื่อน้อง (สูงสุด 12 ตัวอักษร)" : "Pup’s name (max 12 chars)"}
                className="flex-1 min-w-0 rounded-xl border px-3 h-10 text-base font-bold"
                style={{
                  backgroundColor: "var(--bg-base)",
                  borderColor: nameDirty ? "var(--accent)" : "var(--border)",
                  color: "var(--text-primary)",
                }}
              />
              {nameDirty && (
                <button
                  type="submit"
                  disabled={busyId !== null}
                  className="rounded-xl px-3.5 h-10 text-xs font-semibold shrink-0"
                  style={{ backgroundColor: "var(--accent)", color: "#fff" }}
                >
                  {isTh ? "บันทึก" : "Save"}
                </button>
              )}
            </form>
            <button
              type="button"
              onClick={() => setPouchOpen(false)}
              aria-label={isTh ? "ปิด" : "Close"}
              className="w-10 h-10 rounded-xl border text-xs font-bold flex items-center justify-center shrink-0"
              style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
            >
              ✕
            </button>
          </div>
          {nameError && (
            <p
              role="alert"
              className="rounded-xl border px-3 py-2 text-xs leading-relaxed"
              style={{ backgroundColor: "var(--warning-bg)", borderColor: "var(--warning)", color: "var(--text-primary)" }}
            >
              {nameError}
            </p>
          )}
        </div>

        {/* Prominent Points Hero */}
        <div
          className="rounded-2xl border px-4 py-3.5 flex items-center justify-between gap-3"
          style={{
            background: "linear-gradient(135deg, color-mix(in srgb, var(--accent) 16%, var(--bg-base)), color-mix(in srgb, #facc15 12%, var(--bg-base)))",
            borderColor: "color-mix(in srgb, var(--accent) 35%, var(--border-light))",
          }}
        >
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
              {isTh ? "แต้มเรียนสะสม" : "Study Points"}
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-3xl font-extrabold tabular-nums leading-none" style={{ color: "var(--accent-text)" }}>
                {state.points}
              </span>
              <span className="text-sm font-bold" style={{ color: "var(--text-secondary)" }}>
                {isTh ? "แต้ม" : "pts"}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 text-xs">
            <span
              className="rounded-full px-2.5 py-1 font-semibold tabular-nums"
              style={{ backgroundColor: "var(--bg-surface)", color: "var(--text-primary)", border: "1px solid var(--border-light)" }}
            >
              {isTh ? `พลังงาน ${state.energy}%` : `Energy ${state.energy}%`}
            </span>
            {specialCoatBadge && (
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: "#fef3c7", color: "#92400e" }}
              >
                {specialCoatBadge}
              </span>
            )}
          </div>
        </div>

        {/* Color Selector + Dismiss / Turn Off bar */}
        <div
          className="rounded-xl border px-3 py-2.5 space-y-2.5 text-xs"
          style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Spot Color Selector */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                {isTh ? "สีน้อง" : "Color"}
              </span>
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label={isTh ? "เลือกสีน้อง" : "Choose pup color"}>
                {SPOT_BASE_COAT_OPTIONS.map((opt) => {
                  const selected = state.baseCoat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={isTh ? opt.labelTh : opt.labelEn}
                      title={isTh ? opt.labelTh : opt.labelEn}
                      disabled={busyId !== null}
                      onClick={() => void handleColorPick(opt.id)}
                      className="w-6 h-6 rounded-full transition-transform hover:scale-110 active:scale-95 flex items-center justify-center"
                      style={{
                        backgroundColor: opt.swatch,
                        boxShadow: selected ? "0 0 0 2px var(--bg-surface), 0 0 0 4px var(--accent)" : "inset 0 0 0 1px rgba(0,0,0,0.16)",
                      }}
                    >
                      {selected && <span className="w-1.5 h-1.5 rounded-full bg-white shadow-sm" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dismiss & Turn Off */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() =>
                  dismissForSession(
                    isTh
                      ? `น้อง ${petName} เข้าบ้านพักรอบนี้แล้ว แวะไปปล่อยน้องออกมาเล่นได้เสมอที่ “ตั้งค่า”!`
                      : `${petName} is resting in his doghouse for this session — you can always let him out to play again in Settings!`,
                  )
                }
                className="rounded-lg border px-2.5 py-1.5 font-medium transition-colors"
                style={{ borderColor: "var(--border)", color: "var(--text-primary)", backgroundColor: "var(--bg-surface)" }}
              >
                {isTh ? "ให้พักรอบนี้" : "Dismiss for session"}
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => {
                  setBusyId("turnoff");
                  void setEnabled(
                    false,
                    isTh
                      ? `ปิดน้อง ${petName} แล้ว แวะไปปล่อยน้องออกจากบ้านมาเล่นได้เสมอที่หน้า “ตั้งค่า”!`
                      : `${petName} is turned off — you can always let him out to play again from his doghouse in Settings!`,
                  ).finally(() => setBusyId(null));
                }}
                className="rounded-lg border px-2.5 py-1.5 font-medium transition-colors"
                style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
              >
                {isTh ? `ปิดน้อง ${petName}` : "Turn off"}
              </button>
            </div>
          </div>

          <p className="text-[11px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
            {isTh
              ? `อยากพักหน้าจอเงียบๆ? ปล่อยน้อง ${petName} ออกมาเล่นใหม่ได้เสมอที่บ้านน้องใน “ตั้งค่า”`
              : `Need a quiet screen? You can always let ${petName} out to play again from his doghouse in Settings.`}
          </p>
        </div>

        {/* Nong Term Hint Bubble */}
        <div className="rounded-xl border p-3 flex items-start gap-2.5 text-xs" style={{ backgroundColor: "var(--accent-light)", borderColor: "var(--border-light)" }}>
          <span
            className="w-7 h-7 rounded-full flex items-center justify-center font-bold shrink-0"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            NT
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold" style={{ color: "var(--accent-text)" }}>
              {isTh ? "คำใบ้จากน้องเทอม" : "Nong Term’s Hint"}
            </div>
            <p className="mt-0.5 leading-relaxed" style={{ color: "var(--text-primary)" }}>
              {hint}
            </p>
          </div>
        </div>

        {/* Streaks & Early-Bird Exam Readiness */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl border p-3 space-y-1" style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}>
            <div className="flex items-center justify-between font-semibold">
              <span>{isTh ? "สตรีคอ่านรายสัปดาห์" : "Weekly Study Streak"}</span>
              <span style={{ color: "var(--accent-text)" }}>
                {state.streak.currentWeeks}w (×{state.streak.multiplier})
              </span>
            </div>
            <p style={{ color: "var(--text-secondary)" }}>
              {isTh
                ? `สัปดาห์นี้เรียนแล้ว ${state.streak.activeDaysThisWeek}/${state.streak.targetDaysPerWeek} วัน (ครบ 3 วัน +50 แต้ม)`
                : `${state.streak.activeDaysThisWeek}/${state.streak.targetDaysPerWeek} active days this week (+50 pts at 3 days)`}
            </p>
          </div>
          <div className="rounded-xl border p-3 space-y-1.5" style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}>
            <div className="flex items-center justify-between font-semibold">
              <span>{isTh ? "โบนัสพร้อมสอบก่อน 2 สัปดาห์" : "2-Weeks-Ahead Bonus"}</span>
              <span style={{ color: "var(--accent-text)" }}>
                {state.earlyBird.readyTwoWeeks}/{state.earlyBird.targetCourses}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--border-light)" }}>
              <div className="h-full rounded-full" style={{ width: `${ebPct}%`, background: "linear-gradient(90deg, var(--accent), #facc15)" }} />
            </div>
            <p style={{ color: "var(--text-secondary)" }}>
              {state.earlyBird.claimedTwoWeeks
                ? isTh ? "รับ +300 แต้ม + ข้าวเหนียวมะม่วงไบต์แล้ว!" : "Claimed +300 pts + Mango Sticky-Byte!"
                : isTh ? "+300 แต้ม + ข้าวเหนียวมะม่วงไบต์ฟรี!" : "+300 pts + free Mango Sticky-Byte!"}
            </p>
          </div>
        </div>

        {/* Cozy Name Sweater wearable unlock */}
        <div
          className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs"
          style={{
            backgroundColor: "var(--bg-base)",
            borderColor: state.sweaterOn ? "#be185d" : "var(--border-light)",
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <SpotSweaterIcon petName={petName} />
            <div className="min-w-0">
              <div className="font-semibold">
                {isTh ? `เสื้อไหมพรมปักชื่อ “${petName}”` : `Cozy Name Sweater (“${petName}”)`}
              </div>
              <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {isTh
                  ? "เสื้อกันหนาวถักปักชื่อน้องแบบถาวร ถอด-ใส่ได้ตลอดเวลา"
                  : "Permanent knitted doggie sweater with his custom name stitched on it."}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busyId !== null || (!state.sweaterOwned && state.points < state.sweaterCost)}
            onClick={() => void handleSweaterClick()}
            className="rounded-lg px-3 py-1.5 font-semibold shrink-0 disabled:opacity-50"
            style={{
              backgroundColor: state.sweaterOn ? "var(--bg-surface)" : "var(--accent)",
              color: state.sweaterOn ? "var(--text-primary)" : "#fff",
              border: state.sweaterOn ? "1px solid var(--border)" : "none",
            }}
          >
            {state.sweaterOwned
              ? state.sweaterOn
                ? isTh ? "ถอดเสื้อ" : "Take off"
                : isTh ? "ใส่เสื้อ" : "Put on"
              : `${state.sweaterCost} pts`}
          </button>
        </div>

        {feedback && (
          <div className="rounded-xl px-3 py-2 text-xs font-medium border" style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--accent)", color: "var(--accent-text)" }}>
            {feedback}
          </div>
        )}

        {/* 10-Treat Shop */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold">{isTh ? `ร้านขนมของ ${petName} (10 รสชาติ)` : `${petName}’s Treat Shop (10 Flavors)`}</span>
            <span style={{ color: "var(--text-tertiary)" }}>
              {isQuizScreen
                ? isTh ? "แตะเพื่อป้อนทันที" : "Tap to feed right here"
                : isTh ? "ต้องป้อนที่หน้าฝึกทำ" : "Feeds on Quizzes screen"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {state.treats.map((tr) => {
              const copy = TREAT_COPY[tr.id] ?? { th: tr.id, en: tr.id, descTh: "", descEn: "", dot: "#a78bfa" };
              const owned = state.pouch[tr.id] ?? 0;
              const affordable = owned > 0 || state.points >= tr.cost;
              return (
                <button
                  key={tr.id}
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleTreatClick(tr.id)}
                  className="text-left rounded-xl border p-2.5 transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center gap-2.5"
                  style={{
                    backgroundColor: "var(--bg-base)",
                    borderColor: owned > 0 ? "var(--accent)" : "var(--border-light)",
                    opacity: affordable ? 1 : 0.62,
                  }}
                >
                  <SpotTreatIcon id={tr.id} />
                  <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {isTh ? copy.th : copy.en}
                      </span>
                      <span className="font-mono font-bold shrink-0" style={{ color: owned > 0 ? "var(--accent-text)" : "var(--text-secondary)" }}>
                        {owned > 0 ? `×${owned}` : `${tr.cost} pts`}
                      </span>
                    </div>
                    <span className="leading-snug" style={{ color: "var(--text-secondary)" }}>{isTh ? copy.descTh : copy.descEn}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
