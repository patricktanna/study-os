/**
 * Rich, warm, asymmetric Day/Night futuristic cozy Thai scenery backdrops for Termtrail screens.
 *
 * Crafted in the Termtrail visual spirit (warm golden-hour day palettes, cozy indigo/amber night
 * glow, multi-plane atmospheric depth, organic bezier silhouettes, volumetric light shafts, and
 * subtle ambient motion).
 *
 * Sits at z-0 behind <main> (pointer-events-none) and gradually melts into `var(--bg-base)` across
 * 440px so the art breathes warmly behind upper cards while keeping all typography ultra-legible.
 */
import { useEffect, useMemo, useState } from "react";
import { useTheme } from "./ui.tsx";
import { clockSceneTime, sceneTimeFor, type SceneTime } from "../landing/sceneTime.ts";

export type SceneryId =
  | "skywalk"
  | "courtyard"
  | "riverside"
  | "library"
  | "cafe"
  | "dorm"
  | "tree"
  | "lab";

const SCREEN_POOLS: Record<string, readonly SceneryId[]> = {
  today: ["skywalk", "courtyard", "riverside"],
  reminders: ["courtyard", "skywalk", "riverside"],
  timetable: ["courtyard", "skywalk"],
  exams: ["library", "courtyard"],
  map: ["skywalk", "riverside"],
  studyplan: ["library", "dorm", "cafe"],
  stats: ["library", "dorm", "cafe"],
  quiz: ["cafe", "library", "dorm"],
  review: ["dorm", "cafe", "library"],
  mock: ["library", "dorm"],
  library: ["tree", "lab", "library"],
  notes: ["tree", "lab"],
  planner: ["library", "skywalk"],
  costs: ["cafe", "dorm"],
};

const SCENERY_CSS = `
@keyframes sc-cloud{0%{transform:translateX(0)}100%{transform:translateX(38px)}}
@keyframes sc-cloud-slow{0%{transform:translateX(0)}100%{transform:translateX(-28px)}}
@keyframes sc-pod{0%{transform:translateX(-180px)}100%{transform:translateX(1320px)}}
@keyframes sc-boat{0%{transform:translateX(-130px)}100%{transform:translateX(1280px)}}
@keyframes sc-twk{0%,100%{opacity:.28;transform:scale(.85)}50%{opacity:1;transform:scale(1.18)}}
@keyframes sc-glow{0%,100%{opacity:.55}50%{opacity:.92}}
@keyframes sc-mote{0%,100%{transform:translate(0,0);opacity:.18}50%{transform:translate(14px,-16px);opacity:.88}}
@keyframes sc-petal{0%{transform:translate(0,-10px) rotate(0deg);opacity:0}18%{opacity:.82}100%{transform:translate(56px,175px) rotate(210deg);opacity:0}}
@keyframes sc-rain{0%{transform:translate(0,-20px);opacity:0}20%{opacity:.45}100%{transform:translate(-26px,210px);opacity:0}}
@keyframes sc-steam{0%{transform:translateY(0) scale(.88);opacity:0}35%{opacity:.55}100%{transform:translateY(-28px) scale(1.22);opacity:0}}
@keyframes sc-sway{0%,100%{transform:rotate(0deg)}50%{transform:rotate(2.2deg)}}
.sc-cloud{animation:sc-cloud 26s ease-in-out infinite alternate}
.sc-cloud-slow{animation:sc-cloud-slow 34s ease-in-out infinite alternate}
.sc-pod{animation:sc-pod 16s linear infinite}
.sc-boat{animation:sc-boat 28s linear infinite}
.sc-twk{transform-box:fill-box;transform-origin:center;animation:sc-twk 3.2s ease-in-out infinite}
.sc-glow{animation:sc-glow 4.2s ease-in-out infinite}
.sc-mote{animation:sc-mote 4.6s ease-in-out infinite}
.sc-petal{transform-box:fill-box;transform-origin:center;animation:sc-petal 7.4s linear infinite}
.sc-rain{animation:sc-rain 1.7s linear infinite}
.sc-steam{animation:sc-steam 3.2s ease-out infinite}
.sc-sway{transform-box:fill-box;transform-origin:top center;animation:sc-sway 5.5s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){
  .sc-cloud,.sc-cloud-slow,.sc-pod,.sc-boat,.sc-twk,.sc-glow,.sc-mote,.sc-petal,.sc-rain,.sc-steam,.sc-sway{animation:none !important}
}
`;

function injectSceneryCss() {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("tt-scenery-css");
  if (existing) {
    existing.textContent = SCENERY_CSS;
    return;
  }
  const s = document.createElement("style");
  s.id = "tt-scenery-css";
  s.textContent = SCENERY_CSS;
  document.head.appendChild(s);
}

