/**
 * The privacy notice (owner 2026-12-02, decision 14): the short version of the privacy policy, shown
 * at her first sign-in (before onboarding) and again whenever the policy version changes (with what
 * changed). She continues by saying she has read it; her acknowledgement is stored with the version,
 * the language and the time (server/src/privacyNotice.ts). The server refuses every signed-in route
 * until then, so this screen is not the only guard.
 *
 * She can also leave instead: sign out, or delete her account (the same deletion as Settings). This
 * is not consent to anything: the AI question is asked on its own, when AI is first needed
 * (components/AiConsent.tsx).
 *
 * `layer`: the version changed while the app was open: the notice covers the app instead of
 * replacing it, so nothing she was doing is lost, and the app behind is inert until she continues.
 */
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT, LanguageToggle, LanguageScope } from "../i18n.tsx";
import { getJSON, postJSON, putJSON, type ApiError } from "../api.ts";
import { ConfirmDialog, ErrorBox, Loading, ThemeToggle } from "./ui.tsx";
import Icon from "./Icon.tsx";
import { LegalBlocks, PolicyLink, useLegalText } from "./LegalDoc.tsx";
import { signOut } from "../signOut.ts";
import { deleteAccount } from "../accountDelete.ts";
import { hasLegalDoc } from "../legal/docs.ts";
import { POLICY_SHA256, POLICY_VERSION, formatPolicyDate } from "../legal/policy.ts";
import { AI_NOTICE_VERSION } from "./AiConsent.tsx";

type Who = { id: string; email: string };

type PrivacyNoticeProps = {
  user: Who;
  /** The newest version she acknowledged before (null: she has never seen the notice). */
  seen: string | null;
  onDone: () => void;
  layer?: boolean;
};

export default function PrivacyNotice(props: PrivacyNoticeProps) {
  return <LanguageScope initialLang="th"><PrivacyNoticeContent {...props} /></LanguageScope>;
}

function PrivacyNoticeContent({ user, seen, onDone, layer = false }: PrivacyNoticeProps) {
  const { t, lang } = useT();
  const notice = useLegalText("notice");
  // She acknowledged an older version: the policy has changed since (and says what, when there is a text for it).
  const changed = !!seen;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);

  // Read from the title. Over the app (layer), the app behind takes no focus or taps.
  useEffect(() => { title.current?.focus(); }, []);
  useEffect(() => {
    if (!layer) return;
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    return () => root?.removeAttribute("inert");
  }, [layer]);

  const acknowledge = async () => {
    setBusy(true);
    setFailed(false);
    try {
      // With the fingerprint of the text this page showed: the server records it only for that text.
      await postJSON("/api/privacy/notice", { version: POLICY_VERSION, sha256: POLICY_SHA256, lang });
      onDone();
    } catch (e) {
      // The policy changed since this page loaded: load the new one rather than record the old.
      if ((e as ApiError)?.code === "NOTICE_VERSION_CHANGED") { window.location.reload(); return; }
      // This server does not ask for the notice (yet): nothing to record, carry on.
      if ((e as ApiError)?.code === "NOTICE_NOT_PUBLISHED") { onDone(); return; }
      setFailed(true);
      setBusy(false);
    }
  };

  const page = (
    <div className="min-h-dvh flex flex-col items-center px-6 pb-10" style={{ backgroundColor: "var(--bg-base)", paddingTop: "env(safe-area-inset-top)" }}>
      <div className="w-full max-w-md flex justify-end items-center gap-1 py-2">
        <ThemeToggle />
        <LanguageToggle />
      </div>
      <div className="w-full max-w-md animate-slide-up">
        <div className="text-center mb-5">
          <span className="inline-block mb-2" style={{ color: "var(--accent-text)" }}><Icon name="shield" size={40} /></span>
          {/* Focus starts here so it is read from the title; it is not a control: no ring. */}
          <h1 ref={title} id={titleId} tabIndex={-1} className="text-2xl font-bold" style={{ color: "var(--text-primary)", outline: "none" }}>
            {t(changed ? "notice.titleChanged" : "notice.title")}
          </h1>
          <p className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>
            {t("notice.version", { date: formatPolicyDate(POLICY_VERSION, lang) })}
          </p>
        </div>

        <div className="rounded-2xl border px-4 py-4 space-y-4" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}>
          {changed && hasLegalDoc("changes", lang) && <WhatChanged />}
          {/* The text is a file of this page's build; after a deploy it may be gone: load the page again
              (the new build has the current text), never the same failing file. */}
          {notice.failed ? <ErrorBox onRetry={() => window.location.reload()}>{t("legal.loadFailed")}</ErrorBox>
            : notice.blocks ? <LegalBlocks blocks={notice.blocks} />
            : <Loading>{t("status.connecting")}</Loading>}
          <PolicyLink doc="privacy" initialLang={lang} className="w-full flex items-center justify-center gap-2 rounded-xl border min-h-11 px-4 text-sm font-medium" style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
            <Icon name="fileText" size={16} />
            {t("notice.readFull")}
          </PolicyLink>
        </div>

        <NoticeAiSwitch />
        {failed && <p role="alert" className="text-sm text-center mt-3" style={{ color: "var(--danger)" }}>{t("notice.failed")}</p>}
        <button
          type="button"
          onClick={() => void acknowledge()}
          disabled={busy || !notice.blocks}
          className="w-full mt-4 rounded-xl min-h-11 px-4 font-semibold disabled:opacity-50"
          style={{ backgroundColor: "var(--accent)", color: "#fff" }}
        >
          {t("notice.continue")}
        </button>
        <div className="mt-3 flex flex-wrap justify-center gap-x-4">
          <button type="button" onClick={() => { setSignOutFailed(false); void signOut().then((ok) => setSignOutFailed(!ok)); }} className="inline-flex items-center min-h-11 px-2 text-sm underline underline-offset-2" style={{ color: "var(--text-secondary)" }}>
            {t("auth.logout")}
          </button>
          <button type="button" onClick={() => { setDeleteFailed(false); setDeleting(true); }} className="inline-flex items-center min-h-11 px-2 text-sm underline underline-offset-2" style={{ color: "var(--text-secondary)" }}>
            {t("notice.deleteInstead")}
          </button>
        </div>
        {deleteFailed && <p role="alert" className="text-sm text-center" style={{ color: "var(--danger)" }}>{t("delete.failed")}</p>}
        {signOutFailed && <p role="alert" className="text-sm text-center" style={{ color: "var(--danger)" }}>{t("auth.logoutFailed")}</p>}
      </div>
      {deleting && <DeleteInstead user={user} onCancel={() => setDeleting(false)} onFailed={() => { setDeleting(false); setDeleteFailed(true); }} />}
    </div>
  );

  if (!layer) return <main lang={lang} aria-labelledby={titleId}>{page}</main>;
  return createPortal(
    <div role="dialog" lang={lang} aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-[55] overflow-y-auto" style={{ backgroundColor: "var(--bg-base)" }}>
      {page}
    </div>,
    document.body,
  );
}

