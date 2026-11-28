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

export type NongTermPose = "wave" | "point" | "talk" | "wink";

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
};

/** The kit's viewBox: half-body, 5 wide to 7 tall. */
export const VIEWBOX = "0 40 400 560";

/**
 * Her small idle movements, from the kit: she breathes (the whole figure rises and falls) and
 * blinks now and then. Only transform moves; nothing moves under reduced motion, or while she
 * is off screen (`nt-away`).
 */
export const CSS = `
.nt-fig .nt-body{animation:nt-breathe 1.7s ease-in-out infinite alternate}
.nt-fig .nt-eyeLb,.nt-fig .nt-eyeRb{transform-box:fill-box;transform-origin:center;animation:nt-blink 4.2s linear infinite}
.nt-fig .nt-eyeRb{animation-delay:.04s}
.nt-fig.nt-away .nt-body,.nt-fig.nt-away .nt-eyeLb,.nt-fig.nt-away .nt-eyeRb{animation:none}
@keyframes nt-breathe{from{transform:translateY(0)}to{transform:translateY(7px)}}
@keyframes nt-blink{0%,93%,100%{transform:scaleY(1)}95.5%{transform:scaleY(.1)}}
.nt-fade{-webkit-mask-image:linear-gradient(#000 86%,transparent);mask-image:linear-gradient(#000 86%,transparent)}
@media (prefers-reduced-motion: reduce){.nt-fig .nt-body,.nt-fig .nt-eyeLb,.nt-fig .nt-eyeRb{animation:none}}
`;
