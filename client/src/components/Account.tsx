/**
 * Who is signed in (owner 2026-11-16: "no indicator of who's logged in"): the signed-in student,
 * shared from the app shell, the first letter of her email, and signing out. No name and no Google
 * picture: Termtrail keeps only her email address and Google account ID (owner 2026-12-02), and
 * nothing here loads an image from Google (server/test/noNameOrPhoto.test.ts).
 */
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useT } from "../i18n.tsx";
import Icon from "./Icon.tsx";
import { LegalSheet } from "./LegalDoc.tsx";
import { signOut } from "../signOut.ts";
import { accountEmail, accountInitial } from "../accountInitial.ts";
import { withBase } from "../base.ts";
import { inNativeApp } from "../native.ts";

export type Account = { id: string; email: string };
export const AccountContext = createContext<Account | null>(null);
export const useAccount = () => useContext(AccountContext);

/** The first letter of her email address, in capitals, on the accent colour. */
export function AccountLetter({ account, size = 28 }: { account: Account | null; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="rounded-full shrink-0 inline-flex items-center justify-center font-semibold"
      style={{ width: size, height: size, backgroundColor: "var(--accent)", color: "#fff", fontSize: Math.max(12, Math.round(size * 0.45)) }}
    >
      {accountInitial(account)}
    </span>
  );
}

/**
 * Her account button (the first letter of her email), at the far right of the header (or the foot
 * of the side menu): opens a small menu with her email, Settings, the privacy policy (in a sheet:
 * owner 2026-12-02, decision 4(h)), the support page and Sign out (owner 2026-11-16).
 */
export function AccountMenu({ onSettings, up = false, size = 28, showStats = false }: { onSettings: () => void; /** open upwards (at the foot of the side menu) */ up?: boolean; size?: number; showStats?: boolean }) {
  const { t, lang } = useT();
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [policy, setPolicy] = useState(false);
  // Signing out needs the server (signOut.ts): while it answers, and if it could not be reached.
  const [leaving, setLeaving] = useState(false);
  const [leaveFailed, setLeaveFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [open]);
  const who = accountEmail(account);
  return (
    <div ref={box} className="relative">
      <button
        onClick={() => { setOpen((o) => !o); setLeaveFailed(false); }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t("account.menu", { who })}
        title={who}
        className="w-11 h-11 flex items-center justify-center rounded-full"
      >
        <AccountLetter account={account} size={size} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t("account.menu", { who })}
          className={`absolute ${up ? "bottom-full mb-2 left-0" : "top-full mt-2 right-0"} z-50 w-64 rounded-2xl border p-3 animate-slide-up`}
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-lg)" }}
        >
          <div className="flex items-center gap-3 px-1 pb-3 border-b" style={{ borderColor: "var(--border-light)" }}>
            <AccountLetter account={account} size={36} />
            {/* The whole address (it is the only thing that says who this is): a long one wraps after
                the @ first, and anywhere only if a part is still too long. */}
            <p className="min-w-0 text-sm font-medium" style={{ color: "var(--text-primary)", overflowWrap: "anywhere" }}>
              {who.includes("@") ? <>{who.slice(0, who.lastIndexOf("@") + 1)}<wbr />{who.slice(who.lastIndexOf("@") + 1)}</> : who}
            </p>
          </div>
          <button
            onClick={() => { setOpen(false); onSettings(); }}
            className="mt-2 w-full flex items-center gap-3 rounded-xl px-2 min-h-11 text-sm text-left"
            style={{ color: "var(--text-primary)" }}
          >
            <Icon name="settings" size={18} />
            {t("nav.settings")}
          </button>
          {showStats && (
            <a
              href={withBase("/stats")}
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-3 rounded-xl px-2 min-h-11 text-sm text-left"
              style={{ color: "var(--text-primary)" }}
            >
              <Icon name="chartBar" size={18} />
              {t("account.siteStats")}
            </a>
          )}
          <button
            onClick={() => { setOpen(false); setPolicy(true); }}
            className="w-full flex items-center gap-3 rounded-xl px-2 min-h-11 text-sm text-left"
            style={{ color: "var(--text-primary)" }}
          >
            <Icon name="shield" size={18} />
            {t("legal.privacy")}
          </button>
          {/* The public support page (client/src/support/), in her language. */}
          <a
            href={withBase(lang === "en" ? "/support/en/" : "/support/")}
            className="w-full flex items-center gap-3 rounded-xl px-2 min-h-11 text-sm text-left"
            style={{ color: "var(--text-primary)" }}
          >
            <Icon name="info" size={18} />
            {t("support.link")}
          </a>
          {!inNativeApp() && (
            <a
              href={withBase("/coffee")}
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-3 rounded-xl px-2 min-h-11 text-sm text-left"
              style={{ color: "var(--text-primary)" }}
            >
              <Icon name="sparkles" size={18} />
              {t("account.supportUs")}
            </a>
          )}
          <button
            onClick={async () => {
              setLeaving(true);
              setLeaveFailed(false);
              // On success the page loads again at the sign-in page; on failure the menu stays open and says why.
              if (!(await signOut())) { setLeaving(false); setLeaveFailed(true); }
            }}
            disabled={leaving}
            className="w-full flex items-center gap-3 rounded-xl px-2 min-h-11 text-sm text-left disabled:opacity-60"
            style={{ color: "var(--danger)" }}
          >
            <Icon name="arrowLeft" size={18} />
            {t("auth.logout")}
          </button>
          {leaveFailed && <p role="alert" className="px-2 pt-1 text-xs" style={{ color: "var(--danger)" }}>{t("auth.logoutFailed")}</p>}
        </div>
      )}
      {policy && <LegalSheet doc="privacy" onClose={() => setPolicy(false)} />}
    </div>
  );
}
