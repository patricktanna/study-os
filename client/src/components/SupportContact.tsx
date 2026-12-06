import { useT } from "../i18n.tsx";
import { BASE } from "../base.ts";
import { SUPPORT_STYLE, supportContactHtml } from "../support/supportContact.ts";

/** Same trusted, escaped support content as the public, JavaScript-free support page. */
export default function SupportContact({ landing = false }: { landing?: boolean }) {
  const { lang } = useT();
  return <div style={landing ? { "--support-text": "#fff", "--support-muted": "#d1d5db", "--support-surface": "#19192e", "--support-border": "#4b4b65" } as React.CSSProperties : undefined}>
    <style>{SUPPORT_STYLE}</style>
    <div dangerouslySetInnerHTML={{ __html: supportContactHtml(lang, BASE) }} />
  </div>;
}
