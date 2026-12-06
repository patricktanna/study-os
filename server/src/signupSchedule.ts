/** The owner-approved public beta opens at midnight Bangkok, evaluated per request. */
export function betaHasOpened(date: string | undefined, now = Date.now()): boolean {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const start = Date.parse(`${date}T00:00:00+07:00`);
  return Number.isFinite(start) && new Date(start + 7 * 3600_000).toISOString().slice(0,10) === date && now >= start;
}
