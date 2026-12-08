/**
 * น้องเทอม (Nong Term), Termtrail's narrator: the owner's own character (kit in
 * docs/brand/nong-term/, with the rules every drawing of her keeps). On the front page she stands
 * beside some of the feature screenshots, presenting them (components/NongTerm.tsx).
 *
 * The poses are the kit's own SVG files, unchanged, in ./nongterm/. Here each is reduced to its
 * inner drawing: the kit's ids (made for animating her) become classes, since she appears more
 * than once on a page, and the phone screen's gradient takes an id the component gives it.
 * Loaded apart from the app: only the front page shows her.
 */
import wave from "./nongterm/character-03-wave.svg?raw";
import point from "./nongterm/character-04-pointing.svg?raw";
import talk from "./nongterm/character-02-talking.svg?raw";
import wink from "./nongterm/character-07-wink.svg?raw";
import excited from "./nongterm/character-06-excited.svg?raw";
import worried from "./nongterm/character-05-worried.svg?raw";
import determined from "./nongterm/character-08-determined.svg?raw";

export type NongTermPose = "wave" | "point" | "talk" | "wink" | "excited" | "worried" | "determined";
export type NongTermMotion = "idle" | "celebrate" | "encourage" | "determined" | "explain";

/** Stands in for the screen gradient's id in the markup; the component replaces it. */
export const SCREEN_ID = "__NT_SCREEN__";

