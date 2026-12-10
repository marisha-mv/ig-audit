import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { randomUUID } from "node:crypto";
import { CHECKS } from "./checks.js";
import { lookupHandle, lookupConfigured, fetchGridImages, followerBracket, publicProfile, type Profile } from "./instagram.js";
import { runAudit, type Image, type Tone } from "./audit.js";
import { getCachedLookup, cacheLookup, track, saveAudit, getAudit, recentAudit, funnel, saveInputs, getReport, addRegistration, markForwarded, isRegistered, listRegistrations, storeReady, storeKind } from "./store.js";
import { generateReport } from "./report.js";
import { offerFor } from "./offer.js";
import { readFileSync } from "node:fs";

const app = new Hono();
const PORT = Number(process.env.PORT || 3222);

// ---- helpers ---------------------------------------------------------------
const cleanHandle = (h: unknown) => String(h || "").trim().replace(/^@+/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "").toLowerCase();
const validHandle = (h: string) => /^[a-z0-9._]{1,30}$/.test(h);
const tone = (t: unknown): Tone => (t === "roast" ? "roast" : "kind");
const clip = (s: unknown, n: number) => String(s || "").trim().slice(0, n);

// Per-IP limit on audits (each one costs a model call).
const HOURLY = Number(process.env.AUDITS_PER_IP_HOUR || 8);
const hits = new Map<string, number[]>();
function allowed(ip: string) {
  const now = Date.now(), arr = (hits.get(ip) || []).filter((t) => now - t < 3_600_000);
  if (arr.length >= HOURLY) { hits.set(ip, arr); return false; }
  arr.push(now); hits.set(ip, arr); return true;
}
const ipOf = (c: any) => c.req.header("x-forwarded-for")?.split(",")[0].trim() || c.req.header("x-real-ip") || "local";

function respond(id: string, handle: string, source: string, profile: Profile | null, result: any) {
  return { auditId: id, handle, source, followers: profile?.followers ?? null, profile: profile ? publicProfile(profile) : null, checks: CHECKS.map(({ id, name, session, clipUrl, speaker, cred, photo, good, day }) => ({ id, name, session, clipUrl, speaker, cred, photo, good, day })), result };
}
function lowestCheck(result: any) {
  const scored = result.checks.filter((c: any) => c.score != null).sort((a: any, b: any) => a.score - b.score);
  return scored[0]?.id || "";
}

// Friendly copy only. Raw errors never reach the page.
const FRIENDLY: Record<string, string> = {
  not_configured: "Add three quick screenshots and we'll audit them instead.",
  not_found_or_personal: "We couldn't open that one. We can only read Business or Creator accounts (you can switch for free in Instagram settings), so check the spelling, or add a few screenshots instead.",
  rate_limited: "Lots of people are getting audited right now. Add three quick screenshots and we'll do yours straight away.",
  error: "We couldn't open that account automatically. Add three quick screenshots and we'll audit them instead.",
};

// ---- API -------------------------------------------------------------------
app.get("/api/config", (c) => c.json({ lookupEnabled: lookupConfigured(), vipUrl: process.env.VIP_CHECKOUT_URL || null, summitUrl: process.env.SUMMIT_URL || null, shareUrl: process.env.SHARE_URL || null, checks: CHECKS.map(({ id, name, session, clipUrl, speaker, cred, photo, good, day }) => ({ id, name, session, clipUrl, speaker, cred, photo, good, day })) }));

// Step 0: fast profile lookup, so the page can show their real profile while the audit runs.
app.post("/api/lookup", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const handle = cleanHandle(b.handle);
  if (!validHandle(handle)) return c.json({ error: "Enter your Instagram handle, like @yourname." }, 400);
  let profile: Profile | null = await getCachedLookup(handle);
  if (!profile) {
    const lk = await lookupHandle(handle);
    if (!lk.ok) {
      track("lookup_fallback", { sid: clip(b.sid, 64), ref: clip(b.ref, 80) || null, props: { handle, reason: lk.reason, detail: lk.detail, step: "lookup" } });
      console.log(JSON.stringify({ evt: "lookup_fallback", handle, reason: lk.reason, detail: lk.detail }));
      return c.json({ needScreenshots: true, reason: lk.reason, message: FRIENDLY[lk.reason] || FRIENDLY.error });
    }
    profile = lk.profile;
    await cacheLookup(handle, profile);
  }
  return c.json({ profile: publicProfile(profile) });
});

