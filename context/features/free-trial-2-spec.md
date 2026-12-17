# Free trial Part 2: Student screens (welcome popup, trial popup, countdown)

Roadmap, decisions T1–T15 and shared rules: @context/features/free-trial-roadmap.md. Data and server: @context/features/free-trial-1-spec.md.

## Overview

The student starts and follows their trial:

1. **Welcome popup** (eligible students): "Bienvenue" + **"Essayer gratuitement 3 jours"** / **"Payer maintenant"** (T6).
2. **Trial popup** on every visit while it runs: time left + "Activer mon abonnement" (T13, T15).
3. **Ended popup** on every visit for 7 days after the end (T14).
4. A **countdown** on the sidebar year card, trial cards on the subscription page and the "Aucune année active" card.

Client and services only, no migration.

## Which popup, when (`src/lib/subscriptions/trial-popup.ts`, pure)

```ts
type TrialPopup = "welcome" | "running" | "ended" | null;
popupFor(state: TrialState): TrialPopup
shouldShowPopup({ popup, pathname, seenKey, seen }): boolean
popupSeenKey(popup, state): string   // "tq_trial_popup:welcome", "tq_trial_popup:running:<subId>", "tq_trial_popup:ended:<subId>"
```

- One popup at a time, from `trialState` (part 1): `eligible` → welcome, `running` → running, `ended` → ended, anything else → none.
- **Once per visit**: the key is stored in `sessionStorage` when the popup is closed in any way (button, ×, Escape, outside click). A new tab or window = a new visit. Moving from welcome to running (trial just started) is a new key, but the running popup is **not** shown in the same visit right after starting (the start screen already says it): starting writes the running key too.
- Never on the player (`/<faculty>/sessions/<id>`), the subscription page (`/<faculty>/subscription`), `/login/confirm`, `/verify-email/*`, staff areas or account settings. Shown on the next allowed page of the same visit instead.
- Never while the "Tu as été déconnecté" dialog (`SessionWatch`) or the faculty travel / intro splash is on screen: the popup waits until they are gone (read the existing splash state; for the intro, start after its close).
- Signing out clears the trial keys (`sessionStorage.removeItem`), so another account on the same tab gets its own popup.

## Data to the client

- `getShellData` gets `trial: TrialView | null` (types in `src/types/trial.ts`), built from `getTrialState` (part 1, one query, already cheap; skipped for staff):
  ```ts
  type TrialView =
    | { kind: "welcome"; offers: TrialOffer[] }            // this faculty's levels on sale
    | { kind: "running"; subscriptionId: string; expiresAt: string; levelLabel: string; facultyName: string; facultySlug: string; levelSlug: string }
    | { kind: "ended"; subscriptionId: string; expiredAt: string; levelLabel: string; facultySlug: string; levelSlug: string };
  ```
  `levelLabel` "3ème année · Alger". Offers only for `welcome` (one more query, only for eligible students). The trial may be in another faculty than the one open: the running popup names its faculty ("ton essai de 3ème année · Alger") and "Activer" goes to that faculty's subscription page.
- The countdown is computed on the client from `expiresAt` (no polling); it re-renders every minute while visible.

## 1. Welcome popup (`TrialWelcomeDialog`)

shadcn `Dialog` centered from 768px, vaul `Drawer` (bottom sheet) below, like the other dialogs. Not dismissable by mistake: × in the corner and a "Plus tard" text link (both close it for this visit).

Step 1, welcome:
- Logo badge, title **"Bienvenue sur TachyQCM, {prénom} !"** ("Bienvenue sur TachyQCM !" without a name).
- One line: "Les annales de ta faculté, corrigées et expliquées."
- Three short points with icons: "Toutes les annales de ton année, par cours ou par examen" · "Corrections vérifiées et explications" · "Ton année dans toutes les autres facultés".
- Primary button **"Essayer gratuitement 3 jours"** (`Sparkles`), under it "Sans carte, sans engagement".
- Secondary (outline) button **"Payer maintenant"** → `/<faculty>/subscription#years` (closes the popup).
- "Plus tard" link.

