# Free trial (3 days) – Roadmap and shared rules

## Goal

A new student who registers and **confirms their email** can try TachyQCM for free for **3 days**, on **one level they pick** (e.g. "3ème année · Alger"). During those 3 days they get **exactly what a paying student of that level gets**:

- every module, course and past exam of that level in that faculty;
- session by QCM and session by exam, practice and exam mode, the player, corrections and explanations;
- favorites, notes, reports, statistics, comments (when comments are open to students), profiles;
- **the same level in every other visible faculty** (visits, cross-faculty roadmap): a 3A Alger trial also opens 3A Oran.

The **first popup** a new student sees (once their email is confirmed) is a **welcome message** with two choices: **"Essayer gratuitement 3 jours"** or **"Payer maintenant"** (owner request, 2026-12-17).

**On every visit** during the trial, a popup tells the student how much time is left and invites them to pay to keep going (owner request, 2026-12-17). After the end, the same popup says the trial is over.

When the 3 days end, the level locks like any expired subscription: sessions, answers, stats and favorites are **kept**, and buying the level (code, receipt, later Chargily) unlocks everything as it was.

Example: Amine registers from `/alger` and confirms his email. A popup says "Bienvenue sur TachyQCM, Amine !" with "Essayer gratuitement 3 jours" and "Payer maintenant". He taps the trial and picks **3ème année**. Each time he opens TachyQCM a popup says "Essai gratuit · il te reste 2 jours et 5 heures" with "Activer mon abonnement". He studies 3A in Alger and Oran until Friday 14:05. After that his sessions show the lock and the popup says "Ton essai est terminé".

## Vocabulary

| Word | Meaning |
|---|---|
| **Essai gratuit** (trial) | A `Subscription` row with `source = TRIAL`, 3 days long, one per account ever. |
| **Éligible** | A student account with a confirmed email that never had any subscription (any source) and never had a trial. |
| **Visite** (for the popup) | One browser tab session: a new tab or a new window is a new visit; moving between pages in the same tab is not. Same idea as the intro splash (`sessionStorage`). |

## Owner decisions

Owner (2026-12-17): add the popup on every visit; **not** wanted: end-of-trial summary, discount after the trial, referral, conversion number in the admin, "offer a new trial". The rest uses the recommended answers below (the owner can change any of them before `start`).

| # | Question | Decision (recommended) |
|---|---|---|
| T1 | How is the trial stored? | **A normal `Subscription` row with a new source `TRIAL`**. Access, visits, session locking and expiry then work with no new access code, because everything already reads running subscriptions. |
| T2 | Who can start one? | Students (`role = USER`) with a confirmed email (Google accounts count as confirmed) who **never had any subscription** and **never had a trial**. Old accounts that never paid are eligible too. |
| T3 | How many? | **One per account, ever**, enforced by the database (partial unique index). The chosen level is final. |
| T4 | Length | **72 hours from the click** (`expiresAt = startsAt + 3 days`, exact time). One constant, set by `FREE_TRIAL_DAYS` (T10). |
| T5 | Which levels? | Any **visible** level of a **visible** faculty (what the subscription page sells). **Résidanat included, identical to a paid Résidanat** (Résidanat + the 6 years of that faculty, Résidanat elsewhere by visit). |
| T6 | Where is it offered? | **Welcome popup (owner request)**: the first popup an eligible student sees, right after the email is confirmed: "Bienvenue sur TachyQCM" + two buttons **"Essayer gratuitement 3 jours"** (opens the level choice inside the popup, then starts the trial) and **"Payer maintenant"** (subscription page, offers). A small "Plus tard" link closes it (free samples stay). Shown **once per visit while the student is eligible** (same rule as T13), so a student who closed it sees it again next time. Also a card on the subscription page and on the "Aucune année active" card while eligible. |
| T7 | Buying during the trial | Unchanged renewal rule (`grantYear`): buying **the same faculty year** starts the paid year **at the trial's end** (no day lost). Another level: its own period starting now. |
| T8 | Home faculty (visitor tag in comments) | The trial counts as the first subscription: its faculty becomes the home faculty. |
| T9 | Admin numbers | Trials are **never** counted as subscribers or revenue (dashboard numbers, faculty cards, users list "Abonné"). The admin only sees them on the users list and the user page (part 3). |
| T10 | On / off switch | Env var `FREE_TRIAL_DAYS` (unset or `0` = feature off: no card, no popup, the action refuses). `.env.example`: `FREE_TRIAL_DAYS=3`. |
| T11 | Abuse (many emails = many trials) | Confirmed email + one trial per account + rate limit **10 trial starts per IP per day** (campus Wi-Fi and mobile carriers share IPs). Admins can end a trial from the user page. |
| T12 | Comments | Unchanged: comments follow `COMMENTS_ACCESS`; a trial student is treated as a paying one. Nothing to build. |
| T13 | Popup frequency | One popup at a time, chosen by the student's state: **welcome** (eligible), **trial running**, **trial ended** (T14), or none (paying, staff, ended more than 7 days ago, feature off). **Once per visit** (see Vocabulary), on the first student page of the visit. Never in the session player (it would interrupt a question: shown on the next non-player page instead), never on the subscription page (already there). |
| T14 | Popup after the end | Shown once per visit for **7 days** after the trial ended ("Ton essai est terminé"), then no more popup (the lock cards and "Aucune année active" card keep the call to pay). Constant `TRIAL_ENDED_POPUP_DAYS = 7`. |
| T15 | Last day | During the last 24 hours the popup and the sidebar badge switch to the warning color and show hours and minutes ("Plus que 5 h 12 min"). |

## Parts

| # | Spec | What | Needs |
|---|---|---|---|
| 1 | `free-trial-1-spec.md` | Data and rules: migration (`TRIAL` source, CHECK, one-per-account index), pure rules (eligibility, time left), `startTrial` through `grantYear`, Server Action, trial excluded from admin numbers and transfers, tests, check script. No screen. | – |
| 2 | `free-trial-2-spec.md` | Student screens: the **welcome popup** (try free / pay now, level choice), the **trial popup on every visit**, the ended popup, the sidebar countdown, trial cards on the subscription page and the "Aucune année active" card. | 1 |
| 3 | `free-trial-3-spec.md` | Admin and docs: "En essai" on the users list (badge + filter), trial on the user page with "Terminer l'essai", audit sentences, overview update. Small. | 2 |

Each part ends with lint, type-check, build, `npm test` and the existing `*:check` scripts passing.

## Shared rules

- **One function still decides access**: `getFacultyAccess` / `getAccessibleFacultyYearIds` (`src/server/access.ts`). A trial is a running subscription, so it gives `direct` access in its faculty and `visit`s elsewhere. Nothing reads `source` to decide access; nobody adds a "trial" branch to the access rules.
- **`grantYear` stays the only place creating subscriptions** (trial included), with its advisory lock.
- **Never trust the client**: the faculty comes from the URL; the faculty year is checked to belong to it and to be on sale (visible faculty, visible year).
- **Nothing is deleted when a trial ends.** It expires like any subscription: sessions locked (computed), data kept.
- **Money is never involved**: a trial has no code, payment or receipt and never appears in revenue.
- **The popup state lives in the browser** (`sessionStorage`), never in the database: no write on page loads.
- **Never seed production.** The demo seed may get one student in trial and one with an ended trial (dev branch only).
