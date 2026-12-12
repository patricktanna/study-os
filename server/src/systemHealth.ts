/**
 * Live server health & performance telemetry for the owner `/stats` dashboard.
 *
 * Measures ONLY server/machine metrics (Mac mini CPU, memory, disk/DB storage,
 * Node process CPU/RSS, event-loop lag, and anonymized route-template latency).
 * Contains zero student data or identifiers, so it can safely stay active at all
 * times — even while `STATS_COLLECTION=off`.
 */
import type { Request, RequestHandler, Response } from 'express';
import { execFile } from 'node:child_process';
import { readdirSync, statSync, statfsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import os from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { promisify } from 'node:util';
import type { Mailer } from './mail.js';
import { isPlainAddress } from './mail.js';
import { normalizeRoute } from './siteStats.js';

const execFileAsync = promisify(execFile);

export type HealthStatus = 'healthy' | 'degraded' | 'critical';
export type AlertSeverity = 'degraded' | 'critical';
export type AlertCode =
  | 'event_loop_lag'
  | 'node_cpu'
  | 'host_ram'
  | 'disk_space'
  | 'http_5xx'
  | 'slow_requests';

export type HealthAlert = {
  id: string;
  code: AlertCode;
  severity: AlertSeverity;
  title: string;
  detail: string;
  startedAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
};

export type HistoryPoint = {
  ts: number;
  label: string;
  nodeCpuPct: number;
  hostCpuPct: number;
  eventLoopP95Ms: number;
  hostMemUsedPct: number;
  nodeRssMb: number;
  reqPerMin: number;
  errors5xx: number;
  p95Ms: number;
};

export type RecentServerError = {
  ts: string;
  route: string;
  status: number;
  errorCode: string;
  ms: number;
};

export type LoggedServerError = {
  line: string;
  source: string;
};
export type RoutePerfRow = {
  route: string;
  count: number;
  errors5xx: number;
  slowCount: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
};

export type SystemHealthSnapshot = {
  generatedAt: string;
  status: HealthStatus;
  hostname: string;
  platform: string;
  arch: string;
  nodeVersion: string;
  uptimeSeconds: number;
  hostUptimeSeconds: number;
  cpu: {
    cores: number;
    hostCpuPct: number;
    nodeCpuPct: number;
    loadAvg1m: number;
    loadAvg5m: number;
    loadAvg15m: number;
  };
  eventLoop: {
    p50Ms: number;
    p95Ms: number;
    maxMs: number;
  };
  memory: {
    hostTotalBytes: number;
    hostUsedBytes: number;
    hostAvailableBytes: number;
    hostUsedPct: number;
    source: 'vm_stat' | 'os_freemem';
    nodeRssBytes: number;
    nodeHeapUsedBytes: number;
    nodeHeapTotalBytes: number;
  };
  storage: {
    mountPath: string;
    totalBytes: number;
    usedBytes: number;
    availableBytes: number;
    rawAvailableBytes: number;
    purgeableBytes: number;
    usedPct: number;
    dbBytes: number;
    walBytes: number;
    backupsBytes: number;
    uploadsBytes: number;
    logsBytes: number;
  };
  traffic: {
    windowMinutes: number;
    requestsLast1m: number;
    requestsLast15m: number;
    errors5xxLast15m: number;
    slowRequestsLast15m: number;
    p50Ms: number;
    p95Ms: number;
    maxMs: number;
    slowestRoutes: RoutePerfRow[];
    recent5xx: RecentServerError[];
    logged5xx: LoggedServerError[];
  };
  alerts: {
    active: HealthAlert[];
    recent: HealthAlert[];
    emailEnabled: boolean;
  };
  watchdog: {
    lastLine: string | null;
    lastCheckedAt: string | null;
    status: string | null;
  };
  history: HistoryPoint[];
};

export type SystemHealthOptions = {
  dbPath: string;
  uploadDir?: string;
  logDir?: string;
  mailer?: Mailer | null;
  ownerEmails?: string;
  sampleIntervalMs?: number;
  /** Disable background timers in short-lived unit tests if desired. */
  autoStart?: boolean;
};

type ReqRecord = { ts: number; route: string; status: number; ms: number };

const WINDOW_15M_MS = 15 * 60 * 1000;
const WINDOW_5M_MS = 5 * 60 * 1000;
const WINDOW_1M_MS = 60 * 1000;
const MAX_REQ_RECORDS = 20_000;
const MAX_HISTORY_MINUTES = 1_440; // 24 hours at 1-minute resolution
const ALERT_COOLDOWN_MS = 15 * 60 * 1000;
const SLOW_REQ_MS = 500;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function bangkokHHMM(ts: number): string {
  const d = new Date(ts + 7 * 3600_000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

function safeFileSize(path: string): number {
  try { return statSync(path).size; } catch { return 0; }
}

function safeDirSize(dir: string | undefined, maxDepth = 2): number {
  if (!dir) return 0;
  let total = 0;
  const walk = (p: string, depth: number) => {
    try {
      for (const entry of readdirSync(p, { withFileTypes: true })) {
        const full = join(p, entry.name);
        if (entry.isFile()) total += safeFileSize(full);
        else if (entry.isDirectory() && depth < maxDepth) walk(full, depth + 1);
      }
    } catch { /* missing or unreadable directory */ }
  };
  walk(dir, 0);
  return total;
}

function readCpuTotals(): { idle: number; total: number } {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
  }
  return { idle, total };
}

/** Parse stdout from JXA `NSURLVolumeAvailableCapacityForImportantUsageKey` query. */
export function parseDarwinImportantAvailableBytes(stdout: string): number | null {
  const trimmed = stdout.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

/** Combine POSIX statfs bytes with optional macOS APFS important-usage available bytes (incl. purgeable). */
export function computeStorageUsage(raw: {
  totalBytes: number;
  rawAvailableBytes: number;
  rawUsedBytes: number;
  importantAvailableBytes?: number | null;
}): {
  usedBytes: number;
  availableBytes: number;
  rawAvailableBytes: number;
  purgeableBytes: number;
  usedPct: number;
} {
  const totalBytes = Math.max(0, raw.totalBytes);
  const rawAvailableBytes = Math.max(0, Math.min(totalBytes, raw.rawAvailableBytes));
  const imp = raw.importantAvailableBytes;
  const availableBytes =
    imp != null && Number.isFinite(imp) && imp > rawAvailableBytes
      ? Math.min(totalBytes, Math.round(imp))
      : rawAvailableBytes;
  const purgeableBytes = Math.max(0, availableBytes - rawAvailableBytes);
  const usedBytes =
    purgeableBytes > 0
      ? Math.max(0, totalBytes - availableBytes)
      : Math.max(0, raw.rawUsedBytes);
  const usedPct = totalBytes > 0 ? round1((usedBytes / totalBytes) * 100) : 0;
  return { usedBytes, availableBytes, rawAvailableBytes, purgeableBytes, usedPct };
}

/** Parse macOS `vm_stat` output so cached/purgeable pages are counted as available RAM. */
export function parseDarwinVmStat(stdout: string, totalBytes: number): { usedBytes: number; availableBytes: number } | null {
  const pageMatch = /page size of (\d+) bytes/i.exec(stdout);
  const pageSize = pageMatch ? Number(pageMatch[1]) : 16384;
  if (!Number.isFinite(pageSize) || pageSize <= 0) return null;
  const pages = (label: string): number => {
    const re = new RegExp(`^${label}:\\s+(\\d+)\\.`, 'mi');
    const m = re.exec(stdout);
    return m ? Number(m[1]) : 0;
  };
  const free = pages('Pages free');
  const inactive = pages('Pages inactive');
  const speculative = pages('Pages speculative');
  const purgeable = pages('Pages purgeable');
  const active = pages('Pages active');
  const wired = pages('Pages wired down');
  const compressed = pages('Pages occupied by compressor');
  if (free + active + wired === 0) return null;
  const availableBytes = Math.min(totalBytes, (free + inactive + speculative + purgeable) * pageSize);
  const usedBytes = Math.max(0, totalBytes - availableBytes);
  return { usedBytes, availableBytes };
}

export class SystemHealthMonitor {
  private readonly dbPath: string;
  private readonly uploadDir: string;
  private readonly logDir: string;
  private readonly mailer: Mailer | null;
  private readonly ownerAddresses: string[];
  private readonly sampleIntervalMs: number;

  private readonly elHistogram: ReturnType<typeof monitorEventLoopDelay>;
  private timer: NodeJS.Timeout | null = null;
  private lastCpuTotals = readCpuTotals();
  private lastProcCpu = process.cpuUsage();
  private lastTickAt = Date.now();

  private hostCpuPct = 0;
  private nodeCpuPct = 0;
  private elP50Ms = 0;
  private elP95Ms = 0;
  private elMaxMs = 0;

  private hostMemUsedBytes = 0;
  private hostMemAvailBytes = os.totalmem();
  private hostMemSource: 'vm_stat' | 'os_freemem' = 'os_freemem';

  private storageLastAt = 0;
  private storageCache = {
    mountPath: '/',
    totalBytes: 0,
    usedBytes: 0,
    availableBytes: 0,
    rawAvailableBytes: 0,
    purgeableBytes: 0,
    usedPct: 0,
    dbBytes: 0,
    walBytes: 0,
    backupsBytes: 0,
    uploadsBytes: 0,
    logsBytes: 0,
  };

  private readonly reqs: ReqRecord[] = [];
  private readonly recent5xx: RecentServerError[] = [];
  private readonly history: HistoryPoint[] = [];
  private lastHistoryMinute = -1;

  private readonly streaks = new Map<AlertCode, number>();
  private readonly activeAlerts = new Map<AlertCode, HealthAlert>();
  private readonly recentAlerts: HealthAlert[] = [];
  private readonly lastNotifiedAt = new Map<AlertCode, number>();

  constructor(options: SystemHealthOptions) {
    this.dbPath = options.dbPath;
    this.uploadDir = options.uploadDir ?? '';
    this.logDir = options.logDir ?? '';
    this.mailer = options.mailer ?? null;
    this.ownerAddresses = (options.ownerEmails ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => isPlainAddress(s));
    this.sampleIntervalMs = options.sampleIntervalMs ?? 15_000;

    this.elHistogram = monitorEventLoopDelay({ resolution: 20 });
    this.elHistogram.enable();
    this.refreshStorageSync();

    if (options.autoStart !== false) {
      this.start();
    }
  }

  start(): void {
    if (this.timer) return;
    void this.sampleOnce();
    this.timer = setInterval(() => { void this.sampleOnce(); }, this.sampleIntervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.elHistogram.disable();
  }

  middleware(): RequestHandler {
    return (req: Request, res: Response, next) => {
      const start = process.hrtime.bigint();
      res.on('finish', () => {
        // Skip internal owner-stats polling so the dashboard doesn't skew API latency.
        if (req.path.startsWith('/api/owner-stats') || req.path === '/api/health') return;
        const ms = Number(process.hrtime.bigint() - start) / 1e6;
        const route = `${req.method.toUpperCase()} ${normalizeRoute(req)}`;
        const apiErr = res.locals?.__apiError as { code?: string; errName?: string } | undefined;
        const errCode = typeof apiErr?.code === 'string'
          ? apiErr.code
          : typeof res.locals?.healthErrorCode === 'string'
            ? res.locals.healthErrorCode
            : undefined;
        this.recordRequest(route, res.statusCode, ms, Date.now(), errCode);
      });
      next();
    };
  }

  recordRequest(route: string, status: number, ms: number, ts = Date.now(), errorCode?: string): void {
    this.reqs.push({ ts, route, status, ms });
    if (this.reqs.length > MAX_REQ_RECORDS) {
      this.reqs.splice(0, this.reqs.length - MAX_REQ_RECORDS);
    }
    if (status >= 500) {
      this.recent5xx.unshift({
        ts: new Date(ts).toISOString(),
        route,
        status,
        errorCode: errorCode || `HTTP_${status}`,
        ms: round1(ms),
      });
      if (this.recent5xx.length > 50) this.recent5xx.length = 50;
    }
  }

  private pruneOldRequests(now: number): void {
    const cutoff = now - WINDOW_15M_MS;
    let drop = 0;
    while (drop < this.reqs.length && this.reqs[drop].ts < cutoff) drop++;
    if (drop > 0) this.reqs.splice(0, drop);
  }

  private refreshStorageSync(importantAvailableBytes: number | null = null): void {
    const isMem = this.dbPath === ':memory:';
    const dataDir = isMem ? process.cwd() : dirname(this.dbPath);
    let totalBytes = 0;
    let rawAvailableBytes = 0;
    let rawUsedBytes = 0;
    try {
      const st = statfsSync(dataDir);
      totalBytes = st.blocks * st.bsize;
      rawAvailableBytes = st.bavail * st.bsize;
      rawUsedBytes = Math.max(0, totalBytes - st.bfree * st.bsize);
    } catch { /* statfs unavailable */ }

    const effective = computeStorageUsage({
      totalBytes,
      rawAvailableBytes,
      rawUsedBytes,
      importantAvailableBytes,
    });

    const dbBytes = isMem ? 0 : safeFileSize(this.dbPath);
    const walBytes = isMem ? 0 : safeFileSize(`${this.dbPath}-wal`) + safeFileSize(`${this.dbPath}-shm`);
    const backupsBytes = isMem ? 0 : safeDirSize(join(dataDir, 'backups'), 1);
    const uploadsBytes = safeDirSize(this.uploadDir, 2);
    const logsBytes = safeDirSize(this.logDir, 1);

    this.storageCache = {
      mountPath: dataDir,
      totalBytes,
      usedBytes: effective.usedBytes,
      availableBytes: effective.availableBytes,
      rawAvailableBytes: effective.rawAvailableBytes,
      purgeableBytes: effective.purgeableBytes,
      usedPct: effective.usedPct,
      dbBytes,
      walBytes,
      backupsBytes,
      uploadsBytes,
      logsBytes,
    };
    this.storageLastAt = Date.now();
  }

  private async refreshStorage(): Promise<void> {
    let importantAvailableBytes: number | null = null;
    if (process.platform === 'darwin') {
      const isMem = this.dbPath === ':memory:';
      const dataDir = isMem ? process.cwd() : dirname(this.dbPath);
      try {
        const jxa =
          'function run(argv){ObjC.import("Foundation");var u=$.NSURL.fileURLWithPath(argv[0]);var o=Ref();return u.getResourceValueForKeyError(o,$.NSURLVolumeAvailableCapacityForImportantUsageKey,null)?String(o[0].longLongValue):"";}';
        const { stdout } = await execFileAsync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', jxa, dataDir], { timeout: 2000 });
        importantAvailableBytes = parseDarwinImportantAvailableBytes(stdout);
      } catch { /* fall back to raw statfsSync */ }
    }
    this.refreshStorageSync(importantAvailableBytes);
  }

  private async refreshHostMemory(): Promise<void> {
    const total = os.totalmem();
    if (process.platform === 'darwin') {
      try {
        const { stdout } = await execFileAsync('/usr/bin/vm_stat', [], { timeout: 2000 });
        const parsed = parseDarwinVmStat(stdout, total);
        if (parsed) {
          this.hostMemUsedBytes = parsed.usedBytes;
          this.hostMemAvailBytes = parsed.availableBytes;
          this.hostMemSource = 'vm_stat';
          return;
        }
      } catch { /* fall back to os.freemem */ }
    }
    const free = os.freemem();
    this.hostMemAvailBytes = free;
    this.hostMemUsedBytes = Math.max(0, total - free);
    this.hostMemSource = 'os_freemem';
  }

  async sampleOnce(now = Date.now()): Promise<void> {
    const elapsedMs = Math.max(100, now - this.lastTickAt);
    this.lastTickAt = now;

    // 1. Host CPU %
    const curTotals = readCpuTotals();
    const dTotal = curTotals.total - this.lastCpuTotals.total;
    const dIdle = curTotals.idle - this.lastCpuTotals.idle;
    this.lastCpuTotals = curTotals;
    if (dTotal > 0) {
      this.hostCpuPct = round1(Math.max(0, Math.min(100, ((dTotal - dIdle) / dTotal) * 100)));
    }

    // 2. Node process CPU % (single-thread scale; >100% possible with libuv/GC threads)
    const dProc = process.cpuUsage(this.lastProcCpu);
    this.lastProcCpu = process.cpuUsage();
    const procUs = dProc.user + dProc.system;
    this.nodeCpuPct = round1(Math.max(0, (procUs / (elapsedMs * 1000)) * 100));

    // 3. Event loop lag (ns -> ms)
    const p50 = this.elHistogram.percentile(50) / 1e6;
    const p95 = this.elHistogram.percentile(95) / 1e6;
    const max = this.elHistogram.max / 1e6;
    this.elP50Ms = Number.isFinite(p50) ? round1(Math.max(0, p50)) : 0;
    this.elP95Ms = Number.isFinite(p95) ? round1(Math.max(0, p95)) : 0;
    this.elMaxMs = Number.isFinite(max) ? round1(Math.max(0, max)) : 0;
    this.elHistogram.reset();

    // 4. Host memory & storage
    await this.refreshHostMemory();
    if (now - this.storageLastAt >= 60_000 || (process.platform === 'darwin' && this.storageCache.purgeableBytes === 0 && this.history.length === 0)) {
      await this.refreshStorage();
    }

    // 5. Prune request window & record 1-minute history bucket
    this.pruneOldRequests(now);
    const minuteBucket = Math.floor(now / 60_000);
    const traffic1m = this.computeTrafficStats(now, WINDOW_1M_MS);
    const totalMem = os.totalmem();
    const hostMemUsedPct = totalMem > 0 ? round1((this.hostMemUsedBytes / totalMem) * 100) : 0;
    const point: HistoryPoint = {
      ts: minuteBucket * 60_000,
      label: bangkokHHMM(minuteBucket * 60_000),
      nodeCpuPct: this.nodeCpuPct,
      hostCpuPct: this.hostCpuPct,
      eventLoopP95Ms: this.elP95Ms,
      hostMemUsedPct,
      nodeRssMb: round1(process.memoryUsage().rss / (1024 * 1024)),
      reqPerMin: traffic1m.count,
      errors5xx: traffic1m.errors5xx,
      p95Ms: traffic1m.p95Ms,
    };
    if (minuteBucket === this.lastHistoryMinute && this.history.length > 0) {
      // Merge peak values within the same minute so spikes aren't smoothed away.
      const prev = this.history[this.history.length - 1];
      prev.nodeCpuPct = Math.max(prev.nodeCpuPct, point.nodeCpuPct);
      prev.hostCpuPct = Math.max(prev.hostCpuPct, point.hostCpuPct);
      prev.eventLoopP95Ms = Math.max(prev.eventLoopP95Ms, point.eventLoopP95Ms);
      prev.hostMemUsedPct = point.hostMemUsedPct;
      prev.nodeRssMb = point.nodeRssMb;
      prev.reqPerMin = point.reqPerMin;
      prev.errors5xx = Math.max(prev.errors5xx, point.errors5xx);
      prev.p95Ms = Math.max(prev.p95Ms, point.p95Ms);
    } else {
      this.lastHistoryMinute = minuteBucket;
      this.history.push(point);
      if (this.history.length > MAX_HISTORY_MINUTES) {
        this.history.splice(0, this.history.length - MAX_HISTORY_MINUTES);
      }
    }

    // 6. Evaluate alert thresholds
    this.evaluateAlerts(now);
  }

  private computeTrafficStats(now: number, windowMs: number) {
    const cutoff = now - windowMs;
    const durations: number[] = [];
    let errors5xx = 0;
    let slowCount = 0;
    for (let i = this.reqs.length - 1; i >= 0; i--) {
      const r = this.reqs[i];
      if (r.ts < cutoff) break;
      durations.push(r.ms);
      if (r.status >= 500) errors5xx++;
      if (r.ms >= SLOW_REQ_MS) slowCount++;
    }
    durations.sort((a, b) => a - b);
    return {
      count: durations.length,
      errors5xx,
      slowCount,
      p50Ms: round1(percentile(durations, 50)),
      p95Ms: round1(percentile(durations, 95)),
      maxMs: durations.length ? round1(durations[durations.length - 1]) : 0,
    };
  }

  evaluateAlerts(now = Date.now()): void {
    const totalMem = os.totalmem();
    const memUsedPct = totalMem > 0 ? round1((this.hostMemUsedBytes / totalMem) * 100) : 0;
    const t5m = this.computeTrafficStats(now, WINDOW_5M_MS);
    const availGb = this.storageCache.availableBytes / (1024 ** 3);
    const rawAvailGb = this.storageCache.rawAvailableBytes / (1024 ** 3);

    const conditions: Array<{ code: AlertCode; severity: AlertSeverity; title: string; detail: string } | null> = [
      this.elP95Ms >= 500
        ? { code: 'event_loop_lag', severity: 'critical', title: 'Node event loop stalled', detail: `Event-loop lag p95 is ${this.elP95Ms} ms (max ${this.elMaxMs} ms). Requests may freeze.` }
        : this.elP95Ms >= 150
          ? { code: 'event_loop_lag', severity: 'degraded', title: 'Elevated event-loop lag', detail: `Event-loop lag p95 is ${this.elP95Ms} ms (max ${this.elMaxMs} ms).` }
          : null,
      this.nodeCpuPct >= 90
        ? { code: 'node_cpu', severity: 'critical', title: 'Node CPU saturated', detail: `Node process CPU is ${this.nodeCpuPct}% (host CPU ${this.hostCpuPct}%).` }
        : this.nodeCpuPct >= 75
          ? { code: 'node_cpu', severity: 'degraded', title: 'High Node CPU', detail: `Node process CPU is ${this.nodeCpuPct}% (host CPU ${this.hostCpuPct}%).` }
          : null,
      memUsedPct >= 95
        ? { code: 'host_ram', severity: 'critical', title: 'Mac mini memory critically high', detail: `Host memory used is ${memUsedPct}% (Node RSS ${round1(process.memoryUsage().rss / (1024 * 1024))} MB).` }
        : memUsedPct >= 88
          ? { code: 'host_ram', severity: 'degraded', title: 'Mac mini memory elevated', detail: `Host memory used is ${memUsedPct}% (Node RSS ${round1(process.memoryUsage().rss / (1024 * 1024))} MB).` }
          : null,
      this.storageCache.totalBytes > 0 && (this.storageCache.usedPct >= 90 || availGb < 10 || rawAvailGb < 10)
        ? {
            code: 'disk_space',
            severity: 'critical',
            title: 'Disk space critically low',
            detail:
              rawAvailGb < 10 && availGb >= 10
                ? `Non-purgeable disk space is critically low (${round1(rawAvailGb)} GB raw free; ${round1(availGb)} GB incl. purgeable).`
                : `Disk ${this.storageCache.usedPct}% used (${round1(availGb)} GB free).`,
          }
        : this.storageCache.totalBytes > 0 && (this.storageCache.usedPct >= 82 || availGb < 20)
          ? { code: 'disk_space', severity: 'degraded', title: 'Disk space running low', detail: `Disk ${this.storageCache.usedPct}% used (${round1(availGb)} GB free).` }
          : null,
      t5m.errors5xx >= 10
        ? { code: 'http_5xx', severity: 'critical', title: 'HTTP 5xx spike', detail: `${t5m.errors5xx} server 5xx errors in the last 5 minutes (${t5m.count} requests).` }
        : t5m.errors5xx >= 3
          ? { code: 'http_5xx', severity: 'degraded', title: 'Elevated HTTP 5xx errors', detail: `${t5m.errors5xx} server 5xx errors in the last 5 minutes.` }
          : null,
      t5m.count >= 5 && t5m.p95Ms >= 1000
        ? { code: 'slow_requests', severity: 'degraded', title: 'Slow API responses', detail: `API p95 latency is ${t5m.p95Ms} ms over the last 5 minutes (${t5m.count} requests).` }
        : null,
    ];

    const present = new Map<AlertCode, NonNullable<(typeof conditions)[number]>>();
    for (const c of conditions) if (c) present.set(c.code, c);

    const allCodes: AlertCode[] = ['event_loop_lag', 'node_cpu', 'host_ram', 'disk_space', 'http_5xx', 'slow_requests'];
    const iso = new Date(now).toISOString();

    for (const code of allCodes) {
      const hit = present.get(code);
      if (hit) {
        const streak = (this.streaks.get(code) ?? 0) + 1;
        this.streaks.set(code, streak);
        // Require 2 consecutive samples (30s) before alerting to avoid transient spikes.
        if (streak >= 2) {
          const existing = this.activeAlerts.get(code);
          if (existing) {
            const escalated = existing.severity !== 'critical' && hit.severity === 'critical';
            existing.severity = hit.severity;
            existing.title = hit.title;
            existing.detail = hit.detail;
            existing.lastSeenAt = iso;
            if (escalated) this.notifyOwner(existing, false, now);
          } else {
            const alert: HealthAlert = {
              id: `${code}-${now}`,
              code,
              severity: hit.severity,
              title: hit.title,
              detail: hit.detail,
              startedAt: iso,
              lastSeenAt: iso,
              resolvedAt: null,
            };
            this.activeAlerts.set(code, alert);
            this.recentAlerts.unshift(alert);
            if (this.recentAlerts.length > 30) this.recentAlerts.length = 30;
            this.notifyOwner(alert, false, now);
          }
        }
      } else {
        this.streaks.set(code, 0);
        const existing = this.activeAlerts.get(code);
        if (existing) {
          existing.resolvedAt = iso;
          this.activeAlerts.delete(code);
          this.notifyOwner(existing, true, now);
        }
      }
    }
  }

  private notifyOwner(alert: HealthAlert, resolved: boolean, now: number): void {
    const tag = resolved ? 'RECOVERED' : alert.severity.toUpperCase();
    console.warn(`[StudyOS][HEALTH_ALERT] ${tag} ${alert.code}: ${alert.title} — ${alert.detail}`);
    if (!this.mailer || this.ownerAddresses.length === 0) return;
    if (!resolved) {
      const last = this.lastNotifiedAt.get(alert.code) ?? 0;
      if (now - last < ALERT_COOLDOWN_MS) return;
      this.lastNotifiedAt.set(alert.code, now);
    }
    const subject = resolved
      ? `[Termtrail RECOVERED] ${alert.title}`
      : `[Termtrail ${alert.severity.toUpperCase()}] ${alert.title}`;
    const text = [
      `Status: ${tag}`,
      `Host: ${os.hostname()}`,
      `Condition: ${alert.title}`,
      `Detail: ${alert.detail}`,
      `Time (Bangkok): ${new Date(now + 7 * 3600_000).toISOString().replace('T', ' ').slice(0, 19)} +07:00`,
      '',
      'Open /stats on termtrail.com to inspect live server health and slowest routes.',
    ].join('\n');
    for (const to of this.ownerAddresses) {
      void this.mailer.send({ to, subject, text }).catch(() => { /* never crash on alert mail failure */ });
    }
  }

  private readLogged5xx(): LoggedServerError[] {
    if (!this.logDir) return [];
    const todayBkk = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const candidates = ['termtrail.err.log', `termtrail.err.${todayBkk}.log`];
    const out: LoggedServerError[] = [];
    for (const file of candidates) {
      try {
        const text = readFileSync(join(this.logDir, file), 'utf8');
        const lines = text.split('\n');
        for (let i = lines.length - 1; i >= 0 && out.length < 30; i--) {
          const line = lines[i].trim();
          if (!line) continue;
          if (line.includes('[StudyOS][API_ERROR]') || /^(?:Error|TypeError|RangeError|ReferenceError|SyntaxError|SqliteError):/.test(line)) {
            out.push({ line: line.slice(0, 240), source: file });
          }
        }
      } catch { /* missing log file */ }
    }
    return out;
  }

  private readWatchdogStatus(): { lastLine: string | null; lastCheckedAt: string | null; status: string | null } {
    if (!this.logDir) return { lastLine: null, lastCheckedAt: null, status: null };
    try {
      const content = readFileSync(join(this.logDir, 'watchdog.log'), 'utf8').trim();
      if (!content) return { lastLine: null, lastCheckedAt: null, status: null };
      const lines = content.split('\n');
      const lastLine = lines[lines.length - 1] ?? null;
      if (!lastLine) return { lastLine: null, lastCheckedAt: null, status: null };
      const tsMatch = /^(\S+)\s+(OK|WARN|ALERT)\b/.exec(lastLine);
      return {
        lastLine: lastLine.slice(0, 240),
        lastCheckedAt: tsMatch ? tsMatch[1] : null,
        status: tsMatch ? tsMatch[2] : null,
      };
    } catch {
      return { lastLine: null, lastCheckedAt: null, status: null };
    }
  }

  snapshot(now = Date.now()): SystemHealthSnapshot {
    this.pruneOldRequests(now);
    const t1m = this.computeTrafficStats(now, WINDOW_1M_MS);
    const t15m = this.computeTrafficStats(now, WINDOW_15M_MS);

    const byRoute = new Map<string, { durations: number[]; errors5xx: number; slowCount: number }>();
    for (const r of this.reqs) {
      let bucket = byRoute.get(r.route);
      if (!bucket) { bucket = { durations: [], errors5xx: 0, slowCount: 0 }; byRoute.set(r.route, bucket); }
      bucket.durations.push(r.ms);
      if (r.status >= 500) bucket.errors5xx++;
      if (r.ms >= SLOW_REQ_MS) bucket.slowCount++;
    }
    const slowestRoutes: RoutePerfRow[] = [...byRoute.entries()]
      .map(([route, b]) => {
        b.durations.sort((a, z) => a - z);
        const sum = b.durations.reduce((n, x) => n + x, 0);
        return {
          route,
          count: b.durations.length,
          errors5xx: b.errors5xx,
          slowCount: b.slowCount,
          avgMs: round1(sum / b.durations.length),
          p95Ms: round1(percentile(b.durations, 95)),
          maxMs: round1(b.durations[b.durations.length - 1] ?? 0),
        };
      })
      .sort((a, b) => b.p95Ms - a.p95Ms || b.count - a.count)
      .slice(0, 12);

    const active = [...this.activeAlerts.values()];
    const status: HealthStatus = active.some((a) => a.severity === 'critical')
      ? 'critical'
      : active.length > 0
        ? 'degraded'
        : 'healthy';

    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const [l1, l5, l15] = os.loadavg();

    return {
      generatedAt: new Date(now).toISOString(),
      status,
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      hostUptimeSeconds: Math.floor(os.uptime()),
      cpu: {
        cores: os.cpus().length,
        hostCpuPct: this.hostCpuPct,
        nodeCpuPct: this.nodeCpuPct,
        loadAvg1m: round1(l1),
        loadAvg5m: round1(l5),
        loadAvg15m: round1(l15),
      },
      eventLoop: {
        p50Ms: this.elP50Ms,
        p95Ms: this.elP95Ms,
        maxMs: this.elMaxMs,
      },
      memory: {
        hostTotalBytes: totalMem,
        hostUsedBytes: this.hostMemUsedBytes,
        hostAvailableBytes: this.hostMemAvailBytes,
        hostUsedPct: totalMem > 0 ? round1((this.hostMemUsedBytes / totalMem) * 100) : 0,
        source: this.hostMemSource,
        nodeRssBytes: mem.rss,
        nodeHeapUsedBytes: mem.heapUsed,
        nodeHeapTotalBytes: mem.heapTotal,
      },
      storage: { ...this.storageCache },
      traffic: {
        windowMinutes: 15,
        requestsLast1m: t1m.count,
        requestsLast15m: t15m.count,
        errors5xxLast15m: t15m.errors5xx,
        slowRequestsLast15m: t15m.slowCount,
        p50Ms: t15m.p50Ms,
        p95Ms: t15m.p95Ms,
        maxMs: t15m.maxMs,
        slowestRoutes,
        recent5xx: this.recent5xx.slice(0, 30),
        logged5xx: this.readLogged5xx(),
      },
      alerts: {
        active,
        recent: this.recentAlerts.slice(0, 15),
        emailEnabled: !!this.mailer && this.ownerAddresses.length > 0,
      },
      watchdog: this.readWatchdogStatus(),
      history: this.history.slice(),
    };
  }
}
