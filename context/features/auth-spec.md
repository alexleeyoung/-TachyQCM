# User Authentication Spec

## Overview

Implement authentication for TachyQCM with **Auth.js (NextAuth) v5**, using two sign-in methods:

- **Email + password** (Credentials provider)
- **Sign in with Google** (Google OAuth provider; works with any Google account, Gmail or not)

The spec also covers the project-specific parts: roles (`ADMIN`, `SUB_ADMIN`, `USER`), the **device limit**, email verification, password reset, and replacing the temporary demo-user fallback.

> ⚠️ **Check the latest docs before coding** (use Context7 or the links below). Next.js 16 renamed `middleware.ts` to `proxy.ts`, Prisma 7 changed the client and adapter setup, and Auth.js v5 APIs differ from v4. Do not rely on memory for any of these.

## Requirements

### 1. Install & configure

- Install the latest `next-auth@beta` (v5) and `@auth/prisma-adapter`, plus `bcryptjs` and `zod` if not already installed.
- Env vars (add to `.env.example`): `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `NEXT_PUBLIC_APP_URL`.
- Google Cloud Console setup, documented in the README:
  - create an OAuth client of type "Web application"
  - authorized redirect URIs: `http://localhost:3000/api/auth/callback/google` and the production URL `https://<domain>/api/auth/callback/google`
  - consent screen with the app name **TachyQCM** and its logo

### 2. Prisma models

- The auth models are already defined in the project overview: `Account`, `VerificationToken` and `PasswordResetToken`, plus the auth fields on `User` (`emailVerified`, `passwordHash`, `image`, `role`, `maxDevices`) and the `UserDevice` model.
- **No `Session` model.** Credentials login requires the **JWT session strategy**, so database sessions are not used. If a `Session` model was added earlier, remove it in this migration.
- If any of these models or fields are missing from `schema.prisma`, add them and create a migration. **Never use `db push`.**

  ```bash
  npx prisma migrate dev --name add-auth-models
  ```

### 3. Split auth config (edge-safe proxy)

The proxy must stay light and must never import Prisma, so use the split config pattern:

- **`src/lib/auth.config.ts`**: base config, with **no Prisma and no bcrypt imports**.
  - Providers: Google, and Credentials with a placeholder `authorize: () => null`.
  - `session: { strategy: 'jwt' }`.
  - `pages: { signIn: '/login', error: '/login' }`.
  - The `authorized` callback for route protection (see section 6).
  - Light `jwt` / `session` callbacks that copy `id`, `role` and `deviceId` between token and session.
- **`src/lib/auth.ts`**: extends `auth.config`.
  - Adds `PrismaAdapter(prisma)` (shared client from `src/lib/prisma.ts`).
  - Overrides Credentials with the real `authorize`: Zod validation → find user by email → `bcrypt.compare` → device-limit check.
  - Adds the full `signIn` and `jwt` callbacks that need the database (device registration, periodic re-check, role refresh).
  - Exports `auth`, `handlers`, `signIn`, `signOut`.
- **`src/proxy.ts`**: imports **only** from `auth.config.ts`.
  - `export default NextAuth(authConfig).auth`
  - Plus a `config.matcher` that skips static files, images and `/api/auth`.
- **`src/app/api/auth/[...nextauth]/route.ts`**: `export const { GET, POST } = handlers`.
- Extend the Auth.js types (`next-auth.d.ts`) so `session.user` has `id`, `role` and `deviceId`.

### 4. Registration (`/register`)

- Fields: **Nom complet**, **Email**, **Mot de passe**, **Confirmer le mot de passe**, and a checkbox "J'accepte les conditions d'utilisation".
- Validate with Zod on the server (Server Action):
  - valid email, lowercased and trimmed
  - password at least 8 characters, with at least one letter and one digit
  - passwords match
- Hash with `bcryptjs`, 12 rounds. Create the user with `role = USER`.
- If the email is already used, show a clear message: "Un compte existe déjà avec cet email. Connecte-toi ou utilise « Mot de passe oublié »."
- Send the verification email (section 7), then sign the user in automatically and redirect to `/subscription`. A new user's first step is activating a year.
- Also show a "Continuer avec Google" button on the register page.

### 5. Sign-in (`/login`)

