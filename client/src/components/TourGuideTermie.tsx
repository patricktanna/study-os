/**
 * Tour Guide Termie — bespoke tour-guide outfit edition of น้องเทอม (Nong Term) used exclusively
 * inside the interactive Help Tour so she looks fresh and distinct from her regular student-uniform
 * appearances across the app.
 *
 * Keeps her exact official head, hair, face, eyes, and colour palette (landing/nongterm/),
 * dressed in:
 *  - Jaunty indigo Tour Guide cap/beret with amber-gold band & book-cairn pin
 *  - Amber-gold tour neckerchief & indigo guide vest with golden GUIDE badge
 *  - Tall telescoping Tour Guide pennant flag (with Termtrail cairn emblem, fluttering gently)
 *  - Coral-and-cream bullhorn / megaphone with pulsing sound waves
 */
import type { TourMotion, TourPose } from "../tourScripts.ts";
import "./tour.css";

export interface TourGuideTermieProps {
  pose: TourPose;
  motion?: TourMotion;
  className?: string;
}

export default function TourGuideTermie({ pose, motion = "idle", className = "" }: TourGuideTermieProps) {
  const mode: "megaphone" | "flag" | "cheer" =
    pose === "excited" || pose === "wink"
      ? "cheer"
      : pose === "wave"
        ? "flag"
        : "megaphone";
  const winkRight = pose === "wink";
  const openMouth = mode === "megaphone" || pose === "excited" || pose === "wave";
  const motionCls = motion !== "idle" ? ` tg-motion-${motion}` : "";

  return (
    <svg
      aria-hidden="true"
      viewBox="-70 -18 540 618"
      className={`tg-fig tg-mode-${mode}${motionCls} ${className}`}
      style={{ aspectRatio: "540 / 618", overflow: "visible" }}
    >
      <g className="tg-body">
        {/* ── Tour Guide Flag held in left hand (behind/beside torso so face stays clear) ── */}
        <g className="tg-flag-arm">
          {/* Telescoping pole */}
          <line x1="22" y1="538" x2="4" y2="34" stroke="#8e94b8" strokeWidth="10" strokeLinecap="round" />
          <line x1="22" y1="538" x2="4" y2="34" stroke="#d9dcf0" strokeWidth="4" strokeLinecap="round" />
          {/* Golden finial ball at top */}
          <circle cx="4" cy="24" r="14" fill="#ffc940" stroke="#c98d12" strokeWidth="3.5" />
          {/* Fluttering Tour Guide pennant flag */}
          <g className="tg-flag-cloth">
            <path
              d="M9 44 C48 34, 92 52, 134 42 L114 82 L136 120 C92 128, 48 112, 11 124 Z"
              fill="#ffc940"
              stroke="#c98d12"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            {/* Indigo accent stripe along top */}
            <path
              d="M11 56 C48 47, 88 62, 126 54 L121 66 C85 73, 47 59, 11 68 Z"
              fill="#2f3f9e"
            />
            {/* Mini Termtrail 3-book cairn icon on the flag */}
            <rect x="44" y="96" width="38" height="10" rx="5" fill="#2f3f9e" />
            <rect x="50" y="83" width="28" height="9" rx="4.5" fill="#4f63d2" />
            <rect x="56" y="71" width="17" height="8" rx="4" fill="#ffffff" />
          </g>
        </g>

        {/* ── Torso: Crisp white shirt + Indigo Tour Guide Vest + Gold GUIDE badge ── */}
        <path
          d="M58 680 L68 430 C76 375 120 345 168 333 L232 333 C280 345 324 375 332 430 L342 680 Z"
          fill="#fafaff"
          stroke="#cfcae6"
          strokeWidth="4"
        />
        {/* Neck */}
        <path d="M183 292 h34 v48 h-34 Z" fill="#f2c0a4" />

        {/* Indigo Tour Guide Vest panels */}
        <path
          d="M92 380 C112 354 142 340 168 334 L182 426 L182 680 L66 680 L74 434 C78 412 84 394 92 380 Z"
          fill="#2f3f9e"
          stroke="#1f2a70"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M308 380 C288 354 258 340 232 334 L218 426 L218 680 L334 680 L326 434 C322 412 316 394 308 380 Z"
          fill="#2f3f9e"
          stroke="#1f2a70"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        {/* Vest pocket + gold trim + GUIDE name badge on left chest */}
        <rect x="234" y="424" width="60" height="30" rx="8" fill="#ffc940" stroke="#c98d12" strokeWidth="3.5" />
        <rect x="243" y="435" width="42" height="7" rx="3.5" fill="#1e2a78" />
        <path d="M108 492 h52 v44 c0 8-6 14-14 14 h-24 c-8 0-14-6-14-14 Z" fill="#253384" stroke="#4f63d2" strokeWidth="3" />
        {/* Brass vest buttons */}
        <circle cx="166" cy="466" r="6" fill="#ffc940" />
        <circle cx="166" cy="516" r="6" fill="#ffc940" />

        {/* Crisp white shirt collars */}
        <path d="M168 333 L200 372 L176 394 L148 346 Z" fill="#ffffff" stroke="#cfcae6" strokeWidth="3" strokeLinejoin="round" />
        <path d="M232 333 L200 372 L224 394 L252 346 Z" fill="#ffffff" stroke="#cfcae6" strokeWidth="3" strokeLinejoin="round" />

        {/* Amber-gold Tour Guide Neckerchief / Scarf */}
        <path
          d="M174 360 Q200 382 226 360 L236 378 Q200 404 164 378 Z"
          fill="#ffc940"
          stroke="#c98d12"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M196 388 L174 446 L196 438 L206 390 Z" fill="#ffc940" stroke="#c98d12" strokeWidth="3" strokeLinejoin="round" />
        <path d="M204 388 L228 442 L208 436 L196 390 Z" fill="#ff9f43" stroke="#c98d12" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="200" cy="384" r="12" fill="#ff7a90" stroke="#c74b63" strokeWidth="3" />

        {/* ── Left sleeve & hand gripping the Tour Guide Flag pole ── */}
        <g className="tg-flag-hand">
          <path
            d="M84 404 C54 434 38 468 24 504 L58 518 C72 486 88 462 110 438 Z"
            fill="#fafaff"
            stroke="#cfcae6"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="508" r="23" fill="#ffd9c0" stroke="#e8b294" strokeWidth="3" />
        </g>

        {/* ── Right arm + Megaphone / Bullhorn ── */}
        <g className="tg-horn-arm">
          <path
            d="M312 406 C344 434 360 402 368 362 L334 352 C326 382 316 394 294 388 Z"
            fill="#fafaff"
            stroke="#cfcae6"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          {/* Hand holding megaphone handle */}
          <circle cx="352" cy="364" r="22" fill="#ffd9c0" stroke="#e8b294" strokeWidth="3" />
          {/* Megaphone / Bullhorn */}
          <g className="tg-horn" transform="translate(342 320) rotate(-14)">
            {/* Handle */}
            <rect x="4" y="18" width="18" height="46" rx="8" fill="#2f3f9e" stroke="#1f2a70" strokeWidth="3.5" />
            {/* Back cap */}
            <rect x="-12" y="-12" width="32" height="36" rx="12" fill="#ff6b6b" stroke="#c73e4a" strokeWidth="3.5" />
            {/* Cream flared cone */}
            <path
              d="M16 -10 L92 -38 L92 50 L16 22 Z"
              fill="#fff9f0"
              stroke="#cfcae6"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            {/* Amber stripe on cone */}
            <path d="M46 -21 L64 -28 L64 40 L46 33 Z" fill="#ffc940" />
            {/* Coral-red rim */}
            <ellipse cx="94" cy="6" rx="14" ry="44" fill="#ff6b6b" stroke="#c73e4a" strokeWidth="3.5" />
            <ellipse cx="94" cy="6" rx="6" ry="26" fill="#2b1b3d" opacity="0.22" />
            {/* Animated sound waves pulsing from bullhorn */}
            <g className="tg-waves" fill="none" stroke="#ffc940" strokeWidth="6" strokeLinecap="round">
              <path className="tg-wave-1" d="M116 -14 Q130 6 116 26" />
              <path className="tg-wave-2" d="M132 -28 Q152 6 132 40" stroke="#ff7a90" />
            </g>
          </g>
        </g>

        {/* ── Official Nong Term Head + Jaunty Tour Guide Cap ── */}
        <g className="tg-head">
          {/* Hair back */}
          <path
            d="M88 232 C76 122 140 72 200 72 C260 72 324 122 312 232 L320 304 C302 322 270 316 262 302 L262 244 L138 244 L138 302 C130 316 98 322 80 304 Z"
            fill="#2b1b3d"
          />
          {/* Face */}
          <ellipse cx="200" cy="206" rx="98" ry="104" fill="#ffd9c0" />
          {/* Cheeks */}
          <ellipse cx="143" cy="246" rx="17" ry="9" fill="#ff8fa6" opacity="0.58" />
          <ellipse cx="257" cy="246" rx="17" ry="9" fill="#ff8fa6" opacity="0.58" />
          {/* Left eye */}
          <g className="tg-eyeL">
            <ellipse cx="163" cy="212" rx="13" ry="17" fill="#2b1b3d" />
            <circle cx="167" cy="205" r="5" fill="#fff" />
            <circle cx="159" cy="219" r="2.5" fill="#fff" />
          </g>
          {/* Right eye (winks on wink pose!) */}
          {winkRight ? (
            <path d="M222 214 Q237 199 252 214" fill="none" stroke="#2b1b3d" strokeWidth="6" strokeLinecap="round" />
          ) : (
            <g className="tg-eyeR">
              <ellipse cx="237" cy="212" rx="13" ry="17" fill="#2b1b3d" />
              <circle cx="241" cy="205" r="5" fill="#fff" />
              <circle cx="233" cy="219" r="2.5" fill="#fff" />
            </g>
          )}
          {/* Brows */}
          <path d="M146 183 Q163 175 179 181" fill="none" stroke="#2b1b3d" strokeWidth="6" strokeLinecap="round" />
          <path d="M221 181 Q237 175 254 183" fill="none" stroke="#2b1b3d" strokeWidth="6" strokeLinecap="round" />
          {/* Nose */}
          <path d="M197 233 Q201 238 205 233" fill="none" stroke="#e0a283" strokeWidth="3" strokeLinecap="round" />
          {/* Mouth */}
          {openMouth ? (
            <g className="tg-mouth">
              <path
                d="M181.7 257 Q200 252.6 218.3 257 Q215.6 274 200 274 Q184.4 274 181.7 257 Z"
                fill="#6b1730"
                stroke="#4a0f22"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <ellipse cx="200" cy="269" rx="8.5" ry="4" fill="#ff7a90" />
            </g>
          ) : (
            <path d="M184 256 Q200 270 216 256" fill="none" stroke="#7a2038" strokeWidth="5" strokeLinecap="round" />
          )}
          {/* Front bangs */}
          <path
            d="M100 176 C100 112 146 84 200 84 C254 84 300 112 300 176 C286 162 270 151 258 141 C252 158 240 166 228 169 C226 151 220 141 212 133 C200 153 180 163 160 166 C165 153 166 146 165 139 C150 153 130 166 100 176 Z"
            fill="#2b1b3d"
          />
          {/* Signature gold hairpin */}
          <rect x="246" y="114" width="34" height="12" rx="6" fill="#ffc940" transform="rotate(-24 263 120)" />

          {/* ── Jaunty Tour Guide Beret / Cap tilted playfully on crown ── */}
          <g transform="translate(182 78) rotate(-12)">
            {/* Beret dome */}
            <path
              d="M-78 14 C-88 -34 -34 -62 18 -58 C68 -54 96 -22 86 14 Z"
              fill="#2f3f9e"
              stroke="#1f2a70"
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            {/* Top button nub */}
            <path d="M-2 -58 L2 -72" stroke="#1f2a70" strokeWidth="7" strokeLinecap="round" />
            {/* Amber-gold hatband */}
            <path
              d="M-76 6 Q4 -6 84 6 L82 22 Q4 10 -74 22 Z"
              fill="#ffc940"
              stroke="#c98d12"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            {/* Cute circular book-cairn emblem pin */}
            <circle cx="-18" cy="-16" r="15" fill="#ffc940" stroke="#c98d12" strokeWidth="3" />
            <rect x="-27" y="-12" width="18" height="4.5" rx="2" fill="#1f2a70" />
            <rect x="-24" y="-18" width="12" height="4" rx="2" fill="#2f3f9e" />
            <rect x="-21" y="-23.5" width="6" height="3.5" rx="1.5" fill="#fff" />
          </g>
        </g>

        {/* Celebratory sparkles on excited / cheer pose */}
        {mode === "cheer" && (
          <g className="tg-sparkles">
            <path d="M352 94 l5 14 l14 5 l-14 5 l-5 14 l-5-14 l-14-5 l14-5 Z" fill="#ffc940" />
            <path d="M78 172 l3.5 10 l10 3.5 l-10 3.5 l-3.5 10 l-3.5-10 l-10-3.5 l10-3.5 Z" fill="#ff7a90" />
          </g>
        )}
      </g>
    </svg>
  );
}
