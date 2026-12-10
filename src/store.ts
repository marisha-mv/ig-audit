// Storage: Postgres when DATABASE_URL is set (Kessel), otherwise a local SQLite file (dev/testing).
// Everything is async so both behave the same. SQL is written with `?` placeholders and
// converted to $1..$n for Postgres.
import { mkdirSync } from "node:fs";

const DAY = 86_400_000;
const PG = Boolean(process.env.DATABASE_URL);

type Row = Record<string, any>;
let run: (sql: string, params?: unknown[]) => Promise<Row[]>;

const SCHEMA_PG = `
CREATE TABLE IF NOT EXISTS lookups (handle TEXT PRIMARY KEY, profile TEXT NOT NULL, fetched_at BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS audits (id TEXT PRIMARY KEY, handle TEXT, niche TEXT, tone TEXT, source TEXT, ref TEXT,
  followers INTEGER, score INTEGER, lowest TEXT, result TEXT, created_at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS audits_handle_idx ON audits (handle, tone, niche, created_at);
CREATE TABLE IF NOT EXISTS events (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, audit_id TEXT, sid TEXT, ref TEXT, props TEXT, created_at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS events_name_idx ON events (name, created_at);
CREATE TABLE IF NOT EXISTS registrations (id BIGSERIAL PRIMARY KEY, email TEXT NOT NULL, audit_id TEXT, handle TEXT, niche TEXT,
  followers INTEGER, follower_bracket TEXT, score INTEGER, lowest TEXT, tone TEXT, ref TEXT,
  forwarded INTEGER DEFAULT 0, forward_error TEXT, created_at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS registrations_audit_idx ON registrations (audit_id);
CREATE TABLE IF NOT EXISTS audit_inputs (audit_id TEXT PRIMARY KEY, profile TEXT, images TEXT, created_at BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS reports (audit_id TEXT PRIMARY KEY, status TEXT NOT NULL, body TEXT, error TEXT, updated_at BIGINT NOT NULL);
`;
const SCHEMA_SQLITE = SCHEMA_PG.replace(/BIGSERIAL PRIMARY KEY/g, "INTEGER PRIMARY KEY AUTOINCREMENT").replace(/BIGINT/g, "INTEGER");

let ready: Promise<void>;
if (PG) {
  ready = (async () => {
    const { default: pg } = await import("pg");
    pg.types.setTypeParser(20, (v: string) => Number(v)); // BIGINT → number
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
    run = async (sql, params = []) => { let i = 0; const r = await pool.query(sql.replace(/\?/g, () => `$${++i}`), params as any[]); return r.rows; };
    for (const stmt of SCHEMA_PG.split(";").map((x) => x.trim()).filter(Boolean)) await pool.query(stmt);
  })();
} else {
  ready = (async () => {
    const { default: Database } = await import("better-sqlite3");
    mkdirSync("data", { recursive: true });
    const db = new Database(process.env.DB_PATH || "data/ig-audit.db");
    db.pragma("journal_mode = WAL");
    db.exec(SCHEMA_SQLITE);
    run = async (sql, params = []) => { const st = db.prepare(sql); return st.reader ? (st.all(...(params as any[])) as Row[]) : (st.run(...(params as any[])), []); };
  })();
}
const q = async (sql: string, params?: unknown[]) => { await ready; return run(sql, params); };
const one = async (sql: string, params?: unknown[]) => (await q(sql, params))[0] ?? null;
export const storeReady = () => ready;
export const storeKind = PG ? "postgres" : "sqlite";

// ---- lookups (24h cache) ----
export async function getCachedLookup(handle: string) {
  const row = await one("SELECT profile, fetched_at FROM lookups WHERE handle = ?", [handle]);
  if (!row || Date.now() - row.fetched_at > DAY) return null;
  return JSON.parse(row.profile);
}
export async function cacheLookup(handle: string, profile: unknown) {
  await q("INSERT INTO lookups (handle, profile, fetched_at) VALUES (?, ?, ?) ON CONFLICT (handle) DO UPDATE SET profile = excluded.profile, fetched_at = excluded.fetched_at",
    [handle, JSON.stringify(profile), Date.now()]);
}

