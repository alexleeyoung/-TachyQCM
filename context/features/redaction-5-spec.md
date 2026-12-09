# Sub admin workspace – Part 5: Team follow-up on the admin side (optional)

Needs: parts 1–2. Rules: @context/features/redaction-roadmap.md.

With several sub admins in one faculty, the owner needs to know who types what, avoid two people typing the same exam, and answer their requests (a missing exam or course). Today the faculty page has an "Équipe" card (add / remove, drafts and published per sub admin). This part turns it into a small follow-up tool.

## 1. Exam assignments (T1, the L5 idea of admin-1)

- An admin assigns exams (or whole modules) of the faculty to a sub admin: "Cardiologie 2024 · P1–P3 → Amine B.".
- Migration: `exam_assignments` (`exam_id`, `user_id`, `assigned_by_id`, `created_at`, `done_at`), unique per exam (one owner at a time).
- Workspace: the exam picker gets a "Mes examens à saisir" tab first (assigned, not done), with progress; an exam assigned to someone else shows "Attribué à Sara K." (still readable, typing allowed or not: decision T2).
- The sub admin marks an exam "Terminé" (sets `done_at`); the admin sees it in the exams list and the coverage grid (a person icon on assigned cells).

## 2. Requests (T3)

From the workspace, "Demander un examen" (exam picker, empty coverage cell) and "Demander un cours" (course picker):

- Migration: `content_requests` (`faculty_id`, `kind` EXAM / COURSE, the fields of the item, `note`, `requested_by_id`, `status` OPEN / DONE / REJECTED, `handled_by_id`, `handled_at`).
- Admin: a "Demandes (n)" card on the faculty home; "Créer" pre-fills the exam form / the course row; done → the requester sees it in their workspace home.

## 3. Team page (T4)

`/admin/[faculty]/team` (or an "Équipe" tab on the faculty page): one row per sub admin of the faculty:

| Sous-admin | Cette semaine | Ce mois | Brouillons | Renvoyées | Publiées | Taux accepté | Signalements ouverts | Dernière activité |
| ---------- | ------------- | ------- | ---------- | --------- | -------- | ------------ | -------------------- | ----------------- |

- "Taux accepté" = published without being sent back / reviewed (from the audit rows).
- Row → the admin question bank filtered on that author; a small 8-week bar chart of questions typed (same SVG components as admin part 14).

## Architecture

- Migrations `…_exam_assignments`, `…_content_requests` (only for what is chosen).
- Services `src/server/admin/team.ts`, actions `src/actions/admin/team.ts` (`structure.manage` for assignments and requests; the sub admin side uses `editor.access` and only creates requests / marks their own assignment done).
- `script/check-redaction-5.ts`.

## Choose what to build

| # | Item | Effort | Recommended |
| - | ---- | ------ | ----------- |
| T1 | Exam / module assignments with progress (§1) | medium | yes with 2+ sub admins per faculty |
| T2 | Typing in an exam assigned to someone else: allowed with a warning, or refused | – | allowed with a warning |
| T3 | Requests for missing exams and courses (§2) | medium | yes |
| T4 | Team page with weekly numbers (§3) | small | yes |
| T5 | Sub admins see only the years they work on as students (A12 revisited: no free access to every year) | small | owner decision |
