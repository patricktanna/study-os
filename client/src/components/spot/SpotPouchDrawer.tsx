/**
 * Compact Spot (Robodog) Pouch, Treat Shop, Weekly Streak & Early-Bird Exam Bonus drawer,
 * plus Nong Term's rotating screen-discovery hints.
 *
 * Hidden behind a single unobtrusive points pill in the top bar (or tapping Spot directly)
 * so main app screens stay 100% clean.
 */
import { useState } from "react";
import { useT } from "../../i18n.tsx";
import { useSpot } from "./SpotContext.tsx";
import { coatPalette } from "./spotArtwork.ts";
import { navigateTo, type DestId } from "../../destinations.tsx";

const TREAT_COPY: Record<string, { th: string; en: string; descTh: string; descEn: string; dot: string }> = {
  bolt_kibble: { th: "คิบเบิ้ลน็อตกรอบ", en: "Bolt-Kibble", descTh: "กรอบอร่อย เติมพลังไว กระดิกหางดีใจ", descEn: "Crunchy recharge + happy tail wag", dot: "#94a3b8" },
  pandan_biscuit: { th: "บิสกิตใบเตยไบต์", en: "Pandan Byte-Biscuit", descTh: "หอมใบเตย หมุนตัวกระโดด 360°!", descEn: "Pandan puff + 360° happy spin!", dot: "#34d399" },
  electro_treat: { th: "อิเล็กโทรทรีต", en: "Electro-Treat", descTh: "หางกระดิกเทอร์โบ + ประกายไฟ!", descEn: "Turbo tail wag + cyan sparks!", dot: "#38bdf8" },
  mooping_skewer: { th: "หมูปิ้งเซอร์โว", en: "Moo-Ping Servo Skewer", descTh: "หอมกรุ่น เลียปากแผล็บๆ ดีใจสุดๆ", descEn: "Warm street-food steam + chop-lick", dot: "#fb923c" },
  somtum_spark: { th: "ส้มตำสปาร์ค", en: "Som-Tum Spark Crunch", descTh: "แซ่บ! ตาหยี > < ควันออกหู", descEn: "Spicy! > < visor eyes + ear steam!", dot: "#f87171" },
  chayen_cell: { th: "แบตชาเย็น", en: "Cha-Yen Energy Cell", descTh: "วิ่งซูมมี่ทั่วหน้าจอแบบความเร็วสูง!", descEn: "High-speed full-screen zoomies!", dot: "#f97316" },
  matcha_zen: { th: "แคปซูลมัทฉะเซน", en: "Matcha Zen Capsule", descTh: "ลอยตัวงีบเซนสุดสงบขณะอ่านหนังสือ", descEn: "Levitating emerald zen-nap aura", dot: "#22c55e" },
  boba_plasma: { th: "ชานมไข่มุกพลาสมา", en: "Boba Plasma Cup", descTh: "กระโดดงับฟองไข่มุกเรืองแสง!", descEn: "Pops floating purple boba pearls!", dot: "#a855f7" },
  mango_sticky_byte: { th: "ข้าวเหนียวมะม่วงไบต์", en: "Mango Sticky-Byte", descTh: "แปลงร่างเป็นสีทอง 30 นาที!", descEn: "Turns Silver → GOLD for 30 min!", dot: "#facc15" },
  galaxy_durian: { th: "แกนทุเรียนกาแล็กซี", en: "Galaxy Durian Core", descTh: "ร่างโฮโลออโรรา + มงกุฎดาว 30 นาที!", descEn: "Holo-Aurora coat + star crown (30 min)!", dot: "#c084fc" },
};

function getNongTermHint(tab: string, isTh: boolean, ballCourse: string | null, ballFound: boolean, messCount: number): string {
  if (messCount > 0) {
    return isTh
      ? `น้อง Spot ทำน็อต/คราบน้ำหล่อเย็นหลุดไว้ ${messCount} จุดที่ขอบล่าง! แตะเก็บไปรีไซเคิลได้ +5 แต้มต่อชิ้นเลยนะ`
      : `Spot dropped ${messCount} spare nut/coolant spot${messCount > 1 ? "s" : ""} near the bottom edge — tap to recycle for +5 pts each!`;
  }
  if (tab === "studyplan" || tab === "stats") {
    return isTh
      ? "หน้านี้คือมุมโปรดของ Spot เลย! กดให้น้องขดตัวนอนชาร์จแบตที่นี่ได้นะ"
      : "This is Spot’s favorite cozy spot — tap Nap to let him curl up and recharge beside you!";
  }
  if (tab === "quiz" || tab === "mock" || tab === "review") {
    return isTh
      ? "Spot ยอมกินขนมเฉพาะหน้าฝึกทำเท่านั้น! ลองให้ Electro-Treat หรือข้าวเหนียวมะม่วงไบต์ดูสิ"
      : "Spot only willingly eats treats on the Practice / Quizzes screens! Try Electro-Treat or Mango Sticky-Byte here.";
  }
  if (!ballFound && ballCourse) {
    return isTh
      ? `เหมือนน้อง Spot แอบเอาลูกบอลโฮโลแกรมไปซ่อนไว้ในโน้ตเลกเชอร์วิชา ${ballCourse} สัปดาห์นี้นะ! ลองไปหาดู (+25 แต้ม)`
      : `Psst — Spot hid his glowing Holo-Ball inside ${ballCourse}’s Lecture Notes this week! Find it for +25 pts.`;
  }
  return isTh
    ? "รู้ไหม? Spot ชอบขดตัวนอนที่หน้า แผนอ่าน, ยอมกินขนมเฉพาะหน้า ฝึกทำ และชอบซ่อนลูกบอลใน โน้ตเลกเชอร์ ประจำสัปดาห์!"
    : "Tip: Spot loves napping on Study Plan, only eats treats on Quizzes, and hides a glowing Holo-Ball in one of this week’s Lecture Notes!";
}

