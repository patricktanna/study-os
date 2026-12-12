/**
 * A change to the privacy policy, announced in the app at least 7 days before it takes effect (owner
 * 2026-12-02, decision 14). Shown to every signed-in student from UPCOMING_CHANGE.announced until the
 * day before UPCOMING_CHANGE.version (client/src/legal/policy.ts), in Bangkok time; "OK" hides it on
 * this device. On the day itself the notice takes over (PrivacyNotice, with "What changed").
 */
import { useState } from "react";
import { useT } from "../i18n.tsx";
import { LegalSheet } from "./LegalDoc.tsx";
import { UPCOMING_CHANGE, bangkokToday, formatPolicyDate, policyBannerDue } from "../legal/policy.ts";

const dismissKey = (version: string) => `studyos.policyBanner.${version}`;

function wasDismissed(version: string): boolean {
  try { return localStorage.getItem(dismissKey(version)) === "1"; } catch { return false; }
}

export default function PolicyBanner() {
  const { t, lang } = useT();
  const upcoming = UPCOMING_CHANGE;
  const [dismissed, setDismissed] = useState(() => !!upcoming && wasDismissed(upcoming.version));
  const [reading, setReading] = useState(false);
  if (!upcoming || !policyBannerDue(bangkokToday(), upcoming, dismissed)) return null;
  const hide = () => {
    try { localStorage.setItem(dismissKey(upcoming.version), "1"); } catch { /* shown again next time */ }
    setDismissed(true);
  };
  return (
    <div className="relative z-[2] px-5 lg:px-8 pt-3 w-full max-w-5xl mx-auto">
      <div
        role="status"
        className="rounded-2xl border px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 shadow-sm backdrop-blur-md"
        style={{
          backgroundColor: "color-mix(in srgb, var(--bg-surface) 92%, var(--accent-light))",
          borderColor: "var(--accent)",
          color: "var(--text-primary)",
        }}
      >
        <p className="text-sm flex-1 min-w-[12rem]">{t("policy.banner", { date: formatPolicyDate(upcoming.version, lang) })}</p>
        <button type="button" onClick={() => setReading(true)} className="min-h-11 px-2 text-sm font-semibold underline underline-offset-2" style={{ color: "var(--accent-text)" }}>
          {t("policy.bannerRead")}
        </button>
        <button type="button" onClick={hide} className="min-h-11 px-3 text-sm font-semibold rounded-xl border" style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
          {t("policy.bannerOk")}
        </button>
      </div>
      {reading && <LegalSheet doc="changes" onClose={() => setReading(false)} />}
    </div>
  );
}
