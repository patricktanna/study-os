/**
 * Atmospheric Day/Night futuristic cozy Thai scenery backdrop for Termtrail screens.
 *
 * Sits at z-0 behind <main> (pointer-events-none) and gradually melts into `var(--bg-base)`
 * across 420px so the scenery breathes gently behind the upper half of cards without adding
 * vertical clutter or moving any layout elements.
 *
 * Syncs with `landing/sceneTime.ts` (day/night cycle + ThemeProvider) and picks randomly from
 * each screen's cozy Thai student life spots so it never feels repetitive.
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
@keyframes sc-cloud{from{transform:translateX(0)}to{transform:translateX(44px)}}
@keyframes sc-pod{0%{transform:translateX(-140px)}100%{transform:translateX(980px)}}
@keyframes sc-boat{0%{transform:translateX(-90px)}100%{transform:translateX(960px)}}
@keyframes sc-twk{0%,100%{opacity:.28;transform:scale(.85)}50%{opacity:1;transform:scale(1.18)}}
@keyframes sc-rain{0%{transform:translate(0,-18px);opacity:0}25%{opacity:.62}100%{transform:translate(-18px,160px);opacity:0}}
@keyframes sc-petal{0%{transform:translate(0,-8px) rotate(0deg);opacity:0}20%{opacity:.85}100%{transform:translate(42px,155px) rotate(220deg);opacity:0}}
@keyframes sc-ff{0%,100%{transform:translate(0,0);opacity:.22}50%{transform:translate(14px,-15px);opacity:1}}
@keyframes sc-steam{0%{transform:translateY(0) scale(.9);opacity:0}35%{opacity:.7}100%{transform:translateY(-20px) scale(1.15);opacity:0}}
.sc-cloud{animation:sc-cloud 20s ease-in-out infinite alternate}
.sc-pod{animation:sc-pod 13s linear infinite}
.sc-boat{animation:sc-boat 24s linear infinite}
.sc-twk{transform-box:fill-box;transform-origin:center;animation:sc-twk 3s ease-in-out infinite}
.sc-rain{animation:sc-rain 1.6s linear infinite}
.sc-petal{transform-box:fill-box;transform-origin:center;animation:sc-petal 5.8s linear infinite}
.sc-ff{animation:sc-ff 3.6s ease-in-out infinite}
.sc-steam{animation:sc-steam 2.6s ease-out infinite}
@media (prefers-reduced-motion: reduce){
  .sc-cloud,.sc-pod,.sc-boat,.sc-twk,.sc-rain,.sc-petal,.sc-ff,.sc-steam{animation:none !important}
}
`;

function injectSceneryCss() {
  if (typeof document === "undefined" || document.getElementById("tt-scenery-css")) return;
  const s = document.createElement("style");
  s.id = "tt-scenery-css";
  s.textContent = SCENERY_CSS;
  document.head.appendChild(s);
}

/** Pick a stable-per-session randomized scene for each tab so revisits feel fresh without flickering. */
const sessionSeed = Math.floor(Math.random() * 1000);
export function pickSceneForTab(tab: string, visitCount = 0): SceneryId | null {
  const pool = SCREEN_POOLS[tab];
  if (!pool || pool.length === 0) return null;
  const day = new Date().getDate();
  let h = sessionSeed + day * 17 + visitCount;
  for (let i = 0; i < tab.length; i++) h = (h * 31 + tab.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
}

function SkyLayer({ isNight, uid }: { isNight: boolean; uid: string }) {
  if (isNight) {
    return (
      <>
        <defs>
          <linearGradient id={`sc-sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#090d22" />
            <stop offset="48%" stopColor="#1b1846" />
            <stop offset="100%" stopColor="#2c2463" />
          </linearGradient>
        </defs>
        <rect width="880" height="420" fill={`url(#sc-sky-${uid})`} />
        <circle cx="755" cy="54" r="24" fill="#fef3c7" opacity=".9" />
        <circle cx="764" cy="49" r="21" fill="#0f1333" />
        {[[130, 28], [240, 46], [360, 22], [470, 38], [580, 20], [665, 44], [820, 34], [420, 76], [620, 72]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 2 ? 1.7 : 1.2} fill="#fef08a" className="sc-twk" style={{ animationDelay: `${i * 0.42}s` }} />
        ))}
      </>
    );
  }
  return (
    <>
      <defs>
        <linearGradient id={`sc-sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="45%" stopColor="#60a5fa" />
          <stop offset="85%" stopColor="#bae6fd" />
          <stop offset="100%" stopColor="#fef3c7" />
        </linearGradient>
      </defs>
      <rect width="880" height="420" fill={`url(#sc-sky-${uid})`} />
      <circle cx="760" cy="56" r="26" fill="#fde68a" opacity=".95" />
      <circle cx="760" cy="56" r="44" fill="#fde68a" opacity=".24" />
      <g className="sc-cloud" opacity=".76">
        <rect x="240" y="34" width="96" height="13" rx="6.5" fill="#fff" />
        <rect x="268" y="25" width="52" height="10" rx="5" fill="#fff" />
        <rect x="520" y="42" width="110" height="12" rx="6" fill="#fff" />
      </g>
    </>
  );
}

function SceneArtwork({ scene, isNight }: { scene: SceneryId; isNight: boolean }) {
  const win = isNight ? "#fde68a" : "#e0f2fe";
  const far = isNight ? "#232356" : "#93c5fd";
  const mid = isNight ? "#191b42" : "#6366f1";
  const near = isNight ? "#131433" : "#4f46e5";

  switch (scene) {
    case "skywalk":
      return (
        <>
          <SkyLayer isNight={isNight} uid="skywalk" />
          <path d="M0,240 Q190,185 410,225 Q630,175 880,235 L880,420 L0,420 Z" fill={far} opacity=".55" />
          <g opacity=".9">
            <rect x="190" y="108" width="48" height="230" rx="5" fill={far} />
            <rect x="252" y="76" width="58" height="260" rx="6" fill={mid} />
            <polygon points="338,330 352,86 366,330" fill={far} />
            <polygon points="352,62 358,88 346,88" fill="#fbbf24" />
            <rect x="394" y="88" width="66" height="245" rx="6" fill={far} />
            <rect x="476" y="114" width="52" height="220" rx="5" fill={mid} />
            <rect x="546" y="74" width="64" height="265" rx="6" fill={mid} />
            <rect x="626" y="96" width="56" height="240" rx="5" fill={far} />
            <rect x="698" y="82" width="68" height="255" rx="6" fill={near} />
            <rect x="782" y="118" width="62" height="220" rx="6" fill={mid} />
            {[264, 280, 294, 408, 424, 440, 560, 576, 592, 712, 728, 744, 798, 814].map((x, i) => (
              <g key={x}>
                <rect x={x} y={102 + (i % 3) * 18} width="6.5" height="9" rx="1.5" fill={win} opacity={isNight ? 0.84 : 0.48} />
                <rect x={x} y={132 + (i % 2) * 16} width="6.5" height="9" rx="1.5" fill={win} opacity={isNight ? 0.74 : 0.42} />
                <rect x={x} y={164 + (i % 3) * 14} width="6.5" height="9" rx="1.5" fill={win} opacity={isNight ? 0.6 : 0.35} />
              </g>
            ))}
          </g>
          <rect x="0" y="162" width="880" height="5" fill={isNight ? "#4338ca" : "#4f46e5"} />
          <rect x="0" y="167" width="880" height="2" fill="#38bdf8" opacity=".82" />
          <g className="sc-pod">
            <rect x="0" y="148" width="82" height="14" rx="7" fill="#f8fafc" />
            <rect x="11" y="151" width="17" height="6" rx="2" fill="#38bdf8" />
            <rect x="33" y="151" width="17" height="6" rx="2" fill="#38bdf8" />
            <rect x="55" y="151" width="17" height="6" rx="2" fill="#38bdf8" />
          </g>
          <circle cx="48" cy="238" r="44" fill={isNight ? "#14532d" : "#22c55e"} opacity=".62" />
          <circle cx="826" cy="222" r="46" fill={isNight ? "#166534" : "#22c55e"} opacity=".68" />
          <circle cx="862" cy="242" r="36" fill={isNight ? "#15803d" : "#4ade80"} opacity=".62" />
        </>
      );

    case "courtyard":
      return (
        <>
          <SkyLayer isNight={isNight} uid="courtyard" />
          {/* Thai university hall & clocktower */}
          <path d="M320,270 L320,148 L560,148 L560,270 Z" fill={isNight ? "#262252" : "#eef2ff"} />
          <path d="M296,152 L440,112 L584,152 Z" fill={isNight ? "#4338ca" : "#4f46e5"} />
          <rect x="422" y="76" width="36" height="72" rx="4" fill={isNight ? "#3730a3" : "#c7d2fe"} />
          <polygon points="418,76 440,50 462,76" fill="#f59e0b" />
          <circle cx="440" cy="100" r="11" fill="#fef3c7" stroke="#4f46e5" strokeWidth="1.8" />
          <line x1="440" y1="100" x2="440" y2="93" stroke="#1e1b4b" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="440" y1="100" x2="445" y2="103" stroke="#1e1b4b" strokeWidth="1.6" strokeLinecap="round" />
          {[344, 378, 480, 514].map((x) => (
            <rect key={x} x={x} y="168" width="20" height="32" rx="10" fill={win} opacity={isNight ? 0.88 : 0.72} />
          ))}
          <circle cx="150" cy="200" r="48" fill={isNight ? "#14532d" : "#16a34a"} />
          <rect x="145" y="218" width="10" height="46" fill="#78350f" />
          <circle cx="715" cy="196" r="52" fill={isNight ? "#14532d" : "#16a34a"} />
          <rect x="710" y="216" width="10" height="48" fill="#78350f" />
          {[240, 625].map((x) => (
            <g key={x}>
              <line x1={x} y1="264" x2={x} y2="176" stroke="#64748b" strokeWidth="3.2" />
              <circle cx={x} cy="172" r="7" fill="#fde68a" />
              {isNight && <circle cx={x} cy="172" r="24" fill="#fde68a" opacity=".2" />}
            </g>
          ))}
        </>
      );

    case "riverside":
      return (
        <>
          <SkyLayer isNight={isNight} uid="riverside" />
          {/* Distant pagoda & futuristic skyline across river */}
          <polygon points="240,192 254,106 268,192" fill={far} />
          <polygon points="254,84 259,108 249,108" fill="#fbbf24" />
          <rect x="310" y="102" width="54" height="90" rx="5" fill={mid} />
          <rect x="380" y="84" width="66" height="108" rx="6" fill={far} />
          <rect x="520" y="96" width="60" height="96" rx="5" fill={mid} />
          <rect x="610" y="112" width="54" height="80" rx="5" fill={far} />
          {/* Calm shimmering river / canal */}
          <rect x="0" y="190" width="880" height="230" fill={isNight ? "#101b3d" : "#38bdf8"} opacity=".78" />
          {[120, 310, 480, 650, 760].map((x, i) => (
            <rect key={x} x={x} y={208 + (i % 3) * 18} width="58" height="3" rx="1.5" fill={isNight ? "#fde68a" : "#e0f2fe"} opacity=".42" />
          ))}
          {/* Gliding electric river boat */}
          <g className="sc-boat">
            <path d="M0,216 L54,216 L46,226 L8,226 Z" fill="#f8fafc" />
            <rect x="12" y="209" width="28" height="7" rx="3" fill="#6366f1" />
            <circle cx="48" cy="218" r="2.2" fill="#fde047" />
          </g>
          {/* Floating warm lotus lanterns at night */}
          {isNight && [200, 430, 690].map((x, i) => (
            <g key={x}>
              <ellipse cx={x} cy={244 + i * 8} rx="7" ry="3" fill="#f472b6" opacity=".8" />
              <circle cx={x} cy={241 + i * 8} r="3" fill="#fde047" className="sc-twk" />
            </g>
          ))}
        </>
      );

    case "library":
      return (
        <>
          <rect width="880" height="420" fill={isNight ? "#19142c" : "#fefce8"} />
          <path d="M350,310 L350,58 A90,48 0 0 1 530,58 L530,310 Z" fill={isNight ? "#0f172a" : "#93c5fd"} stroke={isNight ? "#4c1d95" : "#d97706"} strokeWidth="4.5" />
          {isNight ? (
            <>
              <circle cx="488" cy="54" r="13" fill="#fef08a" />
              <circle cx="395" cy="48" r="1.6" fill="#fff" className="sc-twk" />
              <circle cx="438" cy="36" r="1.4" fill="#fef08a" className="sc-twk" />
            </>
          ) : (
            <circle cx="488" cy="54" r="16" fill="#fde68a" />
          )}
          <rect x="372" y="156" width="38" height="150" fill={isNight ? "#1e1b4b" : "#60a5fa"} />
          <rect x="424" y="128" width="44" height="178" fill={isNight ? "#312e81" : "#3b82f6"} />
          <rect x="480" y="148" width="38" height="158" fill={isNight ? "#1e1b4b" : "#60a5fa"} />
          {[70, 570].map((bx) => (
            <g key={bx}>
              <rect x={bx} y="28" width="230" height="280" rx="8" fill={isNight ? "#261d38" : "#fde68a"} opacity=".85" />
              {[70, 116, 162, 208, 254].map((sy) => (
                <g key={sy}>
                  <line x1={bx} y1={sy} x2={bx + 230} y2={sy} stroke={isNight ? "#43335e" : "#b45309"} strokeWidth="3" />
                  {[14, 32, 52, 72, 94, 114, 136, 156, 178, 198].map((ox, j) => (
                    <rect key={ox} x={bx + ox} y={sy - 26 + (j % 3) * 3} width="12" height={26 - (j % 3) * 3} rx="1.5" fill={["#6366f1", "#f59e0b", "#ec4899", "#10b981", "#38bdf8"][j % 5]} opacity=".8" />
                  ))}
                </g>
              ))}
            </g>
          ))}
          <path d="M775,134 Q800,112 825,134 Z" fill="#10b981" />
          {isNight && <polygon points="775,134 825,134 865,240 735,240" fill="#fef08a" opacity=".16" />}
        </>
      );

    case "cafe":
      return (
        <>
          <rect width="880" height="420" fill={isNight ? "#1e1528" : "#fff7ed"} />
          <rect x="140" y="20" width="710" height="270" rx="12" fill={isNight ? "#0f172a" : "#bae6fd"} stroke={isNight ? "#581c87" : "#c2410c"} strokeWidth="3.5" />
          {isNight ? (
            <>
              <circle cx="290" cy="116" r="28" fill="#ec4899" opacity=".24" />
              <circle cx="490" cy="96" r="36" fill="#38bdf8" opacity=".22" />
              <circle cx="710" cy="128" r="30" fill="#fbbf24" opacity=".24" />
              <circle cx="620" cy="210" r="24" fill="#a855f7" opacity=".22" />
            </>
          ) : (
            <>
              <circle cx="750" cy="68" r="28" fill="#fde68a" opacity=".88" />
              <circle cx="240" cy="220" r="46" fill="#4ade80" opacity=".38" />
            </>
          )}
          {[210, 295, 385, 475, 565, 655, 745, 810].map((x, i) => (
            <line key={x} x1={x} y1="30" x2={x - 7} y2="56" stroke="#e0f2fe" strokeWidth="1.8" strokeLinecap="round" className="sc-rain" style={{ animationDelay: `${i * 0.22}s` }} />
          ))}
          {[300, 520, 730].map((x) => (
            <g key={x}>
              <line x1={x} y1="0" x2={x} y2="42" stroke="#78350f" strokeWidth="2" />
              <circle cx={x} cy="49" r="8" fill="#fde68a" />
              {isNight && <circle cx={x} cy="49" r="28" fill="#fbbf24" opacity=".2" />}
            </g>
          ))}
          {/* Steaming mug silhouette in corner */}
          <path d="M775,204 Q779,194 775,186" fill="none" stroke="#fef3c7" strokeWidth="2" className="sc-steam" />
          <path d="M785,204 Q789,194 785,186" fill="none" stroke="#fef3c7" strokeWidth="2" className="sc-steam" style={{ animationDelay: "0.9s" }} />
        </>
      );

    case "dorm":
      return (
        <>
          <rect width="880" height="420" fill={isNight ? "#19172b" : "#f5f3ff"} />
          <rect x="64" y="28" width="230" height="150" rx="10" fill={isNight ? "#0f172a" : "#93c5fd"} stroke={isNight ? "#4c1d95" : "#c4b5fd"} strokeWidth="4" />
          {isNight ? (
            <>
              <circle cx="248" cy="60" r="14" fill="#fef08a" />
              <circle cx="110" cy="56" r="1.6" fill="#fff" className="sc-twk" />
              <circle cx="174" cy="78" r="1.4" fill="#fef08a" className="sc-twk" />
            </>
          ) : (
            <circle cx="248" cy="60" r="16" fill="#fde68a" />
          )}
          {/* Pegboard with exam sticky notes */}
          <rect x="340" y="34" width="210" height="122" rx="10" fill={isNight ? "#262242" : "#ede9fe"} stroke={isNight ? "#4338ca" : "#c4b5fd"} strokeWidth="2" />
          <rect x="360" y="52" width="38" height="32" rx="4" fill="#fde047" transform="rotate(-3 379 68)" />
          <rect x="412" y="50" width="40" height="34" rx="4" fill="#f9a8d4" transform="rotate(2 432 67)" />
          <rect x="468" y="54" width="44" height="32" rx="4" fill="#93c5fd" transform="rotate(-2 490 70)" />
          <rect x="378" y="98" width="52" height="34" rx="4" fill="#86efac" />
          <rect x="448" y="98" width="56" height="34" rx="4" fill="#c4b5fd" />
          {/* String fairy lights across room */}
          <path d="M20,22 Q220,56 440,26 Q660,58 860,20" fill="none" stroke={isNight ? "#6366f1" : "#a78bfa"} strokeWidth="1.6" />
          {[100, 200, 310, 420, 535, 650, 765].map((x, i) => (
            <g key={x}>
              <circle cx={x} cy={30 + (i % 2) * 12} r="4.2" fill="#fde68a" className="sc-twk" style={{ animationDelay: `${i * 0.35}s` }} />
              {isNight && <circle cx={x} cy={30 + (i % 2) * 12} r="14" fill="#fde68a" opacity=".18" />}
            </g>
          ))}
        </>
      );

    case "tree":
      return (
        <>
          <SkyLayer isNight={isNight} uid="tree" />
          <path d="M0,210 Q280,175 560,200 Q720,215 880,188 L880,420 L0,420 Z" fill={isNight ? "#14532d" : "#4ade80"} opacity=".82" />
          <path d="M0,265 Q340,235 880,260 L880,420 L0,420 Z" fill={isNight ? "#0f3f23" : "#22c55e"} opacity=".75" />
          <ellipse cx="660" cy="52" rx="195" ry="56" fill={isNight ? "#064e3b" : "#15803d"} />
          <ellipse cx="785" cy="72" rx="125" ry="40" fill={isNight ? "#065f46" : "#16a34a"} />
          <path d="M715,290 Q728,175 720,76 L754,76 Q746,175 766,290 Z" fill={isNight ? "#451a03" : "#78350f"} />
          {isNight
            ? [[320, 126], [450, 148], [570, 114], [650, 168], [220, 170]].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="3" fill="#fef08a" className="sc-ff" style={{ animationDelay: `${i * 0.55}s` }} />
              ))
            : [[410, 72], [520, 88], [610, 66], [700, 82], [330, 96]].map(([x, y], i) => (
                <ellipse key={i} cx={x} cy={y} rx="4.5" ry="2.4" fill="#f9a8d4" className="sc-petal" style={{ animationDelay: `${i * 0.85}s` }} />
              ))}
        </>
      );

    case "lab":
      return (
        <>
          <rect width="880" height="420" fill={isNight ? "#0f172a" : "#eef2ff"} />
          <rect x="40" y="18" width="800" height="74" rx="8" fill={isNight ? "#1e1b4b" : "#93c5fd"} />
          <circle cx="775" cy="48" r={isNight ? 12 : 14} fill={isNight ? "#fef08a" : "#fde68a"} />
          {[110, 360, 620].map((x, i) => (
            <g key={x}>
              <rect x={x} y="114" width="144" height="82" rx="8" fill="#1e293b" stroke="#475569" strokeWidth="2.5" />
              <rect x={x + 8} y="122" width="128" height="66" rx="4" fill={i === 1 ? "#312e81" : "#1e3a8a"} />
              <rect x={x + 18} y="134" width="58" height="6" rx="3" fill="#38bdf8" opacity=".9" />
              <rect x={x + 18} y="148" width="92" height="5" rx="2.5" fill="#a78bfa" opacity=".72" />
              <rect x={x + 18} y="162" width="74" height="5" rx="2.5" fill="#34d399" opacity=".76" />
              <rect x={x + 62} y="196" width="20" height="14" fill="#64748b" />
            </g>
          ))}
        </>
      );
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
      style={{ height: 420 }}
    >
      <svg
        viewBox="0 0 880 420"
        preserveAspectRatio="xMidYMin slice"
        className="w-full h-full block"
        style={{ opacity: isNight ? 0.56 : 0.44 }}
      >
        <SceneArtwork scene={scene} isNight={isNight} />
      </svg>
      {/* Gradual multi-stop fade into the exact active theme's --bg-base */}
      <div
        className="absolute inset-x-0 bottom-0"
        style={{
          height: 330,
          background:
            "linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--bg-base) 20%, transparent) 26%, color-mix(in srgb, var(--bg-base) 58%, transparent) 58%, color-mix(in srgb, var(--bg-base) 90%, transparent) 84%, var(--bg-base) 100%)",
        }}
      />
      {/* Gentle left legibility scrim so screen titles stay high-contrast */}
      <div
        className="absolute inset-y-0 left-0"
        style={{
          width: "46%",
          background:
            "linear-gradient(90deg, color-mix(in srgb, var(--bg-base) 68%, transparent) 0%, color-mix(in srgb, var(--bg-base) 24%, transparent) 60%, transparent 100%)",
        }}
      />
    </div>
  );
}