/**
 * Her AI study help, when it is on: she can turn it off right here, without accepting the new notice
 * first (withdrawing never waits for new terms; the server lets this one request through,
 * privacyNotice.ts exemptFromNotice). Nothing shows when AI is off or not asked yet.
 */
function NoticeAiSwitch() {
  const { t } = useT();
  const [state, setState] = useState<"on" | "off" | "hidden">("hidden");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    getJSON<{ state: string }>("/api/ai/consent").then((a) => { if (live && a.state === "on") setState("on"); }, () => undefined);
    return () => { live = false; };
  }, []);
  if (state === "hidden") return null;
  const turnOff = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await putJSON("/api/ai/consent", { allow: false, version: AI_NOTICE_VERSION });
      setState("off");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mt-4 rounded-2xl border px-4 py-3" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}>
      {state === "on" ? (
        <>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("notice.aiOn")}</p>
          <button type="button" onClick={() => void turnOff()} disabled={busy}
            className="mt-2 w-full rounded-xl border min-h-11 px-4 text-sm font-medium disabled:opacity-50"
            style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
            {t("notice.aiTurnOff")}
          </button>
          {failed && <p role="alert" className="text-sm mt-2" style={{ color: "var(--danger)" }}>{t("notice.aiFailed")}</p>}
        </>
      ) : (
        <p role="status" className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("notice.aiIsOff")}</p>
      )}
    </section>
  );
}

/** What changed since the version she last read (client/src/legal/changes.*.md). */
function WhatChanged() {
  const { t } = useT();
  const changes = useLegalText("changes");
  if (!changes.blocks?.length) return null;
  return (
    <section className="rounded-xl px-3 py-3" style={{ backgroundColor: "var(--accent-light)" }}>
      <h2 className="font-semibold mb-1" style={{ color: "var(--text-primary)" }}>{t("notice.whatChanged")}</h2>
      <LegalBlocks blocks={changes.blocks} />
    </section>
  );
}

/** Delete the account instead of continuing: the same confirmation and deletion as Settings → Delete account. */
function DeleteInstead({ user, onCancel, onFailed }: { user: Who; onCancel: () => void; onFailed: () => void }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await deleteAccount(user.id); // the server first; then this device; then the front page, which says it is done
    } catch {
      setBusy(false);
      onFailed();
    }
  };
  return (
    <ConfirmDialog
      title={t("delete.confirmTitle")}
      message={t("delete.confirmBody", { email: user.email })}
      confirmLabel={t("delete.confirm")}
      cancelLabel={t("nav.cancel")}
      busy={busy}
      onConfirm={() => void run()}
      onCancel={() => { if (!busy) onCancel(); }}
    />
  );
}