// ---- events (never let tracking break a request) ----
export async function track(name: string, o: { auditId?: string | null; sid?: string; ref?: string | null; props?: Record<string, unknown> } = {}) {
  try {
    await q("INSERT INTO events (name, audit_id, sid, ref, props, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [name, o.auditId ?? null, o.sid ?? null, o.ref ?? null, o.props ? JSON.stringify(o.props) : null, Date.now()]);
  } catch (e) { console.log(JSON.stringify({ evt: "track_failed", name, err: String((e as any)?.message).slice(0, 120) })); }
}

// ---- audits ----
export async function saveAudit(a: { id: string; handle: string; niche: string; tone: string; source: string; ref: string | null; followers: number | null; score: number; lowest: string; result: unknown }) {
  await q(`INSERT INTO audits (id, handle, niche, tone, source, ref, followers, score, lowest, result, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [a.id, a.handle, a.niche, a.tone, a.source, a.ref, a.followers, a.score, a.lowest, JSON.stringify(a.result), Date.now()]);
}
export async function getAudit(id: string): Promise<any> {
  const r = await one("SELECT * FROM audits WHERE id = ?", [id]);
  return r ? { ...r, result: JSON.parse(r.result) } : null;
}
// Same handle+tone+niche within 24h reuses the audit (protects model spend).
export async function recentAudit(handle: string, tone: string, niche: string): Promise<any> {
  const r = await one("SELECT * FROM audits WHERE handle = ? AND tone = ? AND niche = ? AND source = 'api' AND created_at > ? ORDER BY created_at DESC LIMIT 1",
    [handle, tone, niche, Date.now() - DAY]);
  return r ? { ...r, result: JSON.parse(r.result) } : null;
}

// ---- registrations ----
export async function addRegistration(r: { email: string; auditId: string | null; handle: string | null; niche: string | null; followers: number | null; bracket: string; score: number | null; lowest: string | null; tone: string | null; ref: string | null }) {
  const row = await one(`INSERT INTO registrations (email, audit_id, handle, niche, followers, follower_bracket, score, lowest, tone, ref, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
    [r.email, r.auditId, r.handle, r.niche, r.followers, r.bracket, r.score, r.lowest, r.tone, r.ref, Date.now()]);
  return row?.id as number;
}
export async function markForwarded(id: number, ok: boolean, error: string | null) {
  await q("UPDATE registrations SET forwarded = ?, forward_error = ? WHERE id = ?", [ok ? 1 : 0, error, id]);
}
export async function isRegistered(auditId: string) {
  return Boolean(await one("SELECT 1 AS x FROM registrations WHERE audit_id = ? LIMIT 1", [auditId]));
}
// Lead export (for Braze import until registration is wired). Newest first.
export async function listRegistrations(sinceMs: number) {
  return q("SELECT email, handle, niche, followers, follower_bracket, score, lowest, tone, ref, audit_id, forwarded, created_at FROM registrations WHERE created_at > ? ORDER BY created_at DESC",
    [Date.now() - sinceMs]);
}

// ---- report inputs + reports ----
export async function saveInputs(auditId: string, profile: unknown, images: unknown[] | null) {
  await q("INSERT INTO audit_inputs (audit_id, profile, images, created_at) VALUES (?,?,?,?) ON CONFLICT (audit_id) DO UPDATE SET profile = excluded.profile, images = excluded.images",
    [auditId, profile ? JSON.stringify(profile) : null, images?.length ? JSON.stringify(images) : null, Date.now()]);
}
export async function getInputs(auditId: string) {
  const r = await one("SELECT * FROM audit_inputs WHERE audit_id = ?", [auditId]);
  return r ? { profile: r.profile ? JSON.parse(r.profile) : null, images: r.images ? JSON.parse(r.images) : [] } : null;
}
export async function deleteInputs(auditId: string) { await q("DELETE FROM audit_inputs WHERE audit_id = ?", [auditId]); }
export async function getReport(auditId: string) {
  const r = await one("SELECT * FROM reports WHERE audit_id = ?", [auditId]);
  return r ? { status: r.status as "pending" | "ready" | "failed", body: r.body ? JSON.parse(r.body) : null, updatedAt: r.updated_at as number } : null;
}
export async function setReport(auditId: string, status: string, body?: unknown, error?: string) {
  await q("INSERT INTO reports (audit_id, status, body, error, updated_at) VALUES (?,?,?,?,?) ON CONFLICT (audit_id) DO UPDATE SET status = excluded.status, body = excluded.body, error = excluded.error, updated_at = excluded.updated_at",
    [auditId, status, body ? JSON.stringify(body) : null, error ?? null, Date.now()]);
}

// ---- funnel stats (props parsed in JS so the SQL stays portable) ----
export async function funnel(sinceMs = 30 * DAY) {
  const since = Date.now() - sinceMs;
  const counts = await q("SELECT name, COUNT(*) AS c FROM events WHERE created_at > ? GROUP BY name", [since]);
  const c = (n: string) => Number(counts.find((r) => r.name === n)?.c || 0);
  const started = c("audit_started"), completed = c("audit_completed"), failed = c("audit_failed");
  const registered = c("registered"), shared = c("share_clicked"), vip = c("vip_purchased"), summitClicks = c("summit_clicked");
  const tally = async (name: string, key: string) => {
    const rows = await q("SELECT props FROM events WHERE name = ? AND created_at > ?", [name, since]);
    const m: Record<string, number> = {};
    for (const r of rows) { const k = String(JSON.parse(r.props || "{}")[key] ?? "unknown"); m[k] = (m[k] || 0) + 1; }
    return m;
  };
  const fb = await q("SELECT props, created_at FROM events WHERE name = 'lookup_fallback' AND created_at > ? ORDER BY created_at DESC LIMIT 20", [since]);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
  return {
    store: storeKind, started, completed, failed, registered, shared, vip, summitClicks,
    bySource: await tally("data_source", "source"), failReasons: await tally("audit_failed", "reason"),
    lookupFallbacks: fb.map((r) => ({ ...JSON.parse(r.props || "{}"), at: r.created_at })),
    completionRate: pct(completed, started), registrationRate: pct(registered, completed), shareRate: pct(shared, completed),
  };
}
