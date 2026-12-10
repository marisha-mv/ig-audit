// The full report: a fix for every check. Written after the person registers,
// so the free page diagnoses everything but only fixes one thing.
import { readFileSync } from "node:fs";
import { CHECKS, CHECK_IDS, type CheckId } from "./checks.js";
import { callClaude, type Image } from "./audit.js";
import { getAudit, getInputs, deleteInputs, getReport, setReport } from "./store.js";

export interface Fix { id: CheckId; problem: string; steps: string[]; paste: string | null; pasteLabel: string | null }
export interface FullReport { intro: string; fixes: Fix[]; firstStep: string }

function buildReportPrompt(a: any, profile: any) {
  const tone = a.tone === "roast"
    ? "Tone: keep the playful roast voice from their audit, but every point must be a usable fix. Tease the account, never the person."
    : "Tone: honest but kind, like a good coach. Plain everyday words, no jargon.";
  const data = profile
    ? `Profile data: name field "${profile.name}", bio "${profile.biography}", link "${profile.website || "none"}", ${profile.followers} followers, engagement ${profile.metrics.engagementReliable === false ? "NOT AVAILABLE (posts too new; do not mention engagement)" : `${(profile.metrics.engagementRate * 100).toFixed(2)}% (big accounts naturally run lower; judge against size)`}, ${profile.metrics.postsPerWeek.toFixed(1)} posts/week.
Recent captions:
${profile.posts.slice(0, 8).map((p: any, i: number) => `  ${i + 1}. [${profile.metrics.engagementReliable === false ? "new post" : `${p.likes} likes, ${p.comments} comments`}] ${p.caption.replace(/\s+/g, " ").slice(0, 300)}`).join("\n")}`
    : "Profile data: screenshots only (attached).";
  return `You wrote a free Instagram audit for @${a.handle || "this account"} (what they do: ${a.niche || "not given"}). They have now registered for the Mindvalley Social Media Summit, and this is their FULL report: a fix for every check.
${data}
Their audit (score ${a.score}/100): ${JSON.stringify({ headline: a.result.headline, checks: a.result.checks, free_fix: a.result.fix })}

${tone}

For EACH of these checks, write the fix:
${CHECKS.map((c) => `- ${c.id}: ${c.name}. Good = ${c.good}`).join("\n")}

For each check give:
- "problem": 1 sentence, what's wrong now, quoting their real words.
- "steps": 2–3 short, concrete steps they can do this week.
- "paste": something ready to paste or use, written for THEM (a bio, a name field, a link-page headline, highlight names, 3 rewritten hooks from their own captions, a CTA line, 3 content pillars, a proof-post template). Use [brackets] for facts only they know. Never invent clients, numbers or credentials. null if nothing fits. Never state, round up or exaggerate a number that isn't in the data above, including in jokes.
- "pasteLabel": 2–4 words naming what "paste" is, e.g. "Your new bio". null if paste is null.
If a check scored null (we couldn't see it), make "problem" say what to screenshot and still give general steps.
For the check already fixed for free (${a.result.fix?.id}), go one step further than the free fix rather than repeating it.
Also write "intro" (2 sentences on the overall pattern) and "firstStep" (the single thing to do today, 1 sentence).

Return ONLY JSON:
{"intro": "", "firstStep": "", "fixes": [{"id": "", "problem": "", "steps": ["", ""], "paste": "" or null, "pasteLabel": "" or null}]}`;
}

export function validateReport(raw: string): FullReport | null {
  let d: any;
  try { const a = raw.indexOf("{"), b = raw.lastIndexOf("}"); d = JSON.parse(raw.slice(a, b + 1)); } catch { return null; }
  if (!Array.isArray(d?.fixes) || typeof d?.intro !== "string") return null;
  const by = new Map<string, any>(d.fixes.filter((f: any) => CHECK_IDS.includes(f?.id)).map((f: any) => [f.id, f]));
  if (by.size < 7) return null;
  const fixes = CHECK_IDS.filter((id) => by.has(id)).map((id) => {
    const f = by.get(id);
    return {
      id, problem: String(f.problem || ""),
      steps: (Array.isArray(f.steps) ? f.steps : []).map(String).filter(Boolean).slice(0, 4),
      paste: f.paste ? String(f.paste) : null, pasteLabel: f.paste ? String(f.pasteLabel || "Ready to paste") : null,
    };
  });
  return { intro: d.intro, firstStep: String(d.firstStep || ""), fixes };
}

const running = new Set<string>();

// Idempotent; safe to call on every registration / page view.
export async function generateReport(auditId: string): Promise<void> {
  const existing = await getReport(auditId);
  if (existing?.status === "ready" || running.has(auditId)) return;
  const a = await getAudit(auditId);
  if (!a) return;
  running.add(auditId);
  await setReport(auditId, "pending");
  try {
    let r: FullReport | null = null;
    if (process.env.AUDIT_FIXTURES === "1") {
      try { r = validateReport(readFileSync(`fixtures/${a.handle}.report.json`, "utf8")); } catch {}
    }
    if (!r && process.env.MOCK_AI === "1") r = mockReport(a);
    if (!r) {
      const inputs = await getInputs(auditId);
      const prompt = buildReportPrompt(a, inputs?.profile);
      const images: Image[] = inputs?.images || [];
      r = validateReport(await callClaude(prompt, images));
      if (!r) r = validateReport(await callClaude(prompt + "\n\nReturn ONLY the JSON object in the required shape.", images));
    }
    if (!r) throw new Error("invalid report JSON after retry");
    await setReport(auditId, "ready", r);
    await deleteInputs(auditId);
  } catch (e: any) {
    await setReport(auditId, "failed", undefined, String(e?.message).slice(0, 300)).catch(() => {});
  } finally {
    running.delete(auditId);
  }
}

function mockReport(a: any): FullReport {
  return {
    intro: "[SAMPLE DATA — MOCK_AI is on] This is placeholder report text.",
    firstStep: "Sample: update your bio today.",
    fixes: CHECK_IDS.map((id) => ({ id, problem: `Sample problem for ${id}.`, steps: ["Sample step one.", "Sample step two."], paste: `Sample paste for ${id}`, pasteLabel: "Sample" })),
  };
}
