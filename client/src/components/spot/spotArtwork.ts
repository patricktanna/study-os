/**
 * Official Termtrail Spot (Robodog) SVG artwork, animation keyframes, coat palettes,
 * close-up screen-lick saliva overlay, and recyclable floor props (nuts/bolts/gears/coolant).
 *
 * Uses the exact iconic geometry from TrailHero.tsx (ROBOT_PUP_MARKUP) with properly
 * articulated 4 legs anchored cleanly inside his pill torso, squash-and-stretch physics,
 * overlapping ear-flop & tail lag, and 18+ expressive poses.
 */

export type SpotBaseCoat =
  | "silver" | "sky" | "mint" | "peach" | "rose" | "midnight"
  | "coral" | "lemon" | "teal" | "grape" | "cocoa" | "snow";
export type SpotCoat = SpotBaseCoat | "gold" | "aurora";
/** `premium` colors must be bought in the shop (item id `color_<id>`); the first six are free starter coats. */
export const SPOT_BASE_COAT_OPTIONS: ReadonlyArray<{ id: SpotBaseCoat; swatch: string; labelEn: string; labelTh: string; premium?: boolean }> = [
  { id: "silver", swatch: "#a5a0f0", labelEn: "Lavender", labelTh: "ลาเวนเดอร์" },
  { id: "midnight", swatch: "#64748b", labelEn: "Slate", labelTh: "เทาเข้ม" },
  { id: "sky", swatch: "#60a5fa", labelEn: "Sky Blue", labelTh: "ฟ้าสกาย" },
  { id: "peach", swatch: "#fb923c", labelEn: "Peach", labelTh: "พีช" },
  { id: "mint", swatch: "#34d399", labelEn: "Mint", labelTh: "มิ้นต์" },
  { id: "rose", swatch: "#f472b6", labelEn: "Rose", labelTh: "ชมพูโรส" },
  { id: "snow", swatch: "#e2e8f0", labelEn: "Snow", labelTh: "ขาวสโนว์", premium: true },
  { id: "cocoa", swatch: "#a0693f", labelEn: "Cocoa", labelTh: "โกโก้", premium: true },
  { id: "coral", swatch: "#f87171", labelEn: "Coral", labelTh: "คอรัล", premium: true },
  { id: "teal", swatch: "#14b8a6", labelEn: "Teal", labelTh: "เขียวทีล", premium: true },
  { id: "lemon", swatch: "#facc15", labelEn: "Lemon", labelTh: "เลมอน", premium: true },
  { id: "grape", swatch: "#a855f7", labelEn: "Grape", labelTh: "ม่วงองุ่น", premium: true },
];
export type SpotMessKind = "nut_bolt" | "spring" | "gold_gear" | "coolant" | "chayen_coolant";

export type SpotPose =
  | "stroll"
  | "trot"
  | "creep"
  | "dash"
  | "anticipation"
  | "hop"
  | "land"
  | "sit"
  | "sitTilt"
  | "scratch"
  | "headShake"
  | "sniff"
  | "sneeze"
  | "lick"
  | "lickChops"
  | "bow"
  | "tailSpin"
  | "nap"
  | "napCrossEyed"
  | "zenNap"
  | "eat"
  | "spicy"
  | "boba"
  | "sheepishDrop"
  | "legLift"
  | "lowBatt"
  | "petted"
  | "carried";

export type SpotFx =
  | null
  | "alert"
  | "hearts"
  | "sparks"
  | "zzz"
  | "pandan"
  | "spicy"
  | "boba"
  | "steam"
  | "sneeze"
  | "blush"
  | "firefly";