const sessionSeed = Math.floor(Math.random() * 1000);
export function pickSceneForTab(tab: string, visitCount = 0): SceneryId | null {
  const pool = SCREEN_POOLS[tab];
  if (!pool || pool.length === 0) return null;
  const day = new Date().getDate();
  let h = sessionSeed + day * 17 + visitCount;
  for (let i = 0; i < tab.length; i++) h = (h * 31 + tab.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
}

/** Lush multi-stop atmospheric sky with golden morning warmth or cozy starry twilight. */
function WarmSky({ isNight, uid, sunX = 960, sunY = 92 }: { isNight: boolean; uid: string; sunX?: number; sunY?: number }) {
  if (isNight) {
    return (
      <>
        <defs>
          <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0b1026" />
            <stop offset="46%" stopColor="#1c194a" />
            <stop offset="82%" stopColor="#32235e" />
            <stop offset="100%" stopColor="#4c2d6e" />
          </linearGradient>
          <radialGradient id={`halo-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity=".46" />
            <stop offset="42%" stopColor="#c4b5fd" stopOpacity=".16" />
            <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1200" height="440" fill={`url(#sky-${uid})`} />
        <circle cx={sunX} cy={sunY} r="96" fill={`url(#halo-${uid})`} />
        <circle cx={sunX} cy={sunY} r="31" fill="#fef3c7" opacity=".95" />
        <circle cx={sunX + 12} cy={sunY - 7} r="27" fill="#17163e" />
        {[
          [140, 42, 1.5], [265, 68, 1.1], [390, 34, 1.8], [520, 56, 1.3],
          [645, 28, 1.6], [760, 62, 1.2], [855, 36, 1.9], [1075, 48, 1.4],
          [1135, 86, 1.3], [465, 92, 1.1], [710, 96, 1.5], [310, 108, 1.2],
        ].map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={r}
            fill={i % 3 === 0 ? "#fde68a" : "#e0e7ff"}
            className="sc-twk"
            style={{ animationDelay: `${(i * 0.37).toFixed(2)}s` }}
          />
        ))}
        {/* Soft moonlit clouds */}
        <g className="sc-cloud-slow" opacity=".24">
          <path d="M210,112 Q235,88 272,96 Q298,74 338,88 Q366,86 382,106 Q396,112 388,120 L204,120 Z" fill="#a5b4fc" />
          <path d="M740,126 Q768,104 806,112 Q832,96 868,108 Q896,112 904,128 L732,128 Z" fill="#c4b5fd" />
        </g>
      </>
    );
  }
  return (
    <>
      <defs>
        <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b7dd8" />
          <stop offset="38%" stopColor="#7db8f0" />
          <stop offset="72%" stopColor="#fce3c4" />
          <stop offset="100%" stopColor="#fdecc8" />
        </linearGradient>
        <radialGradient id={`halo-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff7d6" stopOpacity=".88" />
          <stop offset="38%" stopColor="#fde68a" stopOpacity=".36" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="440" fill={`url(#sky-${uid})`} />
      <circle cx={sunX} cy={sunY} r="135" fill={`url(#halo-${uid})`} />
      <circle cx={sunX} cy={sunY} r="32" fill="#fffbeb" opacity=".96" />
      {/* Layered painterly clouds with warm sunlit rims and soft lavender undersides */}
      <g className="sc-cloud" opacity=".82">
        <path d="M185,108 Q210,78 252,86 Q284,56 336,72 Q376,68 398,94 Q418,98 416,112 L176,112 Z" fill="#fff8eb" />
        <path d="M182,112 L416,112 Q382,119 325,118 Q255,120 182,112 Z" fill="#cbd5f5" opacity=".55" />
      </g>
      <g className="sc-cloud-slow" opacity=".76">
        <path d="M640,88 Q664,64 698,72 Q726,48 768,62 Q802,62 818,84 L632,88 Z" fill="#fffaf0" />
        <path d="M634,88 L818,84 Q785,93 728,93 Q672,94 634,88 Z" fill="#dbeafe" opacity=".5" />
      </g>
    </>
  );
}

/** Reusable warm lantern/bulb glow halo */
function WarmHalo({ x, y, r, color = "#fde68a", opacity = 0.42 }: { x: number; y: number; r: number; color?: string; opacity?: number }) {
  return (
    <g className="sc-glow">
      <circle cx={x} cy={y} r={r} fill={color} opacity={opacity * 0.35} />
      <circle cx={x} cy={y} r={r * 0.52} fill={color} opacity={opacity * 0.72} />
      <circle cx={x} cy={y} r={Math.max(2.6, r * 0.18)} fill="#fffbeb" opacity=".95" />
    </g>
  );
}

function SceneArtwork({ scene, isNight }: { scene: SceneryId; isNight: boolean }) {
  switch (scene) {
    // =========================================================================
    // 1. BANGKOK SKYWALK — Golden-hour / twilight futuristic Thai city skyline
    // =========================================================================
    case "skywalk": {
      const farCol = isNight ? "#262157" : "#9db6e6";
      const midCol = isNight ? "#1b1945" : "#6f86c7";
      const nearCol = isNight ? "#121332" : "#4a5a99";
      const winWarm = isNight ? "#fde68a" : "#fff7ed";
      const accentGlow = isNight ? "#38bdf8" : "#fbbf24";
      return (
        <>
          <WarmSky isNight={isNight} uid="skywalk" sunX={975} sunY={84} />
          {/* Distant hazy hills */}
          <path d="M0,256 Q240,196 520,236 Q840,182 1200,242 L1200,440 L0,440 Z" fill={farCol} opacity=".48" />
          {/* Far skyline — asymmetric: slender temple prang on left-mid, terraced eco-towers right */}
          <g fill={farCol} opacity=".82">
            {/* Temple prang silhouette */}
            <path d="M294,258 L302,188 L308,166 L313,138 L317,114 L321,138 L326,166 L332,188 L340,258 Z" />
            <polygon points="317,96 320,116 314,116" fill="#fbbf24" />
            <path d="M276,258 L286,204 L296,258 Z M338,258 L348,204 L358,258 Z" />
            {/* Curved modern towers */}
            <path d="M430,275 L430,136 Q430,118 456,112 L488,106 L488,275 Z" />
            <path d="M512,275 L512,158 Q544,142 572,154 L572,275 Z" />
            <path d="M680,275 L680,104 Q712,86 746,104 L746,275 Z" />
            <path d="M774,275 L774,124 Q812,110 842,126 L842,275 Z" />
            <path d="M876,275 L876,84 Q914,64 952,88 L952,275 Z" />
            <path d="M1010,275 L1010,118 Q1048,106 1078,124 L1078,275 Z" />
          </g>
          {/* Midground sunlit/moonlit eco-towers with vertical garden balconies */}
          <g>
            <path d="M610,300 L610,142 Q646,126 676,144 L676,300 Z" fill={midCol} />
            <path d="M788,300 L788,116 Q836,92 878,120 L878,300 Z" fill={midCol} />
            <path d="M926,300 L926,96 Q970,74 1012,102 L1012,300 Z" fill={nearCol} />
            <path d="M1044,300 L1044,132 Q1090,116 1126,138 L1126,300 Z" fill={midCol} />
            {/* Organic terrace greenery ribbons on futuristic towers */}
            {[146, 174, 202].map((y) => (
              <path key={y} d={`M790,${y} Q834,${y - 6} 876,${y}`} fill="none" stroke={isNight ? "#15803d" : "#4ade80"} strokeWidth="4.5" strokeLinecap="round" opacity=".82" />
            ))}
            {[124, 156, 188].map((y) => (
              <path key={y} d={`M930,${y} Q970,${y - 7} 1008,${y}`} fill="none" stroke={isNight ? "#166534" : "#34d399"} strokeWidth="4.5" strokeLinecap="round" opacity=".82" />
            ))}
            {/* Warm asymmetric lit windows */}
            {[
              [624, 158, 12], [644, 168, 8], [628, 188, 16], [802, 134, 18], [834, 160, 14],
              [812, 186, 22], [944, 114, 16], [974, 138, 18], [948, 168, 14], [980, 198, 16],
              [1062, 152, 14], [1088, 176, 18],
            ].map(([x, y, w], i) => (
              <rect key={i} x={x} y={y} width={w} height="5.5" rx="2.5" fill={winWarm} opacity={isNight ? 0.78 : 0.48} />
            ))}
          </g>
          {/* Sweeping futuristic elevated skywalk viaduct with tropical hanging vines */}
          <path d="M0,214 Q420,196 820,208 Q1040,214 1200,204 L1200,218 Q1040,228 820,222 Q420,210 0,228 Z" fill={isNight ? "#312e81" : "#5b6db8"} />
          <path d="M0,225 Q420,207 820,219 Q1040,225 1200,215" fill="none" stroke={accentGlow} strokeWidth="2.4" opacity=".82" />
          {/* Support piers with draping green vines */}
          {[320, 690, 1020].map((px) => (
            <g key={px}>
              <path d={`M${px - 10},220 L${px - 15},320 L${px + 15},320 L${px + 10},220 Z`} fill={nearCol} opacity=".85" />
              <path d={`M${px - 18},220 Q${px - 8},244 ${px - 12},268 M${px + 14},220 Q${px + 6},238 ${px + 10},256`} fill="none" stroke={isNight ? "#15803d" : "#22c55e"} strokeWidth="3.5" strokeLinecap="round" opacity=".75" />
            </g>
          ))}
          {/* Sleek aerodynamic sky-pod gliding along the viaduct */}
          <g className="sc-pod">
            <path d="M0,204 Q14,191 36,191 L108,191 Q124,191 132,204 L128,209 L4,209 Z" fill="#f8fafc" />
            <path d="M22,195 L50,195 L50,202 L18,202 Z M58,195 L86,195 L86,202 L58,202 Z M94,195 L118,195 L122,202 L94,202 Z" fill={isNight ? "#fde68a" : "#38bdf8"} opacity=".9" />
            <circle cx="128" cy="204" r="3" fill="#fef08a" />
          </g>
          {/* Foreground organic overhanging tropical foliage framing right & far-left edges */}
          <g opacity={isNight ? 0.78 : 0.88}>
            <path d="M1200,260 Q1140,228 1110,265 Q1072,252 1060,295 Q1110,320 1200,320 Z" fill={isNight ? "#0f3d2e" : "#15803d"} />
            <path d="M1200,234 Q1152,204 1126,238 Q1148,266 1200,276 Z" fill={isNight ? "#166534" : "#22c55e"} />
            <path d="M1200,210 Q1168,188 1150,212 Q1174,232 1200,238 Z" fill={isNight ? "#15803d" : "#4ade80"} />
            <path d="M0,278 Q46,246 78,274 Q102,292 84,324 L0,324 Z" fill={isNight ? "#0f3d2e" : "#166534"} />
          </g>
          {isNight && (
            <>
              <WarmHalo x={320} y={208} r={20} color="#fde68a" opacity={0.48} />
              <WarmHalo x={690} y={205} r={22} color="#38bdf8" opacity={0.45} />
              <WarmHalo x={1020} y={204} r={22} color="#fde68a" opacity={0.5} />
            </>
          )}
        </>
      );
    }

    // =========================================================================
    // 2. CAMPUS COURTYARD — Asymmetric Thai Pavilion (Sala), Clocktower & Ratchaphruek
    // =========================================================================
    case "courtyard": {
      const roofTop = isNight ? "#312e81" : "#b45309";
      const roofMid = isNight ? "#4338ca" : "#d97706";
      const wallCol = isNight ? "#241f4a" : "#fef7ec";
      const wallShade = isNight ? "#1a1638" : "#e7d8c5";
      return (
        <>
          <WarmSky isNight={isNight} uid="courtyard" sunX={890} sunY={78} />
          {/* Soft rolling campus lawn hills */}
          <path d="M0,265 Q280,224 580,256 Q880,216 1200,258 L1200,440 L0,440 Z" fill={isNight ? "#122a2b" : "#86efac"} opacity=".55" />
          <path d="M0,290 Q350,248 760,282 Q1020,264 1200,286 L1200,440 L0,440 Z" fill={isNight ? "#0f2424" : "#4ade80"} opacity=".48" />
          {/* Winding warm campus footpath */}
          <path d="M520,440 Q610,335 720,286 Q765,268 790,260 L822,262 Q790,276 745,296 Q655,346 585,440 Z" fill={isNight ? "#332e54" : "#f5e6cc"} opacity=".72" />

          {/* Asymmetric Slender Campus Clocktower offset to right-midground */}
          <g transform="translate(885, 58)">
            <rect x="0" y="54" width="54" height="170" rx="3" fill={wallCol} />
            <rect x="36" y="54" width="18" height="170" fill={wallShade} opacity=".6" />
            {/* Tiered Thai curved roof spire */}
            <path d="M-14,58 Q27,32 68,58 L54,58 Q27,42 0,58 Z" fill={roofTop} />
            <path d="M-6,44 Q27,22 60,44 Z" fill={roofMid} />
            <path d="M21,26 L27,-8 L33,26 Z" fill="#f59e0b" />
            {/* Warm glowing clock face */}
            <circle cx="27" cy="84" r="15" fill={isNight ? "#fef3c7" : "#fffbeb"} stroke="#d97706" strokeWidth="2.4" />
            {isNight && <circle cx="27" cy="84" r="28" fill="#fde68a" opacity=".2" />}
            <line x1="27" y1="84" x2="27" y2="75" stroke="#1e1b4b" strokeWidth="2" strokeLinecap="round" />
            <line x1="27" y1="84" x2="34" y2="88" stroke="#1e1b4b" strokeWidth="1.8" strokeLinecap="round" />
            <rect x="17" y="114" width="20" height="34" rx="10" fill={isNight ? "#fde68a" : "#7dd3fc"} opacity={isNight ? 0.75 : 0.65} />
          </g>

          {/* Graceful Asymmetric Thai University Pavilion (Sala) placed right-center */}
          <g transform="translate(560, 128)">
            {/* Warm shadowed colonnade interior */}
            <rect x="18" y="64" width="286" height="92" rx="4" fill={wallCol} />
            <rect x="220" y="64" width="84" height="92" fill={wallShade} opacity=".55" />
            {/* Warm arched windows glowing softly */}
            {[42, 92, 142, 192, 242].map((wx, i) => (
              <g key={wx}>
                <path d={`M${wx},146 L${wx},96 A14,14 0 0 1 ${wx + 28},96 L${wx + 28},146 Z`} fill={isNight ? (i % 2 === 0 ? "#fde68a" : "#fbbf24") : "#bae6fd"} opacity={isNight ? 0.72 : 0.62} />
                {isNight && i % 2 === 0 && <circle cx={wx + 14} cy={112} r="24" fill="#fde68a" opacity=".16" />}
              </g>
            ))}
            {/* Sweeping layered Thai hip-and-gable roof with golden chofa accents */}
            <path d="M-24,72 Q46,56 162,28 Q278,56 346,72 Q300,76 162,68 Q24,76 -24,72 Z" fill={roofTop} />
            <path d="M6,56 Q72,38 162,14 Q252,38 318,56 Q240,54 162,48 Q84,54 6,56 Z" fill={roofMid} />
            {/* Decorative golden ridge & chofa tips */}
            <path d="M162,14 L162,2 M154,18 L162,4 L170,18" fill="none" stroke="#fbbf24" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M-24,72 Q-30,62 -22,56 M346,72 Q352,62 344,56" fill="none" stroke="#fbbf24" strokeWidth="2.6" strokeLinecap="round" />
          </g>

          {/* Warm campus pathway lamps */}
          {[[465, 224], [835, 232]].map(([lx, ly], i) => (
            <g key={i}>
              <path d={`M${lx},${ly + 66} L${lx},${ly} Q${lx},${ly - 12} ${lx + 10},${ly - 12}`} fill="none" stroke={isNight ? "#475569" : "#64748b"} strokeWidth="3" strokeLinecap="round" />
              <WarmHalo x={lx + 11} y={ly - 7} r={isNight ? 32 : 16} color="#fde68a" opacity={isNight ? 0.72 : 0.35} />
            </g>
          ))}

          {/* Overhanging Organic Ratchaphruek (Thai Golden Shower) Tree Branch framing right & top-right */}
          <g>
            <path d="M1200,320 Q1165,245 1170,165 Q1174,105 1120,66 Q1072,34 1015,44" fill="none" stroke={isNight ? "#2e2038" : "#6b4423"} strokeWidth="18" strokeLinecap="round" />
            <path d="M1154,112 Q1100,96 1054,114" fill="none" stroke={isNight ? "#2e2038" : "#6b4423"} strokeWidth="9" strokeLinecap="round" />
            {/* Multi-layered lush organic foliage */}
            <path d="M970,42 Q1008,8 1068,18 Q1125,-6 1200,16 L1200,136 Q1138,148 1094,118 Q1034,132 992,94 Q952,78 970,42 Z" fill={isNight ? "#0e3a2f" : "#15803d"} />
            <path d="M1006,36 Q1048,14 1106,24 Q1152,6 1200,26 L1200,104 Q1148,112 1108,86 Q1058,96 1024,72 Z" fill={isNight ? "#155e43" : "#22c55e"} />
            <path d="M1044,26 Q1084,12 1138,22 Q1172,12 1200,26 L1200,72 Q1156,74 1118,56 Q1076,62 1044,26 Z" fill={isNight ? "#1d7a55" : "#86efac"} opacity=".78" />
            {/* Hanging Golden Shower (Dok Khun) flower clusters gently swaying */}
            {[1018, 1062, 1108, 1152].map((fx, i) => (
              <g key={fx} className="sc-sway" style={{ animationDelay: `${i * 0.7}s` }}>
                <path d={`M${fx},${78 + (i % 2) * 14} Q${fx - 4},${112 + (i % 2) * 14} ${fx + 2},${142 + (i % 2) * 12}`} fill="none" stroke="#eab308" strokeWidth="1.6" />
                {[0, 12, 24, 36, 48].map((dy) => (
                  <circle key={dy} cx={fx + (dy % 24 === 0 ? -4 : 4)} cy={86 + (i % 2) * 14 + dy} r={4.8 - dy * 0.04} fill={isNight ? "#fbbf24" : "#fde047"} opacity={isNight ? 0.85 : 0.94} />
                ))}
              </g>
            ))}
          </g>

          {/* Drifting golden petals (day) or glowing fireflies (night) */}
          {isNight
            ? [[340, 210], [520, 185], [760, 224], [990, 190], [1070, 245]].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="2.6" fill="#fef08a" className="sc-mote" style={{ animationDelay: `${i * 0.85}s` }} />
              ))
            : [[940, 72], [1010, 96], [875, 112], [1085, 84], [790, 126]].map(([x, y], i) => (
                <ellipse key={i} cx={x} cy={y} rx="4" ry="2.2" fill="#fde047" className="sc-petal" style={{ animationDelay: `${i * 1.4}s` }} />
              ))}
        </>
      );
    }

    // =========================================================================
    // 3. RIVERSIDE — Chao Phraya / Khlong Wooden Pier, Wat Arun Spire & Lanterns
    // =========================================================================
    case "riverside": {
      const farSil = isNight ? "#221d4d" : "#8ea7dc";
      const midSil = isNight ? "#18163b" : "#647bc2";
      const waterTop = isNight ? "#131b42" : "#60a5fa";
      const waterBot = isNight ? "#0b112c" : "#1d4ed8";
      return (
        <>
          <WarmSky isNight={isNight} uid="riverside" sunX={820} sunY={96} />
          <defs>
            <linearGradient id="sc-river-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isNight ? "#2d235c" : "#fcd9b6"} stopOpacity=".85" />
              <stop offset="28%" stopColor={waterTop} stopOpacity=".9" />
              <stop offset="100%" stopColor={waterBot} stopOpacity=".95" />
            </linearGradient>
          </defs>
          {/* Distant Wat Arun inspired prang on left-mid + modern riverside skyline right */}
          <g fill={farSil} opacity=".86">
            <path d="M312,216 L326,138 L334,114 L340,76 L346,114 L354,138 L368,216 Z" />
            <path d="M286,216 L296,162 L308,216 Z M372,216 L384,162 L394,216 Z" />
            <polygon points="340,56 344,78 336,78" fill="#fbbf24" />
            {/* Soft riverside towers */}
            <path d="M465,216 L465,134 Q495,120 522,134 L522,216 Z" fill={midSil} />
            <path d="M548,216 L548,108 Q582,92 612,110 L612,216 Z" fill={farSil} />
            <path d="M640,216 L640,142 Q672,132 700,144 L700,216 Z" fill={midSil} />
            <path d="M895,216 L895,122 Q934,104 966,124 L966,216 Z" fill={farSil} />
          </g>
          {/* Glowing warm reflections along far riverbank */}
          <path d="M0,214 L1200,214 L1200,440 L0,440 Z" fill="url(#sc-river-grad)" />
          {/* Painterly horizontal water shimmer ribbons */}
          {[
            [295, 228, 92], [320, 242, 64], [540, 232, 78], [760, 228, 125],
            [790, 244, 88], [810, 260, 56], [420, 258, 72], [940, 240, 68],
          ].map(([x, y, w], i) => (
            <rect key={i} x={x} y={y} width={w} height="3.2" rx="1.6" fill={isNight ? "#fde68a" : "#fff7ed"} opacity={isNight ? 0.34 : 0.52} />
          ))}
          {/* Gliding sleek solar Thai river shuttle */}
          <g className="sc-boat">
            <path d="M0,248 Q12,236 32,236 L78,236 Q94,236 104,248 L92,257 L12,257 Z" fill="#f8fafc" />
            <path d="M22,240 L76,240 L82,247 L16,247 Z" fill="#4f46e5" opacity=".88" />
            <path d="M-38,257 Q-16,254 8,257" fill="none" stroke="#e0f2fe" strokeWidth="2" opacity=".55" />
            <circle cx="96" cy="248" r="2.8" fill="#fef08a" />
          </g>
          {/* Floating lotus lanterns (krathong) at night */}
          {isNight && [[260, 276], [510, 294], [690, 268]].map(([x, y], i) => (
            <g key={i}>
              <ellipse cx={x} cy={y} rx="10" ry="3.6" fill="#f472b6" opacity=".82" />
              <WarmHalo x={x} y={y - 3} r={14} color="#fde68a" opacity={0.68} />
            </g>
          ))}
          {/* Cozy foreground wooden pier eaves & swaying woven bamboo lantern on right */}
          <g>
            <path d="M920,0 L1200,0 L1200,82 Q1075,70 920,38 Z" fill={isNight ? "#1e162e" : "#5c3a21"} />
            <path d="M1110,48 L1110,330" stroke={isNight ? "#2d2040" : "#6b4423"} strokeWidth="16" />
            <path d="M960,46 L1110,98" stroke={isNight ? "#2d2040" : "#7c4f2b"} strokeWidth="8" strokeLinecap="round" />
            {/* Swaying woven Thai bamboo lantern */}
            <g className="sc-sway" transform="translate(1018, 62)">
              <line x1="0" y1="0" x2="0" y2="34" stroke="#d97706" strokeWidth="2" />
              <ellipse cx="0" cy="52" rx="18" ry="22" fill={isNight ? "#f59e0b" : "#fef3c7"} stroke="#b45309" strokeWidth="1.8" opacity=".92" />
              <path d="M-16,44 Q0,48 16,44 M-17,54 Q0,58 17,54 M-14,64 Q0,67 14,64" fill="none" stroke="#b45309" strokeWidth="1.1" opacity=".6" />
              <WarmHalo x={0} y={52} r={isNight ? 58 : 28} color="#fde68a" opacity={isNight ? 0.65 : 0.3} />
            </g>
            {/* Foreground lush potted monstera leaves on pier */}
            <path d="M1126,280 Q1084,236 1054,258 Q1074,284 1118,294 Z" fill={isNight ? "#0f4c3a" : "#15803d"} />
            <path d="M1140,264 Q1112,212 1084,226 Q1096,256 1134,276 Z" fill={isNight ? "#166534" : "#22c55e"} />
          </g>
        </>
      );
    }

    // =========================================================================
    // 4. LIBRARY — Asymmetric Mezzanine Study Nook, Sunbeam Window & Organic Shelves
    // =========================================================================
    case "library": {
      const wallTop = isNight ? "#1b1630" : "#faf0dc";
      const wallBot = isNight ? "#120f24" : "#f3dfc1";
      const woodDark = isNight ? "#2b1d2e" : "#784421";
      const woodMid = isNight ? "#3d283f" : "#9c5c30";
      const woodLight = isNight ? "#4f344d" : "#b87442";
      // Organic non-repetitive book clusters [x, w, h, color, tiltDeg]
      const shelf1: Array<[number, number, number, string, number]> = [
        [758, 13, 46, "#c2410c", 0], [773, 10, 38, "#0f766e", 0], [785, 16, 48, "#4338ca", 0],
        [803, 11, 41, "#d97706", 0], [817, 13, 44, "#be185d", -9], [862, 12, 36, "#1d4ed8", 0],
        [876, 15, 47, "#15803d", 0], [893, 10, 34, "#b45309", 0], [905, 14, 45, "#6d28d9", 8],
        [956, 12, 42, "#0369a1", 0], [970, 15, 48, "#b91c1c", 0], [988, 11, 39, "#ca8a04", 0],
        [1002, 14, 44, "#4f46e5", -6],
      ];
      const shelf2: Array<[number, number, number, string, number]> = [
        [764, 15, 44, "#4f46e5", 0], [781, 11, 35, "#0d9488", 0], [794, 13, 46, "#ea580c", 6],
        [846, 14, 48, "#7e22ce", 0], [862, 10, 37, "#eab308", 0], [874, 16, 43, "#047857", 0],
        [948, 12, 41, "#dc2626", -10], [966, 14, 46, "#2563eb", 0], [982, 11, 36, "#9333ea", 0],
      ];
      return (
        <>
          <defs>
            <linearGradient id="sc-lib-wall" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={wallTop} />
              <stop offset="100%" stopColor={wallBot} />
            </linearGradient>
            <linearGradient id="sc-lib-beam" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={isNight ? "#c4b5fd" : "#fef08a"} stopOpacity={isNight ? 0.16 : 0.36} />
              <stop offset="100%" stopColor={isNight ? "#c4b5fd" : "#fef08a"} stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="1200" height="440" fill="url(#sc-lib-wall)" />

          {/* Tall Asymmetric Arched Window on left-center opening onto misty campus sky */}
          <g transform="translate(260, 26)">
            <clipPath id="sc-lib-win-clip">
              <path d="M0,295 L0,104 A118,96 0 0 1 236,104 L236,295 Z" />
            </clipPath>
            <g clipPath="url(#sc-lib-win-clip)">
              <rect width="240" height="300" fill={isNight ? "#121536" : "#93c5fd"} />
              <rect y="140" width="240" height="160" fill={isNight ? "#221b4f" : "#fde68a"} opacity=".45" />
              {isNight ? (
                <>
                  <circle cx="176" cy="76" r="22" fill="#fef3c7" opacity=".92" />
                  <circle cx="184" cy="71" r="19" fill="#121536" />
                  <circle cx="58" cy="54" r="1.8" fill="#fef08a" className="sc-twk" />
                  <circle cx="112" cy="40" r="1.5" fill="#fff" className="sc-twk" />
                </>
              ) : (
                <>
                  <circle cx="178" cy="74" r="24" fill="#fffbeb" />
                  <circle cx="178" cy="74" r="54" fill="#fde68a" opacity=".32" />
                  <path d="M18,118 Q48,96 86,108 Q112,92 146,112 L14,118 Z" fill="#fff" opacity=".78" />
                </>
              )}
              {/* Distant lush campus treetops outside window */}
              <path d="M-10,295 L-10,214 Q42,176 96,204 Q152,168 206,198 Q232,190 250,210 L250,295 Z" fill={isNight ? "#162a3d" : "#22c55e"} opacity=".78" />
              <path d="M36,295 L36,178 L58,154 L80,178 L80,295 Z" fill={isNight ? "#26235c" : "#64748b"} opacity=".55" />
            </g>
            {/* Warm wood window arch & mullions */}
            <path d="M0,295 L0,104 A118,96 0 0 1 236,104 L236,295 Z" fill="none" stroke={woodDark} strokeWidth="9" />
            <line x1="118" y1="8" x2="118" y2="295" stroke={woodDark} strokeWidth="4.5" />
            <line x1="0" y1="146" x2="236" y2="146" stroke={woodDark} strokeWidth="4.5" />
            <rect x="-14" y="290" width="264" height="12" rx="4" fill={woodMid} />
            {/* Cozy potted herb on windowsill */}
            <path d="M188,290 L194,270 L214,270 L220,290 Z" fill="#c2410c" />
            <path d="M204,270 Q192,250 184,258 M204,270 Q206,246 216,252 M204,270 Q218,256 226,264" fill="none" stroke="#16a34a" strokeWidth="3.5" strokeLinecap="round" />
          </g>

          {/* Volumetric diagonal sunlight / moonlight streaming from window */}
          <polygon points="274,140 494,140 735,440 420,440" fill="url(#sc-lib-beam)" />
          {[[380, 210], [455, 255], [520, 290], [420, 320], [585, 345]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="2.2" fill={isNight ? "#e0e7ff" : "#fffbeb"} className="sc-mote" style={{ animationDelay: `${i * 0.9}s` }} />
          ))}

          {/* Hanging warm brass pendant lamp left-of-bookshelf */}
          <g transform="translate(612, 0)">
            <line x1="0" y1="0" x2="0" y2="112" stroke={woodDark} strokeWidth="2.5" />
            <path d="M-24,126 Q0,104 24,126 Z" fill="#b45309" />
            <WarmHalo x={0} y={134} r={isNight ? 78 : 42} color="#fde68a" opacity={isNight ? 0.65 : 0.28} />
          </g>

          {/* Asymmetric Right-Hand Built-In Oak Bookcase with varied books, stacks & cascading ivy */}
          <g>
            <rect x="736" y="18" width="388" height="310" rx="10" fill={woodDark} />
            <rect x="748" y="30" width="364" height="286" rx="6" fill={isNight ? "#1a1222" : "#5c3419"} />
            {/* Shelf 1 */}
            <rect x="748" y="106" width="364" height="10" fill={woodMid} />
            {shelf1.map(([x, w, h, col, tilt], i) => (
              <rect
                key={`s1-${i}`}
                x={x}
                y={106 - h}
                width={w}
                height={h}
                rx="2"
                fill={col}
                transform={tilt ? `rotate(${tilt} ${x + w / 2} 106)` : undefined}
                opacity={isNight ? 0.85 : 0.92}
              />
            ))}
            {/* Horizontal book stack + small brass globe on Shelf 1 */}
            <rect x="1030" y="96" width="54" height="10" rx="2" fill="#0f766e" />
            <rect x="1035" y="86" width="46" height="10" rx="2" fill="#f59e0b" />
            <circle cx="1058" cy="70" r="11" fill="#38bdf8" stroke="#d97706" strokeWidth="2" />

            {/* Shelf 2 */}
            <rect x="748" y="198" width="364" height="10" fill={woodMid} />
            {shelf2.map(([x, w, h, col, tilt], i) => (
              <rect
                key={`s2-${i}`}
                x={x}
                y={198 - h}
                width={w}
                height={h}
                rx="2"
                fill={col}
                transform={tilt ? `rotate(${tilt} ${x + w / 2} 198)` : undefined}
                opacity={isNight ? 0.85 : 0.92}
              />
            ))}
            {/* Cozy warm ceramic mug & stacked notebooks on Shelf 2 */}
            <rect x="900" y="189" width="36" height="9" rx="2" fill="#e11d48" />
            <rect x="1028" y="174" width="22" height="24" rx="5" fill="#fef3c7" stroke="#d97706" strokeWidth="1.5" />
            <path d="M1050,180 Q1058,180 1058,187 Q1058,194 1050,194" fill="none" stroke="#d97706" strokeWidth="2" />
            {/* Trailing pothos plant cascading organically off Shelf 2! */}
            <path d="M1076,198 L1082,174 L1106,174 L1110,198 Z" fill="#b45309" />
            <path d="M1092,174 Q1074,160 1068,182 Q1062,214 1072,248 M1098,174 Q1116,184 1110,224 Q1106,252 1094,274" fill="none" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" />
            {[[1068, 194], [1065, 218], [1072, 240], [1112, 206], [1104, 236], [1096, 264]].map(([lx, ly], i) => (
              <ellipse key={i} cx={lx} cy={ly} rx="6.5" ry="4" fill={i % 2 ? "#22c55e" : "#4ade80"} transform={`rotate(${i % 2 ? -25 : 28} ${lx} ${ly})`} />
            ))}

            {/* Shelf 3 — cozy warm banker's lamp & open study notebook */}
            <rect x="748" y="290" width="364" height="12" fill={woodLight} />
            <g transform="translate(835, 234)">
              <rect x="-14" y="50" width="28" height="6" rx="3" fill="#d97706" />
              <line x1="0" y1="50" x2="0" y2="18" stroke="#d97706" strokeWidth="3.5" />
              <path d="M-24,22 Q0,2 24,22 Z" fill="#15803d" stroke="#86efac" strokeWidth="1" />
              <WarmHalo x={0} y={32} r={isNight ? 66 : 32} color="#fde68a" opacity={isNight ? 0.65 : 0.25} />
            </g>
            {/* Lower oak credenza & warm library reading table extending seamlessly to y=440 */}
            <rect x="736" y="328" width="388" height="112" fill={woodDark} opacity=".92" />
            <rect x="752" y="344" width="168" height="78" rx="6" fill={woodMid} opacity=".55" />
            <rect x="936" y="344" width="168" height="78" rx="6" fill={woodMid} opacity=".55" />
          </g>
          {/* Warm oak wainscoting & sunlit floor plane below the arched window down to y=440 */}
          <rect x="0" y="316" width="736" height="124" fill={isNight ? "#1a1328" : "#edd8be"} opacity=".72" />
          <line x1="0" y1="316" x2="736" y2="316" stroke={woodMid} strokeWidth="5" opacity=".7" />
          <path d="M0,378 L1200,378 L1200,440 L0,440 Z" fill={isNight ? "#140f21" : "#dcc09b"} opacity=".82" />
          <polygon points="415,378 730,378 810,440 460,440" fill="url(#sc-lib-beam)" opacity=".65" />
        </>
      );
    }

    // =========================================================================
    // 5. CAFE — Warm Bangkok Study Café with Monstera, String Lights & Cha-Yen
    // =========================================================================
    case "cafe": {
      const wall = isNight ? "#1b1426" : "#fdf3e3";
      const wood = isNight ? "#33202d" : "#8c522c";
      const woodHi = isNight ? "#4a2e3e" : "#b56e3e";
      return (
        <>
          <rect width="1200" height="440" fill={wall} />
          {/* Panoramic café picture window on left-center looking onto Bangkok street */}
          <g transform="translate(180, 32)">
            <clipPath id="sc-cafe-win">
              <rect width="530" height="252" rx="14" />
            </clipPath>
            <g clipPath="url(#sc-cafe-win)">
              <rect width="530" height="252" fill={isNight ? "#111633" : "#93c5fd"} />
              <rect y="110" width="530" height="142" fill={isNight ? "#241b4b" : "#fde68a"} opacity=".42" />
              {/* Soft outside shophouses & trees */}
              <path d="M-10,252 L-10,148 L72,148 L72,118 L155,118 L155,162 L248,162 L248,108 L345,108 L345,152 L442,152 L442,126 L540,126 L540,252 Z" fill={isNight ? "#1e1b4b" : "#7c95cc"} opacity=".72" />
              {/* Warm outside bokeh street lights */}
              {isNight && [[95, 192], [210, 178], [320, 198], [435, 184]].map(([x, y], i) => (
                <WarmHalo key={i} x={x} y={y} r={22} color={i % 2 ? "#fb923c" : "#fde68a"} opacity={0.62} />
              ))}
              {/* Gentle diagonal rain streaks at night OR warm sunbeams by day */}
              {isNight ? (
                [50, 120, 195, 270, 345, 420, 485].map((rx, i) => (
                  <line key={rx} x1={rx} y1={-10} x2={rx - 18} y2={38} stroke="#bae6fd" strokeWidth="1.5" strokeLinecap="round" className="sc-rain" style={{ animationDelay: `${i * 0.24}s` }} />
                ))
              ) : (
                <polygon points="360,0 530,0 320,252 150,252" fill="#fffbeb" opacity=".24" />
              )}
            </g>
            <rect width="530" height="252" rx="14" fill="none" stroke={wood} strokeWidth="10" />
            <line x1="265" y1="0" x2="265" y2="252" stroke={wood} strokeWidth="5" />
          </g>

          {/* Draping warm fairy string lights across the café ceiling */}
          <path d="M160,34 Q440,104 740,42 Q960,96 1190,32" fill="none" stroke={isNight ? "#64748b" : "#92400e"} strokeWidth="1.8" opacity=".65" />
          {[[260, 56], [375, 76], [495, 78], [620, 62], [835, 62], [955, 72], [1075, 58]].map(([bx, by], i) => (
            <WarmHalo key={i} x={bx} y={by} r={isNight ? 28 : 14} color="#fde68a" opacity={isNight ? 0.72 : 0.35} />
          ))}

          {/* Right-side floating teak shelves with artisanal pour-over, jars & hanging fern */}
          <g transform="translate(760, 96)">
            <rect x="0" y="54" width="285" height="10" rx="4" fill={woodHi} />
            {/* Pour-over coffee kettle */}
            <path d="M36,54 L42,26 L70,26 L76,54 Z" fill={isNight ? "#475569" : "#334155"} />
            <path d="M72,46 Q88,42 90,26" fill="none" stroke={isNight ? "#94a3b8" : "#475569"} strokeWidth="3.2" strokeLinecap="round" />
            {/* Ceramic jars & pandan cookie jar */}
            <rect x="116" y="20" width="28" height="34" rx="6" fill="#fef3c7" stroke="#d97706" strokeWidth="1.5" />
            <rect x="120" y="14" width="20" height="6" rx="2" fill="#b45309" />
            <rect x="158" y="26" width="24" height="28" rx="6" fill="#bbf7d0" stroke="#16a34a" strokeWidth="1.5" opacity=".88" />
            {/* Potted hanging fern */}
            <path d="M214,54 L220,24 L250,24 L256,54 Z" fill="#c2410c" />
            <path d="M235,24 Q205,12 192,42 Q186,68 198,96 M235,24 Q266,10 278,44 Q284,74 268,108 M235,24 Q236,2 252,14" fill="none" stroke="#16a34a" strokeWidth="3.5" strokeLinecap="round" />
          </g>

          {/* Warm café counter with steaming latte + iced Cha-Yen on right-foreground */}
          <g transform="translate(730, 232)">
            <rect x="0" y="56" width="460" height="16" rx="6" fill={wood} />
            {/* Steaming hot latte mug */}
            <rect x="52" y="24" width="32" height="32" rx="6" fill="#fffbeb" stroke="#d97706" strokeWidth="1.8" />
            <path d="M84,31 Q94,31 94,40 Q94,49 84,49" fill="none" stroke="#d97706" strokeWidth="2.5" />
            <path d="M62,18 Q58,8 65,0 M74,18 Q79,8 72,-2" fill="none" stroke="#fde68a" strokeWidth="2.2" strokeLinecap="round" className="sc-steam" />
            {/* Iced Thai Milk Tea (Cha-Yen) with straw! */}
            <path d="M126,56 L120,16 L154,16 L148,56 Z" fill="#fb923c" opacity=".9" />
            <path d="M121,24 L153,24 L152,30 L122,30 Z" fill="#fffbeb" opacity=".88" />
            <line x1="142" y1="24" x2="152" y2="-4" stroke="#f43f5e" strokeWidth="3" strokeLinecap="round" />
          </g>

          {/* Lower timber café bar front, cozy window banquette & warm floor extending cleanly to y=440 */}
          <rect x="0" y="292" width="1200" height="148" fill={isNight ? "#221628" : "#e8cfb1"} opacity=".86" />
          <rect x="736" y="302" width="464" height="138" fill={wood} opacity=".92" />
          {[770, 818, 866, 914, 962, 1010, 1058, 1106, 1154].map((sx) => (
            <line key={sx} x1={sx} y1="306" x2={sx} y2="440" stroke={woodHi} strokeWidth="3" opacity=".4" />
          ))}
          {/* Cozy cushioned window booth on left */}
          <rect x="176" y="318" width="538" height="36" rx="12" fill={isNight ? "#3b2342" : "#c07d4c"} opacity=".78" />
          <rect x="176" y="354" width="538" height="86" fill={isNight ? "#1a1122" : "#b5865a"} opacity=".65" />

          {/* Lush foreground Monstera leaves framing far-right corner down to y=440 */}
          <g opacity={isNight ? 0.82 : 0.9}>
            <path d="M1200,260 Q1125,212 1082,250 Q1108,296 1200,310 Z" fill={isNight ? "#0e4434" : "#15803d"} />
            <path d="M1200,218 Q1142,160 1106,192 Q1128,236 1200,256 Z" fill={isNight ? "#156347" : "#22c55e"} />
            <path d="M1200,336 Q1112,302 1068,354 Q1102,408 1200,420 Z" fill={isNight ? "#0b3529" : "#166534"} />
          </g>
        </>
      );
    }

    // =========================================================================
    // 6. DORM — Lo-Fi Student Loft Balcony, Curtains, Desk Lamp & Glowing City
    // =========================================================================
    case "dorm": {
      const wall = isNight ? "#17142b" : "#f7efe6";
      const frame = isNight ? "#2e274f" : "#9c7a5c";
      return (
        <>
          <rect width="1200" height="440" fill={wall} />
          {/* Large panoramic balcony window right-of-center */}
          <g transform="translate(470, 22)">
            <clipPath id="sc-dorm-win">
              <rect width="580" height="278" rx="12" />
            </clipPath>
            <g clipPath="url(#sc-dorm-win)">
              <rect width="580" height="278" fill={isNight ? "#0e1230" : "#60a5fa"} />
              <rect y="128" width="580" height="150" fill={isNight ? "#2b2059" : "#fde68a"} opacity=".55" />
              {isNight ? (
                <>
                  <circle cx="448" cy="72" r="52" fill="#fef3c7" opacity=".14" />
                  <circle cx="448" cy="72" r="24" fill="#fef3c7" opacity=".95" />
                  <circle cx="458" cy="66" r="21" fill="#0e1230" />
                  {[[82, 42], [176, 62], [294, 38], [362, 74], [520, 48]].map(([sx, sy], i) => (
                    <circle key={i} cx={sx} cy={sy} r="1.6" fill="#fef08a" className="sc-twk" style={{ animationDelay: `${i * 0.5}s` }} />
                  ))}
                </>
              ) : (
                <>
                  <circle cx="455" cy="70" r="64" fill="#fde68a" opacity=".32" />
                  <circle cx="455" cy="70" r="26" fill="#fffbeb" />
                  <path d="M52,96 Q86,70 136,80 Q172,62 214,88 L46,96 Z" fill="#fff" opacity=".82" className="sc-cloud" />
                </>
              )}
              {/* Distant Bangkok skyline & warm glowing horizon */}
              <path d="M-10,278 L-10,192 Q130,164 290,186 Q450,156 590,188 L590,278 Z" fill={isNight ? "#1c1946" : "#818cf8"} opacity=".68" />
              <path d="M40,278 L40,164 L92,164 L92,278 M120,278 L120,136 L174,136 L174,278 M236,278 L236,154 L298,154 L298,278 M368,278 L368,128 L428,128 L428,278 M468,278 L468,158 L536,158 L536,278" fill={isNight ? "#151338" : "#6366f1"} opacity=".84" />
              {isNight && [[56, 184], [138, 158], [154, 186], [260, 178], [386, 148], [404, 174], [492, 182]].map(([wx, wy], i) => (
                <rect key={i} x={wx} y={wy} width="10" height="7" rx="1.5" fill="#fde68a" opacity=".82" />
              ))}
              {/* Balcony railing */}
              <line x1="0" y1="242" x2="580" y2="242" stroke={isNight ? "#4338ca" : "#334155"} strokeWidth="4" />
            </g>
            {/* Window frame & flowing sheer curtains on sides */}
            <rect width="580" height="278" rx="12" fill="none" stroke={frame} strokeWidth="9" />
            <path d="M0,0 L72,0 Q52,126 66,278 L0,278 Z" fill={isNight ? "#312859" : "#fff7ed"} opacity=".76" />
            <path d="M580,0 L506,0 Q528,132 512,278 L580,278 Z" fill={isNight ? "#312859" : "#fff7ed"} opacity=".76" />
            {/* Fairy lights along top window bar */}
            <path d="M12,18 Q160,54 300,24 Q440,56 568,18" fill="none" stroke="#94a3b8" strokeWidth="1.3" opacity=".6" />
            {[95, 195, 300, 405, 505].map((fx, i) => (
              <WarmHalo key={fx} x={fx} y={i % 2 === 0 ? 32 : 42} r={isNight ? 20 : 10} color="#fde68a" opacity={isNight ? 0.68 : 0.3} />
            ))}
          </g>

          {/* Full-height warm loft desk surface, curtain drapes & cozy bedroom floor down to y=440 */}
          <rect x="0" y="308" width="1200" height="132" fill={isNight ? "#1b1734" : "#ead7c3"} opacity=".86" />
          <path d="M470,300 L536,300 Q524,370 538,440 L470,440 Z" fill={isNight ? "#2a224d" : "#fff7ed"} opacity=".58" />
          <path d="M1050,300 L982,300 Q994,370 980,440 L1050,440 Z" fill={isNight ? "#2a224d" : "#fff7ed"} opacity=".58" />
          <rect x="780" y="314" width="420" height="18" rx="6" fill={frame} opacity=".92" />
          <rect x="802" y="332" width="398" height="108" fill={isNight ? "#131026" : "#d8bea2"} opacity=".78" />
          <ellipse cx="980" cy="340" rx="140" ry="26" fill="#fde68a" opacity={isNight ? 0.14 : 0.18} />

          {/* Cozy study desk corner on right with articulated warm task lamp, open laptop & succulent */}
          <g transform="translate(860, 232)">
            {/* Articulated warm lamp */}
            <path d="M170,84 L196,24 L148,-4" fill="none" stroke={isNight ? "#94a3b8" : "#475569"} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M126,6 Q146,-16 164,8 Z" fill="#f59e0b" />
            <polygon points="128,8 162,8 198,92 84,92" fill="#fde68a" opacity={isNight ? 0.18 : 0.12} />
            <WarmHalo x={145} y={14} r={isNight ? 48 : 22} color="#fde68a" opacity={isNight ? 0.72 : 0.3} />
            {/* Open laptop glowing softly */}
            <path d="M44,82 L58,34 L124,34 L110,82 Z" fill={isNight ? "#1e1b4b" : "#334155"} />
            <path d="M51,76 L62,40 L118,40 L106,76 Z" fill={isNight ? "#6366f1" : "#bae6fd"} opacity=".82" />
            {/* Stacked books & succulent */}
            <rect x="-24" y="72" width="52" height="10" rx="2" fill="#7c3aed" />
            <rect x="-18" y="62" width="44" height="10" rx="2" fill="#f59e0b" />
            <circle cx="2" cy="52" r="8" fill="#22c55e" />
            <circle cx="-5" cy="55" r="5.5" fill="#4ade80" />
            <circle cx="9" cy="55" r="5.5" fill="#16a34a" />
          </g>
        </>
      );
    }

    // =========================================================================
    // 7. UNDER THE TREE — Majestic Chamchuri (Thai Rain Tree) Canopy & Sunbeams
    //    (Zero lollipop circles! Sweeping gnarled trunk, 5 organic canopy layers,
    //     dappled sunbeams, rolling sunlit meadow, fairy lights at night!)
    // =========================================================================
    case "tree": {
      const barkDark = isNight ? "#24192b" : "#5b3a24";
      const barkMid = isNight ? "#33233b" : "#784d30";
      const leafDeep = isNight ? "#0a2e26" : "#14532d";
      const leafMid = isNight ? "#114536" : "#16a34a";
      const leafBright = isNight ? "#1b634b" : "#4ade80";
      const leafRim = isNight ? "#2d8a68" : "#bef264";
      return (
        <>
          <WarmSky isNight={isNight} uid="tree" sunX={740} sunY={78} />
          <defs>
            <linearGradient id="sc-tree-beam" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stopColor={isNight ? "#c4b5fd" : "#fef08a"} stopOpacity={isNight ? 0.14 : 0.34} />
              <stop offset="100%" stopColor={isNight ? "#c4b5fd" : "#fef08a"} stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* Soft rolling distant campus hills & tiny pavilion silhouette far left */}
          <path d="M0,250 Q260,204 540,242 Q820,206 1200,248 L1200,440 L0,440 Z" fill={isNight ? "#132934" : "#86efac"} opacity=".55" />
          <path d="M0,278 Q320,236 680,268 Q960,246 1200,274 L1200,440 L0,440 Z" fill={isNight ? "#0f2228" : "#4ade80"} opacity=".62" />
          {/* Winding warm campus garden path */}
          <path d="M240,440 Q360,335 495,274 Q548,252 578,244 L604,246 Q570,260 526,282 Q420,342 330,440 Z" fill={isNight ? "#2c2848" : "#f5e6cc"} opacity=".68" />

          {/* Sweeping gnarled Rain Tree (Chamchuri) trunk rising organically on the right & arching across the sky */}
          <g>
            <path d="M1065,440 Q1055,310 1072,210 Q1086,136 1018,92 Q934,42 795,58 Q708,68 625,44 L636,30 Q724,48 815,36 Q956,16 1054,74 Q1122,116 1116,214 Q1112,312 1142,440 Z" fill={barkDark} />
            {/* Warm bark highlight along the lit inner curve */}
            <path d="M1070,440 Q1062,312 1078,214 Q1090,144 1024,98 Q946,50 818,62" fill="none" stroke={barkMid} strokeWidth="9" strokeLinecap="round" opacity=".78" />
            {/* Secondary organic limbs */}
            <path d="M1064,158 Q998,136 938,148" fill="none" stroke={barkDark} strokeWidth="13" strokeLinecap="round" />
            <path d="M1098,142 Q1152,118 1200,126" fill="none" stroke={barkDark} strokeWidth="14" strokeLinecap="round" />
          </g>

          {/* 4-Layer Organic Sweeping Rain Tree Canopy (deep shadow -> lush mid -> sunlit rim!) */}
          <g>
            {/* Deep canopy underside */}
            <path d="M445,28 Q490,-10 572,12 Q645,-18 745,8 Q845,-20 960,6 Q1068,-16 1200,18 L1200,156 Q1125,172 1054,136 Q978,162 895,128 Q812,154 734,118 Q646,134 574,98 Q502,102 456,66 Q432,50 445,28 Z" fill={leafDeep} />
            {/* Mid lush canopy clusters */}
            <path d="M490,18 Q544,-8 624,14 Q702,-12 798,12 Q900,-12 1004,12 Q1096,-8 1200,24 L1200,124 Q1132,134 1068,104 Q994,126 916,96 Q836,118 760,86 Q676,102 606,72 Q536,74 490,18 Z" fill={leafMid} />
            {/* Bright dappled leaf clusters */}
            <path d="M565,12 Q625,-6 704,16 Q784,-6 878,16 Q966,-4 1056,20 Q1128,4 1200,26 L1200,88 Q1134,92 1072,68 Q1002,84 932,62 Q854,78 784,54 Q706,68 640,44 Z" fill={leafBright} opacity=".82" />
            {/* Sunlit chartreuse highlights catching the sun/moon */}
            <path d="M645,14 Q706,0 778,18 Q848,4 926,22 Q986,10 1050,28 Q984,42 912,32 Q832,44 760,28 Q700,36 645,14 Z" fill={leafRim} opacity={isNight ? 0.25 : 0.72} />
            {/* Delicate hanging leaf sprigs swaying softly */}
            {[615, 765, 920].map((sx, i) => (
              <path key={sx} d={`M${sx},${94 + i * 10} Q${sx - 6},${126 + i * 10} ${sx + 4},${148 + i * 10}`} fill="none" stroke={leafBright} strokeWidth="3.2" strokeLinecap="round" className="sc-sway" style={{ animationDelay: `${i * 0.8}s` }} opacity=".85" />
            ))}
          </g>

          {/* Volumetric dappled sunbeams filtering all the way down through the canopy */}
          <polygon points="680,108 755,108 585,440 445,440" fill="url(#sc-tree-beam)" />
          <polygon points="840,118 915,118 785,440 655,440" fill="url(#sc-tree-beam)" />

          {/* Nighttime fairy lights draped gently along the main Rain Tree limb + fireflies */}
          {isNight ? (
            <>
              <path d="M665,78 Q815,124 965,98 Q1030,118 1074,158" fill="none" stroke="#94a3b8" strokeWidth="1.2" opacity=".55" />
              {[[725, 96], [815, 112], [905, 108], [992, 108], [1048, 138]].map(([fx, fy], i) => (
                <WarmHalo key={i} x={fx} y={fy} r={22} color="#fde68a" opacity={0.72} />
              ))}
              {[[420, 224], [580, 198], [760, 242], [925, 212], [650, 276]].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="2.6" fill="#fef08a" className="sc-mote" style={{ animationDelay: `${i * 0.8}s` }} />
              ))}
            </>
          ) : (
            [[610, 148], [735, 175], [840, 162], [670, 224], [790, 242]].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="2.4" fill="#fffbeb" className="sc-mote" style={{ animationDelay: `${i * 0.9}s` }} />
            ))
          )}
        </>
      );
    }

    // =========================================================================
    // 8. STUDIO / LAB — Warm Architectural Future Campus Atrium & Timber Slats
    // =========================================================================
    case "lab": {
      const bgTop = isNight ? "#12152c" : "#f5f3ff";
      const bgBot = isNight ? "#1b1840" : "#e8e4fa";
      const slat = isNight ? "#33223b" : "#b87a4b";
      return (
        <>
          <defs>
            <linearGradient id="sc-lab-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={bgTop} />
              <stop offset="100%" stopColor={bgBot} />
            </linearGradient>
            <linearGradient id="sc-lab-holo" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity={isNight ? 0.35 : 0.25} />
              <stop offset="55%" stopColor="#818cf8" stopOpacity={isNight ? 0.28 : 0.2} />
              <stop offset="100%" stopColor="#f472b6" stopOpacity="0.12" />
            </linearGradient>
          </defs>
          <rect width="1200" height="440" fill="url(#sc-lab-bg)" />

          {/* Tall floor-to-ceiling glass atrium window looking out onto green campus terrace & sky */}
          <g transform="translate(220, 20)">
            <clipPath id="sc-lab-win">
              <path d="M0,410 L0,24 Q0,0 24,0 L640,0 Q664,0 664,24 L664,410 Z" />
            </clipPath>
            <g clipPath="url(#sc-lab-win)">
              <rect width="670" height="410" fill={isNight ? "#0d1330" : "#bae6fd"} />
              <rect y="140" width="670" height="180" fill={isNight ? "#241d52" : "#fde68a"} opacity=".45" />
              <circle cx="545" cy="64" r="24" fill={isNight ? "#fef3c7" : "#fffbeb"} opacity=".92" />
              {isNight && <circle cx="554" cy="59" r="21" fill="#0d1330" />}
              <path d="M-10,410 L-10,240 Q140,192 320,224 Q490,184 680,220 L680,410 Z" fill={isNight ? "#153636" : "#4ade80"} opacity=".65" />
              <path d="M-10,410 L-10,302 Q180,268 380,298 Q540,272 680,296 L680,410 Z" fill={isNight ? "#0e2929" : "#22c55e"} opacity=".55" />
              {/* Distant futuristic skywalk ribbon outside atrium */}
              <path d="M0,162 Q330,146 670,158" fill="none" stroke={isNight ? "#38bdf8" : "#6366f1"} strokeWidth="4" opacity=".62" />
            </g>
            {/* Architectural mullion columns */}
            <line x1="220" y1="0" x2="220" y2="410" stroke={isNight ? "#312e81" : "#c7d2fe"} strokeWidth="5" />
            <line x1="445" y1="0" x2="445" y2="410" stroke={isNight ? "#312e81" : "#c7d2fe"} strokeWidth="5" />
            <line x1="0" y1="278" x2="664" y2="278" stroke={isNight ? "#312e81" : "#c7d2fe"} strokeWidth="4" opacity=".7" />
          </g>
          {/* Warm architectural timber study bench & floor plane extending down to y=440 */}
          <rect x="0" y="346" width="1200" height="94" fill={isNight ? "#161533" : "#e2daf8"} opacity=".65" />
          <rect x="860" y="316" width="340" height="16" rx="6" fill={slat} opacity=".82" />
          <rect x="880" y="332" width="320" height="108" fill={isNight ? "#221836" : "#d8c4b0"} opacity=".65" />

          {/* Warm timber acoustic ceiling slats angled elegantly on the right */}
          <g opacity={isNight ? 0.65 : 0.78}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d={`M${860 + i * 48},0 L${940 + i * 52},138`} stroke={slat} strokeWidth="14" strokeLinecap="round" />
            ))}
          </g>

          {/* Floating translucent holographic study whiteboard (right-center) */}
          <g transform="translate(650, 114)">
            <rect width="236" height="134" rx="14" fill="url(#sc-lab-holo)" stroke={isNight ? "#67e8f9" : "#818cf8"} strokeWidth="1.8" />
            {/* Mind-map nodes & clean organic curve lines */}
            <path d="M56,64 Q98,38 134,54 M56,64 Q96,94 144,92 M134,54 Q168,48 194,64" fill="none" stroke={isNight ? "#a5f3fc" : "#4f46e5"} strokeWidth="2.2" opacity=".78" />
            <circle cx="56" cy="64" r="14" fill="#818cf8" opacity=".82" />
            <circle cx="134" cy="54" r="10" fill="#38bdf8" opacity=".85" />
            <circle cx="144" cy="92" r="10" fill="#f472b6" opacity=".82" />
            <circle cx="194" cy="64" r="8" fill="#fbbf24" opacity=".88" />
            <rect x="26" y="108" width="90" height="5" rx="2.5" fill="#e0e7ff" opacity=".7" />
          </g>

          {/* Warm cozy indoor fiddle-leaf fig plant & warm pendant softening the studio on right */}
          <g transform="translate(1035, 110)">
            <WarmHalo x={-12} y={-24} r={isNight ? 48 : 22} color="#fde68a" opacity={isNight ? 0.65 : 0.28} />
            <path d="M40,210 L46,158 L92,158 L98,210 Z" fill={isNight ? "#4c324a" : "#d97706"} opacity=".85" />
            <path d="M68,158 Q64,102 72,58" fill="none" stroke={isNight ? "#4b3847" : "#784d30"} strokeWidth="5" strokeLinecap="round" />
            <ellipse cx="48" cy="112" rx="22" ry="12" fill={isNight ? "#155e43" : "#16a34a"} transform="rotate(-24 48 112)" />
            <ellipse cx="90" cy="100" rx="24" ry="13" fill={isNight ? "#166534" : "#22c55e"} transform="rotate(22 90 100)" />
            <ellipse cx="52" cy="74" rx="20" ry="11" fill={isNight ? "#1d7a55" : "#4ade80"} transform="rotate(-18 52 74)" />
            <ellipse cx="86" cy="64" rx="18" ry="10" fill={isNight ? "#155e43" : "#16a34a"} transform="rotate(26 86 64)" />
          </g>
        </>
      );
    }
  }
}

