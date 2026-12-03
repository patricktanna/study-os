/**
 * There is ONE way into an account: signIn in auth.ts, which checks the invite list and closed
 * sign-ups before anything is read or written (owner 2026-12-02, decision 3). This reads the
 * server's code and fails if someone adds a way to make or reach an account that skips it.
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".ts") ? [join(dir, e.name)] : []));
const sources = files(SRC).map((path) => ({ name: path.slice(SRC.length), text: readFileSync(path, "utf8") }));
const auth = sources.find((s) => s.name === "auth.ts")!.text;
const body = (text: string, start: string) => {
  const from = text.indexOf(start);
  expect(from, start).toBeGreaterThanOrEqual(0);
  // The body is the first brace that ends a line (parameter and return types stay on their lines).
  let depth = 0, i = text.indexOf("{\n", from);
  for (const begin = i; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) return text.slice(begin, i + 1);
  }
  throw new Error(`no body for ${start}`);
};

describe("one way into an account", () => {
  it("makes accounts in one place only (findOrCreateUser)", () => {
    const inserts = sources.flatMap((s) => [...s.text.matchAll(/INSERT\s+(?:OR\s+\w+\s+)?INTO\s+users\b/gi)].map(() => s.name));
    expect(inserts).toEqual(["auth.ts"]);
    expect(body(auth, "export function findOrCreateUser")).toMatch(/INSERT INTO users/);
  });

  it("reaches findOrCreateUser and accountForSignIn only through signIn", () => {
    for (const s of sources.filter((s) => s.name !== "auth.ts")) {
      expect(s.text, s.name).not.toMatch(/\bfindOrCreateUser\(|\baccountForSignIn\(/);
    }
    // In auth.ts: findOrCreateUser is called only by accountForSignIn, which is called only by signIn.
    const outside = (fn: string, owner: string) => auth.replace(body(auth, `export function ${owner}`), "").replace(`export function ${fn}(`, "");
    expect(outside("findOrCreateUser", "accountForSignIn")).not.toMatch(/\bfindOrCreateUser\(/);
    expect(outside("accountForSignIn", "signIn")).not.toMatch(/\baccountForSignIn\(/);
    // signIn checks the invite list first, before anything else.
    expect(body(auth, "export function signIn").replace(/\s+/g, " ")).toMatch(/^\{ if \(!isInvited\(profile\.email, rules\.invited\)\) return \{ refused: "NOT_INVITED" \};/);
  });

  it("every sign-in route goes through signIn (Google's verify and the dev login)", () => {
    const setup = body(auth, "export function setupAuth");
    expect(setup.match(/\bsignIn\(db,/g)?.length).toBe(2);
    expect(setup).not.toMatch(/\bfindOrCreateUser\(|\baccountForSignIn\(/);
    // No session is made for an id without checking the account (the app's code redeem).
    expect(setup).toMatch(/SELECT 1 FROM users WHERE id = \?/);
  });

  it("logs no account ids on sign-in, and nothing on who-am-I (decision 4(j))", () => {
    expect(auth).not.toMatch(/who am I/i);
    expect(auth).not.toMatch(/\.id\.slice\(0, 8\)|userId\.slice\(0, 8\)/);
    expect(body(auth, 'router.get("/auth/me"')).not.toMatch(/signInLog|console\./);
  });
});
