/**
 * What "Report this AI result" sends (STORE_FIX_SPEC 3.2 step 6, review fix 2026-12-03): a report carries
 * the AI's output only. Her own words go in by reference, never as text, and an output she has
 * changed is no longer the AI's, so it has no report button. Static: it reads the client's files,
 * like storeClient.test.ts.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

/** JavaScript/TSX source without its comments (good enough for these files: no `//` inside strings that matter). */
const withoutComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

/** The body of `function name(…) { … }`, up to its closing brace at the start of a line. */
function functionBody(src: string, name: string): string {
  const start = src.indexOf(`function ${name}(`);
  expect(start, name).toBeGreaterThan(-1);
  const end = src.indexOf("\n}", start);
  expect(end, name).toBeGreaterThan(start);
  return src.slice(start, end);
}

/** The `<ReportAiButton kind="…"` tag of one kind and the JSX in front of it on its own line(s). */
function guardOf(src: string, kind: string): string {
  const at = src.indexOf(`<ReportAiButton kind="${kind}"`);
  expect(at, kind).toBeGreaterThan(-1);
  return src.slice(src.lastIndexOf("{", at), at);
}

describe("a report holds the AI's output, never her own words", () => {
  it("lecture question and final review both report the explanation after it has been loaded", () => {
    const src = withoutComments(read("client/src/components/LectureQuizzes.tsx"));
    const body = functionBody(src, "QuestionExplanation");
    expect(body).toContain('kind="lecture_quiz"');
    expect(body).toContain("details?.explanation");
    expect(body).toContain("details ? question.options[details.correct_index] : null");
    expect(body).toContain('details ? \'explanation\' : \'question\'');
    expect(functionBody(src, "Results")).toContain("<QuestionExplanation attempt={attempt} question={q}");
    expect(src.match(/kind="lecture_quiz"/g)).toHaveLength(1);
    const report = body.slice(body.indexOf("<ReportAiButton"));
    expect(report).not.toContain("question.choice");
    expect(report).not.toContain("getJSON");
  });

  it("graded course mock reports include the shown explanation and correct option, never the student's chosen answer", () => {
    const src = withoutComments(read("client/src/components/CourseMockExams.tsx"));
    const at = src.indexOf('<ReportAiButton kind="mock_question"');
    const report = src.slice(at, src.indexOf("/>", at));
    expect(report).toContain("q.explanation");
    expect(report).toContain("q.correct_index !== undefined ? q.options[q.correct_index] : null");
    expect(report).not.toContain("q.choice");
    expect(functionBody(src, "PaperReview")).toContain(report);
  });
  it("combined lecture notes: each summary line with a reference to her passage, never its text", () => {
    const src = withoutComments(read("client/src/components/CreateLectureNotes.tsx"));
    const body = functionBody(src, "placementText");
    // The AI's summary line goes in as text …
    expect(body).toContain("block.text");
    // … her passage only as where it came from.
    expect(body).toMatch(/"↳ " \+ block\.source \+ ":" \+ block\.id/);
    expect(body).not.toMatch(/\bruns\b/);
    // Nothing else in the file reads her passage's words for a report either.
    expect(src).not.toMatch(/\bruns\b/);
    expect(src).toContain("excerpt={placed}");
  });

  it("combined lecture notes: once she has edited the summary, its lines go in by number, never as text", () => {
    const src = withoutComments(read("client/src/components/CreateLectureNotes.tsx"));
    const body = functionBody(src, "placementText");
    expect(body).toMatch(/function placementText\([^)]*\bsummaryEdited: boolean\)/);
    // The line's text only while the summary is still the AI's.
    expect(body).toMatch(/summaryEdited \? "summary line " \+ number : block\.text/);
    expect(body.match(/block\.text/g)).toHaveLength(1);
    expect(src).toContain("placementText(created, summaryEdited)");
    // The flag comes from the saved summary, through the notes panel; unknown counts as edited.
    const personal = withoutComments(read("client/src/components/PersonalLectureNotes.tsx"));
    expect(personal).toContain("<CreateLectureNotes path={combinedPath} sources={data} summaryEdited={summaryEdited}");
    const saved = withoutComments(read("client/src/components/SavedLecture.tsx"));
    expect(saved).toContain("summaryEdited={summary?.edited ?? true}");
  });

  it("quiz marking: her answer by reference, the AI's mark and feedback as text", () => {
    const src = withoutComments(read("client/src/screens/Quiz.tsx"));
    const at = src.indexOf('kind="quiz_marking"');
    expect(at).toBeGreaterThan(-1);
    const button = src.slice(at, src.indexOf("/>", at));
    expect(button).toContain("question:${q.id}");
    expect(button).toContain("result.feedback");
    expect(button).not.toMatch(/\$\{answer\}|\banswer\b\s*[+,}]/);
  });

  it("law case practice: her written answer goes in by reference only, never its words", () => {
    const src = withoutComments(read("client/src/components/LawCasePractice.tsx"));
    const markAt = src.indexOf('kind="quiz_marking"');
    expect(markAt).toBeGreaterThan(-1);
    const markBtn = src.slice(markAt, src.indexOf("/>", markAt));
    expect(markBtn).toContain("question:${questionId}");
    expect(markBtn).toContain("grade.overall_feedback");
    expect(markBtn).not.toMatch(/submittedAnswer|freeAnswer|sections/);

    const qAt = src.indexOf('kind="quiz_question"');
    expect(qAt).toBeGreaterThan(-1);
    const qBtn = src.slice(qAt, src.indexOf("/>", qAt));
    expect(qBtn).toContain("scenario");
    expect(qBtn).toContain("result.model_answer");
    expect(qBtn).not.toMatch(/submittedAnswer|freeAnswer|sections/);
  });
});

