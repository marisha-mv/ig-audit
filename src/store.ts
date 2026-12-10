import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";

mkdirSync("data", { recursive: true });
export const db = new Database(process.env.DB_PATH || "data/ig-audit.db");
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS lookups (handle TEXT PRIMARY KEY, profile TEXT NOT NULL, fetched_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audits (
  id TEXT PRIMARY KEY, handle TEXT, niche TEXT, tone TEXT, source TEXT, ref TEXT,
  followers INTEGER, score INTEGER, lowest TEXT, result TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, audit_id TEXT, sid TEXT, ref TEXT, props TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, audit_id TEXT, handle TEXT, niche TEXT,
  followers INTEGER, follower_bracket TEXT, score INTEGER, lowest TEXT, tone TEXT, ref TEXT,
  forwarded INTEGER DEFAULT 0, forward_error TEXT, created_at INTEGER NOT NULL);
`);

const DAY = 86_400_000;

export function getCachedLookup(handle: string) {
  const row = db.prepare("SELECT profile, fetched_at FROM lookups WHERE handle = ?").get(handle) as any;
  if (!row || Date.now() - row.fetched_at > DAY) return null;
  return JSON.parse(row.profile);
}
export function cacheLookup(handle: string, profile: unknown) {
  db.prepare("INSERT OR REPLACE INTO lookups (handle, profile, fetched_at) VALUES (?, ?, ?)").run(handle, JSON.stringify(profile), Date.now());
}

export function track(name: string, o: { auditId?: string | null; sid?: string; ref?: string | null; props?: Record<string, unknown> } = {}) {
  db.prepare("INSERT INTO events (name, audit_id, sid, ref, props, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(name, o.auditId ?? null, o.sid ?? null, o.ref ?? null, o.props ? JSON.stringify(o.props) : null, Date.now());
}

export function saveAudit(a: { id: string; handle: string; niche: string; tone: string; source: string; ref: string | null; followers: number | null; score: number; lowest: string; result: unknown }) {
  db.prepare(`INSERT INTO audits (id, handle, niche, tone, source, ref, followers, score, lowest, result, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(a.id, a.handle, a.niche, a.tone, a.source, a.ref, a.followers, a.score, a.lowest, JSON.stringify(a.result), Date.now());
}
export function getAudit(id: string) {
  const r = db.prepare("SELECT * FROM audits WHERE id = ?").get(id) as any;
  return r ? { ...r, result: JSON.parse(r.result) } : null;
}

// Returns a cached audit for the same handle+tone+niche within 24h (protects model spend).
export function recentAudit(handle: string, tone: string, niche: string) {
  const r = db.prepare("SELECT * FROM audits WHERE handle = ? AND tone = ? AND niche = ? AND source = 'api' AND created_at > ? ORDER BY created_at DESC LIMIT 1")
    .get(handle, tone, niche, Date.now() - DAY) as any;
  return r ? { ...r, result: JSON.parse(r.result) } : null;
}

export function funnel(sinceMs = 30 * DAY) {
  const since = Date.now() - sinceMs;
  const count = (n: string) => (db.prepare("SELECT COUNT(*) c FROM events WHERE name = ? AND created_at > ?").get(n, since) as any).c as number;
  const started = count("audit_started"), completed = count("audit_completed"), failed = count("audit_failed");
  const registered = count("registered"), shared = count("share_clicked"), vip = count("vip_purchased");
  const bySource = db.prepare("SELECT json_extract(props,'$.source') s, COUNT(*) c FROM events WHERE name='data_source' AND created_at > ? GROUP BY s").all(since);
  const failReasons = db.prepare("SELECT json_extract(props,'$.reason') r, COUNT(*) c FROM events WHERE name='audit_failed' AND created_at > ? GROUP BY r").all(since);
  const lookupFallbacks = db.prepare("SELECT json_extract(props,'$.handle') handle, json_extract(props,'$.reason') reason, json_extract(props,'$.detail') detail, created_at FROM events WHERE name='lookup_fallback' AND created_at > ? ORDER BY id DESC LIMIT 20").all(since);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
  return {
    started, completed, failed, registered, shared, vip, bySource, failReasons, lookupFallbacks,
    completionRate: pct(completed, started), registrationRate: pct(registered, completed), shareRate: pct(shared, completed),
  };
}

// ---- full report (generated after registration) ----------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS audit_inputs (audit_id TEXT PRIMARY KEY, profile TEXT, images TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reports (audit_id TEXT PRIMARY KEY, status TEXT NOT NULL, body TEXT, error TEXT, updated_at INTEGER NOT NULL);
`);
// Inputs are kept only so the full report can be written later; deleted once it is.
export function saveInputs(auditId: string, profile: unknown, images: unknown[] | null) {
  db.prepare("INSERT OR REPLACE INTO audit_inputs (audit_id, profile, images, created_at) VALUES (?,?,?,?)")
    .run(auditId, profile ? JSON.stringify(profile) : null, images?.length ? JSON.stringify(images) : null, Date.now());
}
export function getInputs(auditId: string) {
  const r = db.prepare("SELECT * FROM audit_inputs WHERE audit_id = ?").get(auditId) as any;
  return r ? { profile: r.profile ? JSON.parse(r.profile) : null, images: r.images ? JSON.parse(r.images) : [] } : null;
}
export function deleteInputs(auditId: string) { db.prepare("DELETE FROM audit_inputs WHERE audit_id = ?").run(auditId); }
export function getReport(auditId: string) {
  const r = db.prepare("SELECT * FROM reports WHERE audit_id = ?").get(auditId) as any;
  return r ? { status: r.status as "pending" | "ready" | "failed", body: r.body ? JSON.parse(r.body) : null, updatedAt: r.updated_at } : null;
}
export function setReport(auditId: string, status: string, body?: unknown, error?: string) {
  db.prepare("INSERT OR REPLACE INTO reports (audit_id, status, body, error, updated_at) VALUES (?,?,?,?,?)")
    .run(auditId, status, body ? JSON.stringify(body) : null, error ?? null, Date.now());
}
