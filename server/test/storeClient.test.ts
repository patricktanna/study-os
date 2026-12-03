/**
 * The client side of the store fixes (STORE_FIX_SPEC 3.2): Sign in with Apple, the App Review
 * sign-in, the apps' login page without the front page, "Report this AI result", no price or
 * paywall, wording that fits the apps, and what the apps hide. Static: it reads the client's files,
 * like the other client tests, plus two small runs of native.ts with a stand-in for the app's bridge.
 */
import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { appleSignInNatively, googleSignInInApp } from "../../client/src/native.js";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");

/** Every file under client/src (relative paths), optionally leaving one folder out. */
function clientFiles(dir = "client/src/"): string[] {
  return readdirSync(new URL(dir, root)).flatMap((name) => {
    const path = dir + name;
    return statSync(new URL(path, root)).isDirectory() ? clientFiles(path + "/") : [path];
  });
}

/** The two blocks of i18n.tsx as key → value (one `"key": "value",` per line). */
function dictionaries(): { th: Map<string, string>; en: Map<string, string> } {
  const text = read("client/src/i18n.tsx");
  const thStart = text.indexOf("\n  th: {\n");
  const enStart = text.indexOf("\n  en: {\n");
  const end = text.indexOf("\n};", enStart);
  expect(thStart).toBeGreaterThan(-1);
  expect(enStart).toBeGreaterThan(thStart);
  const parse = (block: string) => {
    const map = new Map<string, string>();
    for (const m of block.matchAll(/^\s+"([\w.-]+)": "((?:[^"\\]|\\.)*)",?$/gm)) map.set(m[1], JSON.parse(`"${m[2]}"`));
    return map;
  };
  return { th: parse(text.slice(thStart, enStart)), en: parse(text.slice(enStart, end)) };
}

/** JavaScript/TSX source without its comments (good enough for these files: no `//` inside strings that matter). */
const withoutComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

const KINDS = [
  "note_summary", "note_reading", "quiz_question", "quiz_marking", "course_summary",
  "chapter_suggestion", "document_reading", "lecture_summary", "lecture_notes", "ink_reading",
  "lecture_quiz", "mock_question",
];
const REASONS = ["wrong", "harmful", "other"];

const NEW_KEYS = [
  "auth.apple", "auth.appleFailed", "auth.appleNoEmail", "auth.appleRelayHint", "auth.appleNoAccountYet",
  "land.signinDataApple", "land.registerBoth", "land.signupsClosedOnApp", "rem.notify.app", "map.noLocationApp",
  "auth.review.open", "auth.review.submit", "auth.review.wrong", "auth.review.failed", "support.link",
  "aiReport.open", "aiReport.title", "aiReport.reason", "aiReport.reason.wrong", "aiReport.reason.harmful",
  "aiReport.reason.other", "aiReport.comment", "aiReport.what", "aiReport.send", "aiReport.cancel",
  "aiReport.sent", "aiReport.failed", "aiReport.tooMany",
];
const CHANGED_KEYS = ["auth.notInvited", "auth.appTooOld", "rem.push.native-app"];
const NEW_FILES = [
  "client/src/appleSignIn.ts", "client/src/aiReport.ts",
  "client/src/components/AppleSignInButton.tsx", "client/src/components/ReportAiButton.tsx",
];

/** The placement table of 3.2 step 6: each of these shows an AI output and carries the report button. */
const PLACED = [
  "client/src/screens/Notes.tsx", "client/src/components/SketchNotes.tsx", "client/src/components/PersonalLectureNotes.tsx",
  "client/src/screens/Quiz.tsx", "client/src/screens/Review.tsx", "client/src/screens/Mock.tsx",
  "client/src/screens/Library.tsx", "client/src/components/SavedLecture.tsx", "client/src/components/CreateLectureNotes.tsx",
  "client/src/components/AnnotatedSummary.tsx", "client/src/components/LectureQuizzes.tsx", "client/src/components/CourseMockExams.tsx",
];

/** Each `<ReportAiButton …/>` in a file, as the text from the tag to its `/>`. */
const buttonsIn = (src: string) => [...src.matchAll(/<ReportAiButton\b[\s\S]*?\/>/g)].map((m) => m[0]);

