import StatsDateRange from "../components/StatsDateRange.tsx";
import SystemArchitectureTab from "../components/SystemArchitectureTab.tsx";
import { useEffect, useState } from 'react';
import { withBase } from '../base.ts';
import { ThemeProvider, ThemeToggle } from '../components/ui.tsx';
import { LanguageProvider, LanguageToggle, useT, type Lang } from '../i18n.tsx';
import Logo from '../components/Logo.tsx';
import { statsCopy, type StatsCopy } from './siteStatsCopy.ts';
import './SiteStats.css';

type Metrics = {
  visitors: number | null;
  requests: number;
  errors: number;
  clientErrors: number;
  errorRate: number | null;
  latencyMs: number | null;
  aiCalls: number;
  inputTokens: number;
  outputTokens: number;
  costLow: number;
  costHigh: number;
  unpricedCalls: number;
  loggedInUsers?: number;
  signups?: number;
  totalAccounts?: number;
  active24h?: number;
};
type ErrorHotspot = { method: string; route: string; statusCode: number; errorCode: string; feature: string; major: string; course: string; occurrences: number; visitors: number; lastSeenAt: string };
type MissingDataGap = { gapKind: string; route: string; feature: string; major: string; course: string; occurrences: number; visitors: number; lastSeenAt: string };
type SearchMiss = { surface: string; query: string; major: string; occurrences: number; visitors: number; lastSeenAt: string };
type ClientCrash = { kind: string; screen: string; errorName: string; location: string; platform: string; major: string; occurrences: number; visitors: number; lastSeenAt: string };
type MajorDistRow = { id: string; name_th: string; name_en: string; faculty_th: string; faculty_en: string; campus: 'central' | 'regional'; users: number };
type MajorDistribution = { totalProfiles: number; selectedTotal: number; unsetCount: number; majors: MajorDistRow[] };
type UserInsights = {
  entryYears: { year: string; users: number }[];
  adoption: { totalUsers: number; onboarded: number; withCourses: number; withPassed: number; withStudyPlan: number; withCalendarSync: number; withPush: number; withRetakes: number; withEtesting: number };
  topCourses: { code: string; name_th: string; name_en: string; students: number; summaries: number; quizBanks: number }[];
};
type PlatformCounts = {
  total: number;
  iosApp: number;
  iosAppGoogle: number;
  iosAppApple: number;
  iosWeb: number;
  androidApp: number;
  androidWeb: number;
  desktopWeb: number;
};
type DailyPlatformCounts = PlatformCounts & { date: string };
type SignInPlatforms = {
  inRange: PlatformCounts;
  allTime: PlatformCounts;
  daily: DailyPlatformCounts[];
  linkedAccounts: { total: number; google: number; apple: number; both: number };
};
type SupportBucketCounts = { under1m: number; m1to5: number; m5to15: number; m15to60: number; over60m: number };
type SupportMessageTypes = { text: number; image: number; sticker: number; video: number; other: number };
type SupportDeploySummary = { total: number; pending: number; inProgress: number; done: number; needsReview: number; stuck?: number; avgDeploySec: number | null; byKind: Record<string, number> };
type SupportWindowStats = {
  contacts: number;
  open: number;
  replied: number;
  resolved: number;
  resolutionRate: number | null;
  handledRate: number | null;
  inboundMessages: number;
  outboundReplies: number;
  autoAcks: number;
  turnsResolved: number;
  avgResolutionSec: number | null;
  medianResolutionSec: number | null;
  avgFirstReplySec: number | null;
  medianFirstReplySec: number | null;
  slaUnder1mRate: number | null;
  slaUnder5mRate: number | null;
  singleTurnRate: number | null;
  multiTurnContacts: number;
  avgInboundPerContact: number | null;
  speedBuckets: SupportBucketCounts;
  messageTypes: SupportMessageTypes;
  hourlyBkk: number[];
  deployments: SupportDeploySummary;
  needsEscalation: number;
  staleOpen: number;
  awaitingFollowUp: number;
  queueNeedsReview: number;
  stuckTickets?: number;
};
type CustomerSupportReport = {
  inRange: SupportWindowStats;
  allTime: SupportWindowStats;
  series: {
    period: string;
    contacts: number;
    resolvedTurns: number;
    inboundMessages: number;
    avgFirstReplySec: number | null;
    avgResolutionSec: number | null;
  }[];
};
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
      storage: { mountPath: string; totalBytes: number; usedBytes: number; availableBytes: number; rawAvailableBytes?: number; purgeableBytes?: number; usedPct: number; dbBytes: number; walBytes: number; backupsBytes: number; uploadsBytes: number; logsBytes: number };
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
  majorDistribution?: MajorDistribution;
  userInsights?: UserInsights;
  signInPlatforms?: SignInPlatforms;
  customerSupport?: CustomerSupportReport;
  accountsLastSignedIn: number; generatedAt: string; pricing: { url: string; checked: string };
};

type StatsTab = 'user' | 'support' | 'performance' | 'system';
type MajorView = 'top' | 'faculty' | 'campus';
type SysChartKey = 'nodeCpuPct' | 'eventLoopP95Ms' | 'hostCpuPct' | 'hostMemUsedPct' | 'reqPerMin' | 'p95Ms';

const today = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const percent = (n: number | null) => n === null ? '—' : (n * 100).toFixed(2) + '%';
const pct1 = (n: number, denom: number) => denom > 0 ? ((n / denom) * 100).toFixed(1) + '%' : '0.0%';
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

function formatDuration(seconds: number | null, lang: Lang): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—';
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (lang === 'th') {
    if (h > 0) return `${h} ชม. ${m} นาที`;
    if (m > 0) return rem > 0 ? `${m} นาที ${rem} วิ` : `${m} นาที`;
    return `${s} วิ`;
  }
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  return `${s}s`;
}

const FACULTY_PALETTE = ['#4f46e5', '#0d9488', '#d97706', '#db2777', '#2563eb', '#7c3aed', '#059669', '#ea580c', '#64748b'];

export default function SiteStats() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <Dashboard />
      </LanguageProvider>
    </ThemeProvider>
  );
}