export const SPOT_CSS = `
@keyframes sp-trot{0%,100%{transform:translateY(0) scaleY(1) scaleX(1)}45%{transform:translateY(-2.8px) scaleY(1.04) scaleX(.97)}85%{transform:translateY(.5px) scaleY(.96) scaleX(1.03)}}
@keyframes sp-stroll{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.4px)}}
@keyframes sp-dash{0%,100%{transform:translateY(0) rotate(-3deg) scaleX(1.06) scaleY(.95)}50%{transform:translateY(-4px) rotate(3deg) scaleX(.96) scaleY(1.05)}}
@keyframes sp-leg-a{0%,100%{transform:rotate(-20deg)}50%{transform:rotate(22deg)}}
@keyframes sp-leg-b{0%,100%{transform:rotate(22deg)}50%{transform:rotate(-20deg)}}
@keyframes sp-leg-slow-a{0%,100%{transform:rotate(-11deg)}50%{transform:rotate(12deg)}}
@keyframes sp-leg-slow-b{0%,100%{transform:rotate(12deg)}50%{transform:rotate(-11deg)}}
@keyframes sp-tail-gentle{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(13deg)}}
@keyframes sp-tail-wag{0%,100%{transform:rotate(-20deg)}50%{transform:rotate(26deg)}}
@keyframes sp-tail-turbo{0%,100%{transform:rotate(-36deg)}50%{transform:rotate(38deg)}}
@keyframes sp-ear-flop{0%,100%{transform:rotate(0deg)}50%{transform:rotate(-11deg)}}
@keyframes sp-ear-shake{0%,100%{transform:rotate(-18deg)}50%{transform:rotate(18deg)}}
@keyframes sp-head-shake{0%,100%{transform:rotate(-9deg)}50%{transform:rotate(9deg)}}
@keyframes sp-blink{0%,90%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
@keyframes sp-sniff{0%,100%{transform:rotate(12deg) translateY(1.4px)}50%{transform:rotate(19deg) translateY(3px)}}
@keyframes sp-sneeze{0%,40%{transform:rotate(16deg) translateY(2px)}62%{transform:rotate(-18deg) translate(-2px,-3px) scale(1.06)}100%{transform:rotate(0deg) translateY(0)}}
@keyframes sp-tongue{0%,100%{transform:scaleY(.72) translateY(0)}45%{transform:scaleY(1.55) translateY(1.6px)}}
@keyframes sp-scratch-kick{0%,100%{transform:rotate(-52deg) translate(2px,-3px)}50%{transform:rotate(-78deg) translate(3.5px,-5px)}}
@keyframes sp-bow{0%,100%{transform:rotate(0deg) translateY(0)}40%,68%{transform:rotate(13deg) translateY(3.2px) scaleX(1.04)}}
@keyframes sp-spin{0%{transform:translateY(0) rotate(0deg)}45%{transform:translateY(-12px) rotate(180deg)}100%{transform:translateY(0) rotate(360deg)}}
@keyframes sp-hop-eat{0%,100%{transform:translateY(0) scale(1)}38%{transform:translateY(-9px) scale(1.04,.96)}72%{transform:translateY(0) scale(1.05,.94)}}
@keyframes sp-nap{0%,100%{transform:scaleY(1) scaleX(1)}50%{transform:scaleY(1.06) scaleX(1.02)}}
@keyframes sp-bf-wing-l{0%,100%{transform:scaleX(1) rotate(-6deg)}50%{transform:scaleX(.28) rotate(8deg)}}
@keyframes sp-bf-wing-r{0%,100%{transform:scaleX(1) rotate(6deg)}50%{transform:scaleX(.28) rotate(-8deg)}}
@keyframes sp-bf-rest-l{0%,100%{transform:scaleX(.88) rotate(-4deg)}50%{transform:scaleX(.58) rotate(3deg)}}
@keyframes sp-bf-rest-r{0%,100%{transform:scaleX(.88) rotate(4deg)}50%{transform:scaleX(.58) rotate(-3deg)}}
@keyframes sp-zen{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}
@keyframes sp-spicy{0%,100%{transform:translateX(0)}25%{transform:translateX(-2.6px) rotate(-4deg)}75%{transform:translateX(2.6px) rotate(4deg)}}
@keyframes sp-zzz{0%{transform:translate(0,0) scale(.75);opacity:0}25%{opacity:1}100%{transform:translate(11px,-22px) scale(1.12);opacity:0}}
@keyframes sp-spark{0%{transform:scale(.3) translateY(0);opacity:0}35%{opacity:1}100%{transform:scale(1.15) translateY(-18px);opacity:0}}
@keyframes sp-boba{0%{transform:translateY(10px) scale(.55);opacity:0}35%{opacity:1}85%{transform:translateY(-26px) scale(1.08);opacity:.92}100%{transform:translateY(-34px) scale(1.25);opacity:0}}
@keyframes sp-gold{0%,100%{filter:drop-shadow(0 0 4px rgba(250,204,21,.65))}50%{filter:drop-shadow(0 0 11px rgba(251,191,36,.95))}}
@keyframes sp-aurora{0%{filter:hue-rotate(0deg) saturate(1.35)}50%{filter:hue-rotate(160deg) saturate(1.6)}100%{filter:hue-rotate(360deg) saturate(1.35)}}
@keyframes sp-batt{0%,100%{opacity:.4}50%{opacity:1}}
@keyframes sp-bubble{0%,100%{transform:translateY(0) scale(.85);opacity:.6}50%{transform:translateY(-5px) scale(1.15);opacity:1}}
@keyframes sp-pet-stretch{0%,100%{transform:translateY(1px) scaleX(1.06) scaleY(.95)}50%{transform:translateY(-.8px) scaleX(1.1) scaleY(.92)}}
@keyframes sp-pet-head{0%,100%{transform:rotate(-15deg) translate(1px,-2px)}50%{transform:rotate(-22deg) translate(1.8px,-3.6px)}}
@keyframes sp-carried-sway{0%,100%{transform:rotate(-5deg) translateY(-1.5px)}50%{transform:rotate(5deg) translateY(1.5px)}}
@keyframes sp-air-leg-a{0%,100%{transform:rotate(-32deg)}50%{transform:rotate(32deg)}}
@keyframes sp-air-leg-b{0%,100%{transform:rotate(32deg)}50%{transform:rotate(-32deg)}}

/* Close-up Screen-Lick surprise overlay */
@keyframes sp-glass-enter{0%{transform:translateY(115%) scale(.75);opacity:0}18%{transform:translateY(10%) scale(1.02);opacity:1}76%{transform:translateY(8%) scale(1.04);opacity:1}100%{transform:translateY(120%) scale(.8);opacity:0}}
@keyframes sp-glass-tongue{0%,14%{transform:translateY(38px) scaleY(.25);opacity:0}26%{transform:translateY(20px) scaleY(.95);opacity:1}56%{transform:translateY(-44px) scaleY(1.25);opacity:1}72%{transform:translateY(14px) scaleY(.4);opacity:0}100%{opacity:0}}
@keyframes sp-drool-fade{0%,22%{opacity:0;transform:scaleY(.3)}38%{opacity:.85;transform:scaleY(1)}75%{opacity:.65;transform:translateY(8px)}100%{opacity:0;transform:translateY(22px)}}
@keyframes sp-drop-slide{0%,32%{opacity:0;transform:translateY(0)}44%{opacity:.9;transform:translateY(6px)}100%{opacity:0;transform:translateY(52px)}}
@keyframes sp-treat-bob{0%,100%{transform:translateY(0) scale(1) rotate(-2deg)}50%{transform:translateY(-8px) scale(1.04) rotate(2deg)}}
@keyframes sp-treat-shake{0%,100%{transform:rotate(0deg) scale(1.08)}20%{transform:rotate(-11deg) scale(1.14)}40%{transform:rotate(11deg) scale(1.16)}60%{transform:rotate(-8deg) scale(1.12)}80%{transform:rotate(8deg) scale(1.14)}}
@keyframes sp-treat-bite{0%{transform:translateY(0) scale(1) rotate(0deg);opacity:1}16%{transform:translateY(-6px) scale(.92) rotate(-8deg);opacity:1}30%{transform:translateY(4px) scale(.76) rotate(6deg);opacity:1}48%{transform:translateY(-5px) scale(.62) rotate(-7deg);opacity:1}64%{transform:translateY(4px) scale(.42) rotate(8deg);opacity:.96}82%{transform:translateY(-2px) scale(.22) rotate(-5deg);opacity:.7}100%{transform:translateY(6px) scale(0) rotate(10deg);opacity:0}}
@keyframes sp-feed-walk-up{0%{transform:translateY(115%) scale(.68);opacity:0}22%{transform:translateY(62%) scale(.82) rotate(-4deg);opacity:1}46%{transform:translateY(34%) scale(.91) rotate(3.5deg);opacity:1}72%{transform:translateY(14%) scale(.98) rotate(-2.5deg);opacity:1}100%{transform:translateY(4%) scale(1.03) rotate(0deg);opacity:1}}
@keyframes sp-feed-munch-head{0%,100%{transform:translateY(4%) scale(1.03) rotate(0deg)}25%{transform:translateY(1.5%) scale(1.04) rotate(-2deg)}50%{transform:translateY(5%) scale(1.025) rotate(1.5deg)}75%{transform:translateY(2%) scale(1.04) rotate(-1.5deg)}}
@keyframes sp-feed-jaw{0%,100%{transform:translateY(0) scaleY(1)}50%{transform:translateY(11px) scaleY(1.18)}}
@keyframes sp-feed-exit{0%{transform:translateY(4%) scale(1.03);opacity:1}100%{transform:translateY(120%) scale(.82);opacity:0}}
@keyframes sp-crumb-pop{0%{transform:translate(0,0) scale(.4);opacity:0}25%{opacity:1}100%{transform:translate(var(--dx,16px),var(--dy,-38px)) scale(1.15);opacity:0}}
@keyframes dh-settle-in{0%{transform:translateY(-8px) scale(.86);opacity:0}58%{transform:translateY(2px) scale(1.04,.94);opacity:1}100%{transform:translateY(0) scale(1);opacity:1}}
.dh-settle-in{transform-box:fill-box;transform-origin:50% 95%;animation:dh-settle-in .38s cubic-bezier(.22,1,.36,1) both}
@keyframes dh-balcony-peek{0%,6%{transform:translateY(14px);opacity:0}12%,36%{transform:translateY(0);opacity:1}42%,100%{transform:translateY(14px);opacity:0}}
@keyframes dh-mansion-slide{0%,41%{transform:translate(334px,-14px) rotate(6deg) scale(.82);opacity:0}44%{transform:translate(336px,-18px) rotate(8deg) scale(.92);opacity:1}51%{transform:translate(359px,-1px) rotate(56deg) scale(.94);opacity:1}58%{transform:translate(376px,38px) rotate(71deg) scale(.95);opacity:1}65%{transform:translate(390px,85px) rotate(74deg) scale(.95);opacity:1}71%{transform:translate(404px,130px) rotate(68deg) scale(.95);opacity:1}76%{transform:translate(420px,160px) rotate(36deg) scale(.92);opacity:1}80%{transform:translate(425px,166px) rotate(12deg) scale(.85);opacity:0}100%{transform:translate(425px,166px);opacity:0}}
@keyframes dh-pool-splash{0%,73%{transform:scale(.25);opacity:0}78%{transform:scale(1.12) translateY(-6px);opacity:1}88%{transform:scale(1.38) translateY(-10px);opacity:.72}96%,100%{transform:scale(1.55) translateY(-12px);opacity:0}}
@keyframes dh-water-ripple{0%,74%{transform:scale(.5);opacity:0}80%{transform:scale(1.0);opacity:.85}94%,100%{transform:scale(1.7);opacity:0}}
.dh-balcony-peek{animation:dh-balcony-peek 6.8s ease-in-out infinite}
.dh-mansion-slide{animation:dh-mansion-slide 6.8s linear infinite}
.dh-pool-splash{transform-box:fill-box;transform-origin:50% 80%;animation:dh-pool-splash 6.8s ease-out infinite}
.dh-water-ripple{transform-box:fill-box;transform-origin:50% 50%;animation:dh-water-ripple 6.8s ease-out infinite}

.sp-leg-a,.sp-leg-b,.sp-hind-lift{transform-box:fill-box;transform-origin:50% 10%}
.sp-tail{transform-box:fill-box;transform-origin:95% 85%;animation:sp-tail-gentle 1.8s ease-in-out infinite}
.sp-eye{transform-box:fill-box;transform-origin:center;animation:sp-blink 4.5s linear infinite}
.sp-head{transform-box:fill-box;transform-origin:30% 70%}
.sp-ear{transform-box:fill-box;transform-origin:65% 20%}
.sp-tongue{transform-box:fill-box;transform-origin:50% 0%}

.sp-pose-stroll .sp-body{animation:sp-stroll .55s ease-in-out infinite}
.sp-pose-stroll .sp-leg-a{animation:sp-leg-slow-a .55s ease-in-out infinite}
.sp-pose-stroll .sp-leg-b{animation:sp-leg-slow-b .55s ease-in-out infinite}
.sp-pose-stroll .sp-tail{animation:sp-tail-gentle .9s ease-in-out infinite}

.sp-pose-trot .sp-body{animation:sp-trot .34s ease-in-out infinite}
.sp-pose-trot .sp-leg-a{animation:sp-leg-a .34s ease-in-out infinite}
.sp-pose-trot .sp-leg-b{animation:sp-leg-b .34s ease-in-out infinite}
.sp-pose-trot .sp-tail{animation:sp-tail-wag .34s ease-in-out infinite}
.sp-pose-trot .sp-ear{animation:sp-ear-flop .34s ease-in-out infinite}

.sp-pose-creep .sp-body{transform:translateY(2.2px) scaleX(1.06) scaleY(.92)}
.sp-pose-creep .sp-leg-a{animation:sp-leg-slow-a .72s ease-in-out infinite}
.sp-pose-creep .sp-leg-b{animation:sp-leg-slow-b .72s ease-in-out infinite}

.sp-pose-dash .sp-body{animation:sp-dash .16s ease-in-out infinite}
.sp-pose-dash .sp-leg-a{animation:sp-leg-a .16s ease-in-out infinite}
.sp-pose-dash .sp-leg-b{animation:sp-leg-b .16s ease-in-out infinite}
.sp-pose-dash .sp-tail{animation:sp-tail-turbo .14s ease-in-out infinite}
.sp-pose-dash .sp-ear{animation:sp-ear-flop .16s ease-in-out infinite}

.sp-pose-anticipation .sp-body{transform:translateY(3.2px) scaleX(1.12) scaleY(.84)}
.sp-pose-anticipation .sp-tail{animation:sp-tail-turbo .2s ease-in-out infinite}

.sp-pose-hop .sp-body{transform:scaleX(.93) scaleY(1.09) rotate(-7deg)}
.sp-pose-hop .sp-leg-a{transform:rotate(-32deg)}
.sp-pose-hop .sp-leg-b{transform:rotate(32deg)}
.sp-pose-hop .sp-ear{transform:rotate(-18deg)}
.sp-pose-hop .sp-tail{animation:sp-tail-turbo .18s ease-in-out infinite}

.sp-pose-land .sp-body{transform:translateY(2.5px) scaleX(1.1) scaleY(.88)}

.sp-pose-sitTilt .sp-head{transform:rotate(14deg) translateY(1px)}
.sp-pose-sitTilt .sp-tail{animation:sp-tail-wag .6s ease-in-out infinite}

.sp-pose-scratch .sp-hind-scratch{transform-box:fill-box;transform-origin:50% 15%;animation:sp-scratch-kick .19s ease-in-out infinite}
.sp-pose-scratch .sp-ear{animation:sp-ear-flop .19s ease-in-out infinite}

.sp-pose-headShake .sp-head{animation:sp-head-shake .16s ease-in-out infinite}
.sp-pose-headShake .sp-ear{animation:sp-ear-shake .16s ease-in-out infinite}

.sp-pose-sniff .sp-head{animation:sp-sniff .52s ease-in-out infinite}
.sp-pose-sniff .sp-tail{animation:sp-tail-wag .55s ease-in-out infinite}

.sp-pose-sneeze .sp-head{animation:sp-sneeze .95s ease-in-out infinite}

.sp-pose-lick .sp-head{animation:sp-sniff .66s ease-in-out infinite}
.sp-pose-lick .sp-tongue{animation:sp-tongue .4s ease-in-out infinite}
.sp-pose-lick .sp-tail{animation:sp-tail-wag .32s ease-in-out infinite}

.sp-pose-lickChops .sp-tongue{animation:sp-tongue .46s ease-in-out infinite}
.sp-pose-lickChops .sp-tail{animation:sp-tail-wag .38s ease-in-out infinite}

.sp-pose-bow .sp-body{transform-box:fill-box;transform-origin:50% 90%;animation:sp-bow 1.05s ease-in-out infinite}
.sp-pose-bow .sp-tail{animation:sp-tail-turbo .18s ease-in-out infinite}

.sp-pose-tailSpin .sp-body{transform-box:fill-box;transform-origin:center;animation:sp-spin .88s ease-in-out infinite}
.sp-pose-tailSpin .sp-tail{animation:sp-tail-turbo .14s ease-in-out infinite}

.sp-pose-nap .sp-nap-body{transform-box:fill-box;transform-origin:50% 80%;animation:sp-nap 3.2s ease-in-out infinite}
.sp-pose-napCrossEyed .sp-nap-body{transform-box:fill-box;transform-origin:50% 80%}
.sp-pose-zenNap .sp-nap-body{transform-box:fill-box;transform-origin:50% 80%;animation:sp-zen 2.8s ease-in-out infinite}
.sp-bf-fly .sp-bf-l{transform-origin:14px 14px;animation:sp-bf-wing-l .2s ease-in-out infinite}
.sp-bf-fly .sp-bf-r{transform-origin:14px 14px;animation:sp-bf-wing-r .2s ease-in-out infinite}
.sp-bf-rest .sp-bf-l{transform-origin:14px 14px;animation:sp-bf-rest-l 1.7s ease-in-out infinite}
.sp-bf-rest .sp-bf-r{transform-origin:14px 14px;animation:sp-bf-rest-r 1.7s ease-in-out infinite}

.sp-pose-eat .sp-body,.sp-pose-boba .sp-body{animation:sp-hop-eat .56s ease-in-out infinite}
.sp-pose-eat .sp-tail,.sp-pose-boba .sp-tail{animation:sp-tail-turbo .16s ease-in-out infinite}

.sp-pose-spicy .sp-body{transform-box:fill-box;transform-origin:center;animation:sp-spicy .36s ease-in-out infinite}
.sp-pose-spicy .sp-tail{animation:sp-tail-turbo .16s ease-in-out infinite}

.sp-pose-sheepishDrop .sp-body{transform:translateY(3.4px) rotate(-10deg)}
.sp-pose-legLift .sp-hind-lift{transform:rotate(58deg) translate(2px,-4px)}
.sp-pose-lowBatt .sp-tail{animation:sp-tail-gentle 2.8s ease-in-out infinite}
.sp-pose-petted .sp-body{transform-box:fill-box;transform-origin:50% 90%;animation:sp-pet-stretch 1.2s ease-in-out infinite}
.sp-pose-petted .sp-head{animation:sp-pet-head 1.2s ease-in-out infinite}
.sp-pose-petted .sp-ear{transform:rotate(-14deg)}
.sp-pose-petted .sp-tail{animation:sp-tail-wag .3s ease-in-out infinite}
.sp-pose-carried .sp-body{transform-box:fill-box;transform-origin:50% 28%;animation:sp-carried-sway .68s ease-in-out infinite}
.sp-pose-carried .sp-leg-a{animation:sp-air-leg-a .22s ease-in-out infinite}
.sp-pose-carried .sp-leg-b{animation:sp-air-leg-b .22s ease-in-out infinite}
.sp-pose-carried .sp-tail{animation:sp-tail-turbo .24s ease-in-out infinite}
.sp-pose-carried .sp-ear{animation:sp-ear-flop .24s ease-in-out infinite}
.sp-low-batt{animation:sp-batt 1.7s ease-in-out infinite}

.sp-coat-gold{animation:sp-gold 2.2s ease-in-out infinite}
.sp-coat-aurora{animation:sp-aurora 3.4s linear infinite}
.sp-zzz-1{animation:sp-zzz 2.6s ease-out 0s infinite}
.sp-zzz-2{animation:sp-zzz 2.6s ease-out .9s infinite}
.sp-spark-1{transform-box:fill-box;transform-origin:center;animation:sp-spark 1.05s ease-out 0s infinite}
.sp-spark-2{transform-box:fill-box;transform-origin:center;animation:sp-spark 1.05s ease-out .38s infinite}
.sp-boba-1{animation:sp-boba 1.6s ease-out 0s infinite}
.sp-boba-2{animation:sp-boba 1.6s ease-out .5s infinite}
.sp-boba-3{animation:sp-boba 1.6s ease-out 1s infinite}
.sp-bubble{animation:sp-bubble 1.8s ease-in-out infinite}
.sp-glass-enter{animation:sp-glass-enter 3.6s cubic-bezier(.22,1,.36,1) forwards}
.sp-glass-tongue{transform-box:fill-box;transform-origin:50% 100%;animation:sp-glass-tongue 3.6s ease-in-out forwards}
.sp-drool-fade{transform-box:fill-box;transform-origin:50% 100%;animation:sp-drool-fade 4.4s ease-out forwards}
.sp-drop-slide{animation:sp-drop-slide 4.2s ease-in forwards}
.sp-treat-bob{animation:sp-treat-bob 2s ease-in-out infinite}
.sp-treat-shake{animation:sp-treat-shake .42s ease-in-out infinite}
.sp-treat-bite{animation:sp-treat-bite 2.35s ease-in-out forwards}
.sp-feed-walk-up{transform-box:fill-box;transform-origin:50% 80%;animation:sp-feed-walk-up .95s cubic-bezier(.22,1,.36,1) forwards}
.sp-feed-munch-head{transform-box:fill-box;transform-origin:50% 80%;animation:sp-feed-munch-head .52s ease-in-out infinite}
.sp-feed-jaw{transform-box:fill-box;transform-origin:50% 0%;animation:sp-feed-jaw .34s ease-in-out infinite}
.sp-feed-exit{transform-box:fill-box;transform-origin:50% 80%;animation:sp-feed-exit .55s ease-in forwards}
.sp-crumb-pop{animation:sp-crumb-pop .95s ease-out infinite}

@media (prefers-reduced-motion: reduce){
  [class*="sp-"],[class*="dh-"]{animation:none !important;transition:none !important}
}
`;

