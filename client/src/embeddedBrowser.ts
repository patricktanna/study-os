/** Messaging-app webviews may reject Google OAuth. Never spoof a user agent. */
export function isEmbeddedBrowser(userAgent: string): boolean {
  return /\bLine\//i.test(userAgent) || /TikTok|musical_ly|BytedanceWebview|\btrill\//i.test(userAgent);
}
export function needsExternalBrowser(userAgent: string, search: string, native = false): boolean {
  if (native) return false; // Capacitor already uses the system authentication flow.
  return isEmbeddedBrowser(userAgent)
    || new URLSearchParams(search).get('openExternalBrowser') === '1';
}
/** Do not carry OAuth state, codes or other query parameters into a copied link. */
export function externalSignInUrl(origin: string, basePath: string): string {
  return new URL(`${basePath.replace(/\/$/, '')}/`, origin).href;
}
