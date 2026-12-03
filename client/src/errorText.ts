/**
 * Words for errors made outside React (api.ts), in the language she chose. The words themselves are
 * i18n keys in i18n.tsx like every other text; LanguageProvider hands its translator over here.
 * Pure (no React): the server's tests import api.ts.
 */
let translate: ((key: string) => string) | null = null;

/** Called by LanguageProvider (i18n.tsx) whenever the language changes. */
export function setErrorText(fn: (key: string) => string): void {
  translate = fn;
}

/** The text for an i18n key, or the key itself before the app has started (never shown then). */
export function errorText(key: string): string {
  return translate ? translate(key) : key;
}
