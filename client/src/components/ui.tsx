import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon.tsx";
import { useT } from "../i18n.tsx";
import { applyColour, applyFont, forcedMode, DEFAULT_FONT, type Colour } from "../theme.ts";

/* ── Theme context ── */

type Theme = "light" | "dark" | "system";

const ThemeCtx = createContext<{
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** Colour theme, see client/src/theme.ts ("default", "palette:ocean", "school:ru", "hc:dark"). */
  colour: Colour;
  setColour: (c: Colour) => void;
  /** Font id, see FONTS in client/src/theme.ts. */
  font: string;
  setFont: (f: string) => void;
}>({
  theme: "system",
  setTheme: () => {},
  colour: "default",
  setColour: () => {},
  font: DEFAULT_FONT,
  setFont: () => {},
});

function stored(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => stored("studyos-theme", "system") as Theme);
  const [colour, setColourState] = useState<Colour>(() => stored("studyos-colour", "default"));
  // What "system" currently means on this device.
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);

  function setTheme(t: Theme) {
    setThemeState(t);
    try { localStorage.setItem("studyos-theme", t); } catch {}
  }

  const [font, setFontState] = useState(() => stored("studyos-font", DEFAULT_FONT));

  function setFont(f: string) {
    setFontState(f);
    try { localStorage.setItem("studyos-font", f); } catch {}
  }

  useEffect(() => applyFont(font), [font]);

  function setColour(c: Colour) {
    setColourState(c);
    try { localStorage.setItem("studyos-colour", c); } catch {}
  }

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    // A high-contrast theme decides light/dark itself.
    const forced = forcedMode(colour);
    const attr = forced ?? (theme === "system" ? null : theme);
    if (attr) root.setAttribute("data-theme", attr);
    else root.removeAttribute("data-theme");
    applyColour(colour, forced ?? (theme === "system" ? (systemDark ? "dark" : "light") : theme));
  }, [theme, colour, systemDark]);

  return (
    <ThemeCtx.Provider value={{ theme, setTheme, colour, setColour, font, setFont }}>{children}</ThemeCtx.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeCtx);
}

/**
 * Light, dark or the device's own setting, in turn. A screen may name the button in its own words
 * (`label`) and choose what comes next (`next`): the front page, whose city follows the theme,
 * says so, and makes the first press from "system" change the city (Login.tsx).
 */
export function ThemeToggle({ label, next: nextOf, compact = false }: { label?: (theme: Theme) => string; next?: (theme: Theme) => Theme; compact?: boolean } = {}) {
  const { theme, setTheme } = useTheme();
  const next: Theme = nextOf ? nextOf(theme) : theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const iconName = theme === "light" ? "sun" : theme === "dark" ? "moon" : "monitor";
  const name = label ? label(theme) : `Theme: ${theme}`;

  return (
    <button
      onClick={() => setTheme(next)}
      className={`${compact ? "w-8 h-8 rounded-full" : "w-11 h-11 rounded-lg"} flex items-center justify-center hover:bg-[var(--bg-surface-hover)] transition-colors`}
      title={name}
      aria-label={label ? name : undefined}
      style={{ color: "var(--text-secondary)" }}
    >
      <Icon name={iconName} size={18} />
    </button>
  );
}

/* ── UI primitives ── */

/** Which frame the app is wearing (see useLayout in App.tsx). Provided by the shell. */
export type Layout = "phone" | "rail" | "sidebar";
export const LayoutContext = createContext<Layout>("sidebar");

/**
 * THE button for a screen's main "add" action. Every screen uses this one, so
 * the action looks the same and is found in the same place everywhere:
 * - on a phone it floats at the bottom right, above the tabs, within reach of
 *   the thumb and in view however far the page is scrolled;
 * - on wider layouts it sits where the screen puts it (top right), with its label.
 */
