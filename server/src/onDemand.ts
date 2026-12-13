/** Public course-list metadata only: never follow course-offering/media/login links. */
import type { DB } from './db.js';

const ORIGIN = 'https://ondemand.ru.ac.th';
const DAY = 24 * 60 * 60 * 1000;
const USER_AGENT = 'Termtrail/1.0 (public course-link index; hello@termtrail.com)';
const UUID = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
export type OnDemandCampus = 'central' | 'regional';
export interface OnDemandEntry {
  code: string; offeringId: string; term: string; campus: OnDemandCampus;
  briefing: boolean; lectureCount: number; label: string; title: string; url: string;
}
export interface OnDemandSnapshot {
  version: 1; attemptedAt: string; capturedAt: string;
  terms: Array<{ term: string; totalOfferings: number; pages: number; excludedOfferings?: number }>;
  entries: OnDemandEntry[];
}
export interface OnDemandIndexMeta {
  indexState: 'fresh' | 'stale' | 'unavailable';
  lastSuccessAt: string | null; lastAttemptAt: string | null; indexError: string | null;
  indexedTerms: string[]; currentTermVerified: boolean;
}
export interface OnDemandLookup extends OnDemandIndexMeta {
  code: string; campus: OnDemandCampus; currentTerm: string; previousTerm: string;
  retakeTerm?: string | null;
  status: 'current' | 'previous' | 'not_found' | 'unverified';
  links: OnDemandEntry[]; searchUrl: string;
}
export interface LookupOnDemandOptions {
  /** Original/source term for a pending retake course (e.g. '1/69' or 'S/69'); keeps previous-term links visible and prioritized. */
  retakeTerm?: string | null;
}
function validTerm(term: string): boolean { return /^[12S]\/\d{2}$/.test(term); }
export function previousOnDemandTerm(term: string): string {
  if (!validTerm(term)) throw new Error('Invalid academic term');
  const [part, year] = term.split('/');
  return part === 'S' ? `2/${year}` : part === '2' ? `1/${year}` : `S/${String(Number(year) - 1).padStart(2, '0')}`;
}
export function onDemandListUrl(term: string, page = 1): string {
  if (!validTerm(term) || !Number.isInteger(page) || page < 1) throw new Error('Invalid list query');
  const [part, year] = term.split('/');
  return `${ORIGIN}/courses/?year=${2500 + Number(year)}&term=${part.toLowerCase()}${page > 1 ? `&page=${page}` : ''}`;
}
function decode(text: string): string {
  return text.replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n: string) => {
    const point = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
  }).replace(/&(amp|quot|apos|lt|gt|nbsp);/g, (_, key: string) => ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' })[key]!);
}
function text(html: string): string { return decode(html.replace(/<wbr\b[^>]*>/gi, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim(); }
function selected(html: string, id: string): string | null {
  const select = html.match(new RegExp(`<select\\b[^>]*id="${id}"[^>]*>([\\s\\S]*?)<\\/select>`))?.[1];
  return select?.match(/<option\b(?=[^>]*\bselected\b)[^>]*value="([^"]+)"[^>]*>/)?.[1] ?? null;
}
interface ParsedPage { total: number; offerings: string[]; entries: OnDemandEntry[]; nextPage: number | null }
/** Strictly parse the observed public HTML contract; a layout change fails closed. */
export function parseOnDemandList(html: string, expectedTerm: string, page: number): ParsedPage {
  if (!validTerm(expectedTerm)) throw new Error('Invalid academic term');
  const [part, year] = expectedTerm.split('/');
  if (selected(html, 'filter-year') !== String(2500 + Number(year)) || selected(html, 'filter-term') !== part.toLowerCase()) throw new Error('List term differs from request');
  const count = html.match(/id="catalog-result-count"[^>]*>\s*แสดง\s+(\d+)\s+จาก\s+(\d+)\s+รายวิชา/);
  if (!count || !html.includes('id="catalog-content"')) throw new Error('Unrecognized public course list');
  const cards = [...html.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/g)].map(m => m[0]);
  const total = Number(count[2]);
  if (cards.length !== Number(count[1]) || total > 12000 || cards.length > 100 || cards.length > total || (total > 0 && !cards.length)) throw new Error('Invalid list count');
  const entries: OnDemandEntry[] = [], offerings: string[] = [];
  for (const card of cards) {
    const labelRaw = card.match(/<span\b[^>]*class="[^"]*\btext-gold\b[^"]*"[^>]*>([\s\S]*?)<\/span>/)?.[1];
    const heading = card.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/)?.[1];
    const offeringId = heading?.match(new RegExp(`href="/course-offerings/(${UUID})/"`))?.[1];
    const lessons = text(card).match(/\b(\d+)\s+lessons?\b/i);
    const sourceTerm = text(card).match(/เทอม\s+([12sS])\/(25\d{2})\b/);
    if (labelRaw == null || !heading || !offeringId || !lessons || !sourceTerm) throw new Error('Incomplete course-list card');
    if (`${sourceTerm[1].toUpperCase()}/${sourceTerm[2].slice(2)}` !== expectedTerm) throw new Error('Course term differs from list');
    if (offerings.includes(offeringId)) throw new Error('Duplicate offering on page');
    offerings.push(offeringId);
    const label = text(labelRaw), title = text(heading);
    const briefing = /^BRIEFING_/i.test(label);
    const beforeTitle = text(card.slice(0, card.indexOf('<h3')));
    const campus: OnDemandCampus | null = briefing || beforeTitle.includes('ส่วนภูมิภาค') ? 'regional' : (beforeTitle.includes('ส่วนกลาง') || beforeTitle.includes('คณะพยาบาลศาสตร์')) ? 'central' : null;
    // Overseas organizations may appear in the unfiltered list; do not mislabel them.
    if (!campus) {
      if (beforeTitle.includes('สาขาวิทยบริการฯ ต่างประเทศ')) continue;
      throw new Error('Unknown course organization');
    }
    const codes = [...new Set(label.toUpperCase().match(/(?<![A-Z0-9])[A-Z]{2,5}\d{4}(?!\d)/g) ?? [])];
    if (!codes.length) throw new Error('Unrecognized supported course label');
    for (const code of codes) entries.push({ code, offeringId, term: expectedTerm, campus, briefing, lectureCount: Number(lessons[1]), label, title, url: `${ORIGIN}/course-offerings/${offeringId}/` });
  }
  const nextLinks = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].filter(m => text(m[2]).includes('ถัดไป'));
  if (nextLinks.length > 1) throw new Error('Ambiguous list pagination');
  let nextPage: number | null = null;
  if (nextLinks.length) {
    const next = new URL(decode(nextLinks[0][1]), `${ORIGIN}/courses/`);
    if (next.origin !== ORIGIN || next.pathname !== '/courses/' || next.searchParams.get('year') !== String(2500 + Number(year)) || next.searchParams.get('term') !== part.toLowerCase() || [...next.searchParams.keys()].some(k => !['year', 'term', 'page'].includes(k))) throw new Error('Unexpected pagination URL');
    nextPage = Number(next.searchParams.get('page'));
    if (nextPage !== page + 1) throw new Error('Nonsequential list pagination');
  }
  return { total, offerings, entries, nextPage };
}
interface State { last_attempt_at: string | null; last_success_at: string | null; last_error: string | null; terms_json: string }
function state(db: DB): State { return db.prepare('SELECT * FROM on_demand_state WHERE id=1').get() as State; }
export function getOnDemandIndexMeta(db: DB, currentTerm: string, now = new Date()): OnDemandIndexMeta {
  const row = state(db);
  const indexedTerms = (JSON.parse(row.terms_json) as OnDemandSnapshot['terms']).map(t => t.term);
  return { indexState: !row.last_success_at ? 'unavailable' : row.last_error || now.getTime() - Date.parse(row.last_success_at) >= DAY ? 'stale' : 'fresh',
    lastSuccessAt: row.last_success_at, lastAttemptAt: row.last_attempt_at, indexError: row.last_error, indexedTerms, currentTermVerified: indexedTerms.includes(currentTerm) };
}
function validateSnapshot(snapshot: OnDemandSnapshot): void {
  if (snapshot.version !== 1 || !Number.isFinite(Date.parse(snapshot.attemptedAt)) || !Number.isFinite(Date.parse(snapshot.capturedAt)) || Date.parse(snapshot.capturedAt) < Date.parse(snapshot.attemptedAt) || snapshot.terms.length !== 2) throw new Error('Invalid On Demand snapshot');
  const terms = new Set(snapshot.terms.map(t => t.term));
  if (terms.size !== 2 || previousOnDemandTerm(snapshot.terms[0].term) !== snapshot.terms[1].term) throw new Error('Invalid snapshot term coverage');
  for (const t of snapshot.terms) if (!validTerm(t.term) || !Number.isInteger(t.totalOfferings) || t.totalOfferings < 0 || t.totalOfferings > 12000 || !Number.isInteger(t.pages) || t.pages < 1 || t.pages > 200) throw new Error('Invalid snapshot counts');
  const seen = new Set<string>();
  for (const e of snapshot.entries) {
    if (!/^[A-Z]{2,5}\d{4}$/.test(e.code) || !new RegExp(`^${UUID}$`).test(e.offeringId) || !terms.has(e.term) || !['central', 'regional'].includes(e.campus) || typeof e.briefing !== 'boolean' || !Number.isInteger(e.lectureCount) || e.lectureCount < 0 || e.lectureCount > 10000 || !e.label || !e.title || e.label.length > 500 || e.title.length > 2000 || e.url !== `${ORIGIN}/course-offerings/${e.offeringId}/`) throw new Error('Invalid snapshot entry');
    const key = `${e.term}:${e.offeringId}:${e.code}`;
    if (seen.has(key)) throw new Error('Duplicate snapshot entry');
    seen.add(key);
  }
  for (const t of snapshot.terms) {
    const excluded = t.excludedOfferings ?? 0;
    if (!Number.isInteger(excluded) || excluded < 0 || new Set(snapshot.entries.filter(e => e.term === t.term).map(e => e.offeringId)).size + excluded !== t.totalOfferings) throw new Error('Snapshot count mismatch');
  }
}
/** Install an already captured public snapshot, without any network calls. */
export function importOnDemandSnapshot(db: DB, snapshot: OnDemandSnapshot): void {
  validateSnapshot(snapshot);
  db.transaction(() => {
    const previous = state(db);
    if (previous.last_success_at && Date.parse(previous.last_success_at) > Date.parse(snapshot.capturedAt)) throw new Error('Cannot replace a newer index');
    db.prepare('DELETE FROM on_demand_entries').run();
    const insert = db.prepare('INSERT INTO on_demand_entries (code,offering_id,term_id,campus,briefing,lecture_count,label,title,url) VALUES (?,?,?,?,?,?,?,?,?)');
    for (const e of snapshot.entries) insert.run(e.code,e.offeringId,e.term,e.campus,Number(e.briefing),e.lectureCount,e.label,e.title,e.url);
    // Import must never move an already persisted request guard backwards.
    const attemptedAt = previous.last_attempt_at && Date.parse(previous.last_attempt_at) > Date.parse(snapshot.attemptedAt) ? previous.last_attempt_at : snapshot.attemptedAt;
    const newerAttemptError = previous.last_attempt_at && Date.parse(previous.last_attempt_at) > Date.parse(snapshot.capturedAt) ? previous.last_error : null;
    db.prepare('UPDATE on_demand_state SET last_attempt_at=?,last_success_at=?,last_error=?,terms_json=? WHERE id=1').run(attemptedAt,snapshot.capturedAt,newerAttemptError,JSON.stringify(snapshot.terms));
  }).immediate();
}
export function lookupOnDemand(db: DB, code: string, campus: OnDemandCampus, currentTerm: string, options?: LookupOnDemandOptions): OnDemandLookup {
  code = code.trim().toUpperCase();
  const previousTerm = previousOnDemandTerm(currentTerm);
  const requestedRetakeTerm = options?.retakeTerm && validTerm(options.retakeTerm) ? options.retakeTerm : null;
  const meta = getOnDemandIndexMeta(db, currentTerm);
  const termsToQuery = requestedRetakeTerm && requestedRetakeTerm !== currentTerm && requestedRetakeTerm !== previousTerm
    ? [currentTerm, previousTerm, requestedRetakeTerm]
    : [currentTerm, previousTerm];
  const placeholders = termsToQuery.map(() => '?').join(',');
  const rows = db.prepare(`SELECT code,offering_id AS offeringId,term_id AS term,campus,briefing,lecture_count AS lectureCount,label,title,url FROM on_demand_entries WHERE code=? AND term_id IN (${placeholders}) AND lecture_count>0`).all(code, ...termsToQuery) as Array<Omit<OnDemandEntry,'briefing'> & {briefing:number}>;
  const ownCurrent = rows.filter(r => r.term === currentTerm && r.campus === campus);
  const ownPrevious = rows.filter(r => r.term === previousTerm && r.campus === campus);
  const isRetake = requestedRetakeTerm != null && requestedRetakeTerm !== currentTerm;
  let links: typeof rows;
  let effectiveRetakeTerm: string | null = null;
  if (isRetake) {
    // Keep original/previous-term videos visible and prioritized alongside current-term links for pending retakes.
    effectiveRetakeTerm = rows.some(r => r.term === requestedRetakeTerm)
      ? requestedRetakeTerm
      : rows.some(r => r.term === previousTerm)
        ? previousTerm
        : null;
    links = [...rows];
  } else if (ownCurrent.length) {
    links = rows.filter(r => r.term === currentTerm);
  } else if (ownPrevious.length) {
    // Keep previous-term offerings for the student's own campus instead of letting current-term
    // offerings from the other campus hide them (e.g. regional 1/69 hidden behind central 2/69).
    const otherCurrent = rows.filter(r => r.term === currentTerm && r.campus !== campus);
    links = [...ownPrevious, ...otherCurrent];
  } else {
    links = rows.filter(r => r.term === currentTerm);
    if (!links.length) links = rows.filter(r => r.term === previousTerm);
  }
  const termRank = (term: string): number => {
    if (!isRetake) return 0;
    if (effectiveRetakeTerm && term === effectiveRetakeTerm) return 0;
    if (term === previousTerm) return 1;
    return 2;
  };
  links.sort((a,b) => Number(b.campus === campus)-Number(a.campus === campus) || termRank(a.term)-termRank(b.term) || (campus === 'regional' ? Number(b.briefing)-Number(a.briefing) : 0) || a.label.localeCompare(b.label) || a.offeringId.localeCompare(b.offeringId));
  const status = ownCurrent.length ? 'current' : ownPrevious.length ? 'previous' : links.length ? (links[0].term === currentTerm ? 'current' : 'previous') : meta.currentTermVerified && meta.indexedTerms.includes(previousTerm) ? 'not_found' : 'unverified';
  return { ...meta, code,campus,currentTerm,previousTerm,...(isRetake ? { retakeTerm: requestedRetakeTerm } : {}),status,links:links.map(e => ({...e,briefing:!!e.briefing})),searchUrl:`${ORIGIN}/courses/?q=${encodeURIComponent(code)}` };
}
export interface RefreshOnDemandOptions {
  fetch?: typeof globalThis.fetch; now?: () => Date; sleep?: (ms: number) => Promise<void>; currentTerm?: string;
}
function robotsAllow(body: string): boolean {
  let relevant = false, sawRule = false;
  const rules: Array<{path:string;allow:boolean}> = [];
  for (const raw of body.split('\n')) {
    const line = raw.replace(/#.*$/, '').trim();
    const match = line.match(/^(user-agent|allow|disallow)\s*:\s*(.*)$/i);
    if (!match) continue;
    const name = match[1].toLowerCase(), value = match[2].trim();
    if (name === 'user-agent') { if (sawRule) { relevant=false;sawRule=false; } relevant ||= value === '*' || /termtrail/i.test(value); }
    else { sawRule=true; if (relevant && value && '/courses/'.startsWith(value)) rules.push({path:value,allow:name==='allow'}); }
  }
  rules.sort((a,b) => b.path.length-a.path.length || Number(b.allow)-Number(a.allow));
  return !rules.length || rules[0].allow;
}
/** Claims the daily attempt BEFORE network I/O; failures and restarts cannot retry early. */
export async function refreshOnDemand(db: DB, options: RefreshOnDemandOptions = {}) {
  const now = options.now ?? (() => new Date()), fetcher = options.fetch ?? globalThis.fetch;
  const sleep = options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve,ms)));
  const currentTerm = options.currentTerm ?? (db.prepare("SELECT value FROM settings WHERE key='current_term_id'").get() as {value:string}|undefined)?.value;
  if (!currentTerm || !validTerm(currentTerm)) throw new Error('Current academic term unavailable');
  const attemptedAt = now().toISOString();
  const claimed = db.transaction(() => {
    const prior = state(db).last_attempt_at;
    if (prior && Date.parse(attemptedAt)-Date.parse(prior) < DAY) return false;
    db.prepare('UPDATE on_demand_state SET last_attempt_at=?,last_error=? WHERE id=1').run(attemptedAt,'refresh_incomplete');
    return true;
  }).immediate();
  if (!claimed) return {status:'skipped' as const,...getOnDemandIndexMeta(db,currentTerm,now())};
  const visited = new Set<string>();
  async function request(url: string): Promise<{status:number;body:string}> {
    const parsed = new URL(url);
    if (parsed.origin !== ORIGIN || !['/robots.txt','/courses/'].includes(parsed.pathname) || visited.has(url)) throw new Error('Unexpected or repeated public URL');
    if (visited.size) await sleep(1200);
    visited.add(url);
    const response = await fetcher(url,{headers:{'User-Agent':USER_AGENT,Accept:'text/html, text/plain;q=0.9'},redirect:'error',signal:AbortSignal.timeout(25000)});
    if (response.url && response.url !== url) throw new Error('Unexpected response URL');
    if (!response.ok && !(parsed.pathname === '/robots.txt' && response.status === 404)) throw new Error('Public listing request failed');
    if (parsed.pathname === '/courses/' && !response.headers.get('content-type')?.includes('text/html')) throw new Error('Expected public HTML');
    const limit = 3_000_000;
    if (!response.body) throw new Error('Missing public response body');
    if (Number(response.headers.get('content-length')) > limit) { await response.body.cancel(); throw new Error('Invalid public response size'); }
    const reader = response.body.getReader(), chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) { await reader.cancel(); throw new Error('Public list is too large'); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const body = Buffer.concat(chunks).toString('utf8');
    return {status:response.status,body};
  }
  try {
    const robots = await request(`${ORIGIN}/robots.txt`);
    if (robots.status !== 404 && !robotsAllow(robots.body)) throw new Error('Public listing is disallowed');
    const snapshot: OnDemandSnapshot = {version:1,attemptedAt,capturedAt:attemptedAt,terms:[],entries:[]};
    for (const term of [currentTerm,previousOnDemandTerm(currentTerm)]) {
      let page = 1, total: number | null = null;
      const offerings = new Set<string>();
      for (;;) {
        if (page > 200) throw new Error('Too many public listing pages');
        const response = await request(onDemandListUrl(term,page));
        const parsed = parseOnDemandList(response.body,term,page);
        if (total != null && total !== parsed.total) throw new Error('Public list changed during refresh');
        total=parsed.total;
        for (const id of parsed.offerings) { if (offerings.has(id)) throw new Error('Offering repeated between pages'); offerings.add(id); }
        snapshot.entries.push(...parsed.entries);
        if (!parsed.nextPage) {
          if (offerings.size !== total) throw new Error('Incomplete public term list');
          const supported = new Set(snapshot.entries.filter(e => e.term === term).map(e => e.offeringId)).size;
          snapshot.terms.push({term,totalOfferings:total,pages:page,excludedOfferings:total-supported}); break;
        }
        if (offerings.size >= total) throw new Error('Unexpected extra page');
        page=parsed.nextPage;
      }
    }
    snapshot.capturedAt=now().toISOString();
    importOnDemandSnapshot(db,snapshot);
    return {status:'refreshed' as const,...getOnDemandIndexMeta(db,currentTerm,now())};
  } catch {
    // Do not persist remote HTML or error strings (which can contain URLs/response data).
    db.prepare("UPDATE on_demand_state SET last_error='refresh_failed' WHERE id=1").run();
    return {status:'failed' as const,...getOnDemandIndexMeta(db,currentTerm,now())};
  }
}
/** Hourly local check; the persisted daily guard is authoritative across processes/restarts. */
export function startOnDemandScheduler(db: DB): () => void {
  let stopped=false, running=false;
  const tick = async () => { if(stopped || running) return; running=true; try { await refreshOnDemand(db); } catch { /* setup/closed DB: retry only on the next tick */ } finally {running=false;} };
  const timer=setInterval(() => {void tick();},60*60*1000); timer.unref();
  void tick();
  return () => {stopped=true;clearInterval(timer);};
}