export function injectSpotCss() {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("tt-spot-css");
  if (existing) {
    existing.textContent = SPOT_CSS;
    return;
  }
  const s = document.createElement("style");
  s.id = "tt-spot-css";
  s.textContent = SPOT_CSS;
  document.head.appendChild(s);
}

export function coatPalette(coat: SpotCoat) {
  if (coat === "gold") {
    return {
      lav: "#fde047",
      peri: "#f59e0b",
      shade: "#b45309",
      cream: "#fef9c3",
      amb: "#38bdf8",
      coral: "#fb7185",
      ink: "#1c1b33",
      eye: "#fde047",
      cls: "sp-coat-gold",
      dot: "#facc15",
    };
  }
  if (coat === "aurora") {
    return {
      lav: "#c4b5fd",
      peri: "#38bdf8",
      shade: "#7c3aed",
      cream: "#f5d0fe",
      amb: "#fde047",
      coral: "#f9a8d4",
      ink: "#1c1b33",
      eye: "#34d399",
      cls: "sp-coat-aurora",
      dot: "#c084fc",
    };
  }
  if (coat === "sky") {
    return {
      lav: "#93c5fd",
      peri: "#60a5fa",
      shade: "#2563eb",
      cream: "#e0f2fe",
      amb: "#fbbf24",
      coral: "#fb7185",
      ink: "#1c1b33",
      eye: "#fef08a",
      cls: "",
      dot: "#60a5fa",
    };
  }
  if (coat === "mint") {
    return {
      lav: "#86efac",
      peri: "#34d399",
      shade: "#059669",
      cream: "#dcfce7",
      amb: "#fbbf24",
      coral: "#f472b6",
      ink: "#1c1b33",
      eye: "#fef08a",
      cls: "",
      dot: "#34d399",
    };
  }
  if (coat === "peach") {
    return {
      lav: "#fdba74",
      peri: "#fb923c",
      shade: "#c2410c",
      cream: "#ffedd5",
      amb: "#38bdf8",
      coral: "#fb7185",
      ink: "#1c1b33",
      eye: "#38bdf8",
      cls: "",
      dot: "#fb923c",
    };
  }
  if (coat === "rose") {
    return {
      lav: "#f9a8d4",
      peri: "#f472b6",
      shade: "#be185d",
      cream: "#fce7f3",
      amb: "#fbbf24",
      coral: "#fda4af",
      ink: "#1c1b33",
      eye: "#fde047",
      cls: "",
      dot: "#f472b6",
    };
  }
  const extra: Record<string, { lav: string; peri: string; shade: string; cream: string; amb: string; coral: string; ink: string; eye: string }> = {
    coral: { lav: "#fca5a5", peri: "#f87171", shade: "#b91c1c", cream: "#fee2e2", amb: "#fde047", coral: "#fb7185", ink: "#1c1b33", eye: "#fde047" },
    lemon: { lav: "#fde68a", peri: "#facc15", shade: "#a16207", cream: "#fef9c3", amb: "#fb923c", coral: "#fb7185", ink: "#1c1b33", eye: "#38bdf8" },
    teal: { lav: "#5eead4", peri: "#14b8a6", shade: "#0f766e", cream: "#ccfbf1", amb: "#fbbf24", coral: "#f472b6", ink: "#0f2a2e", eye: "#fde047" },
    grape: { lav: "#d8b4fe", peri: "#a855f7", shade: "#6b21a8", cream: "#f3e8ff", amb: "#fde047", coral: "#f9a8d4", ink: "#1c1b33", eye: "#fde047" },
    cocoa: { lav: "#c08a5b", peri: "#a0693f", shade: "#6b4423", cream: "#f5e6d3", amb: "#38bdf8", coral: "#fb7185", ink: "#26170c", eye: "#fde68a" },
    snow: { lav: "#f8fafc", peri: "#cbd5e1", shade: "#94a3b8", cream: "#ffffff", amb: "#60a5fa", coral: "#f9a8d4", ink: "#1e293b", eye: "#fbbf24" },
  };
  if (extra[coat]) return { ...extra[coat], cls: "", dot: extra[coat].peri };
  if (coat === "midnight") {
    return {
      lav: "#94a3b8",
      peri: "#64748b",
      shade: "#334155",
      cream: "#e2e8f0",
      amb: "#38bdf8",
      coral: "#f472b6",
      ink: "#0f172a",
      eye: "#38bdf8",
      cls: "",
      dot: "#64748b",
    };
  }
  return {
    lav: "#c4bbff",
    peri: "#a5a0f0",
    shade: "#7d76d6",
    cream: "#ede9fe",
    amb: "#fbbf24",
    coral: "#f9a8d4",
    ink: "#1c1b33",
    eye: "#fbbf24",
    cls: "",
    dot: "#c4bbff",
  };
}