// Image proxy for Instagram CDN images (avatars, grid). Only Meta CDN hosts.
const IMG_HOSTS = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/i;
app.get("/api/img", async (c) => {
  let u: URL;
  try { u = new URL(c.req.query("u") || ""); } catch { return c.body(null, 400); }
  if (u.protocol !== "https:" || !IMG_HOSTS.test(u.hostname)) return c.body(null, 400);
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(6000) });
    const type = (r.headers.get("content-type") || "").split(";")[0];
    if (!r.ok || !type.startsWith("image/")) return c.body(null, 502);
    return c.body(await r.arrayBuffer(), 200, { "content-type": type, "cache-control": "public, max-age=3600" });
  } catch { return c.body(null, 502); }
});

// Step 1: handle lookup route. Returns an audit, or asks for screenshots.
app.post("/api/audit", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const handle = cleanHandle(b.handle), niche = clip(b.niche, 120), t = tone(b.tone), ref = clip(b.ref, 80) || null, sid = clip(b.sid, 64);
  if (!validHandle(handle)) return c.json({ error: "Enter your Instagram handle, like @yourname." }, 400);
  track("audit_started", { sid, ref, props: { handle, tone: t } });

  const cached = await recentAudit(handle, t, niche);
  if (cached) {
    track("data_source", { auditId: cached.id, sid, ref, props: { source: "api", cached: true } });
    track("audit_completed", { auditId: cached.id, sid, ref, props: { source: "api", cached: true, score: cached.score } });
    return c.json(respond(cached.id, handle, "api", await getCachedLookup(handle), cached.result));
  }

  let profile: Profile | null = await getCachedLookup(handle);
  if (!profile) {
    const lk = await lookupHandle(handle);
    if (!lk.ok) {
      track("lookup_fallback", { sid, ref, props: { reason: lk.reason, detail: lk.detail } });
      return c.json({ needScreenshots: true, message: FRIENDLY[lk.reason] || FRIENDLY.error });
    }
    profile = lk.profile;
    await cacheLookup(handle, profile);
  }
  if (!allowed(ipOf(c))) return c.json({ error: "You've run a lot of audits this hour. Try again a bit later." }, 429);

  track("data_source", { sid, ref, props: { source: "api" } });
  try {
    const images: Image[] = (await fetchGridImages(profile.posts)).map((im, i) => ({ ...im, label: i === 0 ? "Recent grid posts, newest first:" : undefined }));
    const result = await runAudit({ handle, niche, tone: t, profile, images, imageNote: images.length ? `${images.length} recent post images (the grid)` : "none" });
    const id = randomUUID();
    await saveAudit({ id, handle, niche, tone: t, source: "api", ref, followers: profile.followers, score: result.score, lowest: lowestCheck(result), result });
    await saveInputs(id, profile, images);
    track("audit_completed", { auditId: id, sid, ref, props: { source: "api", score: result.score } });
    return c.json(respond(id, handle, "api", profile, result));
  } catch (e: any) {
    track("audit_failed", { sid, ref, props: { reason: e?.reason || "unknown", detail: String(e?.message).slice(0, 200) } });
    // Model trouble on the API route: screenshots won't help, so offer a friendly retry.
    return c.json({ error: "Our auditor is busy for a moment. Please try again in a minute." }, 503);
  }
});

