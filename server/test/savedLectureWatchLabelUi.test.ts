import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("SavedLecture reader watch-video label visibility on mobile", () => {
  it("renders the external watch-video pill with visible label in TH and EN without hiding on mobile", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { SavedLecture } = await import(new URL("../../client/src/components/SavedLecture.tsx", import.meta.url).href);

    const which = {
      code: "LAW3108",
      tab: "notes" as const,
      lecture: {
        no: 1,
        url: "https://ondemand.ru.ac.th/course/law3108/",
        has_summary: true,
        transcript: { cues: 120, minutes: 55 },
      },
    };

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const thHtml = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(SavedLecture, { which, onDeleted: () => {} })),
    );
    expect(thHtml).toContain('href="https://ondemand.ru.ac.th/course/law3108/"');
    expect(thHtml).toContain('aria-label="ดูวิดีโอ (เปิดเว็บรามฯ)"');
    expect(thHtml).toContain(">ดูวิดีโอ ↗<");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enHtml = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(SavedLecture, { which, onDeleted: () => {} })),
    );
    expect(enHtml).toContain('aria-label="Watch (opens RU&#x27;s site)"');
    expect(enHtml).toContain(">Watch ↗<");

    // Ensure the watch-video span in LectureReader does not hide on mobile with `hidden sm:inline`.
    const src = read("client/src/components/SavedLecture.tsx");
    const tabsStart = src.indexOf('data-tour="lecture-summary-tabs"');
    const tabsEnd = src.indexOf("</div>", tabsStart);
    const tabsBlock = src.slice(tabsStart, tabsEnd);
    const watchAnchor = tabsBlock.slice(tabsBlock.indexOf("<a href={lecture.url}"));
    expect(watchAnchor).not.toContain("hidden sm:inline");
    expect(watchAnchor).toContain("rounded-lg border");
  });
});
