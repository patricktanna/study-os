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
import { coatPalette, injectSpotCss, type SpotCoat } from "./spotArtwork.ts";

function LiteralDoghouseSvg({
  inside,
  settleIn,
  coat,
  petName,
  sweaterOn,
}: {
  inside: boolean;
  settleIn: boolean;
  coat: SpotCoat;
  petName: string;
  sweaterOn: boolean;
}) {
  const c = coatPalette(coat);
  const signText = petName.trim() || "Spot";
  const signFont = signText.length > 9 ? 7.2 : signText.length > 6 ? 8.4 : 9.6;
  const bowlLabel = signText.length > 8 ? signText.slice(0, 8) : signText;
  const bowlFont = bowlLabel.length > 6 ? 4.4 : 5.4;

  return (
    <svg viewBox="0 0 280 185" className="w-64 sm:w-72 h-auto select-none overflow-visible" aria-hidden="true">
      <defs>
        <radialGradient id="dh-warm-interior" cx="50%" cy="55%" r="55%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity={inside ? 0.55 : 0.2} />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dh-roof-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#3730a3" />
        </linearGradient>
        <linearGradient id="dh-wall-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f5f3ff" />
          <stop offset="100%" stopColor="#ddd6fe" />
        </linearGradient>
        <linearGradient id="dh-grass-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4ade80" stopOpacity=".45" />
          <stop offset="100%" stopColor="#16a34a" stopOpacity=".12" />
        </linearGradient>
      </defs>

      {/* Soft grass hill & tiny flowers under the doghouse */}
      <ellipse cx="140" cy="166" rx="126" ry="16" fill="url(#dh-grass-grad)" />
      <path d="M44,162 Q40,152 36,156 M46,162 Q49,151 54,155" fill="none" stroke="#22c55e" strokeWidth="2.2" strokeLinecap="round" opacity=".7" />
      <path d="M234,161 Q230,151 226,155 M236,161 Q239,150 244,154" fill="none" stroke="#22c55e" strokeWidth="2.2" strokeLinecap="round" opacity=".7" />
      <circle cx="48" cy="153" r="2.6" fill="#fde047" opacity=".85" />
      <circle cx="230" cy="154" r="2.4" fill="#f472b6" opacity=".8" />

      {/* Doghouse wooden walls & warm siding */}
      <path d="M62,76 L218,76 L218,164 Q218,168 214,168 L66,168 Q62,168 62,164 Z" fill="url(#dh-wall-grad)" stroke="#a5b4fc" strokeWidth="2" />
      <path d="M74,76 L140,30 L206,76 Z" fill="url(#dh-wall-grad)" />
      {/* Subtle wood planks */}
      {[96, 118, 140].map((y) => (
        <line key={y} x1="64" y1={y} x2="216" y2={y} stroke="#c4b5fd" strokeWidth="1.2" opacity=".52" />
      ))}

      {/* Sloped pitched roof with overhanging eaves & golden trim */}
      <path
        d="M38,84 L140,16 L242,84 L228,93 L140,34 L52,93 Z"
        fill="url(#dh-roof-grad)"
        stroke="#312e81"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M46,87 L140,24 L234,87" fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {/* Cute little golden roof ridge orb */}
      <circle cx="140" cy="16" r="5" fill="#fbbf24" stroke="#b45309" strokeWidth="1.4" />

      {/* Engraved custom nameplate above doorway */}
      <rect x="92" y="54" width="96" height="22" rx="11" fill="#fef3c7" stroke="#d97706" strokeWidth="1.8" />
      <circle cx="100" cy="65" r="1.8" fill="#d97706" />
      <circle cx="180" cy="65" r="1.8" fill="#d97706" />
      <text x="140" y="68.5" textAnchor="middle" fontSize={signFont} fontWeight="800" fill="#92400e">
        {signText}
      </text>

      {/* Deep arched doorway */}
      <path d="M98,168 L98,118 A42,38 0 0 1 182,118 L182,168 Z" fill="#171433" stroke="#6366f1" strokeWidth="2" />
      <ellipse cx="140" cy="136" rx="38" ry="30" fill="url(#dh-warm-interior)" />

      {inside ? (
        /* Spot lying down INSIDE the doghouse, front paws stretched forward, looking UP at the user! */
        <g transform="translate(140, 166)">
          <g className={settleIn ? "dh-settle-in" : undefined}>
          {/* Soft floor shadow inside doorway */}
          <ellipse cx="0" cy="-1" rx="32" ry="4.5" fill="#09071a" opacity=".55" />

          {/* Antenna tail wagging slowly behind him */}
          <g transform="translate(-22, -16)">
            <g className="sp-tail">
              <path d="M0,0 Q-9,-10 -6,-19" fill="none" stroke={c.peri} strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="-6" cy="-21" r="3.4" fill={c.amb} />
            </g>
          </g>

          {/* Lying-down pebble torso */}
          <rect x="-25" y="-22" width="46" height="19" rx="9.5" fill={c.lav} />
          <path d="M-23,-10 Q-20,-3 -12,-3 H12 Q18,-3 20,-10 Q10,-6 -2,-6 Q-14,-6 -23,-10 Z" fill={c.peri} />
          <rect x="-9" y="-22" width="7.5" height="15" fill={c.cream} />

          {/* Optional cozy knitted name sweater */}
          {sweaterOn && (
            <>
              <rect x="-18" y="-22.6" width="29" height="19.6" rx="5" fill="#be185d" stroke="#fbcfe8" strokeWidth="1" />
              <rect x="-18" y="-22.6" width="3.5" height="19.6" rx="1.4" fill="#fef3c7" />
              <rect x="7.5" y="-22.6" width="3.5" height="19.6" rx="1.4" fill="#fef3c7" />
            </>
          )}

          {/* TWO FRONT PAWS stretched straight forward out the doorway! */}
          <g>
            {/* Left front leg + paw stretched forward */}
            <rect x="-18" y="-9.5" width="12" height="7" rx="3.4" fill={c.peri} />
            <ellipse cx="-14" cy="-2.2" rx="7.6" ry="4.2" fill={c.lav} stroke={c.shade} strokeWidth="1.2" />
            <line x1="-17" y1="-1" x2="-17" y2="-3.6" stroke={c.shade} strokeWidth="1" strokeLinecap="round" />
            <line x1="-13.5" y1="-0.8" x2="-13.5" y2="-3.8" stroke={c.shade} strokeWidth="1" strokeLinecap="round" />
            {/* Right front leg + paw stretched forward */}
            <rect x="6" y="-9.5" width="12" height="7" rx="3.4" fill={c.peri} />
            <ellipse cx="14" cy="-2.2" rx="7.6" ry="4.2" fill={c.lav} stroke={c.shade} strokeWidth="1.2" />
            <line x1="13.5" y1="-0.8" x2="13.5" y2="-3.8" stroke={c.shade} strokeWidth="1" strokeLinecap="round" />
            <line x1="17" y1="-1" x2="17" y2="-3.6" stroke={c.shade} strokeWidth="1" strokeLinecap="round" />
          </g>

          {/* Amber collar & tag resting between his paws */}
          <path d="M-11,-17 Q0,-10 11,-17" fill="none" stroke={c.amb} strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="0" cy="-12" r="3" fill={c.amb} />

          {/* Front-facing head tilted slightly UP, looking right up at the user! */}
          <g transform="translate(0, -14)">
            {/* Perked floppy dark-violet ears */}
            <path d="M-18,-22 Q-29,-22 -28,-8 Q-27,0 -19,-2 Q-14,-8 -15,-18 Z" fill={c.shade} />
            <path d="M18,-22 Q29,-22 28,-8 Q27,0 19,-2 Q14,-8 15,-18 Z" fill={c.peri} />
            {/* Round pebble head */}
            <rect x="-18.5" y="-28" width="37" height="27" rx="13" fill={c.lav} />
            {/* Dark visor positioned slightly high for upward gaze */}
            <rect x="-13.5" y="-24" width="27" height="14.5" rx="6.8" fill={c.ink} />
            {/* Big hopeful glowing amber eyes looking UP toward the user! */}
            <g className="sp-eye">
              <circle cx="-5.5" cy="-18.5" r="3.4" fill={c.amb} />
              <circle cx="-4.4" cy="-19.8" r="1.2" fill="#fffbeb" />
              <circle cx="5.5" cy="-18.5" r="3.4" fill={c.amb} />
              <circle cx="6.6" cy="-19.8" r="1.2" fill="#fffbeb" />
            </g>
            {/* Subtle rosy cheeks & hopeful little smile */}
            <circle cx="-11.5" cy="-9.5" r="2.2" fill="#fb7185" opacity=".45" />
            <circle cx="11.5" cy="-9.5" r="2.2" fill="#fb7185" opacity=".45" />
            <path d="M-3,-7.6 Q0,-5.4 3,-7.6" fill="none" stroke={c.shade} strokeWidth="1.4" strokeLinecap="round" />
          </g>
          </g>
        </g>
      ) : (
        /* Spot is OUT playing — happy paw prints trailing out across the grass! */
        <g opacity=".78">
          {[
            [140, 159, "#a5b4fc"],
            [162, 168, "#818cf8"],
            [188, 172, "#6366f1"],
            [214, 168, "#4f46e5"],
          ].map(([px, py, col], i) => (
            <g key={i} transform={`translate(${px}, ${py}) rotate(${i * 7 - 8})`}>
              <circle cx="0" cy="0" r="3.2" fill={col as string} />
              <circle cx="-3.6" cy="-3.8" r="1.4" fill={col as string} />
              <circle cx="0" cy="-4.8" r="1.4" fill={col as string} />
              <circle cx="3.6" cy="-3.8" r="1.4" fill={col as string} />
            </g>
          ))}
        </g>
      )}

      {/* Engraved dogfood bowl sitting right beside the doghouse */}
      <g transform="translate(46, 152)">
        <ellipse cx="0" cy="13" rx="18" ry="4" fill="#0f172a" opacity=".18" />
        <path d="M-16,0 L16,0 L13,12 L-13,12 Z" fill="#312e81" stroke="#38bdf8" strokeWidth="1.5" />
        <circle cx="-4" cy="-1.6" r="2.6" fill="#facc15" />
        <circle cx="2" cy="-2.2" r="2.5" fill="#fb923c" />
        <circle cx="6.5" cy="-1.2" r="2.2" fill="#34d399" />
        <text x="0" y="9" textAnchor="middle" fontSize={bowlFont} fontWeight="800" fill="#fef3c7">
          {bowlLabel}
        </text>
      </g>
    </svg>
  );
}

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
    // Exact doorway threshold coordinates inside viewBox="0 0 280 185": (140, 166)
    return { originX: r.left + r.width * 0.5, originY: r.top + r.height * (166 / 185) };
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
        className="group relative flex flex-col items-center cursor-pointer transition-transform hover:scale-[1.03] active:scale-[0.98] focus:outline-none"
      >
        <LiteralDoghouseSvg
          inside={!isOutPlaying && !enteringHouse}
          settleIn={justSettled}
          coat={spot.state.activeCoat}
          petName={petName}
          sweaterOn={spot.state.sweaterOn}
        />
      </button>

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
