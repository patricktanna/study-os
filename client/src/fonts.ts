/**
 * The app's fonts ship with the app (owner 2026-12-02, decision 4(l)): nothing is fetched from
 * Google or any other site. Each is an SIL Open Font License font from its Fontsource package
 * (client/package.json; licences in public/licenses/fonts/). The default face is in the main CSS
 * (main.tsx); the others load only when chosen, and the font picker loads one weight of each to
 * draw its options. Each weight's CSS splits the font by script (unicode-range), so the browser
 * downloads only the Thai or Latin files a page actually draws.
 *
 * The imports are written out in full so the build can bundle them (server/test/fontsSelfHosted.test.ts
 * checks each choice in theme.ts FONTS has its five weights here, and one for the picker).
 */
import type { FontId } from "./theme.ts";

type Load = () => Promise<unknown>;
/** Every choice but the default, which is always loaded (main.tsx). */
export type OtherFont = Exclude<FontId, "plex-looped">;

/** Every weight the app uses (300 to 700), for each font that is not the default. */
export const FONT_FILES: Record<OtherFont, Load> = {
  sarabun: () => Promise.all([import("@fontsource/sarabun/300.css"), import("@fontsource/sarabun/400.css"), import("@fontsource/sarabun/500.css"), import("@fontsource/sarabun/600.css"), import("@fontsource/sarabun/700.css")]),
  "noto-looped": () => Promise.all([import("@fontsource/noto-sans-thai-looped/300.css"), import("@fontsource/noto-sans-thai-looped/400.css"), import("@fontsource/noto-sans-thai-looped/500.css"), import("@fontsource/noto-sans-thai-looped/600.css"), import("@fontsource/noto-sans-thai-looped/700.css")]),
  plex: () => Promise.all([import("@fontsource/ibm-plex-sans-thai/300.css"), import("@fontsource/ibm-plex-sans-thai/400.css"), import("@fontsource/ibm-plex-sans-thai/500.css"), import("@fontsource/ibm-plex-sans-thai/600.css"), import("@fontsource/ibm-plex-sans-thai/700.css")]),
  "noto-sans": () => Promise.all([import("@fontsource/noto-sans-thai/300.css"), import("@fontsource/noto-sans-thai/400.css"), import("@fontsource/noto-sans-thai/500.css"), import("@fontsource/noto-sans-thai/600.css"), import("@fontsource/noto-sans-thai/700.css")]),
  "noto-serif": () => Promise.all([import("@fontsource/noto-serif-thai/300.css"), import("@fontsource/noto-serif-thai/400.css"), import("@fontsource/noto-serif-thai/500.css"), import("@fontsource/noto-serif-thai/600.css"), import("@fontsource/noto-serif-thai/700.css")]),
  trirong: () => Promise.all([import("@fontsource/trirong/300.css"), import("@fontsource/trirong/400.css"), import("@fontsource/trirong/500.css"), import("@fontsource/trirong/600.css"), import("@fontsource/trirong/700.css")]),
  taviraj: () => Promise.all([import("@fontsource/taviraj/300.css"), import("@fontsource/taviraj/400.css"), import("@fontsource/taviraj/500.css"), import("@fontsource/taviraj/600.css"), import("@fontsource/taviraj/700.css")]),
};

/** The one weight (500) the font picker draws each option in. */
export const PREVIEW_FILES: Record<OtherFont, Load> = {
  sarabun: () => import("@fontsource/sarabun/500.css"),
  "noto-looped": () => import("@fontsource/noto-sans-thai-looped/500.css"),
  plex: () => import("@fontsource/ibm-plex-sans-thai/500.css"),
  "noto-sans": () => import("@fontsource/noto-sans-thai/500.css"),
  "noto-serif": () => import("@fontsource/noto-serif-thai/500.css"),
  trirong: () => import("@fontsource/trirong/500.css"),
  taviraj: () => import("@fontsource/taviraj/500.css"),
};
