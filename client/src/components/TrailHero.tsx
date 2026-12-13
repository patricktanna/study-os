/**
 * Inspiring Mountain Climb Hero for My Trail:
 * - Layered landing-page mountain ridges rising seamlessly into the Termtrail Book-Cairn Logo
 *   (the yellow top book is the actual summit peak, topped with a high-contrast coral-rose flag).
 * - Winding switchback trail with clickable per-term stepping stones and little pennant flags
 *   marking each academic year (adaptive spacing so 3-year and 8-year plans alike stay crisp).
 * - Official animated hiking Nong Termie striding uphill with her robot pup & levitating hover-bot
 *   (from landing/futureScene.js).
 * - Nong Termie celebration & course-correction coach strip (proud milestone celebrations when
 *   passing courses / terms / checkpoints, and 1-tap recovery actions + LINE help when off trail).
 * - Preserves the crisp horizontal segmented credit bar & category breakdown underneath.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useT } from "../i18n.tsx";
import { LOGO_BOOKS } from "./logoPaths.ts";
import { NongTerm } from "./NongTerm.tsx";
import { Card, InfoTip, useTheme } from "./ui.tsx";
import { DAY_LOOK, sceneTimeFor } from "../landing/sceneTime.ts";
import { SUPPORT_LINKS } from "../support/supportContact.ts";
import type { CelebrationEvent } from "../trailMilestones.ts";

export type TrailHeroTerm = {
  term: string;
  kind: "1" | "2" | "S";
  credits: number;
};

type TrailHeroProps = {
  credits: { total: number; done: number; thisTerm: number; left: number };
  currentTerm: string;
  terms: TrailHeroTerm[];
  achievable: boolean;
  complete: boolean;
  finishTerm: string | null;
  earliestTerm: string | null;
  target: string;
  pace: number;
  customizedTermCount: number;
  summersOn: boolean;
  otherSummersEarliest: string | null;
  aimTerm: string | null;
  pendingRetakeCount: number;
  unplacedCount: number;
  busy: boolean;
  celebration: CelebrationEvent | null;
  onDismissCelebration: () => void;
  onSelectTerm: (termId: string) => void;
  onEnableSummers: () => void;
  onAimForTerm: (termId: string) => void;
  onOpenTermLimits: () => void;
  termName: (id: string) => string;
  progressInfoAria: string;
  progressInfoBody: string;
  progressSummaryText: string;
  exemptionSummary?: { credits: number; fullTotalCredits: number } | null;
  children?: ReactNode;
};

const TRAIL_PATH = "M 68 232 C 155 224, 185 196, 256 196 C 330 196, 355 162, 430 162 C 505 162, 540 134, 616 126 C 674 120, 694 94, 722 76";

const HERO_CSS = `
.th-legA,.th-legB{transform-box:fill-box;transform-origin:50% 0%;animation:th-leg 1.6s ease-in-out infinite alternate}
.th-legB{animation-delay:-1.6s}
@keyframes th-leg{from{transform:rotate(16deg)}to{transform:rotate(-16deg)}}
.th-step{animation:th-step .8s ease-in-out infinite alternate}
@keyframes th-step{from{transform:translateY(0)}to{transform:translateY(-1.4px)}}
.th-sway{transform-box:fill-box;transform-origin:100% 0%;animation:th-sway .8s ease-in-out infinite alternate}
@keyframes th-sway{from{transform:rotate(-5deg)}to{transform:rotate(6deg)}}
.th-bob{animation:th-bob 3.6s ease-in-out infinite}
@keyframes th-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.8px)}}
.th-brH{animation:th-brH 4.6s ease-in-out -1.1s infinite}
@keyframes th-brH{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.3px)}}
.th-brB{animation:th-brB 4.6s ease-in-out -1.1s infinite}
@keyframes th-brB{0%,100%{transform:translateY(0)}50%{transform:translateY(1px)}}
.th-trot{animation:th-trot .46s ease-in-out infinite alternate}
@keyframes th-trot{from{transform:translateY(0)}to{transform:translateY(-1.6px)}}
.th-wag{transform-box:fill-box;transform-origin:100% 100%;animation:th-wag .36s ease-in-out infinite alternate}
@keyframes th-wag{from{transform:rotate(-16deg)}to{transform:rotate(18deg)}}
.th-eye{transform-box:fill-box;transform-origin:center;animation:th-blink 5.2s linear infinite}
@keyframes th-blink{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.12)}}
.th-star{transform-box:fill-box;transform-origin:center;animation:th-twinkle 2.8s ease-in-out infinite}
.th-star2{transform-box:fill-box;transform-origin:center;animation:th-twinkle 2.8s ease-in-out 1s infinite}
@keyframes th-twinkle{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1.15)}}
.th-pulse{transform-box:fill-box;transform-origin:center;animation:th-pulse 2s ease-in-out infinite}
@keyframes th-pulse{0%,100%{opacity:.22;transform:scale(1)}50%{opacity:.6;transform:scale(1.42)}}
.th-hop{animation:th-hop .75s cubic-bezier(.34,1.56,.64,1) 2}
@keyframes th-hop{0%,100%{transform:translateY(0)}30%{transform:translateY(-11px)}58%{transform:translateY(2px)}78%{transform:translateY(-6px)}}
.th-confetti{animation:th-confetti var(--th-dur,1.1s) cubic-bezier(.16,1,.3,1) forwards}
@keyframes th-confetti{0%{transform:translate(0,0) rotate(0deg) scale(.5);opacity:1}72%{opacity:1}100%{transform:translate(var(--th-dx),var(--th-dy)) rotate(var(--th-rot)) scale(1);opacity:0}}
.th-ring{animation:th-ring .95s ease-out forwards}
@keyframes th-ring{0%{r:6;opacity:.9;stroke-width:3}100%{r:36;opacity:0;stroke-width:.5}}
@media (prefers-reduced-motion: reduce){
  .th-legA,.th-legB,.th-step,.th-sway,.th-bob,.th-brH,.th-brB,.th-trot,.th-wag,.th-eye,.th-star,.th-star2,.th-pulse,.th-hop,.th-confetti,.th-ring{animation:none !important}
}
`;

function injectHeroCss() {
  if (typeof document === "undefined" || document.getElementById("th-hero-styles")) return;
  const style = document.createElement("style");
  style.id = "th-hero-styles";
  style.textContent = HERO_CSS;
  document.head.appendChild(style);
}

const circ = (x: number, y: number, r: number) => `M${x - r},${y}a${r},${r} 0 1 0 ${r * 2},0a${r},${r} 0 1 0 ${-r * 2},0Z`;
const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r},${y}h${(w - 2 * r).toFixed(1)}a${r},${r} 0 0 1 ${r},${r}v${(h - 2 * r).toFixed(1)}a${r},${r} 0 0 1 ${-r},${r}h${(2 * r - w).toFixed(1)}a${r},${r} 0 0 1 ${-r},${-r}v${(2 * r - h).toFixed(1)}a${r},${r} 0 0 1 ${r},${-r}Z`;

const AMB = "#fbbf24", LAV = "#c4bbff", PERI = "#a5a0f0", SHADE = "#7d76d6", INK = "#1c1b33", CORAL = "#f9a8d4", CREAM = "#ede9fe";
const NT = {
  hair: "#2B1B3D", skin: "#FFD9C0", neck: "#F2C0A4", hand: "#E8B294", cheek: "#FF8FA6", mouth: "#7A2038",
  shirt: "#FAFAFF", line: "#CFCAE6", tie: "#1E2A78", gold: "#FFC940", phone: "#7C5CFF", screen: "#8F74FF", screenLo: "#4A2FC0",
  skirt: "#1B1E4B", pleat: "#3a3f80", shoe: "#2B1B3D", shoeFar: "#3d2f55", rim: "#9d95e0",
};

function hoverBotMarkup(ghId: string, pbId: string): string {
  return (
    `<ellipse cx="0" cy="-1" rx="12.5" ry="3.3" fill="url(#${ghId})"/>` +
    `<g class="th-bob" style="animation-duration:4.6s">` +
    `<rect class="th-brB" x="-7.6" y="-14.4" width="15.2" height="8.4" rx="4.2" fill="url(#${pbId})"/>` +
    `<rect x="-12.6" y="-33.6" width="25.2" height="16.8" rx="8.4" fill="url(#${pbId})"/>` +
    `<path d="M-12.3,-24.4Q0,-20.8 12.3,-24.4" fill="none" stroke="${AMB}" stroke-width="1.5"/>` +
    `<path d="${circ(-16, -23.4, 2.7)}${circ(16.2, -26.6, 2.7)}" fill="#f8f6ff"/>` +
    `<g class="th-brH"><rect x="-10" y="-51.6" width="21.4" height="15" rx="7.3" fill="url(#${pbId})"/><rect x="-6.4" y="-48.8" width="15.6" height="9.4" rx="4.5" fill="${INK}"/>` +
    `<path class="th-eye" style="animation-delay:-2.2s" d="M-1.8,-45.2h.01M5.2,-45.2h.01" fill="none" stroke="${AMB}" stroke-width="2.9" stroke-linecap="round"/>` +
    `<path d="M-4.2,-42.2h.01M7,-42.2h.01" stroke="${CORAL}" stroke-width="1.9" stroke-linecap="round"/>` +
    `<path d="M1.4,-51.6L2.6,-56" stroke="${PERI}" stroke-width="1.3" stroke-linecap="round"/>` +
    `<path d="M.2,-42.3q1.5,1.5 3,0Z${circ(3, -57.6, 1.75)}" fill="${AMB}" stroke="${AMB}" stroke-width=".9" stroke-linejoin="round"/>` +
    `<path d="M-8.3,-45.6Q-7.9,-49.3 -4.2,-50.3" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></g></g>`
  );
}

const ROBOT_PUP_MARKUP =
  `<path d="${rr(-6.6, -9, 3.6, 8.4, 1.6)}${rr(9.6, -9, 3.6, 8.4, 1.6)}${rr(-11.2, -2.8, 5.8, 2.8, 1.3)}${rr(5, -2.8, 5.8, 2.8, 1.3)}" fill="${SHADE}"/>` +
  `<path d="${rr(-10.6, -9, 3.8, 6.6, 1.6)}${rr(5.6, -9, 3.8, 6.6, 1.6)}" fill="${PERI}"/>` +
  `<g class="th-trot"><g class="th-wag"><path d="M-12.6,-15.6L-14.3,-22.6" stroke="${PERI}" stroke-width="1.5" stroke-linecap="round"/><circle cx="-14.6" cy="-24.2" r="2.1" fill="${AMB}"/></g>` +
  `<rect x="-14.2" y="-18.8" width="25.4" height="12.2" rx="6.1" fill="${LAV}"/>` +
  `<path d="M-13.7,-11.4Q-12.4,-6.6 -8.1,-6.6H5.1Q9.6,-6.6 10.9,-11.6Q5,-8.9 -1.5,-8.9Q-8,-8.9 -13.7,-11.4ZM10.4,-26.6Q9.2,-34.8 14.6,-34.4Q18.4,-33.8 17.6,-26.6Z" fill="${PERI}"/>` +
  `<path d="M-5.6,-18.8H-.8V-8.9H-5.6Z" fill="${CREAM}"/>` +
  `<rect x="6.4" y="-29.2" width="16.6" height="14.8" rx="7.3" fill="${LAV}"/>` +
  `<path d="M4.6,-21.4Q5,-14.4 11,-12.2L12,-14.3Q7.2,-16 7,-21.6Z${circ(8, -11.2, 1.9)}" fill="${AMB}"/>` +
  `<rect x="11.4" y="-26.4" width="10.6" height="8" rx="3.8" fill="${INK}"/>` +
  `<path class="th-eye" style="animation-delay:-3.7s" d="M14.7,-22.5h.01M19.1,-22.5h.01" fill="none" stroke="${AMB}" stroke-width="2.5" stroke-linecap="round"/>` +
  `<path d="M17.6,-15.4q.2,3.3 1.9,3.2q1.7,-.2 1.2,-3.6Z" fill="${CORAL}"/>` +
  `<path d="M9,-28Q5.2,-28.4 4.6,-23.2Q4.2,-19 6.6,-17.4Q9.8,-19.4 10.8,-24.2Q11.4,-27.2 9,-28Z" fill="${SHADE}"/></g>`;

function hikingTermieMarkup(slope: number): string {
  const HS = 0.069;
  const HX = (0.8 - 200 * HS).toFixed(2);
  const HY = (-36.6 - 310 * HS).toFixed(2);
  const sk = Math.max(-22, Math.min(22, Number(slope) || 0)).toFixed(1);
  const leg = (x: number, rot: number, cls: string, skin: string, shoe: string) =>
    `<g class="${cls}" transform="rotate(${rot} ${x} -21.4)"><path d="M${x},-21.4V-2" fill="none" stroke="${skin}" stroke-width="2.3" stroke-linecap="round"/>` +
    `<path d="M${(x - 0.8).toFixed(1)},-1.1H${(x + 1.9).toFixed(1)}" fill="none" stroke="${shoe}" stroke-width="2.2" stroke-linecap="round"/><path d="M${(x - 1.9).toFixed(1)},-1.1h.01" fill="none" stroke="none"/></g>`;
  return (
    `<g transform="skewY(${sk})">${leg(0.9, 15, "th-legA", NT.neck, NT.shoeFar)}${leg(-0.3, -15, "th-legB", NT.skin, NT.shoe)}</g>` +
    `<g class="th-step"><g transform="rotate(4 0 -21.4)">` +
    `<g class="th-sway" style="animation-duration:1.6s"><path d="M7.4,-34.4L8.2,-24.6" fill="none" stroke="${NT.line}" stroke-width="3.3" stroke-linecap="round"/><path d="M7.4,-34.4L8.2,-24.6" fill="none" stroke="${NT.shirt}" stroke-width="2.3" stroke-linecap="round"/><circle cx="8.3" cy="-23.4" r="1.15" fill="${NT.skin}" stroke="${NT.hand}" stroke-width=".3"/></g>` +
    `<path d="M-5.6,-25.6H6.2L8.6,-13.2Q.3,-11.4 -8,-13.2Z" fill="${NT.skirt}" stroke="${NT.rim}" stroke-width=".5" stroke-linejoin="round"/>` +
    `<path d="M-1.1,-24.6L-2.1,-12.6M2.9,-24.6L4.1,-12.6" fill="none" stroke="${NT.pleat}" stroke-width=".5" stroke-linecap="round"/>` +
    `<path d="M-5.2,-35.9C-6.6,-35.5 -7.1,-34 -7.1,-31.6L-6.6,-24.4H6.9L7.3,-31.6C7.3,-34 6.9,-35.5 5.6,-35.9Z" fill="${NT.shirt}" stroke="${NT.line}" stroke-width=".6" stroke-linejoin="round"/>` +
    `<path d="M-1.2,-36.1L2.2,-33.3L.1,-31.5L-2.8,-35.3ZM5,-36.1L2.2,-33.3L3.8,-31.8L6,-35.2Z" fill="#fff" stroke="${NT.line}" stroke-width=".45" stroke-linejoin="round"/>` +
    `<path d="M1.3,-33.5H3.1L3.5,-32.2H.9Z" fill="${NT.tie}"/><path d="M.95,-32.3H3.45L4.3,-27.4L2.2,-25.6L.1,-27.4Z" fill="${NT.tie}"/><path d="M.48,-29.6L3.95,-30.85L4.1,-29.75L.32,-28.45Z" fill="${NT.gold}"/>` +
    `<path d="M-6.4,-34.4L-7.9,-29.6L-4.9,-27.6" fill="none" stroke="${NT.line}" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M-6.4,-34.4L-7.9,-29.6L-4.9,-27.6" fill="none" stroke="${NT.shirt}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<g transform="rotate(-16 -3.7 -30.4)"><rect x="-5.6" y="-33.5" width="3.8" height="6.2" rx=".8" fill="${NT.phone}"/><rect x="-5" y="-32.9" width="2.6" height="5" rx=".4" fill="${NT.screenLo}"/><path d="M-5,-32.5Q-5,-32.9 -4.6,-32.9H-2.8Q-2.4,-32.9 -2.4,-32.5V-30.9H-5Z" fill="${NT.screen}"/></g>` +
    `<circle cx="-4.4" cy="-27.6" r="1.2" fill="${NT.skin}" stroke="${NT.hand}" stroke-width=".3"/>` +
    `<g transform="translate(${HX} ${HY}) scale(${HS})">` +
    `<path d="M205 290h32v52h-32Z" fill="${NT.neck}"/>` +
    `<path d="M80 232C68 122 136 72 198 72C260 72 324 122 312 232L318 300C302 318 274 314 266 300L266 246L140 246L140 300C128 318 94 322 74 302Z" fill="${NT.hair}" stroke="${NT.rim}" stroke-width="9" stroke-linejoin="round"/>` +
    `<ellipse cx="216" cy="207" rx="93" ry="103" fill="${NT.skin}"/>` +
    `<ellipse cx="186" cy="252" rx="22" ry="12" fill="${NT.cheek}" opacity=".55"/><ellipse cx="285" cy="252" rx="13" ry="11" fill="${NT.cheek}" opacity=".55"/>` +
    `<ellipse cx="210" cy="214" rx="17" ry="22" fill="${NT.hair}"/><ellipse cx="280" cy="214" rx="14" ry="21" fill="${NT.hair}"/>` +
    `<path d="M216 204a6.5 6.5 0 1 0 .1 0ZM285 204a6 6 0 1 0 .1 0ZM205 224a3.2 3.2 0 1 0 .1 0ZM276 224a3 3 0 1 0 .1 0Z" fill="#fff"/>` +
    `<path d="M236 261Q251 275 266 261" fill="none" stroke="${NT.mouth}" stroke-width="9" stroke-linecap="round"/>` +
    `<path d="M96 178C94 110 146 80 210 80C268 80 316 112 312 178C300 163 290 152 282 140C276 160 266 170 254 178C252 156 246 144 238 134C226 156 206 168 184 178C189 162 190 150 189 140C172 156 140 170 96 178Z" fill="${NT.hair}"/>` +
    `<rect x="250" y="104" width="50" height="17" rx="8.5" fill="${NT.gold}" transform="rotate(-24 275 112.5)"/>` +
    `</g></g></g>`
  );
}

type PathGeom = {
  totalLen: number;
  climber: { x: number; y: number; slope: number; pupX: number; pupY: number; showPup: boolean; hbX: number; hbY: number };
  stops: {
    term: string;
    year: string;
    credits: number;
    summer: boolean;
    yearStart: boolean;
    isCurrent: boolean;
    isSummit: boolean;
    x: number;
    y: number;
    showLabel: boolean;
  }[];
};

function celebrationCopy(ev: CelebrationEvent, lang: "th" | "en"): { title: string; body: string } {
  if (ev.tier === "summit") {
    return lang === "th"
      ? {
          title: "น้องเทอม: พิชิตยอดเขาสำเร็จแล้ว!! 🎓💛",
          body: "ครบทุกหน่วยกิตแล้วนะ! น้องเทอมภูมิใจในตัวเธอที่สุดเลย และดีใจมากที่ได้อยู่เคียงข้างเธอตั้งแต่วันแรกจนได้มาฉลองวันนี้ด้วยกัน",
        }
      : {
          title: "Nong Termie: YOU REACHED THE SUMMIT!! 🎓💛",
          body: "Every single credit conquered — I'm beyond proud of you, and so glad I got to walk beside you from day one to celebrate this moment!",
        };
  }
  if (ev.tier === "milestone") {
    const pct = ev.pct ?? 50;
    return lang === "th"
      ? {
          title: `น้องเทอม: พิชิตไปแล้ว ${pct}% ของเส้นทาง!! 🏔️✨`,
          body: "ลองมองย้อนลงไปดูสิว่าเธอเดินมาไกลแค่ไหนแล้ว น้องเทอมภูมิใจในตัวเธอมากและดีใจที่ได้ร่วมทางมาด้วยกันทุกก้าวเลย",
        }
      : {
          title: `Nong Termie: ${pct}% up the mountain!! 🏔️✨`,
          body: "Take a second to look back at how far you've climbed. I'm so proud of you — and so grateful I get to walk this trail with you!",
        };
  }
  if (ev.tier === "term") {
    return lang === "th"
      ? {
          title: `น้องเทอม: จบแผนภาค ${ev.label ?? ""} ครบแล้ว!! 💛`,
          body: "เก่งมากเลยที่สู้จนจบครบทุกวิชาของเทอมนี้ น้องเทอมภูมิใจในตัวเธอสุดๆ และดีใจมากที่ได้อยู่เห็นความสำเร็จนี้ด้วยกัน",
        }
      : {
          title: `Nong Termie: Term ${ev.label ?? ""} plan complete!! 💛`,
          body: "You finished every single course you planned for the term! I'm so proud of how hard you worked, and so glad I was here to cheer you on.",
        };
  }
  if (ev.tier === "category") {
    return lang === "th"
      ? {
          title: `น้องเทอม: เก็บหมวด ${ev.label ?? ""} ครบ 100% แล้ว!! ✨`,
          body: "น้องเทอมภูมิใจในตัวเธอมากเลยนะ ดีใจที่ได้อยู่เห็นทุกความสำเร็จของเธอไปด้วยกัน!",
        }
      : {
          title: `Nong Termie: 100% of ${ev.label ?? ""} complete!! ✨`,
          body: "I'm so proud of you — and so glad I get to be right here with you to celebrate every milestone!",
        };
  }
  return lang === "th"
    ? {
        title: "น้องเทอม: ผ่านเพิ่มอีกวิชาแล้ว!! ✨",
        body: "น้องเทอมภูมิใจในตัวเธอมากเลยนะ ดีใจที่ได้อยู่เห็นทุกก้าวไปด้วยกัน!",
      }
    : {
        title: "Nong Termie: Another course conquered!! ✨",
        body: "I'm so proud of you — and so glad I got to be right here with you to see it!",
      };
}

export default function TrailHero({
  credits,
  currentTerm,
  terms,
  achievable,
  complete,
  finishTerm,
  earliestTerm,
  target,
  pace,
  customizedTermCount,
  summersOn,
  otherSummersEarliest,
  aimTerm,
  pendingRetakeCount,
  unplacedCount,
  busy,
  celebration,
  onDismissCelebration,
  onSelectTerm,
  onEnableSummers,
  onAimForTerm,
  onOpenTermLimits,
  termName,
  progressInfoAria,
  progressInfoBody,
  progressSummaryText,
  exemptionSummary,
  children,
}: TrailHeroProps) {
  const { t, lang } = useT();
  const { theme } = useTheme();
  const isDay = sceneTimeFor(theme) === "day";
  const uid = useId().replace(/[^\w]/g, "");
  const pathRef = useRef<SVGPathElement>(null);
  const [geom, setGeom] = useState<PathGeom | null>(null);

  useEffect(injectHeroCss, []);

  const total = Math.max(1, credits.total);
  const done = Math.max(0, credits.done);
  const thisTerm = Math.max(0, credits.thisTerm);
  const left = Math.max(0, credits.left);
  const doneFrac = complete ? 1 : Math.min(1, done / total);
  const totalFrac = complete ? 1 : Math.min(1, (done + thisTerm) / total);
  const pctTotal = complete ? 100 : Math.min(100, Math.round(((done + thisTerm) / total) * 100));
  const pctDone = complete ? 100 : Math.min(100, Math.round((done / total) * 100));

  const offTrail = !complete && (!achievable || unplacedCount > 0 || pendingRetakeCount > 0);
  const mode: "summit" | "offtrack" | "ontrack" = complete ? "summit" : offTrail ? "offtrack" : "ontrack";

  // Build ordered stepping-stone plan from trail.terms (scales cleanly from 1 term to 20 terms).
  const plannedStops = useMemo(() => {
    const list = terms.filter((tm) => tm.credits > 0 || tm.term === currentTerm);
    if (list.length === 0) return [];
    const remainingTotal = Math.max(1, list.reduce((sum, tm) => sum + Math.max(tm.credits, 3), 0));
    const startFrac = Math.min(0.88, doneFrac);
    const span = Math.max(0.12, 1 - startFrac);
    const seenYears = new Set<string>();
    let acc = 0;
    return list.map((tm, idx) => {
      acc += Math.max(tm.credits, 3);
      const rawFrac = idx === list.length - 1 ? 1 : startFrac + (acc / remainingTotal) * span;
      const [, yy = ""] = tm.term.split("/");
      const fullYear = yy.length === 2 ? `25${yy}` : yy;
      const isSummit = idx === list.length - 1;
      const isCurrent = tm.term === currentTerm;
      const yearStart = isSummit || (tm.kind === "1" && !seenYears.has(fullYear)) || (!seenYears.has(fullYear) && idx === 0);
      if (fullYear) seenYears.add(fullYear);
      return {
        term: tm.term,
        year: fullYear,
        credits: tm.credits,
        summer: tm.kind === "S",
        yearStart,
        isCurrent,
        isSummit,
        frac: Math.min(1, Math.max(0.06, rawFrac)),
      };
    });
  }, [terms, currentTerm, doneFrac]);

  // Measure real SVG path points so Termie, pup, hover-bot & flags sit cleanly on the curve.
  useEffect(() => {
    const el = pathRef.current;
    if (!el || typeof el.getTotalLength !== "function") return;
    const totalLen = el.getTotalLength();
    if (!totalLen) return;

    // Place Termie's feet right at the tip of the emerald completed progress (she strides into the purple this-term stretch ahead!)
    const climberFrac = complete ? 0.985 : Math.max(0.03, Math.min(0.95, doneFrac));
    const lenAt = totalLen * climberFrac;
    const pt = el.getPointAtLength(lenAt);
    const ptAhead = el.getPointAtLength(Math.min(totalLen, lenAt + 34));
    const ptBehind = el.getPointAtLength(Math.max(0, lenAt - 38));
    const slope = Math.atan2(ptAhead.y - pt.y, Math.max(1, ptAhead.x - pt.x)) * (180 / Math.PI);

    // Enforce minimum horizontal label spacing so 3-year and 8-year plans never overlap labels.
    const rawPts = plannedStops.map((st) => {
      const p = el.getPointAtLength(totalLen * st.frac);
      return { ...st, x: p.x, y: p.y, showLabel: false };
    });
    const minGap = 54;
    let lastLabelX = -999;
    const summitStop = rawPts[rawPts.length - 1];
    for (let i = 0; i < rawPts.length; i++) {
      const s = rawPts[i];
      const priority = s.isSummit || s.isCurrent || s.yearStart;
      if (!priority) continue;
      if (s.isSummit) {
        s.showLabel = true;
      } else if (s.x - lastLabelX >= minGap && (!summitStop || summitStop.x - s.x >= minGap || s.isCurrent)) {
        s.showLabel = true;
        lastLabelX = s.x;
      }
    }

    setGeom({
      totalLen,
      climber: {
        x: pt.x,
        y: pt.y,
        slope,
        pupX: ptAhead.x - pt.x,
        pupY: ptAhead.y - pt.y - 4,
        showPup: climberFrac < 0.91,
        hbX: Math.min(-34, ptBehind.x - pt.x),
        hbY: ptBehind.y - pt.y - 6,
      },
      stops: rawPts,
    });
  }, [plannedStops, totalFrac, complete]);

  // Deterministic confetti particles when celebrating a newly reached milestone.
  const particles = useMemo(() => {
    if (!celebration || !geom) return [];
    const count = celebration.tier === "course" ? 12 : celebration.tier === "summit" ? 36 : 24;
    const spread = celebration.tier === "course" ? 48 : celebration.tier === "summit" ? 115 : 84;
    const colors = ["#ffc940", "#34d399", "#9a8ee9", "#ff8fa6", "#ffffff"];
    return Array.from({ length: count }, (_, i) => {
      const angle = (Math.PI * 2 * i) / count + ((i % 3) - 1) * 0.14;
      const dist = spread * (0.55 + ((i * 37) % 10) / 18);
      return {
        dx: `${(Math.cos(angle) * dist).toFixed(1)}px`,
        dy: `${(Math.sin(angle) * dist - 18).toFixed(1)}px`,
        rot: `${((i * 73) % 300) - 150}deg`,
        dur: `${(0.85 + ((i * 19) % 7) * 0.08).toFixed(2)}s`,
        color: colors[i % colors.length],
        star: i % 3 === 0,
        size: celebration.tier === "course" ? 4 : 5.5,
      };
    });
  }, [celebration, geom]);

  const remainingTerms = terms.filter((tm) => tm.credits > 0).length;
  const heroKicker = complete
    ? (lang === "th" ? `ถึงยอดเขาแล้ว · ครบ ${total} หน่วยกิต` : `SUMMIT REACHED · ${total} CREDITS`)
    : offTrail
      ? (lang === "th" ? "ปรับจังหวะเส้นทาง · ลุยต่อให้ลงตัว" : "RECALIBRATE YOUR ROUTE")
      : (lang === "th" ? `ตามแผนจบ ${termName(finishTerm ?? target)}` : `ON TRACK FOR ${termName(finishTerm ?? target).toUpperCase()}`);

  const heroHeadline = complete
    ? (lang === "th" ? "พิชิตยอดเขาสำเร็จแล้ว! 🎉" : "You conquered the mountain! 🎉")
    : !achievable
      ? (lang === "th" ? `ปรับแผนให้จบ ${termName(target)} หรือเลือกเป้าใหม่ที่ลงตัว` : `Tune your plan to reach ${termName(target)} or set a new pace`)
      : (lang === "th" ? `พิชิตไปแล้ว ${pctTotal}% ของเส้นทาง!` : `${pctTotal}% up the mountain!`);

  const heroSub = complete
    ? (lang === "th" ? "เก็บหน่วยกิตครบตามหลักสูตรแล้ว พร้อมแจ้งจบการศึกษา" : "All required credits conquered — ready for graduation!")
    : (lang === "th"
      ? `ผ่านแล้ว ${done} นก. · เทอมนี้ ${thisTerm} นก.${remainingTerms > 0 ? ` · อีก ${remainingTerms} เทอมถึงยอด` : ""}`
      : `${done} credits passed · ${thisTerm} this term${remainingTerms > 0 ? ` · ${remainingTerms} ${remainingTerms === 1 ? "term" : "terms"} to summit` : ""}`);

  const celCopy = celebration ? celebrationCopy(celebration, lang) : null;
  const paceLine = `${t(customizedTermCount ? "trail.termLoadVarying" : "trail.pace", { n: pace })}${earliestTerm && finishTerm && earliestTerm !== finishTerm ? ` ${t("trail.couldBe", { term: termName(earliestTerm) })}` : ""}`;

  let contextualTitle: string;
  let contextualBody: string;
  if (complete) {
    contextualTitle = lang === "th" ? "น้องเทอม: พิชิตยอดเขาสำเร็จแล้ว!! 🎓💛" : "Nong Termie: You reached the summit!! 🎓💛";
    contextualBody = lang === "th"
      ? "ครบทุกหน่วยกิตแล้วนะ น้องเทอมภูมิใจในตัวเธอที่สุดเลย และดีใจมากที่ได้อยู่เคียงข้างเธอมาจนถึงวันนี้"
      : "Every single credit conquered — I'm beyond proud of you, and so grateful I got to be here with you to see it!";
  } else if (offTrail) {
    contextualTitle = lang === "th"
      ? "น้องเทอม: ปรับแผนให้ลงตัว แล้วเดินหน้าต่ออย่างมั่นใจกัน!"
      : "Nong Termie: Let's tune your route so every term works at its best.";
    contextualBody = !achievable && earliestTerm
      ? t(customizedTermCount ? "trail.termLoadEarliest" : "trail.earliest", { term: termName(earliestTerm), n: Math.min(pace || 22, 22) })
      : pendingRetakeCount > 0
        ? (lang === "th"
          ? `มีวิชาสอบซ่อม ${pendingRetakeCount} วิชาที่พร้อมเก็บคืน — ปรับจังหวะแผนด้านล่าง หรือทักไลน์มาวางแผนด้วยกันได้นะ`
          : `You have ${pendingRetakeCount} retake${pendingRetakeCount === 1 ? "" : "s"} lined up to conquer — adjust your schedule below or message me on LINE to map it out together.`)
        : (lang === "th"
          ? "มีบางวิชายังวางลงแผนไม่ได้ ลองปรับเป้าหมายหรือทักไลน์มาช่วยกันจัดตารางได้เลยนะ"
          : "A few courses still need room in the schedule — adjust your target below or message me on LINE to map it out together.");
  } else if (done === 0 && thisTerm === 0) {
    contextualTitle = lang === "th" ? "น้องเทอม: พร้อมเริ่มก้าวแรกไปด้วยกันนะ!" : "Nong Termie: Ready for step one together!";
    contextualBody = lang === "th"
      ? "เลือกวิชาเทอมนี้แล้วเราออกเดินทางไปด้วยกัน น้องเทอมจะคอยเชียร์อยู่ข้างๆ ตลอดทางเลย"
      : "Pick your courses for this term and let's start the climb — I'll be right here cheering you on all the way.";
  } else if (done === 0) {
    contextualTitle = lang === "th" ? "น้องเทอม: ออกตัวได้ดีมากเลย!" : "Nong Termie: Off to a great start!";
    contextualBody = lang === "th"
      ? `ก้าวแรกเริ่มขึ้นแล้วกับ ${thisTerm} หน่วยกิตในเทอมนี้ ค่อยๆ ไปทีละวิชานะ น้องเทอมคอยเชียร์อยู่ข้างๆ เสมอ`
      : `Your first stretch is underway with ${thisTerm} credits this term — take it one course at a time, I'm cheering for you!`;
  } else if (pctDone < 25) {
    contextualTitle = lang === "th" ? "น้องเทอม: เริ่มเก็บหน่วยกิตได้สวยเลย!" : "Nong Termie: Awesome early momentum!";
    contextualBody = lang === "th"
      ? `ผ่านไปแล้ว ${done} หน่วยกิต ก้าวแรกๆ สำคัญที่สุดเสมอ น้องเทอมภูมิใจในตัวเธอนะ · ${paceLine}`
      : `${done} credits already under your belt — so proud of how you've started! ${paceLine}`;
  } else if (pctDone < 50) {
    contextualTitle = lang === "th" ? "น้องเทอม: เดินมาไกลขนาดนี้แล้ว เก่งมากเลย!" : "Nong Termie: Look how far you've climbed!";
    contextualBody = lang === "th"
      ? `ผ่านไปแล้ว ${done} หน่วยกิต กำลังมุ่งหน้าสู่ครึ่งทาง ดีใจที่ได้เดินมาด้วยกันนะ · ${paceLine}`
      : `${done} credits conquered and heading toward halfway — so proud of you and glad I'm here to see it! ${paceLine}`;
  } else if (pctDone < 75) {
    contextualTitle = lang === "th" ? "น้องเทอม: เลยครึ่งทางมาแล้วนะ สุดยอดเลย!" : "Nong Termie: Over halfway to the summit!";
    contextualBody = lang === "th"
      ? `เกินครึ่งของปริญญาแล้ว! น้องเทอมภูมิใจในตัวเธอมากเลย ดีใจที่ได้ร่วมทางมาด้วยกันนะ · ${paceLine}`
      : `More than half your degree is already behind you — I'm so proud of you and glad to be right here with you! ${paceLine}`;
  } else {
    contextualTitle = lang === "th" ? "น้องเทอม: โค้งสุดท้ายแล้ว มองเห็นยอดเขาชัดเลย!" : "Nong Termie: Final stretch — the peak is right there!";
    contextualBody = left === 0
      ? (lang === "th"
        ? "ลงทะเบียนครบทุกวิชาที่เหลือในเทอมนี้แล้ว! สู้ๆ กับการสอบปลายภาคนะ น้องเทอมเชียร์เต็มที่เลย"
        : "All remaining credits are registered this term! You've got this for finals — I'm cheering you on to the finish line!")
      : (lang === "th"
        ? `เหลืออีกแค่ ${left} หน่วยกิตเท่านั้น น้องเทอมภูมิใจในตัวเธอสุดๆ ไปให้ถึงยอดด้วยกันนะ!`
        : `Only ${left} credits left to go — I'm so proud of how far you've come, let's finish strong together!`);
  }

  const coachTitle = celCopy ? celCopy.title : contextualTitle;
  const coachBody = celCopy ? celCopy.body : contextualBody;

  const skyGradId = `th-sky-${uid}`;
  const glowId = `th-glow-${uid}`;
  const ghId = `th-gh-${uid}`;
  const pbId = `th-pb-${uid}`;

  // Match the landing page's Day / Night sky & ridge motif (landing/sceneTime.ts)
  const skyStops = isDay
    ? (mode === "offtrack"
      ? ["#172c7a", "#3a458a", "#5f4c68"]
      : mode === "summit"
        ? ["#0c1e80", "#163cb8", "#3a68b8"]
        : ["#0c1e80", "#163cb8", "#1048ba"])
    : (mode === "summit"
      ? ["#18153b", "#312969", "#5d4838"]
      : mode === "offtrack"
        ? ["#1c1528", "#35243b", "#4d3240"]
        : ["#171430", "#262052", "#342d6e"]);

  const farRidgeFill = isDay ? DAY_LOOK.ridges[0].fill : "#4b4692";
  const farRidgeOpacity = isDay ? DAY_LOOK.ridges[0].opacity : 0.34;
  const midRidgeFill = isDay ? DAY_LOOK.ridges[1].fill : "#3a3577";
  const bookBaseFill = isDay ? "#5468d8" : "#4f4999";
  const bookMidFill = isDay ? "#7363e8" : "#6d5cdf";

  const coachTone =
    celebration || mode === "summit"
      ? { bg: "color-mix(in srgb, var(--success) 10%, var(--bg-surface))", border: "color-mix(in srgb, var(--success) 34%, var(--border))" }
      : mode === "offtrack"
        ? { bg: "color-mix(in srgb, var(--warning) 10%, var(--bg-surface))", border: "color-mix(in srgb, var(--warning) 35%, var(--border))" }
        : { bg: "color-mix(in srgb, var(--accent-light) 50%, var(--bg-surface))", border: "color-mix(in srgb, var(--accent) 26%, var(--border))" };

  const coachPose = celebration || mode === "summit" ? "excited" : mode === "offtrack" ? "determined" : done > 0 ? "wink" : "wave";
  const coachMotion = celebration || mode === "summit" ? "celebrate" : mode === "offtrack" ? "determined" : "idle";
  const showSummerQuickAction = !complete && !summersOn && !!otherSummersEarliest && otherSummersEarliest !== earliestTerm;

  return (
    <Card className="p-0 overflow-hidden">
      {/* Scenic Mountain Book-Cairn Canvas */}
      <div className="relative overflow-hidden">
        <svg viewBox="0 0 880 270" className="w-full h-auto block select-none" aria-label={t("trail.progressTitle")}>
          <defs>
            <linearGradient id={skyGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={skyStops[0]} />
              <stop offset="58%" stopColor={skyStops[1]} />
              <stop offset="100%" stopColor={skyStops[2]} />
            </linearGradient>
            <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffc940" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#ffc940" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={ghId}>
              <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#67e8f9" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={pbId} x1="0.3" y1="0" x2="0.62" y2="1">
              <stop offset="10%" stopColor="#ffffff" />
              <stop offset="50%" stopColor="#f8f6ff" />
              <stop offset="100%" stopColor="#c4bbff" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width="880" height="270" fill={`url(#${skyGradId})`} />

          {/* Day clouds + morning sun OR Night twinkling stars */}
          {isDay ? (
            <g aria-hidden="true">
              <circle cx="722" cy="54" r="96" fill={`url(#${glowId})`} opacity={mode === "offtrack" ? 0.55 : 0.92} />
              <g fill="#ffffff" opacity="0.22">
                <path d="M472 58h58a11 11 0 0 0-4-21 16 16 0 0 0-30-4 12 12 0 0 0-24 10 10 10 0 0 0 0 15Z" />
                <path d="M275 88h42a8 8 0 0 0-3-15 11 11 0 0 0-21-3 9 9 0 0 0-18 8 7 7 0 0 0 0 10Z" />
              </g>
            </g>
          ) : (
            <>
              <g fill="#eae8f4" aria-hidden="true">
                <circle cx="96" cy="42" r="1.7" className="th-star" />
                <circle cx="218" cy="28" r="1.3" opacity="0.6" />
                <circle cx="348" cy="54" r="1.6" className="th-star2" />
                <circle cx="545" cy="36" r="1.5" className="th-star" />
                <circle cx="810" cy="46" r="1.8" className="th-star2" />
                <circle cx="842" cy="84" r="1.2" opacity="0.55" />
              </g>
              <circle cx="722" cy="54" r="82" fill={`url(#${glowId})`} opacity={mode === "summit" ? 1 : mode === "offtrack" ? 0.35 : 0.78} />
            </>
          )}

          {/* Far & mid mountain ridges sloping seamlessly into the Book-Cairn Mountaintop */}
          <path d="M0 162 L110 124 L215 154 L325 108 L435 140 L525 114 L620 132 L722 96 L815 128 L880 110 L880 270 L0 270 Z" fill={farRidgeFill} opacity={farRidgeOpacity} />
          <path d="M0 212 L105 182 L210 198 L330 158 L455 168 L570 132 L636 128 L660 154 L786 154 L808 128 L880 144 L880 270 L0 270 Z" fill={midRidgeFill} />
          {isDay && (
            <path d="M0 212 L105 182 L210 198 L330 158 L455 168 L570 132 L636 128 M808 128 L880 144" fill="none" stroke="rgba(255,244,190,0.42)" strokeWidth="2" />
          )}

          {/* The Termtrail Book-Cairn Logo IS the Mountaintop itself (yellow top book = summit peak!) */}
          <g transform="translate(642 18) scale(2.5)">
            <path d="M10 56 L18 32 L26 16 L39 16 L47 32 L56 56 Z" fill={midRidgeFill} />
            {LOGO_BOOKS.map((book, i) => {
              const coverFill = i === 0 ? bookBaseFill : i === 1 ? bookMidFill : "#ffc940";
              const pagesFill = i === 0 ? "#c4bef8" : i === 1 ? "#eae8f4" : "#fff7d6";
              const pagesOpacity = i === 0 ? 0.35 : i === 1 ? 0.42 : 0.58;
              return (
                <g key={i} transform={book.rotate}>
                  <path d={book.cover} fill={coverFill} />
                  {book.pages && <path d={book.pages} fill={pagesFill} opacity={pagesOpacity} />}
                </g>
              );
            })}
          </g>

          {/* Nearest dark ridge */}
          <path d="M0 242 L135 224 L270 238 L420 214 L560 226 L710 205 L880 222 L880 270 L0 270 Z" fill="#24243e" />

          {/* Winding switchback trail */}
          <path ref={pathRef} d={TRAIL_PATH} fill="none" stroke="#9a8ee9" strokeOpacity="0.32" strokeWidth="5" strokeLinecap="round" strokeDasharray="8 9" />
          {geom && (
            <>
              <path
                d={TRAIL_PATH}
                fill="none"
                stroke="#34d399"
                strokeWidth="5.5"
                strokeLinecap="round"
                style={{ strokeDasharray: `${geom.totalLen * doneFrac} ${geom.totalLen}` }}
              />
              {totalFrac > doneFrac && (
                <>
                  {/* Subtle light casing so the active var(--accent) stretch pops against both day & night ridges */}
                  <path
                    d={TRAIL_PATH}
                    fill="none"
                    stroke="#ffffff"
                    strokeOpacity="0.28"
                    strokeWidth="8.5"
                    strokeLinecap="round"
                    style={{
                      strokeDasharray: `${geom.totalLen * (totalFrac - doneFrac)} ${geom.totalLen}`,
                      strokeDashoffset: `${-geom.totalLen * doneFrac}`,
                    }}
                  />
                  <path
                    d={TRAIL_PATH}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    style={{
                      strokeDasharray: `${geom.totalLen * (totalFrac - doneFrac)} ${geom.totalLen}`,
                      strokeDashoffset: `${-geom.totalLen * doneFrac}`,
                    }}
                  />
                </>
              )}

              {/* Clickable per-term stepping stones & little academic-year pennant flags */}
              <g>
                {geom.stops.map((st) => {
                  const fill = st.isSummit && complete ? "#ffc940" : st.isCurrent ? "#38bdf8" : "#24243e";
                  const stroke = st.isSummit ? "#ffc940" : st.isCurrent ? "#ffffff" : st.summer ? "#fbbf24" : "#9a8ee9";
                  const r = st.isSummit ? 6 : st.isCurrent ? 5.2 : st.summer ? 3.5 : 4.2;
                  const flagColor = st.isSummit ? "#fb7185" : st.isCurrent ? "#38bdf8" : "#6d5cdf";
                  const flagY = st.isSummit ? st.y - 26 : st.y - 4;
                  const label = st.isSummit ? `${st.term} 🎓` : st.yearStart ? st.year : st.term;
                  return (
                    <g
                      key={st.term}
                      role="button"
                      tabIndex={0}
                      aria-label={`${termName(st.term)} · ${t("trail.credits", { n: st.credits })}`}
                      onClick={() => onSelectTerm(st.term)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelectTerm(st.term); } }}
                      className="cursor-pointer"
                    >
                      <title>{`${termName(st.term)} (${t("trail.credits", { n: st.credits })})`}</title>
                      {(st.isCurrent || (st.isSummit && complete)) && (
                        <circle cx={st.x} cy={st.y} r="10.5" fill={fill} className="th-pulse" />
                      )}
                      <circle cx={st.x} cy={st.y} r="13" fill="transparent" />
                      {st.yearStart && (
                        <g transform={`translate(${st.x.toFixed(1)} ${flagY.toFixed(1)})`} opacity={st.isCurrent || st.isSummit ? 1 : 0.82}>
                          <line x1="0" y1="0" x2="0" y2="-20" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
                          <path d="M0 -20 L16 -14.5 L0 -9 Z" fill={flagColor} />
                        </g>
                      )}
                      <circle cx={st.x} cy={st.y} r={r} fill={fill} stroke={stroke} strokeWidth={st.isCurrent || st.isSummit ? 2.2 : 1.6} />
                      {st.showLabel && (
                        <text
                          x={st.x}
                          y={st.y + 18}
                          textAnchor="middle"
                          fill={st.isCurrent || st.isSummit ? "#eae8f4" : "#b7b2cc"}
                          fontSize={st.isSummit ? 11.5 : 10.5}
                          fontWeight={st.yearStart || st.isCurrent ? 700 : 500}
                        >
                          {label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Celebration rings & confetti burst when a new milestone triggers */}
              {celebration && (
                <g aria-hidden="true">
                  <circle cx={geom.climber.x} cy={geom.climber.y - 18} r="6" fill="none" stroke="#ffc940" className="th-ring" />
                  {celebration.tier !== "course" && (
                    <circle cx={geom.climber.x} cy={geom.climber.y - 18} r="6" fill="none" stroke="#34d399" className="th-ring" style={{ animationDelay: "0.15s" }} />
                  )}
                  {particles.map((p, idx) => (
                    p.star ? (
                      <path
                        key={idx}
                        d={`M0 -${p.size} L${p.size * 0.35} -${p.size * 0.35} L${p.size} 0 L${p.size * 0.35} ${p.size * 0.35} L0 ${p.size} L-${p.size * 0.35} ${p.size * 0.35} L-${p.size} 0 L-${p.size * 0.35} -${p.size * 0.35} Z`}
                        transform={`translate(${geom.climber.x.toFixed(1)} ${(geom.climber.y - 20).toFixed(1)})`}
                        fill={p.color}
                        className="th-confetti"
                        style={{ ["--th-dx" as string]: p.dx, ["--th-dy" as string]: p.dy, ["--th-rot" as string]: p.rot, ["--th-dur" as string]: p.dur }}
                      />
                    ) : (
                      <rect
                        key={idx}
                        x={geom.climber.x - p.size / 2}
                        y={geom.climber.y - 20 - p.size / 2}
                        width={p.size}
                        height={p.size * 0.6}
                        rx="1.5"
                        fill={p.color}
                        className="th-confetti"
                        style={{ ["--th-dx" as string]: p.dx, ["--th-dy" as string]: p.dy, ["--th-rot" as string]: p.rot, ["--th-dur" as string]: p.dur }}
                      />
                    )
                  ))}
                </g>
              )}

              {/* Animated Hiking Nong Termie + Levitating Hover-Bot + Trotting Robot Pup */}
              <g transform={`translate(${geom.climber.x.toFixed(1)} ${geom.climber.y.toFixed(1)})`} aria-hidden="true">
                <g className={celebration ? "th-hop" : undefined}>
                  <g
                    transform={`translate(${geom.climber.hbX.toFixed(1)} ${geom.climber.hbY.toFixed(1)}) scale(0.86)`}
                    dangerouslySetInnerHTML={{ __html: hoverBotMarkup(ghId, pbId) }}
                  />
                  <g
                    transform="translate(0 -4) scale(1.02)"
                    dangerouslySetInnerHTML={{ __html: hikingTermieMarkup(geom.climber.slope) }}
                  />
                  {geom.climber.showPup && (
                    <g
                      transform={`translate(${geom.climber.pupX.toFixed(1)} ${geom.climber.pupY.toFixed(1)}) rotate(${Math.max(-22, Math.min(18, geom.climber.slope)).toFixed(1)}) scale(0.84)`}
                      dangerouslySetInnerHTML={{ __html: ROBOT_PUP_MARKUP }}
                    />
                  )}
                </g>
              </g>
            </>
          )}

          {/* Top-left Sky Status Overlay */}
          <g>
            <text x="26" y="34" fill={offTrail ? "#fbbf24" : "#ffc940"} fontSize="12" fontWeight="700" letterSpacing="0.06em">
              {heroKicker}
            </text>
            <text x="26" y="64" fill="#ffffff" fontSize="23" fontWeight="800">
              {heroHeadline}
            </text>
            <text x="26" y="88" fill="#d8d4f2" fontSize="13" fontWeight="500">
              {heroSub}
            </text>
          </g>
        </svg>
      </div>

      {/* Lower body of the Hero Card: Nong Termie Coach/Celebration + Segmented Clarity Bar + Category Breakdown */}
      <div className="px-4 py-4 md:px-5 md:py-5 lg:px-6 lg:py-5 space-y-4">
        {/* Nong Termie Celebration / Course-Correction Banner */}
        <div
          className="rounded-2xl border px-3.5 pt-3 pb-2.5 flex items-end gap-3 sm:gap-4"
          style={{ backgroundColor: coachTone.bg, borderColor: coachTone.border }}
        >
          <div className="w-14 sm:w-16 shrink-0 self-end -mb-2.5">
            <NongTerm pose={coachPose} motion={coachMotion} className="w-full nt-fade" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5 pb-0.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{coachTitle}</p>
              {celebration && (
                <button
                  type="button"
                  onClick={onDismissCelebration}
                  aria-label={lang === "th" ? "ปิดข้อความฉลอง" : "Dismiss celebration"}
                  className="tap-area text-xs px-1.5 py-0.5 rounded-lg shrink-0"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  ✕
                </button>
              )}
            </div>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>{coachBody}</p>

            {/* 1-tap course-correction actions when off-trail (or helpful summer shortcut) */}
            {(offTrail || showSummerQuickAction) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {showSummerQuickAction && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onEnableSummers}
                    className="rounded-xl px-3 min-h-9 text-xs font-semibold disabled:opacity-50"
                    style={{ backgroundColor: "var(--accent)", color: "#fff" }}
                  >
                    ☀ {t("trail.enableSummers")} ({termName(otherSummersEarliest!)})
                  </button>
                )}
                {!achievable && aimTerm && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAimForTerm(aimTerm)}
                    className="rounded-xl px-3 min-h-9 text-xs font-semibold border disabled:opacity-50"
                    style={{
                      backgroundColor: showSummerQuickAction ? "var(--bg-surface)" : "var(--accent)",
                      color: showSummerQuickAction ? "var(--text-primary)" : "#fff",
                      borderColor: showSummerQuickAction ? "var(--border)" : "var(--accent)",
                    }}
                  >
                    {t("trail.aimFor", { term: termName(aimTerm) })}
                  </button>
                )}
                {offTrail && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onOpenTermLimits}
                      className="rounded-xl px-3 min-h-9 text-xs font-medium border disabled:opacity-50"
                      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                    >
                      {t("trail.termLoadTitle")}
                    </button>
                    <a
                      href={SUPPORT_LINKS.help}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center rounded-xl px-3 min-h-9 text-xs font-medium border"
                      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--accent-text)" }}
                    >
                      {lang === "th" ? "ปรึกษาน้องเทอมทาง LINE ↗" : "Ask Nong Term on LINE ↗"}
                    </a>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Crisp Segmented Progress Bar (Clarity preserved) */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5">
              <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("trail.progressTitle")}</h2>
              <InfoTip label={progressInfoAria} align="left">{progressInfoBody}</InfoTip>
            </div>
            <span className="text-xs font-semibold tabular-nums" style={{ color: "var(--text-secondary)" }}>
              {pctDone}% {lang === "th" ? "ผ่านแล้ว" : "passed"}
              {thisTerm > 0 && ` · ${pctTotal}% ${lang === "th" ? "รวมเทอมนี้" : "with this term"}`}
            </span>
          </div>
          <div className="flex h-3 rounded-full overflow-hidden" style={{ backgroundColor: "var(--bg-surface-hover)" }} aria-hidden="true">
            <span style={{ width: `${Math.min(100, Math.round((done / total) * 100))}%`, backgroundColor: "var(--success)" }} />
            <span style={{ width: `${Math.min(100, Math.round((thisTerm / total) * 100))}%`, backgroundColor: "#38bdf8" }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{progressSummaryText}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: "var(--text-tertiary)" }}>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--success)" }} />{done}</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ backgroundColor: "#38bdf8" }} />+{thisTerm}</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full border" style={{ borderColor: "var(--border)" }} />{left}</span>
            </div>
          </div>
          {exemptionSummary && exemptionSummary.credits > 0 && (
            <p
              data-exemption-summary
              className="mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium"
              style={{
                borderColor: "color-mix(in srgb, var(--success) 35%, var(--border))",
                backgroundColor: "color-mix(in srgb, var(--success) 8%, var(--bg-base))",
                color: "var(--text-secondary)",
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: "var(--success)" }} aria-hidden="true" />
              {exemptionSummary.fullTotalCredits > credits.total
                ? t("trail.exemptionDeducted", { n: exemptionSummary.credits, full: exemptionSummary.fullTotalCredits })
                : t("trail.exemptionIncluded", { n: exemptionSummary.credits })}
            </p>
          )}
        </div>

        {/* Category / curriculum breakdown & credit allocation notices */}
        {children}
      </div>
    </Card>
  );
}
