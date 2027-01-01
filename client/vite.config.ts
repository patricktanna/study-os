import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { APP_NAME, appName } from "./src/brand.ts";
import { legalPageFiles, noscriptLinks } from "./src/legal/legalHtml.ts";
import { POLICY_SHA256, POLICY_STATUS, POLICY_VERSION } from "./src/legal/policy.ts";
import { RUNTIME_CACHE } from "./src/offlineCopy.ts";
import { supportPageFiles } from "./src/support/supportPages.ts";

// Where the built app will be served: "/" (the default) or a sub-path. Build with
// BASE_PATH=/termtrail to serve it at https://example.com/termtrail; the server reads
// the same variable (server/src/env.ts).
const base = `/${(process.env.BASE_PATH ?? "").replace(/^\/+|\/+$/g, "")}/`.replace("//", "/");

/**
 * The public legal pages (owner 2026-12-02, decisions 1, 4(h), 13, 14), made from the same text the
 * app shows (src/legal/*.md, read only through src/legal/legalDoc.ts, so an unfinished text fails
 * the build): dist/privacy/index.html, privacy/en/, delete-account/ and delete-account/en/. Plain
 * HTML with no script and nothing from another site; the server's express.static serves them (and
 * sends /privacy on to /privacy/), the offline worker keeps a copy. index.html gets the same links
 * in a <noscript> for visitors and checkers without JavaScript. `npm run dev` serves them too.
 */
function legalPages(): Plugin {
  const read = (name: string) => readFileSync(fileURLToPath(new URL(`./src/legal/${name}`, import.meta.url)), "utf8");
  const root = base.replace(/\/$/, ""); // "" or "/termtrail"
  const pages = () => legalPageFiles({ base: root, read, appName });
  return {
    name: "legal-pages",
    transformIndexHtml: (html: string) => html.replace('<div id="root"></div>', `<div id="root"></div>\n    ${noscriptLinks({ base: root, read, appName })}`),
    generateBundle() {
      if (POLICY_STATUS !== "final") this.warn("the privacy policy is INTERIM (src/legal/policy.ts POLICY_STATUS): do not publish this build (deploy/update.sh refuses it)");
      for (const page of pages()) this.emitFile({ type: "asset", fileName: page.fileName, source: page.html });
      // Which notice this build shows: a production server asks for (and records) the notice only
      // when it is exactly its own (server/src/privacyNotice.ts noticeState, BUILD_POLICY_FILE).
      this.emitFile({ type: "asset", fileName: "build-policy.json", source: JSON.stringify({ version: POLICY_VERSION, sha256: POLICY_SHA256, status: POLICY_STATUS }) });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0]!;
        const page = pages().find((p) => `${root}/${p.fileName}` === `${path}index.html`);
        if (page) { res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(page.html); return; }
        if (pages().some((p) => `${root}/${p.fileName}` === `${path}/index.html`)) { res.statusCode = 301; res.setHeader("Location", `${path}/`); res.end(); return; }
        next();
      });
    },
  };
}

/**
 * The public help and support pages (store launch, STORE_FIX_SPEC D21): dist/support/index.html
 * (Thai) and support/en/ (English), the "Support URL" of both store listings. Made like the legal
 * pages, by their own renderer, from src/support/*.md (src/support/supportPages.ts), and served the
 * same way (express.static, which sends /support on to /support/). A plugin of its own, so the legal
 * pages and their <noscript> links in index.html stay exactly the four the privacy work counts.
 * `npm run dev` serves them too.
 */
function supportPages(): Plugin {
  const read = (name: string) => readFileSync(fileURLToPath(new URL(`./src/support/${name}`, import.meta.url)), "utf8");
  const root = base.replace(/\/$/, ""); // "" or "/termtrail", as in legalPages()
  const pages = () => supportPageFiles({ base: root, read, appName });
  return {
    name: "support-pages",
    generateBundle() {
      for (const page of pages()) this.emitFile({ type: "asset", fileName: page.fileName, source: page.html });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0]!;
        const page = pages().find((p) => `${root}/${p.fileName}` === `${path}index.html`);
        if (page) { res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(page.html); return; }
        if (pages().some((p) => `${root}/${p.fileName}` === `${path}/index.html`)) { res.statusCode = 301; res.setHeader("Location", `${path}/`); res.end(); return; }
        next();
      });
    },
  };
}

// Stable for identical source/dependencies: rebuilding the same release must not prompt forever.
function appVersion(): string {
  const hash = createHash("sha256");
  hash.update(`base:${base}\0`);
  const client = fileURLToPath(new URL(".", import.meta.url));
  const add = (path: string, name: string) => {
    if (statSync(path).isDirectory()) for (const child of readdirSync(path).sort()) add(join(path, child), `${name}/${child}`);
    else { hash.update(name); hash.update("\0"); hash.update(readFileSync(path)); hash.update("\0"); }
  };
  for (const name of ["src", "public", "index.html", "vite.config.ts", "package.json"]) add(join(client, name), name);
  add(join(client, "../package-lock.json"), "package-lock.json");
  return hash.digest("hex").slice(0, 20);
}
const version = appVersion();
function versionMarker(): Plugin {
  return {
    name: "app-version",
    transformIndexHtml: () => [{ tag: "meta", attrs: { name: "app-version", content: version }, injectTo: "head" }],
    generateBundle() { this.emitFile({ type: "asset", fileName: "app-version.json", source: JSON.stringify({ version }) }); },
  };
}

