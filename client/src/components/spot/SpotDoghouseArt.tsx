/**
 * Spot's doghouse artwork: 5 upgrade levels (starter doghouse -> doggie mansion).
 * Used full-size in Settings (with Spot lying in the doorway or paw prints when he's out) and as
 * small previews of every level in the shop's Doghouse tab (no dog).
 *
 * The arched doorway is identical on every level (viewBox 280x185, doorway threshold at 140,166) so the
 * "let out" / "go inside" animations in SpotDoghouseCard stay aligned whatever the level.
 */
import { useId } from "react";
import { buildSpotMarkup, coatPalette, hatMarkup, type SpotCoat } from "./spotArtwork.ts";

/** Front-facing wardrobe outfits tailored to Spot lying inside the doghouse doorway (centered around x=0). */
function DoghouseCostume({ id }: { id: string | null | undefined }) {
  switch (id) {
    case "costume_scarf":
      return (
        <g>
          <path d="M-13,-18 Q0,-10 13,-18 L11,-12 Q0,-5 -11,-12 Z" fill="#ef4444" stroke="#b91c1c" strokeWidth=".8" />
          <path d="M-5,-12 L-5,-2 M0,-10 L0,-1 M5,-12 L5,-2" stroke="#fecaca" strokeWidth="1" />
          <path d="M-1,-11 L-4,0 L3,0 L4,-10 Z" fill="#dc2626" />
        </g>
      );
    case "costume_bumblebee":
      return (
        <g>
          <ellipse cx="-11" cy="-26" rx="5.5" ry="9" transform="rotate(-24 -11 -26)" fill="#e0f2fe" fillOpacity=".88" stroke="#38bdf8" strokeWidth="1" />
          <ellipse cx="10" cy="-25" rx="5.5" ry="9" transform="rotate(24 10 -25)" fill="#f0f9ff" fillOpacity=".88" stroke="#7dd3fc" strokeWidth="1" />
          <rect x="-20" y="-22.6" width="33" height="19.6" rx="6" fill="#facc15" stroke="#ca8a04" strokeWidth="1" />
          <rect x="-15" y="-22.6" width="4" height="19.6" fill="#1c1b33" />
          <rect x="-5" y="-22.6" width="4" height="19.6" fill="#1c1b33" />
          <rect x="5" y="-22.6" width="4" height="19.6" fill="#1c1b33" />
        </g>
      );
    case "costume_hotdog":
      return (
        <g>
          <rect x="-24" y="-23" width="9" height="20.4" rx="4.5" fill="#f59e0b" stroke="#b45309" strokeWidth="1" />
          <rect x="11" y="-23" width="9" height="20.4" rx="4.5" fill="#f59e0b" stroke="#b45309" strokeWidth="1" />
          <rect x="-17" y="-22.2" width="30" height="18.8" rx="6" fill="#dc2626" stroke="#991b1b" strokeWidth=".9" />
          <path d="M-13,-13 Q-9,-18 -5,-13 T3,-13 T11,-13" fill="none" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case "costume_raincoat":
      return (
        <g>
          <rect x="-20" y="-22.6" width="33" height="19.6" rx="5" fill="#fde047" stroke="#ca8a04" strokeWidth="1" />
          <path d="M0,-21 V-3" stroke="#ca8a04" strokeWidth="1.1" />
          <circle cx="-3.5" cy="-14" r="1.4" fill="#ca8a04" />
          <circle cx="-3.5" cy="-8" r="1.4" fill="#ca8a04" />
          <rect x="-12" y="-23.6" width="24" height="4.4" rx="2" fill="#facc15" stroke="#ca8a04" strokeWidth=".8" />
        </g>
      );
    case "costume_cape":
      return (
        <g>
          <path d="M-14,-21 L-28,-3 L22,-3 L12,-21 Z" fill="#dc2626" stroke="#991b1b" strokeWidth="1" strokeLinejoin="round" />
          <circle cx="-11" cy="-16.5" r="2.2" fill="#fbbf24" stroke="#b45309" strokeWidth=".6" />
          <circle cx="11" cy="-16.5" r="2.2" fill="#fbbf24" stroke="#b45309" strokeWidth=".6" />
        </g>
      );
    case "costume_gown":
      return (
        <g>
          <rect x="-20" y="-22.6" width="33" height="19.6" rx="4.2" fill="#1e293b" stroke="#0f172a" strokeWidth=".9" />
          <rect x="-9" y="-22.6" width="4" height="19.6" fill="#fbbf24" />
          <rect x="4" y="-22.6" width="4" height="19.6" fill="#fbbf24" />
        </g>
      );
    case "costume_astronaut":
      return (
        <g>
          <rect x="-21" y="-22.6" width="35" height="19.6" rx="6" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1" />
          <rect x="-15" y="-9.5" width="24" height="2.8" rx="1.4" fill="#fb923c" />
          <rect x="-5.5" y="-17.2" width="11" height="6.8" rx="1.6" fill="#0ea5e9" stroke="#0369a1" strokeWidth=".7" />
          <circle cx="-2.6" cy="-13.8" r="1.2" fill="#fde047" />
          <circle cx="2.6" cy="-13.8" r="1.2" fill="#34d399" />
        </g>
      );
    default:
      return null;
  }
}

type Props = {
  level: number;
  inside?: boolean;
  settleIn?: boolean;
  coat?: SpotCoat;
  petName?: string;
  hat?: string | null;
  costume?: string | null;
  /** Shop preview: no dog, no bowl, no paw prints. */
  preview?: boolean;
  className?: string;
};

const WINDOW_GLOW = "#fde68a";

function Window({ x, y, w = 24, h = 24, round = false, shutters = false, lit = false }: { x: number; y: number; w?: number; h?: number; round?: boolean; shutters?: boolean; lit?: boolean }) {
  const glass = lit ? WINDOW_GLOW : "#bae6fd";
  return (
    <g>
      {shutters && (
        <>
          <rect x={x - 4.5} y={y} width="4.5" height={h} rx="1" fill="#15803d" />
          <rect x={x + w} y={y} width="4.5" height={h} rx="1" fill="#15803d" />
        </>
      )}
      {round ? (
        <>
          <circle cx={x + w / 2} cy={y + h / 2} r={w / 2} fill={glass} stroke="#92400e" strokeWidth="1.6" />
          <path d={`M${x + w / 2},${y}V${y + h}M${x},${y + h / 2}H${x + w}`} stroke="#92400e" strokeWidth="1.2" />
        </>
      ) : (
        <>
          <rect x={x} y={y} width={w} height={h} rx="3" fill={glass} stroke="#92400e" strokeWidth="1.6" />
          <path d={`M${x + w / 2},${y}V${y + h}M${x},${y + h / 2}H${x + w}`} stroke="#92400e" strokeWidth="1.2" />
          <path d={`M${x + 3},${y + 5}l4,-3`} stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".7" />
        </>
      )}
    </g>
  );
}

function FlowerBox({ x, y, w = 28 }: { x: number; y: number; w?: number }) {
  const cols = ["#f472b6", "#fde047", "#fb7185", "#c084fc", "#f472b6"];
  return (
    <g>
      <rect x={x} y={y} width={w} height="6" rx="1.5" fill="#92400e" />
      {cols.map((c, i) => (
        <g key={i}>
          <circle cx={x + 4 + (i * (w - 8)) / 4} cy={y - 1.6} r="2.2" fill={c} />
          <circle cx={x + 4 + (i * (w - 8)) / 4} cy={y - 1.6} r=".8" fill="#fef3c7" />
        </g>
      ))}
      <path d={`M${x + 2},${y}q2,-3 4,0M${x + w - 8},${y}q2,-3 4,0`} stroke="#16a34a" strokeWidth="1.2" fill="none" />
    </g>
  );
}

function Picket({ x, y = 150, h = 18 }: { x: number; y?: number; h?: number }) {
  return <path d={`M${x},${y + h}V${y + 3}L${x + 2},${y}L${x + 4},${y + 3}V${y + h}Z`} fill="#fffbeb" stroke="#d6bc8c" strokeWidth=".8" />;
}

function Fence({ from, to }: { from: number; to: number }) {
  const posts: number[] = [];
  for (let x = from; x <= to; x += 7) posts.push(x);
  return (
    <g>
      <rect x={from} y="156" width={to - from + 4} height="2.2" fill="#d6bc8c" />
      <rect x={from} y="163" width={to - from + 4} height="2.2" fill="#d6bc8c" />
      {posts.map((x) => <Picket key={x} x={x} />)}
    </g>
  );
}

function Nameplate({ text, font, y = 54, ornate = false }: { text: string; font: number; y?: number; ornate?: boolean }) {
  return (
    <g>
      <rect x="92" y={y} width="96" height="22" rx="11" fill="#fef3c7" stroke={ornate ? "#b45309" : "#d97706"} strokeWidth={ornate ? 2.4 : 1.8} />
      <circle cx="100" cy={y + 11} r="1.8" fill="#d97706" />
      <circle cx="180" cy={y + 11} r="1.8" fill="#d97706" />
      <text x="140" y={y + 14.5} textAnchor="middle" fontSize={font} fontWeight="800" fill="#92400e">{text}</text>
    </g>
  );
}

function Smoke({ x, y }: { x: number; y: number }) {
  return (
    <g fill="#e2e8f0" opacity=".85">
      <circle cx={x} cy={y} r="4" />
      <circle cx={x + 5} cy={y - 8} r="5" opacity=".75" />
      <circle cx={x + 12} cy={y - 17} r="6" opacity=".55" />
    </g>
  );
}

function Flag({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path d={`M${x},${y}V${y - 18}`} stroke="#78350f" strokeWidth="1.5" strokeLinecap="round" />
      <path d={`M${x},${y - 18}L${x + 14},${y - 14}L${x},${y - 9}Z`} fill="#ef4444" stroke="#b91c1c" strokeWidth=".7" />
      <circle cx={x} cy={y - 19} r="1.6" fill="#fbbf24" />
    </g>
  );
}

function Lamp({ x }: { x: number }) {
  return (
    <g>
      <rect x={x - 1} y="140" width="2.4" height="28" fill="#44403c" />
      <rect x={x - 4} y="132" width="9" height="10" rx="2" fill="#fde68a" stroke="#44403c" strokeWidth="1.2" />
      <circle cx={x + 0.2} cy="137" r="9" fill="#fde68a" opacity=".22" />
    </g>
  );
}

function Topiary({ x, y = 164, r = 8 }: { x: number; y?: number; r?: number }) {
  return (
    <g>
      <rect x={x - 5} y={y - 5} width="10" height="9" rx="1.5" fill="#b45309" stroke="#78350f" strokeWidth=".8" />
      <rect x={x - 1} y={y - 11} width="2" height="7" fill="#78350f" />
      <circle cx={x} cy={y - 13 - r / 2} r={r} fill="#16a34a" stroke="#166534" strokeWidth=".9" />
      <circle cx={x - 2.4} cy={y - 15 - r / 2} r="1.1" fill="#86efac" opacity=".8" />
    </g>
  );
}

function Hedge({ x, w }: { x: number; w: number }) {
  return (
    <g>
      <rect x={x} y="152" width={w} height="16" rx="7" fill="#22c55e" stroke="#15803d" strokeWidth="1" />
      {[0.25, 0.55, 0.8].map((t) => <circle key={t} cx={x + w * t} cy={158} r="1.6" fill="#86efac" opacity=".7" />)}
      <circle cx={x + w * 0.4} cy="154" r="1.5" fill="#fb7185" />
      <circle cx={x + w * 0.7} cy="155" r="1.5" fill="#fde047" />
    </g>
  );
}

export function doghouseMetrics(level: number) {
  const lvl = Math.min(5, Math.max(1, Math.round(level)));
  switch (lvl) {
    case 1:
      return {
        viewBox: "15 0 250 185",
        vbY: 0,
        vbH: 185,
        cardClass: "w-[230px] sm:w-[250px] max-w-full h-auto select-none overflow-visible",
        shopClass: "w-16 sm:w-[70px] h-auto shrink-0",
      };
    case 2:
      return {
        viewBox: "0 0 280 185",
        vbY: 0,
        vbH: 185,
        cardClass: "w-[265px] sm:w-[290px] max-w-full h-auto select-none overflow-visible",
        shopClass: "w-[74px] sm:w-[82px] h-auto shrink-0",
      };
    case 3:
      return {
        viewBox: "-45 -42 370 227",
        vbY: -42,
        vbH: 227,
        cardClass: "w-[340px] sm:w-[375px] max-w-full h-auto select-none overflow-visible",
        shopClass: "w-[92px] sm:w-[104px] h-auto shrink-0",
      };
    case 4:
      return {
        viewBox: "-95 -150 470 335",
        vbY: -150,
        vbH: 335,
        cardClass: "w-full max-w-[475px] h-auto select-none overflow-visible",
        shopClass: "w-[112px] sm:w-[128px] h-auto shrink-0",
      };
    default:
      return {
        viewBox: "-175 -245 630 430",
        vbY: -245,
        vbH: 430,
        cardClass: "w-full max-w-[590px] h-auto select-none overflow-visible",
        shopClass: "w-[128px] sm:w-[148px] h-auto shrink-0",
      };
  }
}

/** Spot poking his head & paws out of a 2nd-floor balcony / open palace window. */
function BalconySpotPeek({
  c,
  hatSvg,
  hasAstroHelmet,
  costume,
  scale = 0.72,
}: {
  c: ReturnType<typeof coatPalette>;
  hatSvg: string;
  hasAstroHelmet: boolean;
  costume: string | null;
  scale?: number;
}) {
  const scarfTail = costume === "costume_scarf";
  return (
    <g transform={`scale(${scale})`}>
      <g transform="translate(0, 4)">
        <path d="M-18,-22 Q-29,-22 -28,-8 Q-27,0 -19,-2 Q-14,-8 -15,-18 Z" fill={c.shade} />
        <path d="M18,-22 Q29,-22 28,-8 Q27,0 19,-2 Q14,-8 15,-18 Z" fill={c.peri} />
        <rect x="-18.5" y="-28" width="37" height="27" rx="13" fill={c.lav} />
        <rect x="-13.5" y="-24" width="27" height="14.5" rx="6.8" fill={c.ink} />
        <g className="sp-eye">
          <circle cx="-5.5" cy="-18.5" r="3.4" fill={c.amb} />
          <circle cx="-4.4" cy="-19.8" r="1.2" fill="#fffbeb" />
          <circle cx="5.5" cy="-18.5" r="3.4" fill={c.amb} />
          <circle cx="6.6" cy="-19.8" r="1.2" fill="#fffbeb" />
        </g>
        <circle cx="-11.5" cy="-9.5" r="2.2" fill="#fb7185" opacity=".45" />
        <circle cx="11.5" cy="-9.5" r="2.2" fill="#fb7185" opacity=".45" />
        <path d="M-3,-7.6 Q0,-5.4 3,-7.6" fill="none" stroke={c.shade} strokeWidth="1.4" strokeLinecap="round" />
        {scarfTail && <path d="M-12,0 Q0,7 12,0 L9,7 L-9,7 Z" fill="#ef4444" />}
        {/* happy front paws resting on the window / balcony sill */}
        <ellipse cx="-14" cy="2" rx="7" ry="4" fill={c.lav} stroke={c.shade} strokeWidth="1.3" />
        <ellipse cx="14" cy="2" rx="7" ry="4" fill={c.lav} stroke={c.shade} strokeWidth="1.3" />
        {hasAstroHelmet && (
          <g>
            <ellipse cx="0" cy="-14.5" rx="23" ry="19.5" fill="rgba(186,230,253,0.16)" stroke="#cbd5e1" strokeWidth="2.2" />
            <path d="M-15,-24 Q-10.5,-30.5 -3.5,-31.8" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity=".78" />
          </g>
        )}
        {hatSvg && <g transform="translate(0,-27.4) scale(2.2) translate(-14.7,29)" dangerouslySetInnerHTML={{ __html: hatSvg }} />}
      </g>
    </g>
  );
}

/** Everything behind the doorway: walls, roofs, towers, wings, slides, signs. */
function HouseBack({
  level,
  sign,
  signFont,
  id,
  balconySpot,
  slideSpot,
}: {
  level: number;
  sign: string;
  signFont: number;
  id: string;
  balconySpot: React.ReactNode;
  slideSpot: React.ReactNode;
}) {
  if (level <= 1) {
    return (
      <g>
        <path d="M62,76 L218,76 L218,164 Q218,168 214,168 L66,168 Q62,168 62,164 Z" fill={`url(#${id}wall)`} stroke="#a5b4fc" strokeWidth="2" />
        <path d="M74,76 L140,30 L206,76 Z" fill={`url(#${id}wall)`} />
        {[96, 118, 140].map((y) => <line key={y} x1="64" y1={y} x2="216" y2={y} stroke="#c4b5fd" strokeWidth="1.2" opacity=".52" />)}
        <path d="M38,84 L140,16 L242,84 L228,93 L140,34 L52,93 Z" fill={`url(#${id}roof)`} stroke="#312e81" strokeWidth="2" strokeLinejoin="round" />
        <path d="M46,87 L140,24 L234,87" fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="140" cy="16" r="5" fill="#fbbf24" stroke="#b45309" strokeWidth="1.4" />
        <Nameplate text={sign} font={signFont} />
      </g>
    );
  }

  if (level === 2) {
    return (
      <g>
        {/* chimney sits behind the roof */}
        <rect x="174" y="20" width="20" height="44" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="1.4" />
        <path d="M174,32h20M174,44h20M184,20v12M180,32v12M188,44v12" stroke="#fca5a5" strokeWidth=".8" opacity=".7" />
        <rect x="171" y="16" width="26" height="6" rx="1.5" fill="#7f1d1d" />
        <Smoke x={184} y={10} />
        <path d="M62,76 L218,76 L218,164 Q218,168 214,168 L66,168 Q62,168 62,164 Z" fill={`url(#${id}wall)`} stroke="#d6a56a" strokeWidth="2" />
        <path d="M74,76 L140,30 L206,76 Z" fill={`url(#${id}wall)`} />
        <path d="M62,148H218" stroke="#a8a29e" strokeWidth="1" />
        <rect x="62" y="148" width="156" height="20" fill="#d6d3d1" opacity=".75" />
        {[72, 92, 112, 132, 152, 172, 192, 212].map((x, i) => <path key={x} d={`M${x},${148 + (i % 2) * 10}v10`} stroke="#a8a29e" strokeWidth=".8" />)}
        <path d="M62,158H218" stroke="#a8a29e" strokeWidth=".8" />
        <path d="M38,84 L140,16 L242,84 L228,93 L140,34 L52,93 Z" fill={`url(#${id}roof)`} stroke="#7c2d12" strokeWidth="2" strokeLinejoin="round" />
        {[40, 52, 64, 76].map((d) => <path key={d} d={`M${d + 6},${96 - d * 0.62 + 2}L${140 - (140 - d) * 0.05},${96 - d * 0.62 + 2}`} stroke="none" />)}
        <path d="M46,87 L140,24 L234,87" fill="none" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M70,76 L110,49 M100,76 L120,62 M210,76 L170,49 M180,76 L160,62" stroke="#9a3412" strokeWidth="1" opacity=".5" />
        <Window x={69} y={102} w={22} h={24} shutters />
        <Window x={189} y={102} w={22} h={24} shutters />
        <FlowerBox x={66} y={130} w={28} />
        <FlowerBox x={186} y={130} w={28} />
        <Nameplate text={sign} font={signFont} />
      </g>
    );
  }

  if (level === 3) {
    return (
      <g>
        {/* outer garden pergolas & rose trellises */}
        {[-36, 268].map((px) => (
          <g key={px}>
            <rect x={px + 2} y="120" width="3.2" height="48" fill="#92400e" />
            <rect x={px + 42} y="120" width="3.2" height="48" fill="#92400e" />
            <path d={`M${px - 3},120 H${px + 50} L${px + 47},113 H${px} Z`} fill="#b45309" stroke="#78350f" strokeWidth="1" />
            <path d={`M${px + 5},122 Q${px + 23},137 ${px + 41},122`} fill="none" stroke="#16a34a" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx={px + 12} cy="127" r="2.2" fill="#f472b6" />
            <circle cx={px + 23} cy="131" r="2.4" fill="#fde047" />
            <circle cx={px + 34} cy="127" r="2.2" fill="#fb7185" />
          </g>
        ))}
        {/* Tranquil lily-pad garden pond on the left lawn */}
        <ellipse cx="-12" cy="167" rx="22" ry="6.2" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.2" />
        <ellipse cx="-12" cy="167" rx="18" ry="4.4" fill="#38bdf8" />
        <ellipse cx="-18" cy="167" rx="4.2" ry="1.8" fill="#22c55e" />
        <ellipse cx="-6" cy="168" rx="3.4" ry="1.4" fill="#16a34a" />
        <circle cx="-18" cy="165.4" r="2.1" fill="#f472b6" />
        {/* Sunlit glass conservatory wings */}
        {[12, 218].map((wx) => (
          <g key={wx}>
            <path d={`M${wx - 4},104 L${wx + 4},82 L${wx + 46},82 L${wx + 54},104 Z`} fill="#bae6fd" fillOpacity=".78" stroke="#0284c7" strokeWidth="1.6" strokeLinejoin="round" />
            <path d={`M${wx + 14},82 L${wx + 10},104 M${wx + 25},82 V104 M${wx + 36},82 L${wx + 40},104`} stroke="#e0f2fe" strokeWidth="1" />
            <rect x={wx} y="104" width="50" height="64" fill={`url(#${id}wall)`} stroke="#6366f1" strokeWidth="1.8" />
            <Window x={wx + 12} y={114} w={26} h={24} lit />
            <FlowerBox x={wx + 11} y={142} w={28} />
          </g>
        ))}
        {/* chimney */}
        <rect x="180" y="16" width="18" height="44" fill="#9f1239" stroke="#4c0519" strokeWidth="1.3" />
        <rect x="177" y="12" width="24" height="6" rx="1.5" fill="#4c0519" />
        <Smoke x={189} y={6} />
        {/* central villa with 1.5-storey loft dormer */}
        <path d="M62,76 L218,76 L218,164 Q218,168 214,168 L66,168 Q62,168 62,164 Z" fill={`url(#${id}wall)`} stroke="#a5b4fc" strokeWidth="2" />
        <path d="M74,76 L140,26 L206,76 Z" fill={`url(#${id}wall)`} />
        {[96, 118, 140].map((y) => <line key={y} x1="64" y1={y} x2="216" y2={y} stroke="#c4b5fd" strokeWidth="1.2" opacity=".45" />)}
        <path d="M36,84 L140,12 L244,84 L228,93 L140,30 L52,93 Z" fill={`url(#${id}roof)`} stroke="#312e81" strokeWidth="2" strokeLinejoin="round" />
        {/* arched skylight loft dormer */}
        <path d="M114,34 L114,-4 L166,-4 L166,34 Z" fill={`url(#${id}wall)`} stroke="#4338ca" strokeWidth="1.8" />
        <path d="M108,-4 L140,-30 L172,-4 Z" fill={`url(#${id}roof)`} stroke="#312e81" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M126,28 V10 A14,14 0 0 1 154,10 V28 Z" fill={WINDOW_GLOW} stroke="#92400e" strokeWidth="1.6" />
        <path d="M140,-4 V28 M126,16 H154" stroke="#92400e" strokeWidth="1.1" />
        <circle cx="140" cy="-32" r="4" fill="#fbbf24" stroke="#b45309" strokeWidth="1.2" />
        <Window x={69} y={104} w={22} h={22} round />
        <Window x={189} y={104} w={22} h={22} round />
        <Nameplate text={sign} font={signFont} y={50} />
      </g>
    );
  }

  if (level === 4) {
    return (
      <g>
        {/* outer courtyard stone balustrades + cypresses */}
        {[-86, 286].map((cx) => (
          <g key={cx}>
            <rect x={cx} y="144" width="80" height="24" fill={`url(#${id}wall)`} stroke="#6d28d9" strokeWidth="1.4" />
            <rect x={cx - 2} y="140" width="84" height="5" rx="1.2" fill="#ddd6fe" stroke="#6d28d9" strokeWidth="1" />
            {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={cx + 6 + i * 12} y="145" width="3" height="20" fill="#c4b5fd" opacity=".7" />)}
          </g>
        ))}
        {[-68, 348].map((tx) => (
          <g key={tx}>
            <rect x={tx - 2} y="136" width="4" height="12" fill="#78350f" />
            <ellipse cx={tx} cy="110" rx="10" ry="28" fill="#15803d" stroke="#14532d" strokeWidth="1.2" />
            <ellipse cx={tx - 2.5} cy="102" rx="3" ry="12" fill="#4ade80" opacity=".4" />
          </g>
        ))}
        {/* flanking 1-storey manor wings */}
        {[-52, 282].map((wx) => (
          <g key={wx}>
            <rect x={wx} y="92" width="50" height="76" fill={`url(#${id}wall)`} stroke="#6d28d9" strokeWidth="1.8" />
            <rect x={wx - 2} y="87" width="54" height="6" rx="1.2" fill="#ddd6fe" stroke="#6d28d9" strokeWidth="1.1" />
            <Window x={wx + 14} y={108} w={22} h={30} lit />
            <FlowerBox x={wx + 11} y={142} w={28} />
          </g>
        ))}
        {/* TRUE 2-STOREY twin corner towers (-6..54 and 226..286) rising to spires at y=-128 */}
        {[-4, 224].map((x) => (
          <g key={x}>
            <rect x={x} y="-56" width="60" height="224" fill={`url(#${id}wall)`} stroke="#6d28d9" strokeWidth="2" />
            <rect x={x - 2} y="62" width="64" height="6" rx="1.2" fill="#ddd6fe" stroke="#6d28d9" strokeWidth="1.1" />
            {[-30, -2, 26, 94, 126].map((y, i) => (
              <path key={y} d={`M${x},${y}H${x + 60}M${x + 15 + (i % 2) * 10},${y}v20M${x + 38 + (i % 2) * 10},${y}v20`} stroke="#c4b5fd" strokeWidth=".7" opacity=".4" />
            ))}
            <path d={`M${x - 8},-54 L${x + 30},-124 L${x + 68},-54 Z`} fill={`url(#${id}roof)`} stroke="#312e81" strokeWidth="2" strokeLinejoin="round" />
            <path d={`M${x - 1},-56 L${x + 30},-116`} stroke="#fbbf24" strokeWidth="1.5" opacity=".68" />
            {/* 2nd-storey tall arched tower window */}
            <path d={`M${x + 17},28 V-12 A13,13 0 0 1 ${x + 43},-12 V28 Z`} fill={WINDOW_GLOW} stroke="#92400e" strokeWidth="1.6" />
            <path d={`M${x + 30},-25 V28 M${x + 17},6 H${x + 43}`} stroke="#92400e" strokeWidth="1" />
            {/* 1st-storey tall arched tower window */}
            <path d={`M${x + 18},134 V98 A12,12 0 0 1 ${x + 42},98 V134 Z`} fill={WINDOW_GLOW} stroke="#92400e" strokeWidth="1.6" />
            <path d={`M${x + 30},86 V134 M${x + 18},114 H${x + 42}`} stroke="#92400e" strokeWidth="1" />
          </g>
        ))}
        <Flag x={26} y={-124} />
        <Flag x={254} y={-124} />

        {/* 2 FULL STOREYS central Grand Manor Hall (y=-42..168) */}
        <path d="M54,-42 L226,-42 L226,168 L54,168 Z" fill={`url(#${id}wall)`} stroke="#6d28d9" strokeWidth="2" />
        <path d="M70,-42 L140,-102 L210,-42 Z" fill={`url(#${id}wall)`} />
        {/* 2nd/1st floor cornice ledge */}
        <rect x="51" y="62" width="178" height="7" rx="1.2" fill="#ddd6fe" stroke="#6d28d9" strokeWidth="1.2" />
        {/* pitched steep 2nd-storey Manor slate roof */}
        <path d="M36,-34 L140,-116 L244,-34 L230,-23 L140,-94 L50,-23 Z" fill={`url(#${id}roof)`} stroke="#312e81" strokeWidth="2" strokeLinejoin="round" />
        <path d="M44,-30 L140,-106 L236,-30" fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="140" cy="-116" r="5.5" fill="#fbbf24" stroke="#b45309" strokeWidth="1.4" />

        {/* 2nd-storey tall flanking windows + OPEN CENTRAL SPOT BALCONY WINDOW */}
        <Window x={66} y={-18} w={22} h={42} lit />
        <Window x={192} y={-18} w={22} h={42} lit />
        <path d="M112,56 V6 A28,24 0 0 1 168,6 V56 Z" fill="#171433" stroke="#6d28d9" strokeWidth="2" />
        <ellipse cx="140" cy="24" rx="24" ry="26" fill={`url(#${id}warm)`} />
        {/* Spot poking his head & paws out on the 2nd floor of Grand Manor! */}
        {balconySpot && <g transform="translate(140, 44)">{balconySpot}</g>}
        {/* Stone balcony balustrade across the 2nd floor center */}
        <rect x="106" y="45" width="68" height="4" rx="1.2" fill="#ede9fe" stroke="#6d28d9" strokeWidth="1" />
        {[112, 122, 132, 140, 148, 158, 168].map((bx) => (
          <rect key={bx} x={bx - 1.4} y="49" width="2.8" height="13" fill="#ddd6fe" stroke="#6d28d9" strokeWidth=".6" />
        ))}

        {/* 1st-storey tall arched French windows flanking Spot's front doorway */}
        <Window x={64} y={96} w={22} h={40} lit />
        <Window x={194} y={96} w={22} h={40} lit />
        <Nameplate text={sign} font={signFont} y={65} ornate />
      </g>
    );
  }

  // Level 5 (GRAND PRIZE): TRUE 3 FULL STOREYS Doggie Mansion + 2nd-floor lookout window + animated slide into turquoise pool!
  return (
    <g>
      {/* Left estate courtyard marble fountain, cypresses & grand gate pier */}
      <g>
        <rect x="-162" y="130" width="14" height="38" rx="1.5" fill="#e7e5e4" stroke="#a8a29e" strokeWidth="1.4" />
        <circle cx="-155" cy="125" r="4.5" fill="#fbbf24" stroke="#b45309" strokeWidth="1.1" />
        <ellipse cx="-112" cy="164" rx="24" ry="5.5" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.2" />
        <ellipse cx="-112" cy="162" rx="19" ry="3.4" fill="#38bdf8" opacity=".75" />
        <rect x="-116" y="134" width="8" height="28" fill="#e7e5e4" stroke="#94a3b8" strokeWidth="1" />
        <ellipse cx="-112" cy="134" rx="14" ry="3.6" fill="#cbd5e1" stroke="#64748b" strokeWidth="1" />
        <ellipse cx="-112" cy="133" rx="10" ry="2.1" fill="#7dd3fc" />
        <path d="M-112,132 Q-119,118 -122,132 M-112,132 Q-105,118 -102,132" fill="none" stroke="#bae6fd" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M-112,132 V116" stroke="#e0f2fe" strokeWidth="1.7" strokeLinecap="round" />
      </g>
      {[-138, -74, 344].map((tx) => (
        <g key={tx}>
          <rect x={tx - 2.2} y="136" width="4.4" height="32" fill="#78350f" />
          <ellipse cx={tx} cy="108" rx="11" ry="30" fill="#15803d" stroke="#14532d" strokeWidth="1.2" />
          <ellipse cx={tx - 2.8} cy="100" rx="3.4" ry="13" fill="#4ade80" opacity=".38" />
        </g>
      ))}

      {/* 3rd-floor rooftop Observatory Cupola & Flag rising to y=-240 */}
      <rect x="114" y="-212" width="52" height="40" fill="#fafaf9" stroke="#a8a29e" strokeWidth="1.5" />
      <path d="M106,-212 L140,-236 L174,-212 Z" fill={`url(#${id}roof)`} stroke="#1e293b" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="140" cy="-192" r="9.5" fill={WINDOW_GLOW} stroke="#b45309" strokeWidth="1.5" />
      <path d="M140,-198 V-192 H145" stroke="#78350f" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <Flag x={140} y={-236} />

      {/* 3rd-floor Grand Mansard Slate Roof & Dormers */}
      <path d="M22,-132 L46,-176 L234,-176 L258,-132 Z" fill={`url(#${id}roof)`} stroke="#1e293b" strokeWidth="2.2" strokeLinejoin="round" />
      {[72, 208].map((x) => (
        <g key={x}>
          <path d={`M${x - 12},-146 L${x},-164 L${x + 12},-146 Z`} fill="#e7e5e4" stroke="#78716c" strokeWidth="1.2" />
          <rect x={x - 9} y="-150" width="18" height="16" rx="2" fill={WINDOW_GLOW} stroke="#78716c" strokeWidth="1.2" />
        </g>
      ))}
      <path d="M46,-176H234" stroke="#fbbf24" strokeWidth="2.6" />

      {/* 3 FULL STOREYS central marble palace block (Floor 3: -132..-36, Floor 2: -36..68, Floor 1: 68..168) */}
      <path d="M32,-132 L248,-132 L248,168 L32,168 Z" fill={`url(#${id}wall)`} stroke="#a8a29e" strokeWidth="2" />
      {/* central classical pediment */}
      <path d="M84,-132 L140,-172 L196,-132 Z" fill="#f5f5f4" stroke="#a8a29e" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M96,-135 L140,-164 L184,-135" fill="none" stroke="#d6d3d1" strokeWidth="1.2" />
      <circle cx="140" cy="-151" r="6.8" fill="#fbbf24" stroke="#b45309" strokeWidth="1.4" />
      <path d="M140,-158 V-144 M133,-151 H147" stroke="#b45309" strokeWidth="1" />

      {/* STOREY 3 (-132..-36): tall arched windows + central circular rose window */}
      <Window x={48} y={-114} w={18} h={34} lit />
      <Window x={80} y={-114} w={18} h={34} lit />
      <Window x={126} y={-116} w={28} h={28} round lit />
      <Window x={182} y={-114} w={18} h={34} lit />
      <Window x={214} y={-114} w={18} h={34} lit />
      <rect x="29" y="-58" width="222" height="6" rx="1.2" fill="#e7e5e4" stroke="#a8a29e" strokeWidth="1.1" />

      {/* STOREY 2 (-52..62): palace windows + OPEN CENTRAL 2ND-FLOOR LOOKOUT BALCONY where Spot pokes his head out! */}
      <Window x={46} y={-32} w={20} h={42} lit />
      <Window x={76} y={-32} w={20} h={42} lit />
      <Window x={184} y={-32} w={20} h={42} lit />
      <Window x={214} y={-32} w={20} h={42} lit />
      <path d="M110,42 V-10 A30,26 0 0 1 170,-10 V42 Z" fill="#171433" stroke="#a8a29e" strokeWidth="2" />
      <ellipse cx="140" cy="10" rx="25" ry="26" fill={`url(#${id}warm)`} />
      {/* Spot poking his head out of the 2nd floor window (animated in loop on Level 5!) */}
      {balconySpot && (
        <g transform="translate(140, 26)">
          <g className="dh-balcony-peek">{balconySpot}</g>
        </g>
      )}
      {/* 2nd-floor marble balcony balustrade over portico */}
      <rect x="104" y="28" width="72" height="4" rx="1.2" fill="#f5f5f4" stroke="#a8a29e" strokeWidth="1" />
      {[110, 120, 130, 140, 150, 160, 170].map((bx) => (
        <rect key={bx} x={bx - 1.5} y="32" width="3" height="12" fill="#e7e5e4" stroke="#a8a29e" strokeWidth=".6" />
      ))}
      <rect x="29" y="64" width="222" height="6" rx="1.2" fill="#e7e5e4" stroke="#a8a29e" strokeWidth="1.1" />

      {/* STOREY 1 (70..168): tall arched French windows flanking ground doorway */}
      <Window x={42} y={88} w={16} h={42} lit />
      <Window x={222} y={88} w={16} h={42} lit />

      {/* 2-STOREY Estate Side Wings (-64..32 and 248..344, Floor 2 rooftop terrace at y=-18) */}
      {[-64, 248].map((x) => (
        <g key={x}>
          <rect x={x} y="-18" width="96" height="186" fill={`url(#${id}wall)`} stroke="#a8a29e" strokeWidth="2" />
          <rect x={x - 2} y="-23" width="100" height="6" rx="1.5" fill="#d6d3d1" stroke="#a8a29e" strokeWidth="1" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <rect key={i} x={x + 4 + i * 7.8} y="-29" width="2.5" height="6" fill="#d6d3d1" />)}
          <rect x={x} y="66" width="96" height="5" fill="#d6d3d1" stroke="#a8a29e" strokeWidth=".9" />
          {/* 2nd-storey wing windows */}
          <Window x={x + 14} y={6} w={22} h={36} lit />
          <Window x={x + 58} y={6} w={22} h={36} lit />
          {/* 1st-storey wing windows */}
          <Window x={x + 14} y={92} w={22} h={40} lit />
          <Window x={x + 58} y={92} w={22} h={40} lit />
        </g>
      ))}
      {/* festive fairy lights across both wing parapets */}
      {[-64, 248].map((x) => (
        <g key={x}>
          <path d={`M${x},-20 Q${x + 48},-5 ${x + 96},-20`} fill="none" stroke="#78716c" strokeWidth="1" />
          {[0.12, 0.28, 0.44, 0.6, 0.76, 0.9].map((t, i) => (
            <circle key={t} cx={x + 96 * t} cy={-20 + 12 * Math.sin(Math.PI * t)} r="2.2" fill={["#fb7185", "#fde047", "#34d399", "#60a5fa", "#c084fc", "#fb923c"][i]} />
          ))}
        </g>
      ))}

      {/* HUGE 2nd-Floor-to-Pool CURVING WATERSLIDE + LUXURY POOL (x: 336..455)! */}
      <g>
        {/* Tall structural support legs under the big slide */}
        <rect x="366" y="34" width="5" height="134" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
        <rect x="386" y="88" width="5" height="80" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
        <rect x="404" y="132" width="4.5" height="36" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
        <path d="M344,72 L366,58 M366,118 L386,102" stroke="#64748b" strokeWidth="1.4" />

        {/* Large Luxury Turquoise Mansion Pool */}
        <ellipse cx="402" cy="168" rx="52" ry="13.5" fill="#f5f5f4" stroke="#a8a29e" strokeWidth="1.6" />
        <ellipse cx="402" cy="168" rx="46" ry="10.2" fill="#0ea5e9" stroke="#0369a1" strokeWidth="1" />
        <ellipse cx="401" cy="167" rx="39" ry="7.4" fill="#38bdf8" opacity=".62" />
        <path d="M368,167 Q380,164 392,167 M410,172 Q422,169 434,172" fill="none" stroke="#e0f2fe" strokeWidth="1.2" strokeLinecap="round" opacity=".82" />
        {/* Chrome pool ladder */}
        <path d="M432,163 V151 A3,3 0 0 1 438,151 V163 M439,165 V153 A3,3 0 0 1 445,153 V165" fill="none" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M432,158 H439 M432,161 H439" stroke="#cbd5e1" strokeWidth="1.1" />
        {/* Floating yellow rubber ducky */}
        <ellipse cx="372" cy="169" rx="3.8" ry="2.4" fill="#facc15" stroke="#ca8a04" strokeWidth=".65" />
        <circle cx="374.5" cy="166.2" r="2" fill="#facc15" stroke="#ca8a04" strokeWidth=".65" />
        <polygon points="376.5,166.1 378.4,166.7 376.5,167.3" fill="#fb923c" />

        {/* Big Rooftop Entry Arch at 2nd-floor terrace + Sweeping 180px-tall Golden Waterslide! */}
        <path d="M322,-23 V-42 A13,12 0 0 1 346,-42 V-23" fill="none" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
        <path
          d="M336,-22 C384,-16 380,58 394,104 C404,134 410,152 424,161 L416,168 C400,158 392,138 380,106 C366,62 370,-6 330,-13 Z"
          fill="#fbbf24"
          stroke="#b45309"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M336,-25 C386,-19 382,56 396,102 C406,132 412,150 425,159" fill="none" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M330,-14 C370,-8 366,62 380,106 C392,138 400,158 416,166" fill="none" stroke="#ef4444" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M352,-6 C374,26 382,78 402,132" fill="none" stroke="#fef9c3" strokeWidth="2.4" strokeLinecap="round" opacity=".82" />

        {/* Animated Mini-Spot sliding ALL THE WAY DOWN into the pool + animated splash! */}
        {slideSpot}
        <ellipse
          cx="420"
          cy="166"
          rx="14"
          ry="4.2"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="1.8"
          className={slideSpot ? "dh-water-ripple" : undefined}
          opacity={slideSpot ? undefined : 0.75}
        />
        <g className={slideSpot ? "dh-pool-splash" : undefined}>
          <ellipse cx="420" cy="165" rx="9" ry="3.2" fill="#e0f2fe" opacity=".92" />
          <path d="M408,163 Q413,146 420,158 Q427,145 433,163" fill="none" stroke="#f0f9ff" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="409" cy="151" r="2.2" fill="#bae6fd" />
          <circle cx="420" cy="144" r="2.6" fill="#ffffff" />
          <circle cx="431" cy="150" r="2.2" fill="#bae6fd" />
        </g>
      </g>

      <Nameplate text={sign} font={signFont} y={44} ornate />
    </g>
  );
}

