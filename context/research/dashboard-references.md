# Dashboard references

Research for the student dashboard (phases 1–3). Ideas and patterns only: no logos, brand colors, illustrations or text are copied.

## What could be checked (2026-12-02)

| Source | Result |
| --- | --- |
| Quizy (quizy-dz.com) | Could not open (HTTP 403). |
| MedSpace (medspacedz.com) | Opened, but the page is an empty JavaScript shell. No UI visible. |
| AMBOSS (amboss.com/us/qbank) | Could not open (HTTP 404). |
| UWorld (uworld.com) | Marketing homepage only. The student app is behind login. |
| Lecturio (lecturio.com) | Marketing homepage only. Image descriptions mention a subject/system picker and a learning-path card ("526/1310 questions answered"). |
| Screenshots in `context/screenshot/` | Two dashboard screens (overview, study sessions) and two question screens. |

For AMBOSS, UWorld, Anki and Quizlet, the notes below come from general knowledge of these products, not from pages checked this session.

## Patterns worth reusing

1. **Year switcher at the top of the sidebar** (screenshots). The active study year sits in a card above the navigation, so every page is scoped to one year. This fits our per-year subscriptions: the switcher lists only the student's active years.
2. **Short, flat sidebar** (screenshots, Lecturio). About 4–5 entries (Overview, My sessions, Question bank, Progress), with the user card pinned at the bottom. Our version: Dashboard, Mes sessions, Favoris, Statistiques, Abonnement, then the module list for the selected year.
3. **One primary "new session" button, always visible** (screenshots). A filled button top-right of the page header. We have two entry points, so we can show two cards on the dashboard ("Session par QCM", "Session par examen") and keep one compact button in the header.
4. **Custom session builder with filters and a live count** (UWorld, AMBOSS, Lecturio's subject/system picker). Pick subjects, filter by status or type, see how many questions match before starting. Matches our live counter.
5. **Practice vs exam mode** (UWorld "tutor" vs "timed"). Choose at creation: correction after each answer, or timed with corrections at the end. Matches our `PRACTICE` / `EXAM` timing.
6. **Continue where you left off** (Anki, Quizlet, screenshots). Recent sessions as a list: name, date, question count, score or progress (`34/80`), and a resume arrow. Put the in-progress sessions first on the dashboard.
7. **A few stat tiles, not many** (screenshots). Questions answered, average accuracy, and similar, as 3–4 small cards with one number each. Avoid vanity numbers we can't compute yet (study time, streaks).
8. **Weak topics shown as progress bars** (screenshots "Focus areas", AMBOSS/UWorld performance by subject). Course name, module name underneath, percentage, and a bar. Sort weakest first, which matches our "weakest courses" requirement.
9. **Progress as "answered / total"** (Lecturio, Anki). A plain count plus a thin bar is easier to read than a percentage alone.
10. **Mobile** (Anki, Quizlet apps; general practice). Bottom navigation with 4–5 tabs instead of a sidebar, sticky primary action, stat tiles in a 2-column grid, and lists that become full-width cards.

## What to avoid

- Long, motivational header copy and decorative illustrations: they push the useful content below the fold on a 375px screen.
- Charts that need weeks of data (e.g. 12-week accuracy curve) before a new student has anything to see. Start with per-course bars.
- A global search box in the top bar before we have search.
