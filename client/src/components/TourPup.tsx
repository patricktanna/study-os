/**
 * Termie's robot pup in the interactive tour — powered by Spot's unified articulated
 * SVG model (`spotArtwork.ts`) so his 4 legs are cleanly anchored inside his body in every
 * tour state (no disconnected stub legs or flipped shadows).
 *
 * Maps the 5 tour states cleanly onto Spot's expressive poses:
 *   - "run"     -> "trot"    (alternating 4-leg stride + soft trailing dust puffs)
 *   - "sniff"   -> "sniff"   (nose dipped toward the highlighted control)
 *   - "sit"     -> "sit"     (seated cleanly with gentle tail wag & blink)
 *   - "hop"     -> "hop"     (celebratory hop with ^ ^ eyes + golden antenna sparkles)
 *   - "curious" -> "sitTilt" (head-tilt with floating "?" accent)
 */
import { useEffect, useMemo } from "react";
import { useT } from "../i18n.tsx";
import { resolvePetName, useSpotOptional } from "./spot/SpotContext.tsx";
import { buildSpotMarkup, injectSpotCss, type SpotCoat, type SpotFx, type SpotPose } from "./spot/spotArtwork.ts";
import "./tour.css";

export type PupState = "run" | "sniff" | "sit" | "hop" | "curious";

const STATE_MAP: Record<PupState, { pose: SpotPose; fx: SpotFx }> = {
  run: { pose: "trot", fx: null },
  sniff: { pose: "sniff", fx: null },
  sit: { pose: "sit", fx: null },
  hop: { pose: "hop", fx: "sparks" },
  curious: { pose: "sitTilt", fx: null },
};

export interface TourPupProps {
  state: PupState;
  /** Which way the pup faces: "right" (default SVG orientation) or "left" (mirrored). */
  facing?: "left" | "right";
  size?: number;
  className?: string;
}

export default function TourPup({ state, facing = "right", size = 56, className = "" }: TourPupProps) {
  const spot = useSpotOptional();
  const { lang } = useT();

  useEffect(() => {
    injectSpotCss();
  }, []);

  const dir: 1 | -1 = facing === "left" ? -1 : 1;
  const { pose, fx } = STATE_MAP[state] ?? STATE_MAP.sit;
  const coat: SpotCoat = spot?.state?.available ? spot.state.activeCoat : "silver";
  const petName = spot?.state?.available ? resolvePetName(spot.state.petName, lang) : "Spot";
  const sweaterOn = Boolean(spot?.state?.available && spot.state.sweaterOn);

  const markup = useMemo(
    () => buildSpotMarkup(pose, coat, fx, { petName, sweaterOn, dir }),
    [pose, coat, fx, petName, sweaterOn, dir],
  );

  // Match SpotPetOverlay's exact 72x52 viewBox aspect ratio (1:1 proportions with desktop-pet Spot)
  const height = Math.round((size * 52) / 72);

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={height}
      viewBox="-34 -46 72 52"
      className={`tp-pup ${className}`}
      style={{ overflow: "visible" }}
    >
      {/* Trailing dust puffs while trotting to the next step */}
      {state === "run" && (
        <g className="tp-dust" transform={dir === -1 ? "scale(-1 1)" : undefined}>
          <circle className="tp-dust-1" cx="-18" cy="-1.5" r="2.4" fill="#c4bbff" opacity="0.65" />
          <circle className="tp-dust-2" cx="-23" cy="-4.5" r="1.9" fill="#ede9fe" opacity="0.8" />
          <circle className="tp-dust-3" cx="-15" cy="-5.5" r="1.4" fill="#a5a0f0" opacity="0.55" />
        </g>
      )}

      {/* Articulated Spot model (uses internal scale(dir, 1) so shadows & sweater text stay upright) */}
      <g
        className={`sp-pose-${pose}`}
        transform={`scale(${dir}, 1)`}
        dangerouslySetInnerHTML={{ __html: markup }}
      />

      {/* Curious floating "?" accent (always upright, positioned above Spot's tilted head) */}
      {state === "curious" && (
        <g transform={`translate(${dir === -1 ? -22 : 22} -37)`}>
          <g className="tp-question-bob">
            <circle cx="0" cy="0" r="6" fill="#fbbf24" />
            <text
              x="0"
              y="3"
              textAnchor="middle"
              fontSize="9.2"
              fontWeight="800"
              fill="#1c1b33"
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
