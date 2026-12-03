/**
 * Settings → Privacy (owner 2026-12-02, decision 4(h)): which version of the privacy notice she read
 * and when (server/src/privacyNotice.ts), the privacy policy and the delete-account page (each in a
 * sheet, components/LegalDoc.tsx), the independence line, and where to write about her data.
 */
import { useEffect, useState } from "react";
import { useT } from "../i18n.tsx";
import { getJSON } from "../api.ts";
import { formatTime } from "../format.ts";
import Icon from "./Icon.tsx";
import { PolicyLink } from "./LegalDoc.tsx";
import { CONTACT_EMAIL, bangkokToday, formatPolicyDate } from "../legal/policy.ts";

type Acks = { version: string; acks: { version: string; lang: "th" | "en"; acked_at: string }[] };

const row = "w-full flex items-center gap-3 rounded-xl px-2 min-h-11 text-sm text-left";

export default function PrivacySettings() {
  const { t, lang } = useT();
  const [acks, setAcks] = useState<Acks | null>(null);
  useEffect(() => { getJSON<Acks>("/api/privacy/notice").then(setAcks).catch(() => setAcks(null)); }, []);
  const latest = acks?.acks[0];
  // When she read it, in Bangkok time (the Thai date with the Buddhist year).
  const read = latest && (() => {
    const at = new Date(latest.acked_at);
    const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
    return t("privacy.read", { version: formatPolicyDate(latest.version, lang), date: formatPolicyDate(bangkokToday(at), lang), time: formatTime(hhmm) });
  })();
  return (
    <section
      className="rounded-2xl border px-4 py-4 space-y-2"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}
    >
      <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("privacy.title")}</h2>
      {read && <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{read}</p>}
      <div>
        <PolicyLink doc="privacy" className={row} style={{ color: "var(--text-primary)" }}>
          <Icon name="fileText" size={18} />
          <span className="flex-1">{t("legal.privacy")}</span>
          <Icon name="chevronRight" size={16} style={{ color: "var(--text-tertiary)" }} />
        </PolicyLink>
        <PolicyLink doc="delete-account" className={row} style={{ color: "var(--text-primary)" }}>
          <Icon name="info" size={18} />
          <span className="flex-1">{t("legal.deletePage")}</span>
          <Icon name="chevronRight" size={16} style={{ color: "var(--text-tertiary)" }} />
        </PolicyLink>
      </div>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
        {t("legal.contact")}{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center min-h-11 underline underline-offset-2 font-medium" style={{ color: "var(--accent-text)" }}>{CONTACT_EMAIL}</a>
      </p>
      <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("legal.independent")}</p>
    </section>
  );
}
