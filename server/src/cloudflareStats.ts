/**
 * Read-only Cloudflare Zone HTTP Traffic Analytics client for the owner /stats dashboard.
 * Uses Cloudflare's edge GraphQL API (httpRequests1hGroups / httpRequests1dGroups) with a
 * Zone -> Analytics -> Read token. Does NOT enable Cloudflare Web Analytics (/cdn-cgi/rum),
 * adds no client scripts or cookies, and stores no PII.
 */
import { periodOf, type Cadence } from './siteStats.js';

const CF_GRAPHQL_URL = 'https://api.cloudflare.com/client/v4/graphql';
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 64;

export type CloudflareBucket = {
  period: string;
  uniques: number;
  requests: number;
  pageViews: number;
  cachedRequests: number;
  bytes: number;
  status2xx: number;
  status3xx: number;
  status4xx: number;
  status5xx: number;
  status500: number;
};

export type CloudflareStatusCount = { status: number; requests: number };

export type CloudflareEdgeReport =
  | {
      available: false;
      configured: boolean;
      reason: string;
      start: string;
      end: string;
      cadence: Cadence;
      generatedAt: string;
    }
  | {
      available: true;
      configured: true;
      start: string;
      end: string;
      effectiveStart: string;
      cadence: Cadence;
      granularity: 'hourly' | 'daily';
      note: string | null;
      total: {
        uniques: number | null;
        requests: number;
        pageViews: number;
        cachedRequests: number;
        cacheRatio: number | null;
        bytes: number;
        status2xx: number;
        status3xx: number;
        status4xx: number;
        status5xx: number;
        status500: number;
        errorRate5xx: number | null;
        statusBreakdown: CloudflareStatusCount[];
      };
      series: CloudflareBucket[];
      generatedAt: string;
    };

type RawGroup = {
  dimensions?: { datetime?: string; date?: string };
  uniq?: { uniques?: number };
  sum?: {
    requests?: number;
    pageViews?: number;
    bytes?: number;
    cachedRequests?: number;
    responseStatusMap?: Array<{ edgeResponseStatus?: number; requests?: number }>;
  };
};

type CacheEntry = { expiresAt: number; data: CloudflareEdgeReport };
const cache = new Map<string, CacheEntry>();

export function clearCloudflareStatsCache() {
  cache.clear();
}

function summarizeStatusMap(list?: Array<{ edgeResponseStatus?: number; requests?: number }>) {
  let s2 = 0, s3 = 0, s4 = 0, s5 = 0, s500 = 0;
  const byCode = new Map<number, number>();
  for (const row of list ?? []) {
    const code = Number(row.edgeResponseStatus ?? 0);
    const n = Number(row.requests ?? 0);
    if (code > 0 && n > 0) byCode.set(code, (byCode.get(code) ?? 0) + n);
    if (code >= 200 && code < 300) s2 += n;
    else if (code >= 300 && code < 400) s3 += n;
    else if (code >= 400 && code < 500) s4 += n;
    else if (code >= 500 && code < 600) {
      s5 += n;
      if (code === 500) s500 += n;
    }
  }
  const breakdown: CloudflareStatusCount[] = [...byCode.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([status, requests]) => ({ status, requests }));
  return { s2, s3, s4, s5, s500, breakdown };
}

function addDays(dateStr: string, delta: number): string {
  return new Date(Date.parse(dateStr + 'T12:00:00Z') + delta * 86400000).toISOString().slice(0, 10);
}

function bkkToday(now = Date.now()): string {
  return new Date(now + 7 * 3600000).toISOString().slice(0, 10);
}

