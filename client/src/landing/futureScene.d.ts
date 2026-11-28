/** What the scene's drawing code is told about the page (see Trail.tsx, which builds it). */
export type SceneApi = {
  /** The page's width and the height of the first screen, in pixels. */
  W: number; H: number;
  phone: boolean;
  /** Pixels per mountain-grid unit, for object sizes (uniform), and the ridges' own stretch. */
  s: number; kx: number; ky: number;
  /** A point on the 1440 x 420 mountain grid, in page pixels. */
  place: (gx: number, gy: number) => { x: number; y: number };
  /** The grid y of a ridge's top edge at grid x (0 the farthest ridge, 2 the nearest). */
  ridgeY: (ridge: number, gx: number) => number;
  /** The grid x at the page's left and right edges. */
  gxMin: number; gxMax: number;
  /** The grid x the trail's switchbacks stay within. */
  trailBand: [number, number];
  /** The summit, and the trail's corners from the foot of the first screen up to the cap, in pixels. */
  peak: { x: number; y: number };
  climb: { x: number; y: number }[];
  /** What stands above the scene: the sign-in column and, on a wide screen, the phone beside it. */
  column: { x: number; y: number; w: number; h: number };
  mock: { x: number; y: number; w: number; h: number } | null;
  /** The city by day (classes) instead of by night (studying). */
  day?: boolean;
  /** The mountain's three ridge fills as the page draws them, farthest first: they differ by day. */
  ridgeFills?: string[];
};
/** SVG markup for each depth of the scene, back to front, and the CSS that animates it. */
export type SceneLayers = { sky?: string; far?: string; mid?: string; near?: string; top?: string; css?: string };
export const drawScene: {
  (a: SceneApi): SceneLayers;
  /** How the day looks on the page itself (repeated in sceneTime.ts, DAY_LOOK; a test keeps them equal). */
  DAY?: { sky: string; ridges: { fill: string; opacity?: number; rim?: string }[] };
};
