// Termtrail landing, first screen: "the city of tomorrow" around the mountain.
// drawScene(a) -> { sky, far, mid, near, top, css }  (pure: no DOM access, deterministic, every class/id/keyframe is fv-*).
// Layers, back to front: sky -> hazy ridge -> far -> summit ridge -> mid -> nearest ridge -> near -> trail -> top.
// Notes for the port:
//  - two of the page's ridge fills are repeated here (RIDGE1, RIDGE2) to hide things inside the mountain / under the trailhead knoll;
//  - the summit is taken to be at grid x 720 (as in the mountain grid); its flanks are read from a.ridgeY;
//  - one <clipPath> (a plain rectangle) hides the spare rocket inside its pad tower (by day a second plain rectangle clips the
//    still sky at the first screen's foot, H); no filters, no <text>, CSS keyframes only
//    (transform + opacity), and a prefers-reduced-motion block that freezes everything on a complete frame;
//  - within each layer the static art is emitted first and the animated bits after it, and animated paths are kept small
//    (per-building window twinkles and roof glints, capped per row; small star swirls): this keeps the compositor-layer
//    count and memory low;
//  - the moon is oversized and is placed from a.column: its disc never enters the column box grown by 14 px, nor the
//    corner buttons' box (x > W-120, y < 70); its glow is a user-space gradient kept under 0.08 opacity inside those zones.
//    Four layouts (see THE MOON): a full disc in the left gutter (cut by the left edge, larger and lit from the right,
//    where the gutter is narrow), a limb in the top-left corner (portrait tablets), a moonrise behind the skyline left of
//    the summit (phones), or the wide limb of a very large disc over the top edge (short phones);
//  - the rocket flies TO the moon in every layout and never noses down: on phones with the low moon it is a short lift and
//    a receding fly-away to the base on the top of the limb (heading clamped under 80 degrees); there is no trajectory line;
//  - the stars swirl: 2 (phone) to 3 small groups turn about their own centres, pivoted exactly like the turbine rotors
//    (fill-box + an invisible centring circle; every point and control point stays inside that circle); each group's box
//    is at most a quarter of the width (a third on phones);
//  - on the trail: น้องเทอม (the page's guide; ntGirl), her robot pup and the hover-bot (a levitating cairn of three cream
//    pebbles: coral cheeks, plain cream hands, lavender antenna stalk with an amber ball). The pup and the hover-bot are the
//    same two individuals as among the trail friends: keep both files to one spec.
// THE DAY (a.day truthy; when it is falsy the output is, character for character, the night scene above):
//  - "bright morning, walking to class": the same seeded city in daylight. Same skyline, needles, pad, glide-way, road and
//    vignette slots; only light, colour and behaviour change (every day branch is marked "by day" / D);
//  - the page paints drawScene.DAY (set after the function): the sky as the first screen's CSS background, and the ridges.
//    That sky is a deep royal blue everywhere (navy at the zenith), because the page's white text stands over it. The
//    scene adds the morning light where no text is: a band of pale blue, white and a line of gold along the horizon
//    below the column, two domes of light in the open sky beside the content, and an OVERSIZED SUN rising behind the
//    right-hand skyline (a pale, half-transparent gibbous daytime moon keeps the night moon's place, so the rocket still flies to it). The
//    palette is a cool, fresh morning: blue, white and lemon gold -- no violet, pink or orange (they read as dusk).
//    Nothing brighter than a faint ghost of a cloud is drawn inside the text zones (the column grown by 14 px; the
//    corner buttons' box): see `ghost`, `GL`, `room`, and the "by day" clamps in the city and rocket code;
//  - the sun: beside the content a full disc with a wheel of rays; on portrait tablets a high disc with a still crown;
//    on phones a sunrise -- the disc half risen behind the skyline, its whole crown just under the column's zone;
//  - kites on curling tails fly from behind the skyline (two; one on phones, beside the summit; on portrait tablets one in the
//    gutter right of the phone mockup where it is 40 px wide, none at 768), their lines always coming up from the city; a strip of green
//    lawn runs along the nearest ridge (bare where the trail crosses it). The ridge under it and the road stay dark:
//    the seam to the page below is the night's;
//  - a.ridgeFills (the page's three ridge fills as drawn) replaces RIDGE1 / RIDGE2 when given;
//  - day motion: the sun's ray wheel turns where it fits in a third of the width (elsewhere the crown stands still),
//    a curl of light turns on the sun's face, clouds drift (alternating, a few dozen px), a loose flock of four gulls
//    crosses right of the mockup (each beating its own wings; not on phones or portrait tablets), the kites sway about
//    the hands that hold their lines, a gust of breeze with petals drifts and fades where a star whorl is at night, students walk to class, the campus bell swings. The night's twinkles, beacons, headlight beams and
//    needle glows are off;
//  - the ground says "classes are during the day": the hub is the campus hall (doors open, a cairn on its sign, a
//    clock at eight, a bell), students walk in, the wheelchair user rolls to class behind the book-bot, the rocket
//    builders have a robot teaching at a board (the trail up the peak; on phones, where there is no hall, the clock
//    hangs on it); on phones the pointing student walks to class with her bot; the bus is a campus shuttle with heads
//    at its windows;
//  - the rocket by day: see ROCKET TO THE MOON. It is bright against the day sky, so where it would cross a text zone
//    it is built up to a third smaller and flies a slightly different line to the same moon base. Where even that
//    does not clear the zone (the pad stands under, or within a rocket's width of, the column's edge: portrait tablets
//    with the moon in the top corner, and windows whose side gutter is narrower than about 150 px) it is as small as
//    that and takes the line that spends the least time in the zone: it still crosses the column's margin for a moment
//    at lift-off, far less than the night's rocket does there.
// น้องเทอม (Nong Term), the owner's character (docs/brand/nong-term/), walking the trail: ntGirl({ slope }) draws her in the
// old trail girl's local system (feet at y = 0, about 53.4 tall), with the same four animated hooks (fv-legA, fv-legB,
// fv-step, fv-sway). Drawn for the page from her kit by the design round of 2026-11-27.
const ntGirl = (() => {
// Nong Term (น้องเทอม) walking the trail: a drop-in replacement for the scene's `girl` string.
// girl({ slope }) -> SVG markup in the girl's local system: feet at y = 0, x to the right, painted top (hair rim) at
// y = -53.4 at rest, placed by the scene with translate(h.x, h.y - lift) scale(k).
// Animated elements (4, as the old girl): .fv-legA (far leg) and .fv-legB (near leg), each a <g> of leg + shoe;
// .fv-step (everything above the legs bobs); .fv-sway (her far, image-right arm swings with the stride).
// Colours are the kit's (nong-term/CHARACTER.md section 2) except the skirt, the shoes and the hair/skirt rim, which the
// kit does not define. Flat fills only: no gradients, no filters, no ids.
const f = (n) => String(Math.round(n * 100) / 100);

const C = {
  hair: "#2B1B3D", skin: "#FFD9C0", neck: "#F2C0A4", hand: "#E8B294", cheek: "#FF8FA6", mouth: "#7A2038",
  shirt: "#FAFAFF", line: "#CFCAE6", tie: "#1E2A78", gold: "#FFC940", phone: "#7C5CFF", screen: "#8F74FF", screenLo: "#4A2FC0",
  skirt: "#1B1E4B", pleat: "#3a3f80", shoe: "#2B1B3D", shoeFar: "#3d2f55", rim: "#9d95e0",
};

// The head is the kit's own geometry (character-01-neutral.svg, viewBox 400 x 560) turned three-quarters toward the
// image right, which is where she walks: the face, eyes, cheeks, smile, bangs and clip sit about 30 kit units right of
// the kit's centre line, the far (image-right) eye and cheek are foreshortened, and the bob's back mass widens on the
// image left (the side of her head we now see) while only a sliver of hair shows past her far cheek.
// Kit (200, 310) lands on local (0.8, -36.6); the rimmed hair top is at about -53.4.
const HS = 0.069, HX = 0.8 - 200 * HS, HY = -36.6 - 310 * HS;
const head = () =>
  `<g transform="translate(${f(HX)} ${f(HY)}) scale(${HS})">` +
  // neck (kit's neck shade), under the chin, which has moved right with the turn
  `<path d="M205 290h32v52h-32Z" fill="${C.neck}"/>` +
  // the bob's back mass: wide on the near (image-left) side, a sliver on the far side; a light rim keeps the
  // silhouette on the night mountain
  `<path d="M80 232C68 122 136 72 198 72C260 72 324 122 312 232L318 300C302 318 274 314 266 300L266 246L140 246L140 300C128 318 94 322 74 302Z" fill="${C.hair}" stroke="${C.rim}" stroke-width="9" stroke-linejoin="round"/>` +
  // face, turned to the image right
  `<ellipse cx="216" cy="207" rx="93" ry="103" fill="${C.skin}"/>` +
  // cheeks (kit: #FF8FA6 at 55 %); the far one foreshortened
  `<ellipse cx="186" cy="252" rx="22" ry="12" fill="${C.cheek}" opacity=".55"/><ellipse cx="285" cy="252" rx="13" ry="11" fill="${C.cheek}" opacity=".55"/>` +
  // big round dark eyes (near one full, far one narrower), each with the kit's two highlights (big top-right, small bottom-left)
  `<ellipse cx="210" cy="214" rx="17" ry="22" fill="${C.hair}"/><ellipse cx="280" cy="214" rx="14" ry="21" fill="${C.hair}"/>` +
  `<path d="M216 204a6.5 6.5 0 1 0 .1 0ZM285 204a6 6 0 1 0 .1 0ZM205 224a3.2 3.2 0 1 0 .1 0ZM276 224a3 3 0 1 0 .1 0Z" fill="#fff"/>` +
  // closed smile, between the eyes and a little toward the far side
  `<path d="M236 261Q251 275 266 261" fill="none" stroke="${C.mouth}" stroke-width="9" stroke-linecap="round"/>` +
  // spiky bangs (the kit's four points, the inner two a little deeper), turned with the face; the near side sweeps wider
  `<path d="M96 178C94 110 146 80 210 80C268 80 316 112 312 178C300 163 290 152 282 140C276 160 266 170 254 178C252 156 246 144 238 134C226 156 206 168 184 178C189 162 190 150 189 140C172 156 140 170 96 178Z" fill="${C.hair}"/>` +
  // the gold clip, always on the image's right (kit rule 1), enlarged so it survives at 40 px
  `<rect x="250" y="104" width="50" height="17" rx="8.5" fill="${C.gold}" transform="rotate(-24 275 112.5)"/>` +
  `</g>`;

// torso: white student shirt with a pointed collar, navy tie with ONE diagonal gold stripe. With the turn, the collar
// and tie sit about 1.9 units right of the shirt's centre and the far collar wing is the narrower one.
const torso = () =>
  `<path d="M-5.2,-35.9C-6.6,-35.5 -7.1,-34 -7.1,-31.6L-6.6,-24.4H6.9L7.3,-31.6C7.3,-34 6.9,-35.5 5.6,-35.9Z" fill="${C.shirt}" stroke="${C.line}" stroke-width=".6" stroke-linejoin="round"/>` +
  `<path d="M-1.2,-36.1L2.2,-33.3L.1,-31.5L-2.8,-35.3ZM5,-36.1L2.2,-33.3L3.8,-31.8L6,-35.2Z" fill="#fff" stroke="${C.line}" stroke-width=".45" stroke-linejoin="round"/>` +
  `<path d="M1.3,-33.5H3.1L3.5,-32.2H.9Z" fill="${C.tie}"/>` +
  `<path d="M.95,-32.3H3.45L4.3,-27.4L2.2,-25.6L.1,-27.4Z" fill="${C.tie}"/>` +
  `<path d="M.48,-29.6L3.95,-30.85L4.1,-29.75L.32,-28.45Z" fill="${C.gold}"/>`;

// knee-length dark navy A-line uniform skirt with two pleat lines, rimmed so it reads on both mountains
const skirt = () =>
  `<path d="M-5.6,-25.6H6.2L8.6,-13.2Q.3,-11.4 -8,-13.2Z" fill="${C.skirt}" stroke="${C.rim}" stroke-width=".5" stroke-linejoin="round"/>` +
  `<path d="M-1.1,-24.6L-2.1,-12.6M2.9,-24.6L4.1,-12.6" fill="none" stroke="${C.pleat}" stroke-width=".5" stroke-linecap="round"/>`;

// image-left (near) arm: bent, the hand holds the purple phone up in front of her (checking her route on the app; kit rule 3)
const phoneArm = () =>
  `<path d="M-6.4,-34.4L-7.9,-29.6L-4.9,-27.6" fill="none" stroke="${C.line}" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="M-6.4,-34.4L-7.9,-29.6L-4.9,-27.6" fill="none" stroke="${C.shirt}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<g transform="rotate(-16 -3.7 -30.4)"><rect x="-5.6" y="-33.5" width="3.8" height="6.2" rx=".8" fill="${C.phone}"/><rect x="-5" y="-32.9" width="2.6" height="5" rx=".4" fill="${C.screenLo}"/><path d="M-5,-32.5Q-5,-32.9 -4.6,-32.9H-2.8Q-2.4,-32.9 -2.4,-32.5V-30.9H-5Z" fill="${C.screen}"/></g>` +
  `<circle cx="-4.4" cy="-27.6" r="1.2" fill="${C.skin}" stroke="${C.hand}" stroke-width=".3"/>`;

// image-right (far) arm: drawn behind the shirt and skirt, hangs long and swings against the near leg (it takes over
// the ponytail's fv-sway class; the scene's pivot is the top-right corner of its box, beside the shoulder)
const freeArm = () =>
  `<g class="fv-sway" style="animation-duration:1.6s"><path d="M7.4,-34.4L8.2,-24.6" fill="none" stroke="${C.line}" stroke-width="3.3" stroke-linecap="round"/><path d="M7.4,-34.4L8.2,-24.6" fill="none" stroke="${C.shirt}" stroke-width="2.3" stroke-linecap="round"/><circle cx="8.3" cy="-23.4" r="1.15" fill="${C.skin}" stroke="${C.hand}" stroke-width=".3"/></g>`;

// a leg: skin from the hip (hidden under the skirt) to a dark school shoe pointing up the trail (to the right).
// The shoe's box is centred on the leg, so the fill-box pivot (50% 0%) is the hip.
const leg = (x, rot, cls, skin, shoe) =>
  `<g class="${cls}" transform="rotate(${rot} ${f(x)} -21.4)"><path d="M${f(x)},-21.4V-2" fill="none" stroke="${skin}" stroke-width="2.3" stroke-linecap="round"/>` +
  `<path d="M${f(x - 0.8)},-1.1H${f(x + 1.9)}" fill="none" stroke="${shoe}" stroke-width="2.2" stroke-linecap="round"/>` +
  // an invisible point that centres the group's box on the leg (pivot = hip), as the scene does for its rotors
  `<path d="M${f(x - 1.9)},-1.1h.01" fill="none" stroke="none"/></g>`;

function girl({ slope } = {}) {
  // the legs stand on the trail: a static skew by the trail's slope lifts the leading (image-right) foot and lowers the
  // trailing one, so both feet keep the same `lift` above the sloping path (the vertical, passing leg is unchanged)
  const sk = Math.max(-25, Math.min(25, Number(slope) || 0));
  // far leg (fv-legA, drawn first, image-right hip, neck-shade skin and a lighter shoe) and near leg (fv-legB)
  return `<g transform="skewY(${f(sk)})">` +
    leg(0.9, 15, "fv-legA", C.neck, C.shoeFar) + leg(-0.3, -15, "fv-legB", C.skin, C.shoe) + `</g>` +
    `<g class="fv-step"><g transform="rotate(4 0 -21.4)">` + freeArm() + skirt() + torso() + phoneArm() + head() + `</g></g>`;
}
  return girl;
})();

