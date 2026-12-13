/**
 * Lightweight inline chrome for Spot (points pill in the top bar + floating status toast).
 * Intentionally avoids importing spotArtwork.ts or SpotPouchDrawer.tsx so the main bundle
 * stays small and heavy Spot/Scenery chunks lazy-load only after initial content renders.
 */
import { useT } from "../../i18n.tsx";
import { resolvePetName, useSpot } from "./SpotContext.tsx";

const COAT_DOT: Record<string, string> = {
  silver: "#a78bfa",
  sky: "#60a5fa",
  mint: "#34d399",
  peach: "#fb923c",
  rose: "#f472b6",
  midnight: "#64748b",
  gold: "#facc15",
  aurora: "#c084fc",
};

export function SpotHeaderPill({ variant = "inline" }: { variant?: "inline" | "sidebar" | "rail" }) {
  const { state, dismissedForSession, setPouchOpen } = useSpot();
  const { lang } = useT();
  if (!state?.available || !state?.enabled || dismissedForSession) return null;
  const pillName = resolvePetName(state.petName, lang);
  const dot = COAT_DOT[state.activeCoat] ?? COAT_DOT.silver;
  const aria = lang === "th" ? `เปิดกระเป๋าขนมและแต้มของ ${pillName}` : `Open ${pillName}'s Treat Pouch and study points`;
  const borderColor = state.activeCoat === "gold" ? "#facc15" : "var(--border)";

  if (variant === "sidebar") {
    return (
      <div className="px-3 pb-3 pt-1">
        <button
          type="button"
          onClick={() => setPouchOpen(true)}
          aria-label={aria}
          className="w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-transform hover:scale-[1.01]"
          style={{
            backgroundColor: "var(--bg-base)",
            borderColor,
            color: "var(--accent-text)",
          }}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: dot }} />
            <span className="truncate">{pillName}</span>
          </span>
          <span className="tabular-nums shrink-0 opacity-90">
            {state.points} {lang === "th" ? "แต้ม" : "pts"}
          </span>
        </button>
      </div>
    );
  }

  if (variant === "rail") {
    return (
      <button
        type="button"
        onClick={() => setPouchOpen(true)}
        aria-label={aria}
        className="mb-1 inline-flex flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-transform hover:scale-[1.03]"
        style={{
          backgroundColor: "var(--bg-base)",
          borderColor,
          color: "var(--accent-text)",
        }}
      >
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dot }} />
        <span className="tabular-nums leading-none">{state.points}</span>
      </button>
    );
  }

  // Phone inline strip inside <main> (off the sticky top nav so header icons stay uncrowded)
  return (
    <div className="flex justify-end -mt-1 mb-2">
      <button
        type="button"
        onClick={() => setPouchOpen(true)}
        aria-label={aria}
        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 h-7 text-xs font-semibold backdrop-blur-md transition-transform active:scale-95 shrink-0"
        style={{
          backgroundColor: "color-mix(in srgb, var(--bg-surface) 82%, transparent)",
          borderColor,
          color: "var(--accent-text)",
        }}
      >
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dot }} />
        <span className="max-w-24 truncate">{pillName}</span>
        <span className="opacity-50">·</span>
        <span className="tabular-nums">{state.points}</span>
        <span className="opacity-75">{lang === "th" ? "แต้ม" : "pts"}</span>
      </button>
    </div>
  );
}

export function SpotToast() {
  const { toast } = useSpot();
  if (!toast) return null;
  return (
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
  );
}
