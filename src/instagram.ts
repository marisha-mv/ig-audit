// Handle lookup via Meta's official Instagram Graph API (Business Discovery).
// Needs the Facebook Login flavour of the API (graph.facebook.com), a Mindvalley IG
// professional account linked to a Facebook Page, and a long-lived token with
// instagram_basic + pages_read_engagement (+ Business Discovery feature via App Review).
// NO scraping, no third-party scrapers, no impersonating the app.

const GRAPH = "https://graph.facebook.com/v23.0";
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80002]);

export interface Post {
  caption: string;
  mediaType: string;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  permalink: string;
  timestamp: string;
  likes: number;
  comments: number;
  views: number | null;
}

export interface Profile {
  username: string;
  name: string;
  biography: string;
  website: string;
  followers: number;
  following: number | null;
  avatar: string | null;
  mediaCount: number;
  posts: Post[];
  metrics: Metrics;
}

export interface Metrics {
  avgLikes: number;
  avgComments: number;
  engagementRate: number; // fraction, (likes+comments)/followers per post
  postsPerWeek: number;
  postsPerWeekIsMinimum: boolean; // all fetched posts fall inside one week, so the true pace is higher
  maturePosts: number; // posts used for engagement (older than 48h)
  engagementReliable: boolean; // false when nearly every recent post is under 2 days old
  best: { permalink: string; interactions: number; caption: string } | null;
  worst: { permalink: string; interactions: number; caption: string } | null;
}

export type LookupResult =
  | { ok: true; profile: Profile }
  | { ok: false; reason: "not_configured" | "not_found_or_personal" | "rate_limited" | "error"; detail?: string };

export function lookupConfigured() {
  return Boolean(process.env.IG_ACCESS_TOKEN && process.env.MV_IG_USER_ID);
}

// Tiny concurrency queue so Summit traffic doesn't stampede Meta's rate limit.
const MAX_IN_FLIGHT = Number(process.env.IG_MAX_IN_FLIGHT || 2);
let inFlight = 0;
const waiters: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_IN_FLIGHT) await new Promise<void>((r) => waiters.push(r));
  inFlight++;
  try { return await fn(); } finally { inFlight--; waiters.shift()?.(); }
}

const MEDIA_FIELDS_FULL = "caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,view_count";
const MEDIA_FIELDS_SAFE = "caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count";

