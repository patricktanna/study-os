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