export function AddButton({ label, onClick, expanded, inline, tourTarget }: { label: string; onClick: () => void; expanded?: boolean; /** Never float, even on a phone (a second, in-page copy of the main action). */ inline?: boolean; tourTarget?: string }) {
  const floating = useContext(LayoutContext) === "phone" && !inline;
  const button = (
    <button
      onClick={onClick}
      aria-expanded={expanded}
      data-tour={tourTarget}
      className={
        floating
          ? "no-print fixed z-[15] inline-flex items-center gap-1.5 rounded-full pl-3.5 pr-4 min-h-12 text-sm font-semibold transition-all active:scale-[0.97]"
          : "shrink-0 inline-flex items-center gap-1.5 rounded-xl pl-3 pr-4 min-h-11 text-sm font-semibold transition-all active:scale-[0.98]"
      }
      style={{
        backgroundColor: "var(--accent)",
        color: "#fff",
        ...(floating
          ? {
              right: "max(1rem, env(safe-area-inset-right))",
              bottom: "calc(4.5rem + env(safe-area-inset-bottom))",
              boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
            }
          : {}),
      }}
    >
      <Icon name={expanded ? "x" : "plus"} size={18} />
      {label}
    </button>
  );
  // On <body>: screens sit in an animated container, which would trap position:fixed inside it.
  return floating ? createPortal(button, document.body) : button;
}

/**
 * THE confirmation for anything that deletes or throws work away. In the page
 * (not the browser's own pop-up), same look and wording pattern everywhere:
 * what will be lost, a red button that names the action, and a way out.
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy,
}: {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center p-3" style={{ background: "rgba(0,0,0,0.5)" }} onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl border p-5 animate-slide-up"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <h2 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>{title}</h2>
        {message && <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>{message}</p>}
        <div className="flex gap-2 mt-4">
          <button
            autoFocus
            onClick={onCancel}
            className="flex-1 rounded-xl min-h-11 font-medium border"
            style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="flex-1 rounded-xl min-h-11 font-semibold disabled:opacity-40"
            style={{ backgroundColor: "var(--danger)", color: "#fff" }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  const flush = /\b!?p-0\b/.test(className);
  return (
    <div
      className={`rounded-2xl ${flush ? "" : "px-4 py-3.5 md:px-5 md:py-4 lg:px-6 lg:py-5"} border animate-fade-in ${className}`}
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-light)",
        boxShadow: "var(--shadow-sm)",
      }}
    >
      {children}
    </div>
  );
}

export function Loading({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3">
      <div
        className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
        style={{ borderColor: "var(--border)", borderTopColor: "transparent" }}
      />
      <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>{children}</p>
    </div>
  );
}

/**
 * Something failed. With no text of its own it says whether the device is
 * offline or the server could not be reached; with `onRetry` it offers the
 * way out — a "try again" button — instead of a dead end.
 */
export function ErrorBox({ children, onRetry }: { children?: ReactNode; onRetry?: () => void }) {
  const { t } = useT();
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return (
    <div
      role="alert"
      className="rounded-2xl text-sm px-4 py-3 text-center"
      style={{ backgroundColor: "var(--danger-bg)", color: "var(--danger)" }}
    >
      <p>{children ?? t(offline ? "status.offline" : "status.error")}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-2 inline-flex items-center gap-1.5 rounded-xl border px-4 min-h-11 font-semibold"
          style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
        >
          <Icon name="refresh" size={16} />
          {t("status.retry")}
        </button>
      )}
    </div>
  );
}

/** True while the device has a connection. (It can still be true on a dead Wi-Fi; requests then fail and say so.) */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

/**
 * Is this dialog the one on top? Dialogs open over each other (the term preview over the course
 * picker, a confirmation over the preview): only the top one should answer Escape. The newest
 * dialog is the last [role=dialog] in the page (portals are appended to <body>).
 */
export function isTopDialog(el: Element | null): boolean {
  const all = document.querySelectorAll('[role="dialog"]');
  return !!el && all[all.length - 1] === el;
}

/** Unobtrusive `?` / `i` info toggle that reveals a concise help popover without cluttering the screen. */
export function InfoTip({ label, children, align = "right" }: { label: string; children: ReactNode; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [open]);
  return (
    <div ref={box} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        className="tap-area w-7 h-7 inline-flex items-center justify-center rounded-full border transition-colors shrink-0"
        style={{
          borderColor: open ? "var(--accent-text)" : "var(--border)",
          backgroundColor: open ? "var(--accent-light)" : "transparent",
          color: open ? "var(--accent-text)" : "var(--text-tertiary)",
        }}
      >
        <Icon name="info" size={14} />
      </button>
      {open && (
        <div
          role="region"
          aria-label={label}
          className={`absolute top-full mt-2 ${align === "left" ? "left-0" : "right-0"} z-40 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border p-3 text-xs leading-relaxed animate-slide-up`}
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", color: "var(--text-secondary)", boxShadow: "var(--shadow-lg)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