function buildQuery(granularity: 'hourly' | 'daily') {
  if (granularity === 'hourly') {
    return `query($zoneTag: String!, $since: Time!, $until: Time!) {
      viewer {
        zones(filter: { zoneTag: $zoneTag }) {
          series: httpRequests1hGroups(limit: 200, orderBy: [datetime_ASC], filter: { datetime_geq: $since, datetime_lt: $until }) {
            dimensions { datetime }
            uniq { uniques }
            sum { requests pageViews bytes cachedRequests responseStatusMap { edgeResponseStatus requests } }
          }
          totals: httpRequests1hGroups(limit: 1, filter: { datetime_geq: $since, datetime_lt: $until }) {
            uniq { uniques }
            sum { requests pageViews bytes cachedRequests responseStatusMap { edgeResponseStatus requests } }
          }
        }
      }
    }`;
  }
  return `query($zoneTag: String!, $since: Date!, $until: Date!) {
    viewer {
      zones(filter: { zoneTag: $zoneTag }) {
        series: httpRequests1dGroups(limit: 100, orderBy: [date_ASC], filter: { date_geq: $since, date_leq: $until }) {
          dimensions { date }
          uniq { uniques }
          sum { requests pageViews bytes cachedRequests responseStatusMap { edgeResponseStatus requests } }
        }
        totals: httpRequests1dGroups(limit: 1, filter: { date_geq: $since, date_leq: $until }) {
          uniq { uniques }
          sum { requests pageViews bytes cachedRequests responseStatusMap { edgeResponseStatus requests } }
        }
      }
    }
  }`;
}

async function runGraphql(
  fetcher: typeof fetch,
  token: string,
  zoneId: string,
  granularity: 'hourly' | 'daily',
  effectiveStart: string,
  end: string,
  exactWindow?: { from: string; to: string },
): Promise<{ series: RawGroup[]; totals: RawGroup[]; error?: string }> {
  const variables = granularity === 'hourly'
    ? {
        zoneTag: zoneId,
        since: exactWindow?.from ?? new Date(effectiveStart + 'T00:00:00+07:00').toISOString(),
        until: exactWindow?.to ?? new Date(new Date(end + 'T00:00:00+07:00').getTime() + 86400000).toISOString(),
      }
    : {
        zoneTag: zoneId,
        since: effectiveStart,
        until: end,
      };
  const res = await fetcher(CF_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: buildQuery(granularity), variables }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    return { series: [], totals: [], error: `Cloudflare API returned HTTP ${res.status}` };
  }
  const payload = (await res.json()) as {
    data?: { viewer?: { zones?: Array<{ series?: RawGroup[]; totals?: RawGroup[] }> } };
    errors?: Array<{ message?: string }>;
  };
  if (payload.errors?.length) {
    return { series: [], totals: [], error: payload.errors[0]?.message || 'Cloudflare GraphQL query failed' };
  }
  const zone = payload.data?.viewer?.zones?.[0];
  if (!zone) {
    return { series: [], totals: [], error: 'Cloudflare zone not found for the configured token and Zone ID.' };
  }
  return { series: zone.series ?? [], totals: zone.totals ?? [] };
}

