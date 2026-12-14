/**
 * Spot's pouch & shop drawer: study points, streaks, Nong Term's tips (where to earn points + how energy works)
 * and a tabbed shop ordered from the cheapest tab (Treats, the default) to the most expensive (Doghouse upgrades).
 * Spot eats treats on every screen, so feeding works wherever the drawer is opened.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useT } from "../../i18n.tsx";
import { NongTerm } from "../NongTerm.tsx";
import { resolvePetName, useSpot } from "./SpotContext.tsx";
import { SPOT_BASE_COAT_OPTIONS, type SpotBaseCoat } from "./spotArtwork.ts";
import { SpotTreatIcon } from "./SpotTreatIcons.tsx";
import { SpotColorIcon, SpotHouseIcon, SpotMysteryIcon, SpotWardrobeIcon } from "./SpotWardrobeIcons.tsx";
import {
  SPOT_HOUSE_LEVELS,
  SPOT_ITEM_COPY,
  SPOT_SHOP_TABS,
  spotTips,
  type SpotShopTab,
} from "./spotWardrobe.ts";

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

const FEATURE_LABEL: Record<string, { th: string; en: string }> = {
  lectures: { th: "อ่านสรุปบรรยาย", en: "Lectures read" },
  quizzes: { th: "ควิซที่ผ่าน", en: "Quizzes passed" },
  tasks: { th: "งานในแผนอ่าน", en: "Study tasks" },
  mocks: { th: "ข้อสอบจำลอง", en: "Mock exams" },
};

function Tile({
  icon,
  title,
  desc,
  badge,
  badgeTone = "plain",
  active = false,
  dim = false,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  desc: string;
  badge: string;
  badgeTone?: "plain" | "accent" | "ok";
  active?: boolean;
  dim?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="text-left rounded-xl border p-2.5 transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center gap-2.5"
      style={{
        backgroundColor: "var(--bg-base)",
        borderColor: active ? "var(--accent)" : "var(--border-light)",
        boxShadow: active ? "0 0 0 1px var(--accent)" : undefined,
        opacity: dim ? 0.62 : 1,
      }}
    >
      {icon}
      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold truncate">{title}</span>
          <span
            className="font-mono font-bold shrink-0 text-[11px]"
            style={{ color: badgeTone === "plain" ? "var(--text-secondary)" : "var(--accent-text)" }}
          >
            {badge}
          </span>
        </div>
        <span className="leading-snug" style={{ color: "var(--text-secondary)" }}>{desc}</span>
      </div>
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
    setBaseCoat,
    renamePet,
    showToast,
    feedTreat,
    buyShopItem,
    wearItem,
  } = useSpot();
  const { lang } = useT();
  const isTh = lang === "th";
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [draftName, setDraftName] = useState(resolvePetName(state?.petName, lang));
  const [nameError, setNameError] = useState<string | null>(null);
  const [shopTab, setShopTab] = useState<SpotShopTab>("treats");
  const [tipPick, setTipPick] = useState<number | null>(null);

  useEffect(() => {
    if (state?.petName) setDraftName(resolvePetName(state.petName, lang));
  }, [state?.petName, lang]);

  if (!pouchOpen || !state?.available) return null;

  const petName = resolvePetName(state.petName, lang);
  const nameDirty = draftName.trim() !== "" && draftName.trim() !== petName;
  const price = (id: string) => state.shop.find((i) => i.id === id)?.cost ?? 0;
  const owns = (id: string) => state.ownedItems.includes(id);
  const pts = isTh ? "แต้ม" : "pts";

  const tips = spotTips(petName, isTh);
  const unlocked = Math.min(tips.length, Math.max(1, state.hintsUnlocked));
  const tipIdx = Math.min(unlocked - 1, tipPick ?? unlocked - 1);

  const notEnough = (cost: number) =>
    isTh
      ? `ต้องใช้อีก ${Math.max(0, cost - state.points)} แต้มค่ะ ลองทำควิซหรืออ่านสรุปเพิ่มนะ!`
      : `You need ${Math.max(0, cost - state.points)} more pts — pass a quiz or review notes to earn them!`;

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (!draftName.trim()) return;
    setBusyId("rename");
    setNameError(null);
    const res = await renamePet(draftName);
    setBusyId(null);
    if (res.ok) {
      showToast(isTh ? `ตั้งชื่อน้องเป็น “${draftName.trim()}” แล้ว!` : `Renamed your pup to “${draftName.trim()}”!`, 3200);
    } else {
      setNameError(isTh ? (res.errorTh ?? "ตั้งชื่อนี้ไม่ได้ค่ะ") : (res.errorEn ?? "Cannot use that name."));
    }
  }

  async function run(id: string, fn: () => Promise<void>) {
    if (busyId !== null) return;
    setBusyId(id);
    setFeedback(null);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  const handleTreat = (treatId: string) =>
    run(treatId, async () => {
      // Spot eats anywhere: use a treat from the pouch or buy one on the spot, then feed him right away.
      const res = await feedTreat(treatId, tab, true);
      if (res.ok) {
        setPouchOpen(false);
      } else {
        const cost = state.treats.find((t) => t.id === treatId)?.cost ?? 0;
        setFeedback(notEnough(cost));
      }
    });

  const handleBuy = (itemId: string, okMsgTh: string, okMsgEn: string) =>
    run(itemId, async () => {
      const res = await buyShopItem(itemId);
      if (res.ok) {
        showToast(isTh ? okMsgTh : okMsgEn, 3200);
      } else if (res.code === "NOT_ENOUGH_POINTS") {
        setFeedback(notEnough(price(itemId)));
      } else if (res.code === "SWEATER_LOCKED") {
        setFeedback(
          isTh
            ? `ต้องผ่านควิซบรรยายให้ครบ 3 คาบก่อน (ตอนนี้ ${state.progress.quizPasses}/${state.progress.quizPassesNeeded})`
            : `Pass ${state.progress.quizPassesNeeded} lecture quizzes first (${state.progress.quizPasses}/${state.progress.quizPassesNeeded} so far).`,
        );
      } else if (res.code === "COLOR_COOLDOWN") {
        setFeedback(
          isTh
            ? `สีใหม่ต้องเรียนให้ครบ ${state.progress.colorDaysNeeded} วันนับจากสีล่าสุด (ตอนนี้ ${state.progress.colorActiveDays}/${state.progress.colorDaysNeeded} วัน)`
            : `A new color needs ${state.progress.colorDaysNeeded} study days since the last one (${state.progress.colorActiveDays}/${state.progress.colorDaysNeeded} so far).`,
        );
      } else if (res.code === "HOUSE_GATE") {
        setFeedback(isTh ? "ยังทำฟีเจอร์หลักไม่ถึงเกณฑ์ของบ้านระดับนี้ ดูแถบความคืบหน้าด้านบนได้เลย" : "You haven’t reached this level’s progress goals yet — check the progress bars above.");
      } else if (res.code === "UPGRADE_PREVIOUS_FIRST") {
        setFeedback(isTh ? "ต้องอัปเกรดบ้านระดับก่อนหน้าก่อนนะ" : "Upgrade the previous doghouse level first.");
      }
    });

  const handleColor = (color: SpotBaseCoat) => run(`coat:${color}`, async () => { await setBaseCoat(color); });

  const handleWear = (slot: "hat" | "costume", itemId: string | null) =>
    run(`wear:${itemId ?? slot}`, async () => { await wearItem(slot, itemId); });

  const specialCoatBadge =
    state.activeCoat === "gold"
      ? isTh ? "ร่างทอง (30 นาที)" : "Gleaming Gold"
      : state.activeCoat === "aurora"
        ? isTh ? "ร่างโฮโลออโรรา" : "Holo-Aurora"
        : null;

  const ebPct = Math.min(100, Math.round((state.earlyBird.readyTwoWeeks / Math.max(1, state.earlyBird.targetCourses)) * 100));

  const hats = state.shop.filter((i) => i.kind === "hat");
  const costumes = state.shop.filter((i) => i.kind === "costume");
  const itemName = (id: string) => (isTh ? SPOT_ITEM_COPY[id]?.th : SPOT_ITEM_COPY[id]?.en) ?? id;
  const itemDesc = (id: string) => (isTh ? SPOT_ITEM_COPY[id]?.descTh : SPOT_ITEM_COPY[id]?.descEn) ?? "";

  function renderWearables(kind: "hat" | "costume") {
    const items = kind === "hat" ? hats : costumes;
    const worn = kind === "hat" ? state!.wornHat : state!.wornCostume;
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        {items.map((it) => {
          const owned = owns(it.id);
          const isWorn = worn === it.id;
          const sweaterLocked = it.id === "costume_sweater" && !owned && state!.progress.quizPasses < state!.progress.quizPassesNeeded;
          const mystery = !owned && state!.points < it.cost;
          return (
            <Tile
              key={it.id}
              icon={mystery ? <SpotMysteryIcon /> : <SpotWardrobeIcon id={it.id} coat={state!.baseCoat} petName={petName} />}
              title={itemName(it.id)}
              desc={
                sweaterLocked
                  ? isTh
                    ? `ปลดล็อกเมื่อผ่านควิซ ${state!.progress.quizPassesNeeded} คาบ (${state!.progress.quizPasses}/${state!.progress.quizPassesNeeded})`
                    : `Unlock by passing ${state!.progress.quizPassesNeeded} quizzes (${state!.progress.quizPasses}/${state!.progress.quizPassesNeeded})`
                  : itemDesc(it.id)
              }
              badge={
                owned
                  ? isWorn ? (isTh ? "ถอด" : "Take off") : (isTh ? "ใส่" : "Wear")
                  : sweaterLocked ? `🔒 ${it.cost} ${pts}` : `${it.cost} ${pts}`
              }
              badgeTone={owned ? "accent" : "plain"}
              active={isWorn}
              dim={!owned && (sweaterLocked || state!.points < it.cost)}
              disabled={busyId !== null}
              onClick={() =>
                owned
                  ? void handleWear(kind, isWorn ? null : it.id)
                  : void handleBuy(
                      it.id,
                      `${petName} ใส่${itemName(it.id)}แล้ว!`,
                      `${petName} is now wearing the ${itemName(it.id)}!`,
                    )
              }
            />
          );
        })}
      </div>
    );
  }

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
        {/* Top header: inline editable name + close */}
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

        {/* Points hero */}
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
              <span className="text-sm font-bold" style={{ color: "var(--text-secondary)" }}>{pts}</span>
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
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: "#fef3c7", color: "#92400e" }}>
                {specialCoatBadge}
              </span>
            )}
          </div>
        </div>

        {/* Dismiss / turn off */}
        <div className="rounded-xl border px-3 py-2.5 space-y-2 text-xs" style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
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
          <p className="text-[11px] leading-snug" style={{ color: "var(--text-secondary)" }}>
            {isTh
              ? `เคล็ดลับ: แตะหรือคลิกค้างแล้วลากเพื่ออุ้มน้อง ${petName} ย้ายไปวางตรงไหนก็ได้บนหน้าจอ`
              : `Tip: Tap or click and hold to drag — pick ${petName} up and move him anywhere on screen.`}
          </p>
          <p className="text-[11px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
            {isTh
              ? `อยากพักหน้าจอเงียบๆ? ปล่อยน้อง ${petName} ออกมาเล่นใหม่ได้เสมอที่บ้านน้องใน “ตั้งค่า”`
              : `Need a quiet screen? You can always let ${petName} out to play again from his doghouse in Settings.`}
          </p>
        </div>

        {/* Nong Term's tips: where to earn points + how energy works */}
        <div className="rounded-xl border p-3 flex items-start gap-2.5 text-xs" style={{ backgroundColor: "var(--accent-light)", borderColor: "var(--border-light)" }}>
          <NongTerm pose="talk" className="w-14 shrink-0 -mb-3 -mt-1" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold" style={{ color: "var(--accent-text)" }}>
                {isTh ? "คำใบ้จากน้องเทอม" : "Nong Term’s Tips"}
              </div>
              <div className="flex items-center gap-1 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                <button
                  type="button"
                  aria-label={isTh ? "คำใบ้ก่อนหน้า" : "Previous tip"}
                  disabled={tipIdx <= 0}
                  onClick={() => setTipPick(tipIdx - 1)}
                  className="w-6 h-6 rounded-md border disabled:opacity-35"
                  style={{ borderColor: "var(--border)" }}
                >
                  ‹
                </button>
                <span className="tabular-nums">{tipIdx + 1}/{unlocked}</span>
                <button
                  type="button"
                  aria-label={isTh ? "คำใบ้ถัดไป" : "Next tip"}
                  disabled={tipIdx >= unlocked - 1}
                  onClick={() => setTipPick(tipIdx + 1)}
                  className="w-6 h-6 rounded-md border disabled:opacity-35"
                  style={{ borderColor: "var(--border)" }}
                >
                  ›
                </button>
              </div>
            </div>
            <p className="mt-1 leading-relaxed" style={{ color: "var(--text-primary)" }}>{tips[tipIdx]}</p>
          </div>
        </div>

        {/* Streaks & Early-Bird */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl border p-3 space-y-1" style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}>
            <div className="flex items-center justify-between font-semibold">
              <span>{isTh ? "สตรีคอ่านรายสัปดาห์" : "Weekly Study Streak"}</span>
              <span style={{ color: "var(--accent-text)" }}>{state.streak.currentWeeks}w (×{state.streak.multiplier})</span>
            </div>
            <p style={{ color: "var(--text-secondary)" }}>
              {isTh
                ? `สัปดาห์นี้เรียนแล้ว ${state.streak.activeDaysThisWeek}/${state.streak.targetDaysPerWeek} วัน (ครบ 3 วัน +30 แต้ม)`
                : `${state.streak.activeDaysThisWeek}/${state.streak.targetDaysPerWeek} active days this week (+30 pts at 3 days)`}
            </p>
          </div>
          <div className="rounded-xl border p-3 space-y-1.5" style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}>
            <div className="flex items-center justify-between font-semibold">
              <span>{isTh ? "โบนัสพร้อมสอบก่อน 2 สัปดาห์" : "2-Weeks-Ahead Bonus"}</span>
              <span style={{ color: "var(--accent-text)" }}>{state.earlyBird.readyTwoWeeks}/{state.earlyBird.targetCourses}</span>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--border-light)" }}>
              <div className="h-full rounded-full" style={{ width: `${ebPct}%`, background: "linear-gradient(90deg, var(--accent), #facc15)" }} />
            </div>
            <p style={{ color: "var(--text-secondary)" }}>
              {state.earlyBird.claimedTwoWeeks
                ? isTh ? "รับ +150 แต้ม + ข้าวเหนียวมะม่วงไบต์แล้ว!" : "Claimed +150 pts + Mango Sticky-Byte!"
                : isTh ? "+150 แต้ม + ข้าวเหนียวมะม่วงไบต์ฟรี!" : "+150 pts + free Mango Sticky-Byte!"}
            </p>
          </div>
        </div>

        {feedback && (
          <div role="status" className="rounded-xl px-3 py-2 text-xs font-medium border" style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--accent)", color: "var(--accent-text)" }}>
            {feedback}
          </div>
        )}

        {/* Shop tabs: cheapest (Treats, default) -> most expensive (Doghouse) */}
        <div className="space-y-2">
          <div role="tablist" aria-label={isTh ? `ร้านของ ${petName}` : `${petName}’s shop`} className="flex gap-1 overflow-x-auto pb-0.5">
            {SPOT_SHOP_TABS.map((t) => {
              const sel = shopTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={sel}
                  onClick={() => { setShopTab(t.id); setFeedback(null); }}
                  className="rounded-full px-3 min-h-9 text-xs font-semibold whitespace-nowrap border transition-colors"
                  style={{
                    backgroundColor: sel ? "var(--accent)" : "var(--bg-base)",
                    color: sel ? "#fff" : "var(--text-secondary)",
                    borderColor: sel ? "var(--accent)" : "var(--border-light)",
                  }}
                >
                  {isTh ? t.th : t.en}
                </button>
              );
            })}
          </div>

          {shopTab === "treats" && (
            <div className="space-y-2">
              <p className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                {isTh ? `แตะเพื่อป้อนให้ ${petName} ได้ทุกหน้า` : `Tap to feed ${petName} on any screen`}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {state.treats.map((tr) => {
                  const copy = TREAT_COPY[tr.id] ?? { th: tr.id, en: tr.id, descTh: "", descEn: "", dot: "#a78bfa" };
                  const owned = state.pouch[tr.id] ?? 0;
                  const mystery = owned === 0 && state.points < tr.cost;
                  return (
                    <Tile
                      key={tr.id}
                      icon={mystery ? <SpotMysteryIcon /> : <SpotTreatIcon id={tr.id} />}
                      title={isTh ? copy.th : copy.en}
                      desc={isTh ? copy.descTh : copy.descEn}
                      badge={owned > 0 ? `×${owned}` : `${tr.cost} ${pts}`}
                      badgeTone={owned > 0 ? "accent" : "plain"}
                      active={owned > 0}
                      dim={owned === 0 && state.points < tr.cost}
                      disabled={busyId !== null}
                      onClick={() => void handleTreat(tr.id)}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {shopTab === "colors" && (
            <div className="space-y-2">
            <p className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
              {isTh
                ? `สีใหม่ต้องเรียนครบ ${state.progress.colorDaysNeeded} วันนับจากสีล่าสุด — ตอนนี้ ${Math.min(state.progress.colorActiveDays, state.progress.colorDaysNeeded)}/${state.progress.colorDaysNeeded} วัน`
                : `A new color needs ${state.progress.colorDaysNeeded} study days since the last one — now ${Math.min(state.progress.colorActiveDays, state.progress.colorDaysNeeded)}/${state.progress.colorDaysNeeded}.`}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {SPOT_BASE_COAT_OPTIONS.map((opt) => {
                const itemId = `color_${opt.id}`;
                const unlockedColor = !opt.premium || owns(itemId);
                const cooldownLocked = !unlockedColor && state.progress.colorActiveDays < state.progress.colorDaysNeeded;
                const selected = state.baseCoat === opt.id;
                const cost = price(itemId);
                const mystery = !unlockedColor && state.points < cost;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={busyId !== null}
                    onClick={() =>
                      unlockedColor
                        ? void handleColor(opt.id)
                        : void handleBuy(itemId, `${petName} เปลี่ยนเป็นสี${opt.labelTh}แล้ว!`, `${petName} is now ${opt.labelEn}!`)
                    }
                    className="rounded-xl border p-2 flex flex-col items-center gap-1 transition-all hover:scale-[1.02] active:scale-[0.98]"
                    style={{
                      backgroundColor: "var(--bg-base)",
                      borderColor: selected ? "var(--accent)" : "var(--border-light)",
                      boxShadow: selected ? "0 0 0 1px var(--accent)" : undefined,
                      opacity: !unlockedColor && (cooldownLocked || state.points < cost) ? 0.62 : 1,
                    }}
                  >
                    {mystery ? <SpotMysteryIcon /> : <SpotColorIcon coat={opt.id} />}
                    <span className="font-semibold">{isTh ? opt.labelTh : opt.labelEn}</span>
                    <span className="font-mono text-[11px] font-bold" style={{ color: unlockedColor ? "var(--accent-text)" : "var(--text-secondary)" }}>
                      {selected ? (isTh ? "ใช้อยู่" : "In use") : unlockedColor ? (isTh ? "ใช้สีนี้" : "Use") : cooldownLocked ? `🔒 ${cost} ${pts}` : `${cost} ${pts}`}
                    </span>
                  </button>
                );
              })}
            </div>
            </div>
          )}

          {shopTab === "hats" && renderWearables("hat")}
          {shopTab === "costumes" && renderWearables("costume")}

          {shopTab === "doghouse" && (
            <div className="space-y-2 text-xs">
              <p className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                {isTh
                  ? `อัปเกรดบ้านของ ${petName} ทีละระดับ จนเป็นคฤหาสน์น้องหมา — ดูบ้านได้ในหน้า “ตั้งค่า”`
                  : `Upgrade ${petName}’s house one level at a time, all the way to a doggie mansion — see it in Settings.`}
              </p>
              <div className="rounded-xl border p-2.5 space-y-1.5" style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}>
                <div className="font-semibold">{isTh ? "ความคืบหน้าฟีเจอร์หลัก" : "Key feature progress"}</div>
                {state.progress.features.map((f) => {
                  const pct = f.total > 0 ? Math.min(100, Math.round((f.done / f.total) * 100)) : 0;
                  const label = FEATURE_LABEL[f.id];
                  return (
                    <div key={f.id} className="flex items-center gap-2">
                      <span className="w-28 shrink-0">{isTh ? label.th : label.en}</span>
                      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--border-light)" }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "linear-gradient(90deg, var(--accent), #facc15)" }} />
                      </div>
                      <span className="w-16 text-right tabular-nums" style={{ color: "var(--text-secondary)" }}>
                        {f.total > 0 ? `${f.done}/${f.total}` : isTh ? "ยังไม่มี" : "n/a"}
                      </span>
                    </div>
                  );
                })}
              </div>
              {SPOT_HOUSE_LEVELS.map((h) => {
                const itemId = `house_${h.level}`;
                const gate = state.progress.houseGates.find((g) => g.level === h.level);
                const gateMet = h.level < 3 || Boolean(gate?.met);
                const current = state.doghouseLevel === h.level;
                const built = state.doghouseLevel >= h.level;
                const next = state.doghouseLevel + 1 === h.level;
                const cost = h.level === 1 ? 0 : price(itemId);
                const mystery = !built && (state.points < cost || !next);
                return (
                  <div
                    key={h.level}
                    className="rounded-xl border p-2.5 flex items-center gap-3"
                    style={{
                      backgroundColor: "var(--bg-base)",
                      borderColor: current ? "var(--accent)" : "var(--border-light)",
                      boxShadow: current ? "0 0 0 1px var(--accent)" : undefined,
                      opacity: !built && !next ? 0.6 : 1,
                    }}
                  >
                    <div className="shrink-0">
                      {mystery ? <SpotMysteryIcon size="house" /> : <SpotHouseIcon level={h.level} />}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-semibold leading-snug">
                        {isTh ? `ระดับ ${h.level}: ${h.th}` : `Level ${h.level}: ${h.en}`}
                      </div>
                      <div>
                        {built ? (
                          <span className="inline-block font-mono font-bold text-[11px]" style={{ color: "var(--accent-text)" }}>
                            {current ? (isTh ? "บ้านตอนนี้" : "Current") : (isTh ? "มีแล้ว" : "Built")}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() =>
                              void handleBuy(itemId, `อัปเกรดบ้านของ ${petName} เป็น${h.th}แล้ว!`, `${petName}’s house is now a ${h.en}!`)
                            }
                            className="inline-flex items-center rounded-lg px-2.5 py-1 font-semibold"
                            style={{
                              backgroundColor: next && gateMet && state.points >= cost ? "var(--accent)" : "var(--bg-surface)",
                              color: next && gateMet && state.points >= cost ? "#fff" : "var(--text-secondary)",
                              border: next && gateMet && state.points >= cost ? "none" : "1px solid var(--border)",
                              opacity: next && gateMet ? 1 : 0.72,
                            }}
                          >
                            {next && gateMet ? `${cost} ${pts}` : `🔒 ${cost} ${pts}`}
                          </button>
                        )}
                      </div>
                      <div className="leading-snug" style={{ color: "var(--text-secondary)" }}>
                        {isTh ? h.descTh : h.descEn}
                      </div>
                      {gate && !built && (
                        <div className="leading-snug" style={{ color: gate.met ? "var(--accent-text)" : "var(--text-tertiary)" }}>
                          {isTh
                            ? `ต้องถึง ${gate.pct}% ใน ${gate.requiredFeatures} ฟีเจอร์ (ตอนนี้ ${gate.qualifying}/${gate.requiredFeatures})`
                            : `Needs ${gate.pct}% in ${gate.requiredFeatures} features (now ${gate.qualifying}/${gate.requiredFeatures})`}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
