# Mindvalley Instagram Audit (Social Media Summit warm-up)

Handle → Business Discovery lookup (or 3 screenshots) → Claude vision scores 8 checks → one free fix → email gate = Summit registration.

## Run locally
    npm install
    MOCK_AI=1 npm start            # sample data, no keys needed → http://localhost:3222
    ANTHROPIC_API_KEY=... npm start # real audits (screenshot route)

## Env
| var | what |
|---|---|
| ANTHROPIC_API_KEY | required for real audits (server-side only) |
| AUDIT_MODEL | default claude-sonnet-5-5 |
| IG_ACCESS_TOKEN, MV_IG_USER_ID | turn on handle lookup (Business Discovery via graph.facebook.com). Unset = screenshots only |
| REGISTER_WEBHOOK_URL (+ _SECRET) | receives tagged registration payload → Summit registration + Braze report email |
| VIP_CHECKOUT_URL | Osiris checkout link for VIP (+ skill-pack bump); shown after registration |
| ADMIN_KEY | GET /api/stats?key= → completion / registration / share rates |
| PUBLIC_URL | used in report_url sent to Braze |
| MOCK_AI=1 | local QA only. NEVER in production |

## Go-live blockers (not code)
1. **Meta app for Business Discovery.** Maya's app can't do this: it uses Instagram Login (graph.instagram.com), lives on a personal account, dev mode, token revoked. Need an app under MV Business Manager with Facebook Login, @mindvalley linked to a FB Page, instagram_basic + pages_read_engagement, App Review.
2. Anthropic API key (funded).
3. Registration endpoint + Braze full-report template (payload shape in src/server.ts /api/register).
4. Real Summit sessions + 30–60s clips per check (src/checks.ts), rebuilt from Jaideep's Airtable appf3Molaaw26nIH8; clip-reuse contract check.
5. Osiris VIP charge plan + skill pack bump.
6. Host (Kessel / Cloud Run) and mindvalley.com path. SQLite → Postgres if multi-instance.
7. Run on 50 real creator accounts before launch.

---

## Handoff for Jaideep's team (Dec 2026)

**Live at:** mindvalley.com/summit/socialmedia/quiz (Storyblok story in space 60579, folder summit/socialmedia, one RawHtml block that frames the Kessel app full-screen).

**Built and working**
- Pop-art story flow (Wrapped "Daydream" system): handle → real profile scan → guess-your-score → score → problem → strength → 8-check board → leak circled on their profile → free fix → 1080×1920 share card → unlock 7 fixes.
- Instagram lookup via Meta Business Discovery (app "Social Co-Pilot" 2941598619523963, through @mindvalley, IG id 17841400376176964). Personal/private accounts fall back to screenshots.
- Server-side Claude scoring + full report (all 8 fixes) generated after registration. Report page /report/<id>, gated behind registration.
- Funnel events + /api/stats?key=ADMIN_KEY (completion, registration and share rates).

**You wire**
1. `ANTHROPIC_API_KEY` (Mindvalley key, requested from Muley). Until it's set, only hand-scored fixtures (`fixtures/`, enabled with AUDIT_FIXTURES=1) get a result.
2. `REGISTER_WEBHOOK_URL` (+ `REGISTER_WEBHOOK_SECRET`): POST JSON on email capture = `{email, event, source:"instagram_audit", tags:{audit_score, audit_lowest_check, audit_niche, audit_follower_bracket, audit_tone}, profile:{instagram_handle, niche, instagram_followers}, ref, audit_id, report_url}`. Point it at the same registration path the Summit page uses, so leads land in the Summit lists. Braze report email = a button to `report_url`.
3. Instagram token: production needs a long-lived token (`IG_ACCESS_TOKEN`), and the app should move into Mindvalley's Business Manager + go through App Review for scale.
4. `VIP_CHECKOUT_URL` (Osiris) + VIP copy (placeholder in `public/report.html`, const VIP).
5. Sessions: `src/checks.ts` maps the 8 checks to Jan 2026 talks. Swap for the Jan 2027 lineup + add 30–60s clip URLs.
6. `SHARE_URL=https://www.mindvalley.com/summit/socialmedia/quiz` so share cards point at mindvalley.com, not the app host.
7. Storage is SQLite (fine for a preview, one instance). For launch traffic, move to Postgres (`kessel init --database`) or run a single instance.
8. `?ref=` on the mindvalley.com URL does NOT pass into the framed app (cross-origin). Give partners links that carry `ref` on the app URL, or have the Storyblok embed pass it through.
