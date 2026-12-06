import { readFileSync } from "node:fs";
import { openDb } from "./db.js";
import { importOfficialStudyNotes } from "./officialStudyNotes.js";

const [database, bundle] = process.argv.slice(2);
if (!database || !bundle) throw new Error("Usage: importOfficialStudyNotesCli <database> <reviewed-bundle.json>");
const db = openDb(database);
try { console.log(`Imported ${importOfficialStudyNotes(db, JSON.parse(readFileSync(bundle, "utf8")))} official document study notes`); }
finally { db.close(); }
