/**
 * A file the server makes for her to save (the study plan's calendar file), offered the right way
 * wherever the page runs (client/src/appDownload.ts, owner 2026-12-02, decision 4(m)):
 * - in a browser and in the iPhone app: an ordinary link, fetched with that browser's own session;
 * - in the Android app: a button that asks the server for a one-time address and gives only that
 *   to Android's download manager, so her sign-in never leaves the app;
 * - in an Android app from before that: no link (that build hands the download manager her
 *   session), only a line asking her to update the app or use Chrome.
 *
 * The ONLY place in client/src that links to a server file for download or calls AppDownload
 * (server/test/androidWebView.test.ts). A new kind of file also goes into DOWNLOADS in
 * server/src/downloadLinks.ts.
 */
import { useState, type CSSProperties } from "react";
import { useT } from "../i18n.tsx";
import { withBase } from "../base.ts";
import { postJSON } from "../api.ts";
import { downloadMode, saveInApp, type DownloadKind, type DownloadWhere } from "../appDownload.ts";

export function ServerFileLink({ kind, href, fileName, label, appLabel, className, style }: {
  kind: DownloadKind;
  /** The signed-in address a browser fetches, from the top of the app ("/api/studyplan/ics"). */
  href: string;
  fileName: string;
  /** The link's text in a browser and the iPhone app. */
  label: string;
  /** The button's text in the Android app. */
  appLabel: string;
  className: string;
  style?: CSSProperties;
}) {
  const { t } = useT();
  const mode = downloadMode();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ name: string; where: DownloadWhere } | null>(null);
  const [failed, setFailed] = useState(false);

  if (mode === "link") {
    return <a href={withBase(href)} download={fileName} className={className} style={style}>{label}</a>;
  }
  if (mode === "update") {
    return <p className="flex-1 text-sm" style={{ color: "var(--text-secondary)" }}>{t("dl.updateApp")}</p>;
  }

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setSaved(null);
    setFailed(false);
    try {
      setSaved(await saveInApp(kind, (k) => postJSON<{ path: string; name: string }>("/api/downloads", { kind: k }), window.location.origin, withBase));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col gap-1">
      <button type="button" onClick={save} disabled={busy} className={className} style={style}>
        {busy ? t("dl.saving") : appLabel}
      </button>
      <p role="status" className="text-xs" style={{ color: "var(--text-tertiary)" }}>
        {saved ? t(saved.where === "downloads" ? "dl.startedDownloads" : "dl.startedApp", { name: saved.name }) : ""}
      </p>
      {failed && <p role="alert" className="text-xs" style={{ color: "var(--danger)" }}>{t("dl.failed")}</p>}
    </div>
  );
}
