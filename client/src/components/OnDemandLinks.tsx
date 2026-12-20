import { useEffect, useState } from "react";
import { getJSON } from "../api.ts";
import { useT } from "../i18n.tsx";
import { onDemandNotice, onDemandUpdatedDate, type OnDemandCourse } from "../onDemand.ts";
import Icon from "./Icon.tsx";
import { InfoTip } from "./ui.tsx";

/** Direct university links only: opening one never imports a recording or transcript. */
export function OnDemandLinks({
  code, data, refreshFailed = false, showSearch = false,
}: {
  code: string; data?: OnDemandCourse | null; refreshFailed?: boolean; showSearch?: boolean;
}) {
  const { t, lang } = useT();
  const [loaded, setLoaded] = useState<{ code: string; value: OnDemandCourse } | null>(null);
  const [requestState, setRequestState] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    if (data !== undefined) return;
    let active = true;
    setRequestState("loading");
    void getJSON<{ courses: OnDemandCourse[] }>(`/api/ondemand?codes=${encodeURIComponent(code)}`).then(result => {
      if (!active) return;
      const value = result.courses.find(course => course.code === code);
      if (value) setLoaded({ code, value });
      setRequestState(value ? "ready" : "failed");
    }).catch(() => { if (active) setRequestState("failed"); });
    return () => { active = false; };
  }, [code, data]);
  const current = data === undefined ? loaded?.code === code ? loaded.value : null : data;
  const notice = onDemandNotice(current, data === undefined && requestState === "loading", refreshFailed || data === undefined && requestState === "failed");
  const updated = onDemandUpdatedDate(current?.lastSuccessAt ?? null, lang);
  const links = current?.links.filter(link => link.lectureCount > 0) ?? [];
  const campus = current?.campus;
  const ownLinks = campus ? links.filter(link => link.campus === campus) : links;
  const otherLinks = campus ? links.filter(link => link.campus !== campus) : [];
  const retakeTerm = current?.retakeTerm ?? null;
  const effectiveRetakeTerm = retakeTerm
    ? (links.some(link => link.term === retakeTerm)
      ? retakeTerm
      : links.some(link => link.term === current?.previousTerm)
        ? current?.previousTerm ?? null
        : null)
    : null;
  const renderList = (items: typeof links) => (
    <ul className="space-y-2">
      {items.map(link => <li key={`${link.offeringId}/${link.url}`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <a href={link.url} target="_blank" rel="noreferrer" title={t("onDemand.external")}
          className="inline-flex items-center justify-center gap-1.5 min-h-11 rounded-lg px-3 text-sm font-medium"
          style={{ color: "var(--accent-text)", background: "var(--accent-light)" }}>
          <Icon name="watch" size={18}/>{t("onDemand.watch", { n: link.lectureCount })}<span aria-hidden>↗</span>
        </a>
        <span className="text-xs min-w-0 break-words" style={{ color: "var(--text-secondary)" }}>
          <span className="block">
            {t("onDemand.term", { term: link.term })} · {t(link.term === current?.currentTerm ? "onDemand.current" : "onDemand.previous")}
            {effectiveRetakeTerm && link.term === effectiveRetakeTerm ? ` · ${t("onDemand.retakeSource")}` : ""}
          </span>
          <span className="block">{t(`onDemand.${link.campus}`)}{link.briefing ? ` · ${t("onDemand.briefing")}` : ""}{link.label ? ` · ${link.label}` : ""}</span>
        </span>
      </li>)}
    </ul>
  );
  return <section data-ondemand-course={code} aria-label={`${t("onDemand.title")} ${code}`} className="space-y-1.5 min-w-0">
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <p className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{t("onDemand.title")}</p>
      <InfoTip label={t("onDemand.infoAria")} align="left">{t("onDemand.infoBody")}</InfoTip>
      <span className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>· {t("onDemand.loginHint")}</span>
    </div>
    {notice && <p className="text-xs" style={{ color: "var(--text-secondary)" }} role={notice === "loading" ? "status" : undefined}>
      {t(`onDemand.${notice}`)}
    </p>}
    {ownLinks.length > 0 && (
      <div className="space-y-1.5">
        {campus === "regional" && otherLinks.length > 0 && (
          <p className="text-[11px] font-medium" style={{ color: "var(--accent-text)" }}>{t("onDemand.ownGroupRegional")}</p>
        )}
        {renderList(ownLinks)}
      </div>
    )}
    {otherLinks.length > 0 && (
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center gap-1.5">
          <p className="text-[11px] font-medium" style={{ color: "var(--text-tertiary)" }}>
            {t(campus === "regional" ? "onDemand.otherGroupCentral" : "onDemand.otherGroupRegional")}
          </p>
          <InfoTip label={t("onDemand.otherInfoAria")} align="left">
            {t(campus === "regional" ? "onDemand.otherInfoCentral" : "onDemand.otherInfoRegional")}
          </InfoTip>
        </div>
        {renderList(otherLinks)}
      </div>
    )}
    {(showSearch || notice || links.length === 0) && <a href={current?.searchUrl ?? "https://ondemand.ru.ac.th/courses/"} target="_blank" rel="noreferrer"
      title={t("onDemand.external")} className="inline-flex items-center min-h-11 text-xs font-medium"
      style={{ color: "var(--accent-text)" }}>{t("onDemand.search")} <span className="ml-1" aria-hidden>↗</span></a>}
    {updated && <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>{t("onDemand.updated", { date: updated })}</p>}
  </section>;
}