// Step 2 (fallback or direct): screenshots.
app.post("/api/audit/screenshots", async (c) => {
  const form = await c.req.formData().catch(() => null);
  if (!form) return c.json({ error: "Please add your screenshots again." }, 400);
  const handle = cleanHandle(form.get("handle")), niche = clip(form.get("niche"), 120), t = tone(form.get("tone"));
  const ref = clip(form.get("ref"), 80) || null, sid = clip(form.get("sid"), 64), continued = form.get("continued") === "1";

  const slots: [string, string][] = [["profile", "Screenshot 1: top of their profile (name, bio, link, highlights)."], ["grid", "Screenshot 2: their grid."], ["post", "Screenshot 3: one recent post with caption."]];
  const images: Image[] = [];
  for (const [k, label] of slots) {
    const f = form.get(k);
    if (!(f instanceof File) || !f.size) continue;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type) || f.size > 5_000_000) return c.json({ error: "Screenshots must be images under 5 MB." }, 400);
    images.push({ media_type: f.type, data: Buffer.from(await f.arrayBuffer()).toString("base64"), label });
  }
  if (!images.length || !(form.get("profile") instanceof File)) return c.json({ error: "Add a screenshot of the top of your profile first." }, 400);
  if (!continued) track("audit_started", { sid, ref, props: { handle, tone: t } });
  if (!allowed(ipOf(c))) return c.json({ error: "You've run a lot of audits this hour. Try again a bit later." }, 429);

  track("data_source", { sid, ref, props: { source: "screenshots", count: images.length } });
  try {
    const result = await runAudit({ handle, niche, tone: t, profile: null, images, imageNote: `${images.length} screenshot(s), labelled above` });
    const id = randomUUID();
    await saveAudit({ id, handle, niche, tone: t, source: "screenshots", ref, followers: null, score: result.score, lowest: lowestCheck(result), result });
    await saveInputs(id, null, images);
    track("audit_completed", { auditId: id, sid, ref, props: { source: "screenshots", score: result.score } });
    return c.json(respond(id, handle, "screenshots", null, result));
  } catch (e: any) {
    track("audit_failed", { sid, ref, props: { reason: e?.reason || "unknown", detail: String(e?.message).slice(0, 200) } });
    return c.json({ error: "We couldn't read those screenshots. Try clearer ones, or try again in a minute." }, 503);
  }
});

