import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n.tsx";
import { sendAiReport, useAiReportsOn, type AiReportKind, type AiReportReason, AI_REPORT_REASONS } from "../aiReport.ts";
import Icon from "./Icon.tsx";
import { isTopDialog } from "./ui.tsx";

/**
 * "Report this AI result" beside one AI output (STORE_FIX_SPEC D19, D30): exactly one per output.
 * `excerpt` is the AI text shown there (a function when it is costly to put together: it is read
 * only when she sends). `ref` says where it was shown ("note:12"), when the screen has an id.
 * Renders nothing until the server says reports are on. The icon is a thumbs-down, never the
 * flag, which means "mark for review" in the mock exam runners.
 */
export default function ReportAiButton({ kind, excerpt, ref, className }: {
  kind: AiReportKind;
  excerpt: string | (() => string);
  ref?: string;
  className?: string;
}) {
  const { t } = useT();
  const on = useAiReportsOn();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  if (!on || (typeof excerpt === "string" && !excerpt.trim())) return null;
  if (sent) {
    // A span, not a p: the button also sits inside running text (a pen note under a summary line).
    return <span role="status" className={`inline-flex items-center text-xs min-h-11 ${className ?? ""}`} style={{ color: "var(--text-tertiary)" }}>{t("aiReport.sent")}</span>;
  }
  const close = () => {
    setOpen(false);
    opener.current?.focus();
  };
  return (
    <>
      <button
        ref={opener}
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1 text-xs min-h-11 px-1 rounded-lg ${className ?? ""}`}
        style={{ color: "var(--text-tertiary)" }}
      >
        <Icon name="thumbsDown" size={14} />
        {t("aiReport.open")}
      </button>
      {open && (
        <ReportDialog
          onClose={close}
          onSent={() => { setOpen(false); setSent(true); }}
          send={(reason, comment) => sendAiReport({ kind, reason, excerpt: typeof excerpt === "function" ? excerpt() : excerpt, comment, ref })}
        />
      )}
    </>
  );
}

function ReportDialog({ onClose, onSent, send }: {
  onClose: () => void;
  onSent: () => void;
  send: (reason: AiReportReason, comment: string) => Promise<unknown>;
}) {
  const { t } = useT();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const [reason, setReason] = useState<AiReportReason | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { first.current?.focus(); }, []);
  // Only the dialog on top answers Escape (a report opened over the lecture reader or a mock review).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && isTopDialog(box.current)) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit() {
    if (!reason || busy) return;
    setBusy(true);
    setError("");
    try {
      await send(reason, comment);
      onSent();
    } catch (err) {
      setError((err as { code?: string } | null)?.code === "TOO_MANY" ? t("aiReport.tooMany") : t("aiReport.failed"));
      setBusy(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center p-3"
      style={{ background: "rgba(0,0,0,0.5)" }}
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className="w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-3xl border p-5 animate-slide-up"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <h2 id={`${id}-title`} className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>{t("aiReport.title")}</h2>
        <fieldset className="mt-3">
          <legend className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("aiReport.reason")}</legend>
          <div className="mt-1">
            {AI_REPORT_REASONS.map((r, i) => (
              <div key={r} className="flex items-center gap-3 min-h-11">
                <input
                  ref={i === 0 ? first : undefined}
                  id={`${id}-${r}`}
                  type="radio"
                  name={`${id}-reason`}
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="w-5 h-5 tap-area"
                />
                <label htmlFor={`${id}-${r}`} className="flex-1 text-sm py-2" style={{ color: "var(--text-primary)" }}>{t(`aiReport.reason.${r}`)}</label>
              </div>
            ))}
          </div>
        </fieldset>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          aria-label={t("aiReport.comment")}
          placeholder={t("aiReport.comment")}
          maxLength={1000}
          rows={3}
          className="mt-2 w-full rounded-xl border px-3 py-2 text-sm min-h-11"
          style={{ backgroundColor: "var(--bg-base)", borderColor: "var(--border)", color: "var(--text-primary)" }}
        />
        <p className="text-xs mt-2" style={{ color: "var(--text-secondary)" }}>{t("aiReport.what")}</p>
        {error && <p role="alert" className="text-sm mt-2" style={{ color: "var(--danger)" }}>{error}</p>}
        <div className="flex gap-2 mt-4">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl min-h-11 font-medium border"
            style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
          >
            {t("aiReport.cancel")}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!reason || busy}
            className="flex-1 rounded-xl min-h-11 font-semibold disabled:opacity-40"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            {t("aiReport.send")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