function inner(svg: string): string {
  return svg
    .replace(/^[\s\S]*?<svg[^>]*>/, "") // the file's own <svg> wrapper and XML line
    .replace(/<\/svg>\s*$/, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<radialGradient id="n-glow"[\s\S]*?<\/radialGradient>/, "") // defined in the kit, never used
    .replace(/id="n-scr"/g, `id="${SCREEN_ID}"`)
    .replace(/url\(#n-scr\)/g, `url(#${SCREEN_ID})`)
    .replace(/\sid="n-([\w]+)"/g, ' class="nt-$1"')
    .replace(/\s+/g, " ")
    .trim();
}

export const POSES: Record<NongTermPose, string> = {
  wave: inner(wave),
  point: inner(point),
  talk: inner(talk),
  wink: inner(wink),
  excited: inner(excited),
  worried: inner(worried),
  determined: inner(determined),
};

/** The kit's viewBox: half-body, 5 wide to 7 tall. */
export const VIEWBOX = "0 40 400 560";

/**
 * Her small idle movements, from the kit: she breathes (the whole figure rises and falls) and
 * blinks now and then, plus expressive quiz motions (celebrate, encourage, explain). Only
 * transform and opacity move; nothing moves under reduced motion, or while she is off screen
 * (`nt-away`).
 */
export const CSS = `
.nt-fig .nt-body{animation:nt-breathe 1.7s ease-in-out infinite alternate}
.nt-fig .nt-eyeLb,.nt-fig .nt-eyeRb{transform-box:fill-box;transform-origin:center;animation:nt-blink 4.2s linear infinite}
.nt-fig .nt-eyeRb{animation-delay:.04s}
.nt-fig.nt-motion-celebrate .nt-body{animation:nt-cheer-bounce 1.25s cubic-bezier(.34,1.56,.64,1) infinite}
.nt-fig.nt-motion-celebrate .nt-arm{transform-origin:300px 400px;animation:nt-cheer-arm .95s ease-in-out infinite alternate}
.nt-fig.nt-motion-celebrate .nt-headbob{transform-origin:200px 300px;animation:nt-cheer-head 1.25s ease-in-out infinite alternate}
.nt-fig.nt-motion-encourage .nt-body{animation:nt-breathe 2.1s ease-in-out infinite alternate}
.nt-fig.nt-motion-encourage .nt-headbob{transform-origin:200px 300px;animation:nt-encourage-sway 2.4s ease-in-out infinite alternate}
.nt-fig.nt-motion-encourage .nt-sweat{transform-box:fill-box;transform-origin:center;animation:nt-sweat-bob 1.8s ease-in-out infinite alternate}
.nt-fig.nt-motion-determined .nt-body{animation:nt-game-bob 1.15s ease-in-out infinite alternate}
.nt-fig.nt-motion-determined .nt-arm{transform-origin:300px 400px;animation:nt-fist-pump .85s ease-in-out infinite alternate}
.nt-fig.nt-motion-determined .nt-headbob{transform-origin:200px 300px;animation:nt-game-nod 1.4s ease-in-out infinite alternate}
.nt-fig.nt-motion-determined .nt-tails{transform-origin:101px 161px;animation:nt-tails-flutter .9s ease-in-out infinite alternate}
.nt-fig.nt-motion-explain .nt-body{animation:nt-breathe 1.8s ease-in-out infinite alternate}
.nt-fig.nt-motion-explain .nt-headbob{transform-origin:200px 300px;animation:nt-explain-nod 1.6s ease-in-out infinite alternate}
.nt-fig.nt-motion-explain .nt-arm{transform-origin:300px 400px;animation:nt-explain-point 1.45s ease-in-out infinite alternate}
.nt-fig.nt-motion-explain .nt-mouth{transform-box:fill-box;transform-origin:center top;animation:nt-talk-mouth .72s ease-in-out infinite}
.nt-fig.nt-motion-explain .nt-tongue{transform-box:fill-box;transform-origin:center top;animation:nt-talk-tongue .72s ease-in-out infinite}
.nt-fig.nt-away .nt-body,.nt-fig.nt-away .nt-eyeLb,.nt-fig.nt-away .nt-eyeRb,.nt-fig.nt-away .nt-arm,.nt-fig.nt-away .nt-headbob,.nt-fig.nt-away .nt-mouth,.nt-fig.nt-away .nt-tongue,.nt-fig.nt-away .nt-sweat,.nt-fig.nt-away .nt-tails{animation:none}
@keyframes nt-breathe{from{transform:translateY(0)}to{transform:translateY(7px)}}
@keyframes nt-blink{0%,93%,100%{transform:scaleY(1)}95.5%{transform:scaleY(.1)}}
@keyframes nt-cheer-bounce{0%,100%{transform:translateY(0)}38%{transform:translateY(-11px)}70%{transform:translateY(3px)}}
@keyframes nt-cheer-arm{from{transform:rotate(-160deg)}to{transform:rotate(-146deg)}}
@keyframes nt-cheer-head{from{transform:rotate(-2.5deg)}to{transform:rotate(3deg)}}
@keyframes nt-encourage-sway{from{transform:rotate(-2.5deg)}to{transform:rotate(2.5deg)}}
@keyframes nt-sweat-bob{from{transform:translateY(0) scale(1)}to{transform:translateY(5px) scale(.94)}}
@keyframes nt-game-bob{from{transform:translateY(0)}to{transform:translateY(-5px)}}
@keyframes nt-fist-pump{from{transform:rotate(-142deg)}to{transform:rotate(-126deg)}}
@keyframes nt-game-nod{from{transform:rotate(-1.5deg)}to{transform:rotate(2.5deg)}}
@keyframes nt-tails-flutter{from{transform:rotate(-6deg)}to{transform:rotate(8deg)}}
@keyframes nt-explain-nod{0%{transform:rotate(-2.5deg)}50%{transform:rotate(2.8deg) translateY(2px)}100%{transform:rotate(-1.8deg)}}
@keyframes nt-explain-point{from{transform:rotate(-149deg)}to{transform:rotate(-139deg)}}
@keyframes nt-talk-mouth{0%,100%{transform:scaleY(.52)}25%{transform:scaleY(1.06)}52%{transform:scaleY(.66)}76%{transform:scaleY(1)}}
@keyframes nt-talk-tongue{0%,100%{opacity:.4;transform:scaleY(.65)}25%{opacity:1;transform:scaleY(1.05)}52%{opacity:.6;transform:scaleY(.75)}76%{opacity:1;transform:scaleY(1)}}
@keyframes nt-sparkle{0%,100%{opacity:.35;transform:scale(.75) rotate(0deg)}50%{opacity:1;transform:scale(1.15) rotate(14deg)}}
.nt-sparkle{animation:nt-sparkle 1.8s ease-in-out infinite}
.nt-sparkle-delay{animation:nt-sparkle 1.8s ease-in-out .55s infinite}
.nt-fade{-webkit-mask-image:linear-gradient(#000 86%,transparent);mask-image:linear-gradient(#000 86%,transparent)}
@media (prefers-reduced-motion: reduce){.nt-fig .nt-body,.nt-fig .nt-eyeLb,.nt-fig .nt-eyeRb,.nt-fig .nt-arm,.nt-fig .nt-headbob,.nt-fig .nt-mouth,.nt-fig .nt-tongue,.nt-fig .nt-sweat,.nt-fig .nt-tails,.nt-sparkle,.nt-sparkle-delay{animation:none}}
`;
