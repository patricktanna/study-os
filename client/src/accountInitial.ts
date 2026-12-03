/**
 * How the account button names who is signed in (owner 2026-12-02): by her email address only.
 * Termtrail keeps no name and no picture from Google, so the button shows the first letter of her
 * email in capitals, and its label and the account menu show the email.
 *
 * These read `email` and nothing else, so an answer from an older server, or one an older page
 * kept, that still carries the old name and picture fields shows exactly the same: never the old
 * name or picture (server/test/noNameOrPhoto.test.ts).
 */

/** Her email address, or "" when there is none. */
export function accountEmail(account: { email?: unknown } | null | undefined): string {
  return typeof account?.email === "string" ? account.email.trim() : "";
}

/** The first letter of her email address, in capitals ("?" without one). */
export function accountInitial(account: { email?: unknown } | null | undefined): string {
  const first = Array.from(accountEmail(account))[0];
  return first ? first.toUpperCase() : "?";
}