describe("Report this AI result", () => {
  it("the client's lists are exactly the agreed kinds and reasons, and it asks the server whether reports are on", () => {
    const src = read("client/src/aiReport.ts");
    const list = (name: string) => {
      const m = new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const;`).exec(src);
      expect(m, name).not.toBeNull();
      return [...m![1].matchAll(/"([a-z_]+)"/g)].map((x) => x[1]);
    };
    expect(list("AI_REPORT_KINDS")).toEqual(KINDS);
    expect(list("AI_REPORT_REASONS")).toEqual(REASONS);
    expect(src).toContain("/api/auth/config");
    expect(src).toContain("aiReports");
    expect(src).toContain('"/api/ai/reports"');
    expect(src).toContain("slice(0, 2000)");
  });

  it("sits beside every AI disclaimer", () => {
    const disclaimers = ['t("notes.disclaimer")', 't("quiz.disclaimer")', 't("lec.disclaimer")'];
    const withDisclaimer = clientFiles().filter((f) => /\.tsx?$/.test(f) && disclaimers.some((d) => read(f).includes(d)));
    expect(withDisclaimer.length).toBeGreaterThan(0);
    for (const f of withDisclaimer) expect(read(f), f).toContain("<ReportAiButton");
  });

  it("is on every output of the placement table, always with one of the agreed kinds", () => {
    for (const f of PLACED) {
      const buttons = buttonsIn(read(f));
      expect(buttons.length, f).toBeGreaterThan(0);
      for (const b of buttons) {
        const kind = /\bkind="([a-z_]+)"/.exec(b)?.[1];
        expect(KINDS, `${f}: ${b.slice(0, 80)}`).toContain(kind);
      }
    }
    // Nowhere else in the app uses an unknown kind either.
    for (const f of clientFiles().filter((f) => f.endsWith(".tsx"))) {
      for (const b of buttonsIn(read(f))) expect(KINDS, f).toContain(/\bkind="([a-z_]+)"/.exec(b)?.[1]);
    }
  });

  it("the right kinds in the right places", () => {
    const notes = read("client/src/screens/Notes.tsx");
    expect(notes).toContain('kind="course_summary"');
    expect(notes).toContain('kind="note_summary"');
    for (const f of ["client/src/screens/Review.tsx", "client/src/screens/Mock.tsx", "client/src/components/PersonalLectureNotes.tsx"]) {
      expect(read(f), f).toContain("<ReportAiButton");
    }
    const library = read("client/src/screens/Library.tsx");
    expect(library).toContain('kind="document_reading"');
    expect(library).toContain('"ai_ocr"');
    expect(library).not.toContain('kind="course_summary"');
    expect(read("client/src/components/LectureQuizzes.tsx")).toContain('kind="lecture_quiz"');
    expect(read("client/src/components/CourseMockExams.tsx")).toContain('kind="mock_question"');
    expect(read("client/src/components/CreateLectureNotes.tsx")).toContain('kind="lecture_notes"');
    expect(read("client/src/components/AnnotatedSummary.tsx")).toContain('kind="ink_reading"');
    expect(read("client/src/components/SavedLecture.tsx")).toContain('kind="lecture_summary"');
    // The note view's button covers the summary PrivateNoteSummary draws: one per output.
    expect(read("client/src/components/PrivateNoteSummary.tsx")).not.toContain("<ReportAiButton");
  });

  it("the mock paper's button is only in the graded review, never while the clock runs", () => {
    const src = read("client/src/components/CourseMockExams.tsx");
    const runner = src.slice(src.indexOf("function PaperRunner"), src.indexOf("function PaperReview"));
    const review = src.slice(src.indexOf("function PaperReview"));
    expect(runner.length).toBeGreaterThan(0);
    expect(runner).not.toContain("<ReportAiButton");
    expect(review).toContain("<ReportAiButton");
  });

  it("the button: a thumbs-down (never the mock runners' flag), off until the server says so, a proper dialog", () => {
    const src = read("client/src/components/ReportAiButton.tsx");
    expect(src).toContain("thumbsDown");
    expect(src).not.toContain('name="flag"');
    expect(src).toContain("useAiReportsOn");
    expect(src).toContain('role="dialog"');
    expect(src).toContain('aria-modal="true"');
    expect(src).toContain("aria-labelledby");
    expect(src).toContain("isTopDialog(");
    expect(src).toContain('aria-label={t("aiReport.comment")}');
    expect(src).toContain("maxLength={1000}");
    expect(src).toContain('"TOO_MANY"');
    for (const key of ["aiReport.open", "aiReport.title", "aiReport.reason", "aiReport.what", "aiReport.send", "aiReport.cancel", "aiReport.sent", "aiReport.failed", "aiReport.tooMany"]) {
      expect(src, key).toContain(`t("${key}")`);
    }
  });
});

describe("no price, no paywall", () => {
  it("the subscription gate opens nothing and activates nothing", () => {
    const src = read("client/src/components/SubscriptionGate.tsx");
    expect(src).not.toContain("subscription/activate");
    expect(src).not.toContain("PaywallModal");
  });

  it("no subscription strings and no monthly price anywhere in the app", () => {
    expect(read("client/src/i18n.tsx")).not.toMatch(/^\s+"sub\./m);
    for (const f of clientFiles().filter((f) => !f.startsWith("client/src/legal/") && /\.(tsx?|css|html|json|md)$/.test(f))) {
      const text = read(f);
      for (const price of ["฿99", "99 บาท", "/เดือน"]) expect(text.includes(price), `${f}: ${price}`).toBe(false);
    }
  });
});

describe("the new and changed texts", () => {
  const { th, en } = dictionaries();
  const brand = read("client/src/brand.ts");
  const names = [
    /APP_NAME = "([^"]+)"/.exec(brand)?.[1], /APP_NAME_TH = "([^"]+)"/.exec(brand)?.[1], "StudyOS", "เทอมเทรล",
  ].filter((n): n is string => !!n);

  it("every new key is in both languages", () => {
    for (const key of [...NEW_KEYS, ...CHANGED_KEYS]) {
      expect(th.get(key), `th ${key}`).toBeTruthy();
      expect(en.get(key), `en ${key}`).toBeTruthy();
    }
    // Apple's own Thai name for the button, from iOS 27.2's AuthKitUI strings (review fix 2026-12-03)
    expect(th.get("auth.apple")).toBe("ลงชื่อเข้าด้วย Apple");
    expect(en.get("auth.apple")).toBe("Sign in with Apple");
  });

  it("says Apple's own words for ending Sign in with Apple, in both languages (owner 2026-12-03 (Q19))", () => {
    // iOS 27.2 (AuthenticationServices): the confirmation is "Stop Using Sign in with Apple for %@?" /
    // "หยุดใช้การลงชื่อเข้าด้วย Apple สำหรับ%@หรือไม่"; the entry's button is "Delete" / "ลบ".
    for (const key of ["auth.appleNoEmail", "auth.appleRelayHint"]) {
      expect(th.get(key), key).toContain("หยุดใช้การลงชื่อเข้าด้วย Apple สำหรับ {app}");
      expect(en.get(key), key).toContain("stop using Sign in with Apple for {app}");
    }
    for (const [key, value] of th) {
      expect(/ออกจาก\s*["“]?(การ)?ลงชื่อเข้าด้วย Apple/.test(value), key).toBe(false);
      // Any "remove {app} from … Apple" paraphrase (Google's own "เอา {app} ออกจาก…บัญชี Google" stays allowed).
      expect(/(ลบ|เอา)\s*\{app\}\s*ออกจาก[^.]{0,80}Apple/.test(value), key).toBe(false);
    }
    for (const [key, value] of en) {
      expect(/remov\w*[^.]{0,40}\bfrom\s*["“]?Sign in with Apple/i.test(value), key).toBe(false);
      expect(/remov\w*\s+\{app\}\s+from[^.]{0,60}Apple/i.test(value), key).toBe(false);
    }
  });

  it("the sign-in screen names both times the Apple token is used (owner 2026-12-03 (Q20))", () => {
    // handleAppleEvent queues the token after a consent-revoked too, so "only … when you delete your
    // account" would claim less use than the code makes (policy draft P4 names both).
    const thText = th.get("land.signinDataApple")!, enText = en.get("land.signinDataApple")!;
    expect(thText).toContain("ยกเลิกการเชื่อมต่อกับ Apple เมื่อบัญชีของคุณถูกลบ หรือเมื่อ Apple แจ้งเราว่าคุณหยุดใช้การลงชื่อเข้าด้วย Apple สำหรับ {app}");
    expect(thText).toContain("หยุดใช้การลงชื่อเข้าด้วย Apple สำหรับ {app}");
    expect(thText).not.toContain("ยกเลิกการเชื่อมกับ");
    expect(enText).toContain("end the link with Apple: when your account is deleted, or when Apple tells us that you stopped using Sign in with Apple for {app}.");
    expect(enText).toContain("stopped using Sign in with Apple for {app}");
    expect(enText).not.toMatch(/only[^.]*when you delete your account\./);
  });

  it("the apps' texts never send her to Safari, the Home Screen or a browser", () => {
    for (const key of ["auth.appTooOld", "rem.push.native-app", "rem.notify.app", "map.noLocationApp"]) {
      for (const value of [th.get(key)!, en.get(key)!]) {
        for (const word of ["Safari", "Home Screen", "หน้าจอโฮม", "browser", "เบราว์เซอร์"]) {
          expect(value.toLowerCase().includes(word.toLowerCase()), `${key}: ${word}`).toBe(false);
        }
      }
    }
  });

  it("nothing new calls the app a beta or a trial", () => {
    const keys = new Set([...NEW_KEYS, "auth.notInvited", "land.signupsClosedOnApp", "auth.appleNoAccountYet", "land.registerBoth"]);
    for (const key of keys) {
      for (const value of [th.get(key)!, en.get(key)!]) {
        for (const word of ["beta", "trial", "เบต้า", "ทดลอง"]) {
          expect(value.toLowerCase().includes(word), `${key}: ${word}`).toBe(false);
        }
      }
    }
  });

  it("the name is always {app}, never typed", () => {
    expect(names.length).toBeGreaterThan(2);
    for (const key of [...NEW_KEYS, ...CHANGED_KEYS]) {
      for (const value of [th.get(key)!, en.get(key)!]) {
        for (const name of names) expect(value.includes(name), `${key}: ${name}`).toBe(false);
      }
    }
  });
});

describe("the login page inside the apps", () => {
  const src = read("client/src/screens/Login.tsx");
  const lines = src.split("\n");
  /** Each line holding `marker`, with the three lines before it (where its guard must be). */
  const around = (marker: string) => lines.flatMap((line, i) => (line.includes(marker) ? [lines.slice(Math.max(0, i - 3), i + 1).join("\n")] : []));

  it("hides the front page: trail, Termie, App Store button, screenshots, the rest of the page, the picker, orbs and grid", () => {
    const markers = [
      "<TrailPath", "<TermieCallout", "<PhoneShot", "<LandingMore", "<UniversityPicker",
      "ref={cue}", "radial-gradient(circle, ${primary}", 'backgroundSize: "60px 60px"',
    ];
    for (const marker of markers) {
      const found = around(marker);
      expect(found.length, marker).toBeGreaterThan(0);
      for (const block of found) expect(block, marker).toContain("!inApp");
    }
    // The theme picker and the App Store badge share one row (so Termie fits above a phone browser's
    // bars), and the row is hidden as a whole: the badge's only use is inside it.
    const row = lines.findIndex((l) => l.includes("gap-3 md:block"));
    expect(row).toBeGreaterThan(-1);
    expect(lines[row]).toContain("{!inApp && <div");
    const rowEnd = lines.findIndex((l, i) => i > row && l.trim() === "</div>}");
    const badges = lines.flatMap((l, i) => (l.includes("<AppStoreButton") ? [i] : []));
    expect(badges).toHaveLength(1);
    expect(badges[0]).toBeGreaterThan(row);
    expect(badges[0]).toBeLessThan(rowEnd);
    expect(lines.slice(row, rowEnd + 1).join("\n")).toContain('t("uni.choose")');
  });

  it("keeps the dark sky behind the white card in the apps too", () => {
    for (const marker of ["#0f0c29", "DAY_LOOK.sky"]) {
      const found = around(marker);
      expect(found.length, marker).toBeGreaterThan(0);
      for (const block of found) expect(block, marker).not.toContain("!inApp");
    }
  });

  it("offers Apple, the review sign-in in the apps only, help, and says how to register", () => {
    expect(src).toContain("<AppleSignInButton");
    expect(src).toContain("takeAppleReturn()");
    expect(src).toContain('"/api/auth/review"');
    expect(src).toContain("inApp && methods?.review");
    expect(src).toContain('t("support.link")');
    expect(src).toContain('t("land.registerBoth")');
    expect(src).toContain('t("auth.appleNoAccountYet")');
    expect(src).toContain("land.signupsClosedOnApp");
    // The review form's fields are named for screen readers like every other field on the page.
    expect(src).toContain('autoComplete="current-password"');
  });

  it("the Apple button is Apple's white style in every theme", () => {
    const button = withoutComments(read("client/src/components/AppleSignInButton.tsx"));
    expect(button).not.toContain("dark");
    expect(button).toMatch(/#fff\b|#ffffff/i);
    expect(button).toContain("#000");
    expect(button).toContain('t("auth.apple")');
    expect(button).toContain('aria-hidden="true"');
  });

  it("Apple's three ways in talk to the right routes", () => {
    const apple = read("client/src/appleSignIn.ts");
    expect(apple).toContain("/api/auth/apple/native");
    expect(apple).toContain("/api/auth/apple/redeem");
    expect(apple).toContain("/api/auth/apple?web=");
    const native = read("client/src/native.ts");
    expect(native).toContain("AppAppleSignIn");
    expect(native).toContain("nonce");
  });
});

describe("what the apps hide or say differently", () => {
  it("Library: no bookmarklet, import row or help panel in the apps", () => {
    const src = read("client/src/screens/Library.tsx");
    const at = src.indexOf("javascript:(function");
    expect(at).toBeGreaterThan(-1);
    const effect = src.slice(src.lastIndexOf("useEffect(", at), at);
    expect(effect).toMatch(/if \(inNativeApp\(\)\) return;/);
  });

  it("Notes: printing and saving as text only outside the apps", () => {
    const src = read("client/src/screens/Notes.tsx");
    // Both buttons sit in one fragment that only renders outside the apps, and nowhere else.
    const guarded = /\{!inNativeApp\(\) && <>([\s\S]*?)<\/>\}/.exec(src)?.[1] ?? "";
    for (const marker of ["window.print", "onClick={downloadText}"]) {
      expect(guarded, marker).toContain(marker);
      expect(src.split(marker).length - 1, marker).toBe(1);
    }
  });

  it("Study plan: no calendar file on the iPhone; Reminders, Campus map: the apps' own words", () => {
    const plan = read("client/src/screens/StudyPlan.tsx");
    expect(plan).toMatch(/<ServerFileLink\s+kind="studyplan\.ics"/);
    expect(plan).toContain('nativePlatform() !== "ios"');
    const reminders = read("client/src/screens/Reminders.tsx");
    expect(reminders).toContain("rem.notify.app");
    expect(reminders).toContain("inNativeApp()");
    expect(read("client/src/screens/CampusMap.tsx")).toContain("map.noLocationApp");
  });

  it("help and support from the account menu and the front page's footer", () => {
    for (const f of ["client/src/components/Account.tsx", "client/src/components/Landing.tsx"]) {
      const src = read(f);
      expect(src, f).toContain('t("support.link")');
      expect(src, f).toContain('"/support/en/"');
    }
  });

  it("no new file handles a name or a picture", () => {
    for (const f of NEW_FILES) {
      const text = read(f);
      for (const word of ["fullName", "displayName", "avatar", "photoURL"]) {
        expect(text.toLowerCase().includes(word.toLowerCase()), `${f}: ${word}`).toBe(false);
      }
    }
  });
});

describe("Apple's own sheet in the iPhone app (native.ts)", () => {
  const g = globalThis as { Capacitor?: unknown };
  afterEach(() => { delete g.Capacitor; });
  const b64url = (buf: Buffer) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  it("gives Apple only the nonce's SHA-256 and the server the raw nonce", async () => {
    let asked = "";
    g.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => "ios",
      Plugins: { AppAppleSignIn: { start: async ({ nonce }: { nonce: string }) => { asked = nonce; return { identityToken: "tok", authorizationCode: "code" }; } } },
    };
    const sent: { identityToken: string; authorizationCode: string; nonce: string }[] = [];
    expect(await appleSignInNatively(async (body) => { sent.push(body); })).toBe("done");
    expect(sent).toHaveLength(1);
    expect(sent[0].identityToken).toBe("tok");
    expect(sent[0].authorizationCode).toBe("code");
    expect(sent[0].nonce).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(asked).toBe(b64url(createHash("sha256").update(sent[0].nonce).digest()));
    expect(asked).not.toBe(sent[0].nonce);
  });

  it("a closed or busy sheet is a cancel, sends nothing; any other failure is thrown", async () => {
    for (const code of ["CANCELLED", "BUSY"]) {
      g.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: { AppAppleSignIn: { start: async () => { throw { code }; } } } };
      let sent = false;
      expect(await appleSignInNatively(async () => { sent = true; })).toBe("cancelled");
      expect(sent).toBe(false);
    }
    g.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", Plugins: { AppAppleSignIn: { start: async () => { throw { code: "FAILED" }; } } } };
    await expect(appleSignInNatively(async () => {})).rejects.toEqual({ code: "FAILED" });
  });

  it("Apple's page in the sign-in sheet: closed is a cancel, no email says so, and neither redeems", async () => {
    const back = (url: string) => { g.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: { AppSignIn: { start: async () => ({ url }) } } }; };
    let redeemed = false;
    const redeem = async () => { redeemed = true; };
    back("com.patrick.termtrail://signin?error=cancelled");
    expect(await googleSignInInApp((c) => `https://termtrail.com/api/auth/apple?app=${c}`, redeem)).toBe("cancelled");
    back("com.patrick.termtrail://signin?error=apple_no_email");
    const err = await googleSignInInApp((c) => `https://termtrail.com/api/auth/apple?app=${c}`, redeem).catch((e: unknown) => e);
    expect((err as { code?: string }).code).toBe("APPLE_NO_EMAIL");
    expect(redeemed).toBe(false);
  });
});
