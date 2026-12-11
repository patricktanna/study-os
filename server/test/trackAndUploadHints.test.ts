import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

afterEach(() => vi.unstubAllGlobals());

describe("track selection and document upload discoverability", () => {
  it("shows an auto-hiding track hint only while track is unselected (TH & EN)", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { ProgrammeTrackField } = await import(new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href);
    const tracks = [
      { id: "gov", name_th: "การปกครอง", name_en: "Government" },
      { id: "ir", name_th: "ความสัมพันธ์ระหว่างประเทศ", name_en: "International Relations" },
    ];

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const emptyTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(ProgrammeTrackField, { tracks, value: "", onChange: () => {}, id: "ob-track" }),
    ));
    expect(emptyTh).toContain('id="ob-track"');
    expect(emptyTh).toContain("เลือกแผน/วิชาเอกก่อนเพิ่มวิชาที่ผ่านแล้วหรือดำเนินการต่อ");

    const chosenTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(ProgrammeTrackField, { tracks, value: "gov", onChange: () => {}, id: "ob-track" }),
    ));
    expect(chosenTh).not.toContain("เลือกแผน/วิชาเอกก่อนเพิ่มวิชาที่ผ่านแล้วหรือดำเนินการต่อ");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const emptyEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(ProgrammeTrackField, { tracks, value: "", onChange: () => {} }),
    ));
    expect(emptyEn).toContain("Choose your major / study track before adding past courses or continuing.");
  });

  it("renders UploadForm with InfoTip, missing-field hint, and disabled button until course and file are set", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { UploadForm } = await import(new URL("../../client/src/screens/Library.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(UploadForm, { courses: [{ code: "POL1101", name_th: "รัฐศาสตร์ทั่วไป", name_en: null }], onDone: () => {} }),
    ));
    expect(htmlTh).toContain("รูปแบบไฟล์และคำแนะนำการอัปโหลด");
    expect(htmlTh).toContain("เลือกวิชาด้านบนก่อนจึงจะอัปโหลดได้");
    expect(htmlTh).toContain("multiple");
    expect(htmlTh).toContain("disabled");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(UploadForm, { courses: [{ code: "POL1101", name_th: "รัฐศาสตร์ทั่วไป", name_en: "General Political Science" }], onDone: () => {} }),
    ));
    expect(htmlEn).toContain("Supported file types and upload tips");
    expect(htmlEn).toContain("Select a course above before uploading.");
  });

  it("keeps Thai and English i18n parity for new onboarding and upload keys", () => {
    const src = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of [
      "track.pickHint",
      "onboard.needTrack",
      "lib.uploadInfoAria",
      "lib.uploadInfoBody",
      "lib.needCourseHint",
      "lib.needFileHint",
      "status.uploadFailed",
      "lib.uploadNetworkFailed",
      "lib.uploadIncomplete",
      "lib.fileUnreadable",
      "lib.filesSelected",
      "lib.removeFile",
      "lib.uploadingProgress",
      "lib.uploadPartialFailed",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches).toHaveLength(2);
    }
  });

  it("distinguishes online FormData upload failures from OFFLINE in api.ts", async () => {
    const { setErrorText } = await import(new URL("../../client/src/errorText.ts", import.meta.url).href) as {
      setErrorText: (fn: (k: string) => string) => void;
    };
    const { postForm, getJSON } = await import(new URL("../../client/src/api.ts", import.meta.url).href) as {
      postForm: <T>(url: string, form: FormData) => Promise<T>;
      getJSON: <T>(url: string) => Promise<T>;
    };
    setErrorText((k) => k);
    vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => {} });
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });

    vi.stubGlobal("navigator", { onLine: true });
    const form = new FormData();
    form.set("course_code", "LAW1102");
    await expect(postForm("/api/materials/upload", form)).rejects.toMatchObject({
      code: "UPLOAD_NETWORK_FAILED",
      error: "status.uploadFailed",
    });
    await expect(getJSON("/api/today")).rejects.toMatchObject({
      code: "OFFLINE",
      error: "status.offline",
    });

    vi.stubGlobal("navigator", { onLine: false });
    await expect(postForm("/api/materials/upload", form)).rejects.toMatchObject({
      code: "OFFLINE",
      error: "status.offline",
    });
  });

  it("handles UPLOAD_NETWORK_FAILED, size/readability guards, and dark-mode contrast in UploadForm & CSS", () => {
    const lib = readFileSync(new URL("../../client/src/screens/Library.tsx", import.meta.url), "utf8");
    expect(lib).toContain('UPLOAD_NETWORK_FAILED: "lib.uploadNetworkFailed"');
    expect(lib).toContain('UPLOAD_INCOMPLETE: "lib.uploadIncomplete"');
    expect(lib).toContain("file.size > MAX_UPLOAD_BYTES");
    expect(lib).toContain('setErr(t("lib.fileUnreadable"))');
    expect(lib).toContain("file:bg-[var(--bg-base)]");

    const css = readFileSync(new URL("../../client/src/index.css", import.meta.url), "utf8");
    expect(css).toContain("color-scheme: light;");
    expect(css).toContain("color-scheme: dark;");
  });

  it("validates and sequentially uploads multi-file batches, preserving remaining files on partial failure", async () => {
    const { partitionUploadFiles, uploadMaterialBatch } = await import(new URL("../../client/src/screens/Library.tsx", import.meta.url).href) as {
      partitionUploadFiles: (files: File[]) => { valid: File[]; invalid: File[] };
      uploadMaterialBatch: (opts: {
        files: File[];
        courseCode: string;
        kind: string;
        uploadOne: (fd: FormData) => Promise<unknown>;
        onProgress?: (done: number, total: number) => void;
      }) => Promise<{ ok: boolean; kind?: string; uploadedCount?: number; remaining?: File[]; failedFile?: File }>;
    };

    const f1 = new File(["a"], "sheet1.pdf", { type: "application/pdf" });
    const f2 = new File(["b"], "sheet2.jpg", { type: "image/jpeg" });
    const f3 = new File(["c"], "sheet3.png", { type: "image/png" });
    const bad = new File(["x"], "archive.zip", { type: "application/zip" });

    expect(partitionUploadFiles([f1, bad, f2])).toEqual({ valid: [f1, f2], invalid: [bad] });

    const progress: Array<[number, number]> = [];
    const seenNames: string[] = [];
    const okRes = await uploadMaterialBatch({
      files: [f1, f2],
      courseCode: "POL1101",
      kind: "notes",
      uploadOne: async (fd) => {
        seenNames.push((fd.get("file") as File).name);
        expect(fd.get("course_code")).toBe("POL1101");
        expect(fd.get("material_kind")).toBe("notes");
      },
      onProgress: (d, tot) => progress.push([d, tot]),
    });
    expect(okRes).toEqual({ ok: true });
    expect(seenNames).toEqual(["sheet1.pdf", "sheet2.jpg"]);
    expect(progress).toEqual([[1, 2], [2, 2]]);

    // Partial failure on 2nd of 3 files: keeps [f2, f3] remaining and reports uploadedCount=1
    let calls = 0;
    const partial = await uploadMaterialBatch({
      files: [f1, f2, f3],
      courseCode: "POL1101",
      kind: "notes",
      uploadOne: async () => {
        calls += 1;
        if (calls === 2) throw new Error("boom");
      },
    });
    expect(partial).toMatchObject({
      ok: false,
      kind: "request",
      uploadedCount: 1,
      failedFile: f2,
      remaining: [f2, f3],
    });

    // Oversize file aborts before uploading
    const huge = { name: "huge.pdf", size: 101 * 1024 * 1024 } as File;
    let uploadedOversize = false;
    const oversizeRes = await uploadMaterialBatch({
      files: [f1, huge],
      courseCode: "POL1101",
      kind: "notes",
      uploadOne: async () => { uploadedOversize = true; },
    });
    expect(oversizeRes).toMatchObject({ ok: false, kind: "too_large", failedFile: huge });
    expect(uploadedOversize).toBe(false);

    // Unreadable iCloud/Files placeholder aborts before uploading
    const unreadable = {
      name: "cloud.pdf",
      size: 1000,
      slice: () => ({ arrayBuffer: () => Promise.reject(new Error("NotReadableError")) }),
    } as unknown as File;
    const unreadableRes = await uploadMaterialBatch({
      files: [f1, unreadable],
      courseCode: "POL1101",
      kind: "notes",
      uploadOne: async () => {},
    });
    expect(unreadableRes).toMatchObject({ ok: false, kind: "unreadable", failedFile: unreadable });
  });
});