export function drawScene(a) {
  const W = a.W, H = a.H, P = !!a.phone, s = a.s;
  const D = !!a.day;                                       // the daytime city: the same layout, in daylight
  const f = (n) => String(Math.round(n * 10) / 10);
  const kx = a.place(721, 0).x - a.place(720, 0).x;
  const gxOf = (px) => 720 + (px - a.peak.x) / kx;
  const pxOf = (gx) => a.place(gx, 0).x;
  const yOf = (gy) => a.place(0, gy).y;
  const rY = (i, px) => yOf(a.ridgeY(i, gxOf(px)));
  const rYlow = (i, x0, x1) => { let m = -1e9; for (let k = 0; k <= 4; k++) m = Math.max(m, rY(i, x0 + (x1 - x0) * k / 4)); return m; };
  const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // palette
  const AMB = "#fbbf24", LAV = "#c4bbff", PERI = "#a5a0f0", SHADE = "#7d76d6", INK = "#1c1b33", CY = "#a5f3fc", CY2 = "#67e8f9", CORAL = "#f9a8d4", CREAM = "#ede9fe", WARM = "#fde68a";
  const lav = (o) => `rgba(196,187,255,${o})`;
  // NOTE for the port: the page's own ridge fills, needed to hide things "inside" the mountain / foothill.
  // (the page passes them in a.ridgeFills, because they differ by day)
  const RF = a.ridgeFills || [], RIDGE1 = RF[1] || "#3a3577", RIDGE2 = RF[2] || "#24243e";
  // daylight palette (only used when a.day): window glass, sunlit edges, foliage, the lit face of the mountain
  const GLASS = "#5468d8", GLASS2 = "#3a4cc2", SUNLIT = "#fff0d2", FOL = D ? "#5fcf9c" : "#6a63c2", LITFACE = "#5a69cc";
  // the page's daytime sky (drawScene.DAY.sky, top to bottom) as [share of the height, r, g, b]: keep the two in step
  const SKY = [[0, 12, 30, 128], [0.4, 22, 60, 184], [0.7, 18, 68, 188], [1, 16, 72, 186]];
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  // the most opaque a white shape may be at height y for the sky behind it to stay deep enough for the page's white text
  const ghost = (y, lim) => {
    const t = clamp(y / H, 0, 1); let k = 1; while (k < SKY.length - 1 && SKY[k][0] < t) k++;
    const p = SKY[k - 1], q = SKY[k], u = (t - p[0]) / (q[0] - p[0]), c = [1, 2, 3].map((i) => p[i] + (q[i] - p[i]) * u);
    let lo = 0, hi = 0.5;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, L = 0.2126 * lin(c[0] + (255 - c[0]) * m) + 0.7152 * lin(c[1] + (255 - c[1]) * m) + 0.0722 * lin(c[2] + (255 - c[2]) * m); if (L < lim) lo = m; else hi = m; }
    return Math.round(lo * 1000) / 1000;
  };

  // ---------- page geometry ----------
  const col = a.column, mock = a.mock, colB = col.y + col.h;
  const bandL = pxOf(a.trailBand[0]), bandR = pxOf(a.trailBand[1]);
  const Lz = P ? 24 : col.x;                                         // free sky: 0..Lz
  const RzX = P ? W - 24 : (mock ? mock.x + mock.w : col.x + col.w); // free sky: RzX..W
  const Rw = W - RzX;
  const freeTop = H * 0.34;
  const tight = P || Lz < 110 || Rw < 110;                           // no usable sky beside the content: keep the city under it
  const capY = Math.max(colB, mock ? mock.y + mock.h : 0) + 8;
  const ceilAt = (x) => {
    if (tight) return capY;
    if (x > col.x - 14 && x < col.x + col.w + 14) return colB + 12;
    if (mock && x >= col.x + col.w + 14 && x < mock.x + mock.w + 14) return Math.max(colB, mock.y + mock.h) + 12;
    return freeTop;
  };
  const uM = s * (P ? 1.5 : 1.64);                         // px per detail unit, city
  const uN = P ? s * 1.9 : Math.max(Math.min(s * 2.45, kx * 1.25), Math.min(1.25, kx * 1.25)); // px per local unit, foreground figures (floor: people stay >= 60 px on laptops)
  const kc = uN * 0.8;                                     // boulevard cars
  const kp = uM * 1.25;                                    // glide-way pods
  // the moon rocket and its pad: big -- but where it must climb a narrow gutter beside the column, its body has to fit in it
  const kr = tight ? clamp(kp * 1.7, 1.5, Math.max(1.5, (Lz - 2) / 14.4)) : Math.max(kp * 1.7, 1.5);
  const yG = yOf(205);
  const yT = yOf(136);                                     // glide-way rail height
  const gTop = tight ? capY : freeTop;

  const css = [];
  let sky = "", far = "", mid = "", near = "", top = "";
  let sun = null, sky0 = 0;                                          // (by day) the sun's disc {x, y, r}, or null where there is no room for it
  // Paint order inside each layer: the big static art first, the animated bits after it. A browser gives every
  // animated element its own compositor layer and must start a new one for whatever static art is painted above it,
  // so interleaving the two multiplies full-size layers (and, on big / high-density screens, drops paint).
  // mid = city (static) -> back-row twinkle -> needles + front row (static) -> front-row twinkle -> masts, rail (static)
  //       -> glide pods -> tunnel cover, gantry, pad tower (small static) -> rotors, beads, the rocket.
  let skyA = "", farA = "", midA0 = "", midS1 = "", midA1 = "", midS2 = "", midA2 = "", midS3 = "", midA3 = "", nearRoad = "", nearCars = "";

  // ====================================================================
  // THE MOON: oversized -- and never behind the page's text
  // ====================================================================
  // No-moon zones: the content column grown by 14 px on every side, and the corner buttons (x > W-120, y < 70).
  // The disc may be cut by the screen's edges, or rise from behind the skyline. Four layouts:
  //  gutter: there is free sky left of the column -> a full disc in it. Where the gutter is too narrow for the whole
  //          disc the left edge cuts it: the disc is then larger (a tall limb) and lit from the right, so that its
  //          bright side is the one on screen;
  //  corner: portrait tablets (a tall sky above the content) -> the lower limb of a huge disc hangs from the top-left corner;
  //  low:    phones -> a giant moon rising behind the skyline left of the summit, its top edge below the column;
  //  cap:    short phones (no sky is left below the column) -> the wide limb of a very large disc over the top edge.
  const zL = col.x - 14, zT = col.y - 14, zR = col.x + col.w + 14, zB = colB + 14;
  // launch pad: half-width of its deck in rocket units (the gantry needs the extra room); rk0y: where the rocket stands (its centre)
  const padW = tight ? 13 : 16;
  const padX = tight ? Math.max(bandL * 0.25, (padW + 3) * kr + 1) : Lz * 0.8;
  const rk0y = Math.min(rY(1, padX) + 4 - 26 * kr, yT - 16 * kp) - 18 * kr;
  const rCorner = clamp(W * 0.22, 120, 200);
  let moon;
  if (!tight) {
    const rFull = Math.min(Lz * 0.47, H * 0.2, W * 0.125), rMin = Math.min(Math.max(90, W * 0.11), H * 0.2);
    if (rFull < rMin && zT >= rCorner * 0.9) moon = { kind: "corner" };
    else {
      let r = Math.max(rFull, rMin);
      const cut = clamp(1 - (zL - 20 - r) / r, 0, 1); r += cut * cut * Math.max(0, Math.min(H * 0.2, 150, (zL - 20) / 0.72) - r);
      const x = Math.min(zL - 20 - r, Lz * 0.46);
      moon = { kind: "gutter", r, x, y: Math.max(H * 0.29, r * 0.9), bx: Math.max(0.4, ((x + r) * 0.45 - x) / r), by: 0.46, rot: 0, flip: x < r * 0.45 };
    }
  } else if (!P && zT >= 96) moon = { kind: "corner" };
  else {
    const r = clamp(W * 0.25, 80, 120), x = Math.max(bandL * 0.72, r * 0.3);
    // (low only if the rocket need not come down to reach it: the top of the disc is at most a few px below where it stands)
    if (rY(1, x) - (zB + 3) >= 48 && zB + 3 + r * 0.08 - rk0y <= 18) moon = { kind: "low", r, x, y: zB + 3 + r, bx: 0.3, by: -0.92, rot: -25 };
    else {
      const d = zT - 3, r2 = clamp(W * 0.72, 200, 320), hc = Math.sqrt(Math.max(0, 2 * r2 * d - d * d)), by = 1 - 0.62 * d / r2;   // d: how deep the limb hangs into the screen
      moon = { kind: "cap", r: r2, x: Math.min(W * 0.35, W - 130 - hc), y: d - r2, bx: -Math.sqrt(Math.max(0, 0.937 - by * by)), by, rot: 0 };
    }
  }
  if (moon.kind === "corner") moon = { kind: "corner", r: rCorner, x: rCorner * 0.36, y: Math.min(zT - 4 - rCorner, rCorner * 0.55), bx: 0.05, by: 0.72, rot: 35 };
  const moonBase = { x: moon.x + moon.bx * moon.r, y: moon.y + moon.by * moon.r };   // the moon base: where the rocket is bound
  const circ = (cx, cy, r) => `M${f(cx - r)},${f(cy)}a${f(r)},${f(r)} 0 1 0 ${f(2 * r)},0a${f(r)},${f(r)} 0 1 0 ${f(-2 * r)},0`;

  // ---------- shared symbols ----------
  // (by day the hover-cars cast a soft shadow instead of an underglow, and their headlight beams are off)
  const under = D ? `fill="#0b0b18" fill-opacity=".34"` : `fill="url(#fv-gc)"`;
  const defs = `<defs>
<radialGradient id="fv-ga"><stop offset="0" stop-color="${AMB}" stop-opacity=".6"/><stop offset="1" stop-color="${AMB}" stop-opacity="0"/></radialGradient>
<radialGradient id="fv-gc"><stop offset="0" stop-color="${CY}" stop-opacity=".55"/><stop offset="1" stop-color="${CY}" stop-opacity="0"/></radialGradient>
<radialGradient id="fv-gh"><stop offset="0" stop-color="${CY2}" stop-opacity=".62"/><stop offset="1" stop-color="${CY2}" stop-opacity="0"/></radialGradient>
<linearGradient id="fv-pb" x1=".3" y1="0" x2=".62" y2="1"><stop offset=".1" stop-color="#fff"/><stop offset=".5" stop-color="#f8f6ff"/><stop offset="1" stop-color="${LAV}"/></linearGradient>
${D ? "" : `<radialGradient id="fv-gd"><stop offset="0" stop-color="${AMB}" stop-opacity=".2"/><stop offset="1" stop-color="${CORAL}" stop-opacity="0"/></radialGradient>`}
<linearGradient id="fv-ex" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${WARM}" stop-opacity=".75"/><stop offset=".4" stop-color="${AMB}" stop-opacity=".32"/><stop offset="1" stop-color="${AMB}" stop-opacity="0"/></linearGradient>
${D ? "" : `<linearGradient id="fv-beam"><stop offset="0" stop-color="${WARM}" stop-opacity=".4"/><stop offset="1" stop-color="${WARM}" stop-opacity="0"/></linearGradient>`}
<linearGradient id="fv-tb" gradientUnits="userSpaceOnUse" x1="0" y1="${f(gTop)}" x2="0" y2="${f(yG)}"><stop offset="0" stop-color="${D ? "#f3f0ff" : "#7a73cf"}"/><stop offset="1" stop-color="${D ? "#a9a3f0" : "#3c387f"}"/></linearGradient>
<linearGradient id="fv-tf" gradientUnits="userSpaceOnUse" x1="0" y1="${f(gTop + (yG - gTop) * 0.35)}" x2="0" y2="${f(yG)}"><stop offset="0" stop-color="${D ? "#d9d4ff" : "#57519f"}"/><stop offset="1" stop-color="${D ? "#817bde" : "#28255a"}"/></linearGradient>
<linearGradient id="fv-ns" gradientUnits="userSpaceOnUse" x1="0" y1="${f(gTop)}" x2="0" y2="${f(yG)}"><stop offset="0" stop-color="${D ? "#ffffff" : "#cfc8ff"}"/><stop offset="1" stop-color="${D ? "#b3acf2" : "#655fba"}"/></linearGradient>
${P ? "" : `<linearGradient id="fv-hb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${D ? "#f6f2ff" : "#4a4599"}"/><stop offset="1" stop-color="${D ? "#c3bdf6" : "#262358"}"/></linearGradient>`}
<linearGradient id="fv-mn" ${moon.kind === "cap" ? `x1=".22" y1="1" x2=".8" y2=".84"` : `x1="${moon.flip ? ".88" : ".12"}" y1=".08" x2="${moon.flip ? ".1" : ".9"}" y2=".94"`}><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#f1edff"/><stop offset="1" stop-color="#cbc3f8"/></linearGradient>
<g id="fv-bot"><rect x="-12" y="-19" width="24" height="16" rx="7.5" fill="${PERI}"/><path d="M-11.6,-10Q-10,-3 0,-3Q10,-3 11.6,-10Q6,-5.6 0,-5.6Q-6,-5.6 -11.6,-10Z" fill="${SHADE}"/><rect x="-10" y="-35" width="22" height="16.6" rx="7.6" fill="${LAV}"/><rect x="-7" y="-32.2" width="16" height="10.6" rx="5.2" fill="${INK}"/><path d="M-2.65,-40.25h5.3a2.55,2.55 0 0 1 0,5.1h-5.3a2.55,2.55 0 0 1 0,-5.1ZM0,-41L1.5,-46.5" fill="${PERI}" stroke="${PERI}" stroke-width="1.5" stroke-linecap="round"/><circle cx="1.7" cy="-48.2" r="2.2" fill="${AMB}"/></g>
<g id="fv-car0"><ellipse cx="0" cy="2" rx="26" ry="3.2" ${under}/><path d="M30,-4.6Q30.4,-7.4 26.6,-8.4L15.6,-11.2Q8.6,-19.6 -2.6,-20.2Q-14.4,-20.4 -20.6,-14.2L-27.2,-13Q-29.8,-12.4 -29.8,-9.6V-5.2Q-29.8,-2.2 -26.4,-1.8Q0,-.6 25,-1.6Q29.6,-2 30,-4.6Z"/><path d="M14.2,-11.6Q8,-18.4 -2.4,-18.8Q-12.6,-18.9 -18.4,-13.6Z" fill="${INK}" fill-opacity=".88"/><path d="M10.6,-13.4Q6.4,-17 1.4,-17.8" fill="none" stroke="${CY}" stroke-opacity=".75" stroke-width="1"/><path d="M23.6,-7.2L28.8,-5.8" stroke="${WARM}" stroke-width="2.2" stroke-linecap="round"/><path d="M-29.6,-11.6V-7.4" stroke="${CORAL}" stroke-width="2.2" stroke-linecap="round"/></g>
<g id="fv-car">${D ? "" : `<path d="M28,-6.4L66,-12.4V1.6Z" fill="url(#fv-beam)"/>`}<use href="#fv-car0"/></g>
<g id="fv-bus"><ellipse cx="0" cy="2" rx="34" ry="3.4" ${under}/>${D ? "" : `<path d="M39,-9L74,-14V2Z" fill="url(#fv-beam)"/>`}<path d="M-36,-1.5Q-40,-1.5 -40,-6V-18Q-40,-25 -32,-25H22Q34,-25 38.5,-13Q40.5,-7 38,-3.5Q37,-1.5 33,-1.5Z"/><path d="M-33,-16.5H21" fill="none" stroke="${D ? GLASS2 : AMB}" stroke-opacity=".9" stroke-width="7" stroke-dasharray="8.4 3"/><path d="M23.6,-23.2Q31.8,-23 36,-13.4H28.6Z" fill="${INK}" fill-opacity=".85"/>${D ? `<path d="M-28.8,-15.4h.01M-17.4,-15.4h.01M5.4,-15.4h.01M16.8,-15.4h.01" fill="none" stroke="${WARM}" stroke-width="3.6" stroke-linecap="round"/><path d="M-39,-8.4H37" stroke="${AMB}" stroke-width="2.6"/>` : ""}<circle cx="38" cy="-8" r="2" fill="${WARM}"/><path d="M-40,-13V-8" stroke="${CORAL}" stroke-width="2.2" stroke-linecap="round"/></g>
${tight ? "" : `<g id="fv-fly"><ellipse cx="0" cy="5" rx="13" ry="3.6" fill="url(#fv-gc)"/><path d="M-17,-2Q-18,-9 -9,-10Q0,-15 9,-11Q17,-9 18,-4Q18,0 12,0H-12Q-17,0 -17,-2Z"/><path d="M-6,-9.6Q1,-13 8,-10Q12,-8.6 13.6,-6H-6Z" fill="${INK}" fill-opacity=".88"/><path d="M-12,1.8h8M4,1.8h8" stroke="${CY}" stroke-width="2" stroke-linecap="round"/><circle cx="17.2" cy="-4.6" r="1.6" fill="${WARM}"/></g>`}
<g id="fv-pod"><path d="M-12.8,-12H7.6Q15.6,-12 18.6,-6.75Q15.6,-1.5 7.6,-1.5H-12.8A5.25,5.25 0 0 1 -12.8,-12Z"/><path d="M-12.4,-7.2H5.2" fill="none" stroke="${D ? GLASS2 : AMB}" stroke-width="3.6" stroke-dasharray="4.4 2.2"/><path d="M8.8,-9.4Q13.6,-9.4 15.8,-6.75Q13.6,-4.1 8.8,-4.1Z" fill="${INK}" fill-opacity=".85"/><path d="M-9,-1.5v1.6M9,-1.5v1.6" stroke="${LAV}" stroke-width="2.4"/><circle cx="17" cy="-5.2" r="1.3" fill="${WARM}"/><path d="M-17.6,-8.8V-4.8" stroke="${CORAL}" stroke-width="1.5" stroke-linecap="round"/></g>
</defs>`;

  // ====================================================================
  // SKY: horizon glow, a steady star field, swirling stars, the moon
  // ====================================================================
  {
    const gl = (cx, rx) => `<ellipse cx="${f(cx)}" cy="${f(yG)}" rx="${f(rx)}" ry="${f(rx * (P ? 0.9 : 0.62))}" fill="url(#fv-gd)"/>`;
    sky += defs + (D ? "" : gl(bandL * 0.42, Math.max(bandL * 0.9, 120)) + gl(bandR + (W - bandR) * 0.6, Math.max((W - bandR) * 0.62, 130)));
    sky0 = sky.length;   // (by day the still sky art after this point is clipped to the first screen: see the return)
    if (D) {
      // ====================================================================
      // THE MORNING SKY: a band of light along the horizon, the rising sun, drifting clouds, birds, kites, a curl of breeze.
      // The page's white text stands over the sky, so inside the text zones (the column grown by 14 px, the corner
      // buttons) nothing bright is drawn: the light lives below the column and in the open sky beside it.
      // ====================================================================
      const yH = yOf(165), bT = zB + 1, g3 = (n) => String(Math.round(n * 1000) / 1000);
      // free room round a disc before it reaches a text zone
      const room = (x, y, r) => Math.min(Math.hypot(x - clamp(x, zL, zR), y - clamp(y, zT, zB)), Math.hypot(x - clamp(x, W - 120, W), y - clamp(y, 0, 70))) - r;
      if (yH - bT > 14) sky += `<linearGradient id="fv-dn" gradientUnits="userSpaceOnUse" x1="0" y1="${f(bT)}" x2="0" y2="${f(yH)}"><stop offset="0" stop-color="#3f8cff" stop-opacity="0"/><stop offset=".5" stop-color="#8fd0ff" stop-opacity=".8"/><stop offset=".86" stop-color="#eaf6ff"/><stop offset="1" stop-color="#fff0b0"/></linearGradient>` +
        `<path d="M-4,${f(bT)}H${W + 4}V${f(yOf(262))}H-4Z" fill="url(#fv-dn)"/>`;
      if (!tight) {
        // the morning light climbs the open sky beside the content: two soft domes of light standing on the horizon
        const dome = (cx, rx) => `<ellipse cx="${f(cx)}" cy="${f(yH)}" rx="${f(rx)}" ry="${f((yH - freeTop) * 1.04)}" fill="url(#fv-dg)"/>`;
        const cl = Math.min(Lz * 0.36, zL - 70), cr = RzX + Rw * 0.56;
        sky += `<radialGradient id="fv-dg"><stop offset="0" stop-color="#fff3bf" stop-opacity=".9"/><stop offset=".42" stop-color="#9fd4ff" stop-opacity=".5"/><stop offset="1" stop-color="#4f8cff" stop-opacity="0"/></radialGradient>` +
          dome(cl, zL - 4 - cl) + dome(cr, Math.min(cr - zR - 4, Rw * 1.5));
      }
      // ---------- THE SUN: oversized, rising low behind the right-hand skyline (the moon keeps its place) ----------
      // (portrait tablets: a high disc under the content, cut by nothing; its still crown is as long as the room allows)
      if (!tight) {
        const r = Math.max(Math.min(Rw * 0.44, H * 0.19, W * 0.11), Math.min(Math.max(84, W * 0.1), H * 0.19));
        const x = Math.max(RzX + Rw * 0.5, RzX + r + 14, zR + r + 26), yh = rY(1, Math.min(x, W));
        sun = { x, y: yh - (yh - freeTop) * 0.45, r };
      } else if (P) {
        // phones: a sunrise. The disc is half risen behind the right-hand skyline (its centre on the ridge line), sized so
        // that its whole crown of rays stands just under the column's zone
        const x = bandR + (W - bandR) * 0.5, yh = rY(1, x), r = Math.min(clamp(W * 0.21, 64, 130), (yh - zB - 6) / 1.3);
        if (r >= 40) sun = { x, y: yh, r, low: true };
      } else {
        const x = bandR + (W - bandR) * 0.5, yh = rY(1, x), top = Math.max(zB, capY) + 6, r = Math.min(clamp(W * 0.2, 64, 130), (yh - top) / 0.5);
        if (r >= 40) sun = { x, y: top + r, r };
      }
      if (sun) {
        const r = sun.r, sg = room(sun.x, sun.y, r), G = Math.min(r * 3.2, r + sg - (sun.low ? 2 : 6)), at = ` transform="translate(${f(sun.x)} ${f(sun.y)})"`;
        if (G > r * 1.2) sky += `<radialGradient id="fv-sg" gradientUnits="userSpaceOnUse" cx="${f(sun.x)}" cy="${f(sun.y)}" r="${f(G)}"><stop offset="${g3(r / G * 0.9)}" stop-color="#fff6c4" stop-opacity=".9"/><stop offset="${g3(0.5 + r / G * 0.5)}" stop-color="#cfe8ff" stop-opacity=".4"/><stop offset="1" stop-color="#8fbcff" stop-opacity="0"/></radialGradient><circle cx="${f(sun.x)}" cy="${f(sun.y)}" r="${f(G)}" fill="url(#fv-sg)"/>`;
        // rays: a wheel of long and short rays that turns slowly where there is room for it (never into a text zone;
        // an animated wheel no wider than about a third of the screen), still where there is less, absent where there is none
        // (the turning wheel is at most 0.31 W across; where that would leave only stubs of rays, a still crown as long as
        // the room allows; where there is no room even for that, two clean halo rings)
        const RrA = Math.min(r * 1.52, r + sg - 4, W * 0.155), turn = !sun.low && RrA >= r * 1.35;
        const Rr = turn ? RrA : Math.min(r * (sun.low ? 1.3 : 1.5), r + sg - (sun.low ? 2 : 4));
        if (Rr >= r * 1.27) {
          const n = turn ? 18 : 24, w = turn ? 0.052 : 0.036, q = (rad, an) => `${f(rad * Math.cos(an))},${f(rad * Math.sin(an))}`; let rays = "";
          for (let i = 0; i < n; i++) { const an = (i + 0.5) / n * 6.2832, r0 = r * 1.1, r1 = i % 2 ? r + (Rr - r) * 0.62 : Rr; rays += `M${q(r0, an - w)}L${q(r1, an)}L${q(r0, an + w)}Z`; }
          rays = `<path d="${rays}" fill="#fff3b4" fill-opacity=".88"/>`;
          if (turn) skyA += `<g${at}><g class="fv-swirl" style="animation-duration:150s"><circle r="${f(Rr)}" fill="none"/>${rays}</g></g>`;
          else sky += `<g${at}>${rays}</g>`;
        } else if (sg > r * 0.2) sky += `<path d="${circ(sun.x, sun.y, r + (sg - 3) * 0.5)}${circ(sun.x, sun.y, r + (sg - 3) * 0.94)}" fill="none" stroke="#fff6cf" stroke-opacity=".55" stroke-width="${f(Math.max(1.6, r * 0.022))}"/>`;
        sky += `<radialGradient id="fv-sn"><stop offset=".1" stop-color="#fffce6"/><stop offset="1" stop-color="#ffd84a"/></radialGradient>` +
          (sg > r * 0.14 ? `<circle cx="${f(sun.x)}" cy="${f(sun.y)}" r="${f(r * 1.1)}" fill="#fffbe0" fill-opacity=".5"/>` : "") +
          `<circle cx="${f(sun.x)}" cy="${f(sun.y)}" r="${f(r)}" fill="url(#fv-sn)"/>`;
        // the sun's face: one slow curl of light, turning the other way
        const Rs = Math.min(r * 0.74, W / 6 - 2); let sp = "";
        for (let i = 0; i <= 76; i++) { const u = i / 76, rad = Rs * (0.06 + 0.9 * u), an = u * 14.4; sp += (i ? "L" : "M") + `${f(rad * Math.cos(an))},${f(rad * Math.sin(an))}`; }
        skyA += `<g${at}><g class="fv-swirl" style="animation-duration:110s;animation-direction:reverse"><circle r="${f(Rs)}" fill="none"/><path d="${sp}" fill="none" stroke="#fffdf0" stroke-opacity=".62" stroke-width="${f(Math.max(2, r * 0.05))}" stroke-linecap="round" stroke-linejoin="round"/></g></g>`;
      }
      // ---------- clouds: flat-bottomed, their undersides in cool morning shade; they drift slowly ----------
      // faint: the cloud is (or drifts) behind the page's text -> a pale ghost of a cloud that keeps the sky deep.
      // GL: how light a ghost may make the sky behind the text (the limit is 0.13); `ghost` is always taken at the lowest
      // point of the shape, where the page's sky is lightest (the margin under 0.13 is for the page's own soft glows, which lie over its sky)
      const GL = 0.113;
      const cloud = (x, y, w, dx, dur, delay) => {
        const bx0 = x - w / 2 + Math.min(0, dx) - 3, bx1 = x + w / 2 + Math.max(0, dx) + 3, by0 = y - w * 0.56, faint = (bx1 > zL && bx0 < zR && y > zT && by0 < zB) || (bx1 > W - 120 && by0 < 70);
        const h0 = w * 0.2, x0 = x - w / 2, pill = (hh, ins) => { const k = hh / 2; return `M${f(x0 + k + ins)},${f(y)}h${f(w - 2 * k - 2 * ins)}a${f(k)},${f(k)} 0 0 0 0,${f(-hh)}h${f(2 * k + 2 * ins - w)}a${f(k)},${f(k)} 0 0 0 0,${f(hh)}Z`; };
        const d = pill(h0, 0) + circ(x - w * 0.2, y - h0 * 0.95, w * 0.17) + circ(x + w * 0.04, y - h0 * 1.2, w * 0.235) + circ(x + w * 0.27, y - h0 * 0.82, w * 0.15);
        const st = ` style="--fv-dx:${f(dx)}px;animation-duration:${dur}s;animation-delay:-${delay}s"`;
        return faint ? `<path class="fv-cl"${st} d="${d}" fill="#fff" fill-opacity="${ghost(y + 1, GL)}"/>`
          : `<path class="fv-cl"${st} d="${d}" fill="url(#fv-cg)"/>`;
      };
      sky += `<linearGradient id="fv-cg" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#cfe2ff"/></linearGradient>`;
      if (!tight) {
        const w1 = clamp(Rw * 0.5, 64, W / 3.4), w3 = clamp(Lz * 0.4, 56, W / 3.8);
        skyA += cloud(Math.max(RzX + Rw * 0.36, zR + 20 + w1 / 2), Math.max(H * 0.21, 80 + w1 * 0.56), w1, Rw * 0.2, 80, 20) +
          (Rw > 180 ? cloud(RzX + Rw * 0.8, H * 0.36, w1 * 0.56, -Rw * 0.16, 64, 40) : "") +
          cloud(Math.min(moon.x + moon.r * 0.55, zL - 12 - w3 * 0.5 - Lz * 0.08), Math.min(moon.y + moon.r * 0.9, freeTop + (yG - freeTop) * 0.3), w3, Lz * 0.08, 70, 10);
      } else if (!P && zT >= 96) skyA += cloud(W * 0.6, zT - 14, Math.min(W / 3.4, zT * 0.9), W * 0.08, 80, 20);   // portrait tablets: in the sky above the content
      else if (P && sun && rY(1, bandL * 0.5) - zB > 60) skyA += cloud(bandL * 0.56, zB + 34, 52, 12, 50, 12);     // phones: a little one before the morning moon
      // two ghosts of clouds behind the content (their brightness is capped by `ghost`)
      skyA += cloud(col.x + col.w * 0.24, col.y + col.h * 0.36, Math.min(col.w * 0.6, W / 3.2), col.w * 0.12, 90, 30) +
        cloud(col.x + col.w * 0.74, col.y + col.h * 0.8, Math.min(col.w * 0.46, W / 3.2), -col.w * 0.1, 76, 50);
      if (P) {
        // phones: the sky is all behind the text. Two long flat banks of morning cloud (still; ghosts too), only where the
        // column's box holds open sky: one comes in from the left edge beside the logo tile (it ends 18 px short of the
        // tile; the top-left corner has no control over it), one from the right edge beside the App Store button (the row
        // under the card and the "change university" button: the button is at most 164 px wide, 93..135 px above the column's foot)
        const bar = (x, y, w, h) => `M${f(x)},${f(y)}h${f(w)}a${f(h / 2)},${f(h / 2)} 0 0 0 0,${f(-h)}h${f(-w)}a${f(h / 2)},${f(h / 2)} 0 0 0 0,${f(h)}Z`;
        const bank = (x, y, k) => `<path d="${bar(x, y, 150 * k, 11 * k) + bar(x + 38 * k, y - 8 * k, 84 * k, 12 * k) + bar(x + 64 * k, y + 9 * k, 130 * k, 9 * k) + bar(x - 30 * k, y + 16 * k, 70 * k, 7 * k)}" fill="#fff" fill-opacity="${ghost(y + 17 * k, GL)}"/>`;
        const k = clamp(W / 375, 0.9, 1.4);
        const cx = col.x + col.w / 2;   // (a bank reaches 33.5 k left of its anchor and 198.5 k right of it)
        sky += bank(cx - 58 - 198.5 * k, col.y + 46, k) + bank(cx + 98 + 33.5 * k * 0.9, colB - 117, k * 0.9);
      }
      // ---------- birds: a small loose flock crossing the open sky right of the phone mockup ----------
      // Four gulls seen from a little behind and below, heading right and slightly away: a small body (head and beak to
      // the right, a short wedge of tail) under two long, bent wings -- the arm rising to the wrist, the hand sweeping
      // out and down to a pointed tip: the gull's "m" (span about 2.7 body lengths; the far wing, on the right, a
      // little shorter). The bodies are still paths; each bird's two wings are one path that beats about the
      // shoulder line (scale about the bird's own shoulder point): a quick down-stroke from the raised "V" to wings
      // held below the body, a slower up-stroke on folded (narrower) wings, and after a few beats a short glide on
      // the "m". Two patterns, four durations and delays: no two birds beat together. The flock flies a gently
      // rising and falling line (linear waypoints on a sine, one wave), banking a little with it, out from behind the
      // mockup at about five body lengths a second, across the whole open sky and off the right edge (passing behind
      // the far kite, which is nearer); it then waits, unseen, for the rest of its 30 s cycle, so the sky is not always
      // busy. With motion off the gulls hold their glide where the flock's group stands (part-way along its line, clear
      // of the mockup). Not on phones (no open sky outside the column's zone) nor portrait tablets.
      if (mock && !tight) {
        // The flight line keeps to the open channel between the big cloud's flat base (above) and the near kite's sail and
        // the small cloud's top (below) -- their places are the cloud's and the kite's own formulas (below and above); the
        // clouds drift only sideways and the kites only sway, so the channel holds at every moment. Heading a little away,
        // the flock dwindles slightly (to 0.82 of its size, its speed on screen falling with it). Where the open sky is
        // narrow (landscape tablets) the birds are a little smaller and fly closer together, so the whole flock is in view
        // for a couple of seconds; closer together, they spread out more up and down (LY), so their wings do not run together.
        const k = Math.min(clamp(uM * 1.6, 1.2, 1.9), 0.85 + Rw / 750), sp = clamp(5 + Rw * 0.04, 11, 15), L = sp * k, x0 = RzX - 30;
        const m = 1 + (15 - sp) * 0.15, LY = 15 * k * m;
        const w1 = clamp(Rw * 0.5, 64, W / 3.4), kk = clamp(W / 1440, 0.8, 1.25);
        const top = Math.max(H * 0.21, 80 + w1 * 0.56), bot = Math.min(H * 0.345 - 21 * kk - 2, Rw > 180 ? H * 0.36 - 0.475 * w1 * 0.56 : 1e9);
        const fh = 9 * k * m, mid0 = (top + bot) / 2 + 2 * k, room = Math.max(0, (bot - top) / 2 - fh - 6);   // fh: the flock's half-height
        // x1: the last bird's near wingtip (3.4 L + 10.2 k behind the group's origin, at full size) is past the edge
        const sE = 0.82, x1 = W + (3.4 * L + 11 * k) * sE + 4;
        const y0 = mid0 + room * 0.3, y1 = mid0 - room * 0.3, amp = Math.min(room * 0.7, 4 + 2 * k);
        const T = 30, pc = (v) => String(Math.round(v * 10000) / 100), g = (n) => String(Math.round(n * 100) / 100);
        const sm = (v) => { const q = clamp(v, 0, 1); return q * q * (3 - 2 * q); };
        const xx = (u) => x0 + (x1 - x0) * u, yy = (u) => y0 + (y1 - y0) * u + amp * Math.sin(u * 6.2832), sc = (u) => 1 - (1 - sE) * sm(u);
        // the flock banks with its line, nose up where it climbs (at most 4 degrees)
        const way = (u) => `translate(${f(xx(u))}px,${f(yy(u))}px) rotate(${g(clamp(34 * Math.atan((yy(u + 0.01) - yy(u - 0.01)) / (0.02 * (x1 - x0))), -4, 4))}deg) scale(${g(sc(u))})`;
        // times: about 42 k px/s at full size, slower as the flock dwindles; the crossing takes a fraction c of the cycle
        const N = 24, ts = [0]; for (let i = 1; i <= N; i++) ts.push(ts[i - 1] + (x1 - x0) / N / (42 * k * sc((i - 0.5) / N)));
        const c = Math.min(0.6, ts[N] / T);
        let kf = ""; for (let i = 0; i <= N; i++) kf += `${pc(c * ts[i] / ts[N])}%{transform:${way(i / N)}}`;
        css.push(`@keyframes fv-bd{${kf}100%{transform:${way(1)}}}`);
        // wingbeat patterns: [beats, seconds per beat, glide seconds] x 3. A beat: raised V -> (40 %) wings below the
        // body -> (62 %) half-way up on folded wings -> raised V. A glide: wings settle to the "m" and hold it.
        const pats = { A: [[5, 0.34, 1.0], [3, 0.36, 0.7], [6, 0.33, 1.1]], B: [[4, 0.37, 1.2], [6, 0.34, 0.8], [3, 0.36, 0.9]] };
        const UP = [0.86, 1.75], DN = [1, -0.9], MID = [0.7, 0.75], GL = [1, 0.95];
        for (const [nm, segs] of Object.entries(pats)) {
          const Dd = segs.reduce((a, q) => a + q[0] * q[1] + q[2], 0), rows = [];
          const at = (t, s) => rows.push(`${pc(t / Dd)}%{transform:scale(${s[0]},${s[1]})}`);
          let t = 0;
          for (const [n, p, gl] of segs) { for (let i = 0; i < n; i++) { at(t, UP); at(t + p * 0.4, DN); at(t + p * 0.62, MID); t += p; } at(t, UP); at(t + gl * 0.35, GL); at(t + gl * 0.8, [1, 0.85]); t += gl; }
          at(Dd, UP);
          css.push(`@keyframes fv-g${nm}{${rows.join("")}}`);
        }
        css.push(`.fv-gull{transform-box:view-box;animation:fv-gA 8s ease-in-out infinite}`);
        // the bird, in its own units (1 unit = k px), the shoulder point at (0, 0): beak at x 4.3, tail at -4.2;
        // the near (left) wing's tip at (-12, -1.4), its wrist at (-4.8, -4); the far wing's tip at (9.8, -1.3)
        const BODY = [["M", 4.3, -0.7], ["L", 3.3, -1.35], ["Q", 2.6, -2.2, 1.5, -1.5], ["Q", -0.8, -0.9, -2.9, -0.2], ["L", -4.2, -0.3], ["L", -3.7, 1], ["Q", -1, 1.45, 1.5, 0.75], ["Q", 2.8, 0.35, 3.2, -0.35], ["Z"]];
        const WING = [["M", 0.3, -0.4], ["C", -1.2, -2.5, -2.8, -3.9, -4.8, -4], ["C", -7.2, -4.1, -9.6, -3, -12, -1.4], ["C", -9.4, -2, -7.4, -2.35, -5.6, -2.2], ["C", -3.6, -2, -2.1, -0.7, -1.3, 0.55], ["Z"],
          ["M", 0.8, -0.4], ["C", 1.9, -2.3, 3.2, -3.4, 4.6, -3.5], ["C", 6.4, -3.6, 8.2, -2.6, 9.8, -1.3], ["C", 7.8, -1.75, 6.4, -1.95, 5.1, -1.85], ["C", 3.6, -1.7, 2.4, -0.7, 1.8, 0.5], ["Z"]];
        const draw = (S, b) => S.map((q) => q[0] + q.slice(1).map((v, i) => g(i % 2 ? b[1] * LY + v * k * b[2] : b[0] * L + v * k * b[2])).join(",")).join("");
        const wings = (b) => `<path class="fv-gull" vector-effect="non-scaling-stroke" style="transform-origin:${g(b[0] * L)}px ${g(b[1] * LY)}px;animation-name:fv-g${b[3]};animation-duration:${b[4]}s;animation-delay:-${b[5]}s" d="${draw(WING, b)}"/>`;
        const birds = [[0.6, 0, 1, "A", 8.06, 0.4], [-0.8, -0.3, 0.94, "B", 8.62, 2.9], [-2.1, 0.3, 0.9, "A", 8.88, 5.3], [-3.4, 0.02, 0.85, "B", 7.72, 1.7]];
        // with motion off: the flock holds 40 % of the way along (or further, until its last bird is clear of the mockup)
        const us = clamp((RzX + 10 + 3.4 * L + 12 * k - x0) / (x1 - x0), 0.4, 0.7);
        skyA += `<g class="fv-veh" transform="translate(${f(xx(us))} ${f(yy(us))}) scale(${g(sc(us))})" style="animation-name:fv-bd;animation-duration:${T}s;animation-delay:-${f(T * c * 0.45)}s" fill="#f4f7ff" stroke="#f4f7ff" stroke-width=".7" stroke-linejoin="round">` +
          `<path d="${birds.map((b) => draw(BODY, b)).join("")}"/>` + birds.map(wings).join("") + `</g>`;
      }
      // ---------- kites on curling tails, flown from behind the skyline (their lines always come up from the city) ----------
      // (x, y): the middle of the sail; k: scale; rot: lean; (ax, ay): where its line is held. One animated group per kite:
      // it sways about the hand that holds the line -- the line's lower end is the lowest and outermost point of the
      // group, so the pivot is that corner of its fill-box (0% 100% or 100% 100%), exactly
      const kite = (x, y, k, rot, c1, c2, ax, ay, dur, delay) => {
        const co = Math.cos(rot * 0.017453), si = Math.sin(rot * 0.017453), q = (px, py) => `${f(x + (px * co - py * si) * k)},${f(y + (px * si + py * co) * k)}`;
        const sw = f(clamp(8 * k / Math.hypot(ax - x, ay - y) * 57.3, 0.5, 5)), bow = (px, py) => `M${q(px - 5, py - 3.4)}L${q(px + 5, py + 3.4)}L${q(px + 5, py - 3.4)}L${q(px - 5, py + 3.4)}Z`;
        return `<g class="fv-kite${ax > x ? "R" : "L"}" style="--fv-k0:-${sw}deg;--fv-k1:${sw}deg;animation-duration:${dur}s;animation-delay:-${delay}s">` +
          `<path d="M${q(0, 2)}Q${f(x + (ax - x) * 0.42)},${f(y + (ay - y) * 0.66)} ${f(ax)},${f(ay)}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="${f(Math.max(0.8, 0.9 * k))}"/>` +
          `<path d="M${q(0, 22)}C${q(-9, 29)} ${q(8, 36)} ${q(0, 45)}C${q(-8, 54)} ${q(9, 60)} ${q(1, 69)}C${q(-4, 75)} ${q(-11, 72)} ${q(-9, 66)}C${q(-7.6, 62)} ${q(-3, 63.4)} ${q(-4, 67)}" fill="none" stroke="${c2}" stroke-width="${f(Math.max(1.3, 2.2 * k))}" stroke-linecap="round"/>` +
          `<path d="M${q(0, -22)}L${q(13, -4)}L${q(0, 22)}L${q(-13, -4)}Z" fill="${c1}"/>` +
          `<path d="M${q(0, -22)}L${q(13, -4)}L${q(0, 22)}Z${bow(-0.4, 32.8)}${bow(0.5, 57)}" fill="${c2}"/></g>`;
      };
      {
        const KR = "#ff7468";
        const bandKite = () => { // in the strip of sky under the content, left of the summit, before the morning moon
          const k = clamp(W / 375 * 0.5, 0.46, 0.7), x = a.peak.x - Math.max(W * 0.12, 40), y = zB + 17 + 22 * k, ax = x - 62 * k;
          return rY(1, x) - zB > 46 ? kite(x, y, k, 18, KR, AMB, ax, Math.max(rY(1, ax) + 3, y + 80 * k), 4.6, 1) : "";
        };
        if (!tight) {
          const k = clamp(W / 1440, 0.8, 1.25), k2 = k * 0.72, x1 = Math.max(RzX + Rw * 0.2, zR + 34 * k), x2 = Math.min(RzX + Rw * 0.93, W - 24 * k2);
          skyA += kite(x1, H * 0.345, k, -20, KR, AMB, Math.max(RzX + Rw * 0.42, x1 + 30 * k), yG, 5.2, 1) +
            (Rw > 150 ? kite(x2, H * 0.255, k2, 16, CY2, "#fff", Math.min(RzX + Rw * 0.8, x2 - 30 * k2), yG, 4.4, 2.6) : "");
        } else if (!P && mock) {
          // portrait tablets: the only open sky is the narrow gutter right of the phone mockup. Where it is wide enough
          // (40 px), one small kite flies in it, its line running down the gutter into the city (never into the mockup,
          // which stands over the scene); where it is narrower (768 wide) there is no kite
          const g0 = mock.x + mock.w, gw = W - g0;
          if (gw >= 40) {
            const k = clamp((gw - 14) / 26, 0.5, 0.75), x = g0 + gw * 0.56, y = Math.max(mock.y + mock.h * 0.3, 70 + 30 * k), ax = Math.max(g0 + 5, x - 8);
            skyA += kite(x, y, k, 10, KR, AMB, ax, rY(1, ax) + 3, 5.2, 1);
          }
        } else if (sun) skyA += bandKite();
      }
      // ---------- a gust of morning breeze carrying blossom (where a star whorl is at night) ----------
      // Open wind lines -- long gentle waves, two ending in a small hook -- and a few petals riding them; the gust drifts a
      // little downwind and fades in and out (one animated group). Nothing closes into a spiral, so it cannot read as a galaxy.
      // It stays out of the text zones along its whole drift; where it cannot, it is not drawn.
      if (!tight || (!P && moon.kind === "corner")) {
        const R = tight ? clamp(zT * 0.3, 26, 44) : clamp(Lz * 0.16, 32, 72), dx = R * 0.3, da = moon.r + R + 14;
        let gx, gy;
        if (moon.kind === "corner") { const cy = zT * 0.5, dy = cy - moon.y; gx = moon.x + Math.sqrt(Math.max(0, moon.r * moon.r - dy * dy)) + R * 1.5 + 12; gy = cy; }
        else { gx = Math.min(moon.x + da * 0.616, zL - 6 - R * 1.25 - dx); gy = Math.max(moon.y - da * 0.788, R * 0.9 + 6); }
        const bx0 = gx - R * 1.4 - dx, bx1 = gx + R * 1.25 + dx, by0 = gy - R * 0.95, by1 = gy + R * 0.62;   // (the petals reach 1.22 R right of the centre)
        const clear = !(bx1 > zL && bx0 < zR && by1 > zT && by0 < zB) && !(bx1 > W - 120 && by0 < 70);
        if (clear) {
          const q = (x, y) => `${f(gx + x * R)},${f(gy + y * R)}`;
          const lines = `M${q(-1.35, -0.3)}C${q(-0.8, -0.52)} ${q(-0.2, -0.06)} ${q(0.42, -0.34)}C${q(0.78, -0.5)} ${q(0.92, -0.78)} ${q(0.7, -0.86)}C${q(0.52, -0.92)} ${q(0.4, -0.72)} ${q(0.54, -0.62)}` +
            `M${q(-1.05, 0.12)}C${q(-0.5, -0.04)} ${q(0.2, 0.3)} ${q(1, 0.06)}` +
            `M${q(-1.25, 0.5)}C${q(-0.75, 0.38)} ${q(-0.3, 0.62)} ${q(0.2, 0.46)}C${q(0.46, 0.38)} ${q(0.52, 0.22)} ${q(0.36, 0.18)}`;
          const petal = (x, y, rot, l) => { const c = Math.cos(rot), si = Math.sin(rot), p2 = (u, v) => q(x + (u * c - v * si) * l, y + (u * si + v * c) * l);
            return `M${p2(0, 0)}Q${p2(0.5, -0.42)} ${p2(1, 0)}Q${p2(0.5, 0.42)} ${p2(0, 0)}Z`; };
          css.push(`@keyframes fv-gust{0%{transform:translate(${f(-dx)}px,0);opacity:0}22%,64%{opacity:1}100%{transform:translate(${f(dx)}px,${f(-R * 0.06)}px);opacity:0}}.fv-gust{animation:fv-gust 12s ease-in-out infinite}`);
          skyA += `<g class="fv-gust"><path d="${lines}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="${f(Math.max(1.8, R * 0.045))}" stroke-linecap="round"/>` +
            `<path d="${petal(0.6, -0.2, -0.5, 0.22) + petal(1.02, -0.42, 0.4, 0.18) + petal(0.86, 0.28, -0.2, 0.2)}" fill="${CORAL}"/>` +
            `<path d="${petal(0.3, 0.1, 0.7, 0.17) + petal(-0.12, -0.38, -0.9, 0.15)}" fill="#fff" fill-opacity=".9"/></g>`;
        }
      }
    } else {

    // ---------- swirling stars ----------
    // Each swirl is one small group turning about its own centre: star trails (concentric arcs with a bright head) for
    // the "wheels", spiral arms of dots for the "whorls". The pivot is made exactly as for the turbine rotors:
    // transform-box:fill-box + transform-origin:center, with an invisible circle that keeps the fill-box centred on
    // the pivot. Boxes stay under a quarter of the screen width (a third on phones); the still frame already looks swirled.
    // Inside the content column the dots are at most 2 px and under half opacity; no pivot lies inside the column box.
    const sw = [];   // {x, y, R, r0 (inner radius share), wheel, dur (s per turn), rev, seed}
    if (!tight) {
      const R = Math.min(Rw * 0.46, W / 8 - 2, H * 0.22, 240), wx = RzX + Rw * 0.54, wy = Math.max(H * 0.23, R * 0.72);
      sw.push({ x: wx, y: wy, R, r0: 0.53, wheel: true, dur: 100, seed: 71 }, { x: wx, y: wy, R: R * 0.5, r0: 0, wheel: true, dur: 76, seed: 72 });
      // a whorl beside the moon (up and to the right of it)
      const ra = clamp(Lz * 0.16, 32, 72), da = moon.r + ra + 14, cy = zT * 0.5, dy = cy - moon.y;
      sw.push(moon.kind === "corner" ? { x: moon.x + Math.sqrt(Math.max(0, moon.r * moon.r - dy * dy)) + ra + 16, y: cy, R: ra, dur: 50, rev: true, seed: 73 }
        : { x: Math.min(moon.x + da * 0.616, zL - ra + 12), y: Math.max(moon.y - da * 0.788, ra + 6), R: ra, dur: 50, rev: true, seed: 73 });
    } else if (!P) {
      // portrait tablets: the sky is the band above the content
      const R = Math.min(W / 6 - 2, 110), wx = Math.max(zR + R * 0.7, W * 0.66), wy = zT * 0.42;
      sw.push({ x: wx, y: wy, R, r0: 0.53, wheel: true, dur: 96, seed: 71 }, { x: wx, y: wy, R: R * 0.5, r0: 0, wheel: true, dur: 70, seed: 72 });
      if (moon.kind === "corner") { const ra = clamp(zT * 0.3, 26, 44), y = zT * 0.5, dy = y - moon.y; sw.push({ x: moon.x + Math.sqrt(Math.max(0, moon.r * moon.r - dy * dy)) + ra + 16, y, R: ra, dur: 46, rev: true, seed: 73 }); }
    } else {
      // phones: a star wheel turning about a point just off the right edge, beside the title, and a whorl low on the left
      const R = Math.min(W / 6 - 1, 62);
      sw.push({ x: W + 6, y: col.y + 122, R, r0: 0.3, wheel: true, dur: 62, seed: 71 }, { x: 20, y: zB - 96, R: R * 0.94, dur: 54, rev: true, seed: 73 });
    }
    const inCol = (g) => Math.hypot(g.x - clamp(g.x, col.x, col.x + col.w), g.y - clamp(g.y, col.y, colB)) < g.R;   // does it reach into the column box?
    for (const g of sw) {
      const r = rng(g.seed), R = g.R, faint = inCol(g), dir = g.rev ? -1 : 1, pt = (rad, an) => `${f(g.x + rad * Math.cos(an))},${f(g.y + rad * Math.sin(an))}`;
      let A = "", B = "";                                  // A: fine trails and star dust, B: the bright stars
      if (g.wheel) {
        // star trails: each streak curls a little inward towards its head, so the wheel reads as a slow vortex even when still
        const n = Math.max(2, Math.round(R * (0.88 - g.r0) / (P ? 9 : 14)));
        for (let j = 0; j < n; j++) {
          const rad = R * (g.r0 + (0.88 - g.r0) * (j + 0.7) / n), m = Math.max(3, Math.round(rad * 6.283 / (P ? 30 : 42)));
          for (let i = 0; i < m; i++) {
            const a1 = (i + r() * 0.8) / m * 6.283, len = (6 + r() * (P ? 14 : 22)) * (r() < 0.18 ? 2.2 : 1), da = Math.min(len / rad, 1.1), a0 = a1 - dir * da, out = 1 + 0.085 * Math.min(1, da * 1.6);
            const rh = rad * (1 + (r() - 0.5) * 0.05);
            A += `M${pt(rh * out, a0)}Q${pt(Math.min(rh * (1 + (out - 1) * 0.42) / Math.cos(da / 2), R * 0.985), a1 - dir * da / 2)} ${pt(rh, a1)}`;   // (control points too stay inside the circle)
            if (r() < 0.62) B += `M${pt(rh, a1)}h.01`;
          }
        }
        if (!g.r0) B += `M${pt(0, 0)}h.01`;
      } else {
        // a little spiral of stars: two trailing arms of streaks and dust, a bright core
        const N = Math.max(14, Math.round(R / 2.2));
        for (let k = 0; k < 2; k++) {
          let pen = false;
          for (let i = 0; i <= N; i++) {
            const u = i / N, rad = R * (0.09 + 0.84 * u), an = k * 3.1416 - dir * u * 4.3, jr = (r() - 0.5) * R * 0.09, ja = (r() - 0.5) * 0.22;
            if (Math.floor(u * 6.999) % 2 === 0) { A += (pen ? "L" : "M") + pt(rad, an); pen = true; } else { pen = false; if (i % 2) A += `M${pt(rad + jr, an + ja)}h.01`; }
            if (i % 3 === 1 && u < 0.86) B += `M${pt(rad + jr * 0.6, an - ja)}h.01`;
          }
        }
        B += `M${pt(0, 0)}h.01`;
      }
      const sp = (d, w, o) => `<path d="${d}" fill="none" stroke="${CREAM}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`;
      skyA += `<g class="fv-swirl" style="animation-duration:${g.dur}s;animation-delay:-${f(g.dur * 0.3)}s${g.rev ? ";animation-direction:reverse" : ""}"><circle cx="${f(g.x)}" cy="${f(g.y)}" r="${f(R)}" fill="none"/>` +
        sp(A, faint ? 1.1 : 1.25, faint ? 0.4 : 0.46) + sp(B, faint ? 2 : g.wheel ? 2.5 : 2.3, faint ? 0.48 : 0.88) + `</g>`;
    }

    // ---------- the steady star field (thinner where the swirls and the moon are) ----------
    const r = rng(11); let st = "";
    const star = (x, y) => {
      if (Math.hypot(x - moon.x, y - moon.y) < moon.r + 5 || (x > W - 124 && y < 74)) return;
      if (x > col.x - 3 && x < col.x + col.w + 3 && y > col.y - 3 && y < colB + 3) return;   // never behind the column's text
      for (const g of sw) if (Math.hypot(x - g.x, y - g.y) < g.R * 0.92) return;
      st += `M${f(x)},${f(y)}h.01`;
    };
    if (tight) {
      for (let i = 0; i < 6; i++) star(4 + r() * (Lz - 8), 90 + r() * H * 0.55); for (let i = 0; i < 5; i++) star(W - Lz + 4 + r() * (Lz - 8), 80 + r() * H * 0.6);
      if (!P) for (let i = 0; i < 22; i++) star(8 + r() * (W - 16), 6 + r() * (zT - 12));
      else {
        for (let i = 0; i < 12; i++) star(6 + r() * (W - 12), 5 + r() * (col.y - 12));                       // the strip above the column
        for (let i = 0; i < 10; i++) { const x = 6 + r() * (W - 12); star(x, colB + 8 + r() * Math.max(0, rY(1, x) - colB - 14)); }   // the sky left under it
      }
    } else {
      const n = Math.round(clamp(Lz / 9, 12, 44));
      for (let i = 0; i < n; i++) star(6 + r() * (Lz - 14), 10 + r() * H * 0.46);
      for (let i = 0; i < n; i++) star(RzX + 10 + r() * (Rw - 16), 12 + r() * H * 0.48);
      if (zT > 22) for (let i = 0, m = Math.round((RzX - zL) * zT / 4200); i < m; i++) star(zL + r() * (RzX - zL), 6 + r() * (zT - 12));
    }
    sky += `<path d="${st}" fill="none" stroke="${CREAM}" stroke-opacity=".7" stroke-width="1.8" stroke-linecap="round"/>`;

    // a little satellite drifting across the upper-right sky (emerges from behind the phone mockup)
    if (!tight) {
      const k = clamp(uM * 1.3, 1.1, 1.9), x0 = RzX - 40, x1 = W + 50, y0 = Math.max(104, H * 0.25), y1 = Math.max(78, H * 0.13);
      css.push(`@keyframes fv-sat{from{transform:translate(${f(x0)}px,${f(y0)}px)}to{transform:translate(${f(x1)}px,${f(y1)}px)}}`);
      skyA += `<g class="fv-veh" transform="translate(${f(x0 + (x1 - x0) * 0.55)} ${f(y0 + (y1 - y0) * 0.55)})" style="animation-name:fv-sat;animation-duration:70s;animation-delay:-38.5s"><g transform="rotate(-18) scale(${f(k)})"><path d="M-18,-3.6h11v7.2h-11ZM7,-3.6h11v7.2h-11Z" fill="#35317a" stroke="${CY2}" stroke-opacity=".85" stroke-width="1"/><path d="M-7,0h14M-12.5,-3.6v7.2M12.5,-3.6v7.2" stroke="${LAV}" stroke-width="1.2"/><rect x="-4.6" y="-4.6" width="9.2" height="9.2" rx="2.8" fill="${LAV}"/><circle class="fv-bead" cy="-7" r="1.7" fill="${AMB}"/></g></g>`;
    }

    }
    // ---------- the moon (drawn over the stars; by day a pale morning moon in the same place) ----------
    const m = moon, R = m.r, F3 = (n) => String(Math.round(n * 1000) / 1000);
    // soft wide glow: a gradient in user space; it is under 0.08 wherever it reaches a no-moon zone
    const gapTo = (x0, y0, x1, y1) => Math.hypot(m.x - clamp(m.x, x0, x1), m.y - clamp(m.y, y0, y1)) - R;
    const gap = Math.min(gapTo(zL, zT, zR, zB), gapTo(W - 120, 0, W, 70)), G = R * 1.9;
    const a0 = gap > 2 ? clamp(0.07 + gap * 0.006, 0.07, 0.24) : 0.07;
    if (!D) sky += `<radialGradient id="fv-gl" gradientUnits="userSpaceOnUse" cx="${f(m.x)}" cy="${f(m.y)}" r="${f(G)}"><stop offset="${F3(R / G)}" stop-color="${LAV}" stop-opacity="${F3(a0)}"/>` +
      (gap > 2 && R + gap < G * 0.92 ? `<stop offset="${F3((R + gap) / G)}" stop-color="${LAV}" stop-opacity=".07"/>` : "") + `<stop offset="1" stop-color="${LAV}" stop-opacity="0"/></radialGradient>`;
    const tf = (rot) => ` transform="translate(${f(m.x)} ${f(m.y)})${m.flip ? " scale(-1 1)" : ""} rotate(${rot})"`, cu = (x, y, r) => circ(x * R, y * R, r * R);
    const craters = [[-0.72, -0.06, 0.07], [-0.2, -0.7, 0.08], [0.52, -0.5, 0.06], [0.64, 0.5, 0.07], [-0.44, 0.64, 0.09], [0.06, 0.02, 0.06], [-0.14, 0.84, 0.055], [0.33, 0.3, 0.05], [-0.84, 0.36, 0.05], [0.06, -0.9, 0.045], [0.84, -0.1, 0.055]];
    // only a limb shows in the cap layout: small craters and two maria along it
    const limb = m.kind === "cap" ? [[-0.3, 0.925, 0.022], [-0.1, 0.955, 0.03], [0.08, 0.93, 0.02], [0.22, 0.94, 0.028], [0.33, 0.925, 0.015], [-0.2, 0.96, 0.014], [0.36, 0.905, 0.012], [-0.38, 0.9, 0.016]] : [];
    for (const c of limb) craters.push(c);
    const lw = m.kind === "cap" ? 1.3 : Math.max(1, R * 0.011);
    const maria = cu(-0.36, -0.3, 0.24) + cu(-0.18, -0.44, 0.16) + cu(-0.54, -0.14, 0.13) + cu(0.16, -0.5, 0.17) + cu(0.32, -0.4, 0.1) + cu(-0.1, 0.26, 0.25) + cu(0.14, 0.36, 0.16) + cu(-0.3, 0.42, 0.13) + cu(0.48, 0.1, 0.15) + cu(-0.62, 0.3, 0.1) + cu(0.2, 0.68, 0.14) + cu(0.02, 0.75, 0.09) + (limb.length ? cu(0.02, 0.9, 0.07) + cu(0.1, 0.915, 0.05) + cu(-0.25, 0.915, 0.045) : "");
    if (D) {
      // (by day) a daytime moon: a pale, half-transparent gibbous disc. Its lit part is a soft white the sky shows through;
      // the unlit part is only a breath of white; the maria and craters are the sky's own blue showing through (no rims, no
      // outline), so it reads as the moon in a morning sky, not as the night's moon. Same disc, same base for the rocket.
      const t = clamp(m.y / H, 0, 1); let k = 1; while (k < SKY.length - 1 && SKY[k][0] < t) k++;
      const p = SKY[k - 1], q = SKY[k], u = (t - p[0]) / (q[0] - p[0]), sc = `rgb(${[1, 2, 3].map((i) => Math.round(p[i] + (q[i] - p[i]) * u)).join(",")})`;
      // (phones, where the element budget is full: the lit part only; only the larger craters by day)
      sky += (P ? "" : `<circle cx="${f(m.x)}" cy="${f(m.y)}" r="${f(R)}" fill="#e8f0ff" fill-opacity=".08"/>`) +
        `<path id="fv-moon"${tf(36)} d="M${f(R * 0.26)},${f(-R * 0.966)}A${f(R)},${f(R)} 0 1 0 ${f(R * 0.26)},${f(R * 0.966)}A${f(R * 1.5)},${f(R * 1.5)} 0 0 0 ${f(R * 0.26)},${f(-R * 0.966)}Z" fill="#f4f8ff" fill-opacity=".22"/>` +
        `<path${tf(m.rot)} d="${maria + craters.filter((c) => c[2] >= 0.06).map((c) => cu(c[0], c[1], c[2])).join("")}" fill="${sc}" fill-opacity=".06"/>` +
        `<circle cx="${f(moonBase.x)}" cy="${f(moonBase.y)}" r="${f(clamp(R * 0.02, 1.7, 3.4))}" fill="${AMB}"/>`;
    } else
    sky += `<circle cx="${f(m.x)}" cy="${f(m.y)}" r="${f(G)}" fill="url(#fv-gl)"/>` +
      `<circle id="fv-moon" cx="${f(m.x)}" cy="${f(m.y)}" r="${f(R)}" fill="url(#fv-mn)"/>` +
      // maria
      `<path${tf(m.rot)} d="${maria}" fill="#9d95e6" fill-opacity=".26"/>` +
      // craters; a gentle terminator (two soft crescents on the side away from the light)
      `<path${tf(m.rot)} d="${craters.map((c) => cu(c[0], c[1], c[2])).join("")}" fill="#a59eea" fill-opacity=".5"/>` +
      `<path${tf(36)} d="M0,${f(-R)}A${f(R)},${f(R)} 0 0 1 0,${f(R)}A${f(R * 1.3)},${f(R * 1.3)} 0 0 0 0,${f(-R)}Z" fill="${SHADE}" fill-opacity=".13"/>` +
      `<path${tf(36)} d="M${f(R * 0.26)},${f(-R * 0.966)}A${f(R)},${f(R)} 0 0 1 ${f(R * 0.26)},${f(R * 0.966)}A${f(R * 1.5)},${f(R * 1.5)} 0 0 0 ${f(R * 0.26)},${f(-R * 0.966)}Z" fill="#8a83da" fill-opacity=".3"/>` +
      // the craters' lit lower rims and the lit limb (one white stroke)
      `<path${tf(m.rot)} d="${craters.map((c) => `M${f((c[0] + c[2] * 0.94) * R)},${f((c[1] - c[2] * 0.34) * R)}A${f(c[2] * R)},${f(c[2] * R)} 0 0 1 ${f((c[0] - c[2] * 0.5) * R)},${f((c[1] + c[2] * 0.87) * R)}`).join("")}${(() => { const q = (an) => { const t = (an + 36 - m.rot) * Math.PI / 180; return `${f(R * 0.992 * Math.cos(t))},${f(R * 0.992 * Math.sin(t))}`; }; return `M${q(110)}A${f(R * 0.992)},${f(R * 0.992)} 0 0 1 ${q(233)}`; })()}" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="${f(lw * 1.2)}" stroke-linecap="round"/>` +
      // the moon base: a tiny warm light
      `<circle cx="${f(moonBase.x)}" cy="${f(moonBase.y)}" r="${f(clamp(R * 0.02, 1.7, 3.4))}" fill="${AMB}"/>`;
    if (!D) skyA += `<circle class="fv-bead" cx="${f(moonBase.x)}" cy="${f(moonBase.y)}" r="${f(clamp(R * 0.085, 6, 14))}" fill="url(#fv-ga)"/>`;
  }

  // ====================================================================
  // CITY ROWS (generated): far (hazy, ridge 0), back + front (ridge 1)
  // ====================================================================
  const shape = (type, x0, w, t, b, u) => { const o = shape0(type, x0, w, t, b, u); if (D) shade(o, type, x0, w, t, b, u); return o; };
  // (by day) sd: the shaded left third of the facade; re: the edges the low sun catches
  const shade = (o, type, x0, w, t, b, u) => {
    const x1 = x0 + w, h = b - t, F = f, xs = x0 + w * 0.36, e = 0.8 * u, S = (pts) => `M${F(x0)},${F(b)}${pts}V${F(b)}Z`, E = (x, ya, yb) => `M${F(x - e)},${F(ya + u)}V${F(yb)}`;
    switch (type) {
      case "round": { const r = w / 2; o.sd = S(`V${F(t + r)}A${F(r)},${F(r)} 0 0 1 ${F(xs)},${F(t + r - Math.sqrt(r * r - (xs - x0 - r) * (xs - x0 - r)))}`); o.re = E(x1, t + r, b); break; }
      case "step": { const a1 = w * 0.17, a2 = w * 0.34, y1 = t + h * 0.34, y2 = t + h * 0.13; o.sd = S(`V${F(y1)}H${F(x0 + a1)}V${F(y2)}H${F(x0 + a2)}V${F(t)}H${F(xs)}`); o.re = E(x1, y1, b) + E(x1 - a1, y2, y1) + E(x1 - a2, t, y2); break; }
      case "stepL": { const xa = x0 + w * 0.46, xb = x0 + w * 0.74, y1 = t + h * 0.2, y2 = t + h * 0.42; o.sd = S(`V${F(t)}H${F(xs)}`); o.re = E(x1, y2, b) + E(xb, y1, y2) + E(xa, t, y1); break; }
      case "slant": { const yl = t + w * 0.36; o.sd = S(`V${F(yl)}L${F(xs)},${F(yl + (t - yl) * 0.36)}`); o.re = E(x1, t, b); break; }
      case "dome": { const dh = Math.min(w * 0.44, h * 0.4); o.sd = S(`V${F(t + dh)}H${F(x0 + w * 0.1)}A${F(w * 0.4)},${F(dh)} 0 0 1 ${F(xs)},${F(t + dh - dh * 0.9367)}`); o.re = E(x1, t + dh, b); break; }
      case "taper": { const i = w * 0.2, xq = Math.max(xs, x0 + i + 3 * u); o.sd = `M${F(x0)},${F(b)}L${F(x0 + i)},${F(t + 3 * u)}Q${F(x0 + i)},${F(t)} ${F(x0 + i + 3 * u)},${F(t)}H${F(xq)}V${F(b)}Z`; o.re = `M${F(x1 - i - e)},${F(t + 4 * u)}L${F(x1 - e)},${F(b)}`; break; }
      case "twin": { const wl = w * 0.35, t2 = t + h * 0.14; o.sd = S(`V${F(t)}H${F(x0 + wl * 0.4)}`) + `M${F(x1 - wl)},${F(b)}V${F(t2)}H${F(x1 - wl * 0.6)}V${F(b)}Z`; o.re = E(x0 + wl, t, b) + E(x1, t2, b); break; }
      default: { const r = Math.min(3 * u, w / 4); o.sd = S(`V${F(t + r)}Q${F(x0)},${F(t)} ${F(x0 + r)},${F(t)}H${F(xs)}`); o.re = E(x1, t + r, b); }
    }
  };
  const shape0 = (type, x0, w, t, b, u) => {
    const x1 = x0 + w, h = b - t, F = f;
    switch (type) {
      case "round": { const r = w / 2; return { d: `M${F(x0)},${F(b)}V${F(t + r)}A${F(r)},${F(r)} 0 0 1 ${F(x1)},${F(t + r)}V${F(b)}Z`, top: (x) => t + r - Math.sqrt(Math.max(0, r * r - (x - x0 - r) * (x - x0 - r))) + 1.5 * u, flat: null }; }
      case "step": { const a1 = w * 0.17, a2 = w * 0.34, y1 = t + h * 0.34, y2 = t + h * 0.13; return { d: `M${F(x0)},${F(b)}V${F(y1)}H${F(x0 + a1)}V${F(y2)}H${F(x0 + a2)}V${F(t)}H${F(x1 - a2)}V${F(y2)}H${F(x1 - a1)}V${F(y1)}H${F(x1)}V${F(b)}Z`, top: (x) => { const dx = Math.min(x - x0, x1 - x); return dx < a1 ? y1 : dx < a2 ? y2 : t; }, flat: [x0 + a2, x1 - a2] }; }
      case "stepL": { const xa = x0 + w * 0.46, xb = x0 + w * 0.74, y1 = t + h * 0.2, y2 = t + h * 0.42; return { d: `M${F(x0)},${F(b)}V${F(t)}H${F(xa)}V${F(y1)}H${F(xb)}V${F(y2)}H${F(x1)}V${F(b)}Z`, top: (x) => x < xa ? t : x < xb ? y1 : y2, flat: [xb, x1], flatY: y2 }; }
      case "slant": { const yl = t + w * 0.36; return { d: `M${F(x0)},${F(b)}V${F(yl)}L${F(x1)},${F(t)}V${F(b)}Z`, top: (x) => yl + (t - yl) * (x - x0) / w + 2 * u, flat: null, glint: [x0 + w * 0.12, yl + (t - yl) * 0.12, x1 - w * 0.12, yl + (t - yl) * 0.88] }; }
      case "dome": { const dh = Math.min(w * 0.44, h * 0.4); return { d: `M${F(x0)},${F(b)}V${F(t + dh)}H${F(x0 + w * 0.1)}A${F(w * 0.4)},${F(dh)} 0 0 1 ${F(x1 - w * 0.1)},${F(t + dh)}H${F(x1)}V${F(b)}Z`, top: () => t + dh, flat: null, dome: [x0 + w * 0.1, x1 - w * 0.1, t + dh] }; }
      case "taper": { const i = w * 0.2; return { d: `M${F(x0)},${F(b)}L${F(x0 + i)},${F(t + 3 * u)}Q${F(x0 + i)},${F(t)} ${F(x0 + i + 3 * u)},${F(t)}H${F(x1 - i - 3 * u)}Q${F(x1 - i)},${F(t)} ${F(x1 - i)},${F(t + 3 * u)}L${F(x1)},${F(b)}Z`, top: (x) => (x - x0 < i + u || x1 - x < i + u) ? 1e9 : t, flat: null }; }
      case "twin": { const wl = w * 0.35, t2 = t + h * 0.14, by = t2 + h * 0.16, by2 = t2 + h * 0.46, bh = 5.4 * u, br = (y) => `M${F(x0 + wl)},${F(y)}H${F(x1 - wl)}V${F(y + bh)}H${F(x0 + wl)}Z`; return { d: `M${F(x0)},${F(b)}V${F(t)}H${F(x0 + wl)}V${F(b)}ZM${F(x1 - wl)},${F(b)}V${F(t2)}H${F(x1)}V${F(b)}Z${br(by)}${br(by2)}`, top: (x) => x < x0 + wl ? t : x > x1 - wl ? t2 : 1e9, flat: [x0, x0 + wl], bridge: [x0 + wl + u, x1 - wl - u, by + bh / 2, by2 + bh / 2] }; }
      default: { const r = Math.min(3 * u, w / 4); return { d: `M${F(x0)},${F(b)}V${F(t + r)}Q${F(x0)},${F(t)} ${F(x0 + r)},${F(t)}H${F(x1 - r)}Q${F(x1)},${F(t)} ${F(x1)},${F(t + r)}V${F(b)}Z`, top: () => t, flat: [x0 + r, x1 - r] }; }
    }
  };
  const TYPES = ["slab", "step", "round", "slant", "twin", "stepL", "dome", "taper", "slab", "step"];
  const row = (x0, x1, c, rnd, skip) => {
    const o = { body: "", A: "", tw: [], lines: "", beads: "", trees: "", bloom: "", glints: "", ng: 0, solar: "", n: 0, shade: "", rim: "", cream: "" }, u = c.u;
    let x = x0, i = 0, owed = false;                       // owed: (phones) the building whose turn it was to twinkle had no windows for it
    while (x < x1 - c.wMin * u * 0.7) {
      const w = (c.wMin + rnd() * (c.wMax - c.wMin)) * u, gap = (c.gapMin + rnd() * (c.gapMax - c.gapMin)) * u;
      const v1 = rnd(), v2 = rnd(), v3 = rnd(), xe = x + w, cx = x + w / 2;
      if (skip && skip(x, xe)) { x = xe + gap; i++; continue; }
      let B = "";                                          // in every 2nd-4th building some windows twinkle (one small animated path per building)
      const tw = !c.simple && (i % (P ? 3 : 6) === 1 || owed) && o.tw.length < (P ? 2 : 3);
      const b = rYlow(c.ridge, x, xe) + c.sink;
      const cl = Math.max(ceilAt(x), ceilAt(xe), ceilAt(cx)), free = cl === freeTop, avail = Math.max(b - cl, 22 * u);
      const rr = free ? c.hFree : c.hCap; let h = Math.max(avail * (rr[0] + v1 * (rr[1] - rr[0])), 16 * u), t = b - h;
      // (by day) nothing of a tower may stand behind the page's text: its roof and whatever is on it stay below the column's zone
      const inZ = D && xe > zL - 2 && x < zR + 2, okTop = (y) => !(inZ && y < zB + 2);
      if (inZ && t < zB + 2 && b - zB - 2 > 10 * u) { t = Math.min(zB + 2 + v3 * 18 * u, b - 10 * u); h = b - t; }
      let type = c.simple ? ["slab", "round", "step", "slab", "taper"][Math.floor(v2 * 5)] : TYPES[Math.floor(v2 * TYPES.length)];
      if (h < w * 1.1 && (type === "twin" || type === "step" || type === "taper" || type === "round")) type = v2 < 0.5 ? "slant" : "dome";
      if (type === "twin" && w < 44 * u) type = "stepL";
      const sh = shape(type, x, w, t, b, u);
      o.body += sh.d; o.n++;
      if (D && !c.simple) {
        // towers standing right before the sun are backlit: the whole facade in shade, both edges catching the light
        const lt = sh.top(x + 0.8 * u);
        if (sun && cx > sun.x - sun.r * 0.9 && cx < sun.x + sun.r * 0.9 && t < sun.y + sun.r * 0.5) { o.shade += sh.d; o.rim += sh.re + (lt < 1e8 ? `M${f(x + 0.8 * u)},${f(lt + 3 * u)}V${f(b)}` : ""); }
        else { o.shade += sh.sd; o.rim += sh.re; if (i % 3 === 2) o.cream += sh.d; }
      }
      // windows: columns of dashes, split into a steady set and two slowly twinkling sets
      const p = 6.2 * u, n = Math.max(1, Math.floor((w - 3.4 * u) / p));
      if (type === "slab" && i % 2 === 0 && h > 30 * u) { // ribbon-window tower
        for (let y = t + 6 * u, j = 0; y < b - 5 * u - c.sink; y += 5.6 * u, j++) { const k = (j + i) % 4; if (k !== 2) { const d = `M${f(x + 3 * u)},${f(y)}H${f(xe - 3 * u)}`; if (tw && k === 0) B += d; else o.A += d; } }
      } else for (let j = 0; j < n; j++) {
        const wx = cx + (j - (n - 1) / 2) * p, yt = sh.top(wx) + 4.5 * u, yb = b - 4 * u - c.sink;
        if (yb - yt > (P ? 4.4 : 5) * u) { const k = (j + i * 3) % 5, d = `M${f(wx)},${f(yt)}V${f(yb)}`; if (tw && (k === 1 || k === 3)) B += d; else o.A += d; }
      }
      if (B) o.tw.push(B);
      owed = P && tw && !B;
      if (!c.simple) {
        if (sh.bridge) o.A += `M${f(sh.bridge[0])},${f(sh.bridge[2])}H${f(sh.bridge[1])}M${f(sh.bridge[0])},${f(sh.bridge[3])}H${f(sh.bridge[1])}`;
        if (sh.glint) { const g = sh.glint, gl = 0.3; if (v3 < 0.62 && o.ng++ < 2) o.glints += `<path class="fv-glint" style="--fv-dx:${f((g[2] - g[0]) * (1 - gl))}px;--fv-dy:${f((g[3] - g[1]) * (1 - gl))}px;animation-delay:-${f(v3 * 7)}s" d="M${f(g[0])},${f(g[1] - 1.2 * u)}l${f((g[2] - g[0]) * gl)},${f((g[3] - g[1]) * gl)}" fill="none" stroke="${CY}" stroke-width="${f(1.8 * u)}" stroke-linecap="round" opacity=".85"/>`; o.solar += `M${f(g[0] - w * 0.08)},${f(g[1] + w * 0.03 - 1.2 * u)}L${f(g[2] + w * 0.08)},${f(g[3] - w * 0.03 - 1.2 * u)}`; }
        if (sh.dome) { if (okTop(t - 9 * u)) o.lines += `M${f(cx)},${f(t)}v${f(-6 * u)}`, o.beads += `M${f(cx)},${f(t - 7 * u)}h.01`; }
        else if (sh.flat && v3 < 0.42 && okTop((sh.flatY || t) - 9 * u)) { // rooftop garden with blossom
          const fy = sh.flatY || t, fa = sh.flat[0], fb = sh.flat[1], m = Math.max(1, Math.min(3, Math.floor((fb - fa) / (7 * u))));
          for (let j = 0; j < m; j++) { const tx = fa + (fb - fa) * (j + 0.5) / m, tr = (3 + ((j + i) % 2) * 1.2) * u; o.trees += circ(tx, fy - tr * 0.8, tr); o.bloom += `M${f(tx - tr * 0.3)},${f(fy - tr * 1.1)}h.01`; }
        } else if (v3 > 0.6 && type !== "slant") { const ah = (6 + v3 * 10) * u, ax = type === "stepL" ? x + w * 0.2 : cx, ay = type === "round" ? t : sh.top(ax); if (ay < 1e8 && okTop(ay - ah - 3 * u)) { o.lines += `M${f(ax)},${f(ay)}v${f(-ah)}`; o.beads += `M${f(ax)},${f(ay - ah - u)}h.01`; } }
      }
      x = xe + gap; i++;
    }
    return o;
  };
  const dA = [3, 2.6, 3, 2.6, 3, 8.2, 3, 2.6, 3, 13.8, 3, 2.6], dB = [3, 8.2, 3, 2.6, 3, 13.8];
  const dash = (arr, u) => arr.map((v) => f(v * u)).join(" ");
  const winPath = (d, u, arr, op, cls, delay, dur) => d ? `<path${cls ? ` class="${cls}" style="animation-delay:-${delay}s;animation-duration:${dur}s"` : ""} d="${d}" fill="none" stroke="${AMB}" stroke-opacity="${op}" stroke-width="${f(2.7 * u)}" stroke-dasharray="${dash(arr, u)}"/>` : "";
  const renderRow = (o, u, fill, stroke, wOp, k, hazy) => !o.body ? ["", ""] : [   // -> [static art, animated bits]
    `<path d="${o.body}" fill="${fill}"${hazy ? ` fill-opacity="${hazy}"` : ""} stroke="${stroke}" stroke-width="1" stroke-linejoin="round"/>` +
    winPath(o.A, u, dA, wOp, "", 0, 0) +
    (o.trees ? `<path d="${o.trees}" fill="#6a63c2" stroke="${lav(0.35)}" stroke-width=".8"/><path d="${o.bloom}" fill="none" stroke="${CORAL}" stroke-width="${f(1.9 * u)}" stroke-linecap="round"/>` : "") +
    (o.lines ? `<path d="${o.lines}" fill="none" stroke="${lav(0.6)}" stroke-width="${f(Math.max(1, 0.9 * u))}" stroke-linecap="round"/>` : "") +
    (o.solar ? `<path d="${o.solar}" fill="none" stroke="${CY2}" stroke-opacity=".55" stroke-width="${f(2.2 * u)}" stroke-linecap="round" stroke-dasharray="${f(4.2 * u)} ${f(1.2 * u)}"/>` : "") +
    (o.beads ? `<path d="${o.beads}" fill="none" stroke="${AMB}" stroke-opacity=".85" stroke-width="${f(2.6 * u)}" stroke-linecap="round"/>` : ""),
    o.tw.map((d, j) => winPath(d, u, dB, wOp, "fv-tw", f((j * 3.7 + k * 2.3) % 9), 8 + ((j + k) % 3) * 2)).join("") + o.glints];

  // by day: pale sunlit facades (every third one cream), a shaded side, blue glass, one set of windows per row glinting
  const renderRowD = (o, kind, k) => {   // kind: 0 the far row (hazy), 1 the back row, 2 the front row
    if (!o.body) return ["", ""];
    const u = uM, wc = kind === 0 ? "#8088e4" : kind === 1 ? GLASS : GLASS2, wo = kind === 0 ? 0.5 : kind === 1 ? 0.7 : 0.85;
    const win = (d, arr, col, op, cls) => d ? `<path${cls ? ` class="fv-tw" style="animation-delay:-${f((k * 2.3) % 9)}s;animation-duration:${6 + (k % 3) * 2}s"` : ""} d="${d}" fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="${f(2.7 * u)}" stroke-dasharray="${dash(arr, u)}"/>` : "";
    return [`<path d="${o.body}" fill="${kind === 0 ? "#c6bff6" : kind === 1 ? "url(#fv-tb)" : "url(#fv-tf)"}"${kind ? ` stroke="rgba(255,255,255,.45)" stroke-width="1" stroke-linejoin="round"` : ` fill-opacity=".55"`}/>` +
      (o.cream ? `<path d="${o.cream}" fill="#fff2dc" fill-opacity=".72"/>` : "") +
      (o.shade ? `<path d="${o.shade}" fill="#3a2e9e" fill-opacity=".16"/>` : "") +
      win(o.A + o.tw.slice(1).join(""), dA, wc, wo, false) +
      (o.trees ? `<path d="${o.trees}" fill="${FOL}" stroke="rgba(240,255,246,.5)" stroke-width=".8"/><path d="${o.bloom}" fill="none" stroke="${CORAL}" stroke-width="${f(1.9 * u)}" stroke-linecap="round"/>` : "") +
      (o.lines ? `<path d="${o.lines}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="${f(Math.max(1, 0.9 * u))}" stroke-linecap="round"/>` : "") +
      (o.solar ? `<path d="${o.solar}" fill="none" stroke="#2f4fcf" stroke-opacity=".95" stroke-width="${f(2.4 * u)}" stroke-linecap="round" stroke-dasharray="${f(4.2 * u)} ${f(1.2 * u)}"/>` : "") +
      (o.beads ? `<path d="${o.beads}" fill="none" stroke="${AMB}" stroke-width="${f(2.4 * u)}" stroke-linecap="round"/>` : "") +
      (o.rim ? `<path d="${o.rim}" fill="none" stroke="${SUNLIT}" stroke-opacity=".9" stroke-width="${f(1.5 * u)}" stroke-linecap="round"/>` : ""),
      win(o.tw[0], dB, "#fff", 0.95, true) + o.glints];
  };

  // ---------- needles ----------
  const needle = (cx, hf, v, hazy) => {
    const u = uM, b = rY(hazy ? 0 : 1, cx) + 3, cl = ceilAt(cx); let h = Math.max((b - cl) * hf, 44 * u);
    if (D && cx + 30 * u > zL && cx - 30 * u < zR && b - h < zB + 4 && b - zB - 4 > 24 * u) h = b - zB - 4;   // (by day) its tip stays below the column's zone
    const t = b - h, POD = D ? "#f6f3ff" : LAV, PODs = D ? PERI : SHADE, PODw = D ? GLASS2 : AMB;
    let R = tight ? clamp(h * 0.15, 11.5 * u, 48 * u) : clamp(h * 0.105, 8 * u, 48 * u); const py = b - h * (v === 1 ? 0.7 : 0.76);
    if (D && t < zB + 4) { const gap = cx > zR ? cx - zR : cx < zL ? zL - cx : 0; if (gap > 0 && R > gap - 3) R = Math.max(gap - 3, 4 * u); }   // (by day) a tall needle beside the column: its pod stays out of the column's zone
    const bw = Math.max(3.4 * u, h * 0.03), ww = Math.max(1.3 * u, h * 0.009);
    const g = (inner) => hazy ? `<g opacity=".5">${inner}</g>` : inner;
    let m = (D ? "" : `<ellipse cx="${f(cx)}" cy="${f(py + R * 0.1)}" rx="${f(R * 1.9)}" ry="${f(R * 0.95)}" fill="url(#fv-ga)" opacity=".55"/>`) +
      `<path d="M${f(cx - bw)},${f(b)}C${f(cx - ww * 1.3)},${f(b - h * 0.2)} ${f(cx - ww)},${f(b - h * 0.4)} ${f(cx - ww)},${f(py)}H${f(cx + ww)}C${f(cx + ww)},${f(b - h * 0.4)} ${f(cx + ww * 1.3)},${f(b - h * 0.2)} ${f(cx + bw)},${f(b)}Z" fill="url(#fv-ns)"/>`;
    if (v === 2) { // ringed sphere pod
      const r0 = R * 0.56;
      m += `<circle cx="${f(cx)}" cy="${f(py - r0 * 0.2)}" r="${f(r0)}" fill="${POD}"/><path d="M${f(cx - r0 * 0.92)},${f(py + r0 * 0.1)}A${f(r0)},${f(r0)} 0 0 0 ${f(cx + r0 * 0.92)},${f(py + r0 * 0.1)}Z" fill="${PODs}"/>` +
        `<ellipse cx="${f(cx)}" cy="${f(py - r0 * 0.1)}" rx="${f(R)}" ry="${f(R * 0.2)}" fill="${D ? "#2a3690" : INK}" fill-opacity=".85" stroke="${POD}" stroke-width="${f(Math.max(1, R * 0.05))}"/>` +
        `<path d="M${f(cx - R * 0.8)},${f(py - r0 * 0.1)}H${f(cx + R * 0.8)}" fill="none" stroke="${D ? CY : AMB}" stroke-width="${f(R * 0.13)}" stroke-dasharray="${f(R * 0.13)} ${f(R * 0.09)}"/>`;
    } else {
      m += `<path d="M${f(cx - R)},${f(py)}Q${f(cx - R * 0.5)},${f(py + R * 0.46)} ${f(cx - ww * 2.4)},${f(py + R * 0.62)}H${f(cx + ww * 2.4)}Q${f(cx + R * 0.5)},${f(py + R * 0.46)} ${f(cx + R)},${f(py)}Z" fill="${PODs}"/>` +
        `<path d="M${f(cx - R)},${f(py)}Q${f(cx - R * 0.92)},${f(py - R * 0.2)} ${f(cx - R * 0.5)},${f(py - R * 0.28)}Q${f(cx)},${f(py - R * 0.66)} ${f(cx + R * 0.5)},${f(py - R * 0.28)}Q${f(cx + R * 0.92)},${f(py - R * 0.2)} ${f(cx + R)},${f(py)}Z${v === 1 ? `M${f(cx - R * 0.15)},${f(py - R * 0.4)}V${f(py - R * 0.72)}H${f(cx + R * 0.15)}V${f(py - R * 0.4)}Z` : ""}" fill="${POD}"/>` +
        `<path d="M${f(cx - R * 0.9)},${f(py)}H${f(cx + R * 0.9)}" fill="none" stroke="${PODw}" stroke-width="${f(R * 0.14)}" stroke-dasharray="${f(R * 0.14)} ${f(R * 0.085)}"/>`;
      if (v === 1) m += `<path d="M${f(cx - R * 0.56)},${f(py - R * 0.82)}Q${f(cx)},${f(py - R * 1.3)} ${f(cx + R * 0.56)},${f(py - R * 0.82)}Q${f(cx)},${f(py - R * 0.5)} ${f(cx - R * 0.56)},${f(py - R * 0.82)}Z" fill="${PERI}" stroke="${AMB}" stroke-opacity=".8" stroke-width="${f(Math.max(0.8, R * 0.05))}"/>`;
    }
    m += `<path d="M${f(cx)},${f(py - R * (v === 2 ? 0.7 : v === 1 ? 1.06 : 0.45))}V${f(t)}" fill="none" stroke="${POD}" stroke-width="${f(Math.max(1.1, 0.9 * u))}" stroke-linecap="round"/>`;
    if (D) return hazy ? [g(m), ""] : [m + `<circle cx="${f(cx)}" cy="${f(t)}" r="${f(1.7 * u)}" fill="${CORAL}"/>`, ""];   // by day the beacon is off: a plain coral tip
    const bead = (cls) => `<circle${cls ? ` class="fv-bead" style="animation-delay:-${f((cx * 0.013) % 4)}s"` : ""} cx="${f(cx)}" cy="${f(t)}" r="${f(1.9 * u)}" fill="${AMB}"/>`;
    return hazy ? [g(m), ""] : [m, bead(true)];   // -> [static art, blinking bead]
  };

  // ---------- turbine (hub at top, base y = ground) ----------
  const turbine = (cx, hpx, dur, delay, op) => {
    const b = rY(1, cx) + 3;
    if (D && cx + hpx * 0.44 > zL && cx - hpx * 0.44 < zR && b - zB - 3 > 30) hpx = Math.min(hpx, (b - zB - 3) / 1.45);   // (by day) blade tips stay below the column's zone
    const L = hpx * 0.44, y = b - hpx, w = Math.max(1, hpx * 0.02), LAVd = D ? "#f6f3ff" : LAV;
    let blades = "";                                       // three blades in one path (the invisible circle keeps the fill-box centred on the hub)
    for (let i = 0; i < 3; i++) { const c = Math.cos(i * 2.0944), n = Math.sin(i * 2.0944), q = (x, y) => `${f((x * c - y * n) * L)},${f((x * n + y * c) * L)}`; blades += `M0,0C${q(0.09, -0.2)} ${q(0.07, -0.7)} ${q(0, -1)}C${q(-0.035, -0.7)} ${q(-0.05, -0.2)} 0,0Z`; }
    return [`<path d="M${f(cx - w * 1.5)},${f(b)}L${f(cx - w * 0.6)},${f(y)}H${f(cx + w * 0.6)}L${f(cx + w * 1.5)},${f(b)}Z" fill="${LAVd}" opacity="${op}"/>`,
      `<g transform="translate(${f(cx)} ${f(y)})" opacity="${op}"><g class="fv-spin" style="animation-duration:${dur}s;animation-delay:-${delay}s"><circle r="${f(L)}" fill="none"/><path d="${blades}" fill="${D ? "#fff" : CREAM}"/><circle r="${f(w * 2)}" fill="${LAV}"/></g></g>`];   // -> [mast, rotor]
  };

  // ---------- place the city ----------
  const hc = (lo, hi, tlo, thi) => tight ? [tlo, thi] : [lo, hi];   // tight layouts keep the towers low so the needle pods stand proud
  const cfgFar = { u: uM, ridge: 0, sink: 5, wMin: P ? 20 : 24, wMax: P ? 34 : 46, gapMin: 3, gapMax: 26, hFree: [0.42, 0.8], hCap: hc(0.55, 1, 0.42, 0.74), simple: true };
  const cfgBack = { u: uM, ridge: 1, sink: 2, wMin: P ? 26 : 32, wMax: P ? 44 : 60, gapMin: -1, gapMax: 8, hFree: [0.28, 0.58], hCap: hc(0.55, 0.98, 0.36, 0.6) };
  const cfgFront = { u: uM, ridge: 1, sink: 5, wMin: P ? 22 : 26, wMax: P ? 40 : 52, gapMin: 1, gapMax: 12, hFree: [0.12, 0.28], hCap: hc(0.28, 0.6, 0.2, 0.4) };
  const noPad = (x0, x1) => x1 > padX - (padW + 5) * kr && x0 < padX + (padW + 5) * kr;
  const farSkip = (x0, x1) => x1 > pxOf(596) && x0 < pxOf(838);
  // foreground vignettes: plan the nearest ridge first, so the skyline can leave them clean backdrops
  const L0 = 8 * uN, L1 = bandL - 8 * uN, R0 = bandR + 10 * uN, R1 = W - 6 * uN;
  const plan = (x0, x1, items) => { // items: [key, width, order]; keeps (in priority order) what fits, then spreads it in spatial order
    let tot = 0; const keep = [];
    for (const it of items) if (tot + it[1] * uN <= x1 - x0 + 0.5) { keep.push(it); tot += it[1] * uN; }
    keep.sort((p, q) => p[2] - q[2]);
    const gap = keep.length > 1 ? Math.min((x1 - x0 - tot) / (keep.length - 1), 46 * uN) : 0;
    let x = x0 + (x1 - x0 - tot - gap * (keep.length - 1)) / 2; const out = {};
    for (const it of keep) { out[it[0]] = x; x += it[1] * uN + gap; }
    return out;
  };
  const leftOfPad = (x1) => plan(L0, x1, [["point", 60, 2], ["port", 80, 1], ["scope", 44, 0]]);   // the pointing pair first: it must always be there
  let slotsL = P ? plan(L0 - 4 * uN, L1 + 6 * uN, [["point", 60, 0]]) : tight ? plan(L0, L1, [["point", 60, 0]]) : leftOfPad(padX - (padW + 4) * kr - 10 * uN);
  if (slotsL.point == null) slotsL = leftOfPad(padX - (padW + 1) * kr);
  if (!tight) Object.assign(slotsL, plan(padX - 2 * uN, L1, [["desk", 28, 0]]));
  const slots = Object.assign(slotsL, P ? plan(R0 - 4 * uN, R1 + 4 * uN, [["build", 84, 0]]) : plan(R0, R1, [["build", 112, 0], ["wheel", 84, 1], ["hub", 116, 2], ["garden", 80, 3]]));
  {
    const fl = row(-6, bandL + 30, cfgFar, rng(5), farSkip), fr = row(bandR - 30, W + 6, cfgFar, rng(9), farSkip);
    far += (D ? renderRowD(fl, 0, 1) : renderRow(fl, uM, "#6a63bd", "none", 0.34, 1, 0.5))[0] + (D ? renderRowD(fr, 0, 2) : renderRow(fr, uM, "#6a63bd", "none", 0.34, 2, 0.5))[0];
    if (!tight) far += (Lz > 250 ? needle(Lz * 0.7, 0.72, 0, true)[0] : "") + needle(RzX + Rw * 0.38, 0.8, 2, true)[0];
  }
  // (by day) the summit's sunlit face: the low sun stands to the right. It starts under the amber summit cap (its top
  // edge is the cap's lower edge, from the cap's foot on the ridge [748,52] to its lowest point [721,60]: the page paints the
  // cap before this layer, and the whole cap shows, as at night). Its left edge runs straight down across the
  // glide-way tunnel's height (grid y 100..172), so the tunnel's cover can be painted in the same two colours.
  const litX = pxOf(728);
  if (D) mid += `<path d="M${[[721, 60], [728, 100], [728, 172], [712, 214], [742, 290], [730, 428], [888, 428], [898, 300], [880, 200], [748, 52], [733, 45]].map((p) => f(pxOf(p[0])) + "," + f(yOf(p[1]))).join("L")}Z" fill="${LITFACE}"/>`;
  let needles, turbines;                                   // needle: [x, height share, variant]; turbine: [x, seconds per turn, phase, size]
  if (tight) {
    const span = W - bandR, nl0 = padX + (padW + 5) * kr, nl1 = bandL - 5;
    needles = span > 300 ? [[0.23, 0.7, 1], [0.47, 1, 2], [0.7, 0.84, 0], [0.92, 0.6, 1]].map((n) => [bandR + span * n[0], n[1], n[2]]) : [[bandR + span * 0.44, 1, 2], [bandR + span * 0.83, 0.7, 1]];
    turbines = span > 300 ? [[bandR + 26, 21, 9, 0.6], [bandR + span * 0.585, 17, 3, 0.4]] : [[bandR + 9, 19, 7, 0.5]];
    if (nl1 - nl0 > 26 * uM) needles.unshift([(nl0 + nl1) / 2 - 3, 0.97, 0]);
  } else {
    needles = [[Lz * 0.11, 0.64, 1], [Lz * 0.43, 0.9, 0], [RzX + Rw * 0.2, 0.72, 2], [RzX + Rw * 0.56, 1, 0], [RzX + Rw * 0.9, 0.56, 1]];
    // a short needle under the phone mockup, in the gap between two vignettes
    if (slots.wheel != null && slots.hub != null && slots.hub - (slots.wheel + 84 * uN) > 24 * uM && (slots.wheel + 84 * uN + slots.hub) / 2 + 2 * uN < RzX - 6 * uM) needles.push([(slots.wheel + 84 * uN + slots.hub) / 2 + 2 * uN, 1, 1]);
    turbines = [[bandL - 12, 17, 3, 0.72], [bandR + 26, 21, 9, 0.72], [RzX + Rw * 0.735, 15, 5, 0.72]];
  }
  // the delivery drone hovers left of the wheelchair vignette: no needle or turbine may stand right behind it
  const droneX = !P && slots.wheel != null ? slots.wheel - 12 * uN : null;
  if (droneX != null) for (const list of [needles, turbines]) for (const n of list) if (Math.abs(n[0] - droneX) < 36 * uN) n[0] = droneX + (n[0] < droneX ? -38 : 38) * uN;
  {
    const bl = row(-8, bandL - 4, cfgBack, rng(21), null), br = row(bandR + 4, W + 8, cfgBack, rng(33), null);
    for (const r of D ? [renderRowD(bl, 1, 1), renderRowD(br, 1, 2)] : [renderRow(bl, uM, "url(#fv-tb)", lav(0.28), 0.6, 1), renderRow(br, uM, "url(#fv-tb)", lav(0.28), 0.6, 2)]) { mid += r[0]; midA0 += r[1]; }
    for (const n of needles) { const r = needle(n[0], n[1], n[2], false); midS1 += r[0]; midA3 += r[1]; }
    const fl = row(-4, bandL - 10, cfgFront, rng(47), noPad), fr = row(bandR + 10, W + 4, cfgFront, rng(58), null);
    for (const r of D ? [renderRowD(fl, 2, 3), renderRowD(fr, 2, 4)] : [renderRow(fl, uM, "url(#fv-tf)", lav(0.34), 0.9, 3), renderRow(fr, uM, "url(#fv-tf)", lav(0.34), 0.9, 4)]) { midS1 += r[0]; midA1 += r[1]; }
    for (const t of turbines) { const r = turbine(t[0], clamp(rY(1, t[0]) - ceilAt(t[0]) - 4, 46 * uM, 150 * uM) * t[3], t[1], t[2], 0.9); midS2 += r[0]; midA3 += r[1]; }
  }

  // ====================================================================
  // GLIDE-WAY: an elevated rail that tunnels through the mountain (mid layer).
  // Right-bound pods ride on top of the beam, left-bound pods hang beneath it.
  // ====================================================================
  {
    const gyOf = (y) => (y - yOf(0)) / s;
    // grid x of the summit ridge's flank at grid height gy (dir -1: left of the summit, +1: right) -- from a.ridgeY
    const flankX = (gy, dir) => { let g = 720; while (Math.abs(g - 720) < 420 && a.ridgeY(1, g + dir * 4) < gy) g += dir * 4; let lo = g, hi = g + dir * 4; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (a.ridgeY(1, m) < gy) lo = m; else hi = m; } return (lo + hi) / 2; };
    // tunnel portals: taller than a pod above and below the beam; everything between them is inside the mountain
    const y1 = yT - 14.5 * kp, y2 = yT + 14.5 * kp, prx = 6 * kp, pry = 14.5 * kp;
    const xpL = pxOf(flankX(gyOf(y1), -1)) + 3 * kp, xpR = pxOf(flankX(gyOf(y1), 1)) - 3 * kp;
    let py = "";
    const step = 58 * kp;
    for (let x = xpL - step * 0.8; x > -10; x -= step) py += `M${f(x)},${f(yT)}V${f(rY(1, x) + 2)}`;
    for (let x = xpR + step * 0.8; x < W + 10; x += step) py += `M${f(x)},${f(yT)}V${f(rY(1, x) + 2)}`;
    midS2 += `<path d="${py}" fill="none" stroke="${D ? "rgba(255,255,255,.6)" : lav(0.4)}" stroke-width="${f(1.6 * kp)}"/>` +
      `<path d="M-10,${f(yT)}H${f(xpL)}M${f(xpR)},${f(yT)}H${f(W + 10)}" fill="none" stroke="${D ? "#fff" : LAV}" stroke-opacity="${D ? ".9" : ".62"}" stroke-width="${f(1.8 * kp)}"/>` +
      `<path d="M-10,${f(yT)}H${f(xpL - prx)}M${f(xpR + prx)},${f(yT)}H${f(W + 10)}" fill="none" stroke="${AMB}" stroke-opacity=".75" stroke-width="${f(1.1 * kp)}" stroke-dasharray="${f(2 * kp)} ${f(12 * kp)}"/>` +
      `<path d="M${f(xpL)},${f(y1)}A${f(prx)},${f(pry)} 0 0 0 ${f(xpL)},${f(y2)}ZM${f(xpR)},${f(y1)}A${f(prx)},${f(pry)} 0 0 1 ${f(xpR)},${f(y2)}Z" fill="${INK}" fill-opacity=".9" stroke="${lav(0.7)}" stroke-width="${f(Math.max(1.2, 1.1 * kp))}" stroke-linejoin="round"/>`;
    const M = 30 * kp, span = W + 2 * M;
    css.push(`@keyframes fv-gR{from{transform:translateX(${f(-M)}px)}to{transform:translateX(${f(W + M)}px)}}`, `@keyframes fv-gL{from{transform:translateX(${f(W + M)}px)}to{transform:translateX(${f(-M)}px)}}`);
    const pod = (frac, right, dur, fill) => { const x0 = -M + frac * span; return `<g class="fv-veh" transform="translate(${f(x0)} 0)" style="animation-name:fv-g${right ? "R" : "L"};animation-duration:${dur}s;animation-delay:-${f(dur * (right ? frac : 1 - frac))}s"><use href="#fv-pod" fill="${fill}" transform="translate(0 ${f(yT)}) scale(${f(right ? kp : -kp)} ${f(right ? kp : -kp)})"/></g>`; };
    midA2 += (P ? [[0.2, 1, 26, CREAM], [0.86, 0, 34, LAV]] : [[0.14, 1, 34, CREAM], [0.74, 1, 34, PERI], [0.9, 0, 44, LAV], [0.2, 0, 44, CORAL]]).map((p) => pod(p[0], p[1], p[2], p[3])).join("");
    // the mountain swallows the pods at the portals' vertical edges
    midS3 += `<path d="M${f(xpL)},${f(y1 - 1)}H${f(D ? litX : xpR)}V${f(y2 + 1)}H${f(xpL)}Z" fill="${RIDGE1}"/>` +
      (D ? `<path d="M${f(litX)},${f(y1 - 1)}H${f(xpR)}V${f(y2 + 1)}H${f(litX)}Z" fill="${LITFACE}"/>` : "");
  }

  // ====================================================================
  // SKY LANES: flying pods that come in over the towers and land behind the skyline (far layer:
  // they sink behind the towers, and finally behind the summit ridge itself -- never fading in open sky)
  // ====================================================================
  if (!tight) {
    const flyer = (id, xEdge, xa, xb, yl, dur, delay, fill, rev) => {
      const dir = xb > xEdge ? 1 : -1, k = uM * 1.25, d = xb - xa, yh = rY(1, xb) + 16 * k, dy = yh - yl, rot = dir * 14;
      css.push(`@keyframes fv-fl${id}{0%{transform:translate(${f(xEdge)}px,${f(yl)}px) rotate(0deg)}52%{transform:translate(${f(xa)}px,${f(yl)}px) rotate(0deg)}66%{transform:translate(${f(xa + d * 0.42)}px,${f(yl + dy * 0.16)}px) rotate(${f(rot)}deg)}86%{transform:translate(${f(xa + d * 0.84)}px,${f(yl + dy * 0.66)}px) rotate(${f(rot)}deg)}100%{transform:translate(${f(xb)}px,${f(yh)}px) rotate(${f(rot * 0.4)}deg)}}`);
      const fx = dir * (rev ? -1 : 1);
      const x0 = xEdge + (xa - xEdge) * 0.62;
      return `<g class="fv-veh" transform="translate(${f(x0)} ${f(yl)})" style="animation-name:fv-fl${id};animation-duration:${dur}s;animation-delay:-${f(delay)}s${rev ? ";animation-direction:reverse" : ""}"><use href="#fv-fly" fill="${fill}" transform="scale(${f(fx * k)} ${f(k)})"/></g>`;
    };
    const gl = rY(1, Lz * 0.5), al = gl - freeTop, gr = rY(1, RzX + Rw * 0.5), ar = gr - freeTop;
    farA += flyer(1, -50, Lz * 0.16, Lz * 0.52, gl - al * 0.8, 23, 5, CREAM, false) +     // both stay left of the rocket's climb-out
      flyer(2, -50, Lz * 0.06, Lz * 0.3, gl - al * 0.62, 29, 21, CORAL, true) +
      // (by day, where no mockup stands between the column and the right-hand sky, they land clear of the column's zone)
      flyer(3, W + 50, RzX + Rw * 0.74, D ? Math.max(RzX + Rw * 0.36, zR + 34 * uM) : RzX + Rw * 0.36, gr - ar * 0.86, 25, 12, LAV, false) +
      flyer(4, W + 50, RzX + Rw * 0.5, D ? Math.max(RzX + Rw * 0.12, zR + 34 * uM) : RzX + Rw * 0.12, gr - ar * 0.6, 31, 3, WARM, true);
  }

  // ====================================================================
  // ROCKET TO THE MOON (mid layer, in front of the skyline)
  // ====================================================================
  {
    const gy = rY(1, padX) + 4;
    // the pad tower is tall enough that the glide-way passes behind it, below the rocket
    const hp = Math.max(26 * kr, gy - yT + 16 * kp) / kr, padTop = gy - hp * kr;
    const P0 = { x: padX, y: padTop - 18 * kr };
    // It flies TO the moon: a curving climb that ends, much smaller, on the disc's face at the moon base.
    //  gutter: straight up from the pad, then over to the left onto the face;
    //  corner / cap: up the narrow gutter beside the column, then into the limb at the top;
    //  low: the moon stands right behind the pad -- a low fly-away: a short lift, then it banks over and recedes, dwindling,
    //       to the base on the top of the limb. It never climbs far (the page's content is above) and never noses down:
    //       the apex is at most 24 px above the start, the final settle a few px, and the heading stays under 80 degrees.
    const P3 = moonBase, mk = moon.kind;
    let P1, P2;
    if (mk === "low") {
      const apex = Math.max(Math.min(P0.y - 24, P3.y - 6), P3.y - 16);
      let lo = apex - 80, hi = apex;                        // the control height that puts the curve's top exactly at `apex`
      for (let i = 0; i < 16; i++) { const c = (lo + hi) / 2; let top = 1e9; for (let j = 1; j < 24; j++) { const t = j / 24, m = 1 - t; top = Math.min(top, m * m * m * P0.y + 3 * m * t * c + t * t * t * P3.y); } if (top < apex) lo = c; else hi = c; }
      P1 = { x: P0.x, y: hi }; P2 = { x: P0.x + (P3.x - P0.x) * 0.46, y: hi };
    } else if (tight) { P1 = { x: Lz * 0.44, y: P0.y - (P0.y - P3.y) * 0.27 }; P2 = { x: Lz * 0.5, y: P3.y + (P0.y - P3.y) * 0.34 }; }
    else { P1 = { x: P0.x + (P0.x - P3.x) * 0.08, y: P0.y - (P0.y - P3.y) * 0.58 }; P2 = { x: P3.x + (P0.x - P3.x) * 0.6, y: P3.y + (P0.y - P3.y) * 0.05 }; }
    let up = 0;   // (by day, where the line leans towards the moon from the pad: it still stands and lifts off upright, and pitches over in the first `up` of the flight)
    const B = (t) => { const m = 1 - t; return { x: m * m * m * P0.x + 3 * m * m * t * P1.x + 3 * m * t * t * P2.x + t * t * t * P3.x, y: m * m * m * P0.y + 3 * m * m * t * P1.y + 3 * m * t * t * P2.y + t * t * t * P3.y }; };
    const ang = (t) => { const m = 1 - t; const dx = 3 * m * m * (P1.x - P0.x) + 6 * m * t * (P2.x - P1.x) + 3 * t * t * (P3.x - P2.x), dy = 3 * m * m * (P1.y - P0.y) + 6 * m * t * (P2.y - P1.y) + 3 * t * t * (P3.y - P2.y); const an = clamp(Math.atan2(dx, -dy) * 180 / Math.PI, -78, 78); return up ? an * Math.min(1, t / up) : an; };
    const shrink = (t) => mk === "low" ? 1 - 0.84 * Math.pow(t, 0.8) : 1 - 0.7 * t;   // it recedes, all the way to the moon
    const pose = (t) => { const p = B(t); return `translate(${f(p.x)}px,${f(p.y)}px) rotate(${f(ang(t))}deg) scale(${Math.round(shrink(t) * 100) / 100})`; };
    const T = 32, N = 16, kf = [], low = `translate(${f(P0.x)}px,${f(P0.y + 46 * kr)}px) rotate(0deg) scale(1)`;
    // (by day) the rocket is the one bright thing that climbs past the page's content. Where it would cross a text zone
    // (the column grown by 14 px, the corner buttons) it is built a little smaller -- still standing on its deck -- and
    // flies a slightly different line to the same moon base: it keeps lower in the phones' low fly-away, leans towards
    // the moon sooner where it climbs a gutter beside the column, and stays in the gutter until it is above the column
    // on portrait tablets. kq is the largest size that clears the zones by 2 px along the whole flight (sampled as the
    // browser tweens it), with the gentlest change of line that allows it.
    // Where the pad stands under the column's own edge, or within a rocket's width of it, nothing clears the zone: there
    // it is as small as it may be (64%) on the line that spends the least time in the zone.
    let kq = 1;
    if (D) {
      const body = [[0, -24.5], [3.7, -19.8], [-3.7, -19.8], [5.8, -14.5], [-5.8, -14.5], [7.6, -8], [-7.6, -8], [7.6, 5], [-7.6, 5], [7.6, 17.4], [-7.6, 17.4], [13.6, 18.1], [-13.6, 18.1], [10.4, 11.5], [-10.4, 11.5]];   // its outline, in rocket units
      const fire = [[6, 30], [-6, 30], [9.5, 27], [-9.5, 27], [7, 36], [-7, 36], [0, 41], [4, 44], [-4, 44], [0, 56]];   // (as far as the flame and its glow are bright)
      const inZone = (x, y) => (x > zL - 2 && x < zR + 2 && y > zT - 2 && y < zB + 2) || (x > W - 122 && y < 72);
      const hits = (q, all) => {   // how many of the sampled moments have a point of it in a zone (all: count them all; else stop at the first)
        let c = 0;
        for (let n = 0; n < N; n++) for (let j = 0; j < 6; j++) {
          const u = j / 6, t0 = Math.pow(n / N, 1.55), t1 = Math.pow((n + 1) / N, 1.55), p0 = B(t0), p1 = B(t1);
          if (n === N - 1 && u > 0.8) continue;                        // (it has faded out by then)
          const x = p0.x + (p1.x - p0.x) * u, y = p0.y + (p1.y - p0.y) * u, an = (ang(t0) + (ang(t1) - ang(t0)) * u) * Math.PI / 180, co = Math.cos(an), si = Math.sin(an);
          const s0 = Math.round(shrink(t0) * 100) / 100, sc = s0 + (Math.round(shrink(t1) * 100) / 100 - s0) * u;
          for (const pt of n === 0 && j === 0 ? body : body.concat(fire)) {
            const lx = pt[0] * kr * q * sc, ly = (18 * kr * (1 - q) + pt[1] * kr * q) * sc;
            if (inZone(x + lx * co - ly * si, y + lx * si + ly * co)) { if (!all) return 1; c++; break; }
          }
        }
        return c;
      };
      const o1 = { x: P1.x, y: P1.y }, o2 = { x: P2.x, y: P2.y }, set = (x1, y1, x2, y2) => { P1.x = x1; P1.y = y1; P2.x = x2; P2.y = y2; };
      const lines = mk === "low" ? [0, 4, 8, 12, 16, 20, 24, 28, 32].map((dy) => () => { const c = Math.min(o1.y + dy, P0.y - 4); set(o1.x, c, o2.x, c); })
        : !tight ? [0, 0.045, 0.09, 0.13].map((d) => () => { up = d ? 0.06 : 0; set(d ? P0.x - d * (P0.y - o1.y) : o1.x, o1.y, o2.x, o2.y); })   // (a lean of at most 7 degrees)
          // (portrait tablets: up the gutter, further and further to its outer side, turning to the moon only above the column;
          // it still lifts off upright: the first control point leans it by 8 degrees at most)
          : [() => {}].concat([0.45, 0.15, -0.3, -0.9].map((d) => () => { const g = zL - 3; set(Math.max(Math.min(o1.x, g * 0.45), P0.x - 0.14 * (P0.y - o1.y)), o1.y, Math.min(o2.x, g * d), Math.min(o2.y, Math.max(P3.y + 24, zT - 50))); }));
      // every size (from full down to 64%, in steps of 3%) with every line, the least change first: a step of size weighs as a step of line
      const tries = []; for (let i = 0; i <= 12; i++) lines.forEach((line, j) => tries.push([i + j, i, line]));
      tries.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      let ok = false;
      for (const t of tries) { t[2](); if (!hits(1 - t[1] * 0.03)) { kq = Math.round((1 - t[1] * 0.03) * 100) / 100; ok = true; break; } }
      if (!ok) {
        // nothing clears the zone (the pad stands under, or within a rocket's width of, the column's edge): the smallest
        // size, on the line that spends the least time in the zone
        let best = 1e9; kq = 0.64;
        for (const line of lines) { line(); const c = hits(kq, true); if (c < best) { best = c; ok = line; } }
        ok();
      }
    }
    kf.push(`0%,7%{transform:${pose(0)};opacity:1}`);
    for (let n = 1; n <= N; n++) { const v = n / N, t = Math.pow(v, 1.55); kf.push(`${f(7 + v * 63)}%{transform:${pose(t)};opacity:${n === N ? 0 : n === N - 1 ? 0.6 : 1}}`); }
    // a fresh rocket is raised out of the pad tower (the clip below hides it while it is inside)
    kf.push(`71%{transform:${low};opacity:0}`, `73%{transform:${low};opacity:1}`, `90%,100%{transform:${pose(0)};opacity:1}`);
    css.push(`@keyframes fv-rk{${kf.join("")}}`, `@keyframes fv-burn{0%,5%{opacity:0}8%,69%{opacity:1}70%,100%{opacity:0}}`,
      `.fv-rk{animation:fv-rk ${T}s linear infinite}.fv-burn{animation:fv-burn ${T}s linear infinite}`,
      `.fv-flick{transform-box:fill-box;transform-origin:50% 0%;animation:fv-flick 1.1s ease-in-out infinite alternate}@keyframes fv-flick{from{transform:scaleY(.84)}to{transform:scaleY(1.08)}}`);
    const ts = 0.5, tp = Math.pow(ts, 1.55), sp = B(tp);
    const rocket = `<g class="fv-burn"><path d="M-5.6,17Q-7.6,58 0,96Q7.6,58 5.6,17Z" fill="url(#fv-ex)"/><circle cy="27" r="16" fill="url(#fv-ga)"/><path class="fv-flick" d="M-5,17Q-4,34 0,49Q4,34 5,17Z" fill="${AMB}"/><path d="M-2.4,17Q-1.7,26 0,33Q1.7,26 2.4,17Z" fill="${WARM}"/></g>` +
      `<path d="M-7,5L-13.5,18L-7,15ZM7,5L13.5,18L7,15Z" fill="${CORAL}"/>` +
      `<path d="M0,-24C6,-17 7.2,-8 7.2,2V17H-7.2V2C-7.2,-8 -6,-17 0,-24Z" fill="${CREAM}" stroke="#4a4599" stroke-width=".8"/>` +
      `<path d="M0,-24C3.6,-19.6 5.2,-15.6 6.2,-11.4H-6.2C-5.2,-15.6 -3.6,-19.6 0,-24Z" fill="${AMB}"/>` +
      `<circle cy="-3.4" r="3" fill="${INK}" stroke="${CY2}" stroke-width="1.3"/><path d="M-7.2,8.4H7.2" stroke="${PERI}" stroke-width="2.2"/>`;
    // gantry
    midS3 += (tight ? "" : `<path transform="translate(${f(padX)} ${f(padTop)}) scale(${f(kr)})" d="M-15.4,0V-37M-11.8,0V-37M-15.4,-1L-11.8,-7L-15.4,-13L-11.8,-19L-15.4,-25L-11.8,-31L-15.4,-37M-11.8,-13H-7.4M-11.8,-28H-6.2" fill="none" stroke="${D ? "rgba(255,255,255,.85)" : lav(0.75)}" stroke-width="1"/>`) +
      // pad tower: the rocket stands on its deck; a fresh one is raised out of it (see the clip below)
      `<g transform="translate(${f(padX)} ${f(gy)}) scale(${f(kr)})"><path d="M${-(padW + 3)},1.5L${-padW},${f(-hp)}H${padW}L${padW + 3},1.5Z" fill="${D ? "#958fe6" : "#48438f"}" stroke="${D ? "rgba(255,255,255,.6)" : lav(0.5)}" stroke-width=".7"/><path d="M${-(padW + 1.6)},${f(-hp)}H${padW + 1.6}" stroke="${LAV}" stroke-width="1.8" stroke-linecap="round"/><path d="M${-(padW - 3.4)},${f(-hp + 6.4)}H${padW - 3.4}M${-(padW - 2.8)},${f(-hp + 13)}H${padW - 2.8}" fill="none" stroke="${D ? GLASS2 : AMB}" stroke-opacity=".9" stroke-width="2.7" stroke-dasharray="3.2 2.1"/>${P ? "" : `<path d="M${-(padW - 1)},-4.6H${padW - 1}" stroke="${CY2}" stroke-opacity=".7" stroke-width="1.1" stroke-dasharray="4.6 3"/>`}</g>`;
    midA3 += (tight || D ? "" : `<circle class="fv-bead" cx="${f(padX - 13.6 * kr)}" cy="${f(padTop - 39.4 * kr)}" r="${f(1.6 * kr)}" fill="${AMB}"/>`) +
      // nothing of the rocket shows below the deck (a plain rectangle clip)
      `<clipPath id="fv-pc"><rect x="-60" y="-300" width="${f(W + 120)}" height="${f(padTop + 300)}"/></clipPath>` +
      `<g clip-path="url(#fv-pc)"><g class="fv-rk" transform="translate(${f(sp.x)} ${f(sp.y)}) rotate(${f(ang(tp))}) scale(${f(shrink(tp))})"><g transform="${kq < 1 ? `translate(0 ${f(18 * kr * (1 - kq))}) ` : ""}scale(${kq < 1 ? Math.round(kr * kq * 100) / 100 : f(kr)})">${rocket}</g></g></g>`;
  }

  // ====================================================================
  // FOREGROUND FIGURES (local units, feet at y = 0)
  // ====================================================================
  const eyes = (kind, cy, delay, cx) => {
    cx = cx == null ? 1 : cx;
    const d = kind === "happy" ? `M${cx - 5.4},${cy + 0.9}q1.9,-3.2 3.8,0M${cx + 1.6},${cy + 0.9}q1.9,-3.2 3.8,0`
      : kind === "up" ? `M${cx - 2.6},${cy - 1.8}h.01M${cx + 4.2},${cy - 1.8}h.01`
        : `M${cx - 3.4},${cy}h.01M${cx + 3.4},${cy}h.01`;
    return `<path class="fv-eye" style="animation-delay:-${delay}s" d="${d}" fill="none" stroke="${AMB}" stroke-width="${kind === "happy" ? 2 : 3.3}" stroke-linecap="round"/>`;
  };
  const arm = (d, cls) => `<path${cls ? ` class="${cls}"` : ""} d="${d}" fill="none" stroke="#8f89e6" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  // cairn-bot. kind: walk | roll | hover.  o: {eyes, delay, arms (markup), extra (markup), cheeks, tall (a third pebble)}
  const bot = (kind, o) => {
    const core = `<use href="#fv-bot"/>` + eyes(o.eyes || "dot", -27, o.delay || 0) +
      (o.cheeks ? `<path d="M-4.6,-24.3h.01M6.6,-24.3h.01" fill="none" stroke="${CORAL}" stroke-width="2.3" stroke-linecap="round"/>` : "") + (o.arms || "") + (o.extra || "");
    const body = o.tall ? `<rect x="-13" y="-11.6" width="26" height="12.6" rx="6" fill="${SHADE}"/><g transform="translate(0 -8.6)">${core}</g>` : core;
    if (kind === "walk") return `<path d="M-8.6,-1.7h5.2M3.4,-1.7h5.2" stroke="${SHADE}" stroke-width="3.6" stroke-linecap="round"/>` + body;
    if (kind === "roll") return `<circle cx="0" cy="-4.8" r="4.8" fill="${INK}" stroke="${PERI}" stroke-width="1.7"/><g transform="translate(0 -5.6)">${body}</g>`;
    return `<ellipse cx="0" cy="-.6" rx="9" ry="1.8" fill="#0b0b18" fill-opacity=".35"/><g class="fv-bob" style="animation-delay:-${o.delay || 0}s"><g transform="translate(0 -10)"><ellipse cx="0" cy="-1.4" rx="9.5" ry="3.6" fill="url(#fv-gc)"/>${body}</g></g>`;
  };
  // student, facing right.  o.face: undefined = eye + smile, "smile" = smile only (visor), false = none
  const person = (o) => {
    const hx = 0.8, hy = -46.6, hc = o.hairC || INK, sk = o.skin;
    let pre = "", post = "";
    const short = `M${hx - 5.9},${hy + 1.6}A6,6 0 0 1 ${hx + 5},${hy - 3.3}Q${hx + 1.5},${hy - 1.9} ${hx - 2},${hy - 2.1}Q${hx - 3.6},${hy + 0.6} ${hx - 5.9},${hy + 1.6}Z`;
    if (o.hair === "afro") pre = `<circle cx="${hx - 1.1}" cy="${hy - 1.9}" r="8.3" fill="${hc}"/>`;
    else if (o.hair === "long") pre = `<path d="M${hx - 6.2},${hy - 1}a6.2,6.2 0 0 1 11.6,-2.6l-3.2,1.6l-1.4,11h-6.6Z" fill="${hc}"/>`;
    else if (o.hair === "hijab") post = `<path d="M${hx - 7.4},${hy}a6.9,6.9 0 1 1 13.8,0q0,4.6 -2.6,7.2l2.6,5.6h-13l2.2,-5.4q-3,-2.6 -3,-7.4Z" fill="${hc}"/><ellipse cx="${hx + 1.9}" cy="${hy + 0.5}" rx="3.5" ry="4.3" fill="${sk}"/>`;
    else if (o.hair === "pony") post = `<path d="${short}M${hx - 4.6},${hy - 2.6}q-7,0 -6.2,9.4q2.6,-3.8 4.8,-4.6Z" fill="${hc}"/>`;
    else if (o.hair === "bun") post = `<path d="${short}${circ(hx - 4.9, hy - 6.3, 3)}" fill="${hc}"/>`;
    else if (o.hair === "cap") post = `<path d="M${hx - 5.8},${hy - 1.6}a5.9,5.9 0 0 1 11.2,-1.2l4.4,1v1.6h-15.4Z" fill="${hc}"/>`;
    else post = `<path d="${short}" fill="${hc}"/>`;
    const fx = o.hair === "hijab" ? hx + 0.5 : hx;
    if (o.face !== false) post += `<path d="${o.face === "smile" ? "" : `M${f(fx + 2.9)},${f(hy - 0.3)}h.01`}M${f(fx + 1.3)},${f(hy + 2.2)}q1.7,1.5 3.1,-.2" fill="none" stroke="#3f2a45" stroke-width="1.25" stroke-linecap="round"/>`;
    const st = (d, c, w, cls) => `<path${cls ? ` class="${cls}"` : ""} d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const upper = (o.pack ? `<rect x="-11.6" y="-39.6" width="7.2" height="15.6" rx="3.3" fill="${o.pack}"/>` : "") +
      (o.armB ? st(o.armB, o.shirt, 3.4) : "") +
      `<rect x="-6.4" y="-40.4" width="12.8" height="21.4" rx="5.4" fill="${o.shirt}"/>` + pre + `<circle cx="${hx}" cy="${hy}" r="5.6" fill="${sk}"/>` + post +
      (o.armF ? st(o.armF, o.shirt, 3.4, o.armC) : "") + (o.up || "");
    return (o.pre || "") + (o.legs !== "" ? st(o.legs || "M-2.6,-21L-3.2,-1.9M2.6,-21L3.4,-1.9", o.pants || INK, 4.7) : "") +
      (o.dy || o.lean ? `<g transform="translate(0 ${o.dy || 0}) rotate(${o.lean || 0} 0 -20)">${upper}</g>` : upper) + (o.post || "");
  };
  const SK = ["#f3cba8", "#d9a273", "#a8734d", "#e7b88d"];
  const tablet = (x, y, rot) => (D ? "" : `<circle cx="${x + 3}" cy="${y + 4}" r="10" fill="url(#fv-gc)"/>`) + `<rect x="${x}" y="${y}" width="6.4" height="9" rx="1.3" fill="${CY}" transform="rotate(${rot} ${x + 3} ${y + 4})"/>`;
  const tree = (h, r) => `<path d="M0,1V${-h}M0,${f(-h * 0.5)}l${f(r * 0.6)},${f(-r * 0.6)}" fill="none" stroke="#8f89e6" stroke-width="2.2" stroke-linecap="round"/><path d="${circ(0, -h - r * 0.6, r)}${circ(r * 0.8, -h + r * 0.1, r * 0.66)}${circ(-r * 0.75, -h + r * 0.2, r * 0.6)}" fill="${FOL}" stroke="${lav(0.4)}" stroke-width=".8"/><path d="M${f(-r * 0.4)},${f(-h - r)}h.01M${f(r * 0.5)},${f(-h - r * 0.3)}h.01M${f(-r * 0.8)},${f(-h + r * 0.1)}h.01M${f(r * 0.9)},${f(-h + r * 0.4)}h.01M${f(r * 0.1)},${f(-h - r * 0.2)}h.01" fill="none" stroke="${CORAL}" stroke-width="2.4" stroke-linecap="round"/>`;

  // place on the nearest ridge
  const put = (px, inner, flip, k) => { const sc = uN * (k || 1); return `<g transform="translate(${f(px)} ${f(rY(2, px) + 1.5)}) scale(${f(flip ? -sc : sc)} ${f(sc)})">${inner}</g>`; };

  // --- the cast ---
  const oPointer = { skin: SK[3], hair: "hijab", hairC: CORAL, shirt: CREAM, pants: D ? "#2f2b6e" : "#6d67c4", pack: AMB,
    armB: "M-2,-36L4,-28L9.6,-30", armF: "M4.6,-37L10.6,-47L15,-56.6", up: `<circle cx="15.6" cy="-58.2" r="1.9" fill="${SK[3]}"/>` + tablet(8.4, -35.6, -12) };
  const sPointer = person(oPointer);
  // (by day) students walking to class: a person with a walking pair of legs (as the girl on the trail)
  const walker = (o, col, delay) => `<path class="fv-legA" style="animation-delay:-${delay}s" d="M0,-21.4L0,-1.9" transform="rotate(15 0 -21.4)" stroke="${col}" stroke-width="4.7" stroke-linecap="round"/><path class="fv-legB" style="animation-delay:-${f(delay + 1.6)}s" d="M0,-21.4L0,-1.9" transform="rotate(-15 0 -21.4)" stroke="${col}" stroke-width="4.7" stroke-linecap="round"/><g class="fv-step">${person(Object.assign({}, o, { legs: "" }))}</g>`;
  const sScope = person({ skin: SK[2], hair: "afro", shirt: PERI, pants: INK, lean: 10, armF: "M4.4,-36.6L11,-39L16,-45.4" });
  const scope = `<path d="M26,-51L18,0M26,-51L35,0M26,-51V-3" fill="none" stroke="${lav(0.75)}" stroke-width="1.7" stroke-linecap="round"/><path d="M12.6,-42.6L43,-67" stroke="${LAV}" stroke-width="5.4" stroke-linecap="round"/><path d="M35,-60.6L44.4,-68.2" stroke="${CREAM}" stroke-width="8" stroke-linecap="round"/><circle class="fv-pulse" cx="46.6" cy="-70" r="2.6" fill="${CY}"/>`;
  const bLook = bot("roll", { eyes: "up", delay: 2, cheeks: true, arms: arm("M-12,-14q-4,3 -3,8") + arm("M11.6,-15.4L17,-24L19.6,-31", "fv-waveR") });
  const sKneel = person({ skin: SK[2], hair: "short", shirt: LAV, pants: D ? "#2f2b6e" : "#6d67c4", dy: 12.6, lean: 12, legs: "M2,-8.6L11,-12.6L11,-1.9M-2,-8.2L3.4,-1.9L-9,-1.9",
    armF: "M4.4,-36L13,-31.4L19.6,-34", armC: "fv-nudge", up: `<path class="fv-nudge" d="M19,-35.4L25.4,-40" stroke="${CREAM}" stroke-width="1.8" stroke-linecap="round"/><circle class="fv-pulse" cx="26.4" cy="-41" r="2.2" fill="${CY2}"/>` });
  const miniRocket = `<path d="M-10,0L-5.4,-8.6H5.4L10,0M-13,0H13" fill="none" stroke="${lav(0.8)}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M-7,-19L-13.4,-7.6L-7,-10.4Z" fill="${CORAL}"/><path d="M0,-52C5.6,-45.6 7.2,-37 7.2,-28V-9H-7.2V-28C-7.2,-37 -5.6,-45.6 0,-52Z" fill="${CREAM}"/><path d="M0,-52C3.6,-47.6 5.2,-43.6 6.2,-39.4H-6.2C-5.2,-43.6 -3.6,-47.6 0,-52Z" fill="${AMB}"/><circle cy="-31" r="2.9" fill="${INK}" stroke="${CY2}" stroke-width="1.3"/><path d="M-7.2,-21.4H7.2" stroke="${PERI}" stroke-width="2.2"/>`;
  // (by day the bot teaches: its flag becomes a pointer, tapping a hologram board that floats over the model rocket)
  const bFin = bot("walk", { eyes: "happy", delay: 1, arms: arm("M-12,-14q-4,3 -3,8") + `<g class="fv-waveR">${arm("M11.6,-15L19.4,-22.6")}${D ? `<path d="M18.8,-21.8L15.6,-61" stroke="${AMB}" stroke-width="1.8" stroke-linecap="round"/>` : `<path d="M18.4,-21.4L23.6,-34.4L27,-22.4Z" fill="${CORAL}"/>`}</g>` });
  const board = `<g class="fv-bob"><rect x="-20" y="-88" width="38" height="28" rx="3.4" fill="#f6f9ff" fill-opacity=".94" stroke="${CY2}" stroke-width="1.5"/><path d="M-15,-64.4L-1,-83.6L13,-64.4Z" fill="${PERI}"/><path d="M4,-65.4L-5.4,-70L2.4,-74.4L-2.2,-78.6" fill="none" stroke="${AMB}" stroke-width="1.7" stroke-dasharray=".1 3" stroke-linecap="round"/><path d="M-1,-83.6L-4,-79.4L-1.6,-80.4L-.4,-78.4L1.2,-80.2L2.6,-78.6Z" fill="${AMB}"/>` +
    // (phones have no campus hall: the clock at eight hangs on the board's corner)
    (P ? `<circle cx="17" cy="-87" r="6.2" fill="#fff" stroke="${AMB}" stroke-width="1.6"/><path d="M17,-87V-91.4M17,-87l-2.9,1.7" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>` : "") + `</g>`;
  const sTablet = person({ skin: SK[0], hair: "bun", shirt: CORAL, pants: INK, armF: "M4.4,-36L9,-29L13,-31",
    up: tablet(11.6, -38.6, -10) + (D ? "" : `<g class="fv-bob"><path d="M15,-76H33V-55H15Z" fill="${CY}" fill-opacity=".14" stroke="${CY}" stroke-opacity=".7" stroke-width=".9"/><path d="M24,-72.6C26.6,-69.6 27,-66 27,-63V-59.4H21V-63C21,-66 21.4,-69.6 24,-72.6ZM21,-61.6L18.6,-58.4M27,-61.6L29.4,-58.4" fill="none" stroke="${CY}" stroke-width="1.1" stroke-linejoin="round"/><path d="M16,-55L14.6,-44M32,-55L17.6,-44" stroke="${CY}" stroke-opacity=".25" stroke-width=".8"/></g>`) });
  const sPlant = person({ skin: SK[1], hair: "afro", shirt: AMB, pants: INK, armF: "M4.4,-36L10,-28.6L12.4,-23", post: `<path d="M13.4,-33L11.6,-1M9,-3.6h5.6l-1,5h-3.6Z" fill="${CREAM}" stroke="${CREAM}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>` });
  const bWater = bot("walk", { eyes: "happy", delay: 3.4, tall: true, arms: arm("M-12,-14q-4,3 -3,8") + `<g class="fv-tip">${arm("M11.6,-15L18,-19.6")}<path d="M17,-27.4h9.4v9h-9.4ZM26.4,-24.4L33.4,-28.6" fill="${AMB}" stroke="${AMB}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></g><path class="fv-water" d="M34.4,-27.6q3.4,4.4 4.4,11" fill="none" stroke="${CY2}" stroke-width="1.9" stroke-linecap="round" stroke-dasharray="0.1 3.6"/>` });
  const sWheel = person({ skin: SK[1], hair: "long", shirt: CREAM, pants: D ? "#2f2b6e" : "#6d67c4", dy: 9, legs: "M0,-12.4L10,-12.4L11.6,-2.6", face: "smile",
    pre: `<path d="M-7.6,-28V-9.6M-7.6,-27.6h-4" fill="none" stroke="${lav(0.8)}" stroke-width="2" stroke-linecap="round"/>`,
    armF: "M4.4,-36L12,-32L18.4,-37.6", up: `<path d="M-.6,-47.6h7.6" stroke="${CY2}" stroke-width="2.6" stroke-linecap="round"/>`,
    post: `<circle cx="-1.6" cy="-8.8" r="8.6" fill="${INK}" fill-opacity=".35" stroke="${LAV}" stroke-width="1.9"/><circle cx="-1.6" cy="-8.8" r="1.7" fill="${LAV}"/><circle cx="11.6" cy="-2.2" r="2.2" fill="${LAV}"/>` +
      // (by day she is on her way to class: no chart)
      (D ? "" : `<g class="fv-bob"><path d="M23,-64L45,-67V-41L23,-39Z" fill="${CY}" fill-opacity=".14" stroke="${CY}" stroke-opacity=".7" stroke-width=".9"/><path d="M26.6,-45L30.6,-52L34.6,-49L41,-60" fill="none" stroke="${CY}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="41" cy="-60" r="1.9" fill="${AMB}"/></g>`) });
  const bBooks = bot("hover", { eyes: "happy", delay: 1.6, cheeks: true, arms: arm("M10,-13L16,-9.6M-11,-13L-2,-8"), extra: `<path d="M12,-13.4h13M13,-17.6h11M12.6,-21.8h12" fill="none" stroke-width="3.7" stroke-linecap="round" stroke="${AMB}"/><path d="M13,-17.6h11" stroke="${CORAL}" stroke-width="3.7" stroke-linecap="round"/><path d="M12.6,-21.8h12" stroke="${CREAM}" stroke-width="3.7" stroke-linecap="round"/>` });
  const sLaptop = person({ skin: SK[0], hair: "pony", shirt: WARM, pants: INK, dy: 9.6, legs: "M0,-11.6L9,-11.6L10,-1.9",
    pre: `<path d="M-9,-11H9M-6,-11V0M6.6,-11V0" fill="none" stroke="${lav(0.75)}" stroke-width="2.1" stroke-linecap="round"/>`, armF: "M4.4,-36L9.4,-28L12.4,-26.6",
    post: (D ? "" : `<circle cx="14" cy="-20" r="10" fill="url(#fv-gc)"/>`) + `<path d="M8.6,-13.6h8.4" stroke="${LAV}" stroke-width="1.7" stroke-linecap="round"/><path d="M17,-13.8L19.6,-23.2" stroke="${CY}" stroke-width="2.3" stroke-linecap="round"/>` });
  // low solar carport with a charging pod, lights off (origin: left post), 80 wide
  const carport = `<path d="M3,0V-41M67,0V-50" fill="none" stroke="${lav(0.75)}" stroke-width="2.3" stroke-linecap="round"/><path d="M-5,-39.8L73,-50.6V-55.6L-5,-44.8Z" fill="${D ? "#3049c6" : "#35317a"}" stroke="${lav(0.6)}" stroke-width="1"/><path d="M10.6,-46.8v5M26.2,-49v5M41.8,-51.2v5M57.4,-53.4v5" stroke="${lav(0.45)}" stroke-width=".9"/>` +
    `<path class="fv-glint" style="--fv-dx:56px;--fv-dy:-7.8px" d="M-2,-45.6L15,-48" fill="none" stroke="${CY}" stroke-width="2" stroke-linecap="round" opacity=".85"/>` +
    `<use href="#fv-car0" fill="${LAV}" transform="translate(32 -3.4)"/><rect x="64.4" y="-25" width="5.2" height="12" rx="2" fill="${INK}" stroke="${CY2}" stroke-width="1"/><path class="fv-pulse" d="M64.4,-18Q58,-4 61.4,-9.4" fill="none" stroke="${CY2}" stroke-width="1.7" stroke-linecap="round"/><circle class="fv-pulse" cx="67" cy="-20" r="6" fill="url(#fv-gc)"/>`;
  // learning hub (origin: bottom-left), 112 wide, hh tall (it grows when the glide-way would otherwise pass through the bots on its roof)
  const hub = (hh) => {
    const bal = `<g transform="translate(21 -47.4) scale(.66)">${bot("walk", { eyes: "happy", delay: 4, arms: arm("M-12,-14q-4,3 -3,8") + arm("M11.6,-15.4L17,-24L19.6,-31", "fv-waveR") })}</g>`;
    return `<path d="M0,6V${f(-hh + 34)}Q0,${f(-hh)} 34,${f(-hh)}H98Q112,${f(-hh)} 112,${f(-hh + 14)}V6Z" fill="url(#fv-hb)" stroke="${lav(0.5)}" stroke-width="1"/>` +
      `<path d="M9,-3V-30Q9,-38 17,-38H38Q46,-38 46,-30V-3Z" fill="${AMB}" fill-opacity=".85"/><path d="M21.4,-38V-3M33.6,-38V-3M9,-21H46" fill="none" stroke="#2b2862" stroke-width="1.5"/>` +
      `<path d="M58,-30H104M58,-12H104${hh > 106 ? "M58,-66H104" : ""}" fill="none" stroke="${AMB}" stroke-opacity=".88" stroke-width="9" stroke-dasharray="10 4.4 10 4.4 10 30"/>` +
      `<path class="fv-tw" d="M58,-48H104" fill="none" stroke="${AMB}" stroke-opacity=".88" stroke-width="9" stroke-dasharray="10 18.8 10 4.4"/>` +
      `<circle class="fv-pulse" cx="82" cy="${f(-hh + 20)}" r="15" fill="url(#fv-gc)"/><path d="M75,${f(-hh + 26.4)}h14M76.4,${f(-hh + 20.4)}h11.2M78.4,${f(-hh + 14.6)}h7.2" fill="none" stroke="${CY}" stroke-width="4.2" stroke-linecap="round"/>` +
      bal + `<path d="M-7,-46.6H50V-42.6H-7Z" fill="#3d3987" stroke="${lav(0.55)}" stroke-width=".8"/><path d="M-5,-47V-57H48V-47M9,-57V-47M22,-57V-47M35,-57V-47" fill="none" stroke="${lav(0.6)}" stroke-width="1.1"/>` +
      `<g transform="translate(50 ${f(-hh + 1)})">${tree(10, 7)}</g>` +
      // two cairn-bots watching the sky together from the roof
      `<g transform="translate(78 ${f(-hh)}) scale(.56)">${bot("walk", { eyes: "up", delay: 2.6, arms: arm("M-12,-14q-4,3 -3,8M12,-14q5,2 8,-1") })}<g transform="translate(29 0) scale(-1 1)">${bot("walk", { eyes: "happy", delay: 0.7, cheeks: true, arms: arm("M-12,-14q-4,3 -3,8M12,-14q5,2 8,-1") })}</g><path class="fv-bob" d="M14.5,-52C8.5,-57 10.6,-63 14.5,-59.6C18.4,-63 20.5,-57 14.5,-52Z" fill="${CORAL}"/></g>`;
  };
  // (by day) the hub is the campus hall: doors open, blue glass, the cairn mark on a board, a clock at eight, a bell ringing
  const hubD = (hh) => {
    const bal = `<g transform="translate(21 -47.4) scale(.66)">${bot("walk", { eyes: "happy", delay: 4, arms: arm("M-12,-14q-4,3 -3,8") + arm("M11.6,-15.4L17,-24L19.6,-31", "fv-waveR") })}</g>`, y = (v) => f(-hh + v);
    return `<path d="M0,6V${y(34)}Q0,${y(0)} 34,${y(0)}H98Q112,${y(0)} 112,${y(14)}V6Z" fill="url(#fv-hb)" stroke="rgba(255,255,255,.75)" stroke-width="1"/>` +
      `<path d="M9,-3V-30Q9,-38 17,-38H38Q46,-38 46,-30V-3Z" fill="#2f2b78"/><path d="M9,-2.6V-33L1.6,-30.4V0ZM46,-2.6V-33L53.4,-30.4V0Z" fill="${AMB}"/>` +
      `<path d="M58,-30H104M58,-12H104M58,-48H104${hh > 106 ? "M58,-66H104" : ""}" fill="none" stroke="${GLASS}" stroke-opacity=".9" stroke-width="9" stroke-dasharray="10 4.4 10 4.4 10 30"/>` +
      `<path class="fv-tw" d="M58,-48H97" fill="none" stroke="#eaf6ff" stroke-width="9" stroke-dasharray="10 18.8 10 4.4"/>` +
      `<rect x="72" y="${y(8.6)}" width="29" height="23" rx="4" fill="#3d38a0" stroke="${AMB}" stroke-width="1.7"/><path d="M79.4,${y(26.6)}h14.6" fill="none" stroke="${CREAM}" stroke-width="4.6" stroke-linecap="round"/><path d="M83.6,${y(21)}h8.4" stroke="${CREAM}" stroke-width="4" stroke-linecap="round"/><path d="M85.4,${y(15.8)}h3.4" stroke="${CREAM}" stroke-width="3.6" stroke-linecap="round"/>` +
      `<circle cx="59.6" cy="${y(20)}" r="8.4" fill="#fff" stroke="${AMB}" stroke-width="1.9"/><path d="M59.6,${y(20)}V${y(14)}M59.6,${y(20)}l-3.7,2.2" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>` +
      bal + `<path d="M-7,-46.6H50V-42.6H-7Z" fill="#8a84e0" stroke="rgba(255,255,255,.6)" stroke-width=".8"/><path d="M-5,-47V-57H48V-47M9,-57V-47M22,-57V-47M35,-57V-47" fill="none" stroke="rgba(255,255,255,.8)" stroke-width="1.1"/>` +
      `<g transform="translate(46 ${y(1)})">${tree(10, 6.4)}</g>` +
      // the bell, in its little belfry on the roof
      `<path d="M59,${y(0)}V${y(-13)}M69,${y(0)}V${y(-13)}M56,${y(-12.6)}L64,${y(-20)}L72,${y(-12.6)}Z" fill="${CORAL}" stroke="${CORAL}" stroke-width="1.4" stroke-linejoin="round"/>` +
      `<path class="fv-bell" d="M64,${y(-11.6)}Q60.4,${y(-10.6)} 60.4,${y(-3.6)}H67.6Q67.6,${y(-10.6)} 64,${y(-11.6)}Z${circ(64, -hh + 2.6, 1.3)}" fill="${AMB}"/>` +
      `<g transform="translate(81 ${y(0)}) scale(.56)">${bot("walk", { eyes: "up", delay: 2.6, arms: arm("M-12,-14q-4,3 -3,8M12,-14q5,2 8,-1") })}<g transform="translate(29 0) scale(-1 1)">${bot("walk", { eyes: "happy", delay: 0.7, cheeks: true, arms: arm("M-12,-14q-4,3 -3,8M12,-14q5,2 8,-1") })}</g><path class="fv-bob" d="M14.5,-52C8.5,-57 10.6,-63 14.5,-59.6C18.4,-63 20.5,-57 14.5,-52Z" fill="${CORAL}"/></g>`;
  };
  // delivery drone (2-pebble bot with ring rotors and a parcel), origin at body bottom
  const drone = (delay) => `<g class="fv-bob" style="animation-delay:-${delay}s"><path d="M-10,-12L-19,-17M10,-12L19,-17" stroke="${PERI}" stroke-width="2.2" stroke-linecap="round"/><ellipse class="fv-rotor" cx="-20" cy="-19" rx="9" ry="2.3" fill="${LAV}" fill-opacity=".5" stroke="${LAV}" stroke-width=".9"/><ellipse class="fv-rotor" style="animation-delay:-.4s" cx="20" cy="-19" rx="9" ry="2.3" fill="${LAV}" fill-opacity=".5" stroke="${LAV}" stroke-width=".9"/>` +
    `<rect x="-11" y="-17" width="22" height="17" rx="8" fill="${LAV}"/><rect x="-8" y="-14" width="16" height="10.4" rx="5.1" fill="${INK}"/><rect x="-6" y="-23" width="12" height="6.6" rx="3.1" fill="${PERI}"/><path d="M0,-23L1.2,-27.6" stroke="${PERI}" stroke-width="1.5" stroke-linecap="round"/><circle cx="1.4" cy="-29.2" r="2.1" fill="${AMB}"/>` +
    `${eyes("happy", -8.8, delay, 0)}<path d="M-4,0V6M4,0V6" stroke="${PERI}" stroke-width="1.3"/><rect x="-7.4" y="6" width="14.8" height="11.4" rx="2" fill="${WARM}"/><path d="M0,6V17.4M-7.4,11.6H7.4" stroke="${CORAL}" stroke-width="1.7"/></g>`;

  // ---------- lay the vignettes out on the nearest ridge (positions planned above, in `slots`) ----------
  {
    const u = uN;
    const V = {
      // the bot and the student look up at the rocket together; mirrored when the launch is to their left
      // (by day, on phones: she walks to class, waving, her bot rolling ahead)
      point: (x) => P && D ? put(x + 16 * u, walker(oPointer, "#2f2b6e", 0.5)) + put(x + 47 * u, bot("roll", { eyes: "happy", delay: 2, cheeks: true, arms: arm("M-12,-14q-4,3 -3,8") + arm("M11.6,-15.4L17,-24L19.6,-31", "fv-waveR") }))
        : tight ? put(x + 48 * u, bLook, true) + put(x + 14 * u, sPointer, true) : put(x + 12 * u, bLook) + put(x + 46 * u, sPointer),
      scope: (x) => put(x + 10 * u, sScope + scope),
      port: (x) => { const b = rYlow(2, x, x + 76 * u) + 1.5; return `<g transform="translate(${f(x + 4 * u)} ${f(b)}) scale(${f(u)})">${carport}</g>`; },
      desk: (x) => put(x + 12 * u, sLaptop),
      build: (x) => put(x + 12 * u, sKneel) + put(x + 42 * u, miniRocket, false, 0.86) + put(x + 68 * u, bFin, true, 0.94) + (P ? "" : put(x + 98 * u, sTablet, true)) + (D ? put(x + 55 * u, board) : ""),
      garden: (x) => put(x + 6 * u, sPlant) + put(x + 28 * u, tree(14, 7.6)) + put(x + 67 * u, bWater, true, 0.9),
      wheel: (x) => { const dx = droneX, dy = Math.max(rY(2, dx) - 108 * u, (mock && dx < mock.x + mock.w + 30 * u ? mock.y + mock.h : colB) + 12 + 24 * u + (D && dx + 30 * u > zL && dx - 30 * u < zR ? 8 : 0));
        return put(x + 12 * u, sWheel) + (D ? put(x + 43 * u, walker({ skin: SK[2], hair: "cap", hairC: AMB, shirt: CORAL, pack: CY2, armB: "M-2,-36L-5.4,-27", armF: "M4.4,-36L8.6,-28.4L12.4,-27" }, INK, 0.9), false, 0.96) : "") +
          put(x + 70 * u, bBooks, !D, 0.94) + `<g class="fv-drift"><g transform="translate(${f(dx)} ${f(dy)}) scale(${f(u * 0.86)})">${drone(2)}</g></g>`; },
      hub: (x) => { const b = rYlow(2, x, x + 112 * u) + 1.5, need = (b - yT + 16 * kp) / u, hh = need > 90 && need < 128 ? need : 90; return `<g transform="translate(${f(x + 2 * u)} ${f(b)}) scale(${f(u)})">${D ? hubD(hh) : hub(hh)}</g>` +
          // (by day) one more student on her way in, books under her arm, where there is room before the doors
          (D && slots.wheel != null && x - slots.wheel - 84 * u > 20 * u ? put((slots.wheel + 84 * u + x) / 2 + u, walker({ skin: SK[0], hair: "pony", shirt: WARM, pack: PERI, armF: "M4.4,-36L8,-29L12.6,-29.6", up: `<path d="M8.6,-27h8.4M9.2,-30.6h7.4" fill="none" stroke="${CORAL}" stroke-width="3.2" stroke-linecap="round"/>` }, "#2f2b6e", 0.2), false, 0.96) : ""); },
    };
    for (const key of ["scope", "port", "point", "desk", "build", "wheel", "hub", "garden"]) if (slots[key] != null) near += V[key](slots[key]);
    if (D) {
      // (by day some figures are still that move at night, and students walk between the vignettes: the layer's top-level
      // groups are sorted, still ones first, so that static and animated art do not alternate)
      const parts = [], re = /<g[ >]|<\/g>/g; let depth = 0, from = 0, m;
      while ((m = re.exec(near))) { if (m[0] === "</g>") { if (--depth === 0) { parts.push(near.slice(from, m.index + 4)); from = m.index + 4; } } else depth++; }
      near = parts.filter((g) => !/class="fv-/.test(g)).join("") + parts.filter((g) => /class="fv-/.test(g)).join("") + near.slice(from);
    }
    if (P) {
      // the delivery drone commutes in over the right-hand city and hovers beside the summit for a while
      const hx = a.peak.x + 58, k = u * 0.8, hy = D ? zB + 13 + 31 * k : colB + 27, off = W + 44 - hx;
      css.push(`@keyframes fv-dfly{0%,100%{transform:translate(${f(off)}px,-9px)}22%,62%{transform:translate(0,0)}84%{transform:translate(${f(off)}px,-9px)}}.fv-dfly{animation:fv-dfly 26s ease-in-out -8s infinite}`);
      near += `<g class="fv-dfly"><g transform="translate(${f(hx)} ${f(hy)}) scale(${f(k)})">${drone(1)}</g></g>`;
    } else if (slots.wheel != null) css.push(`@keyframes fv-drift{0%,100%{transform:translate(0,0)}50%{transform:translate(${f(-10 * u)}px,${f(5 * u)}px)}}.fv-drift{animation:fv-drift 13s ease-in-out infinite}`);
  }

  // ====================================================================
  // BOULEVARD: two lanes of hover-cars, slipping under the trailhead knoll
  // ====================================================================
  {
    const yt = H - 35 * kc, yb = H - 1.5 * kc, yA = H - 21 * kc, yB = H - 5.5 * kc, M = 90 * kc, span = W + 2 * M;
    if (D) {
      // (by day) a strip of lawn along the nearest ridge, following its top edge (a.ridgeY at the ridge's own corners).
      // It leaves a bare footpath where the trail crosses the edge (grid x 586..704): the amber dots keep their dark ground.
      // Below the lawn the ridge and the road stay as dark as at night: the seam to the page below does not change.
      const th = clamp(13 * uN / 1.2, 7, 16), gs = [0, 180, 360, 560, 720, 900, 1080, 1260, 1440], tp = 9;
      const strip = (g0, g1, d, e0, e1) => { // e0 / e1: that end thins out to nothing (over `tp` grid units)
        const xs = [g0, ...(e0 ? [g0 + tp] : []), ...gs.filter((g) => g > g0 + (e0 ? tp : 0) && g < g1 - (e1 ? tp : 0)), ...(e1 ? [g1 - tp] : []), g1], py = (g, o) => `${f(pxOf(g))},${f(yOf(a.ridgeY(2, g)) + o)}`;
        return `M${xs.map((g) => py(g, 0)).join("L")}L${xs.slice().reverse().map((g) => py(g, (e0 && g === g0) || (e1 && g === g1) ? 0 : d)).join("L")}Z`;
      };
      const gA = a.gxMin - 4, gB = 586, gC = 704, gD = a.gxMax + 4, both = (d) => strip(gA, gB, d, false, true) + strip(gC, gD, d, true, false);
      const edge = (g0, g1) => "M" + [g0, ...gs.filter((g) => g > g0 && g < g1), g1].map((g) => `${f(pxOf(g))},${f(yOf(a.ridgeY(2, g)) + 0.8)}`).join("L");
      nearRoad += `<path d="${both(th)}" fill="#2f8f6b"/><path d="${both(th * 0.5)}" fill="#49bd88"/><path d="${edge(gA, gB - 3)}${edge(gC + 3, gD)}" fill="none" stroke="#b6f5d0" stroke-width="1.6" stroke-linecap="round"/>`;
      // daisies, not on phones (their own seed: the city's layout does not depend on them)
      const rd = rng(404); let fl = "";
      for (let g = gA + 9 + rd() * 30; g < gD; g += (26 + rd() * 44) / Math.max(kx, 0.6)) { const o = th * (0.3 + rd() * 0.4); if (g < gB - 14 || g > gC + 14) fl += `M${f(pxOf(g))},${f(yOf(a.ridgeY(2, g)) + o)}h.01`; }
      if (!P) nearRoad += `<path d="${fl}" fill="none" stroke="#fffbe0" stroke-width="${f(clamp(th * 0.2, 1.6, 2.8))}" stroke-linecap="round"/>`;
    }
    nearRoad += `<path d="M-4,${f(yt)}H${W + 4}V${f(yb)}H-4Z" fill="#2e2b5c"/><path d="M-4,${f(yt)}H${W + 4}M-4,${f(yb)}H${W + 4}" fill="none" stroke="${lav(0.28)}" stroke-width="1.2"/>` +
      `<path d="M-4,${f(H - 16 * kc)}H${W + 4}" stroke="${AMB}" stroke-opacity=".42" stroke-width="${f(1.4 * kc)}" stroke-dasharray="${f(9 * kc)} ${f(11 * kc)}"/>`;
    css.push(`@keyframes fv-R{from{transform:translateX(${f(-M)}px)}to{transform:translateX(${f(W + M)}px)}}`, `@keyframes fv-L{from{transform:translateX(${f(W + M)}px)}to{transform:translateX(${f(-M)}px)}}`);
    const car = (sym, fill, frac, right, dur, y, k) => { const x0 = -M + frac * span; return `<g class="fv-veh" transform="translate(${f(x0)} 0)" style="animation-name:fv-${right ? "R" : "L"};animation-duration:${dur}s;animation-delay:-${f(dur * (right ? frac : 1 - frac))}s"><use href="#fv-${sym}" fill="${fill}" transform="translate(0 ${f(y)}) scale(${f(right ? k : -k)} ${f(k)})"/></g>`; };
    // three or four vehicles per lane, evenly phased, so each side of the knoll always has traffic
    const A = P ? [["car", LAV, 0.1], ["bus", CREAM, 0.44], ["car", CORAL, 0.77]] : [["car", LAV, 0.1], ["bus", CREAM, 0.36], ["car", CORAL, 0.6], ["car", PERI, 0.86]];
    const Bn = P ? [["car", WARM, 0.27], ["car", PERI, 0.6], ["car", CREAM, 0.93]] : [["car", WARM, 0.22], ["bus", PERI, 0.6], ["car", CREAM, 0.93]];
    nearCars += A.map((c) => car(c[0], c[1], c[2], true, P ? 21 : 27, yA, kc * 0.92)).join("") + Bn.map((c) => car(c[0], c[1], c[2], false, P ? 15 : 19, yB, kc)).join("");
    // a spur of the foothill carries the trail across the boulevard: cars slip under it
    const c0 = a.climb[0], c1 = a.climb[1], yc = yt - 13 * kc, ye = H + 2;
    const tx = c1.y >= yc + 2 ? c1.x : c0.x + (c1.x - c0.x) * (c0.y - (yc + 2)) / (c0.y - c1.y);
    const xa = Math.min(tx, c0.x) - 7 * kc, xb = Math.max(tx, c0.x) + 7 * kc, sl = 24 * kc;
    const hump = `M${f(xa - sl)},${f(ye)}C${f(xa - sl * 0.45)},${f(ye)} ${f(xa - sl * 0.55)},${f(yc)} ${f(xa)},${f(yc)}H${f(xb)}C${f(xb + sl * 0.55)},${f(yc)} ${f(xb + sl * 0.45)},${f(ye)} ${f(xb + sl)},${f(ye)}`;
    nearCars += `<path d="${hump}Z" fill="${RIDGE2}" stroke="${lav(0.3)}" stroke-width="1.2"/>`;
  }

  // ====================================================================
  // ON THE TRAIL (top layer): the student walking her trail -- น้องเทอม, the owner's character, phone in hand --
  // her robot pup trotting ahead, and the hover-bot (a levitating cairn) floating at her shoulder.
  // The same two robots stand among the trail friends further down the page.
  // ====================================================================
  {
    const c1 = a.climb[1], c2 = a.climb[2], len = Math.hypot(c2.x - c1.x, c2.y - c1.y), slope = Math.atan2(c2.y - c1.y, c2.x - c1.x) * 180 / Math.PI;
    const at = (t) => ({ x: c1.x + (c2.x - c1.x) * t, y: c1.y + (c2.y - c1.y) * t });
    const c3 = a.climb[3], yU = (x) => c2.y + (c3.y - c2.y) * clamp((c2.x - x) / (c2.x - c3.x), 0, 1);   // the next switchback above
    // she walks just right of the switchback corner above (most headroom), the pup a pole's length ahead, both along the
    // upper edge of the path (feet and pole stay clear of the trail's dots: `lift`); the hover-bot floats behind her, off the path
    // (both are sized to the headroom under the next switchback, so they never touch its dots)
    const lift = 3.6, tg = 0.27, h = at(tg), k = Math.min(uN * (P ? 0.86 : 0.8), (h.y - lift - yU(h.x) - 6) / 53.5), kh = uN * (P ? 0.96 : 0.94);   // the hover-bot: as large as the other foreground robots
    const dg = at(tg + 48 * k / len), sl = slope * Math.PI / 180, kd = Math.min(k * 0.94, (dg.y - lift - yU(dg.x + 4 * k) - 6) / (32.4 * Math.cos(sl) - 15 * Math.sin(sl)));
    const hx = h.x - 13 * k - 21.5 * kh, hb = { x: hx, y: at((hx - c1.x) / (c2.x - c1.x)).y - 5 * kh };
    // --- the hover-bot: three glossy cream pebbles hanging in the air, amber-eyed face panel, antenna, amber band ---
    const hover = `<ellipse cx="0" cy="-1" rx="12.5" ry="3.3" fill="url(#fv-gh)"/>` +
      `<g class="fv-bob" style="animation-duration:4.6s">` +
      `<rect class="fv-brB" x="-7.6" y="-14.4" width="15.2" height="8.4" rx="4.2" fill="url(#fv-pb)"/>` +
      `<rect x="-12.6" y="-33.6" width="25.2" height="16.8" rx="8.4" fill="url(#fv-pb)"/>` +
      `<path d="M-12.3,-24.4Q0,-20.8 12.3,-24.4" fill="none" stroke="${AMB}" stroke-width="1.5"/>` +
      `<path d="${circ(-16, -23.4, 2.7)}${circ(16.2, -26.6, 2.7)}" fill="#f8f6ff"/>` +
      // the head pebble (it breathes up and down a little): face panel, amber eyes and smile, coral cheeks, lavender antenna stalk, amber ball
      `<g class="fv-brH"><rect x="-10" y="-51.6" width="21.4" height="15" rx="7.3" fill="url(#fv-pb)"/><rect x="-6.4" y="-48.8" width="15.6" height="9.4" rx="4.5" fill="${INK}"/>` +
      `<path class="fv-eye" style="animation-delay:-2.2s" d="M-1.8,-45.2h.01M5.2,-45.2h.01" fill="none" stroke="${AMB}" stroke-width="2.9" stroke-linecap="round"/>` +
      `<path d="M-4.2,-42.2h.01M7,-42.2h.01" stroke="${CORAL}" stroke-width="1.9" stroke-linecap="round"/>` +
      `<path d="M1.4,-51.6L2.6,-56" stroke="${PERI}" stroke-width="1.3" stroke-linecap="round"/>` +
      `<path d="M.2,-42.3q1.5,1.5 3,0Z${circ(3, -57.6, 1.75)}" fill="${AMB}" stroke="${AMB}" stroke-width=".9" stroke-linejoin="round"/>` +
      `<path d="M-8.3,-45.6Q-7.9,-49.3 -4.2,-50.3" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></g>` +
      `</g>`;
    // --- the robot pup: a lavender pebble on four stub legs, floppy ears, antenna tail, amber collar and tag ---
    const rr = (x, y, w, hh, r) => `M${x + r},${y}h${f(w - 2 * r)}a${r},${r} 0 0 1 ${r},${r}v${f(hh - 2 * r)}a${r},${r} 0 0 1 ${-r},${r}h${f(2 * r - w)}a${r},${r} 0 0 1 ${-r},${-r}v${f(2 * r - hh)}a${r},${r} 0 0 1 ${r},${-r}Z`;
    const dog = `<path d="${rr(-6.6, -9, 3.6, 8.4, 1.6)}${rr(9.6, -9, 3.6, 8.4, 1.6)}${rr(-11.2, -2.8, 5.8, 2.8, 1.3)}${rr(5, -2.8, 5.8, 2.8, 1.3)}" fill="${SHADE}"/>` +
      `<path d="${rr(-10.6, -9, 3.8, 6.6, 1.6)}${rr(5.6, -9, 3.8, 6.6, 1.6)}" fill="${PERI}"/>` +
      `<g class="fv-trot"><g class="fv-wag"><path d="M-12.6,-15.6L-14.3,-22.6" stroke="${PERI}" stroke-width="1.5" stroke-linecap="round"/><circle cx="-14.6" cy="-24.2" r="2.1" fill="${AMB}"/></g>` +
      `<rect x="-14.2" y="-18.8" width="25.4" height="12.2" rx="6.1" fill="${LAV}"/>` +
      `<path d="M-13.7,-11.4Q-12.4,-6.6 -8.1,-6.6H5.1Q9.6,-6.6 10.9,-11.6Q5,-8.9 -1.5,-8.9Q-8,-8.9 -13.7,-11.4ZM10.4,-26.6Q9.2,-34.8 14.6,-34.4Q18.4,-33.8 17.6,-26.6Z" fill="${PERI}"/>` +
      `<path d="M-5.6,-18.8H-.8V-8.9H-5.6Z" fill="${CREAM}"/>` +
      `<rect x="6.4" y="-29.2" width="16.6" height="14.8" rx="7.3" fill="${LAV}"/>` +
      `<path d="M4.6,-21.4Q5,-14.4 11,-12.2L12,-14.3Q7.2,-16 7,-21.6Z${circ(8, -11.2, 1.9)}" fill="${AMB}"/>` +
      `<rect x="11.4" y="-26.4" width="10.6" height="8" rx="3.8" fill="${INK}"/>` +
      `<path class="fv-eye" style="animation-delay:-3.7s" d="M14.7,-22.5h.01M19.1,-22.5h.01" fill="none" stroke="${AMB}" stroke-width="2.5" stroke-linecap="round"/>` +
      `<path d="M17.6,-15.4q.2,3.3 1.9,3.2q1.7,-.2 1.2,-3.6Z" fill="${CORAL}"/>` +
      `<path d="M9,-28Q5.2,-28.4 4.6,-23.2Q4.2,-19 6.6,-17.4Q9.8,-19.4 10.8,-24.2Q11.4,-27.2 9,-28Z" fill="${SHADE}"/></g>`;
    // --- น้องเทอม (ntGirl, above) ---
    const girl = ntGirl({ slope });
    top += `<g transform="translate(${f(hb.x)} ${f(hb.y)}) scale(${f(kh)})">${hover}</g>` +
      `<g transform="translate(${f(dg.x)} ${f(dg.y - lift)}) rotate(${f(slope)}) scale(${f(kd)})">${dog}</g>` +
      `<g transform="translate(${f(h.x)} ${f(h.y - lift)}) scale(${f(k)})">${girl}</g>`;
  }

  // ====================================================================
  // CSS
  // ====================================================================
  if (D) css.push(`.fv-kiteL,.fv-kiteR{transform-box:fill-box;transform-origin:0% 100%;animation:fv-kite 5s ease-in-out infinite alternate}
.fv-kiteR{transform-origin:100% 100%}
@keyframes fv-kite{from{transform:rotate(var(--fv-k0))}to{transform:rotate(var(--fv-k1))}}
.fv-cl{animation:fv-cl 80s ease-in-out infinite alternate}
@keyframes fv-cl{from{transform:translateX(0)}to{transform:translateX(var(--fv-dx))}}
.fv-bell{transform-box:fill-box;transform-origin:50% 0%;animation:fv-bell 1.1s ease-in-out infinite alternate}
@keyframes fv-bell{from{transform:rotate(-18deg)}to{transform:rotate(18deg)}}`);
  css.push(`
.fv-tw{animation:fv-tw 9s ease-in-out infinite}
@keyframes fv-tw{0%,100%{opacity:1}50%{opacity:.22}}
.fv-bead{animation:fv-bead 3.8s ease-in-out infinite}
@keyframes fv-bead{0%,100%{opacity:.3}50%{opacity:1}}
.fv-pulse{animation:fv-pulse 3.4s ease-in-out infinite}
@keyframes fv-pulse{0%,100%{opacity:.5}50%{opacity:1}}
.fv-spin,.fv-swirl{transform-box:fill-box;transform-origin:center;animation:fv-spin 18s linear infinite}
@keyframes fv-spin{to{transform:rotate(360deg)}}
.fv-veh{animation:fv-R 24s linear infinite}
.fv-bob{animation:fv-bob 3.6s ease-in-out infinite}
@keyframes fv-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.6px)}}
.fv-eye{transform-box:fill-box;transform-origin:center;animation:fv-blink 5.5s linear infinite}
@keyframes fv-blink{0%,92%,100%{transform:scaleY(1)}96%{transform:scaleY(.15)}}
.fv-waveR{transform-box:fill-box;transform-origin:0% 100%;animation:fv-wave 1.5s ease-in-out infinite alternate}
@keyframes fv-wave{from{transform:rotate(-10deg)}to{transform:rotate(13deg)}}
.fv-tip{transform-box:fill-box;transform-origin:0% 100%;animation:fv-tip 4.4s ease-in-out infinite alternate}
@keyframes fv-tip{from{transform:rotate(-7deg)}to{transform:rotate(5deg)}}
.fv-nudge{animation:fv-nudge 2.6s ease-in-out infinite alternate}
@keyframes fv-nudge{from{transform:translate(0,0)}to{transform:translate(1.6px,-1.4px)}}
.fv-water{animation:fv-water 1.3s linear infinite}
@keyframes fv-water{from{transform:translate(0,0);opacity:.95}to{transform:translate(.9px,3.5px);opacity:.5}}
.fv-rotor{transform-box:fill-box;transform-origin:center;animation:fv-rotor .9s ease-in-out infinite alternate}
@keyframes fv-rotor{from{transform:scaleX(1)}to{transform:scaleX(.55)}}
.fv-glint{animation:fv-glint 7s ease-in-out infinite}
@keyframes fv-glint{0%,50%{transform:translate(0,0);opacity:0}58%{opacity:.95}86%{opacity:.95}94%,100%{transform:translate(var(--fv-dx),var(--fv-dy));opacity:0}}
.fv-legA,.fv-legB{transform-box:fill-box;transform-origin:50% 0%;animation:fv-leg 1.6s ease-in-out infinite alternate}
.fv-legB{animation-delay:-1.6s}
@keyframes fv-leg{from{transform:rotate(16deg)}to{transform:rotate(-16deg)}}
.fv-step{animation:fv-step .8s ease-in-out infinite alternate}
@keyframes fv-step{from{transform:translateY(0)}to{transform:translateY(-1.2px)}}
.fv-sway{transform-box:fill-box;transform-origin:100% 0%;animation:fv-sway .8s ease-in-out infinite alternate}
@keyframes fv-sway{from{transform:rotate(-5deg)}to{transform:rotate(6deg)}}
.fv-brH{animation:fv-brH 4.6s ease-in-out -1.1s infinite}
@keyframes fv-brH{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.3px)}}
.fv-brB{animation:fv-brB 4.6s ease-in-out -1.1s infinite}
@keyframes fv-brB{0%,100%{transform:translateY(0)}50%{transform:translateY(1px)}}
.fv-trot{animation:fv-trot .46s ease-in-out infinite alternate}
@keyframes fv-trot{from{transform:translateY(0)}to{transform:translateY(-1.5px)}}
.fv-wag{transform-box:fill-box;transform-origin:100% 100%;animation:fv-wag .36s ease-in-out infinite alternate}
@keyframes fv-wag{from{transform:rotate(-16deg)}to{transform:rotate(18deg)}}
@media (prefers-reduced-motion: reduce){[class^="fv-"],[class*=" fv-"]{animation:none !important}}`);

  // (by day) the page's svg runs on below the first screen (y > H) into the next section: the morning light (the domes,
  // the sun's glow and crown, the low moon on phones) must not spill into it, so the day's still sky is clipped at H
  if (D) sky = sky.slice(0, sky0) + `<clipPath id="fv-dk"><rect x="-10" y="-10" width="${W + 20}" height="${H + 10}"/></clipPath><g clip-path="url(#fv-dk)">` + sky.slice(sky0) + `</g>`;
  return { sky: sky + skyA, far: far + farA, mid: mid + midA0 + midS1 + midA1 + midS2 + midA2 + midS3 + midA3, near: nearRoad + near + nearCars, top, css: css.join("\n") };
}
// The daytime first screen, painted by the page: the sky as its CSS background (deep everywhere: the page's white text
// stands over it; the scene itself adds the light below the column and beside it), and the mountain's three ridges.
// (the sky's colour stops are repeated in drawScene as SKY: keep the two in step)
drawScene.DAY = {
  sky: "linear-gradient(180deg, rgb(12,30,128) 0%, rgb(22,60,184) 40%, rgb(18,68,188) 70%, rgb(16,72,186) 100%)",
  ridges: [{ fill: "#8fa4f0", opacity: 0.6 }, { fill: "#4553b8", rim: "rgba(255,244,190,0.9)" }, { fill: "#24243e" }],
};
