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
type CloudflareBucket = { period: string; uniques: number; requests: number; pageViews: number; cachedRequests: number; bytes: number; status2xx: number; status3xx: number; status4xx: number; status5xx: number; status500: number };
type CloudflareStatusCount = { status: number; requests: number };
type CloudflareReport =
  | { available: false; configured: boolean; reason: string; start: string; end: string; cadence: string; generatedAt: string }
  | {
      available: true; configured: true; start: string; end: string; effectiveStart: string; cadence: string; granularity: 'hourly' | 'daily'; note: string | null;
      total: { uniques: number | null; requests: number; pageViews: number; cachedRequests: number; cacheRatio: number | null; bytes: number; status2xx: number; status3xx: number; status4xx: number; status5xx: number; status500: number; errorRate5xx: number | null; statusBreakdown: CloudflareStatusCount[] };
      series: CloudflareBucket[]; generatedAt: string;
    };
type SysAlert = { id: string; code: string; severity: 'degraded' | 'critical'; title: string; detail: string; startedAt: string; lastSeenAt: string; resolvedAt: string | null };
type SysHistoryPoint = { ts: number; label: string; nodeCpuPct: number; hostCpuPct: number; eventLoopP95Ms: number; hostMemUsedPct: number; nodeRssMb: number; reqPerMin: number; errors5xx: number; p95Ms: number };
type SysRoutePerf = { route: string; count: number; errors5xx: number; slowCount: number; avgMs: number; p95Ms: number; maxMs: number };
type SysRecent5xx = { ts: string; route: string; status: number; errorCode: string; ms: number };
type SysLogged5xx = { line: string; source: string };
type SystemHealthReport =
  | { available: false; reason: string }
  | {
      available: true;
      generatedAt: string;
      status: 'healthy' | 'degraded' | 'critical';
      hostname: string;
      platform: string;
      arch: string;
      nodeVersion: string;
      uptimeSeconds: number;
      hostUptimeSeconds: number;
      cpu: { cores: number; hostCpuPct: number; nodeCpuPct: number; loadAvg1m: number; loadAvg5m: number; loadAvg15m: number };
      eventLoop: { p50Ms: number; p95Ms: number; maxMs: number };
      memory: { hostTotalBytes: number; hostUsedBytes: number; hostAvailableBytes: number; hostUsedPct: number; source: string; nodeRssBytes: number; nodeHeapUsedBytes: number; nodeHeapTotalBytes: number };
      storage: { mountPath: string; totalBytes: number; usedBytes: number; availableBytes: number; usedPct: number; dbBytes: number; walBytes: number; backupsBytes: number; uploadsBytes: number; logsBytes: number };
      traffic: { windowMinutes: number; requestsLast1m: number; requestsLast15m: number; errors5xxLast15m: number; slowRequestsLast15m: number; p50Ms: number; p95Ms: number; maxMs: number; slowestRoutes: SysRoutePerf[]; recent5xx?: SysRecent5xx[]; logged5xx?: SysLogged5xx[] };
      alerts: { active: SysAlert[]; recent: SysAlert[]; emailEnabled: boolean };
      watchdog: { lastLine: string | null; lastCheckedAt: string | null; status: string | null };
      history: SysHistoryPoint[];
    };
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
const formatBytes = (bytes: number) => {
  if (bytes >= 1024 ** 3) return (bytes / 1024 ** 3).toFixed(2) + ' GB';
  if (bytes >= 1024 ** 2) return (bytes / 1024 ** 2).toFixed(1) + ' MB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return bytes + ' B';
};
const bkkTime = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

const metricOptions = [['visitors', 'Signed-in visitors (estimated)'], ['requests', 'Requests'], ['aiCalls', 'AI calls'], ['inputTokens', 'Input tokens'], ['outputTokens', 'Output tokens'], ['costHigh', 'Estimated cost ceiling (USD)'], ['errorRate', 'Server error rate']] as const;
type ChartKey = typeof metricOptions[number][0];

const cfMetricOptions = [['uniques', 'Edge unique visitors (IP)'], ['requests', 'Edge total requests'], ['status500', 'Edge 500 errors'], ['status5xx', 'Edge 5xx errors (all)'], ['status4xx', 'Edge 4xx errors'], ['bytes', 'Bandwidth']] as const;
type CfChartKey = typeof cfMetricOptions[number][0];