export function SceneryBackdrop({ tab, enabled = true }: { tab: string; enabled?: boolean }) {
  const { theme } = useTheme();
  const [clock, setClock] = useState<SceneTime>(clockSceneTime);

  useEffect(() => {
    injectSceneryCss();
    const timer = window.setInterval(() => setClock(clockSceneTime()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const scene = useMemo(() => pickSceneForTab(tab), [tab]);
  if (!enabled || !scene) return null;

  const isNight = sceneTimeFor(theme, clock) === "night";

  return (
    <div
      aria-hidden="true"
      data-scenery={scene}
      data-scenery-time={isNight ? "night" : "day"}
      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden z-0 select-none"
      style={{ height: "min(100%, max(640px, 94dvh))" }}
    >
      <svg
        viewBox="0 0 1200 440"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full block"
        style={{ opacity: isNight ? 0.54 : 0.52 }}
      >
        <SceneArtwork scene={scene} isNight={isNight} />
      </svg>
      {/* Gentle top readability veil so uncontained screen titles & subtitles stay crisp */}
      <div
        className="absolute inset-x-0 top-0"
        style={{
          height: 170,
          background:
            "linear-gradient(180deg, color-mix(in srgb, var(--bg-base) 56%, transparent) 0%, color-mix(in srgb, var(--bg-base) 22%, transparent) 58%, transparent 100%)",
        }}
      />
      {/* Hold scenery rich down past 50% of the screen, then fade out smoothly & gradually */}
      <div
        className="absolute inset-x-0 bottom-0"
        style={{
          height: "48%",
          background:
            "linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--bg-base) 10%, transparent) 22%, color-mix(in srgb, var(--bg-base) 32%, transparent) 46%, color-mix(in srgb, var(--bg-base) 64%, transparent) 72%, color-mix(in srgb, var(--bg-base) 90%, transparent) 90%, var(--bg-base) 100%)",
        }}
      />
      {/* Gentle left legibility scrim so screen titles remain crisp */}
      <div
        className="absolute inset-y-0 left-0"
        style={{
          width: "46%",
          background:
            "linear-gradient(90deg, color-mix(in srgb, var(--bg-base) 62%, transparent) 0%, color-mix(in srgb, var(--bg-base) 22%, transparent) 58%, transparent 100%)",
        }}
      />
    </div>
  );
}
