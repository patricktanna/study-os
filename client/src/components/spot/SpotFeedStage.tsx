/**
 * Interactive close-up treat feeding stage for Spot (Robodog):
 * 1. "calling"  -> Close-up treat + speech bubble prompt waiting for the user to click & call Spot
 * 2. "excited"  -> Surprised reaction bubble while on-screen Spot goes nuts and runs closer
 * 3. "closeup"  -> Giant close-up Spot walks right up, takes the treat, and munches happily before his nap
 */
import { useEffect, useState, type CSSProperties } from "react";
import { buildScreenFeedSvg, type SpotCoat } from "./spotArtwork.ts";
import { SPOT_TREAT_NAMES, SpotTreatIcon } from "./SpotTreatIcons.tsx";

export type FeedStagePhase = "calling" | "excited" | "closeup";

type CloseUpBeat = "approach" | "munch" | "exit";

export function SpotFeedStage({
  phase,
  treatId,
  coat,
  hat,
  costume,
  petName,
  isTh,
  onCall,
  onCloseUpDone,
  onSkip,
}: {
  phase: FeedStagePhase;
  treatId: string;
  coat: SpotCoat;
  hat?: string | null;
  costume?: string | null;
  petName: string;
  isTh: boolean;
  onCall: () => void;
  onCloseUpDone: () => void;
  onSkip: () => void;
}) {
  const [beat, setBeat] = useState<CloseUpBeat>("approach");

  useEffect(() => {
    if (phase !== "closeup") {
      setBeat("approach");
      return;
    }
    setBeat("approach");
    const tMunch = window.setTimeout(() => setBeat("munch"), 950);
    const tExit = window.setTimeout(() => setBeat("exit"), 3300);
    const tDone = window.setTimeout(() => onCloseUpDone(), 3850);
    return () => {
      window.clearTimeout(tMunch);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
    };
  }, [phase, onCloseUpDone]);

  const treatLabel = SPOT_TREAT_NAMES[treatId]?.[isTh ? "th" : "en"] ?? treatId;

  if (phase === "closeup") {
    const bubbleText =
      beat === "approach"
        ? isTh
          ? `*วิ่งดุ๊กดิ๊กเข้ามาหา...*`
          : `*bounding closer...*`
        : beat === "munch"
          ? isTh
            ? `*ง่ำๆ เคี้ยวกรุบๆ* อร่อยสุดๆ!! ♥`
            : `*munch munch* SO GOOD!! ♥`
          : isTh
            ? `*อิ่มแปล้* ได้เวลางีบอย่างมีความสุข... ♥`
            : `*content sigh* nap time... ♥`;

    const feedSvg = buildScreenFeedSvg(coat, { phase: beat, hat, costume });

    return (
      <div
        className="pointer-events-auto fixed inset-0 z-40 flex flex-col items-center justify-end overflow-hidden"
        style={{ backgroundColor: "rgba(15, 23, 42, 0.28)" }}
        onClick={onSkip}
        role="presentation"
      >
        {/* Happy speech bubble floating above Spot's giant close-up head */}
        <div
          className="mb-2 px-4 py-2 rounded-2xl shadow-lg border text-sm sm:text-base font-bold animate-bounce"
          style={{
            backgroundColor: "var(--bg-surface, #ffffff)",
            borderColor: "var(--accent)",
            color: "var(--text-primary, #0f172a)",
          }}
        >
          {bubbleText}
        </div>

        <div className="relative flex items-end justify-center w-[min(94vw,76vh)] max-w-[680px]">
          <svg
            viewBox="0 -48 292 318"
            className="w-full h-auto overflow-visible"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: feedSvg }}
          />

          {/* Treat held in front -> munched into bites inside his happy mouth */}
          {beat !== "exit" && (
            <div
              className="pointer-events-none absolute left-1/2 -translate-x-1/2"
              style={{ bottom: "11%" }}
            >
              <div className={beat === "munch" ? "sp-treat-bite" : "sp-treat-bob"}>
                <SpotTreatIcon
                  id={treatId}
                  className="w-24 h-24 sm:w-28 sm:h-28 drop-shadow-2xl"
                />
              </div>
            </div>
          )}

          {/* Happy hearts, sparkles & crunchy crumbs popping around his muzzle while munching */}
          {beat === "munch" && (
            <div className="pointer-events-none absolute left-1/2 bottom-[24%] -translate-x-1/2">
              {[
                { glyph: "♥", dx: "-74px", dy: "-64px", delay: "0s", color: "#f43f5e" },
                { glyph: "✨", dx: "72px", dy: "-58px", delay: ".18s", color: "#fbbf24" },
                { glyph: "♥", dx: "54px", dy: "-92px", delay: ".36s", color: "#fb7185" },
                { glyph: "✦", dx: "-52px", dy: "-96px", delay: ".5s", color: "#fde047" },
                { glyph: "●", dx: "-86px", dy: "-18px", delay: ".24s", color: "#fbbf24" },
                { glyph: "●", dx: "88px", dy: "-22px", delay: ".42s", color: "#f59e0b" },
              ].map((p, idx) => (
                <span
                  key={idx}
                  className="sp-crumb-pop absolute text-lg sm:text-xl font-bold select-none"
                  style={
                    {
                      "--dx": p.dx,
                      "--dy": p.dy,
                      animationDelay: p.delay,
                      color: p.color,
                    } as CSSProperties
                  }
                >
                  {p.glyph}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Phases "calling" & "excited": close-up treat on screen with clickable speech bubble calling Spot
  const isCalling = phase === "calling";
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex flex-col items-center justify-center p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.34)", backdropFilter: "blur(2px)" }}
    >
      <button
        type="button"
        onClick={onSkip}
        aria-label={isTh ? "ข้าม" : "Skip"}
        className="absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold border shadow-sm"
        style={{
          backgroundColor: "var(--bg-surface, #ffffff)",
          borderColor: "var(--border-light)",
          color: "var(--text-secondary)",
        }}
      >
        ×
      </button>

      <button
        type="button"
        disabled={!isCalling}
        onClick={onCall}
        className="group relative flex flex-col items-center gap-3 p-6 rounded-3xl transition-transform active:scale-95 focus:outline-none"
      >
        {/* Speech bubble calling Spot (or Spot's excited reaction once clicked) */}
        <div
          className="relative rounded-2xl px-5 py-3 shadow-xl border-2 text-center max-w-xs transition-all"
          style={{
            backgroundColor: isCalling ? "var(--bg-surface, #ffffff)" : "#fef3c7",
            borderColor: isCalling ? "var(--accent)" : "#f59e0b",
            color: isCalling ? "var(--text-primary, #0f172a)" : "#78350f",
          }}
        >
          <div className="text-sm sm:text-base font-extrabold leading-snug">
            {isCalling
              ? isTh
                ? `${petName} มาเร็ว! กิน${treatLabel}กัน!`
                : `Here ${petName}! Want a ${treatLabel}?`
              : isTh
                ? `!! โฮ่ง โฮ่ง !! *กำลังพุ่งมา!*`
                : `!! *WOOF WOOF* !!`}
          </div>
          {isCalling && (
            <div
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white shadow-sm group-hover:scale-105 transition-transform"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {isTh ? `แตะขนมเพื่อเรียก${petName}` : `Tap treat to call ${petName}!`}
            </div>
          )}
          {/* Bubble pointer tail toward the close-up treat */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 -bottom-2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 border-r-2 border-b-2"
            style={{
              backgroundColor: isCalling ? "var(--bg-surface, #ffffff)" : "#fef3c7",
              borderColor: isCalling ? "var(--accent)" : "#f59e0b",
            }}
          />
        </div>

        {/* Close-up appetizing treat glow & large crisp SVG */}
        <div
          className={`relative rounded-full p-5 shadow-2xl border-2 transition-transform ${
            isCalling ? "sp-treat-bob group-hover:scale-105" : "sp-treat-shake"
          }`}
          style={{
            background: "radial-gradient(circle, rgba(254,243,199,0.92) 0%, rgba(253,230,138,0.45) 70%, rgba(255,255,255,0.15) 100%)",
            borderColor: "rgba(250, 204, 21, 0.75)",
          }}
        >
          <SpotTreatIcon id={treatId} className="w-28 h-28 sm:w-36 sm:h-36 drop-shadow-xl" />
          <span aria-hidden="true" className="absolute -top-1 right-2 text-lg">✨</span>
          <span aria-hidden="true" className="absolute bottom-2 left-1 text-base">✨</span>
        </div>

        <span
          className="text-xs font-semibold px-3 py-1 rounded-full shadow-sm"
          style={{
            backgroundColor: "rgba(15, 23, 42, 0.72)",
            color: "#f8fafc",
          }}
        >
          {treatLabel}
        </span>
      </button>
    </div>
  );
}
