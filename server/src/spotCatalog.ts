/**
 * Spot's wardrobe & doghouse shop catalog (hats, costumes, premium coat colors, 5 doghouse levels).
 * Treats live in spotCompanion.ts. Client artwork/labels for every id here live in
 * client/src/components/spot (spotWardrobe.ts).
 *
 * Price bands (cheapest -> most expensive) drive the shop tab order:
 * Treats 50-150 -> Colors 150-250 -> Hats 200-600 -> Costumes 150-1000 -> Doghouse 150-1500.
 * A good study day earns roughly 40-60 pts, so the cheapest treat is about two days of lectures,
 * a new color a few days, and the mansion roughly the whole term of steady work.
 */
export type SpotShopKind = "color" | "hat" | "costume" | "house";

export type SpotShopItem = {
  id: string;
  kind: SpotShopKind;
  cost: number;
  /** Doghouse level this item unlocks (kind === "house"). */
  level?: number;
};

export const SPOT_FREE_COATS = ["silver", "midnight", "sky", "peach", "mint", "rose"] as const;
export const SPOT_PREMIUM_COATS = ["snow", "cocoa", "coral", "teal", "lemon", "grape"] as const;

export const SPOT_SHOP_ITEMS: readonly SpotShopItem[] = [
  // Colors (premium coats: standard/classic tones first -> vibrant exotic later)
  { id: "color_snow", kind: "color", cost: 150 },
  { id: "color_cocoa", kind: "color", cost: 150 },
  { id: "color_coral", kind: "color", cost: 200 },
  { id: "color_teal", kind: "color", cost: 200 },
  { id: "color_lemon", kind: "color", cost: 250 },
  { id: "color_grape", kind: "color", cost: 250 },
  // Hats
  { id: "hat_bow", kind: "hat", cost: 200 },
  { id: "hat_cap", kind: "hat", cost: 230 },
  { id: "hat_beanie", kind: "hat", cost: 250 },
  { id: "hat_party", kind: "hat", cost: 280 },
  { id: "hat_sun", kind: "hat", cost: 330 },
  { id: "hat_chef", kind: "hat", cost: 380 },
  { id: "hat_tophat", kind: "hat", cost: 420 },
  { id: "hat_grad", kind: "hat", cost: 450 },
  { id: "hat_wizard", kind: "hat", cost: 520 },
  { id: "hat_crown", kind: "hat", cost: 600 },
  // Costumes
  { id: "costume_sweater", kind: "costume", cost: 150 },
  { id: "costume_scarf", kind: "costume", cost: 400 },
  { id: "costume_bumblebee", kind: "costume", cost: 480 },
  { id: "costume_hotdog", kind: "costume", cost: 520 },
  { id: "costume_raincoat", kind: "costume", cost: 550 },
  { id: "costume_cape", kind: "costume", cost: 700 },
  { id: "costume_gown", kind: "costume", cost: 850 },
  { id: "costume_astronaut", kind: "costume", cost: 1000 },
  // Doghouse upgrades (level 1 is the free starter house; buy in order)
  { id: "house_2", kind: "house", cost: 150, level: 2 },
  { id: "house_3", kind: "house", cost: 400, level: 3 },
  { id: "house_4", kind: "house", cost: 800, level: 4 },
  { id: "house_5", kind: "house", cost: 1500, level: 5 },
];

export const SPOT_SHOP_BY_ID = new Map(SPOT_SHOP_ITEMS.map((i) => [i.id, i]));
export const SPOT_MAX_DOGHOUSE_LEVEL = 5;

/** Cozy Name Sweater is earned after passing this many different lecture quizzes (70%+). */
export const SPOT_SWEATER_QUIZ_PASSES = 3;
/** A new premium color needs this many active study days since the previous one (or since starting). */
export const SPOT_COLOR_ACTIVE_DAYS = 3;
/**
 * Doghouse levels 3-5 also need progress, not just points: at least this many of the key features
 * (lectures reviewed, quizzes passed, study tasks done, mock exams done) at this % of what exists for
 * the student's enrolled courses. Fewer than 3 features available -> all available ones are required.
 */
export const SPOT_HOUSE_FEATURES_REQUIRED = 3;
export const SPOT_HOUSE_GATE_PCT: Record<number, number> = { 3: 40, 4: 60, 5: 80 };
