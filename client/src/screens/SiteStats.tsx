import StatsDateRange from "../components/StatsDateRange.tsx";
import { useEffect, useState } from 'react';
import { withBase } from '../base.ts';
import { ThemeProvider, ThemeToggle } from '../components/ui.tsx';
import Logo from '../components/Logo.tsx';
import './SiteStats.css';

type Metrics = { visitors: number | null; requests: number; errors: number; clientErrors: number; errorRate: number | null; latencyMs: number | null; aiCalls: number; inputTokens: number; outputTokens: number; costLow: number; costHigh: number; unpricedCalls: number };
type ErrorHotspot = { method: string; route: string; statusCode: number; errorCode: string; feature: string; major: string; course: string; occurrences: number; visitors: number; lastSeenAt: string };
type MissingDataGap = { gapKind: string; route: string; feature: string; major: string; course: string; occurrences: number; visitors: number; lastSeenAt: string };
type SearchMiss = { surface: string; query: string; major: string; occurrences: number; visitors: number; lastSeenAt: string };
type ClientCrash = { kind: string; screen: string; errorName: string; location: string; platform: string; major: string; occurrences: number; visitors: number; lastSeenAt: string };
type Report = {
  start: string; end: string; cadence: string; collectionEnabled: boolean; collectionStarted: string | null;
  total: Metrics; series: (Metrics & { period: string })[]; breakdowns: Record<string, (Metrics & { name: string })[]>;
  errorHotspots?: ErrorHotspot[]; clientCrashes?: ClientCrash[]; missingData?: MissingDataGap[]; searchMisses?: SearchMiss[];
  options: Record<string, string[]>; labels: Record<string, Record<string, string>>;
  accountsLastSignedIn: number; generatedAt: string; pricing: { url: string; checked: string };
};

const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const number = (n: number | null) => n === null ? 'Not collected' : n.toLocaleString('en-US', { maximumFractionDigits: 0 });
const percent = (n: number | null) => n === null ? '—' : (n * 100).toFixed(2) + '%';
const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const bkkTime = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

const metricOptions = [['visitors', 'Signed-in visitors (estimated)'], ['requests', 'Requests'], ['aiCalls', 'AI calls'], ['inputTokens', 'Input tokens'], ['outputTokens', 'Output tokens'], ['costHigh', 'Estimated cost ceiling (USD)'], ['errorRate', 'Server error rate']] as const;
type ChartKey = typeof metricOptions[number][0];

const GAP_LABELS: Record<string, string> = {
  missing_lecture_recordings: 'Missing lecture recordings',
  missing_lecture_summary: 'Missing lecture summary',
  missing_ondemand_video: 'Missing RU On-Demand video',
  missing_study_notes: 'Missing official study notes',
  missing_retake_offering: 'Missing retake exam schedule',
  missing_exam_schedule: 'Missing regular exam schedule',
  missing_term_offerings: 'Empty term course catalogue',
  missing_curriculum: 'Unverified / missing curriculum',
  missing_lecture_quizzes: 'Missing lecture quizzes',
  missing_course_mock: 'Missing course mock exam',
  missing_course_lookup: 'Course lookup returned 404',
};

const SURFACE_LABELS: Record<string, string> = {
  term_courses: 'This term courses',
  passed_courses: 'Passed courses',
  study_notes: 'Official study notes',
};

const CRASH_KIND_LABELS: Record<string, string> = {
  react_boundary: 'UI crash (React)',
  window_error: 'Uncaught JS error',
  unhandled_rejection: 'Unhandled promise rejection',
};

const PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS app',
  android: 'Android app',
  web: 'Web browser',
};

export default function SiteStats() { return <ThemeProvider><Dashboard /></ThemeProvider>; }

