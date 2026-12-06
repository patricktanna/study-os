#!/usr/bin/env node
/**
 * Browser regression for Thai-first privacy text without changing the app language.
 * No backend, accounts, production test entrypoints or new project dependencies.
 *
 * Run from any directory after npm install:
 *   PLAYWRIGHT_MODULE_PATH=/path/to/node_modules/playwright node scripts/check-privacy-language.mjs
 * Uses installed Google Chrome by default. Set PRIVACY_TEST_BROWSER_CHANNEL=chromium
 * to use Playwright's downloaded Chromium, or CHROME_EXECUTABLE_PATH for another binary.
 * Set PRIVACY_TEST_ARTIFACT_DIR to save phone-width notice and policy screenshots.
 *
 * The virtual Vite harness mounts actual production components. Its Settings/account
 * entry buttons exercise the same PolicyLink/LegalSheet entry contracts as those screens.
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const client = resolve(root, "client");
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || "playwright"));
} catch (error) {
  throw new Error("Set PLAYWRIGHT_MODULE_PATH to an installed playwright package; this check does not add a project dependency.", { cause: error });
}

const entryUrl = "/__privacy-language-regression__.tsx";
const entryId = resolve(client, "__privacy-language-regression__.tsx");
const harnessPath = "/__privacy-language-regression__/";
const harnessSource = `
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { LanguageProvider, useT } from "/src/i18n.tsx";
import { ThemeProvider } from "/src/components/ui.tsx";
import PrivacyNotice from "/src/components/PrivacyNotice.tsx";
import { LegalSheet, PolicyLink } from "/src/components/LegalDoc.tsx";
import Login from "/src/screens/Login.tsx";
import "/src/index.css";
function Harness() {
  const { lang } = useT();
  const [done, setDone] = useState(false);
  const [accountPolicy, setAccountPolicy] = useState(false);
  const mode = new URLSearchParams(location.search).get("mode") || "notice";
  return <>
    <output hidden data-testid="app-language">{lang}</output>
    {mode === "notice" && (done ? <p data-testid="acknowledged">Acknowledged</p> :
      <PrivacyNotice user={{ id: "privacy-browser-test", email: "privacy@example.test" }} seen={null} onDone={() => setDone(true)} />)}
    {mode === "entries" && <main>
      <PolicyLink doc="privacy">Settings privacy entry</PolicyLink>
      <button onClick={() => setAccountPolicy(true)}>Account privacy entry</button>
      {accountPolicy && <LegalSheet doc="privacy" onClose={() => setAccountPolicy(false)} />}
    </main>}
    {mode === "login" && <Login onAuthed={() => { throw new Error("Sign-in is outside this test"); }} />}
  </>;
}
createRoot(document.getElementById("root")).render(<LanguageProvider><ThemeProvider><Harness /></ThemeProvider></LanguageProvider>);
`;

// Use the actual Vite config, including its public Thai/English legal-page renderer.
// Only this process serves the harness; nothing is written into the client tree.
process.env.BASE_PATH = "";
const server = await createServer({
  root: client,
  configFile: resolve(client, "vite.config.ts"),
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0, open: false },
  plugins: [{
    name: "privacy-language-browser-regression",
    enforce: "pre",
    resolveId(id) { if (id === entryUrl || id === entryId) return entryId; },
    load(id) { if (id === entryId) return harnessSource; },
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        if (req.url?.split("?")[0] !== harnessPath) return next();
        try {
          const html = await vite.transformIndexHtml(harnessPath,
            `<!doctype html><html lang="th"><head><meta charset="utf-8"></head><body><div id="root"></div><script type="module" src="${entryUrl}"></script></body></html>`);
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(html);
        } catch (error) { next(error); }
      });
    },
  }],
});

let browser;
const errors = [];
const unexpectedRequests = [];
const acknowledgements = [];
const pass = (message) => console.log(`PASS ${message}`);
try {
  await server.listen();
  const address = server.httpServer.address();
  assert(address && typeof address !== "string", "Vite must bind a local TCP port");
  const origin = `http://127.0.0.1:${address.port}`;
  const channel = process.env.PRIVACY_TEST_BROWSER_CHANNEL || "chrome";
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_EXECUTABLE_PATH ? { executablePath: process.env.CHROME_EXECUTABLE_PATH }
      : channel === "chromium" ? {} : { channel }),
  });
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 430, height: 900 }, reducedMotion: "reduce" });
  await context.addInitScript(() => { localStorage.setItem("studyos.lang", "en"); });
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let body;
    if (path === "/api/ai/consent" && request.method() === "GET") body = { state: "off" };
    else if (path === "/api/auth/config" && request.method() === "GET") {
      body = { google: true, signupsOpen: false, betaOpens: "2026-12-07", apple: { native: false, web: false }, review: false, aiReports: false };
    } else if (path === "/api/privacy/notice" && request.method() === "POST") {
      acknowledgements.push(request.postDataJSON());
      body = { ok: true };
    } else {
      unexpectedRequests.push(`${request.method()} ${path}`);
      await route.fulfill({ status: 500, json: { error: "Unexpected test API call" } });
      return;
    }
    await route.fulfill({ json: body });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (error) => errors.push(error.message));
  const screenshot = async (name) => {
    if (!process.env.PRIVACY_TEST_ARTIFACT_DIR) return;
    const directory = resolve(process.env.PRIVACY_TEST_ARTIFACT_DIR);
    await mkdir(directory, { recursive: true });
    await page.screenshot({ path: resolve(directory, `${name}.png`) });
  };
  const appStillEnglish = async () => {
    assert.equal(await page.getByTestId("app-language").textContent(), "en", "outer app context stays English");
    assert.deepEqual(await page.evaluate(() => ({ stored: localStorage.getItem("studyos.lang"), document: document.documentElement.lang })),
      { stored: "en", document: "en" }, "policy language must not overwrite app storage or document language");
  };
  const policyIs = async (lang) => {
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("heading", { level: 2, name: lang === "th" ? /นโยบายความเป็นส่วนตัวของ/ : /privacy policy/i }).waitFor();
    await dialog.getByRole("heading", { name: lang === "th" ? /เราคือใคร/ : /Who we are/ }).waitFor();
    await appStillEnglish();
    return dialog;
  };

  await page.goto(`${origin}${harnessPath}?mode=notice`);
  await page.getByRole("heading", { level: 1, name: /ใช้ข้อมูลของคุณอย่างไร/ }).waitFor();
  await page.getByText("สิ่งที่เราเก็บ:", { exact: true }).waitFor();
  await appStillEnglish();
  await screenshot("privacy-notice-th-phone");
  pass("saved English app and English browser still open the notice in Thai");

  const fullThai = page.getByRole("link", { name: "อ่านนโยบายความเป็นส่วนตัวฉบับเต็ม" });
  assert.equal(await fullThai.getAttribute("href"), "/privacy/");
  await fullThai.click();
  await policyIs("th");
  await screenshot("privacy-sheet-th-phone");
  await page.getByRole("dialog").getByRole("button", { name: "ปิด", exact: true }).click();

  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.getByText("What we keep:", { exact: true }).waitFor();
  const fullEnglish = page.getByRole("link", { name: "Read the full privacy policy" });
  assert.equal(await fullEnglish.getAttribute("href"), "/privacy/en/");
  await fullEnglish.click();
  await policyIs("en");
  await page.getByRole("dialog").getByRole("button", { name: "ภาษาไทย", exact: true }).click();
  await policyIs("th");
  await page.getByRole("dialog").getByRole("button", { name: "ปิด", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: /uses your information/ }).waitFor();
  await appStillEnglish();
  pass("full policy follows the notice's chosen language; its own toggle stays scoped");

  await page.getByRole("button", { name: "I've read this, continue", exact: true }).click();
  await page.getByTestId("acknowledged").waitFor();
  assert.equal(acknowledgements.length, 1);
  assert.equal(acknowledgements[0].lang, "en", "acknowledgement records the notice language actually shown");
  assert.match(acknowledgements[0].version, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(acknowledgements[0].sha256, /^[a-f0-9]{64}$/);
  await appStillEnglish();
  pass("English notice acknowledgement sends lang=en without changing app preferences");

  await page.goto(`${origin}${harnessPath}?mode=notice`);
  await page.getByRole("heading", { level: 1, name: /ใช้ข้อมูลของคุณอย่างไร/ }).waitFor();
  await page.getByRole("button", { name: "อ่านแล้ว ไปต่อ", exact: true }).click();
  await page.getByTestId("acknowledged").waitFor();
  assert.equal(acknowledgements.length, 2);
  assert.deepEqual(acknowledgements[1], { ...acknowledgements[0], lang: "th" },
    "default Thai acknowledgement records lang=th with the same policy version and fingerprint");
  await appStillEnglish();
  pass("default Thai notice acknowledgement sends lang=th without changing app preferences");

  await page.goto(`${origin}${harnessPath}?mode=entries`);
  const settings = page.getByRole("link", { name: "Settings privacy entry" });
  assert.equal(await settings.getAttribute("href"), "/privacy/");
  await settings.click();
  await policyIs("th");
  await page.getByRole("dialog").getByRole("button", { name: "English", exact: true }).click();
  await policyIs("en");
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Account privacy entry" }).click();
  await policyIs("th");
  await page.getByRole("dialog").getByRole("button", { name: "ปิด", exact: true }).click();
  await settings.click();
  await policyIs("th");
  pass("fresh Settings/account policy entries default to Thai, including after closing English");

  await page.goto(`${origin}${harnessPath}?mode=login`);
  const loginPolicies = page.getByRole("link", { name: "Privacy policy", exact: true });
  await loginPolicies.first().waitFor();
  for (const link of await loginPolicies.all()) assert.equal(await link.getAttribute("href"), "/privacy/");
  await appStillEnglish();
  pass("English login's privacy link opens the default Thai public policy");

  for (const [path, lang, heading] of [["/privacy/", "th", /นโยบายความเป็นส่วนตัวของ/], ["/privacy/en/", "en", /privacy policy/i]]) {
    await page.goto(`${origin}${path}`);
    await page.getByRole("heading", { level: 1, name: heading }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), lang);
    assert.equal(await page.evaluate(() => localStorage.getItem("studyos.lang")), "en");
  }
  pass("explicit public /privacy/ and /privacy/en/ render Thai and English respectively");
  assert.deepEqual(unexpectedRequests, [], "all API requests must remain inside the fixture");
  assert.deepEqual(errors, [], "components must render without browser errors");
  console.log("Privacy language browser regression passed.");
} finally {
  await browser?.close();
  await server.close();
}
