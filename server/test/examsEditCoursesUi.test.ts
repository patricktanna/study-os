import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("Exams screen EditCoursesButton discoverability", () => {
  it("renders a compact EditCoursesButton in the Exams header when courses are chosen and opens TermCoursesPicker", () => {
    const examsSrc = read("client/src/screens/Exams.tsx");
    expect(examsSrc).toContain('import TermCoursesPicker, { EditCoursesButton } from "../components/TermCourses.tsx"');
    expect(examsSrc).toContain("const [editing, setEditing] = useState(false);");

    const headerIdx = examsSrc.indexOf('data-tour="exams-list"');
    const btnIdx = examsSrc.indexOf("<EditCoursesButton count={mine.size} onClick={() => setEditing(true)} tourTarget={false} compact />");
    const chosenGuardIdx = examsSrc.indexOf("data.chosen !== false");
    const pickerIdx = examsSrc.indexOf("<TermCoursesPicker");

    expect(headerIdx).toBeGreaterThan(-1);
    expect(chosenGuardIdx).toBeGreaterThan(headerIdx);
    expect(btnIdx).toBeGreaterThan(chosenGuardIdx);
    expect(pickerIdx).toBeGreaterThan(btnIdx);
    expect(examsSrc).toContain("setEditing(false);");
    expect(examsSrc).toContain("setAttempt((n) => n + 1);");
    // Keeps CalendarSyncLink out of Exams header (stays in Home Calendar + Settings).
    expect(examsSrc).not.toContain("CalendarSyncLink");
  });

  it("formats compact EditCoursesButton label for single chosen course in Thai and English", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { EditCoursesButton } = await import(
      new URL("../../client/src/components/TermCourses.tsx", import.meta.url).href
    );

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const thHtml = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(EditCoursesButton, { count: 1, onClick: () => {}, tourTarget: false, compact: true })),
    );
    expect(thHtml).toContain("แก้ไขวิชา (1)");
    expect(thHtml).not.toContain('data-tour="trail-courses-btn"');

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enHtml = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(EditCoursesButton, { count: 1, onClick: () => {}, tourTarget: false, compact: true })),
    );
    expect(enHtml).toContain("Edit courses (1)");
    expect(enHtml).not.toContain('data-tour="trail-courses-btn"');
  });
});
