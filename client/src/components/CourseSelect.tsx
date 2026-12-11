import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n.tsx";
import { courseName } from "../courseNames.ts";
import { courseSelectLabel, filterCourseOptions, type CourseSelectOption } from "../courseSelect.ts";
import Icon from "./Icon.tsx";

const INITIAL_VISIBLE = 80;

type DropdownPlacement = {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
};

type Props<T extends CourseSelectOption = CourseSelectOption> = {
  id?: string;
  ariaLabel?: string;
  courses: readonly T[];
  value: string;
  onChange: (code: string) => void;
  currentCodes?: ReadonlySet<string> | readonly string[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  allowClear?: boolean;
  className?: string;
  surfaceBg?: string;
};

/**
 * Accessible, touch- and keyboard-friendly searchable course combobox.
 * Replaces long native <select> wheels so mobile students can type course codes
 * (e.g. "RAM1211" or "ram 1211") or Thai/English course names right away.
 */
export function CourseSelect<T extends CourseSelectOption = CourseSelectOption>({
  id,
  ariaLabel,
  courses,
  value,
  onChange,
  currentCodes,
  placeholder,
  searchPlaceholder,
  disabled = false,
  allowClear = true,
  className = "",
  surfaceBg = "var(--bg-surface)",
}: Props<T>) {
  const { t, lang } = useT();
  const autoId = useId();
  const inputId = id ?? `${autoId}-input`;
  const listboxId = `${autoId}-listbox`;

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [placement, setPlacement] = useState<DropdownPlacement | null>(null);

  const currentSet = useMemo(() => {
    if (!currentCodes) return undefined;
    const set = currentCodes instanceof Set ? currentCodes : new Set(currentCodes);
    return set.size > 0 ? set : undefined;
  }, [currentCodes]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.code === value) ?? null,
    [courses, value],
  );
  const selectedLabel = selectedCourse
    ? courseSelectLabel(selectedCourse, lang)
    : value || "";

  const filtered = useMemo(
    () => filterCourseOptions(courses, query, currentSet),
    [courses, query, currentSet],
  );

  const visible = useMemo(
    () => (showAll || query.trim() ? filtered : filtered.slice(0, INITIAL_VISIBLE)),
    [filtered, query, showAll],
  );

  // Split into "This term" and "All courses" when browsing without a search query.
  const hasCurrentGroup = Boolean(!query.trim() && currentSet && visible.some((c) => currentSet.has(c.code)));
  const firstNonCurrentIndex = hasCurrentGroup
    ? visible.findIndex((c) => !currentSet!.has(c.code))
    : -1;

  useEffect(() => {
    setActiveIndex(0);
    setShowAll(false);
  }, [query, open]);

  // Measure anchor and keep dropdown visible above mobile keyboards via visualViewport.
  const updatePlacement = () => {
    if (!containerRef.current || typeof window === "undefined") return;
    const rect = containerRef.current.getBoundingClientRect();
    const vv = window.visualViewport;
    const vpTop = vv ? vv.offsetTop : 0;
    const vpHeight = vv ? vv.height : window.innerHeight;
    const vpBottom = vpTop + vpHeight;
    const spaceBelow = vpBottom - rect.bottom - 8;
    const spaceAbove = rect.top - vpTop - 8;
    const placeAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(280, placeAbove ? spaceAbove : spaceBelow));
    const width = Math.min(Math.max(rect.width, 220), window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));

    setPlacement(
      placeAbove
        ? { left, width, maxHeight, bottom: window.innerHeight - rect.top + 4 }
        : { left, width, maxHeight, top: rect.bottom + 4 },
    );
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePlacement();
    const onMove = () => updatePlacement();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", onMove);
    vv?.addEventListener("scroll", onMove);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
      vv?.removeEventListener("resize", onMove);
      vv?.removeEventListener("scroll", onMove);
    };
  }, [open, filtered.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (containerRef.current?.contains(target) || dropdownRef.current?.contains(target)) return;
      setOpen(false);
      setQuery("");
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Keep keyboard-highlighted option scrolled into view.
  useEffect(() => {
    if (!open || !dropdownRef.current) return;
    const activeEl = dropdownRef.current.querySelector<HTMLElement>(`[data-option-index="${activeIndex}"]`);
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function openPicker() {
    if (disabled) return;
    setOpen(true);
    setQuery("");
  }

  function closePicker() {
    setOpen(false);
    setQuery("");
  }

  function choose(code: string) {
    onChange(code);
    closePicker();
  }

  function clearSelection() {
    onChange("");
    setQuery("");
    if (open) inputRef.current?.focus();
  }

  const resolvedSearchPlaceholder = selectedLabel || searchPlaceholder || t("courseSelect.searchPlaceholder");
  const activeOptionId = open && visible[activeIndex] ? `${autoId}-opt-${visible[activeIndex].code}` : undefined;

  const dropdownStyle: CSSProperties | undefined = placement
    ? {
        position: "fixed",
        left: placement.left,
        width: placement.width,
        maxHeight: placement.maxHeight,
        top: placement.top,
        bottom: placement.bottom,
        zIndex: 70,
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-light)",
        boxShadow: "var(--shadow-lg)",
      }
    : undefined;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div
        className="flex items-center w-full rounded-lg border min-h-11 transition-colors focus-within:border-[var(--accent)]"
        style={{
          backgroundColor: surfaceBg,
          borderColor: open ? "var(--accent)" : "var(--border)",
          color: "var(--text-primary)",
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <span className="pl-3 pr-1.5 flex items-center shrink-0 pointer-events-none" style={{ color: "var(--text-tertiary)" }}>
          <Icon name="search" size={15} />
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          disabled={disabled}
          value={open ? query : selectedLabel}
          placeholder={open ? resolvedSearchPlaceholder : (placeholder ?? t("courseSelect.searchPlaceholder"))}
          onFocus={() => {
            if (!open) openPicker();
          }}
          onClick={() => {
            if (!open) openPicker();
          }}
          onChange={(e) => {
            if (!open) setOpen(true);
            setQuery(e.target.value);
          }}
          onBlur={(e) => {
            const next = e.relatedTarget as Node | null;
            if (next && !containerRef.current?.contains(next) && !dropdownRef.current?.contains(next)) {
              closePicker();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!open) openPicker();
              else setActiveIndex((i) => Math.min(i + 1, Math.max(0, visible.length - 1)));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (!open) openPicker();
              else setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter" && open) {
              if (visible[activeIndex]) {
                e.preventDefault();
                choose(visible[activeIndex].code);
              }
            } else if (e.key === "Escape" && open) {
              e.preventDefault();
              e.stopPropagation();
              e.nativeEvent.stopImmediatePropagation?.();
              closePicker();
              inputRef.current?.blur();
            }
          }}
          className="flex-1 min-w-0 bg-transparent py-2 pr-1 text-sm outline-none focus-visible:outline-none placeholder:text-[var(--text-tertiary)]"
          style={{ color: "var(--text-primary)" }}
        />
        {allowClear && value && !disabled ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={clearSelection}
            aria-label={t("courseSelect.clear")}
            className="w-11 h-11 flex items-center justify-center shrink-0 rounded-r-lg transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-tertiary)" }}
          >
            <Icon name="x" size={16} />
          </button>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (open) closePicker();
              else {
                openPicker();
                inputRef.current?.focus();
              }
            }}
            aria-label={t("courseSelect.toggle")}
            className="w-11 h-11 flex items-center justify-center shrink-0 rounded-r-lg transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-tertiary)" }}
          >
            <Icon name="chevronDown" size={16} className={open ? "rotate-180 transition-transform" : "transition-transform"} />
          </button>
        )}
      </div>

      {open && typeof document !== "undefined" && placement && createPortal(
        <div
          ref={dropdownRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          style={dropdownStyle}
          className="rounded-xl border overflow-y-auto overscroll-contain p-1 animate-fade-in"
        >
          {visible.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm" style={{ color: "var(--text-tertiary)" }}>
              {t("courseSelect.noMatch")}
            </p>
          ) : (
            <>
              {visible.map((c, idx) => {
                const isSelected = c.code === value;
                const isActive = idx === activeIndex;
                const isCurrent = Boolean(currentSet?.has(c.code));
                const primary = courseName(c, lang);
                const secondary = lang === "en" ? c.name_th : c.name_en;
                return (
                  <div key={c.code}>
                    {hasCurrentGroup && idx === 0 && (
                      <div
                        role="presentation"
                        className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide"
                        style={{ color: "var(--accent-text)" }}
                      >
                        {t("courseSelect.thisTerm")}
                      </div>
                    )}
                    {hasCurrentGroup && idx === firstNonCurrentIndex && (
                      <div
                        role="presentation"
                        className="px-2.5 pt-2 pb-1 mt-1 border-t text-[11px] font-semibold tracking-wide"
                        style={{ borderColor: "var(--border-light)", color: "var(--text-tertiary)" }}
                      >
                        {t("courseSelect.allCourses")}
                      </div>
                    )}
                    <button
                      type="button"
                      role="option"
                      id={`${autoId}-opt-${c.code}`}
                      data-option-index={idx}
                      aria-selected={isSelected}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => choose(c.code)}
                      className="w-full min-h-11 flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors"
                      style={{
                        backgroundColor: isSelected
                          ? "var(--accent-light)"
                          : isActive
                            ? "var(--bg-surface-hover)"
                            : "transparent",
                        color: "var(--text-primary)",
                      }}
                    >
                      <span
                        className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums"
                        style={{
                          backgroundColor: isCurrent ? "var(--accent-light)" : "var(--bg-base)",
                          color: isCurrent ? "var(--accent-text)" : "var(--text-secondary)",
                        }}
                      >
                        {c.code}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block truncate font-medium">
                          {primary && primary !== c.code ? primary : c.code}
                          {c.tag ? ` (${c.tag})` : ""}
                        </span>
                        {secondary && secondary !== primary && (
                          <span className="block truncate text-xs" style={{ color: "var(--text-tertiary)" }}>
                            {secondary}
                          </span>
                        )}
                      </span>
                      {isCurrent && !hasCurrentGroup && (
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
                        >
                          {t("courseSelect.thisTerm")}
                        </span>
                      )}
                      {isSelected && (
                        <Icon name="check" size={16} className="shrink-0" style={{ color: "var(--accent-text)" }} />
                      )}
                    </button>
                  </div>
                );
              })}
              {filtered.length > visible.length && (
                <div
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 mt-1 border-t text-xs"
                  style={{ borderColor: "var(--border-light)", color: "var(--text-tertiary)" }}
                >
                  <span>{t("courseSelect.showingPartial", { n: filtered.length })}</span>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowAll(true)}
                    className="min-h-11 px-2 font-medium"
                    style={{ color: "var(--accent-text)" }}
                  >
                    {t("courseSelect.showAll")}
                  </button>
                </div>
              )}
            </>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
