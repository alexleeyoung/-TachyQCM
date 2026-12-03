# Admin Panel – Part 11: Users

Needs Parts 9 and 10 (links to codes and receipts). Rules: @context/features/admin-roadmap.md.

Support work: "my code didn't unlock", "I changed phone", "make Karim a sub admin", "give her one month for the bug". This part lists users and gives each one a detail page with everything the admin can act on. Sidebar item "Utilisateurs".

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## 1. List `/admin/users`

- `DataTable`: user (avatar, name, email), role badge, active years (chips, e.g. "3A · Rés."), status (Abonné / Expiré / Jamais abonné), email verified, devices "1/2", last activity, created.
- Search: name or email. Filters: role, study year with an active subscription, status, email verified, created date, "inactif depuis 30 jours".
- Sort: newest, last activity, name.
- Counts in the header: "4 812 utilisateurs · 1 290 abonnés actifs".

## 2. User page `/admin/users/[id]`

```
┌──────────────────────────────────────────────────────────────────┐
│ (AB) Amine Benali   amine@…   ● Étudiant   ✓ email vérifié     ⋮ │
│ Inscrit le 12/09/2026 · dernière activité il y a 2 h             │
├───────────────────────────────┬──────────────────────────────────┤
│ Abonnements   [ + Offrir une année ]│ Activité                     │
│ 3ème année  ● active → 12/09/2027   │ 1 240 réponses · 68 % réussite│
│   Code TQ-7K2P-9XWD · 12/09/2026    │ 14 sessions · série 5 jours   │
│ 5ème année  ○ expirée le 01/11/2026 │                               │
│ Appareils (2/2)    [ Limite: 2 ▾ ]  │ Paiements & codes             │
│ Samsung A54 – Chrome  il y a 2 h  ✕ │ Reçu 4 500 DA · approuvé      │
│ PC – Firefox          il y a 3 j  ✕ │ Code TQ-7K2P-9XWD             │
└───────────────────────────────┴──────────────────────────────────┘
```

- **Subscriptions**: every period (also future renewals) with source (code with link to its batch, receipt with link, admin grant with reason, online payment), start and end.
- **Offrir une année** (`ADMIN_GRANT`): study year, duration (1 year, 1 month, custom end date), required reason ("Compensation bug du 03/12"); uses `grantYear` so renewals never lose days. Audited with the reason.
- **Terminer / raccourcir** a period: sets `expiresAt` (never deletes the row: it may point to a payment); reason required; audited.
- **Devices**: list with platform, name, last seen; remove one (logs it out within 5 min, existing rule); change `maxDevices` (1–5).
- **Activity**: answers, success rate, sessions, streak, last activity (read-only, from existing queries).
- **Payments & codes**: the user's receipts and redeemed codes.
- ⋮ menu: **Envoyer un lien de réinitialisation** (existing reset email), **Renvoyer l'email de vérification**, **Changer le rôle**, **Supprimer le compte**.

## 3. Roles

- Étudiant ↔ Sous-admin from the ⋮ menu, with a confirmation that explains the access change. Audited (`UPDATE user` role before / after).
- **Admin promotion is not in the UI** (decision U5): done by the owner in the database, to avoid a stolen admin session creating admins.
- Guards: an admin can't change their own role or delete themselves; the last admin can't be demoted.
- A role change takes effect at the next 5-minute session re-check (existing JWT rule); the page says so.

## 4. Delete

`ConfirmDialog` with the email typed. It lists what is deleted (sessions, answers, favorites, notes, devices, subscriptions) and what stays (payments and receipts, codes stay used, audit logs, questions they wrote). Uses the schema's cascade / SetNull rules. Audited (`DELETE user` with email and counts, no other personal data).

## Architecture

- Services: `src/server/admin/users.ts` (`listUsersAdmin`, `getUserDetail`, `grantSubscription`, `endSubscription`, `removeDevice`, `setMaxDevices`, `setRole`, `deleteUser`, `sendResetLink`).
- Pure: guards (`canChangeRole`, last-admin rule), user status from subscriptions, in `src/lib/admin/users.ts`, with tests.
- UI: `src/components/admin/users/` (`UserTable`, `UserHeader`, `SubscriptionTimeline` (reuse the student subscription timeline styles), `GrantYearSheet`, `DeviceList`, `DeleteUserDialog`).
- Rate limit on reset / verification emails (existing buckets).

## Acceptance checks

- [ ] A grant extends an active year from its current expiry and shows on the student's `/subscription` at once.
- [ ] Ending a period removes access (locked sessions) without deleting payments.
- [ ] Self-demotion, self-delete and last-admin demotion are refused.
- [ ] Deleting a user keeps their payments and the questions they wrote.
- [ ] Lint, tests, build pass; `script/check-admin-users.ts` passes on the dev branch with temporary accounts.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| U1 | Users list with filters (§1) | medium | **yes** |
| U2 | User page: subscriptions, activity, payments & codes (§2) | medium | **yes** |
| U3 | Offer / end a period (§2) | small | **yes** |
| U4 | Devices and `maxDevices` (§2) | small | **yes** |
| U5 | Role change Étudiant ↔ Sous-admin, no admin promotion in the UI (§3) | small | **yes** |
| U6 | Delete account (§4) | small | yes |
| U7 | Suspend an account (blocks login, keeps data) | small (migration `suspendedAt`) | optional |
| U8 | "Se connecter en tant que" (impersonation for support) | medium | no (risky; prefer the "Voir comme un étudiant" idea) |
