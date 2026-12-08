/**
 * น้องเทอม (Nong Term), presenting a feature on the front page: she stands at the lower left of
 * the feature's phone, half-length (the kit draws her from the waist up), so the phone's foot is
 * her horizon. Her drawings are the owner's kit (landing/nongTerm.ts), loaded apart from the
 * app; until they arrive her place is kept, so nothing moves when she appears.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { NongTermMotion, NongTermPose } from "../landing/nongTerm.ts";

type Kit = typeof import("../landing/nongTerm.ts");

let loading: Promise<Kit> | null = null;
function loadKit(): Promise<Kit> {
  loading ??= import("../landing/nongTerm.ts").then((kit) => {
    if (!document.getElementById("nt-styles")) {
      const style = document.createElement("style");
      style.id = "nt-styles";
      style.textContent = kit.CSS;
      document.head.appendChild(style);
    }
    return kit;
  });
  return loading;
}

export function NongTerm({ pose, motion = "idle", className = "" }: { pose: NongTermPose; motion?: NongTermMotion; className?: string }) {
  const [kit, setKit] = useState<Kit | null>(null);
  const [away, setAway] = useState(true);
  const el = useRef<SVGSVGElement>(null);
  // Each copy of her needs its own id for the phone screen's gradient.
  const screenId = `nt${useId().replace(/[^\w]/g, "")}`;
  useEffect(() => {
    let alive = true;
    void loadKit().then((k) => { if (alive) setKit(k); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  // She breathes and blinks only while she is in sight.
  useEffect(() => {
    if (!kit || !el.current) return;
    if (typeof IntersectionObserver === "undefined") { setAway(false); return; }
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting));
    io.observe(el.current);
    return () => io.disconnect();
  }, [kit]);
  return (
    <svg
      ref={el}
      aria-hidden="true"
      viewBox="0 40 400 560"
      className={`nt-fig${motion !== "idle" ? ` nt-motion-${motion}` : ""}${away ? " nt-away" : ""} ${className}`}
      style={{ aspectRatio: "400 / 560" }}
      // The owner's own drawing (docs/brand/nong-term/): no visitor's text is in it.
      dangerouslySetInnerHTML={kit ? { __html: kit.POSES[pose].split(kit.SCREEN_ID).join(screenId) } : undefined}
    />
  );
}

/**
 * What Termie says: a white speech bubble whose tail points at her (`tail`: the side she is on).
 * Dark text on white, so it reads over the night sky, the morning sky and the city alike.
 */
export function SpeechBubble({ children, tail, className = "" }: { children: ReactNode; tail: "left" | "right" | "below"; className?: string }) {
  return (
    <span className={`relative block rounded-2xl px-4 py-3 text-left shadow-[0_8px_24px_rgba(0,0,0,0.35)] ${className}`} style={{ background: "#fff", color: "#24243e" }}>
      {children}
      <span
        aria-hidden="true"
        className={`absolute w-3.5 h-3.5 rotate-45 ${tail === "left" ? "top-5 -left-1.5" : tail === "right" ? "top-5 -right-1.5" : "-bottom-1.5 right-10"}`}
        style={{ background: "#fff" }}
      />
    </span>
  );
}

/**
 * Termie up close in the first screen's lower right corner (owner 2026-11-27: in place of the
 * "Preview features" link), asking to be clicked; a click glides down to where the trail and her
 * introduction begin. She rises into view once, a moment after the page opens.
 *
 * `inView` (phones only): stand at the foot of what the browser shows with its bars out (100svh),
 * not at the foot of the first screen, which on a phone runs below the browser's address bar and
 * toolbars and, on an iPhone, behind Safari's floating bar (owner 2026-12-03). Login.tsx turns it
 * off when the sign-in column would reach her there; she then stands at the first screen's foot.
 */
export function TermieCallout({ label, onClick, inView = false }: { label: string; onClick: () => void; inView?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      // On a phone she stands beside her bubble: with `inView` at the foot of the visible screen, her bubble
      // level with her head; otherwise at the first screen's foot, her bubble higher than her head, so the
      // party on the trail stays in sight. From md up she keeps to the foot of the WINDOW while the first
      // screen runs below it, so she is always in view there, and her bubble sits above her head (clear
      // of the hall and its clock in the city). Up to 1400 px wide she is smaller and her bubble narrower
      // and right above her, so neither reaches the phone picture beside the sign-in card.
      className={`termie-call absolute ${inView ? "bottom-[max(0px,calc(100%-100svh))]" : "bottom-0"} md:bottom-[max(0px,calc(100%-100dvh))] right-0 z-20 flex md:flex-col items-start md:items-end gap-1 pr-1 md:pr-5 rounded-2xl`}
    >
      <SpeechBubble tail="right" className={`md:hidden ${inView ? "" : "-mt-10 "}max-w-[170px] text-sm font-semibold`}>
        <span aria-hidden="true">{label}</span>
      </SpeechBubble>
      <SpeechBubble tail="below" className="hidden md:block mb-1 max-w-[128px] text-xs min-[1100px]:max-w-[160px] min-[1100px]:text-sm min-[1400px]:max-w-[230px]! min-[1400px]:mr-12 min-[1400px]:text-base! font-semibold">
        <span aria-hidden="true">{label}</span>
      </SpeechBubble>
      <NongTerm pose="talk" className="w-[112px] md:w-[130px] min-[1400px]:w-[172px]! shrink-0" />
    </button>
  );
}
