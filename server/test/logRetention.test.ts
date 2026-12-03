/**
 * Server logs are deleted after 90 days (server/src/logRetention.ts; owner 2026-12-02, decision 5).
 */
import { describe, it, expect } from "vitest";
import { closeSync, mkdtempSync, openSync, readFileSync, readdirSync, writeFileSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { trimLogs } from "../src/logRetention.js";
import { bangkokToday } from "../src/api.js";

const folder = () => mkdtempSync(join(tmpdir(), "logs-"));

describe("log retention", () => {
  it("moves what the live files hold into today's dated file and empties them; touches nothing else", () => {
    const dir = folder();
    const now = new Date();
    const today = bangkokToday(now);
    writeFileSync(join(dir, "termtrail.out.log"), "one\n");
    writeFileSync(join(dir, "termtrail.err.log"), "");
    writeFileSync(join(dir, "other.txt"), "keep");
    writeFileSync(join(dir, "cloudflared.log"), "not ours");
    expect(trimLogs(dir, now)).toEqual({ rotated: 1, deleted: 0 });
    expect(readFileSync(join(dir, `termtrail.out.${today}.log`), "utf8")).toBe("one\n");
    expect(readFileSync(join(dir, "termtrail.out.log"), "utf8")).toBe("");
    // Run again: nothing is copied twice. New lines join the same day's file.
    expect(trimLogs(dir, now)).toEqual({ rotated: 0, deleted: 0 });
    writeFileSync(join(dir, "termtrail.out.log"), "two\n", { flag: "a" });
    trimLogs(dir, now);
    expect(readFileSync(join(dir, `termtrail.out.${today}.log`), "utf8")).toBe("one\ntwo\n");
    expect(readFileSync(join(dir, "other.txt"), "utf8")).toBe("keep");
    expect(readFileSync(join(dir, "cloudflared.log"), "utf8")).toBe("not ours");
    expect(readdirSync(dir).sort()).toEqual([".termtrail.err.rotated", ".termtrail.out.rotated", "cloudflared.log", "other.txt", "termtrail.err.log", `termtrail.out.${today}.log`, "termtrail.out.log"]);
  });

  it("a writer that appends (launchd: 'AP' in lsof) carries on from the start after the file is emptied", () => {
    const dir = folder();
    const live = join(dir, "termtrail.out.log");
    const fd = openSync(live, "a");
    writeSync(fd, "a");
    trimLogs(dir);
    writeSync(fd, "b");
    closeSync(fd);
    expect(readFileSync(live, "utf8")).toBe("b");
    // Control: a writer that does NOT append would leave a hole of zero bytes, so the test can tell.
    const other = join(dir, "control.err.log");
    writeFileSync(other, "");
    const plain = openSync(other, "r+");
    writeSync(plain, "a");
    trimLogs(dir);
    writeSync(plain, "b");
    closeSync(plain);
    expect(readFileSync(other, "latin1")).toBe("\u0000b");
  });

  it("deletes dated files from 89 or more days ago, so no line is kept beyond 90 days", () => {
    const dir = folder();
    const now = new Date("2027-03-02T05:00:00Z"); // 12:00 in Bangkok
    for (const d of ["2026-11-20", "2026-12-03", "2026-12-04", "2027-03-01"]) {
      writeFileSync(join(dir, `termtrail.out.${d}.log`), d);
      writeFileSync(join(dir, `termtrail.err.${d}.log`), d);
    }
    writeFileSync(join(dir, "notes.2026-01-01.txt"), "not a log");
    expect(trimLogs(dir, now)).toEqual({ rotated: 0, deleted: 4 });
    expect(readdirSync(dir).sort()).toEqual([
      "notes.2026-01-01.txt",
      "termtrail.err.2026-12-04.log", "termtrail.err.2027-03-01.log",
      "termtrail.out.2026-12-04.log", "termtrail.out.2027-03-01.log",
    ]);
  });

  it("dates what a live file held by its OLDEST possible line: a file collecting for 100 days leaves nothing over 90", () => {
    const dir = folder();
    const now = new Date("2027-03-02T05:00:00Z");
    const DAY = 86_400_000;
    // launchd has written this file since the service was set up, 100 days ago, before any rotation.
    writeFileSync(join(dir, "termtrail.out.log"), "user 1234abcd signed in (100 days ago)\n...\n");
    const born = now.getTime() - 100 * DAY;
    const result = trimLogs(dir, now, { bornAt: () => born });
    expect(result).toEqual({ rotated: 1, deleted: 1 }); // dated 100 days back: gone at once
    expect(readdirSync(dir).filter((n) => !n.startsWith(".")).sort()).toEqual(["termtrail.out.log"]);
    expect(readFileSync(join(dir, "termtrail.out.log"), "utf8")).toBe("");

    // After that, each move is dated by the previous one: lines written since.
    const later = new Date(now.getTime() + 3 * DAY);
    writeFileSync(join(dir, "termtrail.out.log"), "new line\n", { flag: "a" });
    trimLogs(dir, later, { bornAt: () => born });
    expect(readdirSync(dir).filter((n) => !n.startsWith(".")).sort()).toEqual([`termtrail.out.${bangkokToday(now)}.log`, "termtrail.out.log"]);

    // A backlog (the server was not running for 40 days): dated by its oldest possible line, not today.
    const muchLater = new Date(later.getTime() + 40 * DAY);
    writeFileSync(join(dir, "termtrail.out.log"), "backlog\n", { flag: "a" });
    trimLogs(dir, muchLater, { bornAt: () => born });
    expect(readFileSync(join(dir, `termtrail.out.${bangkokToday(later)}.log`), "utf8")).toBe("backlog\n");
    // ...and it goes 89 days after that day, with everything else in it.
    const end = new Date(later.getTime() + 89 * DAY);
    trimLogs(dir, end, { bornAt: () => born });
    expect(readdirSync(dir).some((n) => n.includes(bangkokToday(later)))).toBe(false);
  });

  it("when the system cannot say when the live file was made, and it was never rotated, its content goes at once", () => {
    const dir = folder();
    writeFileSync(join(dir, "termtrail.err.log"), "unknown age\n");
    expect(trimLogs(dir, new Date(), { bornAt: () => null })).toEqual({ rotated: 1, deleted: 1 });
    expect(readdirSync(dir).filter((n) => !n.startsWith(".")).sort()).toEqual(["termtrail.err.log"]);
  });

  it("is set up on the Mac by deploy/update.sh (LOG_DIR), before the service restarts", () => {
    const script = readFileSync(new URL("../../deploy/update.sh", import.meta.url), "utf8");
    const add = script.indexOf("grep -q '^LOG_DIR=' \"$ENV_FILE\" || printf 'LOG_DIR=%s\\n' \"$HOME/termtrail/logs\" >> \"$ENV_FILE\"");
    expect(add).toBeGreaterThan(0);
    expect(add).toBeLessThan(script.indexOf('STEP="restart"; RESTARTED=1'));
    // and the logs it names are the ones launchd writes
    expect(readFileSync(new URL("../../deploy/com.amsima.termtrail.plist", import.meta.url), "utf8")).toContain("__HOME__/termtrail/logs/termtrail.out.log");
  });
});
