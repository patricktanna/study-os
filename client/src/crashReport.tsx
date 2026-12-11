/**
 * Lightweight first-party client/app crash reporter.
 * Zero third-party SDKs, zero PII, zero student content.
 * Sends ZERO network requests while server `statsSignals` is off (before updated privacy
 * disclosures take effect). Deduplicates and caps reports per session.
 */
import { Component, type ErrorInfo, type ReactNode } from "react";
import { getJSON } from "./api.ts";
import { withBase } from "./base.ts";

export type CrashKind = "react_boundary" | "window_error" | "unhandled_rejection";
export type CrashPlatform = "web" | "ios" | "android";

let signalsOn: Promise<boolean> | null = null;
let installed = false;
const sentKeys = new Set<string>();
const MAX_REPORTS_PER_SESSION = 5;

function isSignalsEnabled(): Promise<boolean> {
  signalsOn ??= getJSON<{ statsSignals?: boolean }>("/api/auth/config")
    .then((c) => c.statsSignals === true)
    .catch(() => false);
  return signalsOn;
}

function detectPlatform(): CrashPlatform {
  try {
    const cap = (window as unknown as { Capacitor?: { getPlatform?: () => string } }).Capacitor;
    const p = cap?.getPlatform?.();
    if (p === "ios" || p === "android") return p;
  } catch { /* ignore */ }
  return "web";
}

function cleanLocation(raw: string): string {
  const withoutOrigin = raw
    .replace(/https?:\/\/[^/\s)]+/gi, "")
    .replace(/\?[^\s)]*/g, "")
    .replace(/[^A-Za-z0-9_./:<>\-\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return withoutOrigin.slice(0, 120) || "unknown";
}

function locationFromError(err: unknown, fallback = "unknown"): string {
  if (err instanceof Error && err.stack) {
    const line = err.stack.split("\n").slice(1).find((l) => /assets\/|\.tsx?|\.jsx?|\.js:/i.test(l)) ?? err.stack.split("\n")[1];
    if (line) return cleanLocation(line);
  }
  return cleanLocation(fallback);
}

function errorNameOf(err: unknown): string {
  if (err instanceof Error && err.name) return err.name.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 48) || "Error";
  return "Error";
}

function sendCrash(kind: CrashKind, errorName: string, location: string) {
  if (sentKeys.size >= MAX_REPORTS_PER_SESSION) return;
  const screen = (window.location.pathname || "/").slice(0, 80);
  const platform = detectPlatform();
  const key = `${kind}:${screen}:${errorName}:${location}`;
  if (sentKeys.has(key)) return;
  void isSignalsEnabled().then((enabled) => {
    if (!enabled || sentKeys.has(key) || sentKeys.size >= MAX_REPORTS_PER_SESSION) return;
    sentKeys.add(key);
    void fetch(withBase("/api/site-signals/client-crash"), {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, screen, errorName, location, platform }),
    }).catch(() => {});
  });
}

export function reportReactCrash(error: Error, info?: ErrorInfo) {
  const topComponent = info?.componentStack
    ?.split("\n")
    .map((l) => l.trim())
    .find((l) => l.startsWith("at "))
    ?.split(" ")[1];
  const loc = topComponent ? cleanLocation(`${topComponent} (${locationFromError(error)})`) : locationFromError(error);
  sendCrash("react_boundary", errorNameOf(error), loc);
}

export function installCrashReporting() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (event) => {
    const file = event.filename ? `${event.filename}:${event.lineno || 0}:${event.colno || 0}` : "window";
    sendCrash("window_error", errorNameOf(event.error), locationFromError(event.error, file));
  });
  window.addEventListener("unhandledrejection", (event) => {
    sendCrash("unhandled_rejection", errorNameOf(event.reason), locationFromError(event.reason, "promise"));
  });
}

const CHUNK_RELOAD_KEY = "studyos.chunkReloaded";
const CHUNK_ERR_RE = /Loading chunk|Importing a module script failed|Failed to fetch dynamically imported module|Unable to preload CSS/i;

export function isErrorBoundaryThai(): boolean {
  try {
    const stored = typeof localStorage !== "undefined" ? localStorage.getItem("studyos.lang") : null;
    if (stored === "th") return true;
    if (stored === "en") return false;
  } catch { /* storage blocked */ }
  if (typeof document !== "undefined") {
    const docLang = document.documentElement?.lang?.toLowerCase();
    if (docLang?.startsWith("en")) return false;
    if (docLang?.startsWith("th")) return true;
  }
  return true;
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, { crashed: boolean; errorCode: string | null }> {
  state: { crashed: boolean; errorCode: string | null } = { crashed: false, errorCode: null };

  static getDerivedStateFromError(error: unknown) {
    const code = errorNameOf(error);
    return { crashed: true, errorCode: code };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportReactCrash(error, info);
    if (CHUNK_ERR_RE.test(error?.message ?? "")) {
      try {
        if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, "1");
          window.location.reload();
        }
      } catch { /* storage blocked */ }
    }
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    const isThai = isErrorBoundaryThai();
    return (
      <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: "24px", textAlign: "center", background: "var(--bg-base, #fff)", color: "var(--text-primary, #111)" }}>
        <div style={{ maxWidth: "420px" }}>
          <h1 style={{ fontSize: "20px", fontWeight: 700, marginBottom: "10px" }}>
            {isThai ? "เกิดข้อผิดพลาดชั่วคราว" : "Something went wrong"}
          </h1>
          <p style={{ fontSize: "14px", opacity: 0.8, marginBottom: "20px", lineHeight: 1.6 }}>
            {isThai
              ? "หน้าจอนี้หยุดทำงานชั่วคราว ข้อมูลที่บันทึกไว้ของคุณยังปลอดภัย กรุณารีโหลดเพื่อใช้งานต่อ"
              : "This screen ran into an unexpected error. Your saved data is safe — reload to continue."}
          </p>
          <button
            type="button"
            onClick={() => {
              try { sessionStorage.removeItem(CHUNK_RELOAD_KEY); } catch { /* ignore */ }
              window.location.reload();
            }}
            style={{ minHeight: "44px", padding: "10px 20px", borderRadius: "12px", border: "none", background: "var(--accent, #4f46e5)", color: "#fff", fontWeight: 600, cursor: "pointer" }}
          >
            {isThai ? "รีโหลดหน้านี้" : "Reload"}
          </button>
          {this.state.errorCode && (
            <p style={{ fontSize: "11px", opacity: 0.45, marginTop: "14px" }}>
              {this.state.errorCode}
            </p>
          )}
        </div>
      </main>
    );
  }
}
