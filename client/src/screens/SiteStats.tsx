import StatsDateRange from "../components/StatsDateRange.tsx";
import { useEffect, useState } from 'react';
import { withBase } from '../base.ts';
import { ThemeProvider, ThemeToggle } from '../components/ui.tsx';
import { LanguageProvider, LanguageToggle, useT, type Lang } from '../i18n.tsx';
import Logo from '../components/Logo.tsx';
import { statsCopy, type StatsCopy } from './siteStatsCopy.ts';
import './SiteStats.css';

type Metrics = { visitors: number | null; requests: number; errors: number; clientErrors: number; errorRate: number | null; latencyMs: number | null; aiCalls: number; inputTokens: number; outputTokens: number; costLow: number; costHigh: number; unpricedCalls: number; loggedInUsers?: number; signups?: number };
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
  options: Record<string, string[]>; labels: Record<string, Record<string, string>>; labelsTh?: Record<string, Record<string, string>>;
  accounts?: { total: number; onboarded: number; newInRange: number; newLast24h: number; dau: number; mau: number; activeSessions: number; withCourses: number; withStudyPlan: number; withCalendarSync: number };
  accountsLastSignedIn: number; generatedAt: string; pricing: { url: string; checked: string };
};

type ChartKey = 'loggedInUsers' | 'signups' | 'visitors' | 'requests' | 'aiCalls' | 'inputTokens' | 'outputTokens' | 'costHigh' | 'errorRate';
type CfChartKey = 'uniques' | 'requests' | 'status500' | 'status5xx' | 'status4xx' | 'bytes';
type SysChartKey = 'nodeCpuPct' | 'eventLoopP95Ms' | 'hostCpuPct' | 'hostMemUsedPct' | 'reqPerMin' | 'p95Ms';

const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const percent = (n: number | null) => n === null ? '—' : (n * 100).toFixed(2) + '%';
const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const formatBytes = (bytes: number) => {
  if (bytes >= 1024 ** 3) return (bytes / 1024 ** 3).toFixed(2) + ' GB';
  if (bytes >= 1024 ** 2) return (bytes / 1024 ** 2).toFixed(1) + ' MB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return bytes + ' B';
};
const bkkTime = (iso: string, lang: Lang) => new Date(iso).toLocaleString(lang === 'th' ? 'th-TH' : 'en-GB', { timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const bkkFull = (iso: string, lang: Lang) => new Date(iso).toLocaleString(lang === 'th' ? 'th-TH' : 'en-GB', { timeZone: 'Asia/Bangkok' });

function formatUptime(seconds: number, lang: Lang): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (lang === 'th') {
    if (d > 0) return `${d} วัน ${h} ชม.`;
    if (h > 0) return `${h} ชม. ${m} นาที`;
    return `${m} นาที`;
  }
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export default function SiteStats() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <Dashboard />
      </LanguageProvider>
    </ThemeProvider>
  );
}

