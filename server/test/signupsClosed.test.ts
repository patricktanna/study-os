import { describe, expect, it, vi, afterEach } from "vitest";
import { openDb } from "../src/db.js";
import { accountForSignIn, findOrCreateUser } from "../src/auth.js";
import { signupState } from "../src/env.js";

// Before the beta the live site takes no new accounts (owner 2026-12-02): SIGNUPS_CLOSED=true
// lets only existing accounts sign in, and the sign-in page says when sign-ups open (BETA_OPENS).
describe("sign-ups closed", () => {
  afterEach(() => vi.useRealTimers());
  it("tells the sign-in page whether new accounts may be made, and from when", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T16:59:59Z"));
    expect(signupState({ signupsClosed: false, betaOpens: "2026-12-07" })).toEqual({ signupsOpen: true, betaOpens: null });
    expect(signupState({ signupsClosed: true, betaOpens: "2026-12-07" })).toEqual({ signupsOpen: false, betaOpens: "2026-12-07" });
    // A date that is not a real YYYY-MM-DD is left out rather than shown wrong.
    expect(signupState({ signupsClosed: true, betaOpens: "7 Dec" })).toEqual({ signupsOpen: false, betaOpens: null });
    expect(signupState({ signupsClosed: true, betaOpens: "" })).toEqual({ signupsOpen: false, betaOpens: null });
  });

  it("lets an existing account sign in, whatever capitals the address arrives in", () => {
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "student@example.com" });
    expect(accountForSignIn(db, { email: "Student@Example.com", googleId: "g-1" }, false)).toBe(id);
    // and links the Google identity, as an ordinary sign-in does
    expect((db.prepare("SELECT google_id FROM users WHERE id = ?").get(id) as { google_id: string }).google_id).toBe("g-1");
  });

  it("makes nothing for someone without an account", () => {
    const db = openDb(":memory:");
    const count = () => (db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).n;
    const before = count();
    expect(accountForSignIn(db, { email: "stranger@example.com" }, false)).toBeNull();
    expect(count()).toBe(before);
    expect(db.prepare("SELECT 1 FROM user_profiles up JOIN users u ON u.id = up.user_id WHERE u.email = ?").get("stranger@example.com")).toBeUndefined();
  });

  it("makes the account as before while sign-ups are open", () => {
    const db = openDb(":memory:");
    const id = accountForSignIn(db, { email: "new@example.com" }, true);
    expect(id).toBeTruthy();
    expect(accountForSignIn(db, { email: "new@example.com" }, false)).toBe(id);
  });
});
