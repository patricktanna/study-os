/**
 * The AI notice and her answer (owner 2026-12-02, decision 2). Before anything of hers is first sent
 * to DeepSeek she is told what is sent, to whom (a company in China whose servers are outside
 * Thailand), why, what is sent without an AI button, and that it is optional; she says yes or no.
 * Settings → AI study help changes it at any time. "Use AI" needs her age answer first (version 2,
 * PDPA s.20): 20 or older, or under 20 with a parent's or guardian's agreement; the server refuses a
 * yes without it (server/src/aiConsent.ts).
 *
 * The SERVER is the authority (server/src/aiConsent.ts): without a current yes it sends nothing and
 * answers an AI action with 403 AI_CONSENT_REQUIRED. This provider only asks:
 * - `runAi(fn)`: run an AI action; if the server says consent is needed, show the notice and, after
 *   a yes, run it again (after a no: null). Never on a server without AI (the error is passed on).
 *   `{ passive: true }` (marking that happens as part of answering): after she has said NO, she is
 *   not asked again (asking again and again after a refusal would press her); null, and the screen
 *   says it was not marked, with its own "Turn on AI" button.
 * - `askFirst()`: before saving something that AI would read by itself (a note, ink), ask once if
 *   she has not answered yet; whatever she answers, the save goes on.
 * Her answer lives only in this memory and on the server: never stored on the device. It is read
 * again when it could not be read (with growing waits), when the window comes back into focus, when
 * the connection returns, and by Settings, so a switch is never stuck and a "no" given on another
 * device is known here.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { getJSON, putJSON, type ApiError } from "../api.ts";
import { useT } from "../i18n.tsx";
import { PolicyLink } from "./LegalDoc.tsx";
import { isTopDialog } from "./ui.tsx";

/**
 * The version of the notice this app shows. It must equal AI_CONSENT_VERSION in
 * server/src/aiConsent.ts (server/test/aiGateway.test.ts checks), and both go up together whenever
 * an ai.consent.* text in i18n.tsx changes, so everyone is asked again.
 */
export const AI_NOTICE_VERSION = 2;

/** Her age answer with a yes (the same values as AGE_ANSWERS in server/src/aiConsent.ts). */
export type AgeAnswer = "20_or_older" | "under_20_guardian_agrees";
const AGE_CHOICES: readonly { value: AgeAnswer; label: "ai.consent.adult" | "ai.consent.minorGuardian" }[] = [
  { value: "20_or_older", label: "ai.consent.adult" },
  { value: "under_20_guardian_agrees", label: "ai.consent.minorGuardian" },
];

export type AiState = "loading" | "ask" | "on" | "off";
type Answer = { state: Exclude<AiState, "loading">; changed: boolean; granted_at: string | null; available: boolean };

type AiConsentValue = {
  state: AiState;
  /** She said yes to an older notice: she is asked again. */
  changed: boolean;
  grantedAt: string | null;
  /** This server has AI at all; without it nobody is asked. */
  available: boolean;
  /** Show the notice; true after a saved yes. */
  ask: () => Promise<boolean>;
  /** Before a save AI would read by itself: ask once while she has not answered. */
  askFirst: () => Promise<void>;
  /** Turn AI on (through the notice) or off (at once); true when saved. */
  setAllowed: (allow: boolean) => Promise<boolean>;
  /** Run an AI action; on AI_CONSENT_REQUIRED ask, and after a yes run it once more (after a no: null). */
  runAi: <T>(fn: () => Promise<T>, opts?: { passive?: boolean }) => Promise<T | null>;
  /** Read her answer from the server again (null when it could not be read). */
  refresh: () => Promise<{ state: Exclude<AiState, "loading">; available: boolean } | null>;
};

const NOT_INSIDE = async () => false;
const AiConsentContext = createContext<AiConsentValue>({
  state: "loading",
  changed: false,
  grantedAt: null,
  available: false,
  ask: NOT_INSIDE,
  askFirst: async () => {},
  setAllowed: NOT_INSIDE,
  runAi: (fn) => fn(),
  refresh: async () => null,
});

export function useAiConsent(): AiConsentValue {
  return useContext(AiConsentContext);
}

