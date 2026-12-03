/**
 * How students reach the server (privacy policy section 9: "Every connection to termtrail.com is
 * encrypted", and the server "accepts connections only through Cloudflare's tunnel"). The code
 * keeps both true by itself, whatever Cloudflare's dashboard says:
 * - listenHost (env.ts reads it): in production the server listens on this computer only
 *   (127.0.0.1 or ::1), so the tunnel is the only way in; any other HOST refuses to start.
 * - httpsOnly: in production every answer carries Strict-Transport-Security (browsers then never
 *   use plain http for the site again), and a request that reached Cloudflare over plain http
 *   (X-Forwarded-Proto: http) is sent on to the same address over https.
 * server/test/transport.test.ts checks both.
 */
import type { NextFunction, Request, Response } from "express";

/** One year; browsers refuse plain http for the site for this long after any answer. */
export const HSTS = "max-age=31536000";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "::1", "localhost"]);

/**
 * The address to listen on. Outside production: HOST, or every address when unset (development,
 * tests). In production: HOST if it is this computer (127.0.0.1, ::1 or localhost), 127.0.0.1 when
 * unset, and anything else is refused: the server must never be reachable except through the tunnel.
 */
export function listenHost(value: string | undefined, nodeEnv: string): string | undefined {
  const host = (value ?? "").trim();
  if (nodeEnv !== "production") return host || undefined;
  if (!host) return "127.0.0.1";
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error(`HOST=${host} is refused in production: the server listens only on this computer (127.0.0.1), behind the Cloudflare tunnel (privacy policy section 9). Remove HOST or set HOST=127.0.0.1.`);
  }
  return host;
}

/**
 * Production only. Sets Strict-Transport-Security on every answer, and sends a request that came
 * through the proxy over plain http to the site's https address (APP_URL's origin, never the Host
 * header a visitor sent). A request with no X-Forwarded-Proto came from this computer itself (the
 * health check in deploy/update.sh): it is left alone. Needs `trust proxy` (index.ts).
 */
export function httpsOnly(opts: { production: boolean; appUrl: string }) {
  let origin: string | null = null, host = "";
  try {
    const url = new URL(opts.appUrl);
    if (url.protocol === "https:") { origin = url.origin; host = url.hostname.toLowerCase(); }
  } catch { /* not an address: nothing to send anyone to */ }
  return (req: Request, res: Response, next: NextFunction) => {
    if (!opts.production || !origin) return next();
    res.set("Strict-Transport-Security", HSTS);
    // An old address of the site (MOVED_FROM) is sent on to https by moved.ts; only the site's own
    // host is sent to https here.
    if (req.get("x-forwarded-proto") && req.protocol === "http" && req.hostname.toLowerCase() === host) {
      // 301 for a page; 308 keeps the method of anything else (its body has already travelled unencrypted once).
      return res.redirect(req.method === "GET" || req.method === "HEAD" ? 301 : 308, `${origin}${req.originalUrl}`);
    }
    next();
  };
}
