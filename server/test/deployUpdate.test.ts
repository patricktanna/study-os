/**
 * deploy/update.sh, run for real on throwaway git repositories with stand-ins for npm, launchctl,
 * curl and sleep (TERMTRAIL_TEST_BIN). What it must guarantee (privacy review, 2026-12-02):
 * - an interim privacy policy is refused BEFORE the checkout changes (nothing new on disk, so no
 *   restart can start a new server with an old app);
 * - after the checkout moves, the NEW copy of the script runs;
 * - the live client/dist is replaced only after the build and the tests passed, and a failure at any
 *   step puts the previous checkout, packages and build back (and restarts it if it had restarted).
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = readFileSync(new URL("../../deploy/update.sh", import.meta.url), "utf8");
const POLICY = (status: "interim" | "final") => `export const POLICY_STATUS: "interim" | "final" = "${status}";\n`;
const gitEnv = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.test", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.test" };

let root = "", home = "", app = "", work = "", bin = "";
const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", args, { cwd, env: { ...process.env, ...gitEnv, HOME: home }, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const write = (path: string, text: string, mode?: number) => { mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, text); if (mode) chmodSync(path, mode); };
const calls = () => (existsSync(join(home, "calls.log")) ? readFileSync(join(home, "calls.log"), "utf8").trim().split("\n") : []);

/** Commit a new version upstream: the policy status, a marker, and the script (with a line saying the new copy ran). */
function publish(status: "interim" | "final", marker: string) {
  write(join(work, "client/src/legal/policy.ts"), POLICY(status));
  write(join(work, "marker.txt"), marker);
  write(join(work, "deploy/update.sh"), SCRIPT.replace('cd "$APP"\n', 'cd "$APP"\n[ "${1:-}" = "--pulled" ] && echo "new copy ran" >> "$HOME/ran.log"\n'));
  git(work, "add", "-A");
  git(work, "commit", "-qm", marker);
  git(work, "push", "-q", "origin", "main");
}

function run() {
  return spawnSync("bash", [join(app, "deploy/update.sh")], {
    env: { ...gitEnv, HOME: home, TERMTRAIL_TEST_BIN: bin, PATH: "/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin" },
    encoding: "utf8",
    timeout: 60_000,
  });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "update-sh-"));
  home = join(root, "home"); app = join(home, "termtrail/app"); work = join(root, "work"); bin = join(root, "bin");
  mkdirSync(home, { recursive: true });
  git(root, "init", "-q", "--bare", "-b", "main", "upstream.git");
  git(root, "clone", "-q", join(root, "upstream.git"), "work");
  // The version running now: final policy, the CURRENT script (as on the Mac after the first update).
  write(join(work, "client/src/legal/policy.ts"), POLICY("final"));
  write(join(work, "marker.txt"), "v1");
  write(join(work, "deploy/update.sh"), SCRIPT);
  git(work, "add", "-A");
  git(work, "commit", "-qm", "v1");
  git(work, "push", "-q", "-u", "origin", "main");
  git(root, "clone", "-q", join(root, "upstream.git"), app);
  write(join(app, "client/dist/index.html"), "OLD");
  write(join(home, "termtrail/termtrail.env"), "BASE_PATH=\nPORT=1\nLOG_DIR=/tmp/x\n");
  // Stand-ins: npm writes the new build where it was asked to; `npm test` fails while ~/fail-tests exists.
  write(join(bin, "npm"), `#!/bin/bash
echo "npm $*" >> "$HOME/calls.log"
case "$*" in
  "run build --workspace client"*) mkdir -p client/dist.next && echo NEW > client/dist.next/index.html && echo '{}' > client/dist.next/build-policy.json ;;
  test) if [ -f "$HOME/fail-tests" ]; then exit 1; fi ;;
esac
exit 0
`, 0o755);
  write(join(bin, "launchctl"), `#!/bin/bash\necho "launchctl $*" >> "$HOME/calls.log"\n`, 0o755);
  write(join(bin, "curl"), `#!/bin/bash\nif [ -f "$HOME/unhealthy" ]; then exit 7; fi\nexit 0\n`, 0o755);
  write(join(bin, "sleep"), `#!/bin/bash\nexit 0\n`, 0o755);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const head = () => git(app, "rev-parse", "HEAD");
const live = () => readFileSync(join(app, "client/dist/index.html"), "utf8").trim();

describe("deploy/update.sh", () => {
  it("refuses an interim policy before anything changes: same commit, same files, nothing built or restarted", () => {
    const before = head();
    publish("interim", "v2-interim");
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/refused: the privacy policy is still interim/);
    expect(head()).toBe(before);
    expect(readFileSync(join(app, "marker.txt"), "utf8")).toBe("v1");
    expect(calls()).toEqual([]);
    expect(live()).toBe("OLD");
  });

  it("refuses a checkout with local changes, and changes nothing", () => {
    writeFileSync(join(app, "marker.txt"), "edited by hand");
    publish("final", "v2");
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/local changes/);
    expect(readFileSync(join(app, "marker.txt"), "utf8")).toBe("edited by hand");
    expect(calls()).toEqual([]);
  });

  it("deploys a final policy: the new script runs, the build is swapped in after the tests, then one restart", () => {
    publish("final", "v2");
    const r = run();
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/updated and healthy/);
    expect(head()).toBe(git(work, "rev-parse", "HEAD"));
    expect(readFileSync(join(home, "ran.log"), "utf8")).toBe("new copy ran\n");
    expect(live()).toBe("NEW");
    expect(existsSync(join(app, "client/dist.next"))).toBe(false);
    expect(existsSync(join(app, "client/dist.prev"))).toBe(false);
    const log = calls();
    expect(log.filter((l) => l.startsWith("launchctl"))).toHaveLength(1);
    expect(log.indexOf("npm test")).toBeLessThan(log.findIndex((l) => l.startsWith("launchctl")));
    expect(log[0]).toBe("npm ci");
    expect(log[1]).toMatch(/^npm run build --workspace client -- --outDir dist\.next/);
  });

  it("failed tests: the previous checkout, packages and build are back, and nothing was restarted", () => {
    const before = head();
    publish("final", "v2");
    writeFileSync(join(home, "fail-tests"), "");
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/update FAILED at step: tests/);
    expect(head()).toBe(before);
    expect(readFileSync(join(app, "marker.txt"), "utf8")).toBe("v1");
    expect(live()).toBe("OLD");
    expect(existsSync(join(app, "client/dist.next"))).toBe(false);
    const log = calls();
    expect(log.filter((l) => l.startsWith("launchctl"))).toEqual([]);
    expect(log.at(-1)).toBe("npm ci --no-audit --no-fund"); // the previous version's packages
  });

  it("no answer after the restart: everything is put back and the previous version restarted", () => {
    const before = head();
    publish("final", "v2");
    writeFileSync(join(home, "unhealthy"), "");
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/update FAILED at step: health check/);
    expect(head()).toBe(before);
    expect(live()).toBe("OLD");
    expect(calls().filter((l) => l.startsWith("launchctl"))).toHaveLength(2);
  });
});
