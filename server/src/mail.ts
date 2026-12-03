/**
 * Sending email (owner 2026-12-03). The server sends ONE kind of email: the one about the privacy
 * notice (noticeFollowUp.ts). It goes through Cloudflare Email Service, because Cloudflare already
 * carries the site's traffic and receives hello@termtrail.com (privacy policy section 5), so no
 * other company sees the address. Its REST API, so no library:
 *
 *   POST https://api.cloudflare.com/client/v4/accounts/<CLOUDFLARE_ACCOUNT_ID>/email/sending/send
 *   Authorization: Bearer <CLOUDFLARE_EMAIL_TOKEN>   (a token with "Email Sending: Edit" only)
 *   { "to", "from", "subject", "text" }
 *
 * Read at https://developers.cloudflare.com/email-service/api/send-emails/rest-api/ on 2026-12-03
 * (Email Sending is in public beta since 16 April 2026). The answer lists each address under
 * `delivered`, `queued`, `permanent_bounces` or `suppressed_recipients`. Only `delivered` lets an
 * account be deleted (noticeFollowUp.ts): a queued email can still bounce later, and nothing here
 * would hear of it. A Hide My Email address is never sent to (sendsTo): there `delivered` would mean
 * only that Apple's relay took it.
 *
 * The token is the owner's: he sets it with deploy/set-env.sh; it is never in the repo and never
 * logged. Without both settings there is no mailer (mailerFromEnv → null): no email is sent, and so
 * nothing is deleted for want of one (noticeFollowUp.ts). Only this file, ai.ts, push.ts and
 * siteProbe.ts use the network (aiGateway.test.ts), and this file calls only that one Cloudflare address.
 */

export type SendOutcome =
  /** The receiving mail server took it: the only answer after which an account may be deleted. */
  | { outcome: "delivered" }
  /** Cloudflare took it and will keep trying, but it has not arrived yet: not sent again, and never a reason to delete. */
  | { outcome: "queued" }
  /** Not to this address: a permanent bounce, a suppressed address, an address we do not send to. */
  | { outcome: "undeliverable"; why: string }
  /** It may or may not have gone (no answer in time, Cloudflare failed, an answer we cannot read): never sent again, never a reason to delete. */
  | { outcome: "unknown"; why: string }
  /** Nothing was sent (rate limit, the domain still being set up, no connection): try again later. */
  | { outcome: "retry"; why: string }
  /** Nothing was sent: Cloudflare refused the request (the settings, or this one address). */
  | { outcome: "stop"; why: string };

export interface Mailer {
  send(msg: { to: string; subject: string; text: string }): Promise<SendOutcome>;
}

const API = "https://api.cloudflare.com/client/v4/accounts/";
/**
 * An address as plain as the ones Google signs in with (RFC 5321 dot-atom, ASCII: no dot at either
 * end of the name or two in a row); anything else is not sent to, so Cloudflare never refuses it.
 */
const ATOM = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+";
const LABEL = "[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?";
const ADDRESS = new RegExp(`^${ATOM}(?:\\.${ATOM})*@${LABEL}(?:\\.${LABEL})+$`);

/** Names that never receive mail (RFC 2606, RFC 6761): the single-user era's legacy@studyos.local, test accounts. */
const NO_MAIL = /\.(local|localhost|invalid|test|example)$/i;

export function isPlainAddress(value: string): boolean {
  return ADDRESS.test(value) && value.length <= 254 && value.indexOf("@") <= 64 && !NO_MAIL.test(value);
}

/**
 * Sign in with Apple's private relay domains (the addresses its "Hide My Email" gives an app). The
 * store branch's appleId.ts has the same list (its own isRelayAddress): keep the two equal, or have one use the other, when the branches are merged.
 */
const RELAY_DOMAINS = new Set(["privaterelay.appleid.com", "private.icloud.com"]);

/**
 * An address Sign in with Apple's "Hide My Email" made: its domain is exactly one of those relay
 * domains. (iCloud+ Hide My Email addresses made outside Sign in with Apple end in @icloud.com, like
 * any iCloud address: they cannot be told apart, so they count as ordinary addresses.)
 * Cloudflare's "delivered" for it would mean Apple's relay took the email, not that it reached her
 * (Apple forwards it only while she keeps forwarding on, and only from senders registered with
 * Apple), so delivery there can never be confirmed: such an account is never deleted by the
 * unread-notice rule (owner 2026-12-03, Q1: "Never delete these"), and so it is never sent the email,
 * which gives a deletion date (sendsTo; owner 2026-12-03: "Skip them").
 */
