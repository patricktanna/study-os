import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useT, type Lang } from "../i18n.tsx";
import Icon from "../components/Icon.tsx";
import { useTheme, ConfirmDialog } from "../components/ui.tsx";
import { useAccount } from "../components/Account.tsx";
import { resetAccount } from "../accountReset.ts";
import { deleteAccount } from "../accountDelete.ts";
import UniversityPicker from "../components/UniversityPicker.tsx";
import { DEFAULT_UNIVERSITY } from "../data/universityList.ts";
import CalendarLinks from "../components/CalendarLinks.tsx";
import { UNIVERSITIES } from "../data/universities.ts";
import { formatDate, formatTime, getClock, setClock, subscribeClock, type Clock } from "../format.ts";
import { useAiConsent } from "../components/AiConsent.tsx";
import { PolicyLink } from "../components/LegalDoc.tsx";
import SupportContact from "../components/SupportContact.tsx";
import PrivacySettings from "../components/PrivacySettings.tsx";
import { ProgrammeSettings } from "../components/CurriculumControls.tsx";
import { PALETTES, DEFAULT_SWATCH, forcedMode, FONTS, FONT_SAMPLE, fontStack, loadFontPreviews } from "../theme.ts";
import { useSpotOptional } from "../components/spot/SpotContext.tsx";

const THEMES = [
  { id: "light", icon: "sun" },
  { id: "dark", icon: "moon" },
  { id: "system", icon: "monitor" },
] as const;

/**
 * Settings: how the app looks and reads on this device (light/dark mode, colour palettes, school
 * colours, high contrast, font, time format: see theme.ts and format.ts), AI study help (her
 * answer to the AI notice: components/AiConsent.tsx, server/src/aiConsent.ts), Privacy (the
 * notice she read, the policy and the delete-account page: components/PrivacySettings.tsx), Reset account
 * (accountReset.ts: everything she made or chose is deleted, after a confirmation) and Delete
 * account (accountDelete.ts: the account itself goes, after a confirmation). Signing out is
 * in the account menu (the first letter of her email, at the right of the header: components/Account.tsx).
 * Opened from the gear in the header, the rail or the sidebar.
 */
