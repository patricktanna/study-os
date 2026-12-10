/**
 * Termie's lavender robot pup — the interactive tour companion.
 * Built directly from the official Termtrail robot pup design (TrailHero.tsx / futureScene.js):
 * a lavender pebble body on four stub legs, floppy dark-violet ear, amber collar & tag, glowing
 * amber visor eyes, coral tongue, and wagging antenna tail.
 *
 * Supports 5 purposeful CSS/SVG states (all 60fps transform/opacity animations, reduced-motion safe):
 *   - "run"     : trotting sprint with alternating legs, body bounce, and trailing dust puffs
 *   - "sniff"   : nose dipped toward the highlighted control with sniff-bobs & air puffs
 *   - "sit"     : hind legs tucked neatly, upright body, gentle tail wag & eye blink
 *   - "hop"     : joyful celebratory hop with ^ ^ eyes and golden antenna sparkles
 *   - "curious" : cute head-tilt with perked ear and softly pulsing antenna / "?" accent
 */
import "./tour.css";

export type PupState = "run" | "sniff" | "sit" | "hop" | "curious";

const LAV = "#a6a9dd";
const PERI = "#7f83c7";
const SHADE = "#4b4b7e";
const CREAM = "#f4f1ea";
const AMB = "#f5bd42";
const INK = "#1b1d36";
const CORAL = "#f4978e";

export interface TourPupProps {
  state: PupState;
  /** Which way the pup faces: "right" (default SVG orientation) or "left" (mirrored). */
  facing?: "left" | "right";
  size?: number;
  className?: string;
}