const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r},${y}h${(w - 2 * r).toFixed(1)}a${r},${r} 0 0 1 ${r},${r}v${(h - 2 * r).toFixed(1)}a${r},${r} 0 0 1 ${-r},${r}h${(2 * r - w).toFixed(1)}a${r},${r} 0 0 1 ${-r},${-r}v${(2 * r - h).toFixed(1)}a${r},${r} 0 0 1 ${r},${-r}Z`;

const circ = (x: number, y: number, r: number) =>
  `M${x - r},${y}a${r},${r} 0 1 0 ${r * 2},0a${r},${r} 0 1 0 ${-r * 2},0Z`;

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function uprightText(
  x: number,
  y: number,
  text: string,
  dir: 1 | -1,
  fontSize: number,
  fill: string,
): string {
  const safe = escapeXml(text);
  // Cancel outer horizontal mirror when facing left so bowl & sweater names ALWAYS read left-to-right!
  const flip = dir === -1 ? ` transform="translate(${x}, ${y}) scale(-1, 1) translate(${-x}, ${-y})"` : "";
  return `<text x="${x}" y="${y}" text-anchor="middle" font-size="${fontSize}" font-weight="800" fill="${fill}"${flip}>${safe}</text>`;
}

// ---------------------------------------------------------------------------------------------
// Wardrobe artwork (shop ids come from server/src/spotCatalog.ts). Hats are drawn in head-local
// coordinates: head centre x = 14.7, crown of the head y = -29. Costumes are drawn relative to the
// torso box so they follow every pose.
// ---------------------------------------------------------------------------------------------
export const SPOT_HAT_IDS = ["hat_bow", "hat_cap", "hat_beanie", "hat_party", "hat_sun", "hat_chef", "hat_tophat", "hat_grad", "hat_wizard", "hat_crown"] as const;
export const SPOT_COSTUME_IDS = ["costume_scarf", "costume_sweater", "costume_bumblebee", "costume_hotdog", "costume_raincoat", "costume_cape", "costume_gown", "costume_astronaut"] as const;

export function hatMarkup(id: string | null | undefined): string {
  switch (id) {
    case "hat_bow":
      return `<g transform="translate(10.6,-30.4) rotate(-14)"><path d="M0,0L-6.2,-3.9L-6.2,3.9Z" fill="#fb7185" stroke="#e11d48" stroke-width=".5"/><path d="M0,0L6.2,-3.9L6.2,3.9Z" fill="#fb7185" stroke="#e11d48" stroke-width=".5"/><circle r="1.9" fill="#e11d48"/><circle cx="-.5" cy="-.6" r=".6" fill="#fecdd3"/></g>`;
    case "hat_cap":
      return `<path d="M6.8,-28.2Q6.8,-37.4 14.8,-37.4Q22,-37.4 21.8,-28.2Z" fill="#ef4444" stroke="#b91c1c" stroke-width=".55"/><path d="M14.8,-37.4Q18.2,-34 18,-28.4" fill="none" stroke="#fecaca" stroke-width=".75" opacity=".8"/><circle cx="14.6" cy="-38" r="1.1" fill="#fde047"/><path d="M13,-28.8Q21,-29.2 26.8,-27.4Q24.8,-25.6 15.6,-26.8Z" fill="#1e3a8a" stroke="#172554" stroke-width=".5" stroke-linejoin="round"/>`;
    case "hat_beanie":
      return `<path d="M7.2,-28.2Q6.6,-38.6 14.7,-38.6Q22.8,-38.6 22.2,-28.2Z" fill="#3b82f6" stroke="#1d4ed8" stroke-width=".5"/><path d="M10.4,-36.6V-28.6M14.7,-38.4V-28.6M19,-36.6V-28.6" stroke="#2563eb" stroke-width=".7" fill="none"/><rect x="6.4" y="-30.4" width="16.6" height="3.8" rx="1.9" fill="#1d4ed8"/><circle cx="14.7" cy="-39.6" r="2.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width=".5"/>`;
    case "hat_party":
      return `<path d="M10,-28.6L19.4,-28.6L14.7,-44.4Z" fill="#f472b6" stroke="#db2777" stroke-width=".6" stroke-linejoin="round"/><path d="M11.7,-33.6L17.7,-33.6M12.9,-38.6L16.5,-38.6" stroke="#fde047" stroke-width="1.5" stroke-linecap="round"/><rect x="9.6" y="-29.8" width="10.2" height="1.8" rx=".9" fill="#fde047"/><circle cx="14.7" cy="-44.8" r="2.1" fill="#fde047" stroke="#f59e0b" stroke-width=".4"/>`;
    case "hat_sun":
      return `<ellipse cx="14.7" cy="-28.4" rx="13.6" ry="3" fill="#fcd34d" stroke="#f59e0b" stroke-width=".6"/><path d="M8.7,-28.6Q8.4,-37.4 14.7,-37.4Q21,-37.4 20.7,-28.6Z" fill="#fde68a" stroke="#f59e0b" stroke-width=".5"/><rect x="8.6" y="-31.8" width="12.2" height="2.6" fill="#ef4444"/><circle cx="19.4" cy="-30.6" r="1.7" fill="#fff"/><circle cx="19.4" cy="-30.6" r=".7" fill="#fbbf24"/>`;
    case "hat_chef":
      return `<circle cx="10.6" cy="-35.2" r="3.9" fill="#fff" stroke="#94a3b8" stroke-width=".6"/><circle cx="14.7" cy="-38" r="4.5" fill="#fff" stroke="#94a3b8" stroke-width=".6"/><circle cx="18.9" cy="-35.2" r="3.9" fill="#fff" stroke="#94a3b8" stroke-width=".6"/><rect x="9.4" y="-34.2" width="10.6" height="6" rx="1.2" fill="#fff" stroke="#94a3b8" stroke-width=".6"/><path d="M9.6,-30.4H19.8" stroke="#cbd5e1" stroke-width=".7"/>`;
    case "hat_tophat":
      return `<ellipse cx="14.7" cy="-28.6" rx="9.8" ry="2.1" fill="#1e293b" stroke="#0f172a" stroke-width=".55"/><rect x="9.4" y="-42.2" width="10.6" height="13.6" rx="1.4" fill="#1e293b" stroke="#0f172a" stroke-width=".55"/><rect x="9.4" y="-32.2" width="10.6" height="2.6" fill="#dc2626"/><rect x="13.8" y="-32" width="1.8" height="2.2" rx=".4" fill="none" stroke="#fde047" stroke-width=".65"/><path d="M11.2,-40.4V-33.4" stroke="#64748b" stroke-width=".8" stroke-linecap="round" opacity=".55"/>`;
    case "hat_grad":
      return `<path d="M9.4,-32.6V-28.6Q14.7,-26.4 20,-28.6V-32.6Z" fill="#374151"/><polygon points="4.6,-33.8 14.7,-37.8 24.8,-33.8 14.7,-29.8" fill="#1f2937" stroke="#111827" stroke-width=".5"/><circle cx="14.7" cy="-33.8" r="1.1" fill="#fbbf24"/><path d="M14.7,-33.8L23.2,-33.4L23.8,-27.6" fill="none" stroke="#fbbf24" stroke-width=".9" stroke-linecap="round"/><circle cx="23.8" cy="-26.9" r="1.3" fill="#fbbf24"/>`;
    case "hat_wizard":
      return `<ellipse cx="14.7" cy="-28.4" rx="12" ry="2.5" fill="#5b21b6" stroke="#4c1d95" stroke-width=".5"/><path d="M9.4,-28.6Q11,-38.2 16.2,-47.2Q17.4,-39 20,-28.6Z" fill="#7c3aed" stroke="#5b21b6" stroke-width=".5"/><path d="M9.8,-31.4Q14.7,-29.8 19.4,-31.4L19.8,-29.2Q14.7,-27.6 9.4,-29.2Z" fill="#fbbf24"/><text x="12.4" y="-35" font-size="4.2" fill="#fde047">★</text><text x="15.2" y="-40.2" font-size="3" fill="#fef9c3">✦</text>`;
    case "hat_crown":
      return `<path d="M8.2,-28.6L8.8,-36.4L11.8,-33L14.7,-38.4L17.6,-33L20.6,-36.4L21.2,-28.6Z" fill="#fbbf24" stroke="#b45309" stroke-width=".7" stroke-linejoin="round"/><rect x="8.2" y="-30.4" width="13" height="2" fill="#f59e0b"/><circle cx="14.7" cy="-32.8" r="1.2" fill="#ef4444"/><circle cx="10.9" cy="-29.4" r=".8" fill="#38bdf8"/><circle cx="18.5" cy="-29.4" r=".8" fill="#34d399"/><circle cx="8.8" cy="-36.8" r=".9" fill="#fef3c7"/><circle cx="14.7" cy="-38.8" r=".9" fill="#fef3c7"/><circle cx="20.6" cy="-36.8" r=".9" fill="#fef3c7"/>`;
    default:
      return "";
  }
}

export type TorsoBox = { x: number; y: number; w: number; h: number };