function KpiTimeSeriesCard({
  label,
  value,
  note,
  points,
  formatVal,
  kind = 'bar',
  accentColor = 'var(--accent)',
  hoverHint,
  noDataText,
  available = true,
}: {
  label: string;
  value: string;
  note: string;
  points: { period: string; value: number | null; extra?: string }[];
  formatVal: (v: number | null) => string;
  kind?: 'bar' | 'area';
  accentColor?: string;
  hoverHint: string;
  noDataText: string;
  available?: boolean;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const nums = points.map((p) => p.value ?? 0);
  const maxVal = Math.max(...nums, 0);
  const minVal = kind === 'area' && nums.length > 1 ? Math.min(...nums) : 0;
  const domainMin = kind === 'area' && maxVal > minVal ? Math.max(0, Math.floor(minVal * 0.95)) : 0;
  const domainSpan = Math.max(maxVal - domainMin, kind === 'bar' ? 1e-9 : 1);
  const ceiling = maxVal > 0 ? maxVal : 1;

  const activePoint = hovered !== null && points[hovered] ? points[hovered] : null;
  const n = Math.max(points.length, 1);

  return (
    <section className="stats-kpi-card">
      <div className="stats-kpi-head">
        <div style={{ minWidth: 0 }}>
          <p className="stats-eyebrow">{label}</p>
          <strong className="stats-value">{value}</strong>
        </div>
      </div>
      <p className="stats-kpi-note">{note}</p>
      {!available || points.length === 0 ? (
        <p style={{ marginTop: 'auto', fontSize: '13px' }}>{noDataText}</p>
      ) : (
        <>
          <div className="stats-mini-chart" role="img" aria-label={label}>
            <div className="stats-mini-axis">
              <span>{formatVal(maxVal)}</span>
              <span>{formatVal(domainMin)}</span>
            </div>
            <svg viewBox="0 0 400 104" preserveAspectRatio="none" onMouseLeave={() => setHovered(null)}>
              <line x1="0" x2="400" y1="98" y2="98" stroke="currentColor" opacity=".18" />
              <line x1="0" x2="400" y1="50" y2="50" stroke="currentColor" opacity=".08" strokeDasharray="3 3" />
              {kind === 'area' && points.length > 1 ? (() => {
                const coords = points.map((p, i) => {
                  const x = (i / (points.length - 1)) * 400;
                  const y = 96 - ((Math.max(p.value ?? 0, domainMin) - domainMin) / domainSpan) * 88;
                  return { x, y };
                });
                const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
                const areaPath = `${linePath} L400,98 L0,98 Z`;
                const sliceW = 400 / points.length;
                return (
                  <>
                    <path d={areaPath} fill={accentColor} opacity=".16" />
                    <path d={linePath} fill="none" stroke={accentColor} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                    {hovered !== null && coords[hovered] && (
                      <>
                        <line x1={coords[hovered].x} x2={coords[hovered].x} y1="6" y2="98" stroke={accentColor} strokeWidth="1" opacity=".45" vectorEffect="non-scaling-stroke" />
                        <circle cx={coords[hovered].x} cy={coords[hovered].y} r="4" fill={accentColor} />
                      </>
                    )}
                    {points.map((p, i) => (
                      <rect
                        key={p.period}
                        x={i * sliceW}
                        y="0"
                        width={sliceW}
                        height="104"
                        fill="transparent"
                        onMouseEnter={() => setHovered(i)}
                        onClick={() => setHovered(i)}
                      >
                        <title>{p.period}: {formatVal(p.value)}{p.extra ? ` (${p.extra})` : ''}</title>
                      </rect>
                    ))}
                  </>
                );
              })() : (
                points.map((p, i) => {
                  const v = p.value ?? 0;
                  const ratio = maxVal > 0 ? v / ceiling : 0;
                  const h = p.value === null ? 0 : Math.max(v > 0 ? 3 : 1, ratio * 90);
                  const w = Math.max(1.2, 400 / n - 1.5);
                  const x = (i * 400) / n + 0.5;
                  return (
                    <g key={p.period} onMouseEnter={() => setHovered(i)} onClick={() => setHovered(i)}>
                      <rect x={(i * 400) / n} y="0" width={400 / n} height="104" fill="transparent" />
                      <rect
                        x={x}
                        y={98 - h}
                        width={w}
                        height={h}
                        rx="1.5"
                        fill={accentColor}
                        opacity={hovered === null || hovered === i ? (v > 0 ? 0.92 : 0.22) : 0.32}
                      />
                      <title>{p.period}: {formatVal(p.value)}{p.extra ? ` (${p.extra})` : ''}</title>
                    </g>
                  );
                })
              )}
            </svg>
          </div>
          <div className="stats-mini-footer">
            <span>{points[0]?.period}</span>
            <span>{points.at(-1)?.period}</span>
          </div>
          <div className="stats-mini-detail" aria-live="polite">
            {activePoint
              ? `${activePoint.period}: ${formatVal(activePoint.value)}${activePoint.extra ? ` · ${activePoint.extra}` : ''}`
              : hoverHint}
          </div>
        </>
      )}
    </section>
  );
}

function PlatformSignInsSection({
  platforms,
  copy,
  number,
}: {
  platforms: SignInPlatforms;
  copy: StatsCopy;
  number: (n: number) => string;
}) {
  const [scope, setScope] = useState<'inRange' | 'allTime'>(() => (platforms.inRange.total > 0 ? 'inRange' : 'allTime'));
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);
  const [trendMode, setTrendMode] = useState<'share' | 'volume'>('share');
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const counts = scope === 'inRange' ? platforms.inRange : platforms.allTime;
  const slices = [
    {
      key: 'iosApp',
      label: copy.platformsIosApp,
      sub: counts.iosApp > 0 ? copy.platformsIosAppSub(number(counts.iosAppGoogle), number(counts.iosAppApple)) : '',
      value: counts.iosApp,
      color: '#6366f1',
    },
    { key: 'iosWeb', label: copy.platformsIosWeb, sub: '', value: counts.iosWeb, color: '#0ea5e9' },
    ...(counts.androidApp > 0 || platforms.allTime.androidApp > 0
      ? [{ key: 'androidApp', label: copy.platformsAndroidApp, sub: '', value: counts.androidApp, color: '#14b8a6' }]
      : []),
    { key: 'androidWeb', label: copy.platformsAndroidWeb, sub: '', value: counts.androidWeb, color: '#10b981' },
    { key: 'desktopWeb', label: copy.platformsDesktop, sub: '', value: counts.desktopWeb, color: '#f59e0b' },
  ];

  const radius = 66;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const arcs = slices.map((s) => {
    const frac = counts.total > 0 ? s.value / counts.total : 0;
    const len = frac * circumference;
    const arc = { ...s, frac, len, dashOffset: -offset };
    offset += len;
    return arc;
  });

  const activeSlice = slices.find((s) => s.key === hoveredSlice) ?? null;
  const recentDays = platforms.daily.slice(-14);
  const maxDayTotal = Math.max(...recentDays.map((d) => d.total), 1);
  const activeDay = recentDays.find((d) => d.date === hoveredDay) ?? recentDays[recentDays.length - 1] ?? null;

  const shortDate = (iso: string) => {
    const parts = iso.split('-');
    return parts.length === 3 ? `${Number(parts[2])}/${Number(parts[1])}` : iso;
  };

  return (
    <div className="stats-two-col">
      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>{copy.platformsTitle}</h2>
            <p>{copy.platformsDesc}</p>
          </div>
          <div className="stats-segmented" role="group" aria-label={copy.platformsTitle}>
            <button type="button" aria-pressed={scope === 'inRange'} onClick={() => setScope('inRange')}>{copy.platformsRange}</button>
            <button type="button" aria-pressed={scope === 'allTime'} onClick={() => setScope('allTime')}>{copy.platformsAllTime}</button>
          </div>
        </div>

        {counts.total === 0 ? (
          <p className="stats-kpi-note" style={{ marginTop: 14 }}>{copy.platformsEmpty}</p>
        ) : (
          <div className="stats-donut-layout">
            <div className="stats-donut-wrap">
              <svg viewBox="0 0 176 176" width="176" height="176" role="img" aria-label={copy.platformsTitle}>
                <circle cx="88" cy="88" r={radius} fill="none" stroke="var(--bg-base)" strokeWidth="22" />
                <g transform="rotate(-90 88 88)">
                  {arcs.map((a) => a.len > 0 && (
                    <circle
                      key={a.key}
                      cx="88"
                      cy="88"
                      r={radius}
                      fill="none"
                      stroke={a.color}
                      strokeWidth={hoveredSlice === a.key ? 26 : 22}
                      strokeDasharray={`${Math.max(0, a.len - 1.2)} ${circumference}`}
                      strokeDashoffset={a.dashOffset}
                      style={{ transition: 'stroke-width .15s ease, opacity .15s ease', opacity: hoveredSlice && hoveredSlice !== a.key ? 0.45 : 1, cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredSlice(a.key)}
                      onMouseLeave={() => setHoveredSlice(null)}
                    />
                  ))}
                </g>
              </svg>
              <div className="stats-donut-center">
                {activeSlice ? (
                  <>
                    <strong>{pct1(activeSlice.value, counts.total)}</strong>
                    <span>{activeSlice.label} ({number(activeSlice.value)})</span>
                  </>
                ) : (
                  <>
                    <strong>{number(counts.total)}</strong>
                    <span>{copy.platformsSignIns}</span>
                  </>
                )}
              </div>
            </div>

            <div className="stats-donut-legend">
              {slices.map((s) => (
                <div
                  key={s.key}
                  className="stats-legend-row"
                  data-active={hoveredSlice === s.key}
                  onMouseEnter={() => setHoveredSlice(s.key)}
                  onMouseLeave={() => setHoveredSlice(null)}
                >
                  <span className="stats-legend-dot" style={{ background: s.color }} />
                  <div className="stats-legend-label">
                    <strong>{s.label}</strong>
                    {s.sub && <span>{s.sub}</span>}
                  </div>
                  <div className="stats-legend-val">
                    <strong>{number(s.value)}</strong>
                    <span>({pct1(s.value, counts.total)})</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="stats-footer-row">
          <span>
            {copy.platformsLinkedFooter(
              number(platforms.linkedAccounts.apple),
              number(platforms.linkedAccounts.google),
              number(platforms.linkedAccounts.total),
            )}
          </span>
        </div>
      </section>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>{copy.platformsTrendTitle}</h2>
            <p>{copy.platformsTrendDesc}</p>
          </div>
          <div className="stats-segmented" role="group" aria-label={copy.platformsTrendTitle}>
            <button type="button" aria-pressed={trendMode === 'share'} onClick={() => setTrendMode('share')}>{copy.platformsModeShare}</button>
            <button type="button" aria-pressed={trendMode === 'volume'} onClick={() => setTrendMode('volume')}>{copy.platformsModeVolume}</button>
          </div>
        </div>

        {recentDays.length === 0 ? (
          <p className="stats-kpi-note" style={{ marginTop: 14 }}>{copy.platformsEmpty}</p>
        ) : (
          <>
            <div className="stats-stacked-chart" role="img" aria-label={copy.platformsTrendTitle}>
              {recentDays.map((d) => {
                const barHeightPct = trendMode === 'share' ? 100 : Math.max(4, (d.total / maxDayTotal) * 100);
                const segs = [
                  { key: 'iosApp', val: d.iosApp, color: '#6366f1' },
                  { key: 'iosWeb', val: d.iosWeb, color: '#0ea5e9' },
                  { key: 'androidApp', val: d.androidApp, color: '#14b8a6' },
                  { key: 'androidWeb', val: d.androidWeb, color: '#10b981' },
                  { key: 'desktopWeb', val: d.desktopWeb, color: '#f59e0b' },
                ];
                return (
                  <div
                    key={d.date}
                    className="stats-stacked-col"
                    data-active={activeDay?.date === d.date}
                    onMouseEnter={() => setHoveredDay(d.date)}
                    onClick={() => setHoveredDay(d.date)}
                  >
                    <div style={{ height: 144, width: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                      <div className="stats-stacked-bar" style={{ height: `${barHeightPct}%`, flex: 'none' }}>
                        {segs.map((seg) => seg.val > 0 && (
                          <div
                            key={seg.key}
                            className="stats-stacked-seg"
                            style={{ height: `${(seg.val / d.total) * 100}%`, background: seg.color }}
                          />
                        ))}
                      </div>
                    </div>
                    <span className="stats-stacked-date">{shortDate(d.date)}</span>
                  </div>
                );
              })}
            </div>

            <div className="stats-stacked-detail">
              {activeDay ? (
                <>
                  <strong>{activeDay.date}</strong> ({number(activeDay.total)}):{' '}
                  {copy.platformsIosApp} <strong>{number(activeDay.iosApp)}</strong> ({pct1(activeDay.iosApp, activeDay.total)}) ·{' '}
                  {copy.platformsIosWeb} {number(activeDay.iosWeb)} ·{' '}
                  {copy.platformsAndroidWeb} {number(activeDay.androidWeb + activeDay.androidApp)} ·{' '}
                  {copy.platformsDesktop} {number(activeDay.desktopWeb)}
                </>
              ) : copy.platformsTrendHover}
            </div>

            <details>
              <summary>{copy.platformsDailyTable}</summary>
              <div className="stats-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{copy.platformsColDate}</th>
                      <th scope="col">{copy.platformsIosApp}</th>
                      <th scope="col">{copy.platformsIosWeb}</th>
                      <th scope="col">{copy.platformsAndroidWeb}</th>
                      <th scope="col">{copy.platformsDesktop}</th>
                      <th scope="col">{copy.platformsColTotal}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...platforms.daily].reverse().map((d) => (
                      <tr key={d.date}>
                        <th scope="row">{d.date}</th>
                        <td>{number(d.iosApp)} ({pct1(d.iosApp, d.total)})</td>
                        <td>{number(d.iosWeb)}</td>
                        <td>{number(d.androidWeb + d.androidApp)}</td>
                        <td>{number(d.desktopWeb)}</td>
                        <td><strong>{number(d.total)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </section>
    </div>
  );
}

function CustomerSupportSection({
  support,
  copy,
  lang,
  number,
}: {
  support: CustomerSupportReport;
  copy: StatsCopy;
  lang: Lang;
  number: (n: number | null) => string;
}) {
  const [scope, setScope] = useState<'inRange' | 'allTime'>(() => (support.inRange.contacts > 0 ? 'inRange' : 'allTime'));
  const [hoveredStatus, setHoveredStatus] = useState<string | null>(null);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const w = scope === 'inRange' ? support.inRange : support.allTime;
  const pct = (n: number | null) => (n === null ? '—' : (n * 100).toFixed(1) + '%');
  const dur = (sec: number | null) => formatDuration(sec, lang);
  const queuedDeploys = w.deployments.pending + w.deployments.inProgress;

  // Ticket status donut
  const statusSlices = [
    { key: 'resolved', label: copy.supportStatusResolved, value: w.resolved, color: '#10b981' },
    { key: 'replied', label: copy.supportStatusReplied, value: w.replied, color: '#f59e0b' },
    { key: 'open', label: copy.supportStatusOpen, value: w.open, color: '#ef4444' },
  ];
  const radius = 66;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const statusArcs = statusSlices.map((s) => {
    const frac = w.contacts > 0 ? s.value / w.contacts : 0;
    const len = frac * circumference;
    const arc = { ...s, frac, len, dashOffset: -offset };
    offset += len;
    return arc;
  });
  const activeStatus = statusSlices.find((s) => s.key === hoveredStatus) ?? null;

  // Resolution speed buckets
  const speedRows = [
    { key: 'under1m', label: copy.supportSpeedBuckets.under1m, count: w.speedBuckets.under1m, color: '#10b981' },
    { key: 'm1to5', label: copy.supportSpeedBuckets.m1to5, count: w.speedBuckets.m1to5, color: '#0d9488' },
    { key: 'm5to15', label: copy.supportSpeedBuckets.m5to15, count: w.speedBuckets.m5to15, color: '#3b82f6' },
    { key: 'm15to60', label: copy.supportSpeedBuckets.m15to60, count: w.speedBuckets.m15to60, color: '#f59e0b' },
    { key: 'over60m', label: copy.supportSpeedBuckets.over60m, count: w.speedBuckets.over60m, color: '#ef4444' },
  ];
  const speedMax = Math.max(...speedRows.map((r) => r.count), 1);
  const speedTotal = Math.max(w.turnsResolved, 1);

  // Peak hours (Bangkok time, 00..23)
  const hourly = w.hourlyBkk.length === 24 ? w.hourlyBkk : Array<number>(24).fill(0);
  const maxHourVal = Math.max(...hourly, 1);
  const totalHourly = hourly.reduce((a, b) => a + b, 0);
  let peakHourIdx = 0;
  for (let i = 1; i < hourly.length; i++) {
    if (hourly[i] > hourly[peakHourIdx]) peakHourIdx = i;
  }
  const fmtHour = (h: number) => `${String(h).padStart(2, '0')}:00`;

  // Message mix
  const msgMixRows = [
    { key: 'text', label: copy.supportMsgTypes.text, count: w.messageTypes.text, color: '#4f46e5' },
    { key: 'image', label: copy.supportMsgTypes.image, count: w.messageTypes.image, color: '#0ea5e9' },
    { key: 'sticker', label: copy.supportMsgTypes.sticker, count: w.messageTypes.sticker, color: '#f59e0b' },
    { key: 'video', label: copy.supportMsgTypes.video, count: w.messageTypes.video, color: '#db2777' },
    ...(w.messageTypes.other > 0 ? [{ key: 'other', label: copy.supportMsgTypes.other, count: w.messageTypes.other, color: '#64748b' }] : []),
  ];
  const msgMixTotal = Math.max(msgMixRows.reduce((s, r) => s + r.count, 0), 1);
  const msgMixMax = Math.max(...msgMixRows.map((r) => r.count), 1);

  const deployKinds = Object.entries(w.deployments.byKind).sort((a, b) => b[1] - a[1]);
  const deployShare = w.contacts > 0 ? w.deployments.total / w.contacts : null;

  return (
    <>
      <section className="stats-panel">
        <div className="stats-support-head">
          <div>
            <h2>{copy.supportTitle}</h2>
            <p>{copy.supportDesc}</p>
          </div>
          <div className="stats-segmented" role="group" aria-label={copy.supportTitle}>
            <button type="button" aria-pressed={scope === 'inRange'} onClick={() => setScope('inRange')}>{copy.supportScopeRange}</button>
            <button type="button" aria-pressed={scope === 'allTime'} onClick={() => setScope('allTime')}>{copy.supportScopeAllTime}</button>
          </div>
        </div>

        <div className="stats-kpi-grid-3" style={{ marginBottom: 0 }}>
          <div className="stats-panel" style={{ background: 'var(--bg-base)' }}>
            <p className="stats-eyebrow">{copy.supportContactCount}</p>
            <strong className="stats-value">{number(w.contacts)}</strong>
            <p className="stats-kpi-note">
              {copy.supportContactNote(
                number(w.replied),
                number(w.open),
                number(w.inboundMessages),
                number(w.outboundReplies),
              )}
            </p>
          </div>

          <div className="stats-panel" style={{ background: 'var(--bg-base)' }}>
            <p className="stats-eyebrow">{copy.supportResolutionRate}</p>
            <strong className="stats-value" style={{ color: w.resolutionRate !== null && w.resolutionRate >= 0.8 ? '#10b981' : undefined }}>
              {pct(w.resolutionRate)}
            </strong>
            <p className="stats-kpi-note">
              {copy.supportResolutionNote(number(w.resolved), number(w.contacts), pct(w.handledRate), pct(w.singleTurnRate))}
            </p>
          </div>

          <div className="stats-panel" style={{ background: 'var(--bg-base)' }}>
            <p className="stats-eyebrow">{copy.supportAvgResolution}</p>
            <strong className="stats-value">{dur(w.avgResolutionSec)}</strong>
            <p className="stats-kpi-note">
              {copy.supportAvgResolutionNote(dur(w.medianResolutionSec), number(w.turnsResolved), pct(w.slaUnder5mRate))}
            </p>
          </div>

          <div className="stats-panel" style={{ background: 'var(--bg-base)' }}>
            <p className="stats-eyebrow">{copy.supportAvgFirstReply}</p>
            <strong className="stats-value">{dur(w.avgFirstReplySec)}</strong>
            <p className="stats-kpi-note">
              {copy.supportAvgFirstReplyNote(dur(w.medianFirstReplySec), pct(w.slaUnder1mRate))}
            </p>
          </div>

          <div className="stats-panel" style={{ background: 'var(--bg-base)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <p className="stats-eyebrow">{copy.supportEscalations}</p>
              <span className={`stats-badge ${w.needsEscalation === 0 ? 'stats-badge-healthy' : w.staleOpen > 0 ? 'stats-badge-critical' : 'stats-badge-degraded'}`}>
                {w.needsEscalation === 0 ? 'OK' : `${number(w.needsEscalation)}`}
              </span>
            </div>
            <strong className="stats-value" style={{ color: w.needsEscalation === 0 ? '#10b981' : w.staleOpen > 0 ? '#dc2626' : '#d97706' }}>
              {number(w.needsEscalation)}
            </strong>
            <p className="stats-kpi-note">
              {w.needsEscalation === 0
                ? copy.supportEscalationsAllClear
                : copy.supportEscalationsNote(number(w.staleOpen), number(w.queueNeedsReview), number(w.stuckTickets ?? 0))}
            </p>
          </div>

          <div className="stats-panel" style={{ background: 'var(--bg-base)' }}>
            <p className="stats-eyebrow">{copy.supportDeployments}</p>
            <strong className="stats-value">{number(w.deployments.total)}</strong>
            <p className="stats-kpi-note">
              {w.deployments.total === 0
                ? copy.supportDeploymentsEmpty
                : copy.supportDeploymentsNote(
                    number(w.deployments.done),
                    number(queuedDeploys),
                    number(w.deployments.needsReview),
                    w.deployments.avgDeploySec !== null ? dur(w.deployments.avgDeploySec) : '',
                  )}
            </p>
          </div>
        </div>
      </section>

      <div className="stats-kpi-grid">
        <KpiTimeSeriesCard
          label={copy.supportVolumeChartTitle}
          value={number(support.inRange.contacts)}
          note={copy.supportVolumeChartNote(number(support.inRange.inboundMessages), number(support.inRange.turnsResolved))}
          points={support.series.map((r) => ({
            period: r.period,
            value: r.contacts,
            extra: `${number(r.inboundMessages)} ${copy.supportColInbound.toLowerCase()}`,
          }))}
          formatVal={number}
          kind="bar"
          accentColor="#4f46e5"
          hoverHint={copy.kpiHoverHint}
          noDataText={copy.supportEmpty}
        />
        <KpiTimeSeriesCard
          label={copy.supportSpeedChartTitle}
          value={dur(support.inRange.avgResolutionSec)}
          note={copy.supportSpeedChartNote(dur(support.inRange.avgFirstReplySec), dur(support.inRange.avgResolutionSec))}
          points={support.series.map((r) => ({
            period: r.period,
            value: r.avgResolutionSec,
            extra: r.avgFirstReplySec !== null ? `${copy.supportColFirstReply}: ${dur(r.avgFirstReplySec)}` : undefined,
          }))}
          formatVal={(v) => dur(v)}
          kind="bar"
          accentColor="#0d9488"
          hoverHint={copy.kpiHoverHint}
          noDataText={copy.supportEmpty}
        />
      </div>

      <div className="stats-two-col">
        <section className="stats-panel">
          <h2>{copy.supportStatusTitle}</h2>
          <p>{copy.supportStatusDesc}</p>
          {w.contacts === 0 ? (
            <p className="stats-kpi-note" style={{ marginTop: 14 }}>{copy.supportEmpty}</p>
          ) : (
            <div className="stats-donut-layout">
              <div className="stats-donut-wrap">
                <svg viewBox="0 0 176 176" width="176" height="176" role="img" aria-label={copy.supportStatusTitle}>
                  <circle cx="88" cy="88" r={radius} fill="none" stroke="var(--bg-base)" strokeWidth="22" />
                  <g transform="rotate(-90 88 88)">
                    {statusArcs.map((a) => a.len > 0 && (
                      <circle
                        key={a.key}
                        cx="88"
                        cy="88"
                        r={radius}
                        fill="none"
                        stroke={a.color}
                        strokeWidth={hoveredStatus === a.key ? 26 : 22}
                        strokeDasharray={`${Math.max(0, a.len - 1.2)} ${circumference}`}
                        strokeDashoffset={a.dashOffset}
                        style={{ transition: 'stroke-width .15s ease, opacity .15s ease', opacity: hoveredStatus && hoveredStatus !== a.key ? 0.45 : 1, cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredStatus(a.key)}
                        onMouseLeave={() => setHoveredStatus(null)}
                      />
                    ))}
                  </g>
                </svg>
                <div className="stats-donut-center">
                  {activeStatus ? (
                    <>
                      <strong>{pct1(activeStatus.value, w.contacts)}</strong>
                      <span>{activeStatus.label} ({number(activeStatus.value)})</span>
                    </>
                  ) : (
                    <>
                      <strong>{number(w.contacts)}</strong>
                      <span>{copy.supportStatusContacts}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="stats-donut-legend">
                {statusSlices.map((s) => (
                  <div
                    key={s.key}
                    className="stats-legend-row"
                    data-active={hoveredStatus === s.key}
                    onMouseEnter={() => setHoveredStatus(s.key)}
                    onMouseLeave={() => setHoveredStatus(null)}
                  >
                    <span className="stats-legend-dot" style={{ background: s.color }} />
                    <div className="stats-legend-label">
                      <strong>{s.label}</strong>
                    </div>
                    <div className="stats-legend-val">
                      <strong>{number(s.value)}</strong>
                      <span>({pct1(s.value, w.contacts)})</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="stats-footer-row">
            <span>{copy.supportFcrFooter(pct(w.singleTurnRate), number(w.multiTurnContacts))}</span>
          </div>
        </section>

        <section className="stats-panel">
          <h2>{copy.supportSpeedDistTitle}</h2>
          <p>{copy.supportSpeedDistDesc}</p>
          {w.turnsResolved === 0 ? (
            <p className="stats-kpi-note" style={{ marginTop: 14 }}>{copy.supportEmpty}</p>
          ) : (
            <div className="stats-hbar-list">
              {speedRows.map((row) => (
                <div className="stats-hbar-row" key={row.key}>
                  <div className="stats-hbar-label"><div className="stats-hbar-title">{row.label}</div></div>
                  <div className="stats-hbar-track">
                    <div className="stats-hbar-fill" style={{ width: `${Math.max(row.count > 0 ? 2 : 0, (row.count / speedMax) * 100)}%`, background: row.color }} />
                  </div>
                  <div className="stats-hbar-num">
                    <strong>{number(row.count)}</strong>
                    <span>({pct1(row.count, speedTotal)})</span>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="stats-footer-row">
            <span>{copy.supportSpeedFooter(pct(w.slaUnder1mRate), pct(w.slaUnder5mRate))}</span>
          </div>
        </section>
      </div>

      <div className="stats-two-col">
        <section className="stats-panel">
          <h2>{copy.supportPeakHoursTitle}</h2>
          <p>{copy.supportPeakHoursDesc}</p>
          {totalHourly === 0 ? (
            <p className="stats-kpi-note" style={{ marginTop: 14 }}>{copy.supportEmpty}</p>
          ) : (
            <>
              <div className="stats-hour-chart" role="img" aria-label={copy.supportPeakHoursTitle}>
                {hourly.map((count, h) => {
                  const isPeak = count > 0 && count === hourly[peakHourIdx];
                  const barPct = count > 0 ? Math.max(6, (count / maxHourVal) * 100) : 2;
                  return (
                    <div
                      key={h}
                      className="stats-hour-col"
                      data-active={hoveredHour === h}
                      onMouseEnter={() => setHoveredHour(h)}
                      onMouseLeave={() => setHoveredHour(null)}
                      onClick={() => setHoveredHour(h)}
                      title={`${fmtHour(h)} BKK: ${number(count)}`}
                    >
                      <div
                        className="stats-hour-bar"
                        style={{
                          height: `${barPct}%`,
                          background: isPeak ? '#f59e0b' : 'var(--accent)',
                          opacity: count === 0 ? 0.16 : hoveredHour === null || hoveredHour === h ? 0.92 : 0.4,
                        }}
                      />
                      <span className="stats-hour-label">{h % 3 === 0 ? String(h).padStart(2, '0') : ''}</span>
                    </div>
                  );
                })}
              </div>
              <div className="stats-stacked-detail" aria-live="polite">
                {hoveredHour !== null
                  ? <strong>{copy.supportHourDetail(fmtHour(hoveredHour), number(hourly[hoveredHour]), pct1(hourly[hoveredHour], totalHourly))}</strong>
                  : copy.supportPeakHoursHover}
              </div>
              <div className="stats-footer-row">
                <span>{copy.supportPeakHoursSummary(fmtHour(peakHourIdx), number(hourly[peakHourIdx]))}</span>
              </div>
            </>
          )}
        </section>

        <section className="stats-panel">
          <h2>{copy.supportQualityTitle}</h2>
          <p>{copy.supportQualityDesc}</p>

          <div className="stats-subhead">{copy.supportMsgMixHeading}</div>
          <div className="stats-hbar-list" style={{ marginTop: 8 }}>
            {msgMixRows.map((row) => (
              <div className="stats-hbar-row" key={row.key}>
                <div className="stats-hbar-label"><div className="stats-hbar-title">{row.label}</div></div>
                <div className="stats-hbar-track">
                  <div className="stats-hbar-fill" style={{ width: `${Math.max(row.count > 0 ? 2 : 0, (row.count / msgMixMax) * 100)}%`, background: row.color }} />
                </div>
                <div className="stats-hbar-num">
                  <strong>{number(row.count)}</strong>
                  <span>({pct1(row.count, msgMixTotal)})</span>
                </div>
              </div>
            ))}
          </div>

          <div className="stats-subhead">{copy.supportSignalsHeading}</div>
          <div className="stats-signal-list">
            <div className="stats-signal-row">
              <span>{copy.supportSignalSingleTurn}</span>
              <strong>{pct(w.singleTurnRate)}</strong>
            </div>
            <div className="stats-signal-row">
              <span>{copy.supportSignalMultiTurn}</span>
              <strong>{number(w.multiTurnContacts)} ({pct1(w.multiTurnContacts, Math.max(w.contacts, 1))})</strong>
            </div>
            <div className="stats-signal-row">
              <span>{copy.supportSignalMsgsPerContact}</span>
              <strong>{w.avgInboundPerContact !== null ? String(w.avgInboundPerContact) : '—'}</strong>
            </div>
            <div className="stats-signal-row">
              <span>{copy.supportSignalAutoAck}</span>
              <strong>{number(w.autoAcks)}</strong>
            </div>
            <div className="stats-signal-row">
              <span>{copy.supportSignalDeployShare}</span>
              <strong>{number(w.deployments.total)} ({pct(deployShare)})</strong>
            </div>
          </div>

          {deployKinds.length > 0 && (
            <>
              <div className="stats-subhead">{copy.supportDeployKindsHeading}</div>
              <div className="stats-signal-list">
                {deployKinds.map(([kind, count]) => (
                  <div className="stats-signal-row" key={kind}>
                    <span>{copy.supportDeployKindLabels[kind] ?? kind}</span>
                    <strong>{number(count)}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <section className="stats-panel">
        <details>
          <summary>{copy.supportSeriesTable}</summary>
          <div className="stats-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{copy.periodBkk}</th>
                  <th scope="col">{copy.supportColContacts}</th>
                  <th scope="col">{copy.supportColInbound}</th>
                  <th scope="col">{copy.supportColTurns}</th>
                  <th scope="col">{copy.supportColFirstReply}</th>
                  <th scope="col">{copy.supportColResolution}</th>
                </tr>
              </thead>
              <tbody>
                {support.series.map((r) => (
                  <tr key={r.period}>
                    <th scope="row">{r.period}</th>
                    <td>{number(r.contacts)}</td>
                    <td>{number(r.inboundMessages)}</td>
                    <td>{number(r.resolvedTurns)}</td>
                    <td>{dur(r.avgFirstReplySec)}</td>
                    <td>{dur(r.avgResolutionSec)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </>
  );
}

function Dashboard() {
  const { t, lang } = useT();
  const copy = statsCopy(lang);
  const number = (n: number | null) => n === null ? copy.notCollected : n.toLocaleString('en-US', { maximumFractionDigits: 0 });

  const [tab, setTab] = useState<StatsTab>('user');
  const [start, setStart] = useState(today), [end, setEnd] = useState(today), [windowMode, setWindowMode] = useState<'24h' | null>(null), [cadence, setCadence] = useState('hourly');
  const [major, setMajor] = useState(''), [course, setCourse] = useState(''), [feature, setFeature] = useState('');
  const [data, setData] = useState<Report | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(true), [status, setStatus] = useState(0), [refresh, setRefresh] = useState(0);
  const [cfData, setCfData] = useState<CloudflareReport | null>(null), [cfLoading, setCfLoading] = useState(true);
  const [sysData, setSysData] = useState<SystemHealthReport | null>(null), [sysLoading, setSysLoading] = useState(true), [sysAuto, setSysAuto] = useState(true), [sysChart, setSysChart] = useState<SysChartKey>('nodeCpuPct'), [sysActive, setSysActive] = useState<number | null>(null), [sysTick, setSysTick] = useState(0);
  const [majorView, setMajorView] = useState<MajorView>('top');
  const [courseFilter, setCourseFilter] = useState<'all' | 'missing'>('all');
  const [breakdown, setBreakdown] = useState<string | null>(null);
  const [errFilter, setErrFilter] = useState<'all' | '5xx' | '4xx'>('all');
  const [crashPlatform, setCrashPlatform] = useState('');
  const [gapFilter, setGapFilter] = useState('');
  const [surfaceFilter, setSurfaceFilter] = useState('');

  useEffect(() => {
    const control = new AbortController(); setLoading(true); setError(''); setData(null);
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
    const control = new AbortController(); setCfLoading(true);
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
  const activeBreakdown = breakdown ?? (data?.collectionStarted ? 'major' : 'feature');
  const series = data?.series ?? [];
  const filteredErrors = (data?.errorHotspots ?? []).filter((e) => errFilter === 'all' ? true : errFilter === '5xx' ? e.statusCode >= 500 : e.statusCode < 500);
  const filteredCrashes = (data?.clientCrashes ?? []).filter((c) => !crashPlatform || c.platform === crashPlatform);
  const filteredGaps = (data?.missingData ?? []).filter((g) => !gapFilter || g.gapKind === gapFilter);
  const filteredSearches = (data?.searchMisses ?? []).filter((s) => !surfaceFilter || s.surface === surfaceFilter);
  const labelFor = (dim: string, val: string) => {
    if (dim === 'feature') return copy.featureLabels[val] ?? val;
    if (lang === 'th' && data?.labelsTh?.[dim]?.[val]) return data.labelsTh[dim][val];
    return data?.labels[dim]?.[val] ?? val;
  };

  // Build major distribution bars based on selected view (Top 10 Majors / By Faculty / Campus)
  const majorDist = data?.majorDistribution;
  const facultyColorMap = new Map<string, string>();
  if (majorDist) {
    let idx = 0;
    for (const m of majorDist.majors) {
      if (!facultyColorMap.has(m.faculty_en)) {
        facultyColorMap.set(m.faculty_en, FACULTY_PALETTE[idx % FACULTY_PALETTE.length]);
        idx++;
      }
    }
  }
  const majorBars = (() => {
    if (!majorDist || majorDist.majors.length === 0) return [];
    const sel = majorDist.selectedTotal || 1;
    if (majorView === 'top') {
      const top = majorDist.majors.slice(0, 10).map((m) => ({
        key: m.id,
        title: `${lang === 'th' ? m.name_th : m.name_en} (${m.campus === 'regional' ? copy.campusRegional : copy.campusCentral})`,
        sub: lang === 'th' ? m.faculty_th : m.faculty_en,
        users: m.users,
        denom: sel,
        color: facultyColorMap.get(m.faculty_en) ?? 'var(--accent)',
      }));
      const rest = majorDist.majors.slice(10);
      if (rest.length > 0) {
        top.push({
          key: '__other__',
          title: copy.majorsOther(rest.length),
          sub: copy.majorsOtherSub,
          users: rest.reduce((s, r) => s + r.users, 0),
          denom: sel,
          color: 'var(--text-tertiary)',
        });
      }
      return top;
    }
    if (majorView === 'faculty') {
      const map = new Map<string, { title: string; users: number; count: number; color: string }>();
      for (const m of majorDist.majors) {
        const key = m.faculty_en;
        const cur = map.get(key) ?? {
          title: lang === 'th' ? m.faculty_th : m.faculty_en,
          users: 0,
          count: 0,
          color: facultyColorMap.get(m.faculty_en) ?? 'var(--accent)',
        };
        cur.users += m.users;
        cur.count += 1;
        map.set(key, cur);
      }
      return [...map.entries()]
        .sort((a, b) => b[1].users - a[1].users)
        .map(([k, v]) => ({
          key: k,
          title: v.title,
          sub: copy.majorsCountLabel(v.count),
          users: v.users,
          denom: sel,
          color: v.color,
        }));
    }
    const central = majorDist.majors.filter((m) => m.campus === 'central');
    const regional = majorDist.majors.filter((m) => m.campus === 'regional');
    const cSum = central.reduce((s, m) => s + m.users, 0);
    const rSum = regional.reduce((s, m) => s + m.users, 0);
    const allTotal = majorDist.totalProfiles || 1;
    return [
      { key: 'central', title: copy.campusCentralFull, sub: copy.majorsCountLabel(central.length), users: cSum, denom: sel, color: '#4f46e5' },
      { key: 'regional', title: copy.campusRegionalFull, sub: copy.majorsCountLabel(regional.length), users: rSum, denom: sel, color: '#0d9488' },
      { key: 'unset', title: copy.campusUnset, sub: '', users: majorDist.unsetCount, denom: allTotal, color: 'var(--text-tertiary)' },
    ];
  })();
  const majorBarsMax = Math.max(...majorBars.map((b) => b.users), 1);

  const insights = data?.userInsights;
  const topCourses = (insights?.topCourses ?? []).filter((c) => courseFilter === 'all' ? true : c.summaries === 0);
  const adoptionRows = insights ? [
    { key: 'total', label: copy.adoptionSteps.total, count: insights.adoption.totalUsers, color: '#4f46e5' },
    { key: 'onboarded', label: copy.adoptionSteps.onboarded, count: insights.adoption.onboarded, color: '#4f46e5' },
    { key: 'courses', label: copy.adoptionSteps.courses, count: insights.adoption.withCourses, color: '#0d9488' },
    { key: 'passed', label: copy.adoptionSteps.passed, count: insights.adoption.withPassed, color: '#0d9488' },
    { key: 'retakes', label: copy.adoptionSteps.retakes, count: insights.adoption.withRetakes, color: '#d97706' },
    { key: 'studyPlan', label: copy.adoptionSteps.studyPlan, count: insights.adoption.withStudyPlan, color: '#2563eb' },
    { key: 'calendar', label: copy.adoptionSteps.calendar, count: insights.adoption.withCalendarSync, color: '#7c3aed' },
    { key: 'push', label: copy.adoptionSteps.push, count: insights.adoption.withPush, color: '#db2777' },
    { key: 'etesting', label: copy.adoptionSteps.etesting, count: insights.adoption.withEtesting, color: '#059669' },
  ] : [];
  const adoptionBase = Math.max(insights?.adoption.totalUsers ?? 0, 1);

  return <main className="site-stats">
    <header className="stats-header">
      <div>
        <a href={withBase('/')} className="stats-brand"><Logo /> <span>{t('app.name')}</span></a>
        <p className="stats-eyebrow">{copy.eyebrow}</p>
        <h1>{copy.title}</h1>
        <p>{copy.subtitle}</p>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <a
          href={withBase('/docs')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            height: 36,
            padding: '0 12px',
            borderRadius: 8,
            border: '1px solid var(--border-light)',
            background: 'var(--bg-surface)',
            color: 'var(--accent-text)',
            fontSize: 13,
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          {lang === 'th' ? 'เอกสารวิศวกรรม (/docs)' : 'Engineering Docs'}
        </a>
        <LanguageToggle />
        <ThemeToggle />
      </div>
    </header>

    {tab !== 'system' && (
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
    )}

    <nav className="stats-tabs" role="tablist" aria-label={copy.tabsAria}>
      <button type="button" role="tab" aria-selected={tab === 'user'} onClick={() => setTab('user')}>
        {copy.tabUserStats}
      </button>
      <button type="button" role="tab" aria-selected={tab === 'support'} onClick={() => setTab('support')}>
        {copy.tabSupport}
        {(data?.customerSupport?.allTime.needsEscalation ?? 0) > 0 && (
          <span
            className={`stats-badge ${(data?.customerSupport?.allTime.staleOpen ?? 0) > 0 ? 'stats-badge-critical' : 'stats-badge-degraded'}`}
            style={{ marginLeft: 8 }}
          >
            {number(data?.customerSupport?.allTime.needsEscalation ?? 0)}
          </span>
        )}
      </button>
      <button type="button" role="tab" aria-selected={tab === 'performance'} onClick={() => setTab('performance')}>
        {copy.tabSitePerf}
      </button>
      <button type="button" role="tab" aria-selected={tab === 'system'} onClick={() => setTab('system')}>
        {copy.tabSystem}
      </button>
    </nav>

    {error && <section className="stats-panel" role="alert"><h2>{status === 401 ? copy.signInRequired : status === 403 ? copy.ownerOnly : copy.couldNotLoad}</h2><p>{error}</p>{status === 401 && <p><a href={withBase('/')}>{copy.signInToApp} {t('app.name')}</a>{copy.thenReturnStats}</p>}</section>}
    {loading && <p role="status">{copy.loadingStats}</p>}

    {data && total && tab === 'user' && <>
      {data.accounts && (
        <div className="stats-kpi-grid">
          <KpiTimeSeriesCard
            label={copy.totalAccounts}
            value={number(data.accounts.total)}
            note={copy.onboardedNote(number(data.accounts.onboarded), percent(data.accounts.total ? data.accounts.onboarded / data.accounts.total : null))}
            points={series.map((r) => ({ period: r.period, value: r.totalAccounts ?? null }))}
            formatVal={number}
            kind="area"
            hoverHint={copy.kpiHoverHint}
            noDataText={copy.noMeasuredData}
          />
          <KpiTimeSeriesCard
            label={copy.dauMauTitle}
            value={`${number(data.accounts.dau)} / ${number(data.accounts.mau)}`}
            note={copy.dauMauNote(percent(data.accounts.mau ? data.accounts.dau / data.accounts.mau : null), number(data.accounts.activeSessions))}
            points={series.map((r) => ({ period: r.period, value: r.active24h ?? null }))}
            formatVal={number}
            kind="area"
            accentColor="#0d9488"
            hoverHint={copy.kpiHoverHint}
            noDataText={copy.noMeasuredData}
          />
          <KpiTimeSeriesCard
            label={copy.newSignupsRange}
            value={`+${number(data.accounts.newInRange)}`}
            note={copy.newSignupsSubNote(number(data.accounts.newLast24h), number(data.accounts.withCourses))}
            points={series.map((r) => ({ period: r.period, value: r.signups ?? 0 }))}
            formatVal={number}
            kind="bar"
            accentColor="#2563eb"
            hoverHint={copy.kpiHoverHint}
            noDataText={copy.noMeasuredData}
          />
          <KpiTimeSeriesCard
            label={copy.loggedInUsersTitle}
            value={number(data.accountsLastSignedIn)}
            note={copy.studyPlanCalNote(number(data.accounts.withStudyPlan), number(data.accounts.withCalendarSync))}
            points={series.map((r) => ({ period: r.period, value: r.loggedInUsers ?? 0 }))}
            formatVal={number}
            kind="bar"
            accentColor="#7c3aed"
            hoverHint={copy.kpiHoverHint}
            noDataText={copy.noMeasuredData}
          />
        </div>
      )}

      {data.signInPlatforms && (
        <PlatformSignInsSection platforms={data.signInPlatforms} copy={copy} number={number} />
      )}

      {majorDist && majorDist.majors.length > 0 && (
        <section className="stats-panel">
          <div className="stats-section-head">
            <div>
              <h2>{copy.majorsTitle}</h2>
              <p>{copy.majorsDesc}</p>
            </div>
            <div className="stats-segmented" role="group" aria-label={copy.majorsTitle}>
              <button type="button" aria-pressed={majorView === 'top'} onClick={() => setMajorView('top')}>{copy.majorsViewTop}</button>
              <button type="button" aria-pressed={majorView === 'faculty'} onClick={() => setMajorView('faculty')}>{copy.majorsViewFaculty}</button>
              <button type="button" aria-pressed={majorView === 'campus'} onClick={() => setMajorView('campus')}>{copy.majorsViewCampus}</button>
            </div>
          </div>
          <div className="stats-hbar-list">
            {majorBars.map((row) => (
              <div className="stats-hbar-row" key={row.key}>
                <div className="stats-hbar-label" title={`${row.title}${row.sub ? ` (${row.sub})` : ''}`}>
                  <div className="stats-hbar-title">{row.title}</div>
                  {row.sub && <div className="stats-hbar-sub">{row.sub}</div>}
                </div>
                <div className="stats-hbar-track">
                  <div className="stats-hbar-fill" style={{ width: `${Math.max(1.5, (row.users / majorBarsMax) * 100)}%`, background: row.color }} />
                </div>
                <div className="stats-hbar-num">
                  <strong>{number(row.users)}</strong>
                  <span>({pct1(row.users, row.denom)})</span>
                </div>
              </div>
            ))}
          </div>
          <div className="stats-footer-row">
            <span>{copy.majorsUnsetFooter(number(majorDist.unsetCount), number(majorDist.totalProfiles))}</span>
            <span>{number(majorDist.selectedTotal)} · {copy.majorsCountLabel(majorDist.majors.length)}</span>
          </div>
          <details>
            <summary>{copy.majorsViewAll(majorDist.majors.length)}</summary>
            <div className="stats-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{copy.majorsColMajor}</th>
                    <th scope="col">{copy.majorsColFaculty}</th>
                    <th scope="col">{copy.majorsColCampus}</th>
                    <th scope="col">{copy.majorsColUsers}</th>
                    <th scope="col">{copy.share}</th>
                  </tr>
                </thead>
                <tbody>
                  {majorDist.majors.map((m) => (
                    <tr key={m.id}>
                      <th scope="row">{lang === 'th' ? m.name_th : m.name_en}</th>
                      <td>{lang === 'th' ? m.faculty_th : m.faculty_en}</td>
                      <td>{m.campus === 'regional' ? copy.campusRegional : copy.campusCentral}</td>
                      <td>{number(m.users)}</td>
                      <td>{pct1(m.users, majorDist.selectedTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      )}

      {insights && (
        <div className="stats-two-col">
          <section className="stats-panel">
            <h2>{copy.adoptionTitle}</h2>
            <p>{copy.adoptionDesc}</p>
            <div className="stats-hbar-list">
              {adoptionRows.map((row) => (
                <div className="stats-hbar-row" key={row.key}>
                  <div className="stats-hbar-label"><div className="stats-hbar-title">{row.label}</div></div>
                  <div className="stats-hbar-track">
                    <div className="stats-hbar-fill" style={{ width: `${Math.max(row.count > 0 ? 1.5 : 0, (row.count / adoptionBase) * 100)}%`, background: row.color }} />
                  </div>
                  <div className="stats-hbar-num">
                    <strong>{number(row.count)}</strong>
                    <span>({pct1(row.count, adoptionBase)})</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="stats-panel">
            <h2>{copy.cohortsTitle}</h2>
            <p>{copy.cohortsDesc}</p>
            <div className="stats-hbar-list">
              {(() => {
                const maxYr = Math.max(...insights.entryYears.map((y) => y.users), 1);
                const totYr = Math.max(insights.entryYears.reduce((s, y) => s + y.users, 0), 1);
                return insights.entryYears.map((y) => (
                  <div className="stats-hbar-row" key={y.year}>
                    <div className="stats-hbar-label">
                      <div className="stats-hbar-title">{y.year === 'unset' ? copy.cohortUnset : `${copy.cohortPrefix}${y.year}`}</div>
                    </div>
                    <div className="stats-hbar-track">
                      <div className="stats-hbar-fill" style={{ width: `${Math.max(1.5, (y.users / maxYr) * 100)}%`, background: y.year === 'unset' ? 'var(--text-tertiary)' : '#4f46e5' }} />
                    </div>
                    <div className="stats-hbar-num">
                      <strong>{number(y.users)}</strong>
                      <span>({pct1(y.users, totYr)})</span>
                    </div>
                  </div>
                ));
              })()}
            </div>
          </section>
        </div>
      )}

      {insights && insights.topCourses.length > 0 && (
        <section className="stats-panel">
          <div className="stats-section-head">
            <div>
              <h2>{copy.topCoursesTitle}</h2>
              <p>{copy.topCoursesDesc}</p>
            </div>
            <div className="stats-segmented" role="group" aria-label={copy.topCoursesTitle}>
              <button type="button" aria-pressed={courseFilter === 'all'} onClick={() => setCourseFilter('all')}>{copy.topCoursesAll}</button>
              <button type="button" aria-pressed={courseFilter === 'missing'} onClick={() => setCourseFilter('missing')}>{copy.topCoursesMissing}</button>
            </div>
          </div>
          <div className="stats-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{copy.course}</th>
                  <th scope="col">{copy.topCoursesStudents}</th>
                  <th scope="col">{copy.topCoursesSummaries}</th>
                  <th scope="col">{copy.topCoursesQuizzes}</th>
                </tr>
              </thead>
              <tbody>
                {topCourses.length ? topCourses.map((c) => (
                  <tr key={c.code}>
                    <th scope="row">
                      <code>{c.code}</code>{(lang === 'th' ? c.name_th || c.name_en : c.name_en || c.name_th) ? ` · ${lang === 'th' ? c.name_th || c.name_en : c.name_en || c.name_th}` : ''}
                    </th>
                    <td><strong>{number(c.students)}</strong></td>
                    <td>{c.summaries === 0 ? <span className="stats-badge stats-badge-4xx">{copy.missingBadge}</span> : number(c.summaries)}</td>
                    <td>{number(c.quizBanks)}</td>
                  </tr>
                )) : <tr><td colSpan={4}>{copy.topCoursesEmpty}</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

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
        <details>
          <summary>{copy.viewExactUserSeries}</summary>
          <div className="stats-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">{copy.periodBkk}</th>
                  <th scope="col">{copy.totalAccountsCol}</th>
                  <th scope="col">{copy.active24hCol}</th>
                  <th scope="col">{copy.signupsCol}</th>
                  <th scope="col">{copy.loggedInCol}</th>
                </tr>
              </thead>
              <tbody>
                {series.map((r) => (
                  <tr key={r.period}>
                    <th scope="row">{r.period}</th>
                    <td>{number(r.totalAccounts ?? null)}</td>
                    <td>{number(r.active24h ?? null)}</td>
                    <td>{number(r.signups ?? 0)}</td>
                    <td>{number(r.loggedInUsers ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </>}

    {data && total && tab === 'support' && data.customerSupport && (
      <CustomerSupportSection support={data.customerSupport} copy={copy} lang={lang} number={number} />
    )}

    {data && total && tab === 'performance' && <>
      <div className="stats-kpi-grid">
        <KpiTimeSeriesCard
          label={copy.aiCallsTitle}
          value={number(total.aiCalls)}
          note={copy.tokensNote(number(total.inputTokens), number(total.outputTokens))}
          points={series.map((r) => ({ period: r.period, value: r.aiCalls, extra: `${number(r.inputTokens)} in · ${number(r.outputTokens)} out` }))}
          formatVal={number}
          kind="bar"
          accentColor="#4f46e5"
          hoverHint={copy.kpiHoverHint}
          noDataText={copy.noMeasuredData}
        />
        <KpiTimeSeriesCard
          label={copy.estApiCost}
          value={`${usd(total.costLow)} – ${usd(total.costHigh)}`}
          note={copy.estApiCostNote}
          points={series.map((r) => ({ period: r.period, value: r.costHigh, extra: `${usd(r.costLow)} – ${usd(r.costHigh)}` }))}
          formatVal={(v) => v === null ? '—' : usd(v)}
          kind="bar"
          accentColor="#d97706"
          hoverHint={copy.kpiHoverHint}
          noDataText={copy.noMeasuredData}
        />
        <KpiTimeSeriesCard
          label={copy.serverErrorRate}
          value={percent(total.errorRate)}
          note={copy.serverErrorRateNote(number(total.errors), number(total.requests))}
          points={series.map((r) => ({ period: r.period, value: r.errorRate ?? 0, extra: `${number(r.errors)} / ${number(r.requests)}` }))}
          formatVal={(v) => percent(v)}
          kind="bar"
          accentColor="#dc2626"
          hoverHint={copy.kpiHoverHint}
          noDataText={copy.noMeasuredData}
          available={!!total.requests}
        />
        <KpiTimeSeriesCard
          label={copy.requestsLatencyTitle}
          value={number(total.requests)}
          note={copy.requestsLatencyNote(total.latencyMs === null ? copy.notAvailable : `${number(total.latencyMs)} ms`, number(total.clientErrors))}
          points={series.map((r) => ({ period: r.period, value: r.requests, extra: r.latencyMs !== null ? `${number(r.latencyMs)} ms avg` : undefined }))}
          formatVal={number}
          kind="bar"
          accentColor="#0d9488"
          hoverHint={copy.kpiHoverHint}
          noDataText={copy.noMeasuredData}
          available={!!total.requests}
        />
      </div>

      <section className="stats-panel">
        <div className="stats-section-head">
          <div>
            <h2>{copy.cfTitle}</h2>
            <p>{copy.cfDesc}</p>
          </div>
        </div>
        {cfLoading && !cfData ? <p role="status">{copy.cfLoading}</p> : !cfData ? <p>{copy.cfLoadFailed}</p> : !cfData.available ? (
          <p>{cfData.reason}</p>
        ) : (() => {
          const cfRows = cfData.series;
          const fiveXxCodes = (cfData.total.statusBreakdown ?? []).filter((x) => x.status >= 500 && x.status < 600);
          const fiveXxDetail = fiveXxCodes.length > 0
            ? fiveXxCodes.map((x) => `${x.status}: ${number(x.requests)}`).join(' · ')
            : copy.cfNo5xx;
          const errSeriesKey: 'status5xx' | 'status4xx' = cfData.total.status5xx > 0 ? 'status5xx' : 'status4xx';
          return <>
            {cfData.note && <p style={{ marginBottom: '12px' }}>{cfData.note}</p>}
            <div className="stats-kpi-grid" style={{ marginBottom: '12px' }}>
              <KpiTimeSeriesCard
                label={copy.cfEdgeUniques}
                value={cfData.total.uniques === null ? '—' : number(cfData.total.uniques)}
                note={copy.cfEdgeUniquesNote}
                points={cfRows.map((r) => ({ period: r.period, value: r.uniques }))}
                formatVal={number}
                kind="bar"
                accentColor="#4f46e5"
                hoverHint={copy.kpiHoverHint}
                noDataText={copy.noMeasuredData}
              />
              <KpiTimeSeriesCard
                label={copy.cfTotalRequests}
                value={number(cfData.total.requests)}
                note={copy.cfTotalRequestsNote(percent(cfData.total.cacheRatio), number(cfData.total.pageViews))}
                points={cfRows.map((r) => ({ period: r.period, value: r.requests, extra: `${number(r.pageViews)} ${copy.pageViews}` }))}
                formatVal={number}
                kind="bar"
                accentColor="#2563eb"
                hoverHint={copy.kpiHoverHint}
                noDataText={copy.noMeasuredData}
              />
              <KpiTimeSeriesCard
                label={copy.cfBandwidth}
                value={formatBytes(cfData.total.bytes)}
                note={copy.cfBandwidthNote(number(cfData.total.status2xx), number(cfData.total.status3xx))}
                points={cfRows.map((r) => ({ period: r.period, value: r.bytes }))}
                formatVal={(v) => v === null ? '—' : formatBytes(v)}
                kind="bar"
                accentColor="#0d9488"
                hoverHint={copy.kpiHoverHint}
                noDataText={copy.noMeasuredData}
              />
              <KpiTimeSeriesCard
                label={copy.cfErrors}
                value={`${number(cfData.total.status500 ?? 0)} / ${number(cfData.total.status5xx)} / ${number(cfData.total.status4xx)}`}
                note={`${fiveXxDetail} (${percent(cfData.total.errorRate5xx)} 5xx)`}
                points={cfRows.map((r) => ({ period: r.period, value: r[errSeriesKey], extra: `5xx: ${number(r.status5xx)} · 4xx: ${number(r.status4xx)}` }))}
                formatVal={number}
                kind="bar"
                accentColor={cfData.total.status5xx > 0 ? '#dc2626' : '#d97706'}
                hoverHint={copy.kpiHoverHint}
                noDataText={copy.noMeasuredData}
              />
            </div>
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
                copy.sysStorageNote(
                  formatBytes(sysData.storage.availableBytes),
                  formatBytes(sysData.storage.totalBytes),
                  formatBytes(sysData.storage.dbBytes + sysData.storage.walBytes),
                  formatBytes(sysData.storage.backupsBytes),
                  formatBytes(sysData.storage.logsBytes),
                  (sysData.storage.purgeableBytes ?? 0) >= 100 * 1024 * 1024 ? formatBytes(sysData.storage.purgeableBytes!) : undefined,
                ),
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
        <details style={{ marginTop: '12px' }}><summary>{copy.viewExactSeries}</summary><MetricTable rows={series.map((r) => ({ ...r, name: r.period }))} label={copy.periodBkk} copy={copy} /></details>
      </section>

      <section className="stats-panel stats-notes"><h2>{copy.notesTitle}</h2><ul>
        <li>{copy.note2(number(total.clientErrors), total.latencyMs === null ? copy.notAvailable : number(total.latencyMs) + ' ms')}</li>
        <li>{copy.note3}</li>
        <li>{copy.note4}</li>
        <li>{copy.note5Pre}<a href={data.pricing.url} target="_blank" rel="noreferrer">{copy.note5Link}</a>{copy.note5Mid(data.pricing.checked, number(total.unpricedCalls))}</li>
        <li>{copy.note6(data.collectionStarted ? bkkFull(data.collectionStarted, lang) : copy.notYet)}</li>
        <li>{copy.note7(number(data.accountsLastSignedIn))}</li>
      </ul><p>{copy.updatedAt(bkkFull(data.generatedAt, lang))}</p></section>
    </>}

    {data && tab === 'system' && <SystemArchitectureTab lang={lang} />}
  </main>;
}

function MetricTable({ rows, label, copy }: { rows: (Metrics & { name: string })[]; label: string; copy: StatsCopy }) {
  const number = (n: number | null) => n === null ? copy.notCollected : n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  return <div className="stats-table-wrap"><table><thead><tr>{[label, copy.requests, copy.errors5xxCol, copy.errorRateCol, '4xx', copy.aiCallsCol, copy.inputTokensCol, copy.outputTokensCol, copy.estUsdCol].map((x) => <th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{rows.length ? rows.map((r) => <tr key={r.name}><th scope="row">{r.name}</th><td>{number(r.requests)}</td><td>{number(r.errors)}</td><td>{percent(r.errorRate)}</td><td>{number(r.clientErrors)}</td><td>{number(r.aiCalls)}</td><td>{number(r.inputTokens)}</td><td>{number(r.outputTokens)}</td><td>{usd(r.costLow)}–{usd(r.costHigh)}{r.unpricedCalls > 0 ? copy.plusUnpriced : ''}</td></tr>) : <tr><td colSpan={9}>{copy.noRecordsMatch}</td></tr>}</tbody></table></div>;
}
