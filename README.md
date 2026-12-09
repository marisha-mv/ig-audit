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