/** Costumes other than the name sweater (that one is drawn inline because it stitches the pet's name). */
export function costumeMarkup(id: string | null | undefined, b: TorsoBox): string {
  const r = (n: number) => Number(n.toFixed(2));
  const nx = b.x + b.w - 6.5;
  switch (id) {
    case "costume_scarf":
      return `<rect x="${r(nx - 2.5)}" y="${r(b.y - 0.8)}" width="5.2" height="${r(b.h + 1.6)}" rx="2.3" fill="#ef4444"/><path d="M${r(nx - 2.5)},${r(b.y + 3)}h5.2M${r(nx - 2.5)},${r(b.y + 7)}h5.2" stroke="#fecaca" stroke-width=".9"/><path d="M${r(nx - 1.6)},${r(b.y + b.h - 1)}l-2,6.4 3.6,.4 1.5,-5.6z" fill="#dc2626"/><path d="M${r(nx - 2.2)},${r(b.y + b.h + 5)}l.6,1.6M${r(nx)},${r(b.y + b.h + 5.4)}l.1,1.6" stroke="#fecaca" stroke-width=".6"/>`;
    case "costume_bumblebee": {
      const wx = b.x + b.w * 0.38;
      return `<ellipse cx="${r(wx - 2)}" cy="${r(b.y - 4.2)}" rx="4.2" ry="6.2" transform="rotate(-24 ${r(wx - 2)} ${r(b.y - 4.2)})" fill="#e0f2fe" fill-opacity=".86" stroke="#38bdf8" stroke-width=".6"/><ellipse cx="${r(wx + 2.8)}" cy="${r(b.y - 3.6)}" rx="3.5" ry="5.2" transform="rotate(14 ${r(wx + 2.8)} ${r(b.y - 3.6)})" fill="#f0f9ff" fill-opacity=".86" stroke="#7dd3fc" stroke-width=".6"/><path d="M${r(b.x + 1.2)},${r(b.y + b.h / 2 - 1.4)}L${r(b.x - 3.2)},${r(b.y + b.h / 2)}L${r(b.x + 1.2)},${r(b.y + b.h / 2 + 1.4)}Z" fill="#1c1b33"/><rect x="${r(b.x + 0.6)}" y="${r(b.y - 0.5)}" width="${r(b.w - 6.6)}" height="${r(b.h + 1)}" rx="4.5" fill="#facc15" stroke="#ca8a04" stroke-width=".5"/><rect x="${r(b.x + 3.6)}" y="${r(b.y - 0.5)}" width="2.4" height="${r(b.h + 1)}" rx=".6" fill="#1c1b33"/><rect x="${r(b.x + 8.6)}" y="${r(b.y - 0.5)}" width="2.4" height="${r(b.h + 1)}" rx=".6" fill="#1c1b33"/><rect x="${r(b.x + 13.6)}" y="${r(b.y - 0.5)}" width="2.2" height="${r(b.h + 1)}" rx=".6" fill="#1c1b33"/>`;
    }
    case "costume_hotdog": {
      const bw = b.w - 4.5;
      return `<rect x="${r(b.x - 1)}" y="${r(b.y - 2.3)}" width="${r(bw)}" height="5.2" rx="2.6" fill="#f59e0b" stroke="#b45309" stroke-width=".6"/><rect x="${r(b.x - 1)}" y="${r(b.y + b.h - 2.9)}" width="${r(bw)}" height="5.2" rx="2.6" fill="#f59e0b" stroke="#b45309" stroke-width=".6"/><rect x="${r(b.x)}" y="${r(b.y + 0.8)}" width="${r(bw - 1.5)}" height="${r(b.h - 1.6)}" rx="4.2" fill="#dc2626" stroke="#991b1b" stroke-width=".5"/><path d="M${r(b.x + 2.2)},${r(b.y + b.h / 2)}q2.2,-3.2 4.4,0t4.4,0t4.4,0" fill="none" stroke="#fde047" stroke-width="1.35" stroke-linecap="round"/>`;
    }
    case "costume_raincoat":
      return `<rect x="${r(b.x + 1.5)}" y="${r(b.y - 0.6)}" width="${r(b.w - 8.5)}" height="${r(b.h + 1.2)}" rx="3.2" fill="#fde047" stroke="#ca8a04" stroke-width=".6"/><path d="M${r(b.x + b.w - 8.4)},${r(b.y - 0.6)}v${r(b.h + 1.2)}" stroke="#ca8a04" stroke-width=".7"/><circle cx="${r(b.x + b.w - 10.6)}" cy="${r(b.y + 3)}" r=".8" fill="#ca8a04"/><circle cx="${r(b.x + b.w - 10.6)}" cy="${r(b.y + 7.4)}" r=".8" fill="#ca8a04"/><rect x="${r(b.x + b.w - 12.6)}" y="${r(b.y - 1.6)}" width="5.6" height="2.8" rx="1.4" fill="#facc15" stroke="#ca8a04" stroke-width=".5"/><path d="M${r(b.x + 5)},${r(b.y + 3)}q.8,1.2 0,2.2q-.8,-1 0,-2.2M${r(b.x + 9)},${r(b.y + 7)}q.8,1.2 0,2.2q-.8,-1 0,-2.2" fill="#38bdf8"/>`;
    case "costume_cape": {
      const sx = b.x + b.w - 7.5;
      const sy = b.y + 0.6;
      return `<path d="M${r(sx)},${r(sy)}Q${r(b.x + 4)},${r(b.y - 3.4)} ${r(b.x - 6.4)},${r(b.y + b.h + 4.6)}L${r(b.x - 1.4)},${r(b.y + b.h + 3.4)}L${r(b.x + 3)},${r(b.y + b.h + 4.8)}Q${r(b.x + 10)},${r(b.y + 4)} ${r(sx)},${r(sy + 4.4)}Z" fill="#dc2626" stroke="#991b1b" stroke-width=".5" stroke-linejoin="round"/><circle cx="${r(sx)}" cy="${r(sy + 1.4)}" r="1.5" fill="#fbbf24" stroke="#b45309" stroke-width=".4"/>`;
    }
    case "costume_gown":
      return `<rect x="${r(b.x + 1.2)}" y="${r(b.y - 0.6)}" width="${r(b.w - 8)}" height="${r(b.h + 1.4)}" rx="2.6" fill="#1e293b" stroke="#0f172a" stroke-width=".5"/><rect x="${r(b.x + b.w - 13.4)}" y="${r(b.y - 0.6)}" width="2.4" height="${r(b.h + 1.4)}" fill="#fbbf24"/><rect x="${r(b.x + b.w - 18)}" y="${r(b.y - 0.6)}" width="2.4" height="${r(b.h + 1.4)}" fill="#fbbf24"/><path d="M${r(b.x + 3)},${r(b.y + b.h - 2.4)}h6" stroke="#475569" stroke-width=".8" stroke-linecap="round"/>`;
    case "costume_astronaut":
      return `<rect x="${r(b.x + 0.8)}" y="${r(b.y - 0.7)}" width="${r(b.w - 6.4)}" height="${r(b.h + 1.4)}" rx="3.6" fill="#f1f5f9" stroke="#94a3b8" stroke-width=".6"/><rect x="${r(b.x + 3.4)}" y="${r(b.y + b.h - 4.4)}" width="${r(b.w - 11.6)}" height="1.7" rx=".85" fill="#fb923c"/><rect x="${r(b.x + b.w - 14.2)}" y="${r(b.y + 2)}" width="5.4" height="3.8" rx="1" fill="#0ea5e9" stroke="#0369a1" stroke-width=".4"/><circle cx="${r(b.x + b.w - 12.8)}" cy="${r(b.y + 3.9)}" r=".7" fill="#fde047"/><circle cx="${r(b.x + b.w - 10.6)}" cy="${r(b.y + 3.9)}" r=".7" fill="#34d399"/><rect x="${r(b.x + 3)}" y="${r(b.y + 2.4)}" width="4.2" height="3" rx=".5" fill="#ef4444"/><ellipse cx="${r(nx)}" cy="${r(b.y + b.h / 2)}" rx="2.2" ry="${r(b.h / 2 + 0.9)}" fill="#e2e8f0" stroke="#94a3b8" stroke-width=".6"/>`;
    default:
      return "";
  }
}

function astronautHelmetMarkup(): string {
  // Translucent glass helmet enclosing Spot's head while keeping his visor/eyes unobstructed.
  return `<ellipse cx="14.7" cy="-22.6" rx="11.2" ry="10.8" fill="rgba(186,230,253,0.16)" stroke="#cbd5e1" stroke-width="1.25"/><path d="M7.2,-27.4Q9.4,-30.8 13,-31.4" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity=".78"/><ellipse cx="14.7" cy="-12.8" rx="6.8" ry="1.6" fill="#e2e8f0" stroke="#64748b" stroke-width=".55"/>`;
}