export function isRelayAddress(email: string): boolean {
  const e = String(email ?? "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  return at > 0 && RELAY_DOMAINS.has(e.slice(at + 1));
}

/**
 * An address the notice email is ever sent to: a plain one (isPlainAddress) that is not a Hide My
 * Email one (isRelayAddress). Any other is marked undeliverable on its day, never emailed and never
 * deleted by that rule (noticeFollowUp.ts), and the mailer refuses it too.
 */
export function sendsTo(email: string): boolean {
  return isPlainAddress(email) && !isRelayAddress(email);
}

type CloudflareAnswer = {
  success?: unknown;
  errors?: { code?: unknown; message?: unknown }[];
  result?: { delivered?: unknown; queued?: unknown; permanent_bounces?: unknown; suppressed_recipients?: unknown } | null;
};

const lists = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((v) => String(typeof v === "object" && v && "address" in v ? (v as { address: unknown }).address : v).trim().toLowerCase()) : [];

/** What one answer from Cloudflare means for the address it was sent to. Exported for the tests. */
export function readAnswer(status: number, body: CloudflareAnswer | null, to: string): SendOutcome {
  // A 2xx is read first: whatever else it carries, it can never become "nothing was sent" (a second email).
  if (status >= 200 && status < 300) {
    if (body?.success !== true) return { outcome: "unknown", why: `an answer that does not say what happened (${status})` };
    const address = to.trim().toLowerCase();
    const r = body.result ?? {};
    if (lists(r.delivered).includes(address)) return { outcome: "delivered" };
    if (lists(r.permanent_bounces).includes(address)) return { outcome: "undeliverable", why: "permanent bounce" };
    if (lists(r.suppressed_recipients).includes(address)) return { outcome: "undeliverable", why: "suppressed address" };
    if (lists(r.queued).includes(address)) return { outcome: "queued" };
    return { outcome: "unknown", why: "the answer does not list the address" };
  }
  const codes = (body?.errors ?? []).map((e) => Number(e?.code)).filter(Number.isFinite);
  if (status === 429 || codes.includes(10004)) return { outcome: "retry", why: "rate limit (429)" };
  if (codes.includes(10206)) return { outcome: "retry", why: "the sending domain is still being set up (10206)" };
  if (codes.includes(10205)) return { outcome: "undeliverable", why: "suppressed address" };
  // Cloudflare itself failed: the email may already have gone.
  if (status >= 500) return { outcome: "unknown", why: `Cloudflare answered ${status}` };
  return { outcome: "stop", why: `Cloudflare refused the request (${status}${codes.length ? `, code ${codes.join("/")}` : ""})` };
}

/** Failures that happen before anything reaches Cloudflare (no network, no name, nothing listening): nothing was sent. */
const NOT_CONNECTED = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "ENETDOWN", "UND_ERR_CONNECT_TIMEOUT"]);

function notConnected(err: unknown): boolean {
  for (let e = err as { code?: unknown; cause?: unknown } | undefined, depth = 0; e && depth < 4; e = e.cause as typeof e, depth++) {
    if (typeof e.code === "string" && NOT_CONNECTED.has(e.code)) return true;
  }
  return false;
}

export function cloudflareMailer(opts: {
  accountId: string;
  token: string;
  from: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): Mailer {
  if (!/^[0-9a-f]{32}$/i.test(opts.accountId)) throw new Error("CLOUDFLARE_ACCOUNT_ID is not a Cloudflare account ID (32 hex characters)");
  if (!opts.token.trim()) throw new Error("CLOUDFLARE_EMAIL_TOKEN is empty");
  // A header cannot carry anything else: such a token would fail every request in a way that looks unclear.
  if (!/^[\x21-\x7e]+$/.test(opts.token.trim())) throw new Error("CLOUDFLARE_EMAIL_TOKEN has a character no token has (a space, a curly quote?)");
  if (!isPlainAddress(opts.from)) throw new Error("MAIL_FROM is not an email address");
  const url = `${API}${opts.accountId.toLowerCase()}/email/sending/send`;
  const send = opts.fetch ?? globalThis.fetch;
  return {
    async send({ to, subject, text }) {
      if (!isPlainAddress(to)) return { outcome: "undeliverable", why: "not a plain email address" };
      if (isRelayAddress(to)) return { outcome: "undeliverable", why: "a Hide My Email address (never emailed)" };
      let res: Response;
      try {
        res = await send(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${opts.token.trim()}`, "Content-Type": "application/json" },
          body: JSON.stringify({ to, from: opts.from, subject, text }),
          redirect: "error",
          signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
        });
      } catch (err) {
        if (notConnected(err)) return { outcome: "retry", why: "no connection to Cloudflare" };
        // Sent, but no answer in time: it may or may not have gone. Never sent again (the email says it is the only one).
        return { outcome: "unknown", why: "no answer from Cloudflare" };
      }
      let body: CloudflareAnswer | null = null;
      try { body = (await res.json()) as CloudflareAnswer; } catch { body = null; }
      return readAnswer(res.status, body, to);
    },
  };
}

/** The mailer the settings describe, or null when they do not describe one (then nothing is sent). */
export function mailerFromEnv(env: { accountId: string; token: string; from: string }): Mailer | null {
  if (!env.accountId || !env.token) return null;
  return cloudflareMailer(env);
}
