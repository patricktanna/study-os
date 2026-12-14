/**
 * A literal illustrated Doghouse sitting quietly at the very bottom of Settings (below all
 * other settings).
 *
 * - When Spot is OFF / resting: Spot lies down inside the doorway, front paws stretched forward,
 *   gazing hopefully up at the user. Tap the doghouse to let him out — he bursts straight out
 *   and excitedly zooms around the Settings screen for ~5 seconds before returning to normal!
 * - When Spot is ON: the doorway is open with paw prints trailing out onto the grass. Tap the
 *   doghouse to call him back inside.
 */
import { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n.tsx";
import { resolvePetName, useSpotOptional } from "./SpotContext.tsx";
import { injectSpotCss } from "./spotArtwork.ts";
import { SpotDoghouseArt, doghouseMetrics } from "./SpotDoghouseArt.tsx";
import { houseLevelCopy } from "./spotWardrobe.ts";

export function SpotDoghouseCard() {
  const { lang } = useT();
  const isTh = lang === "th";
  const spot = useSpotOptional();
  const houseRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [enteringHouse, setEnteringHouse] = useState(false);
  const [justSettled, setJustSettled] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(resolvePetName(spot?.state?.petName, lang));
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    injectSpotCss();
  }, []);

  useEffect(() => {
    if (spot?.state?.petName) setDraftName(resolvePetName(spot.state.petName, lang));
  }, [spot?.state?.petName, lang]);

  if (!spot?.state?.available) return null;

  const petName = resolvePetName(spot.state.petName, lang);
  const isOutPlaying = spot.state.enabled && !spot.dismissedForSession;

  function doghouseOrigin(): { originX: number; originY: number } {
    const r = houseRef.current?.getBoundingClientRect();
    if (!r) return { originX: window.innerWidth / 2, originY: window.innerHeight - 60 };
    const { vbY, vbH } = doghouseMetrics(spot?.state?.doghouseLevel ?? 1);
    return { originX: r.left + r.width * 0.5, originY: r.top + r.height * ((166 - vbY) / vbH) };
  }

  async function handleToggleHouse() {
    if (busy) return;
    setBusy(true);
    try {
      const origin = doghouseOrigin();
      if (!isOutPlaying) {
        setEnteringHouse(false);
        setJustSettled(false);
        if (!spot!.state!.enabled) {
          await spot!.setEnabled(
            true,
            isTh ? `${petName} ดีใจวิ่งออกจากบ้านมาเล่นแล้ว!` : `${petName} bounded out to play!`,
          );
        } else {
          spot!.wakeFromSession();
          spot!.showToast(
            isTh ? `${petName} ดีใจวิ่งออกจากบ้านมาเล่นแล้ว!` : `${petName} bounded out to play!`,
            3400,
          );
        }
        // Bound straight OUT of the doghouse doorway and zoom around Settings!
        spot!.triggerCommand({ kind: "letOut", originX: origin.originX, originY: origin.originY });
      } else {
        setEnteringHouse(true);
        setJustSettled(false);
        let settled = false;
        const finishEnter = () => {
          if (settled) return;
          settled = true;
          setEnteringHouse(false);
          setJustSettled(true);
        };
        // Trigger smooth trot INTO the doghouse doorway BEFORE disabling so Spot stays animated until tucked inside
        spot!.triggerCommand({
          kind: "goInside",
          targetX: origin.originX,
          targetY: origin.originY,
          onEntered: finishEnter,
        });
        await spot!.setEnabled(
          false,
          isTh
            ? `เรียก ${petName} เข้าบ้านแล้ว แตะที่บ้านหมาเพื่อปล่อยน้องออกมาเล่นได้เสมอ!`
            : `${petName} ran back into his doghouse — tap the doghouse anytime to let him back out!`,
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNameError(null);
    const res = await spot!.renamePet(draftName);
    setBusy(false);
    if (res.ok) {
      setEditingName(false);
      spot!.showToast(
        isTh ? `ตั้งชื่อน้องเป็น “${draftName.trim()}” แล้ว!` : `Renamed your pup to “${draftName.trim()}”!`,
        3200,
      );
    } else {
      setNameError(isTh ? (res.errorTh ?? "ตั้งชื่อนี้ไม่ได้ค่ะ") : (res.errorEn ?? "Cannot use that name."));
    }
  }

  return (
    <div id="settings-spot-doghouse" className="pt-4 pb-6 flex flex-col items-center text-center space-y-2.5">
      {/* Literal clickable illustrated Doghouse — no card box chrome! */}
      <button
        ref={houseRef}
        type="button"
        disabled={busy}
        onClick={() => void handleToggleHouse()}
        aria-label={
          isOutPlaying
            ? isTh ? `เรียกน้อง ${petName} เข้าบ้านหมา (ปิด)` : `Call ${petName} into his doghouse (turn off)`
            : isTh ? `ปล่อยน้อง ${petName} ออกจากบ้านหมาไปเล่น (เปิด)` : `Let ${petName} out of his doghouse to play (turn on)`
        }
        className="group relative flex flex-col items-center w-full cursor-pointer transition-transform hover:scale-[1.03] active:scale-[0.98] focus:outline-none"
      >
        <SpotDoghouseArt
          level={spot.state.doghouseLevel}
          inside={!isOutPlaying && !enteringHouse}
          settleIn={justSettled}
          coat={spot.state.activeCoat}
          petName={petName}
          hat={spot.state.wornHat}
          costume={spot.state.wornCostume}
        />
      </button>

      <p className="text-[11px] font-semibold" style={{ color: "var(--accent-text)" }}>
        {isTh
          ? `ระดับ ${spot.state.doghouseLevel}/5 · ${houseLevelCopy(spot.state.doghouseLevel).th}`
          : `Level ${spot.state.doghouseLevel}/5 · ${houseLevelCopy(spot.state.doghouseLevel).en}`}
      </p>

      {/* Crisp minimal caption + toggle & rename links right underneath */}
      <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
        {!isOutPlaying
          ? isTh
            ? `${petName} นอนมองรออยู่ในบ้าน — แตะที่บ้านเพื่อปล่อยน้องออกมาเล่น!`
            : `${petName} is waiting inside — tap the doghouse to let him out to play!`
          : isTh
            ? `${petName} ออกไปวิ่งเล่นอยู่ — แตะที่บ้านเพื่อเรียกน้องกลับเข้าบ้าน`
            : `${petName} is out playing — tap the doghouse to call him back inside.`}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleToggleHouse()}
          className="rounded-full px-4 min-h-10 font-semibold transition-transform active:scale-95"
          style={
            !isOutPlaying
              ? { backgroundColor: "var(--accent)", color: "#fff" }
              : { border: "1px solid var(--border)", color: "var(--text-secondary)", backgroundColor: "var(--bg-surface)" }
          }
        >
          {!isOutPlaying
            ? isTh ? `ปล่อย ${petName} ออกมาเล่น` : `Let ${petName} out to play`
            : isTh ? `เรียก ${petName} เข้าบ้าน (ปิด)` : `Call ${petName} inside (Turn off)`}
        </button>
        <button
          type="button"
          onClick={() => {
            setEditingName((v) => !v);
            setNameError(null);
          }}
          className="rounded-full border px-3.5 min-h-10 font-medium"
          style={{ borderColor: "var(--border)", color: "var(--accent-text)", backgroundColor: "var(--bg-surface)" }}
        >
          {isTh ? "เปลี่ยนชื่อน้อง" : "Rename"}
        </button>
      </div>

      {editingName && (
        <form
          onSubmit={(e) => void handleSaveName(e)}
          className="w-full max-w-md rounded-2xl border p-3.5 space-y-2 text-xs text-left"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={draftName}
              maxLength={18}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={isTh ? "ตั้งชื่อน้อง (สูงสุด 12 ตัวอักษร)" : "Pup’s name (max 12 chars)"}
              className="flex-1 min-w-[10rem] rounded-lg border px-3 min-h-10 text-sm"
              style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-primary)" }}
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg px-3.5 min-h-10 text-xs font-semibold"
              style={{ backgroundColor: "var(--accent)", color: "#fff" }}
            >
              {isTh ? "บันทึก" : "Save"}
            </button>
          </div>
          <p className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
            {isTh
              ? "ชื่อจะแสดงบนป้ายบ้านหมา ชามอาหาร และเสื้อไหมพรมของน้อง (สูงสุด 12 ตัวอักษร)"
              : "Appears on his doghouse nameplate, food bowl, and cozy name sweater (12 chars max)."}
          </p>
          {nameError && (
            <p
              role="alert"
              className="rounded-lg border px-3 py-2 text-xs leading-relaxed"
              style={{ backgroundColor: "var(--warning-bg)", borderColor: "var(--warning)", color: "var(--text-primary)" }}
            >
              {nameError}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