export function buildSpotMarkup(
  pose: SpotPose,
  coat: SpotCoat,
  fx: SpotFx,
  opts?: { petName?: string; sweaterOn?: boolean; dir?: 1 | -1; hat?: string | null; costume?: string | null },
): string {
  const c = coatPalette(coat);
  const petName = (opts?.petName ?? "Spot").trim() || "Spot";
  const sweaterOn = Boolean(opts?.sweaterOn) || opts?.costume === "costume_sweater";
  const costume = opts?.costume ?? null;
  const hatHtml = hatMarkup(opts?.hat) || (costume === "costume_gown" ? hatMarkup("hat_grad") : "");
  const helmetHtml = costume === "costume_astronaut" ? astronautHelmetMarkup() : "";
  const dir: 1 | -1 = opts?.dir ?? 1;
  const labelShort = petName.length > 9 ? petName.slice(0, 9) : petName;
  const bowlFont = labelShort.length > 7 ? 3.1 : labelShort.length > 5 ? 3.6 : 4.2;
  const sweaterFont = labelShort.length > 7 ? 3.2 : labelShort.length > 5 ? 3.8 : 4.4;
  const isSit = pose === "sit" || pose === "sitTilt" || pose === "scratch" || pose === "lickChops" || pose === "lowBatt";
  const isNap = pose === "nap" || pose === "napCrossEyed" || pose === "zenNap";
  const isCrossEyed = pose === "napCrossEyed";
  const isSpicy = pose === "spicy";
  const isHappy =
    pose === "eat" ||
    pose === "boba" ||
    pose === "lick" ||
    pose === "lickChops" ||
    pose === "dash" ||
    pose === "hop" ||
    pose === "tailSpin" ||
    pose === "scratch" ||
    pose === "petted";

  let eyes = `<path class="sp-eye" d="M14.7,-22.5h.01M19.1,-22.5h.01" fill="none" stroke="${c.eye}" stroke-width="2.5" stroke-linecap="round"/>`;
  if (isHappy) {
    eyes = `<path class="sp-eye" d="M13.3,-22.1 Q14.8,-24.3 16.3,-22.1 M17.7,-22.1 Q19.2,-24.3 20.7,-22.1" fill="none" stroke="${c.eye}" stroke-width="1.6" stroke-linecap="round"/>`;
  } else if (isSpicy) {
    eyes = `<path d="M13.4,-24 L16,-22.5 L13.4,-21 M20.6,-24 L18,-22.5 L20.6,-21" fill="none" stroke="#f87171" stroke-width="1.5" stroke-linecap="round"/>`;
  } else if (pose === "lowBatt") {
    eyes = `<path d="M13.4,-22.4 H16.1 M17.8,-22.4 H20.5" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-linecap="round"/>`;
  }

  const blush =
    pose === "sheepishDrop" || pose === "petted" || fx === "blush"
      ? `<circle cx="13.2" cy="-19.5" r="1.4" fill="#fb7185" opacity=".85"/><circle cx="20.6" cy="-19.5" r="1.4" fill="#fb7185" opacity=".85"/>`
      : "";

  const crown =
    coat === "aurora" && !hatHtml && !helmetHtml
      ? `<polygon points="10,-33 12.5,-38 15,-34.5 17.5,-38 20,-33" fill="#fde047" stroke="#f59e0b" stroke-width=".7"/>`
      : "";

  let props = "";
  const showGroundShadow = pose !== "hop" && pose !== "zenNap" && pose !== "tailSpin" && pose !== "carried";
  const shadowRx = isNap ? 16 : isSit ? 12.5 : 13.5;
  const shadowMarkup = showGroundShadow
    ? `<defs><radialGradient id="sp-ground-shadow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#0f172a" stop-opacity=".18"/><stop offset="58%" stop-color="#0f172a" stop-opacity=".07"/><stop offset="100%" stop-color="#0f172a" stop-opacity="0"/></radialGradient></defs><ellipse cx="0.5" cy="1.2" rx="${shadowRx}" ry="2.8" fill="url(#sp-ground-shadow)"/>`
    : pose === "zenNap"
      ? `<defs><radialGradient id="sp-zen-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#22c55e" stop-opacity=".28"/><stop offset="65%" stop-color="#22c55e" stop-opacity=".08"/><stop offset="100%" stop-color="#22c55e" stop-opacity="0"/></radialGradient></defs><ellipse cx="0" cy="5.5" rx="18" ry="3.8" fill="url(#sp-zen-glow)"/>`
      : "";
  if (pose === "eat" || pose === "boba" || pose === "spicy") {
    const kibbleColor = fx === "pandan" ? "#34d399" : pose === "boba" ? "#a855f7" : isSpicy ? "#f87171" : "#facc15";
    props += `<g transform="translate(27,-4.6)"><ellipse cx="0" cy="6.2" rx="11.5" ry="2.6" fill="#38bdf8" opacity=".28"/><path d="M-10.5,0 L10.5,0 L8.4,6.6 L-8.4,6.6 Z" fill="#312e81" stroke="#38bdf8" stroke-width="1.1"/><circle cx="-2.4" cy="-1.4" r="1.8" fill="${kibbleColor}"/><circle cx="2.4" cy="-1.4" r="1.8" fill="#fbbf24"/>${uprightText(0, 4.9, labelShort, dir, bowlFont, "#fef3c7")}</g>`;
  }

  let fxHtml = "";
  if ((isNap && !isCrossEyed) || fx === "zzz") {
    fxHtml += `<text x="18" y="-22" font-size="11" font-weight="700" fill="#fde68a" class="sp-zzz-1">z</text><text x="26" y="-30" font-size="13" font-weight="700" fill="#c4b5fd" class="sp-zzz-2">Z</text>`;
  }
  if (fx === "alert") {
    fxHtml += `<text x="16" y="-36" font-size="14" font-weight="800" fill="#fde047" class="sp-spark-1">!</text>`;
  } else if (fx === "hearts") {
    fxHtml += `<text x="14" y="-36" font-size="13" fill="#f472b6" class="sp-spark-1">♥</text><text x="-2" y="-32" font-size="11" fill="#fb7185" class="sp-spark-2">♥</text>`;
  } else if (fx === "pandan") {
    fxHtml += `<circle cx="-10" cy="-32" r="3" fill="#34d399" class="sp-spark-1"/><circle cx="20" cy="-35" r="2.6" fill="#86efac" class="sp-spark-2"/>`;
  } else if (fx === "spicy") {
    fxHtml += `<circle cx="4" cy="-36" r="3.8" fill="#fca5a5" class="sp-spark-1"/><circle cx="22" cy="-36" r="4" fill="#f87171" class="sp-spark-2"/>`;
  } else if (fx === "sneeze") {
    fxHtml += `<text x="24" y="-22" font-size="10" font-weight="700" fill="#bae6fd" class="sp-spark-1">✦</text>`;
  } else if (fx === "boba") {
    fxHtml += `<circle cx="-4" cy="-24" r="3.6" fill="#a855f7" stroke="#f5d0fe" stroke-width="1" class="sp-boba-1"/><circle cx="14" cy="-26" r="4" fill="#c084fc" stroke="#f5d0fe" stroke-width="1" class="sp-boba-2"/><circle cx="26" cy="-22" r="3.2" fill="#9333ea" stroke="#f5d0fe" stroke-width="1" class="sp-boba-3"/>`;
  } else if (fx === "sparks" || coat === "gold" || coat === "aurora") {
    const sc = coat === "gold" ? "#facc15" : coat === "aurora" ? "#f472b6" : "#38bdf8";
    fxHtml += `<text x="-16" y="-32" font-size="12" fill="${sc}" class="sp-spark-1">✦</text><text x="20" y="-35" font-size="11" fill="#fde047" class="sp-spark-2">⚡</text>`;
  }

  let bodyHtml = "";
  if (isNap) {
    bodyHtml = `
      <g class="sp-nap-body ${c.cls}">
        <path d="${rr(-11.5, -3.2, 7.2, 3.2, 1.5)}${rr(4.5, -3.2, 7.2, 3.2, 1.5)}" fill="${c.shade}"/>
        <path d="M-13.2,-7.6 Q-18.8,-11.5 -15.4,-16.2" fill="none" stroke="${c.peri}" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="-15.4" cy="-16.8" r="2.1" fill="${c.amb}"/>
        <rect x="-14.4" y="-14.2" width="25.6" height="12.2" rx="6.1" fill="${c.lav}"/>
        <path d="M-13.8,-6.8Q-12.5,-2 -8.2,-2H5.2Q9.7,-2 11,-7Q5.1,-4.3 -1.4,-4.3Q-7.9,-4.3 -13.8,-6.8Z" fill="${c.peri}"/>
        <path d="M-5.6,-14.2H-.8V-4.3H-5.6Z" fill="${c.cream}"/>
        ${
          sweaterOn
            ? `<rect x="-11.4" y="-14.5" width="17.8" height="12.6" rx="3.4" fill="#be185d" stroke="#fbcfe8" stroke-width=".6"/><rect x="-11.4" y="-14.5" width="2.2" height="12.6" rx="1" fill="#fef3c7"/><rect x="4.2" y="-14.5" width="2.2" height="12.6" rx="1" fill="#fef3c7"/>${uprightText(-2.5, -6.9, labelShort, dir, sweaterFont, "#fef9c3")}`
            : ""
        }
        ${costumeMarkup(costume, { x: -14.4, y: -14.2, w: 25.6, h: 12.2 })}
        <g transform="translate(0,9.6) rotate(8 14 -21)">
          <path d="M10.4,-26.6Q9.2,-34.8 14.6,-34.4Q18.4,-33.8 17.6,-26.6Z" fill="${c.peri}"/>
          <rect x="6.4" y="-29.2" width="16.6" height="14.8" rx="7.3" fill="${c.lav}"/>
          <path d="M4.6,-21.4Q5,-14.4 11,-12.2L12,-14.3Q7.2,-16 7,-21.6Z${circ(8, -11.2, 1.9)}" fill="${c.amb}"/>
          <rect x="11.4" y="-26.4" width="10.6" height="8" rx="3.8" fill="${c.ink}"/>
          ${
            isCrossEyed
              ? `<ellipse cx="14.7" cy="-22.3" rx="2.1" ry="2.2" fill="#fff"/><ellipse cx="19.1" cy="-22.3" rx="2.1" ry="2.2" fill="#fff"/><circle cx="15.8" cy="-22.0" r="1.15" fill="${c.ink}"/><circle cx="18.0" cy="-22.0" r="1.15" fill="${c.ink}"/><circle cx="16.1" cy="-22.4" r=".42" fill="#fde047"/><circle cx="18.3" cy="-22.4" r=".42" fill="#fde047"/><circle cx="13.2" cy="-19.5" r="1.2" fill="#fb7185" opacity=".75"/><circle cx="20.4" cy="-19.5" r="1.2" fill="#fb7185" opacity=".75"/>`
              : `<path d="M13.5,-22.2 Q14.9,-20.6 16.3,-22.2 M17.7,-22.2 Q19.1,-20.6 20.5,-22.2" fill="none" stroke="${c.amb}" stroke-width="1.4" stroke-linecap="round"/>`
          }
          <path d="M9,-28Q5.2,-28.4 4.6,-23.2Q4.2,-19 6.6,-17.4Q9.8,-19.4 10.8,-24.2Q11.4,-27.2 9,-28Z" fill="${c.shade}"/>
          ${crown}${hatHtml}${helmetHtml}
        </g>
      </g>
    `;
  } else if (isSit) {
    const showTongue = pose !== "lowBatt";
    bodyHtml = `
      <g class="sp-body ${c.cls}">
        <g class="sp-tail"><path d="M-11.2,-7.6L-16.4,-13.4" stroke="${c.peri}" stroke-width="1.5" stroke-linecap="round"/><circle cx="-17.1" cy="-14.3" r="2.1" fill="${c.amb}"/></g>
        <g transform="rotate(-24 2 -12)">
          <rect x="-13.6" y="-17.5" width="23.5" height="12.2" rx="6.1" fill="${c.lav}"/>
          <path d="M-13.1,-10.2Q-11.8,-5.3 -7.5,-5.3H4.6Q8.8,-5.3 9.9,-10.2Q4.5,-7.6 -1.5,-7.6Q-7.5,-7.6 -13.1,-10.2Z" fill="${c.peri}"/>
          <path d="M-5.2,-17.5H-.6V-7.6H-5.2Z" fill="${c.cream}"/>
          ${
            sweaterOn
              ? `<rect x="-10.2" y="-17.8" width="16.4" height="12.6" rx="3.2" fill="#be185d" stroke="#fbcfe8" stroke-width=".6"/><rect x="-10.2" y="-17.8" width="2" height="12.6" rx=".9" fill="#fef3c7"/><rect x="4.2" y="-17.8" width="2" height="12.6" rx=".9" fill="#fef3c7"/>${uprightText(-2, -10.2, labelShort, dir, sweaterFont, "#fef9c3")}`
              : ""
          }
          ${costumeMarkup(costume, { x: -13.6, y: -17.5, w: 23.5, h: 12.2 })}
        </g>
        <path d="${rr(5.4, -11.5, 3.8, 11, 1.6)}${rr(3.6, -2.6, 6.2, 2.6, 1.2)}" fill="${c.peri}"/>
        ${
          pose === "scratch"
            ? `<g class="sp-hind-scratch"><path d="${rr(-6.2, -13, 4.2, 9.2, 1.8)}${rr(-7.4, -5.4, 6.4, 2.8, 1.3)}" fill="${c.shade}"/></g>`
            : `<path d="${rr(-11.2, -7.6, 7.5, 7.4, 3.2)}${rr(-11.8, -2.8, 8.5, 2.8, 1.3)}" fill="${c.shade}"/>`
        }
        <g transform="${pose === "scratch" ? "translate(-1.8,0.8) rotate(-10 14 -22)" : "translate(-1.8,0.8)"}"><g class="sp-head">
          <path d="M10.4,-26.6Q9.2,-34.8 14.6,-34.4Q18.4,-33.8 17.6,-26.6Z" fill="${c.peri}"/>
          <rect x="6.4" y="-29.2" width="16.6" height="14.8" rx="7.3" fill="${c.lav}"/>
          <path d="M4.6,-21.4Q5,-14.4 11,-12.2L12,-14.3Q7.2,-16 7,-21.6Z${circ(8, -11.2, 1.9)}" fill="${c.amb}"/>
          <rect x="11.4" y="-26.4" width="10.6" height="8" rx="3.8" fill="${c.ink}"/>
          ${eyes}
          ${blush}
          ${showTongue ? `<path d="M17.6,-15.4q.2,3.3 1.9,3.2q1.7,-.2 1.2,-3.6Z" fill="${c.coral}" class="sp-tongue"/>` : ""}
          <path class="sp-ear" d="M9,-28Q5.2,-28.4 4.6,-23.2Q4.2,-19 6.6,-17.4Q9.8,-19.4 10.8,-24.2Q11.4,-27.2 9,-28Z" fill="${c.shade}"/>
          ${crown}${hatHtml}${helmetHtml}
        </g></g>
        ${
          pose === "lowBatt"
            ? `<g class="sp-low-batt" transform="translate(8,-40)"><rect x="0" y="0" width="13" height="6.5" rx="1.6" fill="#1e293b" stroke="#fbbf24" stroke-width="1.2"/><rect x="13" y="1.7" width="1.6" height="3" rx=".6" fill="#fbbf24"/><rect x="1.8" y="1.7" width="3.2" height="3" rx=".6" fill="#fbbf24"/></g>`
            : ""
        }
      </g>
    `;
  } else {
    const hindClass = pose === "legLift" ? "sp-hind-lift" : "sp-leg-a";
    bodyHtml = `
      <g class="sp-body ${c.cls}">
        <!-- Properly anchored 4 legs (each starting inside torso at y=-11.2 with its own attached paw) -->
        <g class="sp-leg-b"><path d="${rr(-6.8, -11.2, 3.6, 9.4, 1.6)}${rr(-7.4, -2.8, 5.6, 2.8, 1.3)}" fill="${c.shade}"/></g>
        <g class="sp-leg-a"><path d="${rr(8.2, -11.2, 3.6, 9.4, 1.6)}${rr(7.6, -2.8, 5.6, 2.8, 1.3)}" fill="${c.shade}"/></g>
        <g class="${hindClass}"><path d="${rr(-10.6, -11.2, 3.8, 8.8, 1.6)}" fill="${c.peri}"/><path d="${rr(-11.2, -2.8, 5.8, 2.8, 1.3)}" fill="${c.shade}"/></g>
        <g class="sp-leg-b"><path d="${rr(5.4, -11.2, 3.8, 8.8, 1.6)}" fill="${c.peri}"/><path d="${rr(4.8, -2.8, 5.8, 2.8, 1.3)}" fill="${c.shade}"/></g>
        <g class="sp-tail"><path d="M-12.6,-15.6L-14.3,-22.6" stroke="${c.peri}" stroke-width="1.5" stroke-linecap="round"/><circle cx="-14.6" cy="-24.2" r="2.1" fill="${c.amb}"/></g>
        <rect x="-14.2" y="-18.8" width="25.4" height="12.2" rx="6.1" fill="${c.lav}"/>
        <path d="M-13.7,-11.4Q-12.4,-6.6 -8.1,-6.6H5.1Q9.6,-6.6 10.9,-11.6Q5,-8.9 -1.5,-8.9Q-8,-8.9 -13.7,-11.4Z" fill="${c.peri}"/>
        <path d="M-5.6,-18.8H-.8V-8.9H-5.6Z" fill="${c.cream}"/>
        ${
          sweaterOn
            ? `<rect x="-11.2" y="-19.1" width="17.8" height="12.6" rx="3.4" fill="#be185d" stroke="#fbcfe8" stroke-width=".6"/><rect x="-11.2" y="-19.1" width="2.2" height="12.6" rx="1" fill="#fef3c7"/><rect x="4.4" y="-19.1" width="2.2" height="12.6" rx="1" fill="#fef3c7"/>${uprightText(-2.3, -11.5, labelShort, dir, sweaterFont, "#fef9c3")}`
            : ""
        }
        ${costumeMarkup(costume, { x: -14.2, y: -18.8, w: 25.4, h: 12.2 })}
        <g class="sp-head">
          <path d="M10.4,-26.6Q9.2,-34.8 14.6,-34.4Q18.4,-33.8 17.6,-26.6Z" fill="${c.peri}"/>
          <rect x="6.4" y="-29.2" width="16.6" height="14.8" rx="7.3" fill="${c.lav}"/>
          <path d="M4.6,-21.4Q5,-14.4 11,-12.2L12,-14.3Q7.2,-16 7,-21.6Z${circ(8, -11.2, 1.9)}" fill="${c.amb}"/>
          <rect x="11.4" y="-26.4" width="10.6" height="8" rx="3.8" fill="${c.ink}"/>
          ${eyes}
          ${blush}
          ${!isSpicy ? `<path d="M17.6,-15.4q.2,3.3 1.9,3.2q1.7,-.2 1.2,-3.6Z" fill="${c.coral}" class="sp-tongue"/>` : ""}
          <path class="sp-ear" d="M9,-28Q5.2,-28.4 4.6,-23.2Q4.2,-19 6.6,-17.4Q9.8,-19.4 10.8,-24.2Q11.4,-27.2 9,-28Z" fill="${c.shade}"/>
          ${crown}${hatHtml}${helmetHtml}
        </g>
      </g>
    `;
  }

  return `${shadowMarkup}${props}${bodyHtml}${fxHtml}`;
}

