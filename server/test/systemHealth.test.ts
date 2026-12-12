import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { openDb } from '../src/db.js';
import { findOrCreateUser } from '../src/auth.js';
import { createSiteStatsRouter } from '../src/siteStats.js';
import { computeStorageUsage, parseDarwinImportantAvailableBytes, parseDarwinVmStat, SystemHealthMonitor } from '../src/systemHealth.js';
import type { Mailer } from '../src/mail.js';

describe('systemHealth monitor', () => {
  it('parses macOS vm_stat treating inactive/purgeable pages as available memory', () => {
    const sample = [
      'Mach Virtual Memory Statistics: (page size of 16384 bytes)',
      'Pages free:                               10000.',
      'Pages active:                            400000.',
      'Pages inactive:                          200000.',
      'Pages speculative:                         5000.',
      'Pages wired down:                        150000.',
      'Pages purgeable:                          50000.',
      'Pages occupied by compressor:            100000.',
    ].join('\n');
    const total = 16 * 1024 ** 3;
    const parsed = parseDarwinVmStat(sample, total);
    expect(parsed).not.toBeNull();
    // Available = (10000 + 200000 + 5000 + 50000) * 16384 = 4,341,760,000 (~4.04 GB)
    expect(parsed!.availableBytes).toBe(265_000 * 16384);
    expect(parsed!.usedBytes).toBe(total - 265_000 * 16384);
  });

  it('parses macOS important-usage disk capacity and counts APFS purgeable space as available', () => {
    expect(parseDarwinImportantAvailableBytes('76295526193\n')).toBe(76_295_526_193);
    expect(parseDarwinImportantAvailableBytes('')).toBeNull();
    expect(parseDarwinImportantAvailableBytes('ERR')).toBeNull();

    const total = 245_107_195_904;
    const rawAvail = 36_577_898_496;
    const rawUsed = total - rawAvail;
    const withPurgeable = computeStorageUsage({
      totalBytes: total,
      rawAvailableBytes: rawAvail,
      rawUsedBytes: rawUsed,
      importantAvailableBytes: 76_295_526_193,
    });
    expect(withPurgeable.availableBytes).toBe(76_295_526_193);
    expect(withPurgeable.rawAvailableBytes).toBe(rawAvail);
    expect(withPurgeable.purgeableBytes).toBe(76_295_526_193 - rawAvail);
    expect(withPurgeable.usedPct).toBeCloseTo(68.9, 1);

    const fallback = computeStorageUsage({
      totalBytes: total,
      rawAvailableBytes: rawAvail,
      rawUsedBytes: rawUsed,
      importantAvailableBytes: null,
    });
    expect(fallback.availableBytes).toBe(rawAvail);
    expect(fallback.purgeableBytes).toBe(0);
    expect(fallback.usedPct).toBeCloseTo(85.1, 1);
  });

  it('tracks route p95 latency, slow requests, and 5xx spikes with hysteresis and recovery alerts', async () => {
    const sent: Array<{ to: string; subject: string; text: string }> = [];
    const mailer: Mailer = {
      send: vi.fn(async (msg) => { sent.push(msg); return { outcome: 'delivered' as const }; }),
    };
    const monitor = new SystemHealthMonitor({
      dbPath: ':memory:',
      mailer,
      ownerEmails: 'owner@termtrail.com',
      autoStart: false,
    });
    const now = Date.now();
    monitor.recordRequest('GET /api/trail', 200, 120, now - 5_000);
    monitor.recordRequest('GET /api/trail', 200, 820, now - 4_000);
    monitor.recordRequest('GET /api/calendar', 200, 12, now - 3_000);
    // Inject 10 HTTP 500s in last 5 min to trigger critical http_5xx alert after 2 consecutive checks.
    for (let i = 0; i < 10; i++) {
      monitor.recordRequest('PUT /api/term-courses', 500, 30, now - 1_000);
    }

    // First sample: streak = 1 (not yet firing to avoid single-spike false alarms).
    monitor.evaluateAlerts(now);
    expect(monitor.snapshot(now).alerts.active.some((a) => a.code === 'http_5xx')).toBe(false);

    // Second consecutive sample: streak = 2 -> fires critical alert and emails owner.
    monitor.evaluateAlerts(now + 15_000);
    const snap = monitor.snapshot(now + 15_000);
    expect(snap.status).toBe('critical');
    expect(snap.alerts.active.some((a) => a.code === 'http_5xx' && a.severity === 'critical')).toBe(true);
    expect(snap.traffic.slowestRoutes[0]).toMatchObject({ route: 'GET /api/trail', count: 2, slowCount: 1, maxMs: 820 });
    expect(sent.some((m) => m.subject.includes('CRITICAL') && m.subject.includes('5xx') && m.to === 'owner@termtrail.com')).toBe(true);

    // After the 5-min window passes, alert resolves and sends recovery email.
    const later = now + 6 * 60_000;
    monitor.evaluateAlerts(later);
    const recovered = monitor.snapshot(later);
    expect(recovered.alerts.active.some((a) => a.code === 'http_5xx')).toBe(false);
    expect(sent.some((m) => m.subject.includes('RECOVERED') && m.subject.includes('5xx'))).toBe(true);
    monitor.stop();
  });

  it('serves /api/owner-stats/system only to configured owners', async () => {
    const db = openDb(':memory:');
    const owner = findOrCreateUser(db, { email: 'owner@termtrail.com' });
    const student = findOrCreateUser(db, { email: 'student@termtrail.com' });
    const monitor = new SystemHealthMonitor({ dbPath: ':memory:', autoStart: false });
    await monitor.sampleOnce();

    let currentUser: string | null = null;
    const app = express();
    app.use((req, _res, next) => { if (currentUser) (req as any).user = { id: currentUser }; next(); });
    app.use('/api', createSiteStatsRouter(db, 'owner@termtrail.com', monitor));
    const server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      expect((await fetch(`${base}/api/owner-stats/system`)).status).toBe(401);
      currentUser = student;
      expect((await fetch(`${base}/api/owner-stats/system`)).status).toBe(403);
      currentUser = owner;
      const res = await fetch(`${base}/api/owner-stats/system`);
      expect(res.status).toBe(200);
      const body = await res.json() as any;
      expect(body.available).toBe(true);
      expect(body.cpu.cores).toBeGreaterThan(0);
      expect(body.memory.hostTotalBytes).toBeGreaterThan(0);
      expect(body.history.length).toBeGreaterThanOrEqual(1);
    } finally {
      monitor.stop();
      server.close();
      db.close();
    }
  });
});
