#!/usr/bin/env node
// The Android app's privacy settings, read from the MERGED manifest of a build (what the phone
// really gets, libraries' manifests included), so a library or a later edit cannot quietly drop
// them (owner 2026-12-02, decision 4(g); docs/ANDROID_APP.md). Run by android-debug.sh and
// android-release.sh after every build; exits 1 and says what is wrong.
//
//   node native/scripts/check-android-manifest.mjs <merged AndroidManifest.xml> [release|debug]
//
// Checks: the web view sends Google no usage or diagnostic data (MetricsOptOut = true, once, on the
// application); no backup of the app's data (and so of the web view's cookie) to Google's cloud;
// and, in a release, no plain http.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function manifestProblems(xml, variant = "release") {
  const text = xml.replace(/<!--[\s\S]*?-->/g, "");
  const problems = [];
  const application = text.match(/<application\b[\s\S]*?<\/application>/)?.[0];
  if (!application) return ["no <application> element"];
  const opening = application.match(/<application\b[^>]*>/)?.[0] ?? "";
  const metrics = [...text.matchAll(/<meta-data\b[^>]*android:name="android\.webkit\.WebView\.MetricsOptOut"[^>]*>/g)].map((m) => m[0]);
  if (metrics.length !== 1) problems.push(`MetricsOptOut is set ${metrics.length} times (must be exactly once)`);
  else if (!/android:value="true"/.test(metrics[0])) problems.push("MetricsOptOut is not true");
  else if (!application.includes(metrics[0])) problems.push("MetricsOptOut is not inside <application>");
  if (!/android:allowBackup="false"/.test(opening)) problems.push('android:allowBackup is not "false"');
  if (variant === "release" && !/android:usesCleartextTraffic="false"/.test(opening)) problems.push('a release must have android:usesCleartextTraffic="false"');
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, variant = "release"] = process.argv.slice(2);
  if (!file) {
    console.error("Usage: check-android-manifest.mjs <merged AndroidManifest.xml> [release|debug]");
    process.exit(2);
  }
  const problems = manifestProblems(readFileSync(file, "utf8"), variant);
  if (problems.length) {
    console.error(`The ${variant} build's manifest breaks the app's privacy settings (${file}):`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
}
