# Admin Panel – Part 3: Modules and courses

Needs Part 2 (admin kit, structure page). Rules: @context/features/admin-roadmap.md.

Modules and courses are what students pick in the QCM builder and see in the sidebar, so this screen must be fast to use and hard to break.

The items below are proposals. **Pick the ones you want** (table at the end) before this part starts.

## 1. "Modules et cours" tab (the core of Part 3)

A two-pane tree editor, one study year at a time (year chips at the top, in the URL `?tab=modules&year=3a`).

```
┌─────────────────────────────┬──────────────────────────────────────────┐
│ 3ème année ▾   + Module     │ Cardiologie                    ✎  ⋮      │
│                             │ 6 cours · 9 examens · 74 questions        │
│ ▸ Cardiologie       6 · 74  │                                          │
│ ▾ Pneumologie       4 · 51  │  Ordre  Cours              Qst   ⋮        │
│ ▸ Pédiatrie         5 · 38  │   ↑↓    Insuffisance card.  21   ⋮        │
│                             │   ↑↓    HTA                 14   ⋮        │
│                             │   ↑↓    Valvulopathies       0   ⋮        │
│                             │  + Ajouter un cours                       │
└─────────────────────────────┴──────────────────────────────────────────┘
```

- Left: the year's modules (order, name, courses count, published questions count). Click → right pane. Below 1024px the panes stack: module list first, then the module page.
- Right: the module's header (name, counts, edit, ⋮) and its courses table (order, name, published / draft questions, exams where it appears).
- **Create**: module (name, unique in the year) and course (name, unique in the module) inline: "+ Ajouter un cours" opens an input row, Enter saves and opens the next empty row (fast typing of a whole course list).
- **Paste a list**: "Coller une liste" accepts one course per line (from a syllabus), shows a preview with duplicates flagged, creates them all.
- **Rename** in place (pencil or double-click), Escape cancels.
- **Reorder** with ↑ / ↓ (modules and courses).
- **Delete** only when empty (module: no course, no exam; course: no question, never chosen in a session). Otherwise `BlockedDelete` with counts and links.

## 2. Fixing course mistakes

The content team will create duplicates ("HTA" and "Hypertension artérielle"). Two tools:

- **Fusionner dans…** (merge): moves everything of course A into course B of the **same module**, in one transaction: questions (`courseId`), session filters (`SessionCourse`, without duplicates), stats (`UserCourseStat`: counts added, latest `lastAnsweredAt` kept), then deletes A. The dialog shows what moves ("21 questions, 4 sessions, 37 statistiques d'étudiants") and needs the course name typed.
- **Déplacer vers un autre module**: only for a course **without questions** (a question's course must stay in its exam's module, business rule 7). With questions, the menu item is disabled with that reason.

## 3. Cache and audit

- Every change calls `updateTag(STRUCTURE_CACHE_TAG)`: sidebar modules, QCM builder and exam catalog update at once.
- Audit rows for `module` and `course` create / update / delete, and one `UPDATE course` row per merge with `{ mergedInto, moved: { questions, sessions, stats } }`.

## Architecture

- Services: `src/server/admin/modules.ts` (`getYearTree`, `createModule`, `renameModule`, `deleteModule`, `moveModule`, `createCourses` (one or many), `renameCourse`, `deleteCourse`, `moveCourse`, `mergeCourses`, `moveCourseToModule`).
- Pure: `parseCourseList(text, existing)` (trim, dedupe accent/case-insensitive with `normalizeSearch`, flag existing names) and `mergeStats(a, b)` in `src/lib/admin/courses.ts`, with Vitest tests.
- UI: `src/components/admin/structure/ModuleTree.tsx`, `ModulePane.tsx`, `CourseRow.tsx`, `PasteCoursesDialog.tsx`, `MergeCourseDialog.tsx`.

## Acceptance checks

- [ ] A new course appears in the student sidebar and QCM builder after the save (cache tag).
- [ ] A merge keeps every question, session and stat (script checks totals before / after) and removes the old course.
- [ ] Deleting a used module or course is refused with the right counts.
- [ ] Moving a course with questions is impossible.
- [ ] 375px: stacked panes, inline inputs usable.
- [ ] Lint, tests, build pass; `script/check-admin-modules.ts` passes on the dev branch.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| M1 | Tree editor: create, rename, reorder, delete when empty (§1) | medium | **yes** |
| M2 | Paste a list of courses (§1) | small | **yes** |
| M3 | Merge two courses (§2) | medium | **yes** |
| M4 | Move an empty course to another module (§2) | small | yes |
| M5 | Module icon / color picker (sidebar uses a cycled palette today) | small | optional |
