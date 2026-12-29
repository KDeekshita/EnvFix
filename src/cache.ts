import { DatabaseSync } from "node:sqlite";
import crypto from "crypto";
import path from "path";
import os from "os";
import fs from "fs";

const CACHE_DIR = path.join(os.homedir(), ".env-debugger");
if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

const db = new DatabaseSync(path.join(CACHE_DIR, "cache.db"));

db.exec(`
  DELETE FROM diagnosis_cache WHERE created_at < datetime('now', '-30 days');
CREATE TABLE IF NOT EXISTS diagnoses (
    hash TEXT PRIMARY KEY,
    diagnosis_json TEXT NOT NULL,
    hits INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

// Normalize volatile paths/timestamps before hashing so identical errors match
function computeErrorHash(errorLog: string, configFiles: Record<string, string>): string {
  const normalizedError = errorLog
    .replace(/\/[^\s]+/g, "<PATH>")
    .replace(/[A-Z]:\\[^\s]+/gi, "<PATH>")
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z?/g, "<TIMESTAMP>")
    .trim();

  const payload = JSON.stringify({ normalizedError, configFiles });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function getCachedDiagnosis(errorLog: string, configFiles: Record<string, string>) {
  const hash = computeErrorHash(errorLog, configFiles);
  const row = db.prepare("SELECT diagnosis_json FROM diagnoses WHERE hash = ?").get(hash) as
    | { diagnosis_json: string }
    | undefined;

  if (row) {
    db.prepare("UPDATE diagnoses SET hits = hits + 1 WHERE hash = ?").run(hash);
    return JSON.parse(row.diagnosis_json);
  }
  return null;
}

export function saveDiagnosisToCache(errorLog: string, configFiles: Record<string, string>, diagnosis: unknown) {
  const hash = computeErrorHash(errorLog, configFiles);
  db.prepare(
    "INSERT OR REPLACE INTO diagnoses (hash, diagnosis_json, hits) VALUES (?, ?, 1)"
  ).run(hash, JSON.stringify(diagnosis));
}
