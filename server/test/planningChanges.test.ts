import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

type Change = { source: string; external: boolean };
type Planning = {
  subscribePlanningChanges: (refresh: (change: Change) => void) => () => void;
  planningMutationSource: (url: string, method: string) => string | null;
};
let planning: Planning;
let api: { putJSON: <T>(url: string, body: unknown) => Promise<T>; postJSON: <T>(url: string, body: unknown) => Promise<T>; getJSON: <T>(url: string) => Promise<T> };
let offline: { setOfflineOwner: (account: string | null) => Promise<void> };
let changes: Change[], reminderChanges: number, stop: () => void;
class Channel {
  static instances: Channel[] = [];
  static fail = false;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  messages: unknown[] = [];
  constructor(readonly name: string) { Channel.instances.push(this); }
  postMessage(data: unknown) { if (Channel.fail) throw new Error('Messaging unavailable'); this.messages.push(data); }
  receive(data: unknown) { this.onmessage?.({ data }); }
}
const response = (status: number, body: unknown = { ok: true }) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'X-Account': 'student-a' } });
beforeEach(async () => {
  vi.resetModules(); Channel.instances = []; Channel.fail = false; changes = []; reminderChanges = 0;
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) });
  const window = Object.assign(new EventTarget(), { BroadcastChannel: Channel, location: { replace: vi.fn(), reload: vi.fn() } });
  window.addEventListener('studyos:reminders-changed', () => reminderChanges++);
  vi.stubGlobal('window', window);
  offline = await import(new URL('../../client/src/offlineCopy.ts', import.meta.url).href) as typeof offline;
  planning = await import(new URL('../../client/src/planningChanges.ts', import.meta.url).href) as Planning;
  api = await import(new URL('../../client/src/api.ts', import.meta.url).href) as typeof api;
  await offline.setOfflineOwner('student-a');
  stop = planning.subscribePlanningChanges(change => changes.push(change));
});
afterEach(() => { stop?.(); vi.unstubAllGlobals(); });

describe('confirmed planning saves refresh consumers without disclosing course data', () => {
  it('announces a successful term-limit save once and broadcasts only account/source invalidation', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response(200, { ok: true, goal: { termLimits: { '1/70': 12 } }, privateCourse: 'DO-NOT-BROADCAST' })));
    const result = await api.putJSON<any>('/api/trail/term-limits', { termLimits: { '1/70': 12 } });
    expect(result.ok).toBe(true);
    expect(changes).toEqual([{ source: '/api/trail/term-limits', external: false }]);
    expect(reminderChanges).toBe(0); // A preference never pretends that actual registration changed.
    expect(Channel.instances[0].messages).toEqual([{ account: 'student-a', source: '/api/trail/term-limits' }]);
  });
  it('does not announce an unsuccessful save, reads, or unrelated mutations', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response(409, { code: 'CURRENT_TERM_LOAD_TOO_LOW' })));
    await expect(api.putJSON('/api/trail/term-limits', { termLimits: { '2/69': 9 } })).rejects.toMatchObject({ code: 'CURRENT_TERM_LOAD_TOO_LOW' });
    vi.stubGlobal('fetch', vi.fn(async () => response(200)));
    await api.getJSON('/api/trail'); await api.putJSON('/api/reminders/1', { title: 'Private reminder' });
    expect(changes).toEqual([]); expect(Channel.instances[0].messages).toEqual([]);
  });
  it('refreshes planning and calendar consumers after actual result and registration changes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response(200)));
    await api.postJSON('/api/enrollments', { course_code: 'RAM1101', status: 'PASSED', grade: 'A' });
    await api.putJSON('/api/term-courses', { codes: ['RAM1111'] });
    expect(changes.map(change => change.source)).toEqual(['/api/enrollments', '/api/term-courses']);
    expect(reminderChanges).toBe(2);
    expect(Channel.instances[0].messages).toEqual([{ account: 'student-a', source: '/api/enrollments' }, { account: 'student-a', source: '/api/term-courses' }]);
  });
  it('accepts external invalidations only for this page’s signed-in account and known planning paths', async () => {
    const channel = Channel.instances[0];
    channel.receive({ account: 'student-b', source: '/api/trail/goal' });
    channel.receive({ account: 'student-a', source: '/api/notes' });
    channel.receive(null);
    expect(changes).toEqual([]);
    channel.receive({ account: 'student-a', source: '/api/trail/goal' });
    expect(changes).toEqual([{ source: '/api/trail/goal', external: true }]);
    await offline.setOfflineOwner('student-b');
    channel.receive({ account: 'student-a', source: '/api/term-courses' });
    expect(changes).toHaveLength(1);
    channel.receive({ account: 'student-b', source: '/api/term-courses' });
    expect(changes.at(-1)).toEqual({ source: '/api/term-courses', external: true });
    stop(); channel.receive({ account: 'student-b', source: '/api/trail/goal' });
    expect(changes).toHaveLength(2);
  });
  it('does not turn a confirmed save into a failure when cross-tab messaging fails', async () => {
    Channel.fail = true; vi.stubGlobal('fetch', vi.fn(async () => response(200)));
    await expect(api.putJSON('/api/trail/term-limits', { termLimits: {} })).resolves.toEqual({ ok: true });
    expect(changes).toHaveLength(1);
  });
});
