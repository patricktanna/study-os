/**
 * Future-term course picker: lets the student choose which courses to take in an upcoming term
 * (e.g. S/69, 1/70, 2/70) directly from the Trail screen. Saved selections are pinned in
 * user_profiles.trail_term_plans and the rest of the trail re-plans automatically around them.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n.tsx";
import { getJSON, putJSON, type ApiError } from "../api.ts";
import { CourseChip, RetakeTag } from "./CourseTitle.tsx";
import Icon from "./Icon.tsx";
import { isTopDialog, InfoTip, Loading } from "./ui.tsx";
import { courseMatchesQuery } from "../coursePickerDraft.ts";
import { curriculumCategory } from "./CurriculumControls.tsx";
import { formatDate, formatSummerClassLine, type SummerClassLineLike } from "../format.ts";

type FutureOption = {
  code: string;
  name_th: string;
  name_en: string | null;
  credits: number;
  category: string;
  group_id: string | null;
  group_name_th: string | null;
  group_name_en: string | null;
  required: boolean;
  offered: number | null;
  of: number;
  plannedTerm: string | null;
  warnings: string[];
  has_summary?: boolean;
  has_practice?: boolean;
  has_ondemand?: boolean;
  popular_open?: boolean;
  offeredThisTerm?: boolean;
  classes?: SummerClassLineLike[];
  exam_date?: string | null;
  exam_slot?: "A" | "B" | null;
  exam_note?: string | null;
};

type ReadinessFilter = "ALL" | "POPULAR_OPEN" | "SUMMARY" | "PRACTICE" | "ONDEMAND";
const ELECTIVE_CATEGORIES = new Set(["FREE", "MAJOR_ELEC", "FACULTY_ELEC", "OTHER"]);
const futureReadinessScore = (o: FutureOption) =>
  (o.has_summary ? 4 : 0) + (o.has_practice ? 3 : 0) + (o.popular_open ? 2 : 0) + (o.has_ondemand ? 1 : 0);

type FutureTermData = {
  term: string;
  kind: "1" | "2" | "S";
  max: number;
  published?: boolean;
  isManual: boolean;
  planned: string[];
  pinnedElsewhere: Record<string, string>;
  options: FutureOption[];
};

const CAT_ORDER = ["CORE", "PROFESSIONAL", "MAJOR_REQ", "GE", "MAJOR_ELEC", "MINOR", "FACULTY_ELEC", "FREE", "NON_CREDIT"];
const FUTURE_PAGE_SIZE = 60;

export default function FutureTermPicker({
  term,
  termName,
  onClose,
  onSaved,
  onAdjustLimit,
  pendingRetakes,
}: {
  term: string;
  termName: (id: string) => string;
  onClose: () => void;
  onSaved: (updated: unknown) => void;
  onAdjustLimit?: () => void;
  pendingRetakes?: ReadonlySet<string>;
}) {
  const { t, lang } = useT();
  const [data, setData] = useState<FutureTermData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState<string>("ALL");
  const [offeredOnly, setOfferedOnly] = useState(false);
  const [readinessFilter, setReadinessFilter] = useState<ReadinessFilter>("ALL");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [limit, setLimit] = useState(FUTURE_PAGE_SIZE);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => { setLimit(FUTURE_PAGE_SIZE); }, [query, catFilter, offeredOnly, readinessFilter, term]);
  useEffect(() => { setOfferedOnly(false); }, [term]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
    setData(null);
    setLoadError(false);
    getJSON<FutureTermData>(`/api/trail/term-plan?term=${encodeURIComponent(term)}`, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setData(res);
        setSelected(new Set(res.planned));
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => window.clearTimeout(timeoutId));
    return () => { active = false; window.clearTimeout(timeoutId); controller.abort(); };
  }, [term, loadAttempt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving && isTopDialog(sheet.current)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const byCode = useMemo(() => new Map((data?.options ?? []).map((o) => [o.code, o])), [data]);
  const selectedCredits = useMemo(() => {
    let sum = 0;
    for (const code of selected) sum += byCode.get(code)?.credits ?? 0;
    return sum;
  }, [selected, byCode]);

  const selectedExamClashes = useMemo(() => {
    const bySlot = new Map<string, string[]>();
    for (const code of selected) {
      const opt = byCode.get(code);
      if (!opt?.exam_date || !opt?.exam_slot) continue;
      const key = `${opt.exam_date}|${opt.exam_slot}`;
      (bySlot.get(key) ?? bySlot.set(key, []).get(key)!).push(code);
    }
    const clashes = new Map<string, string[]>();
    for (const codes of bySlot.values()) {
      if (codes.length < 2) continue;
      for (const code of codes) clashes.set(code, codes.filter((c) => c !== code));
    }
    return clashes;
  }, [selected, byCode]);
  const categories = useMemo(() => {
    const present = new Set((data?.options ?? []).map((o) => o.category));
    return [...present].sort((a, b) => {
      const ia = CAT_ORDER.indexOf(a);
      const ib = CAT_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
    });
  }, [data]);

  const readinessChips = useMemo(() => {
    const opts = data?.options ?? [];
    const items: { id: ReadinessFilter; label: string }[] = [];
    if (opts.some((o) => o.popular_open)) items.push({ id: "POPULAR_OPEN", label: t("tc.readinessFilterSuggested") });
    if (opts.some((o) => o.has_summary)) items.push({ id: "SUMMARY", label: t("tc.readinessFilterSummary") });
    if (opts.some((o) => o.has_practice)) items.push({ id: "PRACTICE", label: t("tc.readinessFilterPractice") });
    if (opts.some((o) => o.has_ondemand)) items.push({ id: "ONDEMAND", label: t("tc.readinessFilterOndemand") });
    return items.length > 0 ? [{ id: "ALL" as const, label: t("tc.readinessFilterAll") }, ...items] : [];
  }, [data, t]);

  const filtered = useMemo(() => {
    const opts = data?.options ?? [];
    const q = query.trim();
    const list = opts.filter((o) => {
      if (catFilter === "SELECTED" && !selected.has(o.code)) return false;
      if (catFilter !== "ALL" && catFilter !== "SELECTED" && o.category !== catFilter) return false;
      if (offeredOnly && o.offeredThisTerm === false) return false;
      if (readinessFilter === "POPULAR_OPEN" && !o.popular_open) return false;
      if (readinessFilter === "SUMMARY" && !o.has_summary) return false;
      if (readinessFilter === "PRACTICE" && !o.has_practice) return false;
      if (readinessFilter === "ONDEMAND" && !o.has_ondemand) return false;
      if (q && !courseMatchesQuery(o, q)) return false;
      return true;
    });
    if (ELECTIVE_CATEGORIES.has(catFilter) || readinessFilter !== "ALL") {
      return [...list].sort((a, b) => futureReadinessScore(b) - futureReadinessScore(a) || a.code.localeCompare(b.code));
    }
    return list;
  }, [data, query, catFilter, offeredOnly, readinessFilter, selected]);

  const selectedList = useMemo(
    () => filtered.filter((o) => selected.has(o.code)),
    [filtered, selected],
  );
  const unselectedList = useMemo(
    () => filtered.filter((o) => !selected.has(o.code)),
    [filtered, selected],
  );

  const toggle = (code: string) => {
    setSaveError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const categoryLabel = (cat: string) => curriculumCategory(cat, lang);

  const kindName = (k: "1" | "2" | "S") => t(k === "S" ? "trail.kindS" : k === "1" ? "trail.kind1" : "trail.kind2");

  const overLimit = data ? selectedCredits > data.max : false;

  const submit = async (codes: string[] | null) => {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await putJSON("/api/trail/term-plan", { term, codes });
      onSaved(res);
      onClose();
    } catch (e) {
      const err = e as ApiError;
      setSaveError(err?.error || t("trail.futureSaveFailed"));
      setSaving(false);
    }
  };

  const renderRow = (opt: FutureOption) => {
    const on = selected.has(opt.code);
    const pinnedIn = data?.pinnedElsewhere[opt.code];
    return (
      <li key={opt.code}>
        <button
          type="button"
          role="checkbox"
          aria-checked={on}
          disabled={saving}
          onClick={() => toggle(opt.code)}
          className="pick-row disabled:opacity-70"
        >
          <span
            className="mt-0.5 w-6 h-6 shrink-0 rounded-md flex items-center justify-center"
            style={{
              border: `2px solid ${on ? "var(--accent)" : "var(--text-tertiary)"}`,
              backgroundColor: on ? "var(--accent)" : "transparent",
              color: "#fff",
            }}
          >
            {on && <Icon name="check" size={14} />}
          </span>
          <span className="flex-1 min-w-0 text-left">
            <span className="block text-sm font-medium" style={{ color: "var(--text-primary)" }}>
              <CourseChip code={opt.code} className="mr-1.5" />
              {lang === "en" && opt.name_en ? opt.name_en : (opt.name_th || opt.name_en)}
            </span>
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>
              <span>{t("trail.credits", { n: opt.credits })}</span>
              <span>· {categoryLabel(opt.category)}</span>
              {pendingRetakes?.has(opt.code) && <RetakeTag />}
              {pinnedIn && (
                <span className="rounded-full px-2 py-0.5 font-medium" style={{ backgroundColor: "var(--warning-bg, var(--bg-surface-hover))", color: "var(--amber-text, var(--text-secondary))" }}>
                  {t("trail.futurePinnedElsewhere", { term: termName(pinnedIn) })}
                </span>
              )}
              {!pinnedIn && opt.plannedTerm && opt.plannedTerm !== term && (
                <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-secondary)" }}>
                  {t("trail.futureCurrentlyIn", { term: termName(opt.plannedTerm) })}
                </span>
              )}
              {data && opt.offeredThisTerm === false && (
                <span style={{ color: "var(--amber-text, var(--warning, var(--danger)))" }}>
                  · {t("trail.futureNotOffered")}
                </span>
              )}
              {data && opt.offeredThisTerm !== false && opt.of > 0 && opt.offered !== null && opt.offered === 0 && (
                <span style={{ color: "var(--warning, var(--danger))" }}>
                  · {t("trail.offered", { k: opt.offered, n: opt.of, kind: kindName(data.kind) })}
                </span>
              )}
            </span>
              {data?.published && opt.offeredThisTerm !== false && (() => {
                const classParts = (opt.classes ?? []).map((c) => formatSummerClassLine(c, lang));
                const examPart = opt.exam_date
                  ? t("trail.officialSummerExam", { date: formatDate(opt.exam_date, lang), slot: opt.exam_slot ?? "" })
                  : opt.exam_note
                    ? (opt.exam_note === "คณะจัดสอบเอง" ? t("exams.facultyTitle") : opt.exam_note)
                    : "";
                const detail = [...classParts, examPart].filter(Boolean).join(" · ");
                return detail ? (
                  <span className="block text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                    {detail}
                  </span>
                ) : null;
              })()}
              {on && selectedExamClashes.has(opt.code) && (
                <span className="block text-xs mt-1 font-medium" style={{ color: "var(--danger)" }}>
                  {t("trail.futureExamClash", { codes: selectedExamClashes.get(opt.code)!.join(", ") })}
                </span>
              )}
              {opt.warnings.length > 0 && (
              <span className="block text-xs mt-1" style={{ color: "var(--amber-text, var(--warning, var(--danger)))" }}>
                {opt.warnings.join(" · ")}
              </span>
            )}
            {(opt.has_summary || opt.has_practice || opt.has_ondemand || opt.popular_open) && (
              <span className="flex flex-wrap items-center gap-1 mt-1 text-[11px]">
                {opt.has_summary && (
                  <span className="rounded-full px-2 py-0.5 font-medium" style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}>
                    {t("tc.tagSummary")}
                  </span>
                )}
                {opt.has_practice && (
                  <span className="rounded-full px-2 py-0.5 font-medium" style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-primary)" }}>
                    {t("tc.tagPractice")}
                  </span>
                )}
                {opt.has_ondemand && (
                  <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: "var(--bg-surface-hover)", color: "var(--text-secondary)" }}>
                    {t("tc.tagOndemand")}
                  </span>
                )}
                {opt.popular_open && (
                  <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: "var(--warning-bg, var(--bg-surface-hover))", color: "var(--amber-text, var(--text-secondary))" }}>
                    {t("tc.tagPopularOpen")}
                  </span>
                )}
              </span>
            )}
          </span>
        </button>
      </li>
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
      style={{ background: "rgba(0,0,0,0.5)" }}
      onClick={(e) => { if (!saving && e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={t("trail.futureTitle", { term: termName(term) })}
        className="w-full md:max-w-xl flex flex-col rounded-t-3xl md:rounded-3xl border animate-slide-up"
        style={{ maxHeight: "92dvh", backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}
      >
        <div className="px-5 pt-5 pb-3 border-b space-y-2.5" style={{ borderColor: "var(--border-light)" }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>
                {t("trail.futureTitle", { term: termName(term) })}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                {t("trail.futureHint")}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label={t("et.cancel")}
              className="w-10 h-10 -mr-2 -mt-1 rounded-full flex items-center justify-center shrink-0"
              style={{ color: "var(--text-tertiary)" }}
            >
              <Icon name="x" size={18} />
            </button>
          </div>

          {data && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                <span style={{ color: overLimit ? "var(--danger)" : "var(--text-secondary)" }}>
                  {t("trail.futureSelectedSummary", { count: selected.size, credits: selectedCredits, max: data.max })}
                </span>
                {overLimit && (
                  <span className="inline-flex items-center gap-2">
                    <span style={{ color: "var(--danger)" }}>{t("trail.futureOverLimit")}</span>
                    {onAdjustLimit && (
                      <button
                        type="button"
                        onClick={onAdjustLimit}
                        className="underline font-semibold"
                        style={{ color: "var(--accent-text)" }}
                      >
                        {lang === "th" ? "ปรับเพดาน (ขอจบ)" : "Raise limit (graduating)"}
                      </button>
                    )}
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("trail.futureSearch")}
                  aria-label={t("trail.futureSearch")}
                  className="w-full rounded-xl border px-3.5 min-h-11 text-sm"
                  style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                />
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: "ALL", label: t("trail.futureFilterAll") },
                  { id: "SELECTED", label: `${t("trail.futureFilterSelected")} (${selected.size})` },
                  ...categories.map((c) => ({ id: c, label: categoryLabel(c) })),
                ].map((chip) => {
                  const active = catFilter === chip.id;
                  return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setCatFilter(chip.id)}
                    className="shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors"
                    style={{
                      backgroundColor: active ? "var(--accent)" : "var(--bg-base)",
                      borderColor: active ? "var(--accent)" : "var(--border-light)",
                      color: active ? "#fff" : "var(--text-secondary)",
                    }}
                  >
                    {chip.label}
                  </button>
                  );
                })}
                {data.published && (
                  <button
                    type="button"
                    onClick={() => setOfferedOnly((v) => !v)}
                    aria-pressed={offeredOnly}
                    className="shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors"
                    style={{
                      backgroundColor: offeredOnly ? "var(--accent-light)" : "var(--bg-base)",
                      borderColor: offeredOnly ? "var(--accent-text)" : "var(--border-light)",
                      color: offeredOnly ? "var(--accent-text)" : "var(--text-secondary)",
                    }}
                  >
                    {t("trail.futureFilterOffered")}
                  </button>
                )}
              </div>
              {readinessChips.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {readinessChips.map((chip) => {
                    const active = readinessFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setReadinessFilter(chip.id)}
                        aria-pressed={active}
                        className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors"
                        style={{
                          backgroundColor: active ? "var(--accent-light)" : "var(--bg-base)",
                          borderColor: active ? "var(--accent-text)" : "var(--border-light)",
                          color: active ? "var(--accent-text)" : "var(--text-secondary)",
                        }}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                  <InfoTip label={t("tc.readinessInfoAria")} align="right">
                    {t("tc.readinessInfoBody")}
                  </InfoTip>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-4">
          {loadError ? (
            <div className="py-6 text-center space-y-3">
              <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>
                {t("status.error")}
              </p>
              <button
                type="button"
                onClick={() => setLoadAttempt((n) => n + 1)}
                className="inline-flex items-center justify-center rounded-xl border px-4 min-h-11 text-sm font-semibold"
                style={{ borderColor: "var(--accent-text)", color: "var(--accent-text)" }}
              >
                {t("status.retry")}
              </button>
            </div>
          ) : !data ? (
            <Loading>{t("status.connecting")}</Loading>
          ) : filtered.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: "var(--text-tertiary)" }}>
              {t("trail.futureEmptySearch")}
            </p>
          ) : (
            <>
              {selectedList.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--accent-text)" }}>
                    {t("trail.futureSelectedGroup", { n: selectedList.length })}
                  </h3>
                  <ul className="pick-list">{selectedList.map(renderRow)}</ul>
                </section>
              )}
              {unselectedList.length > 0 && (
                <section>
                  {selectedList.length > 0 && (
                    <h3 className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--text-tertiary)" }}>
                      {t("trail.futureOtherGroup")}
                    </h3>
                  )}
                  <ul className="pick-list">{unselectedList.slice(0, limit).map(renderRow)}</ul>
                  {unselectedList.length > limit && (
                    <button
                      type="button"
                      onClick={() => setLimit((n) => n + FUTURE_PAGE_SIZE)}
                      className="mt-2 w-full rounded-xl border min-h-11 text-sm font-medium"
                      style={{ borderColor: "var(--border)", color: "var(--accent-text)" }}
                    >
                      {lang === "th"
                        ? `แสดงวิชาเพิ่ม (เหลืออีก ${unselectedList.length - limit} วิชา)`
                        : `Show more (${unselectedList.length - limit} remaining)`}
                    </button>
                  )}
                </section>
              )}
              {readinessChips.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {readinessChips.map((chip) => {
                    const active = readinessFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setReadinessFilter(chip.id)}
                        aria-pressed={active}
                        className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors"
                        style={{
                          backgroundColor: active ? "var(--accent-light)" : "var(--bg-base)",
                          borderColor: active ? "var(--accent-text)" : "var(--border-light)",
                          color: active ? "var(--accent-text)" : "var(--text-secondary)",
                        }}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                  <InfoTip label={t("tc.readinessInfoAria")} align="right">
                    {t("tc.readinessInfoBody")}
                  </InfoTip>
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t space-y-2" style={{ borderColor: "var(--border-light)" }}>
          {saveError && (
            <p role="alert" className="text-xs" style={{ color: "var(--danger)" }}>{saveError}</p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {data?.isManual ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => submit(null)}
                className="min-h-11 px-2 text-xs font-medium disabled:opacity-50"
                style={{ color: "var(--text-secondary)" }}
              >
                {t("trail.futureResetAuto")}
              </button>
            ) : <span />}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="min-h-11 px-4 rounded-xl text-sm font-medium border disabled:opacity-50"
                style={{ borderColor: "var(--border)", color: "var(--text-secondary)" }}
              >
                {t("et.cancel")}
              </button>
              <button
                type="button"
                disabled={saving || !data || overLimit}
                onClick={() => submit(selected.size === 0 ? null : [...selected])}
                className="min-h-11 px-5 rounded-xl text-sm font-semibold disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)", color: "#fff" }}
              >
                {saving ? t("trail.replanning") : selected.size === 0 ? t("trail.futureResetAuto") : t("trail.futureSave")}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