- Email + password form, a "Continuer avec Google" button (official Google button style: white, with the "G" logo), a "Mot de passe oublié ?" link and a link to `/register`.
- **Generic error message** for a wrong email or password: "Email ou mot de passe incorrect." Never reveal whether the email exists.
- Specific, friendly messages from `?error=`:
  - `DeviceLimit`: "Tu es déjà connecté sur 2 appareils. Déconnecte un appareil depuis ton compte pour continuer." Show this with a link to the help text, since the student can't open their settings from here.
  - `OAuthAccountNotLinked`: shown only if linking is disabled (see below).
- Redirect after login: the `callbackUrl` if it is a same-origin path, otherwise `/dashboard`.
- A logged-in user who opens `/login` or `/register` is redirected to `/dashboard`.

### 6. Route protection

Protection happens in **two layers**:

1. **Proxy** (`authorized` callback in `auth.config.ts`):
   - `/dashboard`, `/sessions`, `/favorites`, `/statistics`, `/subscription`, `/settings` require a session. Otherwise redirect to `/login?callbackUrl=…`.
   - `/admin/*` requires `role` `ADMIN` or `SUB_ADMIN`. Otherwise redirect to `/dashboard`.
   - Public: `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/api/webhooks/*`.
2. **Server side, always**:
   - Every Server Action, Route Handler and admin page calls `await auth()` and checks the role again in `src/server/`.
   - Admin-only actions (users, codes, publishing) check `role === 'ADMIN'`.
   - The proxy is a convenience, **not** the security boundary.

Create helpers in `src/server/auth.ts`:

- `requireUser()`: returns the session user, or redirects to `/login`.
- `requireRole(...roles)`: throws or redirects when the role is not allowed.
- Replace the temporary `getCurrentUserId()` demo fallback from the dashboard real-data spec with `requireUser()`, and delete the fallback.

### 7. Email verification

- On registration, create a `VerificationToken` (random, expires in 24 h) and send an email with Resend: "Confirme ton adresse email", with a button linking to `/verify-email?token=…`.
- `/verify-email` checks the token, sets `user.emailVerified`, deletes the token, and shows a success page with a "Aller au tableau de bord" button.
- **Unverified users can log in and browse**, but **cannot redeem an approval code or pay** until verified. Show a banner on the dashboard: "Confirme ton email pour activer ton abonnement", with a "Renvoyer l'email" button (rate-limited to 1 per minute).
- Google users are verified automatically when Google reports `email_verified: true`.

### 8. Password reset

- `/forgot-password`: email field.
  - **Always** answer "Si un compte existe avec cet email, tu vas recevoir un lien." (no account enumeration).
  - If the account exists and has a password, create a `PasswordResetToken`: store only the **SHA-256 hash** of the token, expiring in 1 h. Email the link `/reset-password?token=…`.
- `/reset-password`: new password + confirmation.
  - Same Zod rules as registration.
  - Checks the token hash, expiry and `usedAt`.
  - Updates `passwordHash`, marks the token used, and **removes all of the user's devices** so every existing session is logged out.
- For Google-only accounts (no `passwordHash`), the email says to use "Continuer avec Google" instead.

### 9. Google account linking

- If someone registered with email/password and later clicks "Continuer avec Google" with the same email, link the accounts automatically: set `allowDangerousEmailAccountLinking: true` on the **Google provider only**.
  - This is acceptable because Google verifies email ownership.
  - In the `signIn` callback, also refuse Google sign-ins where `profile.email_verified` is not `true`.
- On first Google sign-in, set `name` and `image` from the Google profile. Set `emailVerified` if it is not set yet.

### 10. Device limit

Each account may be signed in on at most `user.maxDevices` devices (default 2).

- **Device ID**:
  - A small client component creates a random `deviceId` (UUID) on first visit and stores it in `localStorage` **and** in a first-party cookie `tq_device`, so it is available both to the credentials form and to the Google redirect flow.
- **On sign-in** (in `auth.ts`):
  - Credentials: read `deviceId` from a hidden form field. Google: read it from the `tq_device` cookie (`cookies()` from `next/headers`).
  - If a `UserDevice` with this `userId` + `deviceId` already exists, update `lastSeenAt` and allow.
  - Otherwise, if the device count is already `>= maxDevices`, **refuse** and redirect with `?error=DeviceLimit`.
  - Otherwise, create the `UserDevice` row, with `deviceName` from a simple user-agent parse (e.g. "Android – Chrome") and `platform`.
  - Store `deviceId` in the JWT.
