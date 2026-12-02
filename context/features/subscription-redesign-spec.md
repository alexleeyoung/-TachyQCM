# Subscription Page Redesign Spec

## Overview

Visual redesign of `/subscription` ("Abonnement") and its payment drawer. The content is liked and stays; the goal is a **modern, pretty, lively** page: richer cards, more icons, a full-height payment drawer with a great design and no horizontal scroll, built with shadcn components.

**Mostly a design change.** Sections, data, rules and server code stay as they are, with **one functional change**: the "N° de transaction" field is removed from the receipt form.

Keep the visual language of the dashboard redesign (@context/features/dashboard-redesign-spec.md): tinted surfaces, `rounded-2xl` cards with hairline borders, `shadow-card` / `shadow-card-hover` (light only), `eyebrow` labels, icon chips, `animate-rise-in` (motion-safe), brand red as the accent, question-type colors for secondary accents.

## Do not change

- The sections and their order: header summary, email banner, "J'ai un code", "Mes abonnements", "Acheter une année", "Mes demandes".
- All business rules and server code: `grantYear`, `redeemCode`, `submitPaymentProof`, admin review, rate limits, verified-email gate, Résidanat rules, the "Bientôt" online payment, example payment details hidden in production.
- French texts (wording can be tightened where noted), anchors `#code` and `#year-<slug>`, empty / loading / disabled states.
- The database: the `reference` column stays (nullable, no migration).

## 1. Remove the transaction number

- Remove the "N° de transaction" field from `ReceiptUploadForm`, `reference` from `receiptFormSchema` and from `submitProofAction`'s values; `submitPaymentProof` stops writing it (always `null`).
- The admin card already hides the row when it is empty; the duplicate warning keeps working with the **image hash** only (the reference branch stays harmless for older rows).
- Update the Vitest receipt-form tests accordingly.

## 2. Page design

### Header (hero)

- A hero card with a soft brand-tinted gradient: eyebrow "ABONNEMENT", title "Ton accès TachyQCM", and the summary as **stat chips** with icons: `CalendarCheck` "2 années actives", `Hourglass` "Prochaine expiration · 20 déc. 2026" (amber when < 30 days), `ShieldCheck` "Email confirmé" / `MailWarning` "Email à confirmer".
- Mobile: chips wrap under the title; desktop: chips on the right.

### "J'ai un code"

- Card with a tinted icon chip (`KeyRound`), title, one-line help, and a **segmented code input** using shadcn **InputOTP**: 10 slots grouped `2 – 4 – 4` with separators, uppercase, alphanumeric pattern, paste-friendly (pasting `TQ-7K2P-9XWD` or `tq7k2p9xwd` fills all slots), large mono characters, auto-submit is **not** used (the student presses "Activer").
- "Activer" button full width on mobile, inline on desktop; in-button spinner.
- Success: the card plays a short check animation (motion-safe) and shows "3ème année activée jusqu'au …" inline, plus the toast.
- Disabled state (unverified email): slots dimmed, a `Lock` line "Confirme ton email pour activer un code".

### "Mes abonnements"

Each year becomes a **subscription card** (grid: 1 column mobile, 2 from 768px):

- Left: a **progress ring** (SVG, no new dependency) showing the time left in the current period, with the days left in the center ("142 j"). Colors: emerald active, amber expiring (< 30 days), muted expired.
- Right: year name (+ `Crown` for Résidanat), status badge with icon (`CircleCheck` Actif, `TriangleAlert` Expire bientôt, `CircleX` Expiré), "Jusqu'au 20/12/2026", source chip with icon (`KeyRound` Code, `Receipt` Reçu, `Gift` Offert, `CreditCard` Paiement en ligne).
- **Renewal timeline** when `renewed`: a thin two-segment bar (current period solid, renewal period striped) with "Renouvelé jusqu'au …" under it.
- Résidanat: subtle amber glow border + "Toutes les années incluses".
- Footer link "Renouveler" with `RefreshCw` icon (scrolls to the year card).
- Empty state: shadcn **Empty** with a `CalendarX` illustration icon, "Pas encore d'année active", and two buttons: "J'ai un code" (scroll to `#code`) and "Voir les années".

### "Acheter une année"

Year cards redesigned as **offer cards** (1 / 2 / 3 columns):

- Top band with a soft gradient tinted per year (cycle the question-type palette: blue, purple, orange, green, pink, teal; Résidanat gold) and a big icon chip (`GraduationCap`; Résidanat `Crown`).
- Name, **price large** ("2 500 DA") with "/ an" small and muted.
- A short feature list with `Check` icons: "Tous les examens de l'année", "Corrections et explications", "Statistiques par cours" (Résidanat: "Résidanat + 1ère à 6ème année").
- Status line with icon: `CircleCheck` "Active jusqu'au …" / `Clock` "Reçu en attente" / `Sparkles` "Inclus dans ton Résidanat" / muted "Non activée".
- Button: "Acheter" (primary) or "Renouveler" (outline), `ArrowRight` icon; whole card hover-lift on desktop; the button is the only interactive element (no nested buttons).
- Empty state (no study years, e.g. production): shadcn **Empty** with `Store` icon, "Les abonnements arrivent bientôt".

### "Mes demandes"

- Each receipt as a shadcn **Item** row: icon tile by status (`Hourglass` blue pending, `CircleCheck` green approved, `CircleX` red rejected), year + amount, sent date.
- A tiny 3-step **status track**: Envoyé → En vérification → Approuvé / Refusé, the current step highlighted.
- Rejected: reason in a soft red callout + "Renvoyer un reçu" button opening the drawer for that year.