async function call(handle: string, mediaFields: string) {
  const fields = `business_discovery.username(${handle}){username,name,biography,website,followers_count,follows_count,media_count,profile_picture_url,media.limit(12){${mediaFields}}}`;
  const url = `${GRAPH}/${process.env.MV_IG_USER_ID}?fields=${encodeURIComponent(fields)}&access_token=${process.env.IG_ACCESS_TOKEN}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  return (await res.json()) as any;
}

export async function lookupHandle(handle: string): Promise<LookupResult> {
  if (!lookupConfigured()) return { ok: false, reason: "not_configured" };
  try {
    return await slot(async () => {
      let body = await call(handle, MEDIA_FIELDS_FULL);
      // view_count isn't available on every API version/media type; retry without it.
      if (body.error?.code === 100 && /view_count/i.test(body.error?.message || "")) body = await call(handle, MEDIA_FIELDS_SAFE);
      if (body.error) {
        const code = Number(body.error.code);
        if (RATE_LIMIT_CODES.has(code)) return { ok: false, reason: "rate_limited", detail: String(code) } as const;
        // 110 / 2207013 etc. = no such professional account (personal, private, age-gated, typo)
        return { ok: false, reason: code === 110 || code === 100 ? "not_found_or_personal" : "error", detail: `${code}: ${body.error.message}` } as const;
      }
      const bd = body.business_discovery;
      if (!bd) return { ok: false, reason: "not_found_or_personal" } as const;
      const posts: Post[] = (bd.media?.data || []).map((m: any) => ({
        caption: m.caption || "",
        mediaType: m.media_type,
        mediaUrl: m.media_url || null,
        thumbnailUrl: m.thumbnail_url || null,
        permalink: m.permalink,
        timestamp: m.timestamp,
        likes: m.like_count ?? 0,
        comments: m.comments_count ?? 0,
        views: m.view_count ?? null,
      }));
      const profile: Profile = {
        username: bd.username,
        name: bd.name || "",
        biography: bd.biography || "",
        website: bd.website || "",
        followers: bd.followers_count || 0,
        following: bd.follows_count ?? null,
        avatar: bd.profile_picture_url || null,
        mediaCount: bd.media_count || 0,
        posts,
        metrics: computeMetrics(posts, bd.followers_count || 0),
      };
      return { ok: true, profile } as const;
    });
  } catch (e: any) {
    return { ok: false, reason: "error", detail: e?.message };
  }
}

export function computeMetrics(posts: Post[], followers: number): Metrics {
  if (!posts.length) return { avgLikes: 0, avgComments: 0, engagementRate: 0, postsPerWeek: 0, postsPerWeekIsMinimum: false, maturePosts: 0, engagementReliable: false, best: null, worst: null };
  // Brand-new posts haven't collected likes yet; judge engagement on posts older than 48h when we have enough.
  const mature = posts.filter((p) => Date.now() - Date.parse(p.timestamp) > 48 * 3.6e6);
  const base = mature.length >= 3 ? mature : posts;
  const avgLikes = base.reduce((s, p) => s + p.likes, 0) / base.length;
  const avgComments = base.reduce((s, p) => s + p.comments, 0) / base.length;
  const engagementRate = followers > 0 ? (avgLikes + avgComments) / followers : 0;
  const times = posts.map((p) => Date.parse(p.timestamp)).filter(Number.isFinite).sort((a, b) => a - b);
  // Span from oldest fetched post to now, so a long silence counts against frequency.
  const weeks = times.length ? Math.max((Date.now() - times[0]) / 6.048e8, 1) : 1;
  const postsPerWeek = times.length / weeks;
  const postsPerWeekIsMinimum = times.length > 0 && Date.now() - times[0] < 6.048e8;
  const ranked = [...base].sort((a, b) => b.likes + b.comments - (a.likes + a.comments));
  const pick = (p: Post) => ({ permalink: p.permalink, interactions: p.likes + p.comments, caption: p.caption.slice(0, 140) });
  return { avgLikes, avgComments, engagementRate, postsPerWeek, postsPerWeekIsMinimum, maturePosts: base.length, engagementReliable: mature.length >= 3, best: pick(ranked[0]), worst: pick(ranked[ranked.length - 1]) };
}

export function followerBracket(n: number | null | undefined): string {
  if (n == null) return "unknown";
  if (n < 1_000) return "<1k";
  if (n < 10_000) return "1k-10k";
  if (n < 50_000) return "10k-50k";
  if (n < 250_000) return "50k-250k";
  return "250k+";
}

// Fetch up to 9 grid images server-side and return base64 (IG CDN URLs may not be
// fetchable by the model provider, and they expire).
export async function fetchGridImages(posts: Post[], max = 9): Promise<{ media_type: string; data: string }[]> {
  // Videos/Reels: use the cover thumbnail (media_url is an mp4). Most creator grids are mostly Reels.
  const urls = posts.map((p) => (p.mediaType === "VIDEO" ? p.thumbnailUrl : p.mediaUrl)).filter(Boolean).slice(0, max) as string[];
  const out = await Promise.all(urls.map(async (u) => {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(6_000) });
      if (!r.ok) return null;
      const type = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
      if (!/^image\/(jpeg|png|webp|gif)$/.test(type)) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 4_500_000) return null;
      return { media_type: type, data: buf.toString("base64") };
    } catch { return null; }
  }));
  return out.filter(Boolean) as { media_type: string; data: string }[];
}

// What the browser gets: display data only. Image URLs go through our /api/img proxy.
const proxied = (u: string | null) => (u ? `/api/img?u=${encodeURIComponent(u)}` : null);
export function publicProfile(p: Profile) {
  return {
    username: p.username, name: p.name, biography: p.biography, website: p.website,
    followers: p.followers, following: p.following ?? null, mediaCount: p.mediaCount, avatar: proxied(p.avatar ?? null),
    grid: p.posts.slice(0, 9).map((x) => ({ img: proxied(x.mediaType === "VIDEO" ? x.thumbnailUrl : x.mediaUrl), video: x.mediaType === "VIDEO", likes: x.likes, comments: x.comments, caption: x.caption.slice(0, 160) })),
    metrics: { engagementReliable: p.metrics.engagementReliable !== false, engagementRate: p.metrics.engagementRate, postsPerWeek: p.metrics.postsPerWeek, postsPerWeekIsMinimum: p.metrics.postsPerWeekIsMinimum, avgLikes: p.metrics.avgLikes, avgComments: p.metrics.avgComments },
  };
}