// Client dev server runs on 5180 and proxies /api to the backend on 3100,
// so both can run together with one `npm run dev`.
export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    // The page title and home-screen title take the product's name from src/brand.ts.
    { name: "app-name", transformIndexHtml: (html: string) => html.replaceAll("%APP_NAME%", APP_NAME) },
    // Before the PWA plugin, so its precache list includes the legal pages.
    legalPages(),
    // The support pages, also before the PWA plugin, so its precache list includes them too.
    supportPages(),
    versionMarker(),
    react(),
    tailwindcss(),
    VitePWA({
      // Keep automatic worker activation for legacy installs. Only our explicit UI reloads the
      // open page, after its draft guards and after the new cached index is confirmed ready.
      registerType: "autoUpdate",
      injectRegister: false,
      includeAssets: ["apple-touch-icon.png", "favicon-32x32.png", "favicon.svg"],
      manifest: {
        name: APP_NAME,
        short_name: APP_NAME,
        description: "เส้นทางสู่ปริญญาที่นำทางให้คุณ ม.รามคำแหง",
        lang: "th",
        theme_color: "#4f46e5",
        background_color: "#f8fafc",
        display: "standalone",
        start_url: base,
        scope: base,
        // "Share → StudyOS" from other apps (installed app only). Text, links,
        // photos and documents arrive as a form POST to /share, which the service
        // worker takes in (public/share-sw.js); client/src/shareIntake.ts then
        // turns them into a new note or a Library upload.
        share_target: {
          action: `${base}share`,
          method: "POST",
          enctype: "multipart/form-data",
          params: {
            title: "share_title",
            text: "share_text",
            url: "share_url",
            files: [{ name: "files", accept: ["image/*", "application/pdf", "text/plain", ".pdf", ".txt"] }],
          },
        },
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        // The local diagram renderer loads on demand only when opening a sketchnote.
        globIgnores: ["**/mermaid.tiny*.js", "**/support-qr.jpg", "**/node_modules/**/*", "**/sw.js", "**/workbox-*.js"],
        // Extra code for the generated worker: receiving "Share → StudyOS" (see
        // share_target above), and showing notifications when the app is closed.
        importScripts: ["share-sw.js", "push-sw.js"],
        navigateFallback: "index.html",
        // The worker answers a page visit with the app itself, so the app opens offline. But
        // not every visit is to a page of the app: "Sign in with Google" is a visit to
        // /api/auth/google, and so are its return, a calendar export and an uploaded file.
        // Those must reach the server. Without this line the worker answered them with the
        // app, and the Google button only reloaded the login page.
        // (and the calendar feed, /cal/<token>.ics, which a browser may open to subscribe)
        // (and the legal pages: /privacy/ and /delete-account/ are their own pages, answered from the
        // precache; /privacy without the slash must reach the server, which sends it on to /privacy/.
        // Never the app in their place: Google, Apple and a signed-out visitor must see the page.)
        // (and the font licences shipped with the app, /licenses/fonts/*.txt: src/fonts.ts)
        // (and the support pages, /support/ and /support/en/, for the same reasons as the legal pages:
        // the store listings link to them, and a reviewer or a signed-out visitor must see the page.)
        // (and the branded mobile store redirect links: /android, /play, /ios, /download, /app must reach the server)
        navigateFallbackDenylist: [/\/(?:robots\.txt|sitemap\.xml)$/, /\/api\//, /\/cal\//, /\/(privacy|delete-account)(\/|$)/, /\/support(\/|$)/, /\/(android|play|ios|download|app)(\/|$)/, /\/licenses\//, /\/\.well-known(\/|$)/, /\/apple-app-site-association(\/|$)/],
        // Her last Today and flashcards due, shown when the network fails OR takes more than 5 s.
        // Hers only: deleted at sign-out, Reset and Delete account, on a 401, and before her
        // screens load when another account signs in on the device; an answer marked for another
        // account is never shown (src/offlineCopy.ts, owner 2026-12-02, decision 4(a)). Any new
        // cached address must use RUNTIME_CACHE (server/test/offlineCopy.test.ts checks).
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              // (this function is copied into the worker as text, so it cannot use `base`)
              url.pathname.endsWith("/api/today") || url.pathname.endsWith("/api/flashcards/due"),
            handler: "NetworkFirst",
            options: {
              cacheName: RUNTIME_CACHE,
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5180,
    proxy: {
      "/api": "http://localhost:3100",
    },
  },
});
