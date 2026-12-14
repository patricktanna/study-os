/**
 * Shop artwork for Spot's wardrobe: hats are drawn on their own, costumes and colors are shown on Spot himself,
 * and every doghouse level is previewed with SpotDoghouseArt. All drawings come from spotArtwork.ts so the
 * icon always matches what Spot actually wears.
 */
import { buildSpotMarkup, hatMarkup, type SpotCoat } from "./spotArtwork.ts";
import { SpotDoghouseArt } from "./SpotDoghouseArt.tsx";

export function SpotWardrobeIcon({ id, coat = "silver", petName = "Spot" }: { id: string; coat?: SpotCoat; petName?: string }) {
  if (id.startsWith("hat_")) {
    return (
      <svg viewBox="0 -49 30 25" className="w-11 h-11 shrink-0 drop-shadow-sm" aria-hidden="true">
        <g dangerouslySetInnerHTML={{ __html: hatMarkup(id) }} />
      </svg>
    );
  }
  if (id.startsWith("costume_")) {
    return (
      <svg viewBox="-24 -40 54 44" className="w-12 h-11 shrink-0" aria-hidden="true">
        <g dangerouslySetInnerHTML={{ __html: buildSpotMarkup("stroll", coat, null, { costume: id, petName }) }} />
      </svg>
    );
  }
  return null;
}

/** Spot in a given coat color (used for the Colors tab). */
export function SpotColorIcon({ coat }: { coat: SpotCoat }) {
  return (
    <svg viewBox="-20 -39 46 42" className="w-11 h-11 shrink-0" aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: buildSpotMarkup("stroll", coat, null) }} />
    </svg>
  );
}

export function SpotHouseIcon({ level }: { level: number }) {
  return <SpotDoghouseArt level={level} preview />;
}

/** Mystery "?" + padlock graphic shown for rewards the user cannot afford or unlock yet. */
export function SpotMysteryIcon({ size = "tile" }: { size?: "tile" | "house" }) {
  const cls = size === "house" ? "w-16 h-12 shrink-0" : "w-11 h-11 shrink-0";
  return (
    <svg viewBox="0 0 48 48" className={cls} aria-hidden="true">
      <rect
        x="4"
        y="4"
        width="40"
        height="40"
        rx="12"
        fill="rgba(99, 102, 241, 0.1)"
        stroke="rgba(129, 140, 248, 0.45)"
        strokeWidth="1.6"
        strokeDasharray="3.5 2.5"
      />
      <circle cx="11" cy="11" r="1.2" fill="#a5b4fc" opacity=".7" />
      <circle cx="36" cy="13" r="1" fill="#fde047" opacity=".75" />
      <text
        x="23"
        y="30"
        textAnchor="middle"
        fontSize="21"
        fontWeight="800"
        fontFamily="ui-rounded, system-ui, sans-serif"
        fill="#818cf8"
      >
        ?
      </text>
      <g transform="translate(30, 30)">
        <rect x="0" y="0" width="14" height="14" rx="5" fill="#1e1b4b" stroke="rgba(129, 140, 248, 0.55)" strokeWidth="1" />
        <path d="M4.5,6 V4.5 A2.5,2.5 0 0 1 9.5,4.5 V6" fill="none" stroke="#fbbf24" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="3.5" y="6" width="7" height="5" rx="1.4" fill="#fbbf24" />
      </g>
    </svg>
  );
}
