/**
 * Your companion pup's cozy Doghouse section — sits quietly at the very bottom of Settings below
 * all other controls so students can rename their pup, send him into his doghouse, or let him
 * back out to play anytime.
 */
import { useEffect, useState } from "react";
import { useT } from "../../i18n.tsx";
import { useSpotOptional } from "./SpotContext.tsx";
import { coatPalette } from "./spotArtwork.ts";

function DoghouseIllustration({
  sleeping,
  coat,
  petName,
  sweaterOn,
}: {
  sleeping: boolean;
  coat: "silver" | "gold" | "aurora";
  petName: string;
  sweaterOn: boolean;
}) {
  const c = coatPalette(coat);
  const signText = petName.trim() || "Spot";
  const signFont = signText.length > 9 ? 6.2 : signText.length > 6 ? 7.2 : 8.4;
  return (
    <svg viewBox="0 0 180 132" className="w-36 sm:w-40 h-auto shrink-0 select-none" aria-hidden="true">
      <defs>
        <radialGradient id="dh-glow" cx="50%" cy="55%" r="55%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity={sleeping ? 0.55 : 0.25} />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="dh-roof" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#4338ca" />
        </linearGradient>
        <linearGradient id="dh-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ede9fe" />
          <stop offset="100%" stopColor="#ddd6fe" />
        </linearGradient>
      </defs>

      {/* Soft grass base */}
      <ellipse cx="90" cy="118" rx="76" ry="10" fill="#22c55e" opacity=".22" />

      {/* Doghouse body */}
      <rect x="34" y="54" width="112" height="64" rx="8" fill="url(#dh-wall)" stroke="#a5b4fc" strokeWidth="1.6" />
      <line x1="36" y1="74" x2="144" y2="74" stroke="#c4b5fd" strokeWidth="1" opacity=".55" />
      <line x1="36" y1="94" x2="144" y2="94" stroke="#c4b5fd" strokeWidth="1" opacity=".55" />

      {/* Cozy pitched roof with warm amber trim */}
      <path d="M18,62 L90,14 L162,62 L152,68 L90,26 L28,68 Z" fill="url(#dh-roof)" stroke="#312e81" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M24,64 L90,20 L156,64" fill="none" stroke="#fbbf24" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

      {/* Custom engraved nameplate above the arch */}
      <rect x="52" y="40" width="76" height="17" rx="8.5" fill="#fef3c7" stroke="#d97706" strokeWidth="1.4" />
      <text x="90" y="51.4" textAnchor="middle" fontSize={signFont} fontWeight="800" fill="#92400e">
        {signText}
      </text>

      {/* Arched doorway */}
      <path d="M62,118 L62,84 A28,26 0 0 1 118,84 L118,118 Z" fill="#1e1b4b" />
      <ellipse cx="90" cy="96" rx="28" ry="22" fill="url(#dh-glow)" />

      {sleeping ? (
        <g transform="translate(88, 114) scale(1.15)">
          <rect x="-13" y="-12" width="22" height="10" rx="5" fill={c.lav} />
          <rect x="-5" y="-12" width="4.2" height="8" fill={c.cream} />
          {sweaterOn && (
            <>
              <rect x="-10" y="-12.3" width="14" height="10.4" rx="2.6" fill="#be185d" stroke="#fbcfe8" strokeWidth=".55" />
              <rect x="-10" y="-12.3" width="1.8" height="10.4" rx=".8" fill="#fef3c7" />
              <rect x="2.2" y="-12.3" width="1.8" height="10.4" rx=".8" fill="#fef3c7" />
            </>
          )}
          <rect x="1" y="-21" width="14.5" height="13" rx="6.2" fill={c.lav} />
          <rect x="5.4" y="-18.6" width="9.2" height="6.8" rx="3.2" fill={c.ink} />
          <path d="M7.2,-15 Q8.4,-13.7 9.6,-15 M11,-15 Q12.2,-13.7 13.4,-15" fill="none" stroke={c.amb} strokeWidth="1.25" strokeLinecap="round" />
          <path d="M3.2,-19.8 Q0,-20 -0.4,-15.6 Q-0.6,-12 1.4,-10.8 Q4,-12.5 4.8,-16.6 Z" fill={c.shade} />
          <circle cx="3.8" cy="-8.6" r="1.6" fill={c.amb} />
          <text x="15" y="-24" fontSize="9" fontWeight="700" fill="#fde68a">z</text>
          <text x="21" y="-31" fontSize="11" fontWeight="700" fill="#c4b5fd">Z</text>
        </g>
      ) : (
        <g opacity=".72">
          <circle cx="90" cy="112" r="2.6" fill="#a5b4fc" />
          <circle cx="86.5" cy="108.5" r="1.1" fill="#a5b4fc" />
          <circle cx="90" cy="107.6" r="1.1" fill="#a5b4fc" />
          <circle cx="93.5" cy="108.5" r="1.1" fill="#a5b4fc" />

          <circle cx="110" cy="120" r="2.6" fill="#818cf8" />
          <circle cx="107" cy="116.5" r="1.1" fill="#818cf8" />
          <circle cx="110.5" cy="115.8" r="1.1" fill="#818cf8" />
          <circle cx="113.5" cy="117" r="1.1" fill="#818cf8" />

          <circle cx="132" cy="123" r="2.4" fill="#6366f1" />
          <circle cx="129.2" cy="119.8" r="1" fill="#6366f1" />
          <circle cx="132.5" cy="119.2" r="1" fill="#6366f1" />
          <circle cx="135.2" cy="120.2" r="1" fill="#6366f1" />
        </g>
      )}

      {/* Little potted plant beside the doghouse */}
      <path d="M148,118 L151,105 L163,105 L166,118 Z" fill="#d97706" />
      <path d="M157,105 Q150,95 147,99 M157,105 Q158,92 163,95 M157,105 Q164,97 168,101" fill="none" stroke="#16a34a" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function SpotDoghouseCard() {
  const { lang } = useT();
  const isTh = lang === "th";
  const spot = useSpotOptional();
  const [busy, setBusy] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(spot?.state?.petName ?? "Spot");
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (spot?.state?.petName) setDraftName(spot.state.petName);
  }, [spot?.state?.petName]);

  if (!spot?.state?.available) return null;

  const petName = spot.state.petName || "Spot";
  const isOutPlaying = spot.state.enabled && !spot.dismissedForSession;
  const isSessionPaused = spot.state.enabled && spot.dismissedForSession;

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

  async function handleLetOut() {
    setBusy(true);
    try {
      if (!spot!.state!.enabled) {
        await spot!.setEnabled(
          true,
          isTh ? `ปล่อยน้อง ${petName} ออกมาเล่นแล้ว!` : `${petName} bounded out of his doghouse to play!`,
        );
      } else {
        spot!.wakeFromSession();
        spot!.showToast(
          isTh ? `ปล่อยน้อง ${petName} ออกมาเล่นแล้ว!` : `${petName} bounded out of his doghouse to play!`,
          3500,
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleTurnOff() {
    setBusy(true);
    try {
      await spot!.setEnabled(
        false,
        isTh
          ? `เรียกน้อง ${petName} เข้าบ้านพักแล้ว ปล่อยออกมาเล่นใหม่ได้เสมอที่นี่!`
          : `${petName} is tucked into his doghouse — you can let him out to play again anytime here!`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="settings-spot-doghouse"
      className="rounded-2xl border px-4 py-4 sm:px-5 sm:py-5 space-y-3"
      style={{
        background: "linear-gradient(180deg, var(--bg-surface) 0%, color-mix(in srgb, var(--accent-light) 45%, var(--bg-surface)) 100%)",
        borderColor: "var(--border-light)",
        boxShadow: "var(--shadow-sm)",
      }}
    >
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <DoghouseIllustration
          sleeping={!isOutPlaying}
          coat={spot.state.activeCoat}
          petName={petName}
          sweaterOn={spot.state.sweaterOn}
        />
        <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <h2 className="font-bold text-base" style={{ color: "var(--text-primary)" }}>
              {isTh ? `บ้านของน้อง ${petName}` : `${petName}’s Doghouse`}
            </h2>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: isOutPlaying ? "var(--accent-light)" : "var(--bg-base)",
                color: isOutPlaying ? "var(--accent-text)" : "var(--text-secondary)",
              }}
            >
              {isOutPlaying
                ? isTh ? "กำลังวิ่งเล่นอยู่ข้างนอก" : "Out playing"
                : isSessionPaused
                  ? isTh ? "พักอยู่ในบ้าน (รอบนี้)" : "Resting for this session"
                  : isTh ? "หลับอยู่ในบ้าน (ปิดอยู่)" : "Tucked inside (off)"}
            </span>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {isOutPlaying
              ? isTh
                ? `น้อง ${petName} และฉากหลังสบายตากำลังเปิดใช้งานอยู่ แตะที่ตัวน้องเพื่อเปิดกระเป๋าขนม หรือเรียกน้องเข้าบ้านได้ทุกเมื่อ`
                : `${petName} and cozy Thai backdrops are currently active. Tap ${petName} anytime for treats, or call him into his doghouse whenever you want a quiet screen.`
              : isTh
                ? `น้อง ${petName} กำลังนอนพักอยู่ในบ้านอย่างสงบ กดปุ่มด้านล่างเพื่อปล่อยน้องออกมาวิ่งเล่นเป็นเพื่อนอ่านหนังสือได้ทุกเมื่อ`
                : `${petName} is resting quietly inside his doghouse. Whenever you’d like company while studying, let him out to play again!`}
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
            {!isOutPlaying ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLetOut()}
                className="rounded-xl px-4 min-h-11 text-sm font-semibold transition-transform active:scale-[0.98]"
                style={{ backgroundColor: "var(--accent)", color: "#fff" }}
              >
                {isTh ? `ปล่อยน้อง ${petName} ออกมาเล่น` : `Let ${petName} out to play`}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    spot.dismissForSession(
                      isTh
                        ? `ให้น้อง ${petName} เข้าบ้านพักรอบนี้แล้ว แวะมาปล่อยออกได้เสมอที่นี่!`
                        : `${petName} is resting in his doghouse for this session — come let him out anytime here!`,
                    )
                  }
                  className="rounded-xl border px-3.5 min-h-11 text-xs font-semibold"
                  style={{ borderColor: "var(--border)", color: "var(--text-primary)", backgroundColor: "var(--bg-surface)" }}
                >
                  {isTh ? "ให้พักรอบนี้" : "Rest for this session"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTurnOff()}
                  className="rounded-xl border px-3.5 min-h-11 text-xs font-medium"
                  style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
                >
                  {isTh ? "เรียกเข้าบ้าน (ปิด)" : "Send to doghouse (Turn off)"}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingName((v) => !v);
                setNameError(null);
              }}
              className="rounded-xl border px-3 min-h-11 text-xs font-medium"
              style={{ borderColor: "var(--border)", color: "var(--accent-text)" }}
            >
              {isTh ? "เปลี่ยนชื่อน้อง" : "Rename pup"}
            </button>
          </div>
        </div>
      </div>

      {editingName && (
        <form
          onSubmit={(e) => void handleSaveName(e)}
          className="rounded-xl border p-3 space-y-2 text-xs"
          style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border-light)" }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={draftName}
              maxLength={18}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={isTh ? "ตั้งชื่อน้อง (สูงสุด 12 ตัวอักษร)" : "Pup’s name (max 12 chars)"}
              className="flex-1 min-w-[10rem] rounded-lg border px-3 min-h-10 text-sm"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-primary)" }}
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg px-3.5 min-h-10 text-xs font-semibold"
              style={{ backgroundColor: "var(--accent)", color: "#fff" }}
            >
              {isTh ? "บันทึกชื่อ" : "Save name"}
            </button>
          </div>
          <p className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
            {isTh
              ? "ชื่อจะแสดงบนป้ายบ้าน ชามอาหาร และเสื้อไหมพรมของน้อง (สูงสุด 12 ตัวอักษร)"
              : "Shown on his doghouse nameplate, food bowl, and cozy name sweater (12 chars max)."}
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
    </section>
  );
}