describe("an output she has changed is not reported as the AI's", () => {
  it("lecture summary: no button while summary.edited", () => {
    const src = withoutComments(read("client/src/components/SavedLecture.tsx"));
    expect(src).toMatch(/type Summary = \{[^}]*\bedited: boolean/);
    expect(guardOf(src, "lecture_summary")).toMatch(/!summary\??\.edited\s*&&\s*$/);
    // The only lecture_summary button is the guarded one.
    expect(src.match(/kind="lecture_summary"/g)).toHaveLength(1);
  });

  it("ink reading: no button once she has corrected or reviewed it", () => {
    const src = withoutComments(read("client/src/components/AnnotatedSummary.tsx"));
    expect(src).toMatch(/type Annotation = [\s\S]*?\breviewed: boolean;[\s\S]*?\};/);
    expect(guardOf(src, "ink_reading")).toMatch(/!row\.reviewed\b/);
    expect(src.match(/kind="ink_reading"/g)).toHaveLength(1);
    // The client can only check it because the server sends it.
    const server = read("server/src/lectureAnnotations.ts");
    expect(server).toMatch(/const columns = "[^"]*\breviewed\b/);
    expect(server).toContain("reviewed: !!row.reviewed");
  });

  it("note summary: an edited summary is left out of the excerpt", () => {
    const src = withoutComments(read("client/src/screens/Notes.tsx"));
    expect(src).toContain("summaryText(note.summary_edited ? null : note.ai_summary_md");
    // The excerpt is a string, so an empty one (no terms, no mind map) hides the button.
    expect(src).not.toMatch(/excerpt=\{\(\) => summaryText\(note\./);
  });

  it("page reading: only the AI's first reading, before she answered, corrected or checked it", () => {
    const src = withoutComments(read("client/src/components/SketchNotes.tsx"));
    expect(guardOf(src, "note_reading")).toMatch(/state\.revision === 1 && !state\.verified\s*&&\s*$/);
  });

  it("note readings under a lecture: only pages still in the AI's first reading go in", () => {
    const src = withoutComments(read("client/src/components/PersonalLectureNotes.tsx"));
    // The button only when some passage is still the AI's …
    expect(guardOf(src, "note_reading")).toMatch(/note\.sketch_passages\?\.some\(p => p\.ai\) \? $/);
    // … and the excerpt holds only those passages.
    expect(src).toMatch(/excerpt=\{\(\) => \(note\.sketch_passages \?\? \[\]\)\.filter\(p => p\.ai\)\.map\(/);
    // The server marks a passage only while its page is unanswered, uncorrected and unchecked.
    const server = withoutComments(read("server/src/sketchRoutes.ts"));
    expect(server).toMatch(/row\.revision === 1 && !row\.verified \? \{ ai: true as const \} : \{\}/);
  });
});
