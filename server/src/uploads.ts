import { Router } from "express";
import { basename, extname } from "node:path";
import type { DB } from "./db.js";
import { OWNED_UPLOAD_SQL } from "./uploadFiles.js";

/** What uploads may be (uploadFiles.ts and materials.ts): shown as they are. Anything else is only downloaded. */
const SHOWN = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf", ".txt"]);

/** Notes, original course materials and extracted page images belong to the account that uploaded them. */
export function createUploadsRouter(db: DB, root: string) {
  const router = Router();
  // (A note whose photo list is damaged no longer breaks every other photo of hers: uploadFiles.ts.)
  const owned = db.prepare(OWNED_UPLOAD_SQL);
  router.get("/:name", (req, res) => {
    const name = req.params.name;
    if (basename(name) !== name || !owned.get({ user: req.user!.id, path: `/api/uploads/${name}` })) {
      return res.sendStatus(404);
    }
    res.set("Cache-Control", "private, no-store");
    // Served as what its name says, never guessed from its bytes.
    res.set("X-Content-Type-Options", "nosniff");
    // A file kept from before uploads were limited to these kinds (a ".html" was stored as "text")
    // is only ever downloaded, never opened as a page of this site.
    if (!SHOWN.has(extname(name).toLowerCase())) {
      res.attachment(name); // (this sets a type from the name: replaced on the next line)
      res.set("Content-Type", "application/octet-stream");
    }
    res.sendFile(name, { root });
  });
  return router;
}
