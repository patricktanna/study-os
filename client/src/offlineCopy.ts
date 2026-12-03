/**
 * The offline copy (owner 2026-12-02, decision 4(a)): her last Today and flashcards due, which the
 * service worker keeps in the "studyos-api" cache (vite.config.ts runtimeCaching) and shows when the
 * network fails or takes more than 5 seconds. The cache is kept by address only, so on a shared
 * device every account would read the same copy. This file makes sure it is only ever hers:
 *
 * - it is deleted at sign-out, at Reset and Delete account (deviceData.ts), when a 401 says she is
 *   no longer signed in, and BEFORE any screen loads when someone other than the device's last
 *   account signs in (App.tsx calls `setOfflineOwner` with every answer to "who is signed in");
 * - every signed-in answer from the server says whose it is (the X-Account header,
 *   server/src/accountHeader.ts), and api.ts refuses an answer that belongs to another account, so
 *   even a copy that was somehow left behind is never shown;
 * - and from which generation of her data (X-Account-Data, raised by Reset account): a Reset on
 *   another of her devices deletes this device's copies at its next sign-in check, and api.ts never
 *   shows a copy from before a Reset.
 *
 * Every cache except the app's own files (Workbox's precache: the same for everyone) is deleted, so
 * a cache added later is covered too. A stuck Cache Storage never blocks the app: each clean-up
 * gives up after 2 seconds, and the header check still stands.
 *
 * Nothing here runs on import: vite.config.ts and the server's tests import this file.
 */
/** The service worker's copy of Today and the flashcards due (vite.config.ts uses this name). */
export const RUNTIME_CACHE = "studyos-api";
/** Files shared into the app, waiting to be used (public/share-sw.js has the same name). */
export const SHARE_CACHE = "studyos-share";
/** Which account the copies on this device belong to (an account id, like studyos.busyOwner). */
export const OWNER_KEY = "studyos.offlineOwner";
/** The response header that says whose answer it is (server/src/accountHeader.ts). */
export const ACCOUNT_HEADER = "X-Account";
/** The request header that says which account this page is signed in as (server/src/accountHeader.ts). */
export const EXPECT_HEADER = "X-Expect-Account";
/**
 * The response header with the generation of her data (users.data_epoch, raised by Reset account;
 * server/src/accountHeader.ts). The device's owner is kept as "<account>:<generation>", so a Reset
 * made on ANOTHER of her devices also deletes this device's copies, and a copy from before it is
 * never shown.
 */
export const DATA_HEADER = "X-Account-Data";
/** The app's own files, precached by Workbox: nobody's data. */
const PRECACHE = /^workbox-precache/;
/** Older versions saved a practice mock's answers here and never read them (screens/Mock.tsx no longer does). */
const OLD_MOCK_COPY = "studyos_mock_session";
const GIVE_UP_MS = 2000;

/** The account this page is signed in as, once known, and the generation of her data. */
let account: string | null = null;
let generation: number | null = null;

/** Delete every cache but the app's own files and those `keep` spares. Never throws; gives up after 2 s. */
async function drop(keep: (name: string) => boolean): Promise<void> {
  try { localStorage.removeItem(OLD_MOCK_COPY); } catch { /* storage blocked: nothing kept there */ }
  const store = (globalThis as { caches?: CacheStorage }).caches;
  if (!store) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = (async () => {
    const names = await store.keys();
    await Promise.allSettled(names.filter((name) => !PRECACHE.test(name) && !keep(name)).map((name) => store.delete(name)));
  })().catch(() => undefined);
  try {
    await Promise.race([work, new Promise<void>((resolve) => { timer = setTimeout(resolve, GIVE_UP_MS); })]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Who is signed in on this page now (null: nobody). Call it before her screens load. When it is not
 * the device's last account (or nobody, or the device cannot say), the copies are deleted first.
 * Files shared into the app are kept: a share made before signing in is waiting for that sign-in.
 */
export async function setOfflineOwner(userId: string | null, dataEpoch = 0): Promise<void> {
  account = userId;
  generation = userId ? dataEpoch : null;
  const ownerNow = userId ? `${userId}:${dataEpoch}` : null;
  try { localStorage.removeItem(OLD_MOCK_COPY); } catch { /* storage blocked: nothing kept there */ }
  let owner: string | null = null;
  let known = true;
  try { owner = localStorage.getItem(OWNER_KEY); } catch { known = false; }
  if (!ownerNow || !known || owner !== ownerNow) await drop((name) => name === SHARE_CACHE);
  try {
    if (ownerNow) localStorage.setItem(OWNER_KEY, ownerNow);
    else localStorage.removeItem(OWNER_KEY);
  } catch { /* storage blocked: the next sign-in deletes again */ }
}

/** Her copies go (a Reset since they were made), but she stays signed in on this page. */
export async function dropOfflineCopy(): Promise<void> {
  try { localStorage.removeItem(OWNER_KEY); } catch { /* storage blocked */ }
  await drop((name) => name === SHARE_CACHE);
}

/** Sign-out, Reset, Delete, and a 401: delete every copy, the shared files waiting included. */
export async function forgetOfflineCopy(): Promise<void> {
  account = null;
  generation = null;
  try { localStorage.removeItem(OWNER_KEY); } catch { /* storage blocked */ }
  await drop(() => false);
}

/** The account this page is signed in as, once known (api.ts sends it with each request). */
export function signedInAccount(): string | null {
  return account;
}

/** True when an answer says it belongs to an account other than the one this page is signed in as. */
export function isAnotherAccounts(owner: string | null): boolean {
  return owner !== null && account !== null && owner !== account;
}

/**
 * Her answer, from which generation of her data? "older": made before a Reset (an offline copy the
 * service worker kept): never shown. "newer": her data was reset (on another device) since this page
 * loaded: the page starts again. "same" otherwise, and whenever it cannot tell.
 */
export function dataGeneration(owner: string | null, header: string | null): "same" | "older" | "newer" {
  if (owner === null || owner !== account || generation === null || header === null) return "same";
  const n = Number(header);
  if (!Number.isInteger(n)) return "same";
  return n < generation ? "older" : n > generation ? "newer" : "same";
}
