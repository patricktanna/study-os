/**
 * The legal texts inside the app (the sheet, the privacy notice, the banner): the same .md files
 * the public pages are built from, read through the same parser (legalDoc.ts). Each file is its
 * own small chunk, loaded when first shown and kept by the offline worker like the app's code.
 */
import { appName } from "../brand.ts";
import { parseLegal, type Block, type LegalDocId, type LegalLang } from "./legalDoc.ts";
import { formatPolicyDate, POLICY_VERSION, UPCOMING_CHANGE } from "./policy.ts";

const files = import.meta.glob<string>("./*.md", { query: "?raw", import: "default" });

/** Is there such a text? ("changes" exists only around a policy change.) */
export function hasLegalDoc(doc: LegalDocId, lang: LegalLang): boolean {
  return `./${doc}.${lang}.md` in files;
}

/** A legal text, parsed; null when it does not exist. */
export async function legalBlocks(doc: LegalDocId, lang: LegalLang): Promise<Block[] | null> {
  const load = files[`./${doc}.${lang}.md`];
  if (!load) return null;
  // "What changes" speaks of the coming version until it takes effect, then of the version in force.
  const version = doc === "changes" ? UPCOMING_CHANGE?.version ?? POLICY_VERSION : POLICY_VERSION;
  return parseLegal(await load(), { app: appName(lang), version: formatPolicyDate(version, lang) });
}