/** Foreground pieces that overlap the doorway edges (columns, topiary, fences, hedges, lamps...). */
function HouseFront({ level }: { level: number }) {
  if (level === 2) {
    return (
      <g>
        <Fence from={14} to={52} />
        <Fence from={226} to={264} />
      </g>
    );
  }
  if (level === 3) {
    return (
      <g>
        <Hedge x={-38} w={26} />
        <Hedge x={286} w={26} />
        <Lamp x={80} />
        <Lamp x={200} />
        {[[-28, "#fb7185"], [76, "#f472b6"], [92, "#fde047"], [188, "#fb7185"], [204, "#c084fc"], [302, "#fde047"]].map(([x, c]) => (
          <g key={x as number}>
            <path d={`M${x},166v-6`} stroke="#16a34a" strokeWidth="1.4" />
            <circle cx={x as number} cy="158" r="2.6" fill={c as string} />
            <circle cx={x as number} cy="158" r="1" fill="#fff7ed" />
          </g>
        ))}
      </g>
    );
  }
  if (level === 4) {
    return (
      <g>
        <Topiary x={84} />
        <Topiary x={196} />
        <Lamp x={60} />
        <Lamp x={220} />
        <Lamp x={-82} />
        <Lamp x={362} />
        <path d="M112,168 L168,168 L180,185 L100,185 Z" fill="#dc2626" opacity=".78" />
        <path d="M112,168 L100,185 M168,168 L180,185" stroke="#fbbf24" strokeWidth="1.6" />
      </g>
    );
  }
  if (level >= 5) {
    return (
      <g>
        {/* 1st-storey grand portico columns supporting 2nd-floor balcony */}
        {[82, 190].map((x) => (
          <g key={x}>
            <rect x={x} y="72" width="8" height="94" fill="#fafaf9" stroke="#a8a29e" strokeWidth="1.2" />
            <path d={`M${x + 2.6},74V164M${x + 5.4},74V164`} stroke="#d6d3d1" strokeWidth=".7" />
            <rect x={x - 2.2} y="68" width="12.4" height="5" rx="1.2" fill="#e7e5e4" stroke="#a8a29e" strokeWidth="1" />
            <rect x={x - 2.2} y="165" width="12.4" height="4" rx="1" fill="#e7e5e4" stroke="#a8a29e" strokeWidth="1" />
          </g>
        ))}
        {[58, 214].map((x) => (
          <g key={x}>
            <rect x={x} y="72" width="8" height="94" fill="#fafaf9" stroke="#a8a29e" strokeWidth="1.2" />
            <rect x={x - 2.2} y="68" width="12.4" height="5" rx="1.2" fill="#e7e5e4" stroke="#a8a29e" strokeWidth="1" />
          </g>
        ))}
        {/* marble steps + red carpet */}
        <rect x="86" y="166" width="108" height="4" rx="1" fill="#e7e5e4" stroke="#a8a29e" strokeWidth=".8" />
        <rect x="80" y="170" width="120" height="4" rx="1" fill="#f5f5f4" stroke="#a8a29e" strokeWidth=".8" />
        <path d="M112,170 L168,170 L180,185 L100,185 Z" fill="#dc2626" opacity=".85" />
        <path d="M112,170 L100,185 M168,170 L180,185" stroke="#fbbf24" strokeWidth="1.6" />
        <Topiary x={-48} r={9} />
        <Topiary x={328} r={9} />
        <Lamp x={34} />
        <Lamp x={246} />
        <Lamp x={104} />
        <Lamp x={176} />
        <Lamp x={-152} />
      </g>
    );
  }
  return null;
}

