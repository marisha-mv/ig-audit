import { readFileSync } from "node:fs";
import { CHECKS, CHECK_IDS, type CheckId } from "./checks.js";
import type { Profile } from "./instagram.js";

export type Tone = "kind" | "roast";
export interface Image { media_type: string; data: string; label?: string }

export interface AuditResult {
  score: number;
  headline: string;
  summary: string;
  checks: { id: CheckId; score: number | null; verdict: string; why: string }[];
  fix: { id: CheckId; before: string; after: string; why: string };
}

const MODEL = process.env.AUDIT_MODEL || "claude-sonnet-5-5";

const TONES: Record<Tone, string> = {
  kind: "Tone: Honest but kind, like a good coach. Plain everyday words, no jargon.",
  roast: "Tone: A funny, sharp roast, like a comedian who is also a top Instagram strategist. Tease the account, never the person. No comments on looks, body, age, gender, race or anything personal. Every joke must point to a real fix.",
};

function profileBlock(p: Profile | null) {
  if (!p) return "Profile data: none (screenshots only). Engagement numbers are not available, so don't guess them.";
  const m = p.metrics;
  const caps = p.posts.slice(0, 12).map((x, i) =>
    `  ${i + 1}. [${x.mediaType}, ${x.timestamp.slice(0, 10)}${m.engagementReliable === false ? "" : `, ${x.likes} likes, ${x.comments} comments${x.views != null ? `, ${x.views} views` : ""}`}] ${x.caption.replace(/\s+/g, " ").slice(0, 400) || "(no caption)"}`).join("\n");
  return `Profile data:
  Name field: ${p.name || "(empty)"}
  Bio: ${p.biography || "(empty)"}
  Link: ${p.website || "(none)"}
  Followers: ${p.followers} · Posts: ${p.mediaCount}
  ${m.engagementReliable === false ? "" : `Avg likes/post: ${m.avgLikes.toFixed(1)} · Avg comments/post: ${m.avgComments.toFixed(1)}`}
  Engagement rate: ${m.engagementReliable === false ? "NOT AVAILABLE (their recent posts are under 2 days old). Do not mention or judge engagement, likes or reach at all." : `${(m.engagementRate * 100).toFixed(2)}% (likes+comments per post ÷ followers, from ${m.maturePosts} posts older than 2 days; big accounts naturally run lower, so judge it against size)`} · Posting frequency: ${m.postsPerWeekIsMinimum ? `at least ${Math.round(m.postsPerWeek)}` : m.postsPerWeek.toFixed(1)} posts/week
  ${m.engagementReliable === false ? "" : `Best post: ${m.best ? `${m.best.interactions} interactions — "${m.best.caption}"` : "n/a"}
  Worst post: ${m.worst ? `${m.worst.interactions} interactions — "${m.worst.caption}"` : "n/a"}`}
  Recent captions:
${caps || "  (none)"}
  Story highlights: NOT available from the API. Score "highlights" only if a profile screenshot shows them; otherwise null.`;
}

export function buildPrompt(o: { handle: string; niche: string; tone: Tone; profile: Profile | null; imageNote: string }) {
  return `You are auditing an Instagram account for a coach or creator who wants followers to become clients.
Handle: @${o.handle || "unknown"}
What they say they do: ${o.niche || "not given"}
${profileBlock(o.profile)}
Images attached: ${o.imageNote}

${TONES[o.tone]}

Score each of these checks from 0 to 10, using only the data and images given. If you can't judge a check, score null and say what was missing.
${CHECKS.map((c) => `- ${c.id}: ${c.name}. Good = ${c.good} Bad = ${c.bad}`).join("\n")}

Rules: quote their real words as evidence. Keep every sentence short. Use the engagement numbers where they back up a point. Pick the ONE check whose fix will help them most and write a free fix with a before (their current text) and an after (a rewrite they can paste today). Never invent facts about them (client numbers, credentials) in the rewrite; use [brackets] for anything they must fill in. Never state, round up or exaggerate a number that isn't in the data above, including in jokes.

Return ONLY JSON:
{"score": 0-100, "headline": "max 12 words", "summary": "2 sentences",
 "checks": [{"id": "", "score": 0-10 or null, "verdict": "1 sentence with evidence", "why": "2-3 short sentences: why this helps or hurts turning followers into clients, quoting their profile. Diagnose only: do NOT say how to fix it"}],
 "fix": {"id": "", "before": "", "after": "", "why": "1 sentence"}}`;
}

// Provider switch: AI_PROVIDER=gemini (Mindvalley Gemini key) or anthropic (default).
// Moving to Mindvalley's Claude later = change AI_PROVIDER + key (or Vertex), nothing else.
const PROVIDER = (process.env.AI_PROVIDER || "anthropic").toLowerCase();
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-pro-latest";

async function callGemini(prompt: string, images: Image[]): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error("GEMINI_API_KEY missing"), { reason: "no_model_key" });
  const parts: any[] = [];
  for (const im of images) {
    if (im.label) parts.push({ text: im.label });
    parts.push({ inline_data: { mime_type: im.media_type, data: im.data } });
  }
  parts.push({ text: prompt });
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", temperature: 0.7, maxOutputTokens: 12000 } }),
    signal: AbortSignal.timeout(120_000),
  });
  const body = (await res.json()) as any;
  if (!res.ok) throw Object.assign(new Error(body?.error?.message || `HTTP ${res.status}`), { reason: res.status === 429 || res.status === 503 ? "model_busy" : "model_error" });
  return (body.candidates?.[0]?.content?.parts || []).filter((x: any) => x.text && !x.thought).map((x: any) => x.text).join("");
}