export async function fetchCloudflareEdgeStats(
  start: string,
  end: string,
  cadence: Cadence,
  opts: {
    zoneId?: string;
    token?: string;
    fetcher?: typeof fetch;
    now?: number;
    bypassCache?: boolean;
    exactWindow?: { from: string; to: string };
  } = {},
): Promise<CloudflareEdgeReport> {
  const zoneId = (opts.zoneId ?? process.env.CLOUDFLARE_ZONE_ID ?? '').trim();
  const token = (opts.token ?? process.env.CLOUDFLARE_ANALYTICS_TOKEN ?? '').trim();
  const now = opts.now ?? Date.now();
  const generatedAt = new Date(now).toISOString();

  if (!zoneId || !token) {
    return {
      available: false,
      configured: false,
      reason: 'Set CLOUDFLARE_ZONE_ID and a read-only CLOUDFLARE_ANALYTICS_TOKEN (Zone → Analytics → Read) on the server to display Cloudflare edge traffic.',
      start,
      end,
      cadence,
      generatedAt,
    };
  }

  const exactWindow = opts.exactWindow;
  const cacheKey = exactWindow
    ? `${zoneId}:${exactWindow.from}:${exactWindow.to}:${cadence}`
    : `${zoneId}:${start}:${end}:${cadence}`;
  if (!opts.bypassCache) {
    const hit = cache.get(cacheKey);
    if (hit && hit.expiresAt > now) return hit.data;
  }

  const fetcher = opts.fetcher ?? fetch;
  const spanDays = Math.round((Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86400000) + 1;
  let granularity: 'hourly' | 'daily' = exactWindow ? 'hourly' : (cadence === 'hourly' && spanDays <= 3 ? 'hourly' : 'daily');
  let effectiveStart = start;
  const notes: string[] = [];

  if (!exactWindow && cadence === 'hourly' && spanDays > 3) {
    notes.push('Showing daily Cloudflare edge buckets because ranges over 3 days exceed hourly edge retention.');
  }

  try {
    let result = await runGraphql(fetcher, token, zoneId, granularity, effectiveStart, end, exactWindow);

    // Gracefully clamp when the selected range exceeds the Cloudflare plan's retention window
    // (Free zones typically keep ~3 days hourly and ~30 days daily).
    if (result.error && /older than|time range|cannot request|limit|exceed/i.test(result.error)) {
      const today = bkkToday(now);
      if (granularity === 'hourly') {
        const clamped = addDays(today, -2);
        if (clamped > effectiveStart && clamped <= end) {
          effectiveStart = clamped;
          notes.push(`Clamped to Cloudflare hourly retention (from ${effectiveStart}).`);
          result = await runGraphql(fetcher, token, zoneId, 'hourly', effectiveStart, end);
        }
        if (result.error) {
          granularity = 'daily';
          effectiveStart = start;
          notes.push('Switched to daily Cloudflare edge buckets.');
          result = await runGraphql(fetcher, token, zoneId, 'daily', effectiveStart, end);
        }
      }
      if (result.error && granularity === 'daily') {
        const clamped = addDays(today, -29);
        if (clamped > effectiveStart && clamped <= end) {
          effectiveStart = clamped;
          notes.push(`Clamped to Cloudflare 30-day retention (from ${effectiveStart}).`);
          result = await runGraphql(fetcher, token, zoneId, 'daily', effectiveStart, end);
        }
      }
    }

    if (result.error) {
      return {
        available: false,
        configured: true,
        reason: result.error,
        start,
        end,
        cadence,
        generatedAt,
      };
    }

    const grouped = new Map<string, CloudflareBucket>();
    const blankBucket = (period: string): CloudflareBucket => ({
      period, uniques: 0, requests: 0, pageViews: 0, cachedRequests: 0, bytes: 0,
      status2xx: 0, status3xx: 0, status4xx: 0, status5xx: 0, status500: 0,
    });
    const seriesByCode = new Map<number, number>();

    if (granularity === 'hourly') {
      const fromMs = exactWindow ? Date.parse(exactWindow.from) : Date.parse(effectiveStart + 'T00:00:00+07:00');
      const toMs = exactWindow ? Date.parse(exactWindow.to) : Date.parse(end + 'T00:00:00+07:00') + 86400000;
      for (let at = fromMs; at < toMs; at += 3600000) {
        const p = periodOf(new Date(at).toISOString(), 'hourly');
        if (!grouped.has(p)) grouped.set(p, blankBucket(p));
      }
    } else {
      for (let d = effectiveStart; d <= end; d = addDays(d, 1)) {
        const p = cadence === 'weekly' || cadence === 'monthly' ? periodOf(d + 'T00:00:00+07:00', cadence) : d;
        if (!grouped.has(p)) grouped.set(p, blankBucket(p));
      }
    }

    for (const row of result.series) {
      const key = granularity === 'hourly'
        ? (row.dimensions?.datetime ? periodOf(row.dimensions.datetime, 'hourly') : null)
        : (row.dimensions?.date
          ? (cadence === 'weekly' || cadence === 'monthly' ? periodOf(row.dimensions.date + 'T00:00:00+07:00', cadence) : row.dimensions.date)
          : null);
      if (!key) continue;
      if (!grouped.has(key)) grouped.set(key, blankBucket(key));
      const b = grouped.get(key)!;
      const sum = row.sum ?? {};
      const st = summarizeStatusMap(sum.responseStatusMap);
      // When rolling daily buckets into weekly/monthly, keep the max daily unique as a lower bound
      // rather than double-counting IPs across days (range total uses Cloudflare's deduplicated query).
      const u = Number(row.uniq?.uniques ?? 0);
      b.uniques = (granularity === 'daily' && (cadence === 'weekly' || cadence === 'monthly'))
        ? Math.max(b.uniques, u)
        : b.uniques + u;
      b.requests += Number(sum.requests ?? 0);
      b.pageViews += Number(sum.pageViews ?? 0);
      b.cachedRequests += Number(sum.cachedRequests ?? 0);
      b.bytes += Number(sum.bytes ?? 0);
      b.status2xx += st.s2;
      b.status3xx += st.s3;
      b.status4xx += st.s4;
      b.status5xx += st.s5;
      b.status500 += st.s500;
      for (const item of st.breakdown) {
        seriesByCode.set(item.status, (seriesByCode.get(item.status) ?? 0) + item.requests);
      }
    }

    if (granularity === 'daily' && (cadence === 'weekly' || cadence === 'monthly')) {
      notes.push('Weekly/monthly edge visitor bars show peak daily unique IPs in each period; the summary card shows Cloudflare’s deduplicated total across the selected range.');
    }

    const series = [...grouped.values()].sort((a, b) => a.period.localeCompare(b.period));
    const totalRow = result.totals[0];
    const totalSum = totalRow?.sum;
    const totalStatus = totalSum ? summarizeStatusMap(totalSum.responseStatusMap) : {
      s2: series.reduce((a, b) => a + b.status2xx, 0),
      s3: series.reduce((a, b) => a + b.status3xx, 0),
      s4: series.reduce((a, b) => a + b.status4xx, 0),
      s5: series.reduce((a, b) => a + b.status5xx, 0),
      s500: series.reduce((a, b) => a + b.status500, 0),
      breakdown: [...seriesByCode.entries()].sort((a, b) => a[0] - b[0]).map(([status, requests]) => ({ status, requests })),
    };
    const totalRequests = totalSum ? Number(totalSum.requests ?? 0) : series.reduce((a, b) => a + b.requests, 0);
    const totalCached = totalSum ? Number(totalSum.cachedRequests ?? 0) : series.reduce((a, b) => a + b.cachedRequests, 0);
    const totalPageViews = totalSum ? Number(totalSum.pageViews ?? 0) : series.reduce((a, b) => a + b.pageViews, 0);
    const totalBytes = totalSum ? Number(totalSum.bytes ?? 0) : series.reduce((a, b) => a + b.bytes, 0);
    const totalUniques = totalRow?.uniq?.uniques !== undefined
      ? Number(totalRow.uniq.uniques)
      : (series.length === 1 ? series[0]!.uniques : null);

    const report: CloudflareEdgeReport = {
      available: true,
      configured: true,
      start,
      end,
      effectiveStart,
      cadence,
      granularity,
      note: notes.length ? notes.join(' ') : null,
      total: {
        uniques: totalUniques,
        requests: totalRequests,
        pageViews: totalPageViews,
        cachedRequests: totalCached,
        cacheRatio: totalRequests ? totalCached / totalRequests : null,
        bytes: totalBytes,
        status2xx: totalStatus.s2,
        status3xx: totalStatus.s3,
        status4xx: totalStatus.s4,
        status5xx: totalStatus.s5,
        status500: totalStatus.s500,
        errorRate5xx: totalRequests ? totalStatus.s5 / totalRequests : null,
        statusBreakdown: totalStatus.breakdown,
      },
      series,
      generatedAt,
    };

    if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    cache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, data: report });
    return report;
  } catch (err) {
    return {
      available: false,
      configured: true,
      reason: err instanceof Error ? err.message : 'Could not reach Cloudflare Analytics API',
      start,
      end,
      cadence,
      generatedAt,
    };
  }
}
