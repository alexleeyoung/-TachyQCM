# Admin Panel – Part 11: Users

Needs Parts 9 and 10 (links to codes and receipts). Rules: @context/features/admin-roadmap.md.

Support work: "my code didn't unlock", "I changed phone", "make Karim a sub admin", "give her one month for the bug". This part lists users and gives each one a detail page with everything the admin can act on. Sidebar item "Utilisateurs".

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## Faculty scope

- Accounts are **global** (one login for every faculty), so `/admin/users` stays in the "Toutes les facultés" section.
- Subscriptions are per faculty year: every chip and row reads "3A · Oran"; a student can hold years in several faculties.
- **Offrir une année** picks a faculty, then a level open there (`grantYear` on the faculty year, renewal from its current expiry). A grant on a hidden faculty year is allowed with a warning (support before launch).
- **Transférer** on each subscription opens the faculty transfer dialog built in faculty spaces part 5 (I5, `transferSubscription`); this part only adds the entry point.
- Sub admins: the user page shows their **assigned faculties** (`StaffFaculty`) with add / remove, the same services as the "Équipe" section of the faculty page (faculty spaces 5, E1). Changing a student to Sous-admin asks for at least one faculty in the same dialog, so nobody lands on the empty "Aucune faculté" workspace (E3).
- "Dernière faculté" (`User.lastFacultyId`) shows in the header: the faculty the student uses.
- Activity numbers are per faculty (answers, sessions) with an all-faculties total; the streak stays global.

## 1. List `/admin/users`

- `DataTable`: user (avatar, name, email), role badge, active years (chips, e.g. "3A · Alger", "Rés. · Oran"), status (Abonné / Expiré / Jamais abonné), email verified, connected now (students holding their account), last activity, created.
- Search: name or email. Filters: role, **faculty** (active subscription there, or assigned for sub admins), level with an active subscription, status, email verified, created date, "inactif depuis 30 jours".
- Sort: newest, last activity, name.
- Counts in the header: "4 812 utilisateurs · 1 290 abonnés actifs".

## 2. User page `/admin/users/[id]`

```
┌──────────────────────────────────────────────────────────────────┐
│ (AB) Amine Benali   amine@…   ● Étudiant   ✓ email vérifié     ⋮ │
│ Inscrit le 12/09/2026 · dernière activité il y a 2 h             │
├───────────────────────────────┬──────────────────────────────────┤
│ Abonnements   [ + Offrir une année ]│ Activité                     │
│ 3A · Alger  ● active → 12/09/2027 ⋮ │ 1 240 réponses · 68 % réussite│
│   Code TQ-ALG-7K2P-9XWD · 12/09/2026│ 14 sessions · série 5 jours   │
│ 5A · Alger  ○ expirée le 01/11/2026 │                               │
│ Session active                      │ Paiements & codes             │
│ Android – Chrome · depuis 3 déc. 21:40│ Reçu 4 500 DA · 3A · Alger  │
│                     [ Déconnecter ] │ Code TQ-ALG-7K2P-9XWD         │
└───────────────────────────────┴──────────────────────────────────┘
```

- **Subscriptions**: every period (also future renewals), grouped by faculty, with source (code with link to its batch in `/admin/[faculty]/codes`, receipt with link, admin grant with reason, transfer, online payment), start and end; ⋮ Terminer / Transférer.
- **Offrir une année** (`ADMIN_GRANT`): faculty, then level, duration (1 year, 1 month, custom end date), required reason ("Compensation bug du 03/12"); uses `grantYear` so renewals never lose days. Audited with the reason.
- **Terminer / raccourcir** a period: sets `expiresAt` (never deletes the row: it may point to a payment); reason required; audited.
- **Session active** (students; one device at a time, `single-session-spec.md`): `activeSessionLabel` and `activeSessionAt`, or "Aucune session active"; **Déconnecter** clears `activeSessionId` (support: "I lost my phone"; the device is logged out within 60 s, and also used to force a new role after a promotion). Audited.
- **Activity**: answers, success rate, sessions, streak, last activity (read-only, from existing queries).
- **Payments & codes**: the user's receipts and redeemed codes.
- ⋮ menu: **Envoyer un lien de réinitialisation** (existing reset email), **Renvoyer l'email de vérification**, **Changer le rôle**, **Supprimer le compte**.

## 3. Roles

- Étudiant ↔ Sous-admin from the ⋮ menu, with a confirmation that explains the access change. Becoming Sous-admin asks for the faculties at the same time; becoming Étudiant removes the `StaffFaculty` rows (their questions stay theirs). Audited (`UPDATE user` role and faculties before / after).
- **Admin promotion is not in the UI** (decision U5): done by the owner in the database, to avoid a stolen admin session creating admins.
- Guards: an admin can't change their own role or delete themselves; the last admin can't be demoted.
- A role change takes effect at the next 5-minute session re-check (existing JWT rule); the page says so.

## 4. Delete

`ConfirmDialog` with the email typed. It lists what is deleted (sessions, answers, favorites, notes, subscriptions) and what stays (payments and receipts, codes stay used, audit logs, questions they wrote). Uses the schema's cascade / SetNull rules. Audited (`DELETE user` with email and counts, no other personal data).

## Architecture

- Services: `src/server/admin/users.ts` (`listUsersAdmin`, `getUserDetail`, `grantSubscription(actor, userId, facultyYearId, …)`, `endSubscription`, `clearActiveSession`, `setRole(actor, userId, role, facultyIds)`, `deleteUser`, `sendResetLink`); staff assignments reuse `assignStaff` / `unassignStaff` and transfers reuse `transferSubscription` (faculty spaces 5).
- Pure: guards (`canChangeRole`, last-admin rule), user status from subscriptions, in `src/lib/admin/users.ts`, with tests.
- UI: `src/components/admin/users/` (`UserTable`, `UserHeader`, `SubscriptionTimeline` (reuse the student subscription timeline styles), `GrantYearSheet`, `ActiveSessionCard`, `DeleteUserDialog`).
- Rate limit on reset / verification emails (existing buckets).

## Acceptance checks

- [ ] A grant extends an active faculty year from its current expiry and shows on the student's `/<faculty>/subscription` at once; a grant in Oran never changes Alger.
- [ ] A new sub admin always has at least one faculty.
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
| U4 | Active session + "Déconnecter" (§2; replaces the old devices list, see `single-session-spec.md` I3) | tiny | **yes** |
| U5 | Role change Étudiant ↔ Sous-admin, no admin promotion in the UI (§3) | small | **yes** |
| U6 | Delete account (§4) | small | yes |
| U7 | Suspend an account (blocks login, keeps data) | small (migration `suspendedAt`) | optional |
| U8 | "Se connecter en tant que" (impersonation for support) | medium | no (risky; prefer the "Voir comme un étudiant" idea) |
| U9 | Faculty filter + "3A · Oran" chips, grants per faculty year, transfer entry point, sub admin faculties (Faculty scope) | small | **yes** (needed, not optional) |
| U10 | **Shared-account signal**: flag accounts taken over more than N times in 30 days (needs `single-session-spec.md` I2), or that redeemed codes from several faculties on the same day (a reseller sharing one account) | small | optional |