Step 2, level choice (same popup, "← Retour"):
- Title "Choisis ton année", sub "Ton essai de 3 jours porte sur une seule année. Ce choix est définitif."
- One radio card per level on sale in **this faculty** (`RadioGroup`, the subscription page's year colors from `year-style.ts`); Résidanat card with "Inclut aussi les 6 années d'Alger".
- Line under the list: "Ton année sera aussi ouverte dans les autres facultés." (only when another visible faculty has the level: keep it generic, no list).
- Button **"Commencer mon essai"** disabled until a level is picked; pending spinner (`Button loading`); refusals shown inline (part 1 messages).
- Success: the popup shows a short success state ("C'est parti ! Ton essai dure jusqu'au vendredi 18 déc. à 14:05.", `pop-in` check) with "Aller à mon tableau de bord" → `/<faculty>/dashboard?year=<level>` (full refresh of the shell so the year card appears; `router.push` + `refresh()`).

Faculty without a level on sale (hidden faculty, "Bientôt"): no welcome popup in that faculty (the student can still start from another faculty's page). Keep the eligible state: the popup shows on the next faculty that sells levels.

## 2. Trial popup (`TrialRunningDialog`)

- Title **"Essai gratuit"** with the level chip "3ème année · Alger".
- Big line **"Il te reste 2 jours et 5 heures"** (`timeLeftText`), under it `trialEndText` ("jusqu'au vendredi 18 déc. à 14:05").
- Thin progress bar of the time used (72 h total), `success` color, **`warning` during the last 24 h** with "Plus que 5 h 12 min" (T15).
- Text: "Pour continuer après ton essai, active ton abonnement. Tes sessions, tes réponses et tes statistiques seront gardées."
- Primary **"Activer mon abonnement"** → `/<trial faculty>/subscription#years` (opens the drawer of the trial's level when `?buy=<facultyYearId>` is supported by `PurchaseProvider`; else the offers section).
- Secondary **"Continuer mon essai"** (closes).

## 3. Ended popup (`TrialEndedDialog`)

- Title **"Ton essai est terminé"**, sub "Ton essai de 3ème année · Alger s'est terminé le vendredi 18 déc. à 14:05."
- "Tes sessions, tes réponses et tes favoris sont gardés : active ton abonnement pour tout retrouver."
- Primary **"Activer mon abonnement"** (same target), secondary "Plus tard".
- Shown once per visit for 7 days after the end (T14), then never.

## 4. Countdown and cards

- **Sidebar year card** (`SidebarYearCard`): the trial's year line reads "Essai gratuit · 2 j 5 h" (pure `trialBadgeText`), warning color during the last 24 h, then "Essai terminé"; a small "Activer" link next to it (like "Renouveler"). Folded to icons: the tooltip carries the same text. On a **visit** year opened by the trial: "via essai · 3A Alger".
- **Top bar** (from 640px): a small chip "Essai · 2 j 5 h" next to the year chip, opening the trial popup on click (the popup can be reopened at any time). Phones: the same line in the user menu.
- **Subscription page**: eligible → a highlighted card above the offers: "Essaie gratuitement pendant 3 jours" + "Choisir mon année" (opens the welcome popup at step 2); running → the trial appears in "Mes abonnements" with source "Essai gratuit", its countdown, and its level's offer keeps "Acheter" with the note "Ton abonnement commencera à la fin de ton essai : tu ne perds aucun jour" (T7); ended → row "Essai terminé".
- **"Aucune année active" card** (`NoActiveYearCard`): eligible → "Essayer gratuitement 3 jours" button (opens the popup at step 2) above the existing offers / code links; ended → "Ton essai de 3ème année · Alger est terminé" + "Activer mon abonnement".
- **Locked session after the trial**: the existing lock screen and "Renouveler" buttons say **"Activer"** when the only period of that year was a trial (`LockedSession`, history card): "Cette session vient de ton essai gratuit. Active ton abonnement pour la reprendre."

## Files

- `src/components/trial/`: `TrialPopupHost` (mounted in the student layout inside the shell provider: picks the popup, waits for splashes, handles `sessionStorage`), `TrialWelcomeDialog`, `TrialLevelStep`, `TrialRunningDialog`, `TrialEndedDialog`, `TrialChip`, `TrialCountdown` (minute tick, visible-only), `TrialOfferCard`.
- A tiny `useTrialPopup()` context so the chip, the subscription card and `NoActiveYearCard` can reopen the popup (at a given step).
- Pure: `src/lib/subscriptions/trial-popup.ts` (above), `trialBadgeText` in `trial.ts`.

## Accessibility and motion

- Dialog title and description wired (`aria-labelledby` / `aria-describedby`), focus on the primary button, Escape closes, focus back to where it was.
- The countdown is not a live region (it would talk every minute); the time is read once when the popup opens.
- `motion-safe:` on the entrance and the success check.

## Tests

- `tests/subscription/trial-popup.test.ts`: `popupFor` for each state; `shouldShowPopup` (seen key, player path, subscription page, staff area, verify pages, new visit); keys per subscription; running key written on start; `trialBadgeText` (3 days, last day, ended).
- Action test from part 1 unchanged.

## Browser check (keep it short)

Dev branch, a temporary verified student:
- 375px: welcome popup on the dashboard → "Essayer" → pick 3A → success → dashboard with "Essai · 2 j 23 h" in the year card; open a second tab → trial popup; same tab other pages → no popup; open the player in a fresh tab → no popup, next page → popup.
- Desktop: move the trial's `expiresAt` to the last 24 h → warning color; to the past → ended popup, locked session says "Activer"; "Payer maintenant" lands on the offers.
- Temporary student and its sessions deleted afterwards.

## Out of scope

Admin views (part 3), emails.
