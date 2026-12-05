import { useState, useSyncExternalStore } from 'react';
import { useT } from '../i18n.tsx';
import { appUpdateState, reloadUpdatedApp, subscribeAppUpdates } from '../serviceWorkerUpdates.ts';

/** Lives outside the signed-in shell: an old login/onboarding page needs the same update path. */
export default function AppUpdatePrompt() {
  const { t } = useT();
  const state = useSyncExternalStore(subscribeAppUpdates, appUpdateState);
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (!state.available || dismissed === state.version) return null;
  return <aside data-app-update role="status" aria-live="polite" className="fixed inset-x-3 z-[60] mx-auto max-w-lg rounded-2xl border p-3 shadow-lg" style={{ top: 'calc(0.75rem + env(safe-area-inset-top))', backgroundColor: 'var(--bg-surface)', borderColor: 'var(--accent-text)', color: 'var(--text-primary)' }}>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="flex-1 min-w-40 text-sm font-semibold">{t('sw.available')}</p>
      <button type="button" disabled={state.busy} onClick={() => { void reloadUpdatedApp(); }} className="min-h-11 rounded-xl px-3 text-sm font-semibold disabled:opacity-60" style={{ backgroundColor: 'var(--accent)', color: '#fff' }}>{t(state.busy ? 'sw.loading' : 'sw.reload')}</button>
      <button type="button" disabled={state.busy} onClick={() => setDismissed(state.version)} className="min-h-11 px-2 text-sm disabled:opacity-60" style={{ color: 'var(--text-secondary)' }}>{t('sw.later')}</button>
    </div>
    {state.error && <p role="alert" className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>{t(state.error === 'unsaved' ? 'sw.finishEditing' : 'sw.retry')}</p>}
  </aside>;
}
