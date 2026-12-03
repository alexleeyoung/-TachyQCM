# Admin Panel – Part 6: Clinical cases, images and exam ordering

Needs Part 5. Rules: @context/features/admin-roadmap.md.

Real exams mix standalone questions and clinical cases, and many questions need an image (ECG, X-ray, histology). This part completes the editor so a whole exam can be entered as it was printed.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## 1. Clinical cases

Route: `/admin/exams/[id]/cases/new` and `/admin/cases/[id]`.

```
┌───────────────────────────────────────────────────────────────────┐
│ Cardiologie 2024 · P2 › Cas clinique 2                            │
│ Énoncé du cas                                     [ + Image ]     │
│ ┌───────────────────────────────────────────────────────────────┐ │
│ │ Un homme de 54 ans, tabagique, consulte pour une douleur…     │ │
│ └───────────────────────────────────────────────────────────────┘ │
│ Questions du cas                                   [ + Question ] │
│  1  QCM  Quel examen demandez-vous en premier ?   ● Publié  ↑↓ ⋮  │
│  2  QCS  Le diagnostic le plus probable est…      ● Brouil. ↑↓ ⋮  │
└───────────────────────────────────────────────────────────────────┘
```

- A case has a statement (required), an optional image, and its questions in order.
- "+ Question" opens the Part 5 editor **inside the case**: the case statement is shown above the form (collapsible) and in the student preview, exactly like `ClinicalCaseCard` in the player.
- "Enregistrer et suivante" stays inside the case.
- A case's questions may use different courses of the module (common in real exams).
- Delete a case: only when it has no question; deleting its last question asks "Supprimer aussi le cas ?".
- Publishing: a case is visible to students when at least one of its questions is published; the editor warns when a case mixes drafts and published questions ("Le cas sera servi incomplet").

## 2. Exam ordering

On the exam page outline (Part 4), blocks (a standalone question or a whole case) and the questions inside a case can be reordered:

- ↑ / ↓ buttons and "Déplacer en position…" (number input) for long exams; optional drag and drop (decision C5).
- Positions are rewritten in one transaction (`Question.position` for standalone questions and inside a case, `ClinicalCase.position` for cases) so they stay 1…n without gaps.
- "Sortir du cas" / "Mettre dans un cas…" moves a question between standalone and a case of the same exam.
- Sessions already created keep their own `SessionQuestion.position`: reordering never changes an existing session.

## 3. Images

- Upload on a question or a case: drag & drop, paste from the clipboard (Ctrl + V of a screenshot), or file picker; JPEG / PNG / WebP, compressed in the browser (reuse `compress-image.ts`, max 1600 px, WebP), ≤ 1 MB after compression.
- Storage: a **public** R2 bucket for content images (`R2_CONTENT_BUCKET`, served from `R2_PUBLIC_URL`), separate from the private receipts bucket. Key `questions/<yyyy>/<random>.webp`; the database stores the full URL in `imageUrl`.
- Server checks magic bytes and size (same rules as receipts).
- Preview in the editor with the player's `ImageViewer` (zoom / pan) and "Remplacer / Retirer".
- Removing or replacing an image doesn't delete the old object at once (sessions and audit may show it); a monthly cron deletes objects no question or case points to anymore (decision C6).
- **Alt text** for screen readers: new optional `imageAlt` on `Question` and `ClinicalCase` (migration), e.g. "ECG 12 dérivations" (decision C4).

## Architecture

- Services: `src/server/admin/cases.ts` (`createCase`, `updateCase`, `deleteCase`), `src/server/admin/ordering.ts` (`moveBlock`, `moveInCase`, `setPosition`, `moveQuestionToCase`), `src/server/admin/images.ts` (`uploadContentImage`), `src/lib/r2.ts` gains `putContentImage` / `deleteContentImage`.
- Pure: `src/lib/admin/ordering.ts` (`reorderBlocks`, `renumber`), with Vitest tests (gaps, moves across cases).
- Migration (if C4): `questions.image_alt`, `clinical_cases.image_alt`.
- Cache: any change to published content → `updateTag(STRUCTURE_CACHE_TAG)`.
- Audit: `clinical_case` create / update / delete; question `UPDATE` with position or case changes.

## Acceptance checks

- [ ] A whole exam with cases can be typed and is served to students in the right order, cases whole.
- [ ] Positions stay 1…n after any move (script check).
- [ ] Existing sessions are not changed by a reorder.
- [ ] Images upload from paste / drop / picker, render in the player, are refused when not an image.
- [ ] Lint, tests, build pass; `script/check-admin-cases.ts` passes on the dev branch.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| C1 | Clinical case editor (§1) | medium | **yes** |
| C2 | Exam ordering with ↑ / ↓ and "position…" (§2) | medium | **yes** |
| C3 | Images on questions and cases, public R2 bucket (§3) | medium | **yes** |
| C4 | `imageAlt` field (migration) (§3) | small | yes |
| C5 | Drag and drop ordering (`@dnd-kit`) | small | optional |
| C6 | Monthly cleanup of unused images (§3) | small | optional, later |
