/**
 * Intentionally silent: frequent automated support deploys should never interrupt studying
 * with a reload banner. The service worker still updates quietly in the background so users
 * get the latest release on their next natural refresh or visit.
 */
export default function AppUpdatePrompt() {
  return null;
}