function Dashboard() {
  const [start, setStart] = useState(today), [end, setEnd] = useState(today), [cadence, setCadence] = useState('hourly');
  const [major, setMajor] = useState(''), [course, setCourse] = useState(''), [feature, setFeature] = useState('');
  const [data, setData] = useState<Report | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(true), [status, setStatus] = useState(0), [refresh, setRefresh] = useState(0);
  const [breakdown, setBreakdown] = useState<string | null>(null), [chart, setChart] = useState<ChartKey | null>(null), [active, setActive] = useState<number | null>(null);
  const [errFilter, setErrFilter] = useState<'all' | '5xx' | '4xx'>('all');
  const [crashPlatform, setCrashPlatform] = useState('');
  const [gapFilter, setGapFilter] = useState('');
  const [surfaceFilter, setSurfaceFilter] = useState('');

  useEffect(() => {
    const control = new AbortController(); setLoading(true); setError(''); setData(null); setActive(null);
    const query = new URLSearchParams({ start, end, cadence, ...(major ? { major } : {}), ...(course ? { course } : {}), ...(feature ? { feature } : {}) });
    fetch(withBase('/api/owner-stats?' + query), { credentials: 'same-origin', cache: 'no-store', signal: control.signal })
      .then(async (r) => { setStatus(r.status); const result = await r.json(); if (!r.ok) throw new Error(result.error || 'Could not load statistics'); setData(result); })
      .catch((e) => { if (e.name !== 'AbortError') setError(e.message); })
      .finally(() => { if (!control.signal.aborted) setLoading(false); });
    return () => control.abort();
  }, [start, end, cadence, major, course, feature, refresh]);

  function preset(days: number) { setEnd(today()); setStart(new Date(Date.parse(today() + 'T12:00:00Z') - (days - 1) * 86400000).toISOString().slice(0, 10)); }
  const total = data?.total;
  const activeChart: ChartKey = chart ?? (data?.collectionStarted ? 'visitors' : 'aiCalls');
  const activeBreakdown = breakdown ?? (data?.collectionStarted ? 'major' : 'feature');
  const chartRows = data?.series ?? []; const values = chartRows.map((r) => r[activeChart]); const ceiling = Math.max(...values.map((x) => x ?? 0), 1);
  const valueLabel = (value: number | null) => activeChart === 'errorRate' ? percent(value) : activeChart === 'costHigh' ? value === null ? '—' : usd(value) : number(value);
  const chartAvailable = activeChart === 'visitors' ? !!data?.collectionStarted : activeChart === 'errorRate' ? !!total?.requests : true;

  const filteredErrors = (data?.errorHotspots ?? []).filter((e) => errFilter === 'all' ? true : errFilter === '5xx' ? e.statusCode >= 500 : e.statusCode < 500);
  const filteredCrashes = (data?.clientCrashes ?? []).filter((c) => !crashPlatform || c.platform === crashPlatform);
  const filteredGaps = (data?.missingData ?? []).filter((g) => !gapFilter || g.gapKind === gapFilter);
  const filteredSearches = (data?.searchMisses ?? []).filter((s) => !surfaceFilter || s.surface === surfaceFilter);
  const labelFor = (dim: 'major' | 'course', val: string) => data?.labels[dim]?.[val] ?? val;

  return <main className="site-stats">
    <header className="stats-header"><div><a href={withBase('/')} className="stats-brand"><Logo /> <span>Termtrail</span></a><p className="stats-eyebrow">OWNER DASHBOARD · BANGKOK TIME</p><h1>Site performance</h1><p>Traffic, AI usage, missing course data and sitewide bug triage in one place.</p></div><ThemeToggle /></header>
    <section className="stats-panel stats-filters" aria-label="Date range and filters">
      <div className="stats-range"><label>From<input aria-label="Start date" type="date" value={start} max={end} onChange={(e) => setStart(e.target.value)} /></label><span aria-hidden="true">→</span><label>Through<input aria-label="End date" type="date" value={end} min={start} max={today()} onChange={(e) => setEnd(e.target.value)} /></label><label>Time interval<select value={cadence} onChange={(e) => setCadence(e.target.value)}><option value="hourly">Hourly</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label><button onClick={() => setRefresh((n) => n + 1)} disabled={loading}>Refresh</button></div>
      <StatsDateRange start={start} end={end} today={today()} onStart={setStart} onEnd={setEnd} />
      <div className="stats-presets">{[1, 7, 30, 90].map((d) => <button key={d} onClick={() => preset(d)}>{d === 1 ? 'Today' : `Last ${d} days`}</button>)}<span>Inclusive dates · up to 90 days · weeks start Monday</span></div>
      <div className="stats-dimensions">{[['Major', major, setMajor, 'major'], ['Course', course, setCourse, 'course'], ['App feature', feature, setFeature, 'feature']].map(([label, value, setter, key]) => <label key={String(key)}>{String(label)}<select value={String(value)} onChange={(e) => (setter as (v: string) => void)(e.target.value)}><option value="">All</option>{[...new Set([...(data?.options[String(key)] ?? []), ...(value ? [String(value)] : [])])].map((v) => <option key={v} value={v}>{data?.labels[String(key)]?.[v] ?? v}</option>)}</select></label>)}<button onClick={() => { setMajor(''); setCourse(''); setFeature(''); }}>Clear filters</button></div>
    </section>
    {error && <section className="stats-panel" role="alert"><h2>{status === 401 ? 'Sign in required' : status === 403 ? 'Owner access only' : 'Could not load statistics'}</h2><p>{error}</p>{status === 401 && <p><a href={withBase('/')}>Sign in to Termtrail</a>, then return to /stats.</p>}</section>}
    {loading && <p role="status">Loading statistics…</p>}
    {data && total && <>
      {!data.collectionEnabled && <aside className="stats-notice">New visitor, crash, error-hotspot, missing-course and zero-result search tracking is off pending review and activation of the updated privacy disclosures. Historical AI usage is available; missing tracking history is not zero traffic.</aside>}
      <div className="stats-cards">{[
        ['Signed-in visitors', number(total.visitors), total.visitors === null ? `${number(data.accountsLastSignedIn)} accounts last signed in during this range (non-historical snapshot)` : 'Estimated distinct accounts; anonymous visitors unmeasured'],
        ['In-app DeepSeek calls', number(total.aiCalls), `${number(total.inputTokens)} input · ${number(total.outputTokens)} output tokens`],
        ['Estimated API cost', `${usd(total.costLow)} – ${usd(total.costHigh)}`, 'Current-rate range, not a billed invoice'],
        ['Server error rate', percent(total.errorRate), `${number(total.errors)} HTTP 5xx / ${number(total.requests)} measured requests`],
      ].map(([label, value, note]) => <section className="stats-panel" key={label}><p className="stats-eyebrow">{label}</p><strong className="stats-value">{value}</strong><p>{note}</p></section>)}</div>

      <section className="stats-panel"><div className="stats-section-head"><h2>Over time</h2><label>Metric<select value={activeChart} onChange={(e) => { setChart(e.target.value as ChartKey); setActive(null); }}>{metricOptions.map(([k, v]) => <option value={k} key={k}>{v}</option>)}</select></label></div>
        {!chartAvailable ? <p>No measured data for this metric yet.</p> : <><div className="stats-chart" role="img" aria-label={`${metricOptions.find((x) => x[0] === activeChart)?.[1]} by ${cadence} interval`}>
          <div className="stats-axis"><span>{valueLabel(ceiling)}</span><span>0</span></div><svg viewBox="0 0 1000 200" preserveAspectRatio="none"><line x1="0" x2="1000" y1="195" y2="195" stroke="currentColor" opacity=".2" />{chartRows.map((r, i) => { const v = r[activeChart]; return <rect key={r.period} x={i * 1000 / chartRows.length} y={195 - (v ?? 0) / ceiling * 180} width={Math.max(.3, 1000 / chartRows.length - 1)} height={Math.max(v === null ? 0 : 1, (v ?? 0) / ceiling * 180)} rx="1" fill="var(--accent)" opacity={active === null || active === i ? .9 : .35} onMouseEnter={() => setActive(i)} onClick={() => setActive(i)}><title>{r.period}: {valueLabel(v)}</title></rect>; })}</svg>
        </div><div className="stats-chart-labels"><span>{chartRows[0]?.period}</span><span>{chartRows.at(-1)?.period}</span></div><p className="stats-chart-detail" aria-live="polite">{active !== null && chartRows[active] ? `${chartRows[active].period}: ${valueLabel(chartRows[active][activeChart])}` : 'Hover or tap a bar for its value. Exact values are in the table below.'}</p></>}
        <details><summary>View exact time-series values</summary><MetricTable rows={chartRows.map((r) => ({ ...r, name: r.period }))} label="Period (Bangkok)" /></details>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>Zero-result course searches</h2>
            <p>What students typed into a course picker and got 0 matches for — ranked by affected accounts to spot missing courses early.</p>
          </div>
          <label>Search box<select value={surfaceFilter} onChange={(e) => setSurfaceFilter(e.target.value)}><option value="">All course pickers</option>{Object.entries(SURFACE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <div className="stats-table-wrap">
          <table>
            <thead><tr><th scope="col">Searched term</th><th scope="col">Search box</th><th scope="col">Major</th><th scope="col">Affected (est.)</th><th scope="col">Searches</th><th scope="col">Last seen (Bangkok)</th></tr></thead>
            <tbody>
              {filteredSearches.length ? filteredSearches.map((s) => (
                <tr key={`${s.surface}:${s.query}:${s.major}`}>
                  <th scope="row"><code>{s.query}</code></th>
                  <td>{SURFACE_LABELS[s.surface] ?? s.surface}</td>
                  <td>{labelFor('major', s.major)}</td>
                  <td>{number(s.visitors)}</td>
                  <td>{number(s.occurrences)}</td>
                  <td>{bkkTime(s.lastSeenAt)}</td>
                </tr>
              )) : <tr><td colSpan={6}>{data.collectionEnabled ? 'No zero-result course searches in this range.' : 'Collection is off pending updated privacy disclosures.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>Missing course &amp; content data (prioritization)</h2>
            <p>Requests where students got empty or missing course summaries, recordings, quizzes, mocks, schedules or curricula — ranked by affected accounts.</p>
          </div>
          <label>Gap type<select value={gapFilter} onChange={(e) => setGapFilter(e.target.value)}><option value="">All gap types</option>{Object.entries(GAP_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <div className="stats-table-wrap">
          <table>
            <thead><tr><th scope="col">Course</th><th scope="col">Missing data</th><th scope="col">Major</th><th scope="col">Route</th><th scope="col">Affected (est.)</th><th scope="col">Hits</th><th scope="col">Last seen (Bangkok)</th></tr></thead>
            <tbody>
              {filteredGaps.length ? filteredGaps.map((g) => (
                <tr key={`${g.gapKind}:${g.route}:${g.major}:${g.course}`}>
                  <th scope="row">{labelFor('course', g.course)}</th>
                  <td>{GAP_LABELS[g.gapKind] ?? g.gapKind}</td>
                  <td>{labelFor('major', g.major)}</td>
                  <td><code>{g.route}</code></td>
                  <td>{number(g.visitors)}</td>
                  <td>{number(g.occurrences)}</td>
                  <td>{bkkTime(g.lastSeenAt)}</td>
                </tr>
              )) : <tr><td colSpan={7}>{data.collectionEnabled ? 'No missing-data gaps recorded in this range.' : 'Collection is off pending updated privacy disclosures.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>Error hotspots (sitewide bug triage)</h2>
            <p>Aggregate HTTP 5xx and 4xx errors by normalized route and machine error code. Match 5xx spikes with <code>[StudyOS][API_ERROR]</code> entries in <code>termtrail.err.log</code> for stack traces.</p>
          </div>
          <label>Severity<select value={errFilter} onChange={(e) => setErrFilter(e.target.value as 'all' | '5xx' | '4xx')}><option value="all">All 4xx &amp; 5xx</option><option value="5xx">5xx server errors only</option><option value="4xx">4xx client errors only</option></select></label>
        </div>
        <div className="stats-table-wrap">
          <table>
            <thead><tr><th scope="col">Route</th><th scope="col">Status</th><th scope="col">Error code</th><th scope="col">Feature</th><th scope="col">Major</th><th scope="col">Course</th><th scope="col">Affected (est.)</th><th scope="col">Count</th><th scope="col">Last seen (Bangkok)</th></tr></thead>
            <tbody>
              {filteredErrors.length ? filteredErrors.map((e) => (
                <tr key={`${e.method}:${e.route}:${e.statusCode}:${e.errorCode}:${e.major}:${e.course}`}>
                  <th scope="row"><code>{e.method} {e.route}</code></th>
                  <td><span className={`stats-badge ${e.statusCode >= 500 ? 'stats-badge-5xx' : 'stats-badge-4xx'}`}>{e.statusCode}</span></td>
                  <td><code>{e.errorCode}</code></td>
                  <td>{e.feature}</td>
                  <td>{labelFor('major', e.major)}</td>
                  <td>{labelFor('course', e.course)}</td>
                  <td>{number(e.visitors)}</td>
                  <td>{number(e.occurrences)}</td>
                  <td>{bkkTime(e.lastSeenAt)}</td>
                </tr>
              )) : <tr><td colSpan={9}>{data.collectionEnabled ? 'No 4xx/5xx errors recorded in this range.' : 'Collection is off pending updated privacy disclosures.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>Client &amp; app crashes</h2>
            <p>Aggregate React UI crashes, uncaught errors and unhandled promise rejections across Web, iOS and Android (no third-party SDKs, no PII). Full sanitized lines also appear as <code>[StudyOS][CLIENT_CRASH]</code> in <code>termtrail.err.log</code>.</p>
          </div>
          <label>Platform<select value={crashPlatform} onChange={(e) => setCrashPlatform(e.target.value)}><option value="">All platforms</option>{Object.entries(PLATFORM_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <div className="stats-table-wrap">
          <table>
            <thead><tr><th scope="col">Error</th><th scope="col">Kind</th><th scope="col">Screen</th><th scope="col">Location</th><th scope="col">Platform</th><th scope="col">Major</th><th scope="col">Affected (est.)</th><th scope="col">Count</th><th scope="col">Last seen (Bangkok)</th></tr></thead>
            <tbody>
              {filteredCrashes.length ? filteredCrashes.map((c) => (
                <tr key={`${c.kind}:${c.screen}:${c.errorName}:${c.location}:${c.platform}:${c.major}`}>
                  <th scope="row"><code>{c.errorName}</code></th>
                  <td>{CRASH_KIND_LABELS[c.kind] ?? c.kind}</td>
                  <td><code>{c.screen}</code></td>
                  <td><code>{c.location}</code></td>
                  <td>{PLATFORM_LABELS[c.platform] ?? c.platform}</td>
                  <td>{labelFor('major', c.major)}</td>
                  <td>{number(c.visitors)}</td>
                  <td>{number(c.occurrences)}</td>
                  <td>{bkkTime(c.lastSeenAt)}</td>
                </tr>
              )) : <tr><td colSpan={9}>{data.collectionEnabled ? 'No client/app crashes recorded in this range.' : 'Collection is off pending updated privacy disclosures.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stats-panel"><div className="stats-section-head"><h2>Breakdown</h2><label>Group by<select value={activeBreakdown} onChange={(e) => setBreakdown(e.target.value)}><option value="major">Major</option><option value="course">Course</option><option value="feature">App feature</option></select></label></div><MetricTable rows={(data.breakdowns[activeBreakdown] ?? []).map((r) => ({ ...r, name: data.labels[activeBreakdown]?.[r.name] ?? r.name }))} label={activeBreakdown} /><p>A visitor can use several groups; group visitor counts must not be added together. All counts use aggregate estimates, not student records. Unattributed means the original record has no verified dimension.</p></section>
      <section className="stats-panel stats-notes"><h2>How to read these numbers</h2><ul>
        <li>Visitors are estimated distinct signed-in accounts, using aggregate counting sketches (about 3% typical statistical error). One account on multiple devices counts once. Anonymous visitors are unmeasured. No individual visitor identifiers, emails, IPs or tracking cookies are stored by this measurement.</li>
        <li>Request/error metrics cover traffic reaching this app server, excluding assets, uploads, health checks and this dashboard. 5xx responses are server errors; {number(total.clientErrors)} 4xx responses are shown separately. Error hotspots use parameterized route templates and machine codes only (never raw query strings or student payloads). Browser crashes, CDN failures and errors inside successful streaming responses are not included. Average measured response time: {total.latencyMs === null ? 'not available' : number(total.latencyMs) + ' ms'}.</li>
        <li>Zero-result course searches come only from public course-catalogue pickers (never personal note or annotation searches), with emails, URLs and long numbers stripped before aggregation.</li>
        <li>AI calls are usage records reported by the provider, not all attempted calls. Offline transcription/summary/quiz jobs and unlogged failures are not included. Older AI rows have task types but no major/course attribution. No historical attribution is guessed.</li>
        <li>USD estimates apply the <a href={data.pricing.url} target="_blank" rel="noreferrer">current DeepSeek rates</a> checked {data.pricing.checked}. The range covers cache and peak/off-peak uncertainty, not historical price changes, credits or taxes. {number(total.unpricedCalls)} calls use unrecognised models and are excluded from the cost estimate.</li>
        <li>Tracking began: {data.collectionStarted ? new Date(data.collectionStarted).toLocaleString('en-GB', { timeZone: 'Asia/Bangkok' }) : 'not yet'}. Earlier periods lack visitor/error data. Data retention is 90 days. Partial first/last weeks and months include only the selected date range.</li>
        <li>{number(data.accountsLastSignedIn)} accounts currently have their last sign-in within this range (unfiltered). This is not historical visitor activity: a later sign-in moves an account into a newer period.</li>
      </ul><p>Updated {new Date(data.generatedAt).toLocaleString('en-GB', { timeZone: 'Asia/Bangkok' })} Bangkok time.</p></section>
    </>}
  </main>;
}

function MetricTable({ rows, label }: { rows: (Metrics & { name: string })[]; label: string }) { return <div className="stats-table-wrap"><table><thead><tr>{[label, 'Visitors', 'Requests', '5xx errors', 'Error rate', '4xx', 'AI calls', 'Input tokens', 'Output tokens', 'Est. USD range'].map((x) => <th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{rows.length ? rows.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td>{number(r.visitors)}</td><td>{number(r.requests)}</td><td>{number(r.errors)}</td><td>{percent(r.errorRate)}</td><td>{number(r.clientErrors)}</td><td>{number(r.aiCalls)}</td><td>{number(r.inputTokens)}</td><td>{number(r.outputTokens)}</td><td>{usd(r.costLow)}–{usd(r.costHigh)}{r.unpricedCalls > 0 ? ' + unpriced' : ''}</td></tr>) : <tr><td colSpan={10}>No records match this range and filters.</td></tr>}</tbody></table></div>; }