export default function Settings() {
  const { t, lang, setLang } = useT();
  const clock = useSyncExternalStore(subscribeClock, getClock);
  const { theme, setTheme, colour, setColour, font, setFont } = useTheme();
  const spot = useSpotOptional();
  const [spotSaving, setSpotSaving] = useState(false);
  useEffect(loadFontPreviews, []);
  const [pickingSchool, setPickingSchool] = useState(false);
  const highContrast = forcedMode(colour) !== null;
  const school = colour.startsWith("school:") ? UNIVERSITIES.find((u) => u.id === colour.slice(7)) ?? null : null;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
        {t("nav.settings")}
      </h1>
      <div data-tour="settings-programme"><ProgrammeSettings /></div>

      {/* Language: Thai or English (moved out of the header for cleaner mobile top bar) */}
      <section
        className="rounded-2xl border px-4 py-4 space-y-2"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}
      >
        <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>
          {lang === "en" ? "Language / ภาษา" : "ภาษา / Language"}
        </h2>
        <div
          role="radiogroup"
          aria-label={lang === "en" ? "Language" : "ภาษา"}
          className="grid grid-cols-2 gap-1 rounded-xl p-1"
          style={{ backgroundColor: "var(--bg-base)" }}
        >
          {(
            [
              { id: "th" as Lang, label: "ภาษาไทย" },
              { id: "en" as Lang, label: "English" },
            ]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={lang === opt.id}
              lang={opt.id}
              onClick={() => setLang(opt.id)}
              className="rounded-lg py-2.5 text-sm font-medium transition-colors min-h-11"
              style={{
                backgroundColor: lang === opt.id ? "var(--accent)" : "transparent",
                color: lang === opt.id ? "#fff" : "var(--text-secondary)",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Theme: mode, colour palette, school colours, high contrast */}
      <section
        className="rounded-2xl border px-4 py-4 space-y-4"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}
      >
        <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>
          {t("more.theme")}
        </h2>

        <div className="space-y-2">
          <h3 className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
            {t("more.theme_mode")}
          </h3>
          <div
            role="radiogroup"
            aria-label={t("more.theme_mode")}
            className="grid grid-cols-3 gap-1 rounded-xl p-1"
            style={{ backgroundColor: "var(--bg-base)", opacity: highContrast ? 0.45 : 1 }}
          >
            {THEMES.map((th) => (
              <button
                key={th.id}
                role="radio"
                aria-checked={theme === th.id}
                disabled={highContrast}
                onClick={() => setTheme(th.id)}
                className="flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-medium transition-colors min-h-11"
                style={{
                  backgroundColor: theme === th.id ? "var(--accent)" : "transparent",
                  color: theme === th.id ? "#fff" : "var(--text-secondary)",
                }}
              >
                <Icon name={th.icon} size={16} />
                {t(`more.theme_${th.id}`)}
              </button>
            ))}
          </div>
          {highContrast && (
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("more.theme_hc_note")}</p>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
            {t("more.theme_colour")}
          </h3>
          <div role="radiogroup" aria-label={t("more.theme_colour")} className="grid grid-cols-4 gap-2">
            {[{ id: "default", ...DEFAULT_SWATCH }, ...PALETTES].map((p) => {
              const value = p.id === "default" ? "default" : `palette:${p.id}`;
              const on = colour === value;
              return (
                <button
                  key={p.id}
                  role="radio"
                  aria-checked={on}
                  onClick={() => setColour(value)}
                  className="flex flex-col items-center gap-1.5 rounded-xl border py-2.5 text-xs font-medium transition-colors min-h-11"
                  style={{
                    borderColor: on ? "var(--accent-text)" : "var(--border-light)",
                    borderWidth: on ? 2 : 1,
                    backgroundColor: on ? "var(--accent-light)" : "transparent",
                    color: "var(--text-primary)",
                  }}
                >
                  <span
                    className="w-8 h-8 rounded-full"
                    style={{ background: `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary} 50%)` }}
                  />
                  {t(`theme.${p.id}`)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
            {t("more.theme_school")}
          </h3>
          <button
            onClick={() => setPickingSchool(true)}
            className="w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all active:scale-[0.99] min-h-11"
            style={{
              borderColor: school ? "var(--accent-text)" : "var(--border-light)",
              borderWidth: school ? 2 : 1,
              backgroundColor: school ? "var(--accent-light)" : "transparent",
              color: "var(--text-primary)",
            }}
          >
            <Icon name="graduationCap" size={20} style={{ color: "var(--accent-text)" }} />
            <span className="flex-1 min-w-0 truncate font-medium">
              {school ? (lang === "th" ? school.nameTh : school.nameEn) : t("more.theme_school_pick")}
            </span>
            <span style={{ color: "var(--text-tertiary)" }}>›</span>
          </button>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
            {t("more.theme_hc")}
          </h3>
          <div role="radiogroup" aria-label={t("more.theme_hc")} className="grid grid-cols-2 gap-2">
            {(["light", "dark"] as const).map((m) => {
              const on = colour === `hc:${m}`;
              return (
                <button
                  key={m}
                  role="radio"
                  aria-checked={on}
                  aria-label={`${t("more.theme_hc")}: ${t(`more.theme_hc_${m}`)}`}
                  onClick={() => setColour(on ? "default" : `hc:${m}`)}
                  className="flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold min-h-11"
                  style={{
                    // Each button previews its own theme.
                    backgroundColor: m === "light" ? "#ffffff" : "#000000",
                    color: m === "light" ? "#000000" : "#ffffff",
                    border: `2px solid ${m === "light" ? "#000000" : "#ffffff"}`,
                    outline: on ? "3px solid var(--accent-text)" : "none",
                    outlineOffset: 2,
                  }}
                >
                  <Icon name={m === "light" ? "sun" : "moon"} size={16} />
                  {t(`more.theme_hc_${m}`)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
            {t("more.theme_font")}
          </h3>
          {(["sans", "serif"] as const).map((kind) => (
            <div key={kind} role="radiogroup" aria-label={t(`more.font_${kind}`)} className="space-y-1.5">
              <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t(`more.font_${kind}`)}</p>
              <div className="grid grid-cols-1 gap-1.5">
                {FONTS.filter((f) => f.kind === kind).map((f) => {
                  const on = font === f.id;
                  return (
                    <button
                      key={f.id}
                      role="radio"
                      aria-checked={on}
                      onClick={() => setFont(f.id)}
                      className="flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors min-h-11"
                      style={{
                        // Each option is drawn in its own typeface.
                        fontFamily: fontStack(f.id),
                        fontWeight: 500,
                        borderColor: on ? "var(--accent-text)" : "var(--border-light)",
                        borderWidth: on ? 2 : 1,
                        backgroundColor: on ? "var(--accent-light)" : "transparent",
                        color: "var(--text-primary)",
                      }}
                    >
                      <span className="min-w-0">
                        <span className="block leading-snug">{f.family}</span>
                        {kind === "sans" && (
                          <span className="block text-xs" style={{ color: "var(--text-tertiary)" }}>
                            {t(f.loops ? "more.font_looped" : "more.font_loopless")}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0" style={{ color: "var(--text-secondary)" }}>{FONT_SAMPLE}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Cozy scenery & Spot robodog companion opt-out toggle */}
      {spot?.state?.available && (
        <section
          className="rounded-2xl border px-4 py-4 space-y-2"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}
        >
          <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>
            {lang === "th" ? "ฉากหลังสบายตา & น้องหมา Spot" : "Cozy scenery & Spot companion"}
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {lang === "th"
              ? "แสดงฉากหลังเมืองไทยตามช่วงเวลาและให้น้องหมาหุ่นยนต์ Spot ออกมาเดินเล่นเป็นเพื่อนระหว่างอ่านหนังสือ (ปิดได้ทุกเมื่อ)"
              : "Show day/night cozy Thai study scenery and let Spot the robodog roam beside your study screens (can be toggled off anytime)."}
          </p>
          <div
            role="radiogroup"
            aria-label={lang === "th" ? "ฉากหลังสบายตา & น้องหมา Spot" : "Cozy scenery & Spot companion"}
            className="grid grid-cols-2 gap-1 rounded-xl p-1"
            style={{ backgroundColor: "var(--bg-base)" }}
          >
            {([true, false] as const).map((val) => {
              const on = spot.state!.enabled === val;
              return (
                <button
                  key={String(val)}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={spotSaving}
                  onClick={() => {
                    if (on) return;
                    setSpotSaving(true);
                    void spot.setEnabled(val).finally(() => setSpotSaving(false));
                  }}
                  className="rounded-lg py-2.5 text-sm font-medium transition-colors min-h-11"
                  style={{
                    backgroundColor: on ? "var(--accent)" : "transparent",
                    color: on ? "#fff" : "var(--text-secondary)",
                  }}
                >
                  {val ? (lang === "th" ? "เปิดใช้งาน" : "On") : (lang === "th" ? "ปิด" : "Off")}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Her term in her own calendar apps, and their busy times in this one */}
      <CalendarLinks />

      {/* Time format: 24-hour or AM/PM, for every time the app shows */}
      <section
        className="rounded-2xl border px-4 py-4 space-y-2"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}
      >
        <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>
          {t("more.clock")}
        </h2>
        <div
          role="radiogroup"
          aria-label={t("more.clock")}
          className="grid grid-cols-2 gap-1 rounded-xl p-1"
          style={{ backgroundColor: "var(--bg-base)" }}
        >
          {(["24", "12"] as Clock[]).map((c) => (
            <button
              key={c}
              role="radio"
              aria-checked={clock === c}
              onClick={() => setClock(c)}
              className="flex flex-col items-center justify-center rounded-lg py-1.5 text-sm font-medium transition-colors min-h-11"
              style={{
                backgroundColor: clock === c ? "var(--accent)" : "transparent",
                color: clock === c ? "#fff" : "var(--text-secondary)",
              }}
            >
              <span>{t(c === "24" ? "more.clock_24" : "more.clock_12")}</span>
              <span className="text-xs opacity-80">{formatTime("13:30", c)}</span>
            </button>
          ))}
        </div>
        <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("more.clock_hint")}</p>
      </section>

      <AiSettings />
      {/* Privacy: the notice she read, the policy, the delete-account page (components/PrivacySettings.tsx). */}
      <SupportContact />
      <PrivacySettings />
      <ResetAccount />
      <DeleteAccount />

      {pickingSchool && createPortal(
        <UniversityPicker
          current={school ?? (colour === "default" ? UNIVERSITIES.find((u) => u.id === DEFAULT_UNIVERSITY) ?? null : null)}
          // Ramkhamhaeng is the default theme itself (DEFAULT_UNIVERSITY).
          onPick={(id) => setColour(id && id !== DEFAULT_UNIVERSITY ? `school:${id}` : "default")}
          onClose={() => setPickingSchool(false)}
        />,
        document.body,
      )}

    </div>
  );
}

/**
 * AI study help (owner 2026-12-02, decision 2): one switch. Turning it off is one tap and sends
 * nothing more; turning it on always shows the full AI notice first, and only her "Use AI" there
 * turns it on.
 */
function AiSettings() {
  const { t, lang } = useT();
  const ai = useAiConsent();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const on = ai.state === "on";
  // Read her answer again whenever Settings opens (it may have failed at start, or changed on another device).
  const { refresh } = ai;
  useEffect(() => { void refresh(); }, [refresh]);
  // Withdrawing never waits: while her answer cannot be read, "turn off" is still offered.
  const turnOff = async () => {
    setBusy(true);
    setFailed(false);
    if (!(await ai.setAllowed(false))) setFailed(true);
    setBusy(false);
  };
  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    const saved = await ai.setAllowed(!on);
    if (!saved && on) setFailed(true); // a "no" that could not be saved (a dismissed notice is not a failure)
    setBusy(false);
  };
  // When she said yes, as a day in Bangkok (Thai shows the Buddhist year).
  const since = ai.grantedAt
    ? formatDate(new Date(new Date(ai.grantedAt).getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10), lang)
    : "";
  const status = !ai.available && ai.state !== "on" && ai.state !== "loading" ? t("ai.settings.unavailable")
    : on ? t("ai.settings.on", { date: since })
    : ai.state === "off" ? t("ai.settings.off")
    : ai.state === "ask" ? t(ai.changed ? "ai.settings.changed" : "ai.settings.ask")
    : "";
  return (
    <section
      className="rounded-2xl border px-4 py-4 space-y-3"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}
    >
      <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("ai.settings.title")}</h2>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={busy || ai.state === "loading" || (!ai.available && !on)}
        onClick={() => void toggle()}
        className="flex items-center gap-2 min-h-11 disabled:opacity-50"
        style={{ color: "var(--text-primary)" }}
      >
        <span className="relative inline-block w-11 h-6 rounded-full transition-colors" style={{ backgroundColor: on ? "var(--accent)" : "var(--border)" }}>
          <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all" style={{ left: on ? 22 : 2 }} />
        </span>
        <span className="text-sm font-medium">{t("ai.settings.switch")}</span>
      </button>
      {ai.state === "loading" && (
        <button type="button" onClick={() => void turnOff()} disabled={busy}
          className="w-full rounded-xl border min-h-11 px-4 text-sm font-medium disabled:opacity-50"
          style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
          {t("notice.aiTurnOff")}
        </button>
      )}
      <p className="text-sm" aria-live="polite" style={{ color: "var(--text-primary)" }}>{status}</p>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("ai.settings.body")}</p>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("ai.settings.purposes")}</p>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("ai.settings.when")}</p>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("ai.settings.control")}</p>
      {failed && <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>{t("ai.settings.failed")}</p>}
      <PolicyLink doc="privacy" className="inline-flex items-center min-h-11 text-sm underline underline-offset-2" style={{ color: "var(--accent-text)" }}>
        {t("ai.consent.policy")}
      </PolicyLink>
    </section>
  );
}

/** Reset account: asks first (it cannot be undone), then starts the account again at onboarding. */
function ResetAccount() {
  const { t } = useT();
  const account = useAccount();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async () => {
    if (!account) return;
    setBusy(true);
    setFailed(false);
    try {
      await resetAccount(account.id); // reloads the app at onboarding
    } catch {
      setBusy(false);
      setAsking(false);
      setFailed(true);
    }
  };
  return (
    <section
      className="rounded-2xl border px-4 py-4 space-y-3"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}
    >
      <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("reset.title")}</h2>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("reset.body")}</p>
      {failed && <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>{t("reset.failed")}</p>}
      <button
        onClick={() => setAsking(true)}
        disabled={!account}
        className="w-full rounded-xl min-h-11 px-4 font-semibold disabled:opacity-40"
        style={{ backgroundColor: "var(--danger)", color: "#fff" }}
      >
        {t("reset.button")}
      </button>
      {asking && (
        <ConfirmDialog
          title={t("reset.confirmTitle")}
          message={t("reset.confirmBody")}
          confirmLabel={t("reset.confirm")}
          cancelLabel={t("nav.cancel")}
          busy={busy}
          onConfirm={run}
          onCancel={() => { if (!busy) setAsking(false); }}
        />
      )}
    </section>
  );
}

/**
 * Delete account (owner 2026-12-02): asks first, showing her address (it cannot be undone), then
 * deletes the account and everything in it, signs her out on every device and opens the front page.
 */
function DeleteAccount() {
  const { t } = useT();
  const account = useAccount();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async () => {
    if (!account) return;
    setBusy(true);
    setFailed(false);
    try {
      await deleteAccount(account.id); // opens the front page
    } catch {
      setBusy(false);
      setAsking(false);
      setFailed(true);
    }
  };
  return (
    <section
      className="rounded-2xl border px-4 py-4 space-y-3"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", boxShadow: "var(--shadow-sm)" }}
    >
      <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>{t("delete.title")}</h2>
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("delete.body")}</p>
      <PolicyLink doc="delete-account" className="inline-flex items-center min-h-11 text-sm underline underline-offset-2" style={{ color: "var(--accent-text)" }}>
        {t("delete.more")}
      </PolicyLink>
      {failed && <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>{t("delete.failed")}</p>}
      <button
        onClick={() => setAsking(true)}
        disabled={!account}
        className="w-full rounded-xl min-h-11 px-4 font-semibold disabled:opacity-40"
        style={{ backgroundColor: "var(--danger)", color: "#fff" }}
      >
        {t("delete.button")}
      </button>
      {asking && account && (
        <ConfirmDialog
          title={t("delete.confirmTitle")}
          message={t("delete.confirmBody", { email: account.email })}
          confirmLabel={t("delete.confirm")}
          cancelLabel={t("nav.cancel")}
          busy={busy}
          onConfirm={run}
          onCancel={() => { if (!busy) setAsking(false); }}
        />
      )}
    </section>
  );
}
