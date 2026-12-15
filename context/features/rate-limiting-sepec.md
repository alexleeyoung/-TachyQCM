# Rate Limiting for Auth

## Overview

Tighten rate limiting on the authentication flows to stop brute force, credential stuffing, mass account creation and email bombing. Rate limiting already exists (`src/server/rate-limit.ts`, Upstash, built with Auth on 2026-12-02); this feature fixes its gaps, including the rate-limit findings of the auth audit (`docs/audit-results/AUTH_SECURITY_REVIEW.md`).

## Requirements

- Keep Upstash Redis with `@upstash/ratelimit` (sliding window), in the existing `src/server/rate-limit.ts` (not a new `src/lib/rate-limit.ts`: it is server-only).
- `rateLimit` returns `{ success, remaining, reset }` instead of a boolean; every caller updated.
- Auth flows are Server Actions, not `/api/auth/*` routes: no 429 status or `Retry-After` header. The action returns the French error and the form shows it inline, as today: "Trop de tentatives. Réessaie dans X minutes." (X from `reset`, rounded up, at least 1).
- A flow can check several keys (IP, email, user); it is refused when any of them is over its limit.

## Endpoints to protect

| Flow (Server Action) | Limit | Window | Key by |
| --- | --- | --- | --- |
| Login (`authorize` in `src/lib/auth.ts`) | 5 attempts | 15 min | IP + email |
| Login, same email from any IP | 10 attempts | 1 hour | email |
| Register (`registerAction`) | 20 attempts | 1 hour | IP |
| Forgot password (`forgotPasswordAction`) | 20 attempts | 1 hour | IP |
| Forgot password, same email from any IP | 3 attempts | 1 hour | email |
| "Créer un mot de passe" for Google-only accounts (`requestPasswordSetupAction`) | 3 attempts | 1 hour | email (same bucket as forgot password per email) |
| Reset password (`resetPasswordAction`) | 5 attempts | 15 min | IP |
| Resend verification (`resendVerificationAction`) | 3 attempts | 15 min | IP + email |
| Take over the session on `/login/confirm` (`takeOverSessionAction`) | 10 attempts | 15 min | user |

Owner decision: register and forgot password allow 20 per hour per IP (not 3), because many students share one IP (university Wi-Fi, mobile carriers); the per-email limits still stop inbox flooding.

Emails are lowercased and trimmed before being used as keys. Keys never contain passwords or tokens.

Unchanged (already limited and fine): change password, change email, delete account, code redeem, receipt upload, session creation, player, favorites, comments, profile, "Me prévenir", imports, report thanks. Polling routes (`/api/session/status`) and `refreshVerificationAction` stay unlimited.

## Failure behavior

- **Upstash unavailable at runtime** (network error, timeout): fail open. The request is allowed and the error is logged once per bucket with `console.error` (no key or email in the log).
- **Upstash not configured in production** (`NODE_ENV === "production"` without `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`): owner decision, the site keeps working. Requests are allowed, but the problem is logged with `console.error` (not a warning) naming the missing variables, once per server instance, so it shows in the Vercel logs. Local dev keeps today's behavior (allow + one warning).
- `acquireLock` follows the same rules.

## Environment variables

```bash
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
```

- Real values live only in `.env` (dev) and `.env.production` (local production build), both git-ignored, and in the Vercel project settings for production. Never in a tracked file.
- Check in Vercel that both variables are set for Production (and Preview if previews should be limited).

## Tests

- Vitest: the retry message from `reset` (rounding, at least 1 minute), the key builders (lowercased email, no secrets), "refused when any key is over", the production guard and fail-open on a thrown error (Upstash client mocked).
- A check script `npm run rate-limit:check` against the real Upstash with a test prefix: each table row refused after its limit, a different IP still refused for the per-email rows, keys deleted afterwards.

## Notes

- Upstash free tier: 10k commands/day; each check is a few commands, enough for auth flows.
- Login limiting stays inside the Credentials `authorize` (throws `RateLimitedError`, shown by the login form).
- Rate limiting is not the only guard: tokens stay hashed and single use, and the login keeps its dummy bcrypt hash for unknown emails.
