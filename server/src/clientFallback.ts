import type { RequestHandler } from "express";

/** Missing association files are not app pages. Native sign-in uses a custom scheme. */
export function clientFallback(indexHtml: string): RequestHandler {
  return (req, res) => {
    const association = req.path === "/.well-known" || req.path.startsWith("/.well-known/")
      || /^\/apple-app-site-association(?:\/|$)/.test(req.path)
      || ["/robots.txt", "/sitemap.xml"].includes(req.path);
    if (req.method === "GET" && !association && !req.path.startsWith("/api") && !req.path.startsWith("/assets/")) {
      res.sendFile(indexHtml);
    } else {
      if (association) res.set("Cache-Control", "no-store");
      res.status(404).json({ error: "not found" });
    }
  };
}