export function AiConsentProvider({ children }: { children: ReactNode }) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [open, setOpen] = useState(false);
  const pending = useRef<{ promise: Promise<boolean>; resolve: (yes: boolean) => void } | null>(null);
  // Closed without an answer (Escape, outside the box): not asked again by itself until reload.
  const dismissed = useRef(false);

  const refresh = useCallback(async (): Promise<Answer | null> => {
    try {
      const a = await getJSON<Answer>("/api/ai/consent");
      setAnswer(a);
      return a;
    } catch {
      return null;
    }
  }, []);
  useEffect(() => {
    // A failed first read (a network blip at start) is tried again, waiting longer each time.
    let stopped = false, tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = async () => {
      if (stopped || (await refresh()) || stopped) return;
      tries++;
      timer = setTimeout(() => void attempt(), Math.min(60_000, 2000 * 2 ** (tries - 1)));
    };
    void attempt();
    const again = () => { void refresh(); };
    window.addEventListener("focus", again);
    window.addEventListener("online", again);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("focus", again);
      window.removeEventListener("online", again);
    };
  }, [refresh]);

  const finish = useCallback((yes: boolean) => {
    setOpen(false);
    pending.current?.resolve(yes);
    pending.current = null;
  }, []);

  const ask = useCallback(() => {
    if (pending.current) return pending.current.promise;
    let resolve!: (yes: boolean) => void;
    const promise = new Promise<boolean>((r) => { resolve = r; });
    pending.current = { promise, resolve };
    setOpen(true);
    return promise;
  }, []);

  const save = useCallback(async (allow: boolean, age?: AgeAnswer): Promise<boolean> => {
    try {
      setAnswer(await putJSON<Answer>("/api/ai/consent", { allow, version: AI_NOTICE_VERSION, ...(allow && age ? { age } : {}) }));
      return true;
    } catch (e) {
      // The notice changed since this page loaded: load the new one rather than record a yes to old text.
      if ((e as ApiError)?.code === "AI_CONSENT_VERSION") window.location.reload();
      return false;
    }
  }, []);

  const state: AiState = answer?.state ?? "loading";
  const available = answer?.available ?? false;
  const value = useMemo<AiConsentValue>(() => ({
    state,
    changed: answer?.changed ?? false,
    grantedAt: answer?.granted_at ?? null,
    available,
    ask,
    askFirst: async () => {
      if (state === "ask" && available && !dismissed.current) await ask();
    },
    setAllowed: async (allow) => (allow ? ask() : save(false)),
    runAi: async <T,>(fn: () => Promise<T>, opts?: { passive?: boolean }) => {
      try {
        return await fn();
      } catch (e) {
        if ((e as ApiError)?.code !== "AI_CONSENT_REQUIRED") throw e;
        const now = await refresh();
        // No AI on this server (or it cannot be told): never ask for consent to it.
        if (now && !now.available) throw e;
        // She said no: marking as part of answering does not ask again (the screen offers "Turn on AI").
        if (opts?.passive && (now?.state ?? state) === "off") return null;
        if (!(await ask())) return null;
        return await fn();
      }
    },
    refresh,
  }), [state, answer, available, ask, save, refresh]);

  return (
    <AiConsentContext.Provider value={value}>
      {children}
      {open && (
        <AiConsentDialog
          onYes={async (age) => { if (await save(true, age)) { finish(true); return true; } return false; }}
          onNo={async () => { await save(false); finish(false); }}
          onDismiss={() => { dismissed.current = true; finish(false); }}
        />
      )}
    </AiConsentContext.Provider>
  );
}

/**
 * The notice. Not a ConfirmDialog: nothing is destroyed, and "Don't use AI" is as easy to choose as
 * "Use AI" (two buttons of equal weight, focus on the text rather than on either answer).
 */
function AiConsentDialog({ onYes, onNo, onDismiss }: { onYes: (age: AgeAnswer) => Promise<boolean>; onNo: () => Promise<void>; onDismiss: () => void }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Nothing chosen at first: "Use AI" waits for her own answer, never a default.
  const [age, setAge] = useState<AgeAnswer | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    // Only when it is the top dialog: Escape in the policy sheet opened from here closes the sheet alone.
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy && isTopDialog(box.current)) onDismiss(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onDismiss]);
  const answer = async (yes: boolean) => {
    setBusy(true);
    setFailed(false);
    if (yes) {
      if (!age) { setBusy(false); return; }
      if (!(await onYes(age))) { setFailed(true); setBusy(false); }
    } else {
      await onNo();
    }
  };
  const text = { color: "var(--text-secondary)" };
  const button = "flex-1 rounded-xl min-h-11 px-3 font-semibold border disabled:opacity-40";
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center p-3" style={{ background: "rgba(0,0,0,0.5)" }}
      onClick={() => { if (!busy) onDismiss(); }}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-consent-title"
        aria-describedby="ai-consent-what"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl border p-5 space-y-3 animate-slide-up"
        // Focus starts on the box (so it is read from the title), which is not a control: no ring.
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", marginBottom: "env(safe-area-inset-bottom)", outline: "none" }}
      >
        <h2 id="ai-consent-title" className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>{t("ai.consent.title")}</h2>
        <p id="ai-consent-what" className="text-sm" style={text}>{t("ai.consent.what")}</p>
        <p className="text-sm" style={text}>{t("ai.consent.why")}</p>
        <p className="text-sm" style={text}>{t("ai.consent.when")}</p>
        <p className="text-sm" style={text}>{t("ai.consent.where")}</p>
        <p className="text-sm" style={text}>{t("ai.consent.optional")}</p>
        {/* Her age answer (PDPA s.20): required for "Use AI", not for "Don't use AI". */}
        <fieldset className="space-y-1" disabled={busy}>
          <legend className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{t("ai.consent.age")}</legend>
          {AGE_CHOICES.map((c) => (
            <label key={c.value} className="flex items-center gap-3 min-h-11 text-sm cursor-pointer" style={text}>
              <input type="radio" name="ai-consent-age" value={c.value} checked={age === c.value} onChange={() => setAge(c.value)} className="h-5 w-5 shrink-0" />
              <span>{t(c.label)}</span>
            </label>
          ))}
        </fieldset>
        {/* In a sheet over this dialog, so her answer and the action waiting on it are not lost. */}
        <PolicyLink doc="privacy" className="inline-flex items-center min-h-11 text-sm underline underline-offset-2" style={{ color: "var(--accent-text)" }}>
          {t("ai.consent.policy")}
        </PolicyLink>
        {failed && <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>{t("ai.dialog.failed")}</p>}
        {busy && <p role="status" className="text-sm" style={text}>{t("ai.dialog.saving")}</p>}
        <div className="flex gap-2 pt-1">
          <button type="button" disabled={busy} onClick={() => void answer(false)} className={button} style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
            {t("ai.consent.no")}
          </button>
          <button type="button" disabled={busy || !age} onClick={() => void answer(true)} className={button} style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
            {t("ai.consent.yes")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