- **Re-check** in the `jwt` callback (in `auth.ts`, at most every 5 minutes, using a `checkedAt` timestamp in the token):
  - If the `UserDevice` row no longer exists, invalidate the session (return `null`) so the device is logged out.
  - Refresh `role` from the database at the same time, so promotions and demotions apply without re-login.
- **`/settings/devices` page**:
  - lists the user's devices (name, platform, last seen, "Cet appareil" badge)
  - a "Déconnecter" button removes a device
  - Removing the current device signs the user out.
- **Admin**: on the user detail page, an admin can see and remove a student's devices and change `maxDevices`.
- Admins and sub admins have no device limit.

### 11. Top bar user menu

- Avatar: the Google `image` when available, otherwise **initials** from the name (e.g. "AB" for Amine Benali) on a colored background. The color is derived from the user id, so it is stable.
- Click opens a `dropdown-menu` with:
  - name and email
  - role badge for admins and sub admins
  - Paramètres
  - Mes appareils
  - Panneau admin (admins and sub admins only)
  - **Se déconnecter**
- Sign out calls `signOut()`, **also deletes the current `UserDevice` row** to free the slot, then redirects to `/login`.

### 12. Security hardening

- **Rate limiting** on login, register, forgot-password and resend-verification:
  - 5 attempts per 15 min per IP + email
  - Use `@upstash/ratelimit` with Upstash Redis (available from the Vercel Marketplace). If it's not configured, fall back to no-op in development and log a warning.
- `passwordHash` must never appear in any `select` that reaches the client.
- All auth forms use Server Actions with Zod validation and return field-level errors in French.
- Cookies: rely on Auth.js secure defaults. Do not set custom insecure cookie options.

### 13. Seed and tests

- The demo accounts from the seed spec must work with email + password (`12345678`).
- `google@tachyqcm.test` has an `Account` row and no password: the credentials login must fail with the generic message.
- `devices@tachyqcm.test` already has 2 devices, so a login from a new device must be refused with `DeviceLimit`.
- Vitest tests for:
  - registration validation
  - the credentials `authorize` function (correct password, wrong password, unknown email, Google-only user)
  - the device-limit logic
  - reset-token expiry and single use
  - the `requireRole` helper

## Pages summary

| Route                | Access       | Purpose                                 |
| -------------------- | ------------ | --------------------------------------- |
| `/login`             | Public       | Email/password + Google                 |
| `/register`          | Public       | Create account + Google                 |
| `/forgot-password`   | Public       | Request reset link                      |
| `/reset-password`    | Public       | Set a new password from a token         |
| `/verify-email`      | Public       | Confirm email from a token              |
| `/settings/devices`  | Logged in    | Manage connected devices                |
| `/admin/*`           | Admin / Sub admin | Admin panel                        |

All pages are in French, mobile-first, use the existing shadcn components and theme, and work in light and dark mode.

## Out of scope

- Payment and approval-code redemption (separate specs). Only the "must be verified" check is added here.
- Two-factor authentication (possible later for admin accounts).

## Done when

- Register → verification email received → verify → login → `/subscription` all work end to end.
- "Continuer avec Google" works for a new account, and links correctly to an existing email/password account.
- Unauthenticated access to `/dashboard` redirects to `/login?callbackUrl=/dashboard`. A `USER` opening `/admin` is redirected to `/dashboard`.
- A third device is refused. Removing a device from `/settings/devices` logs that device out within 5 minutes.
- Password reset logs out all devices.
- The demo-user fallback in `getCurrentUserId()` is removed.
- `npm run build`, `npm run lint` and the tests pass.

## References

- Auth.js installation & edge compatibility: https://authjs.dev/getting-started/installation#edge-compatibility
- Auth.js Prisma adapter: https://authjs.dev/getting-started/adapters/prisma
- Auth.js Google provider: https://authjs.dev/getting-started/providers/google
- Auth.js credentials: https://authjs.dev/getting-started/authentication/credentials
- @context/medecine-overview.md (schema, roles, device limit, business rules)
- @context/features/seed-data-spec.md (demo accounts used for testing)
- @context/features/dashboard-real-data-spec.md (the `getCurrentUserId()` fallback to replace)
