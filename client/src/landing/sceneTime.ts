/**
 * Day or night on the front page's first screen. The city round the mountain (futureScene.js)
 * has two lights: by day, when classes are; by night, when the studying happens. The page's theme
 * button chooses: light is day, dark is night, and "system" (where everyone starts) follows the
 * visitor's own clock.
 */
export type SceneTime = "day" | "night";

/** Day from six in the morning until six in the evening, by the visitor's own clock. */
export function clockSceneTime(now: Date = new Date()): SceneTime {
  const h = now.getHours();
  return h >= 6 && h < 18 ? "day" : "night";
}

/** The light for a theme setting: "system" leaves it to the clock (`clock`, or the time now). */
export function sceneTimeFor(theme: "light" | "dark" | "system", clock: SceneTime = clockSceneTime()): SceneTime {
  return theme === "light" ? "day" : theme === "dark" ? "night" : clock;
}

/**
 * How the day looks on the page itself: the sky behind the first screen and the mountain's two
 * farther ridges. The scene's drawing code decides these (futureScene.js, `drawScene.DAY`), but
 * the page must paint them before that code has loaded, so they are repeated here.
 * server/test/landingScene.test.ts fails if the two drift apart. The nearest ridge is the same
 * by day and night: it is the seam to the rest of the page, which is always dark.
 */
export const DAY_LOOK: {
  sky: string;
  ridges: [{ fill: string; opacity: number }, { fill: string; rim: string }, { fill: string }];
} = {
  sky: "linear-gradient(180deg, rgb(12,30,128) 0%, rgb(22,60,184) 40%, rgb(18,68,188) 70%, rgb(16,72,186) 100%)",
  ridges: [{ fill: "#8fa4f0", opacity: 0.6 }, { fill: "#4553b8", rim: "rgba(255,244,190,0.9)" }, { fill: "#24243e" }],
};