export function SpotHeaderPill() {
  const { state, dismissedForSession, setPouchOpen } = useSpot();
  const { lang } = useT();
  if (!state?.available || !state?.enabled || dismissedForSession) return null;
  const pal = coatPalette(state.activeCoat);
  return (
    <button
      type="button"
      onClick={() => setPouchOpen(true)}
      aria-label={lang === "th" ? "เปิดกระเป๋าขนมและแต้มของ Spot" : "Open Spot's Treat Pouch and study points"}
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 h-8 text-xs font-semibold transition-transform hover:scale-[1.03] mr-1 shrink-0"
      style={{
        backgroundColor: "var(--bg-base)",
        borderColor: state.activeCoat === "gold" ? "#facc15" : "var(--border)",
        color: "var(--accent-text)",
      }}
    >
      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: pal.dot }} />
      <span className="tabular-nums">{state.points}</span>
      <span className="hidden sm:inline opacity-75">pts</span>
    </button>
  );
}

export function SpotPouchDrawer({ tab }: { tab: string }) {
  const {
    state,
    pouchOpen,
    setPouchOpen,
    dismissForSession,
    setEnabled,
    toast,
    feedTreat,
    buyTreat,
    takeNap,
    triggerCommand,
  } = useSpot();
  const { lang } = useT();
  const isTh = lang === "th";
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const toastEl = toast ? (
    <div
      role="status"
      className="fixed left-1/2 -translate-x-1/2 z-50 max-w-[92vw] text-center px-4 py-2 rounded-2xl text-xs font-semibold shadow-lg border backdrop-blur-md"
      style={{
        bottom: "calc(5.25rem + env(safe-area-inset-bottom))",
        backgroundColor: "color-mix(in srgb, var(--bg-surface) 95%, transparent)",
        borderColor: "var(--accent)",
        color: "var(--accent-text)",
      }}
    >
      {toast}
    </div>
  ) : null;

  if (!pouchOpen || !state?.available) return toastEl;

  const isQuizScreen = tab === "quiz" || tab === "review" || tab === "mock";
  const isStudyScreen = tab === "studyplan" || tab === "stats";
  const hint = getNongTermHint(tab, isTh, state.weeklyBall.courseCode, state.weeklyBall.found, state.messes.length);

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
              ? "Spot ดมแล้วส่ายหัว! น้องยอมกินขนมเฉพาะตอนอยู่หน้า “ฝึกทำ” (Quizzes) เท่านั้นนะ"
              : "Spot sniffs and shakes his head — he only willingly eats treats on the Quizzes screen!",
          );
        } else {
          const bought = await buyTreat(treatId);
          setFeedback(
            bought
              ? isTh ? "เก็บใส่กระเป๋าแล้ว! พา Spot ไปหน้า “ฝึกทำ” เพื่อป้อนขนมได้เลย" : "Saved to pouch! Visit Quizzes to feed it to Spot."
              : isTh ? "แต้มยังไม่พอค่ะ" : "Not enough points yet.",
          );
        }
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleNap() {
    setBusyId("nap");
    setFeedback(null);
    const res = await takeNap(tab);
    setBusyId(null);
    if (res.ok) {
      setPouchOpen(false);
    } else {
      setFeedback(
        isTh
          ? "Spot ชอบขดตัวนอนเฉพาะหน้า “แผนอ่าน” หรือ “ความคืบหน้า” เท่านั้นนะ!"
          : "Spot only curls up to nap on the Study Plan or Progress screen!",
      );
    }
  }

  const go = (dest: DestId) => {
    setPouchOpen(false);
    navigateTo(dest);
  };

  const coatLabel =
    state.activeCoat === "gold"
      ? isTh ? "ร่างทอง (30 นาที)" : "Gleaming Gold"
      : state.activeCoat === "aurora"
        ? isTh ? "ร่างโฮโลออโรรา" : "Holo-Aurora"
        : isTh ? "สีเงิน-ลาเวนเดอร์" : "Silver-Lavender";

  const ebPct = Math.min(100, Math.round((state.earlyBird.readyTwoWeeks / Math.max(1, state.earlyBird.targetCourses)) * 100));

  return (
    <>
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTh ? "กระเป๋าขนมและแต้มเรียนของ Spot" : "Spot's Treat Pouch & Study Streaks"}
      onClick={() => setPouchOpen(false)}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: "rgba(10, 10, 22, 0.58)", backdropFilter: "blur(4px)" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[86dvh] overflow-y-auto rounded-2xl border p-4 sm:p-5 space-y-4 shadow-2xl"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", color: "var(--text-primary)" }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">{isTh ? "กระเป๋าขนม & แต้มเรียนของ Spot" : "Spot’s Pouch & Study Streaks"}</h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {state.points} pts · {coatLabel} · {isTh ? `พลังงาน ${state.energy}%` : `Energy ${state.energy}%`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPouchOpen(false)}
            aria-label={isTh ? "ปิด" : "Close"}
            className="w-9 h-9 rounded-xl border text-xs font-bold flex items-center justify-center shrink-0"
            style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
          >
            ✕
          </button>
        </div>

        {/* Top quick dismiss / turn-off bar with doghouse reminder */}
        <div
          className="rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}
        >
          <span className="text-[11px] leading-snug" style={{ color: "var(--text-secondary)" }}>
            {isTh
              ? "อยากพักหน้าจอเงียบๆ? ปล่อยน้องออกมาเล่นใหม่ได้เสมอที่บ้านน้องใน “ตั้งค่า”"
              : "Need a quiet screen? You can always let Spot out to play again from his doghouse in Settings."}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() =>
                dismissForSession(
                  isTh
                    ? "น้อง Spot เข้าบ้านพักรอบนี้แล้ว แวะไปปล่อยน้องออกมาเล่นได้เสมอที่ “ตั้งค่า”!"
                    : "Spot is resting in his doghouse for this session — you can always let him out to play again in Settings!",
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
                    ? "ปิดน้อง Spot แล้ว แวะไปปล่อยน้องออกจากบ้านมาเล่นได้เสมอที่หน้า “ตั้งค่า”!"
                    : "Spot is turned off — you can always let him out to play again from his doghouse in Settings!",
                ).finally(() => setBusyId(null));
              }}
              className="rounded-lg border px-2.5 py-1.5 font-medium transition-colors"
              style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
            >
              {isTh ? "ปิดน้อง Spot" : "Turn off"}
            </button>
          </div>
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

        {/* Quick Spot Actions */}
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void handleNap()}
            className="rounded-xl border px-3 py-2 font-semibold"
            style={{ borderColor: isStudyScreen ? "var(--accent)" : "var(--border)", color: "var(--accent-text)" }}
          >
            {isTh ? "ให้นอนพักชาร์จแบต (หน้าแผนอ่าน)" : "Curl Up & Nap (Study Plan)"}
          </button>
          {!isQuizScreen && (
            <button
              type="button"
              onClick={() => go("quiz")}
              className="rounded-xl border px-3 py-2 font-semibold"
              style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
            >
              {isTh ? "ไปหน้าฝึกทำเพื่อป้อนขนม →" : "Go to Quizzes to Feed →"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPouchOpen(false);
              triggerCommand({ kind: "chase", dur: 11000 });
            }}
            className="rounded-xl border px-3 py-2 font-semibold"
            style={{ borderColor: "var(--accent)", color: "var(--accent-text)" }}
          >
            {isTh ? "ชวนวิ่งไล่จับเคอร์เซอร์!" : "Play Chase!"}
          </button>
          <button
            type="button"
            onClick={() => {
              setPouchOpen(false);
              triggerCommand({ kind: "screenLick" });
            }}
            className="rounded-xl border px-3 py-2 font-medium"
            style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
          >
            {isTh ? "เรียก Spot มาใกล้ๆ" : "Call Spot Closer"}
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
            <span className="font-bold">{isTh ? "ร้านขนม Spot (10 รสชาติ)" : "Spot’s Treat Shop (10 Flavors)"}</span>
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
                  className="text-left rounded-xl border p-2.5 transition-colors flex flex-col justify-between gap-1"
                  style={{
                    backgroundColor: "var(--bg-base)",
                    borderColor: owned > 0 ? "var(--accent)" : "var(--border-light)",
                    opacity: affordable ? 1 : 0.58,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: copy.dot }} />
                      {isTh ? copy.th : copy.en}
                    </span>
                    <span className="font-mono font-bold shrink-0" style={{ color: owned > 0 ? "var(--accent-text)" : "var(--text-secondary)" }}>
                      {owned > 0 ? `×${owned}` : `${tr.cost} pts`}
                    </span>
                  </div>
                  <span style={{ color: "var(--text-secondary)" }}>{isTh ? copy.descTh : copy.descEn}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
    {toastEl}
    </>
  );
}
