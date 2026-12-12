/**
 * Lightweight inline chrome for Spot (points pill in the top bar + floating status toast).
 * Intentionally avoids importing spotArtwork.ts or SpotPouchDrawer.tsx so the main bundle
 * stays small and heavy Spot/Scenery chunks lazy-load only after initial content renders.
 */
import { useT } from "../../i18n.tsx";
import { resolvePetName, useSpot } from "./SpotContext.tsx";

const COAT_DOT: Record<"silver" | "gold" | "aurora", string> = {
  silver: "#a78bfa",
  gold: "#facc15",
  aurora: "#c084fc",
};

export function SpotHeaderPill() {
  const { state, dismissedForSession, setPouchOpen } = useSpot();
  const { lang } = useT();
  if (!state?.available || !state?.enabled || dismissedForSession) return null;
  const pillName = resolvePetName(state.petName, lang);
  const dot = COAT_DOT[state.activeCoat] ?? COAT_DOT.silver;
  return (
    <button
      type="button"
      onClick={() => setPouchOpen(true)}
      aria-label={lang === "th" ? `เปิดกระเป๋าขนมและแต้มของ ${pillName}` : `Open ${pillName}'s Treat Pouch and study points`}
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 h-8 text-xs font-semibold transition-transform hover:scale-[1.03] mr-1 shrink-0"
      style={{
        backgroundColor: "var(--bg-base)",
        borderColor: state.activeCoat === "gold" ? "#facc15" : "var(--border)",
        color: "var(--accent-text)",
      }}
    >
      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dot }} />
      <span className="tabular-nums">{state.points}</span>
      <span className="hidden sm:inline opacity-75">pts</span>
    </button>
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