export default function TourPup({ state, facing = "right", size = 56, className = "" }: TourPupProps) {
  const happyEyes = state === "hop";
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={Math.round(size * 0.92)}
      viewBox="-26 -46 62 56"
      className={`tp-pup tp-state-${state} ${className}`}
      style={{
        overflow: "visible",
        transform: facing === "left" ? "scaleX(-1)" : undefined,
      }}
    >
      {/* Ground shadow — shrinks during hop & pulses during run */}
      <ellipse className="tp-shadow" cx="1" cy="2" rx="14" ry="3.2" fill="rgba(27, 29, 54, 0.22)" />

      {/* Trailing dust puffs (visible only while running) */}
      {state === "run" && (
        <g className="tp-dust">
          <circle className="tp-dust-1" cx="-16" cy="-2" r="2.6" fill={LAV} opacity="0.65" />
          <circle className="tp-dust-2" cx="-21" cy="-5" r="2" fill={CREAM} opacity="0.8" />
          <circle className="tp-dust-3" cx="-13" cy="-6" r="1.5" fill={PERI} opacity="0.55" />
        </g>
      )}

      {/* Whole pup rig — lifts on hop, bounces on run */}
      <g className="tp-rig">
        {/* Back/far legs (darker shade) */}
        <g className="tp-leg tp-leg-br">
          <rect x="-7.4" y="-9" width="3.8" height="8.6" rx="1.7" fill={SHADE} />
          <rect x="-11.4" y="-2.6" width="5.8" height="2.8" rx="1.3" fill={SHADE} />
        </g>
        <g className="tp-leg tp-leg-fr">
          <rect x="8.8" y="-9" width="3.8" height="8.6" rx="1.7" fill={SHADE} />
          <rect x="5" y="-2.6" width="5.8" height="2.8" rx="1.3" fill={SHADE} />
        </g>

        {/* Near legs (periwinkle) */}
        <g className="tp-leg tp-leg-bl">
          <rect x="-11" y="-9.2" width="4" height="7.4" rx="1.7" fill={PERI} />
          <rect x="-12.4" y="-2.6" width="5.6" height="2.8" rx="1.3" fill={PERI} />
        </g>
        <g className="tp-leg tp-leg-fl">
          <rect x="5.4" y="-9.2" width="4" height="7.4" rx="1.7" fill={PERI} />
          <rect x="4.6" y="-2.6" width="5.6" height="2.8" rx="1.3" fill={PERI} />
        </g>

        {/* Seated haunch pad (only visible when sitting neatly) */}
        <ellipse className="tp-sit-pad" cx="-8.2" cy="-5.2" rx="6.6" ry="5.4" fill={PERI} />

        {/* Torso + tail + head */}
        <g className="tp-body">
          {/* Wagging antenna tail */}
          <g className="tp-tail">
            <path d="M-12.6,-15.6 L-14.6,-23.2" stroke={PERI} strokeWidth="1.7" strokeLinecap="round" />
            <circle className="tp-orb" cx="-15" cy="-24.8" r="2.3" fill={AMB} />
            {state === "hop" && (
              <g className="tp-sparkles">
                <path d="M-15,-31.5 l.8,2.2 l2.2,.8 l-2.2,.8 l-.8,2.2 l-.8,-2.2 l-2.2-.8 l2.2-.8 Z" fill={AMB} />
                <circle cx="-20" cy="-28" r="1.2" fill={CORAL} />
                <circle cx="-9" cy="-30" r="1.1" fill={AMB} />
              </g>
            )}
          </g>

          {/* Pebble body */}
          <rect x="-14.2" y="-18.8" width="25.4" height="12.2" rx="6.1" fill={LAV} />
          {/* Belly shading */}
          <path d="M-13.7,-11.4 Q-12.4,-6.6 -8.1,-6.6 H5.1 Q9.6,-6.6 10.9,-11.6 Q5,-8.9 -1.5,-8.9 Q-8,-8.9 -13.7,-11.4 Z" fill={PERI} />
          {/* Cream stripe */}
          <rect x="-5.6" y="-18.8" width="4.8" height="9.9" fill={CREAM} />

          {/* Amber collar & round tag */}
          <path d="M4.6,-21.4 Q5,-14.4 11,-12.2 L12,-14.3 Q7.2,-16 7,-21.6 Z" fill={AMB} />
          <circle cx="8" cy="-11.2" r="2" fill={AMB} />

          {/* Articulated head (sniffs, tilts curiously, bobs on hop) */}
          <g className="tp-head">
            {/* Far ear */}
            <path className="tp-ear-far" d="M10.4,-26.6 Q9.2,-34.8 14.6,-34.4 Q18.4,-33.8 17.6,-26.6 Z" fill={PERI} />
            {/* Head pebble */}
            <rect x="6.4" y="-29.2" width="16.6" height="14.8" rx="7.3" fill={LAV} />
            {/* Dark visor */}
            <rect x="11.4" y="-26.4" width="10.6" height="8" rx="3.8" fill={INK} />

            {/* Visor eyes: ^ ^ when celebrating, glowing dots otherwise */}
            {happyEyes ? (
              <g fill="none" stroke={AMB} strokeWidth="2.1" strokeLinecap="round">
                <path d="M13.2,-22 Q14.6,-24.2 16,-22" />
                <path d="M17.6,-22 Q19,-24.2 20.4,-22" />
              </g>
            ) : (
              <path
                className="tp-eye"
                d="M14.7,-22.5 h.01 M19.1,-22.5 h.01"
                fill="none"
                stroke={AMB}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            )}

            {/* Happy coral tongue */}
            <path className="tp-tongue" d="M17.6,-15.4 q.2,3.3 1.9,3.2 q1.7,-.2 1.2,-3.6 Z" fill={CORAL} />

            {/* Near floppy ear */}
            <path className="tp-ear-near" d="M9,-28 Q5.2,-28.4 4.6,-23.2 Q4.2,-19 6.6,-17.4 Q9.8,-19.4 10.8,-24.2 Q11.4,-27.2 9,-28 Z" fill={SHADE} />

            {/* Sniff air-puffs (visible only while sniffing the field) */}
            {state === "sniff" && (
              <g className="tp-sniff-puffs" fill="none" stroke={AMB} strokeWidth="1.4" strokeLinecap="round">
                <path className="tp-sniff-line-1" d="M25.5,-17.5 q2.6,-1.2 4.2,.4" />
                <path className="tp-sniff-line-2" d="M25.2,-14.4 q3.2,-.2 4.8,1.5" />
                <circle className="tp-sniff-dot" cx="27.5" cy="-19.8" r="1" fill={CORAL} stroke="none" />
              </g>
            )}
          </g>
        </g>
      </g>

      {/* Curious floating "?" accent (outer group positions & un-mirrors; inner group bobs) */}
      {state === "curious" && (
        <g transform={facing === "left" ? "translate(24 -36) scale(-1 1)" : "translate(24 -36)"}>
          <g className="tp-question-bob">
            <circle cx="0" cy="0" r="6.2" fill={AMB} />
            <text
              x="0"
              y="3.1"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="800"
              fill={INK}
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              ?
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}