const sysMetricOptions = [
  ['nodeCpuPct', 'Node CPU (%)'],
  ['eventLoopP95Ms', 'Event-loop lag p95 (ms)'],
  ['hostCpuPct', 'Mac mini CPU (%)'],
  ['hostMemUsedPct', 'Mac mini RAM (%)'],
  ['reqPerMin', 'API requests / min'],
  ['p95Ms', 'API latency p95 (ms)'],
] as const;
type SysChartKey = typeof sysMetricOptions[number][0];

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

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
  const [start, setStart] = useState(today), [end, setEnd] = useState(today), [windowMode, setWindowMode] = useState<'24h' | null>(null), [cadence, setCadence] = useState('hourly');
  const [major, setMajor] = useState(''), [course, setCourse] = useState(''), [feature, setFeature] = useState('');
  const [data, setData] = useState<Report | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(true), [status, setStatus] = useState(0), [refresh, setRefresh] = useState(0);
  const [cfData, setCfData] = useState<CloudflareReport | null>(null), [cfLoading, setCfLoading] = useState(true), [cfChart, setCfChart] = useState<CfChartKey>('uniques'), [cfActive, setCfActive] = useState<number | null>(null);
  const [sysData, setSysData] = useState<SystemHealthReport | null>(null), [sysLoading, setSysLoading] = useState(true), [sysAuto, setSysAuto] = useState(true), [sysChart, setSysChart] = useState<SysChartKey>('nodeCpuPct'), [sysActive, setSysActive] = useState<number | null>(null), [sysTick, setSysTick] = useState(0);
  const [breakdown, setBreakdown] = useState<string | null>(null), [chart, setChart] = useState<ChartKey | null>(null), [active, setActive] = useState<number | null>(null);
  const [errFilter, setErrFilter] = useState<'all' | '5xx' | '4xx'>('all');
  const [crashPlatform, setCrashPlatform] = useState('');
  const [gapFilter, setGapFilter] = useState('');
  const [surfaceFilter, setSurfaceFilter] = useState('');

  useEffect(() => {
    const control = new AbortController(); setLoading(true); setError(''); setData(null); setActive(null);
    const query = new URLSearchParams({
      ...(windowMode === '24h' ? { window: '24h' } : { start, end }),
      cadence,
      ...(major ? { major } : {}),
      ...(course ? { course } : {}),
      ...(feature ? { feature } : {}),
    });
    fetch(withBase('/api/owner-stats?' + query), { credentials: 'same-origin', cache: 'no-store', signal: control.signal })
      .then(async (r) => { setStatus(r.status); const result = await r.json(); if (!r.ok) throw new Error(result.error || 'Could not load statistics'); setData(result); })
      .catch((e) => { if (e.name !== 'AbortError') setError(e.message); })
      .finally(() => { if (!control.signal.aborted) setLoading(false); });
    return () => control.abort();
  }, [start, end, windowMode, cadence, major, course, feature, refresh]);

  useEffect(() => {
    const control = new AbortController(); setCfLoading(true); setCfActive(null);
    const query = new URLSearchParams({
      ...(windowMode === '24h' ? { window: '24h' } : { start, end }),
      cadence,
      ...(refresh > 0 ? { refresh: '1' } : {}),
    });
    fetch(withBase('/api/owner-stats/cloudflare?' + query), { credentials: 'same-origin', cache: 'no-store', signal: control.signal })
      .then(async (r) => { if (!r.ok) { setCfData(null); return; } setCfData(await r.json()); })
      .catch(() => { if (!control.signal.aborted) setCfData(null); })
      .finally(() => { if (!control.signal.aborted) setCfLoading(false); });
    return () => control.abort();
  }, [start, end, windowMode, cadence, refresh]);

  useEffect(() => {
    const control = new AbortController();
    fetch(withBase('/api/owner-stats/system'), { credentials: 'same-origin', cache: 'no-store', signal: control.signal })
      .then(async (r) => { if (!r.ok) { setSysData(null); return; } setSysData(await r.json()); })
      .catch(() => { if (!control.signal.aborted) setSysData(null); })
      .finally(() => { if (!control.signal.aborted) setSysLoading(false); });
    return () => control.abort();
  }, [refresh, sysTick]);

  useEffect(() => {
    if (!sysAuto) return;
    const timer = window.setInterval(() => setSysTick((n) => n + 1), 15_000);
    return () => window.clearInterval(timer);
  }, [sysAuto]);

  function handleSelectRange(nextStart: string, nextEnd: string) {
    setWindowMode(null);
    setStart(nextStart);
    setEnd(nextEnd);
  }
  function handleSelectLast24h() {
    const t = today();
    const yesterday = new Date(Date.parse(t + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
    setStart(yesterday);
    setEnd(t);
    setWindowMode('24h');
    setCadence('hourly');
  }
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
      <div className="stats-filter-row">
        <StatsDateRange
          start={start}
          end={end}
          today={today()}
          windowMode={windowMode}
          onSelectRange={handleSelectRange}
          onSelectLast24h={handleSelectLast24h}
        />
        <label className="stats-filter-control stats-filter-interval">
          Time interval
          <select value={cadence} onChange={(e) => setCadence(e.target.value)}>
            <option value="hourly">Hourly</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
        {[['Major', major, setMajor, 'major'], ['Course', course, setCourse, 'course'], ['App feature', feature, setFeature, 'feature']].map(([label, value, setter, key]) => (
          <label className="stats-filter-control" key={String(key)}>
            {String(label)}
            <select value={String(value)} onChange={(e) => (setter as (v: string) => void)(e.target.value)}>
              <option value="">All</option>
              {[...new Set([...(data?.options[String(key)] ?? []), ...(value ? [String(value)] : [])])].map((v) => (
                <option key={v} value={v}>{data?.labels[String(key)]?.[v] ?? v}</option>
              ))}
            </select>
          </label>
        ))}
        <div className="stats-filter-actions">
          {(major || course || feature) && (
            <button type="button" onClick={() => { setMajor(''); setCourse(''); setFeature(''); }}>Clear</button>
          )}
          <button type="button" onClick={() => setRefresh((n) => n + 1)} disabled={loading}>Refresh</button>
        </div>
      </div>
    </section>
    {error && <section className="stats-panel" role="alert"><h2>{status === 401 ? 'Sign in required' : status === 403 ? 'Owner access only' : 'Could not load statistics'}</h2><p>{error}</p>{status === 401 && <p><a href={withBase('/')}>Sign in to Termtrail</a>, then return to /stats.</p>}</section>}
    {loading && <p role="status">Loading statistics…</p>}
    {data && total && <>
      <div className="stats-cards">{[
        ['Signed-in visitors', number(total.visitors), total.visitors === null ? `${number(data.accountsLastSignedIn)} accounts last signed in during this range (non-historical snapshot)` : 'Estimated distinct accounts; anonymous visitors unmeasured'],
        ['In-app DeepSeek calls', number(total.aiCalls), `${number(total.inputTokens)} input · ${number(total.outputTokens)} output tokens`],
        ['Estimated API cost', `${usd(total.costLow)} – ${usd(total.costHigh)}`, 'Current-rate range, not a billed invoice'],
        ['Server error rate', percent(total.errorRate), `${number(total.errors)} HTTP 5xx / ${number(total.requests)} measured requests`],
      ].map(([label, value, note]) => <section className="stats-panel" key={label}><p className="stats-eyebrow">{label}</p><strong className="stats-value">{value}</strong><p>{note}</p></section>)}</div>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>Cloudflare edge traffic (all visitors)</h2>
            <p>Zone-level HTTP traffic already observed by Cloudflare (includes anonymous visitors, landing page, static assets, bots and CDN/tunnel errors; Cloudflare Web Analytics stays off; not filtered by major/course).</p>
          </div>
          {cfData?.available && <label>Metric<select value={cfChart} onChange={(e) => { setCfChart(e.target.value as CfChartKey); setCfActive(null); }}>{cfMetricOptions.map(([k, v]) => <option value={k} key={k}>{v}</option>)}</select></label>}
        </div>
        {cfLoading && !cfData ? <p role="status">Loading Cloudflare edge traffic…</p> : !cfData ? <p>Cloudflare edge traffic could not be loaded right now.</p> : !cfData.available ? (
          <p>{cfData.reason}</p>
        ) : (() => {
          const cfRows = cfData.series;
          const cfVals = cfRows.map((r) => r[cfChart]);
          const cfCeil = Math.max(...cfVals, 1);
          const cfLabel = (v: number) => cfChart === 'bytes' ? formatBytes(v) : number(v);
          return <>
            {cfData.note && <p style={{ marginBottom: '12px' }}>{cfData.note}</p>}
            <div className="stats-cards" style={{ marginBottom: '16px' }}>{(() => {
              const fiveXxCodes = (cfData.total.statusBreakdown ?? []).filter((x) => x.status >= 500 && x.status < 600);
              const fiveXxDetail = fiveXxCodes.length > 0
                ? fiveXxCodes.map((x) => `${x.status}: ${number(x.requests)}`).join(' · ')
                : 'No 5xx errors in range';
              return [
                ['Edge unique visitors', cfData.total.uniques === null ? '—' : number(cfData.total.uniques), 'IP-based across termtrail.com (includes anonymous & bots)'],
                ['Total edge requests', number(cfData.total.requests), `${percent(cfData.total.cacheRatio)} cached · ${number(cfData.total.pageViews)} page views`],
                ['Bandwidth served', formatBytes(cfData.total.bytes), `${number(cfData.total.status2xx)} 2xx · ${number(cfData.total.status3xx)} 3xx`],
                ['Edge 500 / 5xx / 4xx', `${number(cfData.total.status500 ?? 0)} / ${number(cfData.total.status5xx)} / ${number(cfData.total.status4xx)}`, `${fiveXxDetail} (${percent(cfData.total.errorRate5xx)} 5xx)`],
              ];
            })().map(([label, value, note]) => <div className="stats-panel" style={{ marginBottom: 0 }} key={label}><p className="stats-eyebrow">{label}</p><strong className="stats-value">{value}</strong><p>{note}</p></div>)}</div>
            <div className="stats-chart" role="img" aria-label={`${cfMetricOptions.find((x) => x[0] === cfChart)?.[1]} by ${cfData.granularity} interval`}>
              <div className="stats-axis"><span>{cfLabel(cfCeil)}</span><span>0</span></div>
              <svg viewBox="0 0 1000 200" preserveAspectRatio="none">
                <line x1="0" x2="1000" y1="195" y2="195" stroke="currentColor" opacity=".2" />
                {cfRows.map((r, i) => {
                  const v = r[cfChart];
                  return <rect key={r.period} x={i * 1000 / Math.max(cfRows.length, 1)} y={195 - v / cfCeil * 180} width={Math.max(.3, 1000 / Math.max(cfRows.length, 1) - 1)} height={Math.max(1, v / cfCeil * 180)} rx="1" fill="var(--accent)" opacity={cfActive === null || cfActive === i ? .9 : .35} onMouseEnter={() => setCfActive(i)} onClick={() => setCfActive(i)}><title>{r.period}: {cfLabel(v)}</title></rect>;
                })}
              </svg>
            </div>
            <div className="stats-chart-labels"><span>{cfRows[0]?.period}</span><span>{cfRows.at(-1)?.period}</span></div>
            <p className="stats-chart-detail" aria-live="polite">{cfActive !== null && cfRows[cfActive] ? `${cfRows[cfActive].period}: ${cfLabel(cfRows[cfActive][cfChart])}` : 'Hover or tap a bar for its value. Exact values are in the table below.'}</p>
            {(cfData.total.statusBreakdown?.length ?? 0) > 0 && (
              <details open={(cfData.total.status5xx ?? 0) > 0}>
                <summary>Cloudflare HTTP status code breakdown ({cfData.total.statusBreakdown.length} codes)</summary>
                <div className="stats-table-wrap">
                  <table>
                    <thead><tr><th scope="col">HTTP status</th><th scope="col">Requests</th><th scope="col">Share</th></tr></thead>
                    <tbody>
                      {cfData.total.statusBreakdown.map((s) => (
                        <tr key={s.status}>
                          <th scope="row">
                            <span className={s.status >= 500 ? 'stats-badge stats-badge-5xx' : s.status >= 400 ? 'stats-badge stats-badge-4xx' : ''}>
                              {s.status}
                            </span>
                          </th>
                          <td>{number(s.requests)}</td>
                          <td>{percent(cfData.total.requests ? s.requests / cfData.total.requests : null)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
            <details><summary>View exact Cloudflare edge values</summary><div className="stats-table-wrap"><table><thead><tr><th scope="col">Period (Bangkok)</th><th scope="col">Unique IPs</th><th scope="col">Requests</th><th scope="col">Page views</th><th scope="col">Cached</th><th scope="col">Bandwidth</th><th scope="col">2xx</th><th scope="col">4xx</th><th scope="col">500</th><th scope="col">5xx</th></tr></thead><tbody>{cfRows.map((r) => <tr key={r.period}><th scope="row">{r.period}</th><td>{number(r.uniques)}</td><td>{number(r.requests)}</td><td>{number(r.pageViews)}</td><td>{number(r.cachedRequests)}</td><td>{formatBytes(r.bytes)}</td><td>{number(r.status2xx)}</td><td>{number(r.status4xx)}</td><td>{number(r.status500 ?? 0)}</td><td>{number(r.status5xx)}</td></tr>)}</tbody></table></div></details>
          </>;
        })()}
      </section>

      {!data.collectionEnabled && <aside className="stats-notice">New visitor, crash, error-hotspot, missing-course and zero-result search tracking is off pending review and activation of the updated privacy disclosures. Historical AI usage is available; missing tracking history is not zero traffic.</aside>}

      <section className="stats-panel" aria-label="Mac mini server health">
        <div className="stats-section-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ marginBottom: 0 }}>Server health (Mac mini)</h2>
              {sysData?.available && (
                <span className={`stats-badge stats-badge-${sysData.status}`}>
                  {sysData.status === 'healthy' ? 'HEALTHY' : sysData.status === 'degraded' ? 'DEGRADED' : 'CRITICAL'}
                </span>
              )}
            </div>
            <p style={{ marginTop: '6px' }}>
              {sysData?.available
                ? `${sysData.hostname} (${sysData.platform}/${sysData.arch}, ${sysData.nodeVersion}) · Node up ${formatUptime(sysData.uptimeSeconds)} · Host up ${formatUptime(sysData.hostUptimeSeconds)} · Zero student data`
                : 'Live CPU, event-loop lag, memory, disk usage and slowest API routes.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setSysAuto((v) => !v)}>{sysAuto ? 'Auto-refresh: ON (15s)' : 'Auto-refresh: OFF'}</button>
            <button type="button" onClick={() => setSysTick((n) => n + 1)}>Check now</button>
          </div>
        </div>
        {sysLoading && !sysData ? <p role="status">Loading server health…</p> : !sysData || !sysData.available ? (
          <p>{sysData && !sysData.available ? sysData.reason : 'Server health metrics could not be loaded.'}</p>
        ) : (() => {
          const hist = sysData.history;
          const vals = hist.map((p) => p[sysChart]);
          const ceil = Math.max(...vals, sysChart.endsWith('Pct') ? 100 : 10);
          const fmtSys = (v: number) => sysChart.endsWith('Pct') ? `${v.toFixed(1)}%` : sysChart.endsWith('Ms') ? `${v.toFixed(1)} ms` : number(v);
          return <>
            {sysData.alerts.active.length > 0 && (
              <div className="stats-alerts" role="alert">
                {sysData.alerts.active.map((a) => (
                  <div key={a.id} className={`stats-alert stats-alert-${a.severity}`}>
                    <strong>{a.severity.toUpperCase()}: {a.title}</strong> — {a.detail} <span>(since {bkkTime(a.startedAt)})</span>
                  </div>
                ))}
              </div>
            )}
            <div className="stats-cards" style={{ marginBottom: '16px' }}>{[
              [
                'Node CPU & event loop',
                `${sysData.cpu.nodeCpuPct.toFixed(1)}%`,
                `Event-loop lag: ${sysData.eventLoop.p50Ms} ms p50 · ${sysData.eventLoop.p95Ms} ms p95 · ${sysData.eventLoop.maxMs} ms max`,
              ],
              [
                'Mac mini CPU & load',
                `${sysData.cpu.hostCpuPct.toFixed(1)}%`,
                `${sysData.cpu.cores} cores · load avg ${sysData.cpu.loadAvg1m} / ${sysData.cpu.loadAvg5m} / ${sysData.cpu.loadAvg15m}`,
              ],
              [
                'Mac mini memory',
                `${sysData.memory.hostUsedPct.toFixed(1)}%`,
                `${formatBytes(sysData.memory.hostUsedBytes)} / ${formatBytes(sysData.memory.hostTotalBytes)} (${formatBytes(sysData.memory.hostAvailableBytes)} avail) · Node RSS ${formatBytes(sysData.memory.nodeRssBytes)}`,
              ],
              [
                'Storage & Termtrail data',
                `${sysData.storage.usedPct.toFixed(1)}%`,
                `${formatBytes(sysData.storage.availableBytes)} free of ${formatBytes(sysData.storage.totalBytes)} · DB ${formatBytes(sysData.storage.dbBytes + sysData.storage.walBytes)} · Backups ${formatBytes(sysData.storage.backupsBytes)} · Logs ${formatBytes(sysData.storage.logsBytes)}`,
              ],
            ].map(([label, value, note]) => <div className="stats-panel" style={{ marginBottom: 0 }} key={label}><p className="stats-eyebrow">{label}</p><strong className="stats-value">{value}</strong><p>{note}</p></div>)}</div>

            <div className="stats-section-head" style={{ marginTop: '8px' }}>
              <p style={{ margin: 0 }}>
                Last 15 min: <strong>{number(sysData.traffic.requestsLast15m)}</strong> API reqs ({number(sysData.traffic.requestsLast1m)}/min) · p50 <strong>{sysData.traffic.p50Ms} ms</strong> · p95 <strong>{sysData.traffic.p95Ms} ms</strong> · 5xx: <strong>{number(sysData.traffic.errors5xxLast15m)}</strong> · slow (&ge;500ms): <strong>{number(sysData.traffic.slowRequestsLast15m)}</strong>
                {sysData.watchdog.lastCheckedAt && <> · External watchdog: <strong>{sysData.watchdog.status}</strong> ({bkkTime(sysData.watchdog.lastCheckedAt)})</>}
              </p>
              <label>Trend<select value={sysChart} onChange={(e) => { setSysChart(e.target.value as SysChartKey); setSysActive(null); }}>{sysMetricOptions.map(([k, v]) => <option value={k} key={k}>{v}</option>)}</select></label>
            </div>
            {hist.length > 0 && <>
              <div className="stats-chart" style={{ height: '160px' }} role="img" aria-label={`${sysMetricOptions.find((x) => x[0] === sysChart)?.[1]} over recent minutes`}>
                <div className="stats-axis"><span>{fmtSys(ceil)}</span><span>0</span></div>
                <svg viewBox="0 0 1000 160" preserveAspectRatio="none">
                  <line x1="0" x2="1000" y1="155" y2="155" stroke="currentColor" opacity=".2" />
                  {hist.map((p, i) => {
                    const v = p[sysChart];
                    const warnColor = (sysChart === 'nodeCpuPct' && v >= 75) || (sysChart === 'eventLoopP95Ms' && v >= 150) || (sysChart === 'hostMemUsedPct' && v >= 88) ? '#dc2626' : 'var(--accent)';
                    return <rect key={p.ts} x={i * 1000 / Math.max(hist.length, 1)} y={155 - Math.min(1, v / ceil) * 145} width={Math.max(1.5, 1000 / Math.max(hist.length, 1) - 1)} height={Math.max(1, Math.min(1, v / ceil) * 145)} rx="1" fill={warnColor} opacity={sysActive === null || sysActive === i ? .9 : .35} onMouseEnter={() => setSysActive(i)} onClick={() => setSysActive(i)}><title>{p.label}: {fmtSys(v)}</title></rect>;
                  })}
                </svg>
              </div>
              <div className="stats-chart-labels"><span>{hist[0]?.label} BKK</span><span>{hist.at(-1)?.label} BKK ({hist.length}m recorded)</span></div>
              <p className="stats-chart-detail" aria-live="polite">{sysActive !== null && hist[sysActive] ? `${hist[sysActive].label} BKK: Node CPU ${hist[sysActive].nodeCpuPct}% · Lag p95 ${hist[sysActive].eventLoopP95Ms} ms · Host RAM ${hist[sysActive].hostMemUsedPct}% · ${hist[sysActive].reqPerMin} req/min (p95 ${hist[sysActive].p95Ms} ms)` : 'Hover or tap a minute bar for its snapshot.'}</p>
            </>}

            {sysData.traffic.slowestRoutes.length > 0 && (
              <details open={sysData.traffic.slowestRoutes.some((r) => r.p95Ms >= 300)}>
                <summary>Slowest API routes (last 15 minutes · top {sysData.traffic.slowestRoutes.length})</summary>
                <div className="stats-table-wrap">
                  <table>
                    <thead><tr><th scope="col">Route</th><th scope="col">Requests</th><th scope="col">5xx</th><th scope="col">&ge;500ms</th><th scope="col">Avg</th><th scope="col">p95</th><th scope="col">Max</th></tr></thead>
                    <tbody>
                      {sysData.traffic.slowestRoutes.map((r) => (
                        <tr key={r.route}>
                          <th scope="row"><code>{r.route}</code></th>
                          <td>{number(r.count)}</td>
                          <td>{r.errors5xx > 0 ? <span className="stats-badge stats-badge-5xx">{r.errors5xx}</span> : '0'}</td>
                          <td>{r.slowCount}</td>
                          <td>{r.avgMs} ms</td>
                          <td>{r.p95Ms >= 300 ? <span className="stats-badge stats-badge-4xx">{r.p95Ms} ms</span> : `${r.p95Ms} ms`}</td>
                          <td>{r.maxMs} ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}

            {(() => {
              const live5xx = sysData.traffic.recent5xx ?? [];
              const log5xx = sysData.traffic.logged5xx ?? [];
              const total5xx = live5xx.length + log5xx.length;
              return (
                <details open={total5xx > 0}>
                  <summary>
                    Server 500 / 5xx errors ({live5xx.length} live since restart · {log5xx.length} in today&apos;s error log)
                  </summary>
                  {total5xx === 0 ? (
                    <p style={{ marginTop: '6px' }}>No origin 5xx errors recorded since restart or in today&apos;s error log.</p>
                  ) : (
                    <div className="stats-table-wrap">
                      {live5xx.length > 0 && (
                        <table>
                          <thead><tr><th scope="col">Route</th><th scope="col">Status</th><th scope="col">Code</th><th scope="col">Latency</th><th scope="col">Time (Bangkok)</th></tr></thead>
                          <tbody>
                            {live5xx.map((e, idx) => (
                              <tr key={`${e.ts}-${idx}`}>
                                <th scope="row"><code>{e.route}</code></th>
                                <td><span className="stats-badge stats-badge-5xx">{e.status}</span></td>
                                <td><code>{e.errorCode}</code></td>
                                <td>{e.ms} ms</td>
                                <td>{bkkTime(e.ts)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      {log5xx.length > 0 && (
                        <table style={{ marginTop: live5xx.length > 0 ? '14px' : 0 }}>
                          <thead><tr><th scope="col">Logged server error (today&apos;s log)</th><th scope="col">File</th></tr></thead>
                          <tbody>
                            {log5xx.map((e, idx) => (
                              <tr key={`${e.source}-${idx}`}>
                                <th scope="row"><code>{e.line}</code></th>
                                <td><code>{e.source}</code></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}
                </details>
              );
            })()}

            {sysData.alerts.recent.length > 0 && (
              <details>
                <summary>Recent health alerts since restart ({sysData.alerts.recent.length})</summary>
                <div className="stats-table-wrap">
                  <table>
                    <thead><tr><th scope="col">Alert</th><th scope="col">Severity</th><th scope="col">Started</th><th scope="col">Resolved</th></tr></thead>
                    <tbody>
                      {sysData.alerts.recent.map((a) => (
                        <tr key={a.id}>
                          <th scope="row"><strong>{a.title}</strong> — {a.detail}</th>
                          <td><span className={`stats-badge stats-badge-${a.severity}`}>{a.severity.toUpperCase()}</span></td>
                          <td>{bkkTime(a.startedAt)}</td>
                          <td>{a.resolvedAt ? bkkTime(a.resolvedAt) : 'Active'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </>;
        })()}
      </section>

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
