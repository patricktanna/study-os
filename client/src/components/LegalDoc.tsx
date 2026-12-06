/**
 * The legal texts inside the app (owner 2026-12-02, decisions 4(h), 14): the privacy policy, the
 * delete-account page, the notice and "what changed", read from the same files as the public
 * pages (client/src/legal/), so the app and the site can never say different things.
 *
 * - `LegalBlocks`: a parsed text, in the app's own type and colours.
 * - `LegalSheet`: a document in a sheet over the app, so she keeps her place (links inside it to the
 *   other document switch the sheet).
 * - `PolicyLink`: a real link to the public page that, on an ordinary tap, opens the sheet instead
 *   (long-press, Cmd-click and a page without JavaScript still get the page itself).
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT, LanguageScope, LanguageToggle, type Lang } from "../i18n.tsx";
import { withBase } from "../base.ts";
import Icon from "./Icon.tsx";
import { ErrorBox, Loading, isTopDialog } from "./ui.tsx";
import { docTitle, legalDocOfPath, legalPath, sitePathIn, type Block, type Inline, type LegalDocId, type PublicDocId } from "../legal/legalDoc.ts";
import { legalBlocks } from "../legal/docs.ts";

/** An ordinary left click (not a new tab, not a download): the app may take it over. */
export function plainClick(e: MouseEvent): boolean {
  return !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

// Links inside running text keep the line height; .tap-area gives each an invisible 44 px touch area (Phase 37).
const linkClass = "underline underline-offset-2 font-medium tap-area";

function Inlines({ inl, onLegalLink }: { inl: Inline[]; onLegalLink?: (doc: PublicDocId) => void }) {
  const { lang } = useT();
  return (
    <>
      {inl.map((p, i) => {
        if (p.t === "text") return <span key={i}>{p.v}</span>;
        if (p.t === "b") return <strong key={i} className="font-semibold" style={{ color: "var(--text-primary)" }}>{p.v}</strong>;
        const doc = legalDocOfPath(p.href);
        if (doc) {
          return (
            <a key={i} href={withBase(legalPath(doc, lang))} className={linkClass} style={{ color: "var(--accent-text)" }}
              onClick={(e) => { if (onLegalLink && plainClick(e)) { e.preventDefault(); onLegalLink(doc); } }}>
              {p.v}
            </a>
          );
        }
        if (p.href.startsWith("/")) return <a key={i} href={withBase(sitePathIn(p.href, lang))} className={linkClass} style={{ color: "var(--accent-text)" }}>{p.v}</a>;
        if (p.href.startsWith("https:")) return <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className={linkClass} style={{ color: "var(--accent-text)" }}>{p.v}</a>;
        return <a key={i} href={p.href} className={linkClass} style={{ color: "var(--accent-text)" }}>{p.v}</a>; // mailto:
      })}
    </>
  );
}

/** A parsed legal text without its title (the sheet or the screen shows the title itself). */
export function LegalBlocks({ blocks, onLegalLink }: { blocks: Block[]; onLegalLink?: (doc: PublicDocId) => void }) {
  const text = { color: "var(--text-secondary)" };
  return (
    <div className="text-sm leading-relaxed">
      {blocks.map((b, i) => {
        if (b.t === "h1") return null;
        if (b.t === "h2") return <h3 key={i} id={b.id} className="font-semibold mt-5 first:mt-0" style={{ color: "var(--text-primary)" }}><Inlines inl={b.inl} onLegalLink={onLegalLink} /></h3>;
        if (b.t === "h3") return <h4 key={i} id={b.id} className="text-sm font-semibold mt-3" style={{ color: "var(--text-primary)" }}><Inlines inl={b.inl} onLegalLink={onLegalLink} /></h4>;
        if (b.t === "p") return <p key={i} className="mt-2 first:mt-0" style={text}><Inlines inl={b.inl} onLegalLink={onLegalLink} /></p>;
        const List = b.t;
        return (
          <List key={i} className={`${b.t === "ul" ? "list-disc" : "list-decimal"} pl-5 mt-2 first:mt-0 space-y-1.5`} style={text}>
            {b.items.map((item, j) => <li key={j}><Inlines inl={item} onLegalLink={onLegalLink} /></li>)}
          </List>
        );
      })}
    </div>
  );
}

/** Load a legal text in the surrounding language scope; `blocks` is null while loading. */
export function useLegalText(doc: LegalDocId): { blocks: Block[] | null; failed: boolean; retry: () => void } {
  const { lang } = useT();
  const [state, setState] = useState<{ key: string; blocks: Block[] | null; failed: boolean }>({ key: "", blocks: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const key = `${doc}.${lang}.${attempt}`;
  useEffect(() => {
    let live = true;
    legalBlocks(doc, lang)
      .then((blocks) => { if (live) setState({ key, blocks: blocks ?? [], failed: blocks === null }); })
      .catch(() => { if (live) setState({ key, blocks: null, failed: true }); });
    return () => { live = false; };
  }, [doc, lang, key]);
  const current = state.key === key ? state : { blocks: null, failed: false };
  return { blocks: current.blocks, failed: current.failed, retry: () => setAttempt((n) => n + 1) };
}

const FALLBACK_TITLE: Record<LegalDocId, string> = {
  privacy: "legal.privacy",
  "delete-account": "legal.deletePage",
  notice: "notice.title",
  changes: "notice.whatChanged",
};

/** A legal document in a sheet over the app. Escape, the backdrop and × close it; focus returns where it was. */
export function LegalSheet({ doc, onClose, initialLang }: { doc: LegalDocId; onClose: () => void; initialLang?: Lang }) {
  const { lang } = useT();
  // Privacy starts in Thai even when the app is English. An explicit choice in the notice carries through.
  return <LanguageScope initialLang={initialLang ?? (doc === "delete-account" ? lang : "th")}>
    <LegalSheetContent doc={doc} onClose={onClose} />
  </LanguageScope>;
}

function LegalSheetContent({ doc, onClose }: { doc: LegalDocId; onClose: () => void }) {
  const { t, lang } = useT();
  const [current, setCurrent] = useState<LegalDocId>(doc);
  const { blocks, failed, retry } = useLegalText(current);
  const sheet = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // The latest onClose, so a parent's re-render never re-runs the focus handling below.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && isTopDialog(sheet.current)) close.current(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); before?.focus?.(); };
  }, []);
  // Another document opened from a link inside: start at its top.
  useEffect(() => { body.current?.scrollTo?.(0, 0); }, [current, lang]);

  const title = (blocks && docTitle(blocks)) || t(FALLBACK_TITLE[current]);
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center" style={{ background: "rgba(0,0,0,0.5)" }}
      onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div
        ref={sheet}
        role="dialog"
        lang={lang}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-2xl flex flex-col rounded-t-3xl md:rounded-3xl border animate-slide-up"
        style={{ height: "min(94dvh, 860px)", backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)", outline: "none" }}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-2">
          <h2 id={titleId} className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>{title}</h2>
          <div className="flex items-center shrink-0 -mr-2 -mt-2">
            <LanguageToggle />
            <button type="button" onClick={onClose} aria-label={t("uni.close")} className="w-11 h-11 flex items-center justify-center rounded-full" style={{ color: "var(--text-secondary)" }}>
              <Icon name="x" size={20} />
            </button>
          </div>
        </div>
        <div ref={body} className="flex-1 overflow-y-auto px-5 pt-1" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
          {failed ? <ErrorBox onRetry={retry}>{t("legal.loadFailed")}</ErrorBox>
            : blocks ? <LegalBlocks blocks={blocks} onLegalLink={setCurrent} />
            : <Loading>{t("status.connecting")}</Loading>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * A link to the privacy policy or the delete-account page: the real public address, opened in a
 * sheet on an ordinary tap so she keeps her place in the app.
 */
export function PolicyLink({ doc, initialLang, className = "", style, children }: { doc: PublicDocId; initialLang?: Lang; className?: string; style?: CSSProperties; children: ReactNode }) {
  const { lang } = useT();
  const policyLang = initialLang ?? (doc === "privacy" ? "th" : lang);
  const [open, setOpen] = useState(false);
  return (
    <>
      <a href={withBase(legalPath(doc, policyLang))} className={className} style={style}
        onClick={(e) => { if (plainClick(e)) { e.preventDefault(); setOpen(true); } }}>
        {children}
      </a>
      {open && <LegalSheet doc={doc} initialLang={policyLang} onClose={() => setOpen(false)} />}
    </>
  );
}