function Dashboard() {
  const { t, lang } = useT();
  const copy = statsCopy(lang);
  const number = (n: number | null) => n === null ? copy.notCollected : n.toLocaleString('en-US', { maximumFractionDigits: 0 });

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
      .then(async (r) => { setStatus(r.status); const result = await r.json(); if (!r.ok) throw new Error(result.error || copy.couldNotLoad); setData(result); })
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
    const t0 = today();
    const yesterday = new Date(Date.parse(t0 + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
    setStart(yesterday);
    setEnd(t0);
    setWindowMode('24h');
    setCadence('hourly');
  }
  const total = data?.total;
  const activeChart: ChartKey = chart ?? (data?.collectionStarted ? 'visitors' : 'loggedInUsers');
  const activeBreakdown = breakdown ?? (data?.collectionStarted ? 'major' : 'feature');
  const chartRows = data?.series ?? []; const values = chartRows.map((r) => r[activeChart] ?? null); const ceiling = Math.max(...values.map((x) => x ?? 0), 1);
  const valueLabel = (value: number | null | undefined) => activeChart === 'errorRate' ? percent(value ?? null) : activeChart === 'costHigh' ? (value === null || value === undefined) ? '—' : usd(value) : number(value ?? null);
  const chartAvailable = activeChart === 'visitors' ? !!data?.collectionStarted : activeChart === 'errorRate' ? !!total?.requests : true;

  const filteredErrors = (data?.errorHotspots ?? []).filter((e) => errFilter === 'all' ? true : errFilter === '5xx' ? e.statusCode >= 500 : e.statusCode < 500);
  const filteredCrashes = (data?.clientCrashes ?? []).filter((c) => !crashPlatform || c.platform === crashPlatform);
  const filteredGaps = (data?.missingData ?? []).filter((g) => !gapFilter || g.gapKind === gapFilter);
  const filteredSearches = (data?.searchMisses ?? []).filter((s) => !surfaceFilter || s.surface === surfaceFilter);
  const labelFor = (dim: string, val: string) => {
    if (dim === 'feature') return copy.featureLabels[val] ?? val;
    if (lang === 'th' && data?.labelsTh?.[dim]?.[val]) return data.labelsTh[dim][val];
    return data?.labels[dim]?.[val] ?? val;
  };

  return <main className="site-stats">
    <header className="stats-header">
      <div>
        <a href={withBase('/')} className="stats-brand"><Logo /> <span>{t('app.name')}</span></a>
        <p className="stats-eyebrow">{copy.eyebrow}</p>
        <h1>{copy.title}</h1>
        <p>{copy.subtitle}</p>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <LanguageToggle />
        <ThemeToggle />
      </div>
    </header>
    <section className="stats-panel stats-filters" aria-label={copy.filtersAria}>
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
          {copy.timeInterval}
          <select value={cadence} onChange={(e) => setCadence(e.target.value)}>
            <option value="hourly">{copy.intervals.hourly}</option>
            <option value="daily">{copy.intervals.daily}</option>
            <option value="weekly">{copy.intervals.weekly}</option>
            <option value="monthly">{copy.intervals.monthly}</option>
          </select>
        </label>
        {[[copy.major, major, setMajor, 'major'], [copy.course, course, setCourse, 'course'], [copy.appFeature, feature, setFeature, 'feature']].map(([label, value, setter, key]) => (
          <label className="stats-filter-control" key={String(key)}>
            {String(label)}
            <select value={String(value)} onChange={(e) => (setter as (v: string) => void)(e.target.value)}>
              <option value="">{copy.all}</option>
              {[...new Set([...(data?.options[String(key)] ?? []), ...(value ? [String(value)] : [])])].map((v) => (
                <option key={v} value={v}>{labelFor(String(key), v)}</option>
              ))}
            </select>
          </label>
        ))}
        <div className="stats-filter-actions">
          {(major || course || feature) && (
            <button type="button" onClick={() => { setMajor(''); setCourse(''); setFeature(''); }}>{copy.clear}</button>
          )}
          <button type="button" onClick={() => setRefresh((n) => n + 1)} disabled={loading}>{copy.refresh}</button>
        </div>
      </div>
    </section>
    {error && <section className="stats-panel" role="alert"><h2>{status === 401 ? copy.signInRequired : status === 403 ? copy.ownerOnly : copy.couldNotLoad}</h2><p>{error}</p>{status === 401 && <p><a href={withBase('/')}>{copy.signInToApp} {t('app.name')}</a>{copy.thenReturnStats}</p>}</section>}
    {loading && <p role="status">{copy.loadingStats}</p>}
    {data && total && <>
      {data.accounts && (
        <div className="stats-cards">{[
          [copy.totalAccounts, number(data.accounts.total), copy.onboardedNote(number(data.accounts.onboarded), percent(data.accounts.total ? data.accounts.onboarded / data.accounts.total : null))],
          [copy.dauMauTitle, `${number(data.accounts.dau)} / ${number(data.accounts.mau)}`, copy.dauMauNote(percent(data.accounts.mau ? data.accounts.dau / data.accounts.mau : null), number(data.accounts.activeSessions))],
          [copy.newSignupsRange, `+${number(data.accounts.newInRange)}`, copy.newSignupsSubNote(number(data.accounts.newLast24h), number(data.accounts.withCourses))],
          [copy.loggedInUsersTitle, number(data.accountsLastSignedIn), copy.studyPlanCalNote(number(data.accounts.withStudyPlan), number(data.accounts.withCalendarSync))],
        ].map(([label, value, note]) => <section className="stats-panel" key={label}><p className="stats-eyebrow">{label}</p><strong className="stats-value">{value}</strong><p>{note}</p></section>)}</div>
      )}

      <div className="stats-cards">{[
        [copy.signedInVisitors, number(total.visitors), total.visitors === null ? copy.accountsLastSignedInNote(number(data.accountsLastSignedIn)) : copy.estimatedVisitorsNote],
        [copy.aiCallsTitle, number(total.aiCalls), copy.tokensNote(number(total.inputTokens), number(total.outputTokens))],
        [copy.estApiCost, `${usd(total.costLow)} – ${usd(total.costHigh)}`, copy.estApiCostNote],
        [copy.serverErrorRate, percent(total.errorRate), copy.serverErrorRateNote(number(total.errors), number(total.requests))],
      ].map(([label, value, note]) => <section className="stats-panel" key={label}><p className="stats-eyebrow">{label}</p><strong className="stats-value">{value}</strong><p>{note}</p></section>)}</div>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>{copy.cfTitle}</h2>
            <p>{copy.cfDesc}</p>
          </div>
          {cfData?.available && <label>{copy.metric}<select value={cfChart} onChange={(e) => { setCfChart(e.target.value as CfChartKey); setCfActive(null); }}>{copy.cfMetricOptions.map(([k, v]) => <option value={k} key={k}>{v}</option>)}</select></label>}
        </div>
        {cfLoading && !cfData ? <p role="status">{copy.cfLoading}</p> : !cfData ? <p>{copy.cfLoadFailed}</p> : !cfData.available ? (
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
                : copy.cfNo5xx;
              return [
                [copy.cfEdgeUniques, cfData.total.uniques === null ? '—' : number(cfData.total.uniques), copy.cfEdgeUniquesNote],
                [copy.cfTotalRequests, number(cfData.total.requests), copy.cfTotalRequestsNote(percent(cfData.total.cacheRatio), number(cfData.total.pageViews))],
                [copy.cfBandwidth, formatBytes(cfData.total.bytes), copy.cfBandwidthNote(number(cfData.total.status2xx), number(cfData.total.status3xx))],
                [copy.cfErrors, `${number(cfData.total.status500 ?? 0)} / ${number(cfData.total.status5xx)} / ${number(cfData.total.status4xx)}`, `${fiveXxDetail} (${percent(cfData.total.errorRate5xx)} 5xx)`],
              ];
            })().map(([label, value, note]) => <div className="stats-panel" style={{ marginBottom: 0 }} key={label}><p className="stats-eyebrow">{label}</p><strong className="stats-value">{value}</strong><p>{note}</p></div>)}</div>
            <div className="stats-chart" role="img" aria-label={`${copy.cfMetricOptions.find((x) => x[0] === cfChart)?.[1]} (${cfData.granularity})`}>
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
            <p className="stats-chart-detail" aria-live="polite">{cfActive !== null && cfRows[cfActive] ? `${cfRows[cfActive].period}: ${cfLabel(cfRows[cfActive][cfChart])}` : copy.cfChartHover}</p>
            {(cfData.total.statusBreakdown?.length ?? 0) > 0 && (
              <details open={(cfData.total.status5xx ?? 0) > 0}>
                <summary>{copy.cfStatusBreakdown(cfData.total.statusBreakdown.length)}</summary>
                <div className="stats-table-wrap">
                  <table>
                    <thead><tr><th scope="col">{copy.httpStatus}</th><th scope="col">{copy.requests}</th><th scope="col">{copy.share}</th></tr></thead>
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
            <details><summary>{copy.cfViewExact}</summary><div className="stats-table-wrap"><table><thead><tr><th scope="col">{copy.periodBkk}</th><th scope="col">{copy.uniqueIps}</th><th scope="col">{copy.requests}</th><th scope="col">{copy.pageViews}</th><th scope="col">{copy.cached}</th><th scope="col">{copy.bandwidth}</th><th scope="col">2xx</th><th scope="col">4xx</th><th scope="col">500</th><th scope="col">5xx</th></tr></thead><tbody>{cfRows.map((r) => <tr key={r.period}><th scope="row">{r.period}</th><td>{number(r.uniques)}</td><td>{number(r.requests)}</td><td>{number(r.pageViews)}</td><td>{number(r.cachedRequests)}</td><td>{formatBytes(r.bytes)}</td><td>{number(r.status2xx)}</td><td>{number(r.status4xx)}</td><td>{number(r.status500 ?? 0)}</td><td>{number(r.status5xx)}</td></tr>)}</tbody></table></div></details>
          </>;
        })()}
      </section>

      {!data.collectionEnabled && <aside className="stats-notice">{copy.collectionOffNotice}</aside>}

      <section className="stats-panel" aria-label={copy.sysAria}>
        <div className="stats-section-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ marginBottom: 0 }}>{copy.sysTitle}</h2>
              {sysData?.available && (
                <span className={`stats-badge stats-badge-${sysData.status}`}>
                  {copy.sysStatus[sysData.status]}
                </span>
              )}
            </div>
            <p style={{ marginTop: '6px' }}>
              {sysData?.available
                ? copy.sysSubtitle(sysData.hostname, sysData.platform, sysData.arch, sysData.nodeVersion, formatUptime(sysData.uptimeSeconds, lang), formatUptime(sysData.hostUptimeSeconds, lang))
                : copy.sysSubtitleDefault}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setSysAuto((v) => !v)}>{sysAuto ? copy.autoRefreshOn : copy.autoRefreshOff}</button>
            <button type="button" onClick={() => setSysTick((n) => n + 1)}>{copy.checkNow}</button>
          </div>
        </div>
        {sysLoading && !sysData ? <p role="status">{copy.sysLoading}</p> : !sysData || !sysData.available ? (
          <p>{sysData && !sysData.available ? sysData.reason : copy.sysLoadFailed}</p>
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
                    <strong>{copy.sysStatus[a.severity]}: {a.title}</strong> — {a.detail} <span>({copy.since} {bkkTime(a.startedAt, lang)})</span>
                  </div>
                ))}
              </div>
            )}
            <div className="stats-cards" style={{ marginBottom: '16px' }}>{[
              [
                copy.sysNodeCpu,
                `${sysData.cpu.nodeCpuPct.toFixed(1)}%`,
                copy.sysEventLoopNote(sysData.eventLoop.p50Ms, sysData.eventLoop.p95Ms, sysData.eventLoop.maxMs),
              ],
              [
                copy.sysHostCpu,
                `${sysData.cpu.hostCpuPct.toFixed(1)}%`,
                copy.sysHostCpuNote(sysData.cpu.cores, sysData.cpu.loadAvg1m, sysData.cpu.loadAvg5m, sysData.cpu.loadAvg15m),
              ],
              [
                copy.sysMemory,
                `${sysData.memory.hostUsedPct.toFixed(1)}%`,
                copy.sysMemoryNote(formatBytes(sysData.memory.hostUsedBytes), formatBytes(sysData.memory.hostTotalBytes), formatBytes(sysData.memory.hostAvailableBytes), formatBytes(sysData.memory.nodeRssBytes)),
              ],
              [
                copy.sysStorage,
                `${sysData.storage.usedPct.toFixed(1)}%`,
                copy.sysStorageNote(formatBytes(sysData.storage.availableBytes), formatBytes(sysData.storage.totalBytes), formatBytes(sysData.storage.dbBytes + sysData.storage.walBytes), formatBytes(sysData.storage.backupsBytes), formatBytes(sysData.storage.logsBytes)),
              ],
            ].map(([label, value, note]) => <div className="stats-panel" style={{ marginBottom: 0 }} key={label}><p className="stats-eyebrow">{label}</p><strong className="stats-value">{value}</strong><p>{note}</p></div>)}</div>

            <div className="stats-section-head" style={{ marginTop: '8px' }}>
              <p style={{ margin: 0 }}>
                {copy.sysLast15m(number(sysData.traffic.requestsLast15m), number(sysData.traffic.requestsLast1m), sysData.traffic.p50Ms, sysData.traffic.p95Ms, number(sysData.traffic.errors5xxLast15m), number(sysData.traffic.slowRequestsLast15m))}
                {sysData.watchdog.lastCheckedAt && copy.sysWatchdog(sysData.watchdog.status ?? '', bkkTime(sysData.watchdog.lastCheckedAt, lang))}
              </p>
              <label>{copy.trend}<select value={sysChart} onChange={(e) => { setSysChart(e.target.value as SysChartKey); setSysActive(null); }}>{copy.sysMetricOptions.map(([k, v]) => <option value={k} key={k}>{v}</option>)}</select></label>
            </div>
            {hist.length > 0 && <>
              <div className="stats-chart" style={{ height: '160px' }} role="img" aria-label={copy.sysMetricOptions.find((x) => x[0] === sysChart)?.[1] ?? copy.trend}>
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
              <div className="stats-chart-labels"><span>{hist[0]?.label} {copy.bkk}</span><span>{hist.at(-1)?.label} {copy.bkk} ({copy.minutesRecorded(hist.length)})</span></div>
              <p className="stats-chart-detail" aria-live="polite">{sysActive !== null && hist[sysActive] ? copy.sysSnapshotDetail(hist[sysActive].label, hist[sysActive].nodeCpuPct, hist[sysActive].eventLoopP95Ms, hist[sysActive].hostMemUsedPct, hist[sysActive].reqPerMin, hist[sysActive].p95Ms) : copy.sysSnapshotHover}</p>
            </>}

            {sysData.traffic.slowestRoutes.length > 0 && (
              <details open={sysData.traffic.slowestRoutes.some((r) => r.p95Ms >= 300)}>
                <summary>{copy.slowestRoutesSummary(sysData.traffic.slowestRoutes.length)}</summary>
                <div className="stats-table-wrap">
                  <table>
                    <thead><tr><th scope="col">{copy.route}</th><th scope="col">{copy.requests}</th><th scope="col">5xx</th><th scope="col">&ge;500ms</th><th scope="col">{copy.avg}</th><th scope="col">p95</th><th scope="col">{copy.max}</th></tr></thead>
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
                  <summary>{copy.server5xxSummary(live5xx.length, log5xx.length)}</summary>
                  {total5xx === 0 ? (
                    <p style={{ marginTop: '6px' }}>{copy.no5xxRecorded}</p>
                  ) : (
                    <div className="stats-table-wrap">
                      {live5xx.length > 0 && (
                        <table>
                          <thead><tr><th scope="col">{copy.route}</th><th scope="col">{copy.status}</th><th scope="col">{copy.code}</th><th scope="col">{copy.latency}</th><th scope="col">{copy.timeBkk}</th></tr></thead>
                          <tbody>
                            {live5xx.map((e, idx) => (
                              <tr key={`${e.ts}-${idx}`}>
                                <th scope="row"><code>{e.route}</code></th>
                                <td><span className="stats-badge stats-badge-5xx">{e.status}</span></td>
                                <td><code>{e.errorCode}</code></td>
                                <td>{e.ms} ms</td>
                                <td>{bkkTime(e.ts, lang)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      {log5xx.length > 0 && (
                        <table style={{ marginTop: live5xx.length > 0 ? '14px' : 0 }}>
                          <thead><tr><th scope="col">{copy.loggedErrorCol}</th><th scope="col">{copy.fileCol}</th></tr></thead>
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
                <summary>{copy.recentAlertsSummary(sysData.alerts.recent.length)}</summary>
                <div className="stats-table-wrap">
                  <table>
                    <thead><tr><th scope="col">{copy.alertCol}</th><th scope="col">{copy.severityCol}</th><th scope="col">{copy.startedCol}</th><th scope="col">{copy.resolvedCol}</th></tr></thead>
                    <tbody>
                      {sysData.alerts.recent.map((a) => (
                        <tr key={a.id}>
                          <th scope="row"><strong>{a.title}</strong> — {a.detail}</th>
                          <td><span className={`stats-badge stats-badge-${a.severity}`}>{copy.sysStatus[a.severity]}</span></td>
                          <td>{bkkTime(a.startedAt, lang)}</td>
                          <td>{a.resolvedAt ? bkkTime(a.resolvedAt, lang) : copy.activeLabel}</td>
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

      <section className="stats-panel"><div className="stats-section-head"><h2>{copy.overTime}</h2><label>{copy.metric}<select value={activeChart} onChange={(e) => { setChart(e.target.value as ChartKey); setActive(null); }}>{copy.metricOptions.map(([k, v]) => <option value={k} key={k}>{v}</option>)}</select></label></div>
        {!chartAvailable ? <p>{copy.noMeasuredData}</p> : <><div className="stats-chart" role="img" aria-label={`${copy.metricOptions.find((x) => x[0] === activeChart)?.[1]} (${cadence})`}>
          <div className="stats-axis"><span>{valueLabel(ceiling)}</span><span>0</span></div><svg viewBox="0 0 1000 200" preserveAspectRatio="none"><line x1="0" x2="1000" y1="195" y2="195" stroke="currentColor" opacity=".2" />{chartRows.map((r, i) => { const v = r[activeChart] ?? null; return <rect key={r.period} x={i * 1000 / chartRows.length} y={195 - (v ?? 0) / ceiling * 180} width={Math.max(.3, 1000 / chartRows.length - 1)} height={Math.max(v === null ? 0 : 1, (v ?? 0) / ceiling * 180)} rx="1" fill="var(--accent)" opacity={active === null || active === i ? .9 : .35} onMouseEnter={() => setActive(i)} onClick={() => setActive(i)}><title>{r.period}: {valueLabel(v)}</title></rect>; })}</svg>
        </div><div className="stats-chart-labels"><span>{chartRows[0]?.period}</span><span>{chartRows.at(-1)?.period}</span></div><p className="stats-chart-detail" aria-live="polite">{active !== null && chartRows[active] ? `${chartRows[active].period}: ${valueLabel(chartRows[active][activeChart])}` : copy.chartHover}</p></>}
        <details><summary>{copy.viewExactSeries}</summary><MetricTable rows={chartRows.map((r) => ({ ...r, name: r.period }))} label={copy.periodBkk} copy={copy} /></details>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>{copy.zeroSearchTitle}</h2>
            <p>{copy.zeroSearchDesc}</p>
          </div>
          <label>{copy.searchBox}<select value={surfaceFilter} onChange={(e) => setSurfaceFilter(e.target.value)}><option value="">{copy.allSearchBoxes}</option>{Object.entries(copy.surfaceLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <div className="stats-table-wrap">
          <table>
            <thead><tr><th scope="col">{copy.searchedTerm}</th><th scope="col">{copy.searchBox}</th><th scope="col">{copy.major}</th><th scope="col">{copy.affectedEst}</th><th scope="col">{copy.searchesCol}</th><th scope="col">{copy.lastSeenBkk}</th></tr></thead>
            <tbody>
              {filteredSearches.length ? filteredSearches.map((s) => (
                <tr key={`${s.surface}:${s.query}:${s.major}`}>
                  <th scope="row"><code>{s.query}</code></th>
                  <td>{copy.surfaceLabels[s.surface] ?? s.surface}</td>
                  <td>{labelFor('major', s.major)}</td>
                  <td>{number(s.visitors)}</td>
                  <td>{number(s.occurrences)}</td>
                  <td>{bkkTime(s.lastSeenAt, lang)}</td>
                </tr>
              )) : <tr><td colSpan={6}>{data.collectionEnabled ? copy.noZeroSearches : copy.collectionOffShort}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>{copy.missingDataTitle}</h2>
            <p>{copy.missingDataDesc}</p>
          </div>
          <label>{copy.gapType}<select value={gapFilter} onChange={(e) => setGapFilter(e.target.value)}><option value="">{copy.allGapTypes}</option>{Object.entries(copy.gapLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <div className="stats-table-wrap">
          <table>
            <thead><tr><th scope="col">{copy.course}</th><th scope="col">{copy.missingDataCol}</th><th scope="col">{copy.major}</th><th scope="col">{copy.route}</th><th scope="col">{copy.affectedEst}</th><th scope="col">{copy.hitsCol}</th><th scope="col">{copy.lastSeenBkk}</th></tr></thead>
            <tbody>
              {filteredGaps.length ? filteredGaps.map((g) => (
                <tr key={`${g.gapKind}:${g.route}:${g.major}:${g.course}`}>
                  <th scope="row">{labelFor('course', g.course)}</th>
                  <td>{copy.gapLabels[g.gapKind] ?? g.gapKind}</td>
                  <td>{labelFor('major', g.major)}</td>
                  <td><code>{g.route}</code></td>
                  <td>{number(g.visitors)}</td>
                  <td>{number(g.occurrences)}</td>
                  <td>{bkkTime(g.lastSeenAt, lang)}</td>
                </tr>
              )) : <tr><td colSpan={7}>{data.collectionEnabled ? copy.noMissingData : copy.collectionOffShort}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>{copy.errorHotspotsTitle}</h2>
            <p>{copy.errorHotspotsDescPre}<code>[StudyOS][API_ERROR]</code>{copy.errorHotspotsDescMid}<code>termtrail.err.log</code>{copy.errorHotspotsDescPost}</p>
          </div>
          <label>{copy.severityFilter}<select value={errFilter} onChange={(e) => setErrFilter(e.target.value as 'all' | '5xx' | '4xx')}><option value="all">{copy.all4xx5xx}</option><option value="5xx">{copy.only5xx}</option><option value="4xx">{copy.only4xx}</option></select></label>
        </div>
        <div className="stats-table-wrap">
          <table>
            <thead><tr><th scope="col">{copy.route}</th><th scope="col">{copy.status}</th><th scope="col">{copy.errorCodeCol}</th><th scope="col">{copy.featureCol}</th><th scope="col">{copy.major}</th><th scope="col">{copy.course}</th><th scope="col">{copy.affectedEst}</th><th scope="col">{copy.countCol}</th><th scope="col">{copy.lastSeenBkk}</th></tr></thead>
            <tbody>
              {filteredErrors.length ? filteredErrors.map((e) => (
                <tr key={`${e.method}:${e.route}:${e.statusCode}:${e.errorCode}:${e.major}:${e.course}`}>
                  <th scope="row"><code>{e.method} {e.route}</code></th>
                  <td><span className={`stats-badge ${e.statusCode >= 500 ? 'stats-badge-5xx' : 'stats-badge-4xx'}`}>{e.statusCode}</span></td>
                  <td><code>{e.errorCode}</code></td>
                  <td>{labelFor('feature', e.feature)}</td>
                  <td>{labelFor('major', e.major)}</td>
                  <td>{labelFor('course', e.course)}</td>
                  <td>{number(e.visitors)}</td>
                  <td>{number(e.occurrences)}</td>
                  <td>{bkkTime(e.lastSeenAt, lang)}</td>
                </tr>
              )) : <tr><td colSpan={9}>{data.collectionEnabled ? copy.noErrors : copy.collectionOffShort}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>{copy.crashesTitle}</h2>
            <p>{copy.crashesDescPre}<code>[StudyOS][CLIENT_CRASH]</code>{copy.crashesDescMid}<code>termtrail.err.log</code>.</p>
          </div>
          <label>{copy.platform}<select value={crashPlatform} onChange={(e) => setCrashPlatform(e.target.value)}><option value="">{copy.allPlatforms}</option>{Object.entries(copy.platformLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <div className="stats-table-wrap">
          <table>
            <thead><tr><th scope="col">{copy.errorCol}</th><th scope="col">{copy.kindCol}</th><th scope="col">{copy.screenCol}</th><th scope="col">{copy.locationCol}</th><th scope="col">{copy.platform}</th><th scope="col">{copy.major}</th><th scope="col">{copy.affectedEst}</th><th scope="col">{copy.countCol}</th><th scope="col">{copy.lastSeenBkk}</th></tr></thead>
            <tbody>
              {filteredCrashes.length ? filteredCrashes.map((c) => (
                <tr key={`${c.kind}:${c.screen}:${c.errorName}:${c.location}:${c.platform}:${c.major}`}>
                  <th scope="row"><code>{c.errorName}</code></th>
                  <td>{copy.crashKindLabels[c.kind] ?? c.kind}</td>
                  <td><code>{c.screen}</code></td>
                  <td><code>{c.location}</code></td>
                  <td>{copy.platformLabels[c.platform] ?? c.platform}</td>
                  <td>{labelFor('major', c.major)}</td>
                  <td>{number(c.visitors)}</td>
                  <td>{number(c.occurrences)}</td>
                  <td>{bkkTime(c.lastSeenAt, lang)}</td>
                </tr>
              )) : <tr><td colSpan={9}>{data.collectionEnabled ? copy.noCrashes : copy.collectionOffShort}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <h2>{copy.breakdownTitle}</h2>
          <label>{copy.groupBy}<select value={activeBreakdown} onChange={(e) => setBreakdown(e.target.value)}><option value="major">{copy.major}</option><option value="course">{copy.course}</option><option value="feature">{copy.appFeature}</option></select></label>
        </div>
        <MetricTable rows={(data.breakdowns[activeBreakdown] ?? []).map((r) => ({ ...r, name: labelFor(activeBreakdown, r.name) }))} label={copy.breakdownLabels[activeBreakdown] ?? activeBreakdown} copy={copy} />
        <p>{copy.breakdownNote}</p>
      </section>
      <section className="stats-panel stats-notes"><h2>{copy.notesTitle}</h2><ul>
        <li>{copy.note1}</li>
        <li>{copy.note2(number(total.clientErrors), total.latencyMs === null ? copy.notAvailable : number(total.latencyMs) + ' ms')}</li>
        <li>{copy.note3}</li>
        <li>{copy.note4}</li>
        <li>{copy.note5Pre}<a href={data.pricing.url} target="_blank" rel="noreferrer">{copy.note5Link}</a>{copy.note5Mid(data.pricing.checked, number(total.unpricedCalls))}</li>
        <li>{copy.note6(data.collectionStarted ? bkkFull(data.collectionStarted, lang) : copy.notYet)}</li>
        <li>{copy.note7(number(data.accountsLastSignedIn))}</li>
      </ul><p>{copy.updatedAt(bkkFull(data.generatedAt, lang))}</p></section>
    </>}
  </main>;
}

function MetricTable({ rows, label, copy }: { rows: (Metrics & { name: string })[]; label: string; copy: StatsCopy }) {
  const number = (n: number | null) => n === null ? copy.notCollected : n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  return <div className="stats-table-wrap"><table><thead><tr>{[label, copy.visitorsCol, copy.requests, copy.errors5xxCol, copy.errorRateCol, '4xx', copy.aiCallsCol, copy.inputTokensCol, copy.outputTokensCol, copy.estUsdCol].map((x) => <th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{rows.length ? rows.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td>{number(r.visitors)}</td><td>{number(r.requests)}</td><td>{number(r.errors)}</td><td>{percent(r.errorRate)}</td><td>{number(r.clientErrors)}</td><td>{number(r.aiCalls)}</td><td>{number(r.inputTokens)}</td><td>{number(r.outputTokens)}</td><td>{usd(r.costLow)}–{usd(r.costHigh)}{r.unpricedCalls > 0 ? copy.plusUnpriced : ''}</td></tr>) : <tr><td colSpan={10}>{copy.noRecordsMatch}</td></tr>}</tbody></table></div>;
}