export async function callClaude(prompt: string, images: Image[]): Promise<string> {
  if (PROVIDER === "gemini") return callGemini(prompt, images);
  // Claude first; if it errors (busy, outage) and a Gemini key exists, finish the audit on Gemini.
  try { return await callAnthropic(prompt, images); }
  catch (e) {
    if (!process.env.GEMINI_API_KEY) throw e;
    console.log(JSON.stringify({ evt: "model_fallback", from: "anthropic", reason: String((e as any)?.message).slice(0, 160) }));
    return callGemini(prompt, images);
  }
}

async function callAnthropic(prompt: string, images: Image[]): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error("ANTHROPIC_API_KEY missing"), { reason: "no_model_key" });
  const content: any[] = [];
  for (const im of images) {
    if (im.label) content.push({ type: "text", text: im.label });
    content.push({ type: "image", source: { type: "base64", media_type: im.media_type, data: im.data } });
  }
  content.push({ type: "text", text: prompt });
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 6000, messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = (await res.json()) as any;
  if (!res.ok) throw Object.assign(new Error(body?.error?.message || `HTTP ${res.status}`), { reason: res.status === 429 || res.status === 529 ? "model_busy" : "model_error" });
  return (body.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
}

// Strict validation. Returns null if the shape is unusable.
export function validate(raw: string): AuditResult | null {
  let d: any;
  try {
    const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
    if (a < 0 || b < a) return null;
    d = JSON.parse(raw.slice(a, b + 1));
  } catch { return null; }
  if (typeof d?.headline !== "string" || typeof d?.summary !== "string" || !Array.isArray(d?.checks) || typeof d?.fix !== "object") return null;
  const byId = new Map<string, any>();
  for (const c of d.checks) if (c && CHECK_IDS.includes(c.id)) byId.set(c.id, c);
  if (byId.size < 6) return null;
  const checks = CHECK_IDS.map((id) => {
    const c = byId.get(id);
    const s = c?.score == null || c?.score === "null" ? null : Math.max(0, Math.min(10, Math.round(Number(c.score))));
    return { id, score: Number.isFinite(s as number) ? (s as number) : null, verdict: String(c?.verdict || "We couldn't judge this one from what we had."), why: String(c?.why || "") };
  });
  if (!CHECK_IDS.includes(d.fix?.id) || !d.fix?.after) return null;
  return {
    score: Number(d.score),
    headline: d.headline.split(/\s+/).slice(0, 12).join(" "),
    summary: d.summary,
    checks,
    fix: { id: d.fix.id, before: String(d.fix.before || ""), after: String(d.fix.after), why: String(d.fix.why || "") },
  };
}

// Overall = average of scored checks × 10; model may nudge it by up to ±5 (engagement).
export function finalScore(r: AuditResult) {
  const scored = r.checks.filter((c) => c.score != null) as { score: number }[];
  const base = scored.length ? (scored.reduce((s, c) => s + c.score, 0) / scored.length) * 10 : 0;
  const model = Number.isFinite(r.score) ? r.score : base;
  return Math.round(Math.max(0, Math.min(100, Math.max(base - 5, Math.min(base + 5, model)))));
}

export async function runAudit(o: { handle: string; niche: string; tone: Tone; profile: Profile | null; images: Image[]; imageNote: string }): Promise<AuditResult> {
  if (process.env.MOCK_AI === "1") return mock(o.handle);
  // Local QA only: hand-run audits (same prompt) stored as fixtures/<handle>.json, validated + scored like a real reply.
  if (process.env.AUDIT_FIXTURES === "1") {
    try {
      const raw = readFileSync(`fixtures/${o.handle}.json`, "utf8");
      const r = validate(raw); if (!r) throw new Error("fixture failed validation");
      r.score = finalScore(r); return r;
    } catch (e: any) { if (e?.code !== "ENOENT") throw e; }
  }
  const prompt = buildPrompt(o);
  let raw = await callClaude(prompt, o.images);
  let r = validate(raw);
  if (!r) {
    raw = await callClaude(prompt + "\n\nYour last answer was not valid JSON in the required shape. Return ONLY the JSON object.", o.images);
    r = validate(raw);
  }
  if (!r) throw Object.assign(new Error("invalid model JSON after retry"), { reason: "bad_json" });
  r.score = finalScore(r);
  return r;
}

// Local QA only (MOCK_AI=1). Never enabled in production.
function mock(handle: string): AuditResult {
  const r: AuditResult = {
    score: 0,
    headline: "[SAMPLE] Your bio talks about you, not who you help",
    summary: "[SAMPLE DATA — MOCK_AI is on] Your posts get decent likes but nobody knows what to buy. A clearer bio and one free offer would turn more visits into leads.",
    checks: [
      { id: "bio", score: 3, verdict: "Sample verdict for bio." , why: "Sample diagnosis." },
      { id: "name", score: 5, verdict: "Sample verdict for name." , why: "Sample diagnosis." },
      { id: "link", score: 2, verdict: "Sample verdict for link." , why: "Sample diagnosis." },
      { id: "highlights", score: null, verdict: "We couldn't see your highlights. Add a profile screenshot to score this.", why: "" },
      { id: "grid", score: 7, verdict: "Sample verdict for grid." , why: "Sample diagnosis." },
      { id: "hooks", score: 6, verdict: "Sample verdict for hooks." , why: "Sample diagnosis." },
      { id: "cta", score: 4, verdict: "Sample verdict for cta." , why: "Sample diagnosis." },
      { id: "proof", score: 8, verdict: "Sample verdict for proof." , why: "Sample diagnosis." },
    ],
    fix: { id: "bio", before: "Dreamer. Believer. Coffee lover ☕", after: "I help [who] get [result] in [time]. Free guide below 👇", why: "Sample." },
  };
  r.score = finalScore(r);
  return r;
}