export function buildMessMarkup(kind: SpotMessKind): string {
  if (kind === "gold_gear") {
    return `<circle cx="14" cy="14" r="7.5" fill="#facc15" stroke="#b45309" stroke-width="1.6"/><circle cx="14" cy="14" r="3" fill="#fef9c3"/><path d="M14,3.5V6.5M14,21.5V24.5M3.5,14H6.5M21.5,14H24.5M6.6,6.6L8.8,8.8M19.2,19.2L21.4,21.4M21.4,6.6L19.2,8.8M8.8,19.2L6.6,21.4" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round"/>`;
  }
  if (kind === "spring") {
    return `<path d="M7,21 C11,17 17,20 20,16 C22,13 10,12 10,9 C10,6 19,8 21,5" fill="none" stroke="#94a3b8" stroke-width="2.4" stroke-linecap="round"/><circle cx="21" cy="5" r="1.8" fill="#cbd5e1"/>`;
  }
  if (kind === "coolant" || kind === "chayen_coolant") {
    const main = kind === "chayen_coolant" ? "#fb923c" : "#22d3ee";
    const hi = kind === "chayen_coolant" ? "#fde68a" : "#a5f3fc";
    return `<ellipse cx="14" cy="20" rx="11.5" ry="4.5" fill="${main}" opacity=".82"/><ellipse cx="11" cy="19" rx="5" ry="1.8" fill="${hi}" opacity=".75"/><circle cx="10" cy="14" r="2.2" fill="${hi}" class="sp-bubble"/><circle cx="18" cy="12" r="1.6" fill="${main}" class="sp-bubble" style="animation-delay:.6s"/>`;
  }
  // Classic hex nut + shiny bolt!
  return `<polygon points="9,12 14,9 19,12 19,18 14,21 9,18" fill="#cbd5e1" stroke="#64748b" stroke-width="1.4"/><circle cx="14" cy="15" r="2.6" fill="#475569"/><rect x="17" y="16" width="8" height="3.2" rx="1.2" fill="#f59e0b" transform="rotate(-24 21 17.6)"/><rect x="15" y="17.5" width="3.5" height="5" rx="1" fill="#d97706" transform="rotate(-24 16.5 20)"/>`;
}

