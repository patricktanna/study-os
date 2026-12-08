/** Updates the app's files without automatically replacing a page that holds someone's work. */
import { unsavedReason } from './unsaved.ts';

export type AppUpdateState = { available: boolean; version: string | null; busy: boolean; error: 'unsaved' | 'retry' | null };
let state: AppUpdateState = { available: false, version: null, busy: false, error: null };
const listeners = new Set<() => void>();
export const appUpdateState = () => state;
export function subscribeAppUpdates(listener: () => void): () => void { listeners.add(listener); return () => listeners.delete(listener); }
function publish(change: Partial<AppUpdateState>) { state = { ...state, ...change }; listeners.forEach(listener => listener()); }
let applyUpdate: (() => Promise<void>) | null = null;
export async function reloadUpdatedApp(): Promise<void> { await applyUpdate?.(); }

const VERSION_RE = /^[a-f0-9]{20}$/;

/** Conservative guard for editors which have their own close warning rather than setUnsaved. */
export function updateWouldInterruptWork(): boolean {
  if (unsavedReason()) return true;
  return [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], textarea, [contenteditable="true"], [aria-busy="true"], [data-update-editor]')]
    .some(element => !element.closest('[data-app-update]') && element.getClientRects().length > 0);
}

/** One instance per page; no account data, drafts, browser storage or caches are changed here. */
export function startAppUpdates(version: string, base = '/'): () => void {
  const root = base.endsWith('/') ? base : `${base}/`;
  const workers = navigator.serviceWorker;
  let stopped = false, previousController = workers?.controller ?? null;
  let registration: ServiceWorkerRegistration | undefined;
  let pending: Promise<boolean> | null = null, lastChecked = -Infinity;
  let workerChanged = false;
  const workerListeners = new Map<ServiceWorker, () => void>();
  const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  const announce = (next: string) => {
    if (!stopped && next !== version) publish({ available: true, version: next });
  };
  const clearAvailable = () => {
    if (!stopped && state.available) publish({ available: false, version: null, error: null });
  };

  async function readInstalledIndexVersion(): Promise<string | null> {
    try {
      const response = await fetch(`${root}index.html`, { cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.timeout(5_000) });
      const html = response.ok ? await response.text() : '';
      return /<meta\s+name="app-version"\s+content="([a-f0-9]{20})"\s*\/?\s*>/.exec(html)?.[1] ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Only prompt after confirming the incoming worker actually serves a newer version than this
   * page. A user who freshly loaded the latest release can still witness an older SW swapping to
   * the matching new SW; prompting them would show a broken/redundant reload banner.
   */
  async function verifyWorkerUpdate(): Promise<void> {
    if (stopped) return;
    const checkedOnline = await check(true, false);
    if (stopped || checkedOnline) return;
    const installed = await readInstalledIndexVersion();
    if (installed && installed !== version) announce(installed);
    else if (installed === version) clearAvailable();
  }

  const watchWorker = (worker: ServiceWorker | null) => {
    if (!worker || workerListeners.has(worker)) return;
    const changed = () => {
      if (worker.state === 'activated' && previousController && worker !== previousController) {
        workerChanged = true;
        void verifyWorkerUpdate();
      }
    };
    worker.addEventListener('statechange', changed); workerListeners.set(worker, changed);
  };
  const updateFound = () => watchWorker(registration?.installing ?? null);
  const controllerChanged = () => {
    const next = workers?.controller ?? null;
    if (previousController && next && next !== previousController) {
      workerChanged = true;
      void verifyWorkerUpdate();
    }
    previousController = next;
  };
  workers?.addEventListener('controllerchange', controllerChanged);
  const registered = workers?.register(`${root}sw.js`, { scope: root, updateViaCache: 'none' }).then(reg => {
    registration = reg;
    if (stopped) return;
    reg.addEventListener('updatefound', updateFound);
    watchWorker(reg.installing);
    if (reg.waiting) void verifyWorkerUpdate();
  }).catch(() => { /* WKWebView/private mode may not allow a worker; the version check still works. */ }) ?? Promise.resolve();

  async function check(force = false, refreshWorker = true): Promise<boolean> {
    if (stopped || (!force && document.visibilityState === 'hidden') || navigator.onLine === false) return false;
    if (pending) return pending;
    if (!force && Date.now() - lastChecked < 60_000) return false;
    lastChecked = Date.now();
    pending = (async () => {
      let verifiedOnline = false;
      try {
        // A small public build marker, intentionally outside the worker's precache/runtime routes.
        const response = await fetch(`${root}app-version.json`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10_000) });
        if (response.ok) {
          const next = await response.json() as { version?: unknown };
          if (typeof next.version === 'string' && VERSION_RE.test(next.version)) {
            verifiedOnline = true;
            if (next.version !== version) announce(next.version);
            else clearAvailable();
          }
        }
      } catch { /* An offline check never replaces the page or discards a previously found update. */ }
      if (refreshWorker) {
        await registered;
        try { await registration?.update(); } catch { /* A failed install leaves the previous worker usable. */ }
      }
      return verifiedOnline;
    })().finally(() => { pending = null; });
    return pending;
  }

  async function reload(): Promise<void> {
    if (stopped || !state.available || state.busy) return;
    if (updateWouldInterruptWork()) { publish({ error: 'unsaved' }); return; }
    publish({ busy: true, error: null });
    try {
      // AuthGate must contact the server after reload: do not replace a usable offline session.
      if (!await check(true)) { publish({ error: 'retry' }); return; }
      // If the server now reports our current version, no reload is needed.
      if (!state.available) return;
      // Compatible with a waiting worker from any older installation. Only this button requests it.
      registration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
      let ready = false;
      const deadline = Date.now() + 15_000;
      do {
        // Read through the active worker. A server version marker alone cannot prove the cached
        // app has updated; reloading before activation would show the same old page again.
        const installed = await readInstalledIndexVersion();
        const expected = state.version && VERSION_RE.test(state.version) ? state.version : null;
        if (installed && installed !== version && (!expected || installed === expected)) { ready = true; break; }
        if (!registration?.installing && !registration?.waiting && !workerChanged) break;
        await pause(250);
      } while (!stopped && Date.now() < deadline);
      if (!ready) { publish({ error: 'retry' }); return; }
      // An editor can open while the files download. Never reload past that new work.
      if (updateWouldInterruptWork()) { publish({ error: 'unsaved' }); return; }
      if (!stopped) window.location.reload();
    } catch { if (!stopped) publish({ error: 'retry' }); }
    finally { if (!stopped) publish({ busy: false }); }
  }
  applyUpdate = reload;
  const resume = () => { void check(); };
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('online', resume);
  window.addEventListener('focus', resume);
  window.addEventListener('pageshow', resume);
  const timer = window.setInterval(resume, 15 * 60_000);
  void check();
  return () => {
    stopped = true; window.clearInterval(timer);
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('online', resume); window.removeEventListener('focus', resume); window.removeEventListener('pageshow', resume);
    workers?.removeEventListener('controllerchange', controllerChanged);
    registration?.removeEventListener('updatefound', updateFound);
    workerListeners.forEach((listener, worker) => worker.removeEventListener('statechange', listener));
    if (applyUpdate === reload) applyUpdate = null;
  };
}