// Email gate → Summit registration. Forwards a tagged payload to the registration/Braze webhook.
app.post("/api/register", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const email = clip(b.email, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return c.json({ error: "Enter a valid email." }, 400);
  const a = b.auditId ? await getAudit(String(b.auditId)) : null;
  const ref = clip(b.ref, 80) || a?.ref || null;
  const payload = {
    email, event: "social_media_summit_registration", source: "instagram_audit",
    tags: {
      audit_score: a?.score ?? null, audit_lowest_check: a?.lowest || null, audit_niche: a?.niche || null,
      audit_follower_bracket: followerBracket(a?.followers), audit_tone: a?.tone || null,
    },
    profile: { instagram_handle: a?.handle || null, niche: a?.niche || null, instagram_followers: a?.followers ?? null },
    ref, audit_id: a?.id || null,
    report_url: a ? `${process.env.PUBLIC_URL || ""}/report/${a.id}` : null,
  };
  const regId = await addRegistration({ email, auditId: a?.id ?? null, handle: a?.handle ?? null, niche: a?.niche ?? null, followers: a?.followers ?? null,
    bracket: payload.tags.audit_follower_bracket, score: a?.score ?? null, lowest: a?.lowest ?? null, tone: a?.tone ?? null, ref });
  const hook = process.env.REGISTER_WEBHOOK_URL;
  if (hook) {
    try {
      const r = await fetch(hook, { method: "POST", headers: { "content-type": "application/json", ...(process.env.REGISTER_WEBHOOK_SECRET ? { authorization: `Bearer ${process.env.REGISTER_WEBHOOK_SECRET}` } : {}) }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
      await markForwarded(regId, r.ok, r.ok ? null : `HTTP ${r.status}`);
    } catch (e: any) {
      await markForwarded(regId, false, String(e?.message));
    }
  }
  track("registered", { auditId: a?.id, sid: clip(b.sid, 64), ref, props: { forwarded: Boolean(hook) } });
  return c.json({ ok: true, offer: offerFor(a?.created_at) });
});

// Full report JSON (for the emailed report / Braze template). Unguessable UUID link.
// Full report data. Unguessable UUID link (sent by email + shown after registration).
app.get("/api/report/:id", async (c) => {
  const a = await getAudit(c.req.param("id"));
  if (!a) return c.json({ error: "not found" }, 404);
  // The full report is the reward for registering: no registration, no report.
  if (!(await isRegistered(a.id))) return c.json({ gated: true }, 403);
  let rep = await getReport(a.id);
  // Self-heal: start (or restart a stale) generation if someone opens the link.
  if (!rep || rep.status === "failed" || (rep.status === "pending" && Date.now() - rep.updatedAt > 120_000)) { generateReport(a.id); rep = { status: "pending", body: null, updatedAt: Date.now() }; }
  return c.json({
    handle: a.handle, score: a.score, tone: a.tone, result: a.result,
    avatar: await (async () => { const p = a.handle ? await getCachedLookup(a.handle) : null; return p ? publicProfile(p).avatar : null; })(),
    checks: CHECKS.map(({ id, name, session, clipUrl, speaker, cred, photo, good, day }) => ({ id, name, session, clipUrl, speaker, cred, photo, good, day })),
    report: { status: rep.status, body: rep.status === "ready" ? rep.body : null },
    vipUrl: process.env.VIP_CHECKOUT_URL || null,
    offer: offerFor(a.created_at),
  });
});
const REPORT_HTML = () => readFileSync("public/report.html", "utf8");
app.get("/report/:id", (c) => c.html(REPORT_HTML()));

const CLIENT_EVENTS = new Set(["share_clicked", "clip_clicked", "vip_clicked", "vip_purchased", "gate_viewed", "report_viewed", "paste_copied", "summit_clicked"]);
app.post("/api/event", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (!CLIENT_EVENTS.has(b.name)) return c.json({ ok: false }, 400);
  track(b.name, { auditId: clip(b.auditId, 64) || undefined, sid: clip(b.sid, 64), ref: clip(b.ref, 80) || undefined, props: typeof b.props === "object" ? b.props : undefined });
  return c.json({ ok: true });
});

app.get("/api/stats", async (c) => {
  if (!process.env.ADMIN_KEY || c.req.query("key") !== process.env.ADMIN_KEY) return c.json({ error: "forbidden" }, 403);
  return c.json(await funnel());
});

// Lead export for Braze import until registration is wired. CSV, admin key required.
app.get("/api/leads.csv", async (c) => {
  if (!process.env.ADMIN_KEY || c.req.query("key") !== process.env.ADMIN_KEY) return c.json({ error: "forbidden" }, 403);
  const days = Math.min(Number(c.req.query("days") || 30), 365);
  const rows = await listRegistrations(days * 86_400_000);
  const cols = ["created_at", "email", "handle", "niche", "followers", "follower_bracket", "score", "lowest", "tone", "ref", "audit_id"];
  const cell = (v: unknown) => { const t = v == null ? "" : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const csv = [cols.join(",")].concat(rows.map((r) => cols.map((k) => cell(k === "created_at" ? new Date(Number(r[k])).toISOString() : r[k])).join(","))).join("\n");
  return c.body(csv, 200, { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="ig-audit-leads-${new Date().toISOString().slice(0, 10)}.csv"` });
});

app.get("/healthz", (c) => c.json({ ok: true, store: storeKind, lookup: lookupConfigured(), model: Boolean(process.env.ANTHROPIC_API_KEY) || process.env.MOCK_AI === "1" }));
app.use("/*", serveStatic({ root: "./public" }));

serve({ fetch: app.fetch, port: PORT }, () => console.log(`ig-audit on http://localhost:${PORT} · lookup=${lookupConfigured()} · mock=${process.env.MOCK_AI === "1"}`));