## 3. Payment drawer

### Container

- **Mobile (< 768px)**: shadcn **Drawer** (vaul) from the bottom, **full height** (`h-[100dvh]`, rounded top corners, drag handle), with iOS safe-area padding at the bottom.
- **Tablet / desktop**: shadcn **Sheet** from the right, **full height**, `sm:max-w-lg`.
- One shared content component for both; the switch uses the existing `useIsMobile`.
- **No horizontal scroll**: the content column is `min-w-0 overflow-x-hidden`; long values (RIP) wrap or are shown in groups of 4 (`0079 9999 0000 …`); no fixed-width labels; the old two-column fields grid is removed (only the date remains).
- Layout: **sticky header** (year icon chip, "Acheter 3ème année", price + "1 an", "prolonge jusqu'au …" for renewals, close button), **scrollable body**, **sticky footer** with the submit button so it's always reachable on phones.

### Content

1. **Choose a method** with a shadcn **RadioGroup** of two big option cards:
   - `Landmark` "Reçu CCP / BaridiMob" — "Paie à la poste ou avec BaridiMob, puis envoie la photo du reçu." (selected by default)
   - `CreditCard` "Paiement en ligne" — "EDAHABIA / CIB", disabled, "Bientôt" badge.
2. **Stepper** (vertical, numbered circles with icons, connecting line):
   1. `Banknote` **Paie le montant exact** — the amount in a big highlighted chip + the "Où payer" block.
   2. `Camera` **Prends le reçu en photo** — tips with icons: whole receipt visible, good light, amount and date readable.
   3. `Send` **Envoie-le ici** — the upload zone.
3. **"Où payer" block** styled like a bank card: gradient surface, `Landmark` icon, holder name, CCP and RIP in mono with grouped digits, a copy button per value (`Copy` → `Check` + toast "Copié"), the "Exemple" badge while `isExample`.
4. **Upload zone** (shadcn **Field** for label / description / error):
   - Big dashed drop zone with `ImageUp` icon, "Prends une photo ou choisis une image", "JPEG, PNG ou WebP · 4 Mo max".
   - Mobile: two buttons, `Camera` "Prendre une photo" (`capture="environment"`) and `Images` "Galerie".
   - Desktop: drag & drop + click.
   - After choosing: preview card with the image, file size **after compression** ("312 Ko"), `RefreshCw` "Changer" and `Trash2` "Retirer".
   - Optional fields stay minimal: "Date du paiement" (optional) and "Remarque" (optional, collapsed behind "Ajouter une remarque").
5. **Trust line** at the bottom: `Lock` "Ta photo reste privée : seule l'équipe TachyQCM la voit." and `Clock` "Vérification sous 24 h".
6. **Submit states** in the sticky button: "Compression…" → "Envoi…" → done.
7. **Success screen inside the drawer** (instead of closing at once): big animated check, "Reçu envoyé !", "On vérifie ton paiement sous 24 h. Tu recevras un email.", buttons "Voir mes demandes" (scrolls to the section) and "Fermer".

## shadcn components to add

`drawer`, `input-otp`, `radio-group`, `empty`, `item`, `field` (all available in the registry). Reuse `sheet`, `card`, `badge`, `button`, `progress`, `separator`, `tooltip`.

## Better ideas (to approve or drop)

1. **Code input with InputOTP**: fewer typos, looks premium, pasting a full code just works.
2. **Progress rings + renewal timeline**: the renewal rule becomes visible at a glance.
3. **Success screen in the drawer**: clear confirmation instead of a drawer that just disappears.
4. **Camera button on mobile**: one tap to photograph the receipt, which is the main use case.
5. **Receipt photo tips**: fewer unreadable receipts → fewer rejections.
6. **"Renvoyer un reçu" opens the drawer pre-filled for that year** after a rejection.
7. **Stat chips in the header** instead of a plain sentence.
8. Later, not now: a downloadable PDF "attestation d'abonnement"; a reminder email 7 days before expiry.

## Accessibility & quality

- Drawer / sheet: focus trapped, `Escape` closes, title and description announced; the RadioGroup is keyboard-navigable; the disabled online option is announced as unavailable.
- InputOTP: one accessible label ("Code d'activation"), errors linked with `aria-describedby`.
- Progress rings have a text equivalent ("142 jours restants").
- Every icon next to text is `aria-hidden`; icon-only buttons have `aria-label`.
- Contrast WCAG AA in light and dark; `motion-safe:` on every animation.
- No horizontal scroll at 320px, 375px, 768px, 1024px, 1440px, in light and dark.

## Out of scope

- Chargily, the admin review page design, new data or rules.

## Done when

- The page and the drawer match this spec at the breakpoints above, in light and dark.
- The drawer is full height (bottom drawer on mobile, right sheet from 768px), with sticky header and footer and **no horizontal scroll**.
- The transaction-number field is gone (form, schema, action, tests) and the upload still works end to end.
- Code redemption works with InputOTP, including pasting a full code with or without dashes.
- `npm run build`, `npm run lint` and `npm test` pass.

## References

- @context/features/subscription-spec.md (the feature, rules and decisions)
- @context/features/dashboard-redesign-spec.md (design language and tokens)
- shadcn: Drawer, InputOTP, RadioGroup, Empty, Item, Field (check the docs with Context7 before building)