export function buildScreenLickSvg(coat: SpotCoat): string {
  const c = coatPalette(coat);
  return `
    <!-- Big translucent glistening slobber streaks & slow-sliding droplets left across the glass -->
    <g class="sp-drool-fade">
      <path d="M122,235 Q108,142 124,42 Q146,16 172,42 Q188,146 168,235 Z" fill="rgba(186,230,253,0.44)" stroke="rgba(255,255,255,0.58)" stroke-width="2.5"/>
      <ellipse cx="136" cy="92" rx="7" ry="28" fill="rgba(255,255,255,0.52)"/>
      <ellipse cx="162" cy="144" rx="5.5" ry="18" fill="rgba(255,255,255,0.45)"/>
      <circle cx="152" cy="64" r="5" fill="rgba(255,255,255,0.6)"/>
    </g>
    <circle cx="130" cy="98" r="6" fill="rgba(186,230,253,0.8)" class="sp-drop-slide"/>
    <circle cx="164" cy="76" r="4.8" fill="rgba(224,242,254,0.85)" class="sp-drop-slide" style="animation-delay:.32s"/>
    <circle cx="146" cy="126" r="4" fill="rgba(186,230,253,0.72)" class="sp-drop-slide" style="animation-delay:.64s"/>

    <!-- Huge right-in-your-face close-up Spot snout pressed against the glass! -->
    <g class="sp-glass-enter ${c.cls}">
      <!-- Big floppy ears framing the screen -->
      <ellipse cx="52" cy="148" rx="30" ry="54" fill="${c.shade}" transform="rotate(-20 52 148)"/>
      <ellipse cx="240" cy="144" rx="28" ry="50" fill="${c.peri}" transform="rotate(18 240 144)"/>
      <!-- Giant round lavender puppy head filling ~70% of the viewport -->
      <rect x="56" y="84" width="180" height="162" rx="72" fill="${c.lav}" stroke="${c.peri}" stroke-width="3.5"/>
      <!-- Amber collar & gleaming tag peeking at bottom -->
      <path d="M78,232 Q146,258 214,232" fill="none" stroke="${c.amb}" stroke-width="14" stroke-linecap="round"/>
      <circle cx="146" cy="250" r="11" fill="${c.amb}"/>
      <!-- Big dark visor + giant joyful ^ ^ eyes -->
      <rect x="82" y="110" width="128" height="72" rx="32" fill="${c.ink}"/>
      <path d="M104,152 Q121,128 138,152 M154,152 Q171,128 188,152" fill="none" stroke="${c.eye}" stroke-width="7.5" stroke-linecap="round"/>
      <!-- Rosy happy cheeks -->
      <circle cx="94" cy="196" r="9.5" fill="#fb7185" opacity=".5"/>
      <circle cx="198" cy="196" r="9.5" fill="#fb7185" opacity=".5"/>
      <!-- Giant glossy coral tongue dragging way up across the screen! -->
      <path class="sp-glass-tongue" d="M118,202 Q110,122 146,98 Q182,122 174,202 Q146,222 118,202 Z" fill="${c.coral}" stroke="#f472b6" stroke-width="3"/>
      <path class="sp-glass-tongue" d="M146,118 L146,184" stroke="#fda4af" stroke-width="3" stroke-linecap="round" opacity=".65"/>
    </g>
  `;
}

/** Giant close-up Spot walking right up to the viewer, grabbing & happily munching a treat. */
export function buildScreenFeedSvg(
  coat: SpotCoat,
  opts: { phase: "approach" | "munch" | "exit"; hat?: string | null; costume?: string | null },
): string {
  const c = coatPalette(coat);
  const effectiveHat = opts.hat || (opts.costume === "costume_gown" ? "hat_grad" : null);
  const hatHtml = effectiveHat
    ? `<g transform="translate(146, 86) scale(9.2) translate(-14.7, 28.6)">${hatMarkup(effectiveHat)}</g>`
    : "";
  const helmetHtml =
    opts.costume === "costume_astronaut"
      ? `<g><ellipse cx="146" cy="158" rx="116" ry="104" fill="rgba(186,230,253,0.16)" stroke="#cbd5e1" stroke-width="5"/><path d="M68,108 Q98,74 136,68" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" opacity=".72"/></g>`
      : "";
  const stageClass =
    opts.phase === "approach"
      ? "sp-feed-walk-up"
      : opts.phase === "munch"
        ? "sp-feed-munch-head"
        : "sp-feed-exit";
  const eyesMarkup =
    opts.phase === "approach"
      ? `<circle cx="118" cy="146" r="15" fill="${c.eye}"/><circle cx="123" cy="140" r="5" fill="#fffbeb"/><circle cx="174" cy="146" r="15" fill="${c.eye}"/><circle cx="179" cy="140" r="5" fill="#fffbeb"/>`
      : `<path d="M100,152 Q119,124 138,152 M154,152 Q173,124 192,152" fill="none" stroke="${c.eye}" stroke-width="8" stroke-linecap="round"/>`;
  const mouthMarkup =
    opts.phase === "munch"
      ? `
        <path d="M116,196 Q146,184 176,196 L170,224 Q146,238 122,224 Z" fill="#4c1d95" opacity=".75"/>
        <ellipse cx="146" cy="214" rx="20" ry="12" fill="${c.coral}"/>
        <g class="sp-feed-jaw">
          <path d="M114,205 Q146,238 178,205 Q172,240 146,244 Q120,240 114,205 Z" fill="${c.lav}" stroke="${c.peri}" stroke-width="3"/>
          <path d="M134,206 Q146,216 158,206" fill="none" stroke="${c.shade}" stroke-width="4" stroke-linecap="round"/>
        </g>
      `
      : opts.phase === "exit"
        ? `<path d="M126,204 Q146,222 166,204" fill="none" stroke="${c.shade}" stroke-width="5.5" stroke-linecap="round"/><path d="M140,213 Q146,236 156,213 Z" fill="${c.coral}"/>`
        : `<ellipse cx="146" cy="208" rx="16" ry="11" fill="#4c1d95" opacity=".68"/><ellipse cx="146" cy="214" rx="11" ry="7" fill="${c.coral}" class="sp-tongue"/>`;

  return `
    <g class="${stageClass} ${c.cls}">
      <!-- Front paws reaching up playfully toward the glass / treat -->
      <g transform="translate(76, 232) rotate(-10)">
        <ellipse cx="0" cy="0" rx="26" ry="16" fill="${c.lav}" stroke="${c.peri}" stroke-width="3"/>
        <line x1="-8" y1="-2" x2="-8" y2="10" stroke="${c.shade}" stroke-width="3" stroke-linecap="round"/>
        <line x1="8" y1="-2" x2="8" y2="10" stroke="${c.shade}" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g transform="translate(216, 232) rotate(10)">
        <ellipse cx="0" cy="0" rx="26" ry="16" fill="${c.lav}" stroke="${c.peri}" stroke-width="3"/>
        <line x1="-8" y1="-2" x2="-8" y2="10" stroke="${c.shade}" stroke-width="3" stroke-linecap="round"/>
        <line x1="8" y1="-2" x2="8" y2="10" stroke="${c.shade}" stroke-width="3" stroke-linecap="round"/>
      </g>
      <!-- Big floppy ears -->
      <ellipse cx="52" cy="148" rx="30" ry="54" fill="${c.shade}" transform="rotate(-20 52 148)"/>
      <ellipse cx="240" cy="144" rx="28" ry="50" fill="${c.peri}" transform="rotate(18 240 144)"/>
      <!-- Giant round puppy head -->
      <rect x="56" y="84" width="180" height="162" rx="72" fill="${c.lav}" stroke="${c.peri}" stroke-width="3.5"/>
      <!-- Amber collar & tag -->
      <path d="M78,232 Q146,258 214,232" fill="none" stroke="${c.amb}" stroke-width="14" stroke-linecap="round"/>
      <circle cx="146" cy="250" r="11" fill="${c.amb}"/>
      <!-- Dark visor & expressive eyes -->
      <rect x="82" y="110" width="128" height="72" rx="32" fill="${c.ink}"/>
      ${eyesMarkup}
      <!-- Rosy happy cheeks -->
      <circle cx="94" cy="196" r="10.5" fill="#fb7185" opacity=".55"/>
      <circle cx="198" cy="196" r="10.5" fill="#fb7185" opacity=".55"/>
      ${mouthMarkup}
      ${hatHtml}
      ${helmetHtml}
    </g>
  `;
}

/** Cute monarch-violet butterfly SVG (28×28 viewBox) for Peanut's nose-landing & chase vignette. */
export function buildButterflyMarkup(): string {
  return `
    <g>
      <g class="sp-bf-l">
        <path d="M13.6,13.5 C8.5,5.5 1.8,6.8 3.2,13.2 C4.1,16.5 9.2,16.2 13.6,15 Z" fill="#fb923c" stroke="#9a3412" stroke-width="0.9"/>
        <path d="M13.6,15.2 C8.8,15.8 5.2,20.8 8.2,22.8 C10.6,24.2 13.4,20.2 13.6,16.6 Z" fill="#facc15" stroke="#9a3412" stroke-width="0.85"/>
        <circle cx="7.4" cy="11.2" r="1.4" fill="#fef9c3" opacity=".92"/>
        <circle cx="9.6" cy="19.3" r="1.0" fill="#fff" opacity=".85"/>
      </g>
      <g class="sp-bf-r">
        <path d="M14.4,13.5 C19.5,5.5 26.2,6.8 24.8,13.2 C23.9,16.5 18.8,16.2 14.4,15 Z" fill="#fb923c" stroke="#9a3412" stroke-width="0.9"/>
        <path d="M14.4,15.2 C19.2,15.8 22.8,20.8 19.8,22.8 C17.4,24.2 14.6,20.2 14.4,16.6 Z" fill="#facc15" stroke="#9a3412" stroke-width="0.85"/>
        <circle cx="20.6" cy="11.2" r="1.4" fill="#fef9c3" opacity=".92"/>
        <circle cx="18.4" cy="19.3" r="1.0" fill="#fff" opacity=".85"/>
      </g>
      <ellipse cx="14" cy="15.2" rx="1.25" ry="4.6" fill="#312e81"/>
      <circle cx="14" cy="10.4" r="1.5" fill="#1e1b4b"/>
      <path d="M13.2,9.2 Q11.4,6.2 10.2,6.6 M14.8,9.2 Q16.6,6.2 17.8,6.6" fill="none" stroke="#312e81" stroke-width="0.8" stroke-linecap="round"/>
    </g>
  `;
}