export function SpotDoghouseArt({
  level,
  inside = false,
  settleIn = false,
  coat = "silver",
  petName = "Spot",
  hat = null,
  costume = null,
  preview = false,
  className,
}: Props) {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = `dh${rawId}`;
  const lvl = Math.min(5, Math.max(1, Math.round(level)));
  const metrics = doghouseMetrics(lvl);
  const resolvedClass = className ?? (preview ? metrics.shopClass : metrics.cardClass);
  const grassRx = lvl <= 1 ? 115 : lvl === 2 ? 132 : lvl === 3 ? 168 : lvl === 4 ? 216 : 284;
  const bowlX = lvl <= 2 ? 46 : lvl === 3 ? 44 : lvl === 4 ? 36 : 16;
  const bowlY = lvl >= 3 ? 156 : 152;
  const c = coatPalette(coat);
  const signText = petName.trim() || "Spot";
  const signFont = signText.length > 9 ? 7.2 : signText.length > 6 ? 8.4 : 9.6;
  const bowlLabel = signText.length > 8 ? signText.slice(0, 8) : signText;
  const bowlFont = bowlLabel.length > 6 ? 4.4 : 5.4;

  const wallStops: Record<number, [string, string]> = {
    1: ["#f5f3ff", "#ddd6fe"],
    2: ["#fffbeb", "#fde68a"],
    3: ["#f0f9ff", "#bae6fd"],
    4: ["#faf5ff", "#e9d5ff"],
    5: ["#fafaf9", "#e7e5e4"],
  };
  const roofStops: Record<number, [string, string]> = {
    1: ["#6366f1", "#3730a3"],
    2: ["#fb923c", "#c2410c"],
    3: ["#818cf8", "#4338ca"],
    4: ["#a855f7", "#581c87"],
    5: ["#64748b", "#1e293b"],
  };
  const sweaterOn = costume === "costume_sweater";
  const showDog = !preview && inside;
  const hasWardrobeCostume = Boolean(costume && !sweaterOn);
  const hasAstroHelmet = costume === "costume_astronaut";
  const effectiveHat = hat || (costume === "costume_gown" ? "hat_grad" : null);
  const hatSvg = hatMarkup(effectiveHat);
  const balconySpot =
    showDog && lvl >= 4 ? (
      <BalconySpotPeek
        c={c}
        hatSvg={hatSvg}
        hasAstroHelmet={hasAstroHelmet}
        costume={costume}
        scale={lvl >= 5 ? 0.72 : 0.68}
      />
    ) : null;
  const slideSpot =
    showDog && lvl >= 5 ? (
      <g className="dh-mansion-slide">
        <g
          transform="scale(0.85)"
          className="sp-pose-hop"
          dangerouslySetInnerHTML={{ __html: buildSpotMarkup("hop", coat, null, { petName, hat, costume }) }}
        />
      </g>
    ) : null;
  const showDoorwayDog = showDog && lvl < 4;

  return (
    <svg viewBox={metrics.viewBox} className={resolvedClass} aria-hidden="true">
      <defs>
        <radialGradient id={`${id}warm`} cx="50%" cy="55%" r="55%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity={inside ? 0.55 : 0.2} />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}roof`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={roofStops[lvl][0]} />
          <stop offset="100%" stopColor={roofStops[lvl][1]} />
        </linearGradient>
        <linearGradient id={`${id}wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={wallStops[lvl][0]} />
          <stop offset="100%" stopColor={wallStops[lvl][1]} />
        </linearGradient>
        <linearGradient id={`${id}grass`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4ade80" stopOpacity=".45" />
          <stop offset="100%" stopColor="#16a34a" stopOpacity=".12" />
        </linearGradient>
      </defs>

      {/* Grass hill & tiny flowers */}
      <ellipse cx="140" cy="166" rx={grassRx} ry="16" fill={`url(#${id}grass)`} />
      {lvl < 4 && (
        <>
          <path d="M44,162 Q40,152 36,156 M46,162 Q49,151 54,155" fill="none" stroke="#22c55e" strokeWidth="2.2" strokeLinecap="round" opacity=".7" />
          <path d="M234,161 Q230,151 226,155 M236,161 Q239,150 244,154" fill="none" stroke="#22c55e" strokeWidth="2.2" strokeLinecap="round" opacity=".7" />
          <circle cx="48" cy="153" r="2.6" fill="#fde047" opacity=".85" />
          <circle cx="230" cy="154" r="2.4" fill="#f472b6" opacity=".8" />
        </>
      )}

      <HouseBack level={lvl} sign={signText} signFont={signFont} id={id} balconySpot={balconySpot} slideSpot={slideSpot} />

      {/* Deep arched doorway (same on every level) */}
      <path d="M98,168 L98,118 A42,38 0 0 1 182,118 L182,168 Z" fill="#171433" stroke={lvl >= 5 ? "#b45309" : "#6366f1"} strokeWidth="2" />
      <ellipse cx="140" cy="136" rx="38" ry="30" fill={`url(#${id}warm)`} />

      {showDoorwayDog ? (
        <g transform="translate(140, 166)">
          <g className={settleIn ? "dh-settle-in" : undefined}>
            <ellipse cx="0" cy="-1" rx="32" ry="4.5" fill="#09071a" opacity=".55" />
            <g transform="translate(-22, -16)">
              <g className="sp-tail">
                <path d="M0,0 Q-9,-10 -6,-19" fill="none" stroke={c.peri} strokeWidth="2.4" strokeLinecap="round" />
                <circle cx="-6" cy="-21" r="3.4" fill={c.amb} />
              </g>
            </g>
            <rect x="-25" y="-22" width="46" height="19" rx="9.5" fill={c.lav} />
            <path d="M-23,-10 Q-20,-3 -12,-3 H12 Q18,-3 20,-10 Q10,-6 -2,-6 Q-14,-6 -23,-10 Z" fill={c.peri} />
            <rect x="-9" y="-22" width="7.5" height="15" fill={c.cream} />
            {sweaterOn && (
              <>
                <rect x="-18" y="-22.6" width="29" height="19.6" rx="5" fill="#be185d" stroke="#fbcfe8" strokeWidth="1" />
                <rect x="-18" y="-22.6" width="3.5" height="19.6" rx="1.4" fill="#fef3c7" />
                <rect x="7.5" y="-22.6" width="3.5" height="19.6" rx="1.4" fill="#fef3c7" />
              </>
            )}
            {hasWardrobeCostume && <DoghouseCostume id={costume} />}
            <g>
              <rect x="-18" y="-9.5" width="12" height="7" rx="3.4" fill={c.peri} />
              <ellipse cx="-14" cy="-2.2" rx="7.6" ry="4.2" fill={c.lav} stroke={c.shade} strokeWidth="1.2" />
              <line x1="-17" y1="-1" x2="-17" y2="-3.6" stroke={c.shade} strokeWidth="1" strokeLinecap="round" />
              <line x1="-13.5" y1="-0.8" x2="-13.5" y2="-3.8" stroke={c.shade} strokeWidth="1" strokeLinecap="round" />
              <rect x="6" y="-9.5" width="12" height="7" rx="3.4" fill={c.peri} />
              <ellipse cx="14" cy="-2.2" rx="7.6" ry="4.2" fill={c.lav} stroke={c.shade} strokeWidth="1.2" />
              <line x1="13.5" y1="-0.8" x2="13.5" y2="-3.8" stroke={c.shade} strokeWidth="1" strokeLinecap="round" />
              <line x1="17" y1="-1" x2="17" y2="-3.6" stroke={c.shade} strokeWidth="1" strokeLinecap="round" />
            </g>
            <path d="M-11,-17 Q0,-10 11,-17" fill="none" stroke={c.amb} strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="0" cy="-12" r="3" fill={c.amb} />
            <g transform="translate(0, -14)">
              <path d="M-18,-22 Q-29,-22 -28,-8 Q-27,0 -19,-2 Q-14,-8 -15,-18 Z" fill={c.shade} />
              <path d="M18,-22 Q29,-22 28,-8 Q27,0 19,-2 Q14,-8 15,-18 Z" fill={c.peri} />
              <rect x="-18.5" y="-28" width="37" height="27" rx="13" fill={c.lav} />
              <rect x="-13.5" y="-24" width="27" height="14.5" rx="6.8" fill={c.ink} />
              <g className="sp-eye">
                <circle cx="-5.5" cy="-18.5" r="3.4" fill={c.amb} />
                <circle cx="-4.4" cy="-19.8" r="1.2" fill="#fffbeb" />
                <circle cx="5.5" cy="-18.5" r="3.4" fill={c.amb} />
                <circle cx="6.6" cy="-19.8" r="1.2" fill="#fffbeb" />
              </g>
              <circle cx="-11.5" cy="-9.5" r="2.2" fill="#fb7185" opacity=".45" />
              <circle cx="11.5" cy="-9.5" r="2.2" fill="#fb7185" opacity=".45" />
              <path d="M-3,-7.6 Q0,-5.4 3,-7.6" fill="none" stroke={c.shade} strokeWidth="1.4" strokeLinecap="round" />
              {hasAstroHelmet && (
                <g>
                  <ellipse cx="0" cy="-14.5" rx="23" ry="19.5" fill="rgba(186,230,253,0.16)" stroke="#cbd5e1" strokeWidth="2.2" />
                  <path d="M-15,-24 Q-10.5,-30.5 -3.5,-31.8" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity=".78" />
                  <ellipse cx="0" cy="3.2" rx="14.5" ry="3.5" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.1" />
                </g>
              )}
              {hatSvg && <g transform="translate(0,-27.4) scale(2.2) translate(-14.7,29)" dangerouslySetInnerHTML={{ __html: hatSvg }} />}
            </g>
          </g>
        </g>
      ) : !preview ? (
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
      ) : null}

      <HouseFront level={lvl} />

      {!preview && (
        <g transform={`translate(${bowlX}, ${bowlY})`}>
          <ellipse cx="0" cy="13" rx="18" ry="4" fill="#0f172a" opacity=".18" />
          <path d="M-16,0 L16,0 L13,12 L-13,12 Z" fill="#312e81" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="-4" cy="-1.6" r="2.6" fill="#facc15" />
          <circle cx="2" cy="-2.2" r="2.5" fill="#fb923c" />
          <circle cx="6.5" cy="-1.2" r="2.2" fill="#34d399" />
          <text x="0" y="9" textAnchor="middle" fontSize={bowlFont} fontWeight="800" fill="#fef3c7">{bowlLabel}</text>
        </g>
      )}
    </svg>
  );
}
