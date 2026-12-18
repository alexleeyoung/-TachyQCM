# TachyQCM - Project Overview

> Exam-based QCM practice platform for Algerian medical students

---

## 📋 Table of Contents

- [Problem Statement](#-problem-statement)
- [Target Users](#-target-users)
- [Roles & Permissions](#-roles--permissions)
- [Features](#-features)
- [Data Architecture](#-data-architecture)
- [Business Rules](#-business-rules)
- [Tech Stack](#-tech-stack)
- [Monetization](#-monetization)
- [UI/UX Guidelines](#-uiux-guidelines)
- [Project Structure](#-suggested-project-structure)
- [Next Steps](#-next-steps)

---

## 🎯 Problem Statement

Algerian medical students revise from past faculty exams, but those questions are scattered:

| Resource             | Common Location                          |
| -------------------- | ---------------------------------------- |
| Past exams (P1 … P6) | Blurry photos, PDFs in Facebook groups   |
| Corrections          | Unofficial, often contradictory          |
| Explanations         | Senior students' notes, rarely shared    |
| Clinical cases       | Mixed into exam PDFs, hard to search     |
| Personal progress    | Nowhere. Students don't know weak points |

**The Result:** Hours lost searching, wrong corrections memorized, no idea which courses need more work.

**The Solution:** TachyQCM gives each student a clean, searchable bank of past exam questions, organized by **year → module → course → exam**, with verified corrections, explanations, and personal practice sessions that track progress.

Each faculty of medicine teaches and examines its own way, so every faculty gets **its own space** (`/alger`, `/oran`, …): its own levels, prices, modules, courses and exams. A student picks their faculty on the home page (`/`) and works in that space; a faculty that isn't open yet shows "Bientôt" with "Me prévenir".

---

## 👥 Target Users

| User Type                    | Primary Needs                                                    |
| ---------------------------- | ---------------------------------------------------------------- |
| **Externe (1st–6th year)**   | Practice the past exams of their own year, by course or by exam  |
| **Résidanat candidate**      | Cross-year revision of the whole curriculum                      |
| **Content team (sub admin)** | Fast question entry, bulk import, edit their own questions, in their assigned faculties |
| **Owner (admin)**            | Sell access, generate codes, moderate content, watch the numbers |

---

## 🔐 Roles & Permissions

One `role` column on `User`, not separate `isAdmin` / `isSubAdmin` booleans: two booleans allow invalid states (both `true`).

| Action                                                  | Admin |       Sub admin       | User |
| ------------------------------------------------------- | :---: | :-------------------: | :--: |
| Faculties worked on                                     |  All  | Assigned faculties only | –  |
| Read published questions (subscribed years)             |  ✅   | ✅ (assigned faculties) |  ✅  |
| Create / edit / delete own study sessions               |  ✅   |          ✅           |  ✅  |
| Favorites, private notes, report a question             |  ✅   |          ✅           |  ✅  |
| Create questions (live for students at once)            |  ✅   |          ✅           |  ❌  |
| Edit / delete questions                                 |  All  |       Own only        |  ❌  |
| Create exams, add a missing course to a module          |  ✅   | ✅ (assigned faculties) |  ❌  |
| Edit / delete exams (delete only when empty)            |  All  | The ones they created |  ❌  |
| Set "Échantillon gratuit" on an exam                    |  ✅   |          ❌           |  ❌  |
| Manage faculties, levels, modules; rename / merge / delete courses | ✅ | ❌      |  ❌  |
| Assign sub admins to faculties, transfer subscriptions  |  ✅   |          ❌           |  ❌  |
| Add / delete users, promote to sub admin                |  ✅   |          ❌           |  ❌  |
| Generate approval codes                                 |  ✅   |          ❌           |  ❌  |
| Handle question reports                                 |  ✅   |  Own questions only   |  ❌  |
| View audit logs                                         |  ✅   |          ❌           |  ❌  |

> Permissions are fixed per role, so they live in code (`src/lib/permissions.ts`), **not** in a permissions table. Add a table only if permissions ever need to change from the admin panel.
>
> **Faculty scope (F4):** a sub admin works only on the faculties of their `StaffFaculty` rows (assigned by an admin on the faculty page, "Équipe"). `getStaffFacultyIds` / `requireFacultyAccess` (`src/server/auth.ts`) check it on every page, and every staff service that takes a `facultyId` checks it again (`assertStaffFaculty`), so removing an assignment takes effect on the next request. Their questions stay theirs (`createdById`).

---

## ✨ Features

### A. Faculty spaces and subscriptions per faculty year

- Each **faculty** (Alger, Oran, …) has its own space: the admin opens the levels it covers (1st–6th year, **Résidanat**) as **faculty years**, each with its own price and an optional launch price with an end date. A faculty with no open level shows "Bientôt" on the picker.
- Access is sold **per faculty year** ("3A · Alger"), and it also opens the **same level in every other visible faculty** (a "visit": 3A Alger opens 3A Oran, never Oran's other levels). Visits are computed from the subscriptions, never stored; sessions stay per faculty (to play Oran's questions the student goes to Oran). The home faculty is the faculty of the first subscription; elsewhere the student is a "visiteur" (roadmap: `context/features/cross-faculty-roadmap.md`). A student can hold subscriptions in several faculties and switches between them in the top bar.
- Each activation lasts **1 year from the activation date**.
- Four ways to get access:
  - **Approval code**: generated by the admin for **one faculty year** (`TQ-ALG-XXXX-XXXX`, the middle part is the faculty code). A 3A Oran code only unlocks 3A in Oran.
  - **Online payment**: EDAHABIA / CIB through Chargily Pay.
  - **Payment receipt**: the student pays at Algérie Poste or with BaridiMob, uploads a photo of the receipt, and an admin approves or rejects it (`PaymentProof`, source `RECEIPT`).
  - **Essai gratuit** (free trial, source `TRIAL`): **3 days** (`FREE_TRIAL_DAYS`), **one per account ever**, confirmed email, no paid period before; the student picks **one level, 1st to 6th year only (never Résidanat)**, among the levels on sale in the faculty. Same access as a paying student, visits included. A welcome popup offers it; while it runs a popup on each visit and a countdown (year card, top bar, subscription page) show the time left; once over, an "essai terminé" popup for 7 days. Admins see "En essai" / "Essai terminé" in the users list and can end a trial ("Terminer l'essai"); trials are never counted as subscribers or revenue. Specs: `context/features/free-trial-roadmap.md`, `free-trial-1/2/3-spec.md`.
- **Renewing never loses days**: a new period for a faculty year that is still active starts at its current expiry (see Business Rules).
- **Success popup and notification**: every new paid period (code, approved receipt, online payment, admin gift, transfer) gives the student one bell notification and a success popup ("Paiement confirmé !", level, dates, "Commencer à réviser"), shown once on the first device that opens the app (`popup_seen_at`); a rejected receipt gives a notification with the reason. These account notifications can't be turned off; the bell shows to every student.
- **Résidanat** has its own modules and courses **and** unlocks all years (1st–6th) **of the same faculty**, because Résidanat revision covers the whole curriculum.
- **Transfer (I5)**: a student who changes university can have their subscription moved by an admin to the same level in another faculty; the days left are kept and the old row stays in the history.
- When a year expires, the student's sessions for that year are **locked, not deleted**. Renewing unlocks them as they were.

### B. Study sessions (the core feature)

From the dashboard the student sees two entry points.

#### Session by QCM

1. Type a **session name** (the only free-text input, optional: left empty, a name is generated from the modules, courses and filters).
2. Pick one of their **active years**.
3. Pick **one or more modules**, then **one or more courses** of those modules (none selected at first; the chosen ones show in a "Ma sélection" tray).
4. Optional filters, all chosen from predefined options (nothing chosen = no restriction, several = OR):
   - **Questions**: Toutes, Jamais vues, Mes erreurs (latest answer wrong), Favoris
   - **Exam year range**: from (≥) … to (≤)
   - **Question type**: QCM, QCS, QROC, Cas clinique
   - **Exam type** (`Exam.kind`): Externat, Résidanat, shown only when the faculty year has both (never by wilaya: each faculty has its own space)
5. A **live counter** shows how many questions match ("142 questions"). The **Create** button is disabled when the count is 0.
6. A slider chooses **how many** to keep: all of them by default (at most **350**: above that, 350 are drawn at random), or a random subset (clinical cases stay whole).
7. Create → the session opens with those questions (spec: `context/features/session-by-qcm-spec.md`).

#### Session by exam

1. Type a session name (optional: left empty, a name is generated from the exams) and pick an active year.
2. Pick one or more **modules** of that year to filter the catalog (only modules of that year are shown; none = all).
3. See **every exam** of those modules as cards: both exam types, all years, all periods (P1 … P6, rattrapage, synthèse).
4. Pick up to **6 exams**, possibly from different modules → the session contains those exams' questions, exams in the **order the student chose**, each in its original order (clinical cases whole). No shuffle.
5. Specs: `context/features/examen-session-1-spec.md` … `-4-spec.md`.

#### Session options (suggested additions)

- **Practice mode**: correction and explanation shown after each answer.
- **Exam mode**: timer, no correction until the end, then a score sheet, like the real exam.
- **Shuffle questions** toggle (by-QCM sessions only; by-exam sessions keep the exam order).
- **Flag for review** on any question.
- **Resume** exactly where the student stopped.
- **Retry wrong answers**: one click creates a new session from the questions answered wrong.

### C. Question bank

- Question types: **QCM** (several correct options), **QCS** (one correct option), **QROC** (short open answer).
- **Clinical cases**: one shared statement (and optional image) followed by several questions. A clinical case is always served as a whole block, in order.
- Each question has options A–E, a verified correction, an optional **explanation**, and an optional **image** (ECG, X-ray, histology…).
- **Direct publish** (spec: `context/features/direct-publish-spec.md`): a saved or imported question is live for students at once, typed by an admin or a sub admin. No draft, no review queue. A wrong question is hidden with "Supprimer" and brought back with "Restaurer" (Corbeille; a case question returns with its clinical case). An exam shows in the catalog from its first question: to publish a whole exam in one go, use Import.
- Questions are **soft-deleted**, so sessions that already contain them keep working.

### D. Student features

- ⭐ Favorite questions
- 📝 Private notes on any question
- 🚩 Report a question (wrong answer, typo, outdated, missing image)
- 💬 Comments under each question, shown once it is corrected (never before: no spoilers), most "up" votes first (count + circled arrow at the right of the comment header, filled once voted); staff and beta students for now (`COMMENTS_ACCESS`, roadmap: `context/features/comments-roadmap.md`)
- ↩️ Replies (one level: a reply to a reply attaches to the same comment, "@Nom"), "Équipe TachyQCM" / "Auteur de la question" badges, one comment pinned by the team per question (shown first), grey "Avant la modification de la correction (date)" tag on comments older than the latest correction change; a deleted comment with replies stays as "Commentaire supprimé"
- 🛡️ Comment moderation: students "Signaler" a comment (one alert each, 20 per day); 5 alerts (or 1 from staff) hide it until a moderator decides; inbox `/admin/<faculty>/comments` and `/redaction/<faculty>/comments` (sub admins: comments on their own questions) with Garder / Masquer / Supprimer; admins ban a student from commenting (7 j / 30 j / définitif); the same text 3 times in an hour is refused (no bad-word filter: owner decision)
- 🔔 Notifications (in-app, no email): every up and every reply on a student's comment, team replies, "… a aussi répondu" in a thread they replied in, pin and removal by the team; unread ones on the same comment merge into one line ("Amine B. et 4 autres…"); bell in the top bar (count from the shell data, refreshed by the session status tick), each kind can be turned off at `/settings/notifications`; opening one goes to the read-only discussion page `/<faculty>/questions/[id]/discussion` (only once the student was corrected on the question)
- 🏅 "Mes commentaires" (`/<faculty>/comments`) and reputation tags from the ups received in the faculty: Contributeur (10), Contributeur confirmé (50), Référence (200)
- 🪪 Name and picture on every comment, reply and notification (uploaded photo > Google photo > initials; display name > account name > "Étudiant TachyQCM"); clicking opens a profile card (popover, bottom sheet on phones) with "Voir le profil" → `/<faculty>/profil/[handle]`: numbers and comments in that faculty only, never the text of a comment on a question the visitor wasn't corrected on, logged-in users of the faculty only, `noindex`, "Signaler le profil"; `/settings/profile`: photo (256px WebP in the public R2 bucket), display name (once every 30 days, no "TachyQCM" / "Admin" / "Équipe"), bio ≤ 160, "Afficher mon nom complet"; staff "Retirer la photo" / "Réinitialiser le nom" / "Effacer la bio" (audited), profile reports in the comments inbox "Profils" tab
- 👀 For the content team: the question editor and the reports inbox show the question's top 5 comments read-only ("Commentaires (n)", pinned first, links to the moderation inbox)
- 📊 Statistics: success rate per course and per module, weakest courses first
- 🕐 Recent sessions on the dashboard
- 🌙 Dark mode
- 🗑️ Delete my account (`/settings/account`, students only): confirmed with the password (Google-only accounts type "SUPPRIMER"), same deletion rules as the admin delete (payments and receipts kept), audit row "a supprimé son compte", signed out to `/login?reason=account-deleted`; no email; staff ask an admin

### E. Admin panel

- **Faculties** (`/admin`, `/admin/faculties`): one card per faculty; create, edit, hide, delete faculties; global levels; the faculty page lists its years, interested people and its **team** of sub admins (add by email, remove).
- **Structure** (`/admin/<faculty>/structure`): the faculty's years (price, launch price, visibility), modules and courses.
- **Exams & questions** (`/admin/<faculty>/exams`, `/redaction/<faculty>/exams`): create an exam (module + type + year + period), then add its questions and clinical cases. Sub admins do the same in their assigned faculties.
- **Transfer a subscription** (global block of `/admin`): move a student's subscription to the same level in another faculty, days kept.
- **Bulk import (suggested, high value)**: upload a CSV/Excel file of an exam's questions instead of typing them one by one. The import is validated row by row, and the preview shows errors before saving.
- **Duplicate detection (suggested)**: warn when a new question statement is very similar to an existing one (Postgres `pg_trgm`).
- **Approval codes**: generate codes in **batches** (e.g. "200 codes, 3rd year, batch 'Rentrée 2026'"), export as CSV for printing, see which codes are used.
- **Users**: search, promote to sub admin, delete, view subscriptions, grant a year manually (support/compensation), see the active session.
- **Reports inbox**: open reports grouped by question; mark fixed or rejected.
- **Audit log**: who created, edited, published or deleted what, with before/after values.
- **Dashboard numbers**: active subscriptions per year, revenue, codes used, open reports.

### F. Security & anti-sharing

- **One device at a time** (students only): an account is used on one device at a time, whichever device it is. A login while the account is in use elsewhere asks "Continuer ici" / "Annuler"; continuing logs the other device out (within 60 s, or at once when it writes). Staff can be logged in on any number of devices.
- **Email confirmed before studying** (students with email + password): registering sends a link (Resend, 24 h); until it is clicked the student only sees "Vérifie ta boîte mail" (`/verify-email/pending`: resend, change the address, log out; moves on by itself once the link is clicked, even on another device). The JWT carries `verified` (read at sign-in, refreshed after the click), so the proxy blocks student and account pages without a database read. Google accounts and staff are never blocked.
- **Answers are never sent before answering**: the API serves questions without `isCorrect` / `explanation`. The server grades the answer, then returns the correction.
- **Approval codes are race-condition safe**: two people typing the same code at the same instant → only one succeeds.
- **Never store card data**: payments go through Chargily Pay. We only store the checkout ID and status.

### G. AI features (later phase, optional)

- 🤖 **AI-drafted explanations for admins only**: the AI writes a draft explanation, and a human must review and publish it.
- AI text is **never** shown to students unreviewed: wrong medical explanations are worse than no explanation.

---

## 🗄️ Data Architecture

### Entity Relationship Diagram

The full diagram is split into five parts so the relationships stay readable.

#### 0. Faculties and staff

```mermaid
erDiagram
    FACULTY ||--o{ FACULTY_YEAR : opens
    STUDY_YEAR ||--o{ FACULTY_YEAR : "level of"
    FACULTY ||--o{ STAFF_FACULTY : "worked on by"
    USER ||--o{ STAFF_FACULTY : "sub admin of"
    FACULTY ||--o{ FACULTY_VISIT : ""
    FACULTY ||--o{ FACULTY_INTEREST : "Me prévenir"
    FACULTY |o--o{ USER : "last faculty of"

    FACULTY {
        string id PK
        string slug UK "alger"
        string name UK
        string code UK "ALG"
        string color
        string emblemKey
        boolean isActive
    }
    STUDY_YEAR {
        string id PK
        string slug UK "3a"
        string name UK
        boolean unlocksAllYears "Résidanat"
    }
    FACULTY_YEAR {
        string id PK
        string facultyId FK
        string studyYearId FK
        int priceDzd
        int promoPriceDzd
        datetime promoEndsAt
        boolean isActive
    }
    STAFF_FACULTY {
        string userId PK
        string facultyId PK
    }
```

#### 1. Users, access & payments

```mermaid
erDiagram
    USER ||--o{ ACCOUNT : "OAuth"
    USER ||--o{ SUBSCRIPTION : has
    FACULTY_YEAR ||--o{ SUBSCRIPTION : unlocks
    FACULTY_YEAR ||--o{ APPROVAL_CODE : "valid for"
    USER ||--o{ APPROVAL_CODE : "creates / redeems"
    APPROVAL_CODE |o--o| SUBSCRIPTION : activates
    USER ||--o{ PAYMENT : pays
    PAYMENT |o--o| SUBSCRIPTION : activates
    USER ||--o{ PAYMENT_PROOF : "uploads receipt"
    FACULTY_YEAR ||--o{ PAYMENT_PROOF : "paid for"
    PAYMENT_PROOF |o--o| SUBSCRIPTION : activates

    USER {
        string id PK
        string email UK
        string passwordHash
        enum role "ADMIN, SUB_ADMIN, USER"
        string activeSessionId "one device at a time"
        string lastFacultyId FK
    }
    SUBSCRIPTION {
        string id PK
        string userId FK
        string facultyYearId FK
        enum source "CODE, PAYMENT, RECEIPT, ADMIN_GRANT"
        string grantedById FK
        datetime startsAt
        datetime expiresAt
    }
    APPROVAL_CODE {
        string id PK
        string code UK "TQ-ALG-XXXX-XXXX"
        string facultyYearId FK
        string batchLabel
        datetime usedAt
        datetime validUntil
    }
    PAYMENT {
        string id PK
        string checkoutId UK
        int amountDzd
        enum status
    }
```

#### 2. Content

```mermaid
erDiagram
    FACULTY_YEAR ||--o{ MODULE : has
    MODULE ||--o{ COURSE : has
    MODULE ||--o{ EXAM : has
    EXAM ||--o{ CLINICAL_CASE : contains
    EXAM ||--o{ QUESTION : contains
    COURSE ||--o{ QUESTION : "is about"
    CLINICAL_CASE |o--o{ QUESTION : groups
    QUESTION ||--o{ OPTION : has

    EXAM {
        string id PK
        string moduleId FK
        enum kind "EXTERNAT, RESIDANAT"
        int examYear
        enum period "P1..P6, RATTRAPAGE, SYNTHESE"
        boolean isFreeSample
        datetime publishedAt "first publish (Nouveau)"
    }
    QUESTION {
        string id PK
        string examId FK
        string courseId FK
        string clinicalCaseId FK "nullable"
        enum questionType "QCM, QCS, QROC"
        enum status "always PUBLISHED (dropped in direct publish step 2)"
        datetime deletedAt
    }
    OPTION {
        string id PK
        string questionId FK
        string label "A..E"
        boolean isCorrect
    }
```

#### 3. Study sessions

```mermaid
erDiagram
    USER ||--o{ STUDY_SESSION : owns
    FACULTY_YEAR ||--o{ STUDY_SESSION : "scoped to"
    STUDY_SESSION ||--o{ SESSION_COURSE : "BY_QCM filter"
    STUDY_SESSION ||--o{ SESSION_EXAM : "BY_EXAM filter"
    STUDY_SESSION ||--o{ SESSION_QUESTION : "snapshot + answers"
    COURSE ||--o{ SESSION_COURSE : chosen
    EXAM ||--o{ SESSION_EXAM : chosen
    QUESTION ||--o{ SESSION_QUESTION : included

    STUDY_SESSION {
        string id PK
        string userId FK
        string facultyYearId FK
        string name
        enum mode "BY_QCM, BY_EXAM"
        enum timing "PRACTICE, EXAM"
        int examYearFrom
        int examYearTo
        enum typeFilters "array"
        enum kindFilters "array"
        int lastPosition
    }
    SESSION_QUESTION {
        string sessionId PK
        string questionId PK
        int position
        string selectedOptions "array"
        boolean isCorrect
        boolean isFlagged
    }
```

#### 4. Student features & admin tracking

```mermaid
erDiagram
    USER ||--o{ FAVORITE : saves
    USER ||--o{ QUESTION_NOTE : writes
    USER ||--o{ QUESTION_REPORT : reports
    USER ||--o{ USER_COURSE_STAT : has
    USER ||--o{ AUDIT_LOG : performs
    QUESTION ||--o{ FAVORITE : ""
    QUESTION ||--o{ QUESTION_NOTE : ""
    QUESTION ||--o{ QUESTION_REPORT : ""
    COURSE ||--o{ USER_COURSE_STAT : ""
```

### Deletion rules (summary)

| When this is deleted                    | These are **deleted** (Cascade)                                                                          | These **survive** (SetNull / Restrict)                                                      |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **User**                                | accounts, subscriptions, study sessions (+ filters + answers), favorites, notes, reports, comments, votes and comment alerts, notifications, profile reports (sent and received), stats | questions they wrote, codes they created/used, audit logs, **payments** and **payment receipts** (financial records) |
| **Study session**                       | its course/exam filters, its session questions and answers                                               | –                                                                                           |
| **Question**                            | soft delete only (`deletedAt`), so nothing is removed                                                    | sessions that contain it keep working                                                       |
| **Exam / course / module / faculty year / study year** | –                                                                                         | **Restrict**: cannot be deleted while content or subscriptions point to it                  |
| **Faculty**                             | its visits, interests and staff assignments (only an empty faculty can be deleted)                      | `User.lastFacultyId` set to null                                                            |

### Prisma Schema

> Written for **Prisma 7**: generator `prisma-client` with a required `output`, no `url` in the datasource block (connections live in `prisma.config.ts`), and the Neon driver adapter at runtime.
>
> This is a copy of `prisma/schema.prisma` as of faculty spaces part 5 (2026-12-04): that file is the source of truth. Columns are snake_case in the database (`@map`), so raw SQL uses `user_id`, `faculty_year_id`, … while Prisma code keeps camelCase.

```prisma
// Prisma 7: the connection URL lives in prisma.config.ts (CLI) and
// src/lib/prisma.ts (runtime, Neon driver adapter).

generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

// ============================================
// ENUMS
// ============================================
enum Role {
  ADMIN
  SUB_ADMIN
  USER
}

enum SubscriptionSource {
  CODE
  PAYMENT // Chargily
  RECEIPT // approved payment receipt (Algérie Poste / BaridiMob)
  ADMIN_GRANT
  TRIAL // free trial: 3 days, one per account ever (partial unique index subscriptions_one_trial)
}

enum PaymentProofStatus {
  PENDING
  APPROVED
  REJECTED
}

enum PaymentStatus {
  PENDING
  PAID
  FAILED
  CANCELED
}

// Kind of exam: the city is the exam's faculty; the session filter works on kinds
enum SourceKind {
  EXTERNAT
  RESIDANAT
}

enum ExamPeriod {
  P1
  P2
  P3
  P4
  P5
  P6
  RATTRAPAGE
  SYNTHESE
}

enum QuestionType {
  QCM // several correct options
  QCS // exactly one correct option
  QROC // short open answer
}

// What the student picks in the "type" filter.
// CAS_CLINIQUE = questions that belong to a clinical case.
enum TypeFilter {
  QCM
  QCS
  QROC
  CAS_CLINIQUE
}

enum QuestionStatus {
  DRAFT
  PUBLISHED
}

enum SessionMode {
  BY_QCM
  BY_EXAM
}

enum SessionTiming {
  PRACTICE
  EXAM
}

enum ReportReason {
  WRONG_ANSWER
  TYPO
  OUTDATED
  IMAGE_MISSING
  OTHER
}

enum ReportStatus {
  OPEN
  FIXED
  REJECTED
}

// How sure the student was when answering (optional, session player)
enum Confidence {
  SURE
  UNSURE
  GUESS
}

enum AuditAction {
  CREATE
  UPDATE
  DELETE
  PUBLISH
}

// ============================================
// USER & AUTH (Auth.js v5, JWT strategy)
// ============================================
model User {
  id            String    @id @default(cuid())
  name          String?
  email         String    @unique
  emailVerified DateTime? @map("email_verified")
  passwordHash  String?   @map("password_hash") // null for OAuth-only accounts
  image         String?
  role          Role      @default(USER)
  // One device at a time (students only): the session allowed right now. A JWT whose sid
  // differs was replaced by a later login.
  activeSessionId    String?   @map("active_session_id")
  activeSessionAt    DateTime? @map("active_session_at")
  activeSessionLabel String?   @map("active_session_label") // "Android – Chrome", shown on /login/confirm
  lastFacultyId String?   @map("last_faculty_id") // last faculty opened (also in the tq_faculty cookie)
  commentBannedUntil DateTime? @map("comment_banned_until") // can't post comments before this (9999-12-31 = permanent)
  notificationsOff NotificationKind[] @default([]) @map("notifications_off") // kinds turned off (comments part 4)
  // Comments part 6: public profile. handle = URL id ("amine-7k2p9x"), never the id or the email
  handle               String?   @unique
  displayName          String?   @map("display_name") // 2–40 (CHECK); null = account name
  displayNameChangedAt DateTime? @map("display_name_changed_at") // once every 30 days
  bio                  String? // ≤ 160 (CHECK)
  avatarKey            String?   @map("avatar_key") // uploaded photo in the PUBLIC R2 bucket
  showGooglePhoto      Boolean   @default(true) @map("show_google_photo") // false = initials when no upload
  showFullName         Boolean   @default(true) @map("show_full_name") // false = "Amine B."
  createdAt     DateTime  @default(now()) @map("created_at")
  updatedAt     DateTime  @updatedAt @map("updated_at")

  lastFaculty      Faculty?          @relation("LastFaculty", fields: [lastFacultyId], references: [id], onDelete: SetNull)
  staffFaculties   StaffFaculty[]
  facultyVisits    FacultyVisit[]
  facultyInterests FacultyInterest[]

  accounts            Account[]
  passwordResetTokens PasswordResetToken[]
  subscriptions       Subscription[]
  payments            Payment[]
  codesCreated        ApprovalCode[]       @relation("CodeCreatedBy")
  codesUsed           ApprovalCode[]       @relation("CodeUsedBy")
  grantsGiven         Subscription[]       @relation("SubscriptionGrantedBy")
  questionsCreated    Question[]           @relation("QuestionCreatedBy")
  questionsUpdated    Question[]           @relation("QuestionUpdatedBy")
  questionsReviewed   Question[]           @relation("QuestionReviewedBy")
  examsCreated        Exam[]               @relation("ExamCreatedBy")
  studySessions       StudySession[]
  favorites           Favorite[]
  notes               QuestionNote[]
  reports             QuestionReport[]     @relation("ReportAuthor")
  reportsHandled      QuestionReport[]     @relation("ReportHandler")
  courseStats         UserCourseStat[]
  auditLogs           AuditLog[]
  paymentProofs       PaymentProof[]
  proofsReviewed      PaymentProof[]       @relation("ProofReviewedBy")
  comments            QuestionComment[]
  commentVotes        CommentVote[]
  commentsHidden        QuestionComment[] @relation("CommentHiddenBy")
  commentsPinned        QuestionComment[] @relation("CommentPinnedBy")
  commentReports        CommentReport[]   @relation("CommentReportAuthor")
  commentReportsHandled CommentReport[]   @relation("CommentReportHandler")

  @@index([lastFacultyId])
  @@map("users")
}

// Auth.js OAuth accounts (e.g. Google sign-in).
// Auth.js field names (refresh_token, …) are already snake_case.
model Account {
  id                String  @id @default(cuid())
  userId            String  @map("user_id")
  type              String
  provider          String
  providerAccountId String  @map("provider_account_id")
  refresh_token     String? @db.Text
  access_token      String? @db.Text
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String? @db.Text
  session_state     String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
  @@index([userId])
  @@map("accounts")
}

// Auth.js email verification
model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime

  @@unique([identifier, token])
  @@map("verification_tokens")
}

model PasswordResetToken {
  id        String    @id @default(cuid())
  userId    String    @map("user_id")
  tokenHash String    @unique @map("token_hash")
  expiresAt DateTime  @map("expires_at")
  usedAt    DateTime? @map("used_at")
  createdAt DateTime  @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@map("password_reset_tokens")
}

// ============================================
// FACULTIES, STUDY YEARS & ACCESS
// ============================================
model Faculty {
  id        String   @id @default(cuid())
  slug      String   @unique // "alger": URL segment, lowercase a–z and dashes, not a reserved word
  name      String   @unique // "Alger": shown under the logo
  fullName  String   @map("full_name") // "Faculté de médecine d'Alger"
  code      String   @unique // "ALG": 3 uppercase letters, monogram and code prefix
  color     String // palette key, e.g. "red", "teal", "violet"; real colors live in globals.css
  emblemKey String?  @map("emblem_key") // regional emblem image in the PUBLIC R2 bucket; null = monogram
  sortOrder Int      @default(0) @map("sort_order")
  isActive  Boolean  @default(false) @map("is_active") // shown on the faculty picker
  createdAt DateTime @default(now()) @map("created_at")

  years     FacultyYear[]
  staff     StaffFaculty[]
  lastUsers User[]            @relation("LastFaculty")
  visits    FacultyVisit[]
  interests FacultyInterest[]

  @@map("faculties")
}

// Last time a student opened a faculty's dashboard ("Nouveau à Alger" banner)
model FacultyVisit {
  userId     String   @map("user_id")
  facultyId  String   @map("faculty_id")
  lastSeenAt DateTime @default(now()) @map("last_seen_at")

  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  faculty Faculty @relation(fields: [facultyId], references: [id], onDelete: Cascade)

  @@id([userId, facultyId])
  @@index([facultyId])
  @@map("faculty_visits")
}

// Email left on a "Bientôt" faculty, to tell them when it opens
model FacultyInterest {
  id         String    @id @default(cuid())
  facultyId  String    @map("faculty_id")
  email      String // lowercased
  userId     String?   @map("user_id") // set when the person was logged in
  createdAt  DateTime  @default(now()) @map("created_at")
  notifiedAt DateTime? @map("notified_at")

  faculty Faculty @relation(fields: [facultyId], references: [id], onDelete: Cascade)
  user    User?   @relation(fields: [userId], references: [id], onDelete: SetNull)

  @@unique([facultyId, email])
  @@index([facultyId, notifiedAt])
  @@index([userId])
  @@map("faculty_interests")
}

// Level (global): "3ème année", "Résidanat"
model StudyYear {
  id              String  @id @default(cuid())
  name            String  @unique // "1ère année" … "6ème année", "Résidanat"
  slug            String  @unique // "1a" … "6a", "residanat"
  sortOrder       Int     @map("sort_order")
  unlocksAllYears Boolean @default(false) @map("unlocks_all_years") // true for Résidanat (its faculty's years only)

  facultyYears FacultyYear[]

  @@map("study_years")
}

// A level offered in a faculty: what is sold and what content hangs on
model FacultyYear {
  id            String    @id @default(cuid())
  facultyId     String    @map("faculty_id")
  studyYearId   String    @map("study_year_id")
  priceDzd      Int       @map("price_dzd")
  promoPriceDzd Int?      @map("promo_price_dzd") // launch price
  promoEndsAt   DateTime? @map("promo_ends_at") // the launch price applies while now < promoEndsAt
  isActive      Boolean   @default(true) @map("is_active")
  createdAt     DateTime  @default(now()) @map("created_at")

  faculty       Faculty        @relation(fields: [facultyId], references: [id], onDelete: Restrict)
  studyYear     StudyYear      @relation(fields: [studyYearId], references: [id], onDelete: Restrict)
  modules       Module[]
  subscriptions Subscription[]
  approvalCodes ApprovalCode[]
  payments      Payment[]
  paymentProofs PaymentProof[]
  studySessions StudySession[]

  @@unique([facultyId, studyYearId])
  @@index([studyYearId])
  @@map("faculty_years")
}

// Faculties a sub admin may work on. Admins don't need rows.
model StaffFaculty {
  userId    String   @map("user_id")
  facultyId String   @map("faculty_id")
  createdAt DateTime @default(now()) @map("created_at")

  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  faculty Faculty @relation(fields: [facultyId], references: [id], onDelete: Cascade)

  @@id([userId, facultyId])
  @@index([facultyId])
  @@map("staff_faculties")
}

model Subscription {
  id             String             @id @default(cuid())
  userId         String             @map("user_id")
  facultyYearId  String             @map("faculty_year_id")
  source         SubscriptionSource
  approvalCodeId String?            @unique @map("approval_code_id")
  paymentId      String?            @unique @map("payment_id")
  paymentProofId String?            @unique @map("payment_proof_id")
  grantedById    String?            @map("granted_by_id") // admin who granted it (source = ADMIN_GRANT)
  startsAt       DateTime           @default(now()) @map("starts_at")
  expiresAt      DateTime           @map("expires_at") // startsAt + 1 year
  createdAt      DateTime           @default(now()) @map("created_at")

  user         User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  facultyYear  FacultyYear   @relation(fields: [facultyYearId], references: [id], onDelete: Restrict)
  approvalCode ApprovalCode? @relation(fields: [approvalCodeId], references: [id], onDelete: Restrict)
  payment      Payment?      @relation(fields: [paymentId], references: [id], onDelete: Restrict)
  paymentProof PaymentProof? @relation(fields: [paymentProofId], references: [id], onDelete: Restrict)
  grantedBy    User?         @relation("SubscriptionGrantedBy", fields: [grantedById], references: [id], onDelete: SetNull)

  @@index([userId, facultyYearId, expiresAt])
  @@index([facultyYearId])
  @@index([grantedById])
  @@map("subscriptions")
}

// Photo of a payment receipt (Algérie Poste / BaridiMob), reviewed by an admin.
// Kept apart from Payment, which is built around Chargily checkouts.
model PaymentProof {
  id              String             @id @default(cuid())
  userId          String?            @map("user_id") // SetNull: financial records outlive accounts
  facultyYearId   String             @map("faculty_year_id")
  amountDzd       Int                @map("amount_dzd") // price at upload time
  imageKey        String?            @map("image_key") // object key in the PRIVATE R2 bucket; null once purged
  imageSha256     String             @map("image_sha256")
  reference       String? // transaction number typed by the student
  paidOn          DateTime?          @map("paid_on") @db.Date
  note            String?            @db.Text
  status          PaymentProofStatus @default(PENDING)
  rejectionReason String?            @map("rejection_reason") @db.Text
  reviewedById    String?            @map("reviewed_by_id")
  reviewedAt      DateTime?          @map("reviewed_at")
  imagePurgedAt   DateTime?          @map("image_purged_at") // image deleted 90 days after review
  createdAt       DateTime           @default(now()) @map("created_at")

  user         User?         @relation(fields: [userId], references: [id], onDelete: SetNull)
  facultyYear  FacultyYear   @relation(fields: [facultyYearId], references: [id], onDelete: Restrict)
  reviewedBy   User?         @relation("ProofReviewedBy", fields: [reviewedById], references: [id], onDelete: SetNull)
  subscription Subscription?

  @@index([status, createdAt])
  @@index([userId, facultyYearId, status])
  @@index([imageSha256])
  @@index([reference])
  @@index([reviewedById])
  @@index([facultyYearId])
  @@map("payment_proofs")
}

model ApprovalCode {
  id            String    @id @default(cuid())
  code          String    @unique // cryptographically random, e.g. "TQ-ALG-7K2P-9XWD" (old codes: "TQ-7K2P-9XWD")
  batchLabel    String?   @map("batch_label") // e.g. "Rentrée 2026 – 3A"
  facultyYearId String    @map("faculty_year_id")
  createdById   String?   @map("created_by_id")
  usedById      String?   @map("used_by_id")
  usedAt        DateTime? @map("used_at") // source of truth for "used" (see Business Rules)
  validUntil    DateTime  @map("valid_until") // deadline to redeem, NOT the subscription length
  createdAt     DateTime  @default(now()) @map("created_at")

  facultyYear  FacultyYear   @relation(fields: [facultyYearId], references: [id], onDelete: Restrict)
  createdBy    User?         @relation("CodeCreatedBy", fields: [createdById], references: [id], onDelete: SetNull)
  usedBy       User?         @relation("CodeUsedBy", fields: [usedById], references: [id], onDelete: SetNull)
  subscription Subscription?

  @@index([facultyYearId])
  @@index([batchLabel])
  @@index([createdById])
  @@index([usedById])
  @@map("approval_codes")
}

model Payment {
  id            String        @id @default(cuid())
  userId        String?       @map("user_id") // SetNull: financial records outlive accounts
  facultyYearId String        @map("faculty_year_id")
  amountDzd     Int           @map("amount_dzd")
  provider      String        @default("chargily")
  checkoutId    String        @unique @map("checkout_id") // Chargily checkout id, used for webhook idempotency
  status        PaymentStatus @default(PENDING)
  paidAt        DateTime?     @map("paid_at")
  createdAt     DateTime      @default(now()) @map("created_at")
  updatedAt     DateTime      @updatedAt @map("updated_at")

  user         User?         @relation(fields: [userId], references: [id], onDelete: SetNull)
  facultyYear  FacultyYear   @relation(fields: [facultyYearId], references: [id], onDelete: Restrict)
  subscription Subscription?

  @@index([userId])
  @@index([facultyYearId])
  @@map("payments")
}

// ============================================
// CONTENT
// ============================================
model Module {
  id            String @id @default(cuid())
  facultyYearId String @map("faculty_year_id")
  name          String // "Pédiatrie"
  sortOrder     Int    @default(0) @map("sort_order")

  facultyYear FacultyYear @relation(fields: [facultyYearId], references: [id], onDelete: Restrict)
  courses     Course[]
  exams       Exam[]

  @@unique([facultyYearId, name])
  @@map("modules")
}

model Course {
  id        String @id @default(cuid())
  moduleId  String @map("module_id")
  name      String // "Bronchiolite"
  sortOrder Int    @default(0) @map("sort_order")

  module         Module           @relation(fields: [moduleId], references: [id], onDelete: Restrict)
  questions      Question[]
  sessionCourses SessionCourse[]
  userStats      UserCourseStat[]

  @@unique([moduleId, name])
  @@map("courses")
}

model Exam {
  id           String     @id @default(cuid())
  moduleId     String     @map("module_id")
  kind         SourceKind @default(EXTERNAT) // Externat / Résidanat; the city is the module's faculty
  examYear     Int        @map("exam_year") // 2026
  period       ExamPeriod
  isFreeSample Boolean    @default(false) @map("is_free_sample") // visible without subscription
  createdAt    DateTime   @default(now()) @map("created_at")
  publishedAt  DateTime?  @map("published_at") // when its first question was saved ("Nouveau" badges)
  // Who created it (direct publish): sub admins edit and delete their own exams only;
  // null (author unknown) = admins only
  createdById  String?    @map("created_by_id")

  module        Module         @relation(fields: [moduleId], references: [id], onDelete: Restrict)
  createdBy     User?          @relation("ExamCreatedBy", fields: [createdById], references: [id], onDelete: SetNull)
  clinicalCases ClinicalCase[]
  questions     Question[]
  sessionExams  SessionExam[]

  @@unique([moduleId, kind, examYear, period])
  @@index([moduleId, examYear])
  @@index([createdById])
  @@map("exams")
}

model ClinicalCase {
  id        String  @id @default(cuid())
  examId    String  @map("exam_id")
  position  Int
  statement String    @db.Text
  imageUrl  String?   @map("image_url")
  imageAlt  String?   @map("image_alt") // text alternative of the image (player)
  deletedAt DateTime? @map("deleted_at") // soft delete when deleted questions still point to it

  exam      Exam       @relation(fields: [examId], references: [id], onDelete: Restrict)
  questions Question[]

  @@index([examId])
  @@map("clinical_cases")
}

model Question {
  id             String         @id @default(cuid())
  examId         String         @map("exam_id")
  courseId       String         @map("course_id")
  clinicalCaseId String?        @map("clinical_case_id")
  questionType   QuestionType   @map("question_type")
  position       Int // order inside the exam (or inside the clinical case)
  statement      String         @db.Text
  imageUrl       String?        @map("image_url")
  imageAlt       String?        @map("image_alt") // text alternative of the image (player)
  explanation    String?        @db.Text
  answerText     String?        @map("answer_text") @db.Text // model answer for QROC
  status         QuestionStatus @default(PUBLISHED) // always PUBLISHED since direct publish; dropped in its step 2
  createdById    String?        @map("created_by_id")
  updatedById    String?        @map("updated_by_id")
  createdAt      DateTime       @default(now()) @map("created_at")
  updatedAt      DateTime       @updatedAt @map("updated_at")
  deletedAt      DateTime?      @map("deleted_at") // soft delete
  // Review (admin part 7): a draft sent back to its author carries the admin's comment;
  // saving the question again clears it. Who last reviewed it (published or sent back) and when.
  reviewNote     String?        @map("review_note") @db.Text
  reviewedById   String?        @map("reviewed_by_id")
  reviewedAt     DateTime?      @map("reviewed_at")
  // "Prête à relire" (redaction part 2): when the author sent the draft to the review queue.
  // Drafts of admins (or of deleted accounts) count as ready without it; sending back clears it.
  readyForReviewAt DateTime?    @map("ready_for_review_at")
  // Comments part 3: latest change of the correct options of a published question
  correctionChangedAt DateTime? @map("correction_changed_at")

  exam             Exam              @relation(fields: [examId], references: [id], onDelete: Restrict)
  course           Course            @relation(fields: [courseId], references: [id], onDelete: Restrict)
  clinicalCase     ClinicalCase?     @relation(fields: [clinicalCaseId], references: [id], onDelete: Restrict)
  createdBy        User?             @relation("QuestionCreatedBy", fields: [createdById], references: [id], onDelete: SetNull)
  updatedBy        User?             @relation("QuestionUpdatedBy", fields: [updatedById], references: [id], onDelete: SetNull)
  reviewedBy       User?             @relation("QuestionReviewedBy", fields: [reviewedById], references: [id], onDelete: SetNull)
  options          Option[]
  sessionQuestions SessionQuestion[]
  favorites        Favorite[]
  notes            QuestionNote[]
  reports          QuestionReport[]
  comments         QuestionComment[]

  @@index([courseId, questionType, status])
  @@index([examId, position])
  @@index([clinicalCaseId])
  @@index([createdById])
  @@index([updatedById])
  @@index([reviewedById, reviewedAt])
  // Duplicate detection (needs the pg_trgm extension, created in the init migration)
  @@index([statement(ops: raw("gin_trgm_ops"))], map: "questions_statement_trgm_idx", type: Gin)
  @@map("questions")
}

model Option {
  id         String  @id @default(cuid())
  questionId String  @map("question_id")
  label      String // "A" … "E"
  text       String  @db.Text
  isCorrect  Boolean @default(false) @map("is_correct")

  question Question @relation(fields: [questionId], references: [id], onDelete: Cascade)

  @@unique([questionId, label])
  @@map("options")
}

// ============================================
// STUDY SESSIONS
// (not named "Session" to avoid confusion with auth sessions)
// ============================================
model StudySession {
  id               String        @id @default(cuid())
  userId           String        @map("user_id")
  facultyYearId    String        @map("faculty_year_id")
  name             String
  mode             SessionMode
  timing           SessionTiming @default(PRACTICE)
  timeLimitMinutes Int?          @map("time_limit_minutes") // EXAM timing only
  examYearFrom     Int?          @map("exam_year_from")
  examYearTo       Int?          @map("exam_year_to")
  typeFilters      TypeFilter[]  @map("type_filters")
  kindFilters      SourceKind[]  @map("kind_filters") // BY_QCM exam-kind filter (empty = all)
  shuffle          Boolean       @default(false)
  questionsCount   Int           @map("questions_count")
  lastPosition     Int           @default(0) @map("last_position")
  correctCount     Int           @default(0) @map("correct_count")
  startedAt        DateTime?     @map("started_at")
  completedAt      DateTime?     @map("completed_at")
  createdAt        DateTime      @default(now()) @map("created_at")
  updatedAt        DateTime      @updatedAt @map("updated_at")

  user        User              @relation(fields: [userId], references: [id], onDelete: Cascade)
  facultyYear FacultyYear       @relation(fields: [facultyYearId], references: [id], onDelete: Restrict)
  courses     SessionCourse[]
  exams       SessionExam[]
  questions   SessionQuestion[]

  @@index([userId, updatedAt])
  @@index([userId, completedAt]) // dashboard: unfinished / completed sessions
  @@index([facultyYearId])
  @@map("study_sessions")
}

model SessionCourse {
  sessionId String @map("session_id")
  courseId  String @map("course_id")

  session StudySession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  course  Course       @relation(fields: [courseId], references: [id], onDelete: Restrict)

  @@id([sessionId, courseId])
  @@index([courseId])
  @@map("session_courses")
}

model SessionExam {
  sessionId String @map("session_id")
  examId    String @map("exam_id")

  session StudySession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  exam    Exam         @relation(fields: [examId], references: [id], onDelete: Restrict)

  @@id([sessionId, examId])
  @@index([examId])
  @@map("session_exams")
}

model SessionQuestion {
  sessionId         String      @map("session_id")
  questionId        String      @map("question_id")
  position          Int
  selectedOptions   String[]    @map("selected_options") // ["A", "C"]
  answerText        String?     @map("answer_text") // QROC answer
  isCorrect         Boolean?    @map("is_correct") // null until answered
  isFlagged         Boolean     @default(false) @map("is_flagged")
  timeSpentSec      Int?        @map("time_spent_sec")
  answeredAt        DateTime?   @map("answered_at")
  eliminatedOptions String[]    @default([]) @map("eliminated_options") // labels crossed out by the student
  confidence        Confidence?

  session  StudySession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  question Question     @relation(fields: [questionId], references: [id], onDelete: Restrict)

  @@id([sessionId, questionId])
  @@index([sessionId, position])
  @@index([sessionId, answeredAt]) // dashboard: answered counts and streak days
  @@index([questionId])
  @@map("session_questions")
}

// ============================================
// STUDENT FEATURES
// ============================================
model Favorite {
  userId     String   @map("user_id")
  questionId String   @map("question_id")
  createdAt  DateTime @default(now()) @map("created_at")

  user     User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  question Question @relation(fields: [questionId], references: [id], onDelete: Restrict)

  @@id([userId, questionId])
  @@index([questionId])
  @@map("favorites")
}

model QuestionNote {
  userId     String   @map("user_id")
  questionId String   @map("question_id")
  note       String   @db.Text
  updatedAt  DateTime @updatedAt @map("updated_at")

  user     User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  question Question @relation(fields: [questionId], references: [id], onDelete: Restrict)

  @@id([userId, questionId])
  @@index([questionId])
  @@map("question_notes")
}

// Comments under a question, shown to students once they are corrected (comments part 1).
// upCount = number of CommentVote rows, kept in the same transaction as the vote.
model QuestionComment {
  id         String    @id @default(cuid())
  questionId String    @map("question_id")
  userId     String    @map("user_id")
  body       String    @db.Text
  upCount    Int       @default(0) @map("up_count")
  createdAt  DateTime  @default(now()) @map("created_at")
  editedAt   DateTime? @map("edited_at")
  deletedAt  DateTime? @map("deleted_at") // soft delete
  // Moderation (comments part 2): hiddenAt without hiddenById = hidden by the alerts, waiting
  hiddenAt     DateTime? @map("hidden_at")
  hiddenById   String?   @map("hidden_by_id") // moderator who hid or deleted it
  hiddenReason String?   @map("hidden_reason") // CommentReportReason, shown to the author
  reportCount  Int       @default(0) @map("report_count") // open alerts
  // Replies (comments part 3): one level; replyCount = public replies, recomputed in the same transaction
  parentId   String?   @map("parent_id")
  replyCount Int       @default(0) @map("reply_count")
  pinnedAt   DateTime? @map("pinned_at") // one per question (partial unique index)
  pinnedById String?   @map("pinned_by_id")

  question Question          @relation(fields: [questionId], references: [id], onDelete: Restrict)
  user     User              @relation(fields: [userId], references: [id], onDelete: Cascade)
  hiddenBy User?             @relation("CommentHiddenBy", fields: [hiddenById], references: [id], onDelete: SetNull)
  pinnedBy User?             @relation("CommentPinnedBy", fields: [pinnedById], references: [id], onDelete: SetNull)
  parent   QuestionComment?  @relation("CommentReplies", fields: [parentId], references: [id], onDelete: Cascade)
  replies  QuestionComment[] @relation("CommentReplies")
  votes    CommentVote[]
  reports  CommentReport[]

  @@index([questionId, upCount(sort: Desc), createdAt(sort: Desc)])
  @@index([questionId, createdAt(sort: Desc)])
  @@index([parentId, createdAt])
  @@index([userId, createdAt])
  @@index([hiddenById])
  @@index([pinnedById])
  @@map("question_comments")
}

enum CommentReportReason {
  INSULT
  SPAM
  WRONG_INFO
  SPOILER
  OTHER
}

enum CommentReportStatus {
  OPEN
  ACCEPTED // the comment was hidden or deleted
  REJECTED // kept
}

// "Signaler" on a comment: one per student and comment
model CommentReport {
  id          String              @id @default(cuid())
  commentId   String              @map("comment_id")
  userId      String              @map("user_id")
  reason      CommentReportReason
  message     String?             @db.Text
  status      CommentReportStatus @default(OPEN)
  handledById String?             @map("handled_by_id")
  handledAt   DateTime?           @map("handled_at")
  createdAt   DateTime            @default(now()) @map("created_at")

  comment   QuestionComment @relation(fields: [commentId], references: [id], onDelete: Cascade)
  user      User            @relation("CommentReportAuthor", fields: [userId], references: [id], onDelete: Cascade)
  handledBy User?           @relation("CommentReportHandler", fields: [handledById], references: [id], onDelete: SetNull)

  @@unique([commentId, userId])
  @@index([commentId, status])
  @@index([userId, createdAt])
  @@index([handledById])
  @@map("comment_reports")
}

// "▲ Utile": one per student and comment
model CommentVote {
  userId    String   @map("user_id")
  commentId String   @map("comment_id")
  createdAt DateTime @default(now()) @map("created_at")

  user    User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  comment QuestionComment @relation(fields: [commentId], references: [id], onDelete: Cascade)

  @@id([userId, commentId])
  @@index([commentId])
  @@map("comment_votes")
}

enum NotificationKind {
  COMMENT_UPVOTE
  COMMENT_REPLY
  TEAM_REPLY
  THREAD_REPLY // "… a aussi répondu"
  COMMENT_PINNED
  COMMENT_REMOVED
  // Account kinds (payment success): never turned off, not in the settings page
  SUBSCRIPTION_ACTIVATED // code, approved receipt, online payment
  SUBSCRIPTION_GIFTED // admin grant
  SUBSCRIPTION_TRANSFERRED // moved to another faculty by an admin
  RECEIPT_REJECTED
}

enum ProfileReportReason {
  PHOTO
  NAME
  BIO
  OTHER
}

// "Signaler le profil" (comments part 6): lands in the comments inbox of the faculty it was sent
// from ("Profils" tab). One open report per student and profile (partial unique index).
model ProfileReport {
  id            String              @id @default(cuid())
  profileUserId String              @map("profile_user_id")
  userId        String              @map("user_id")
  facultyId     String              @map("faculty_id")
  reason        ProfileReportReason
  message       String?             @db.Text
  status        CommentReportStatus @default(OPEN)
  handledById   String?             @map("handled_by_id")
  handledAt     DateTime?           @map("handled_at")
  createdAt     DateTime            @default(now()) @map("created_at")

  profileUser User    @relation("ProfileReported", fields: [profileUserId], references: [id], onDelete: Cascade)
  user        User    @relation("ProfileReportAuthor", fields: [userId], references: [id], onDelete: Cascade)
  handledBy   User?   @relation("ProfileReportHandler", fields: [handledById], references: [id], onDelete: SetNull)
  faculty     Faculty @relation(fields: [facultyId], references: [id], onDelete: Cascade)

  @@index([facultyId, status, createdAt])
  @@index([profileUserId, status])
  @@index([userId, createdAt])
  @@index([handledById])
  @@map("profile_reports")
}

// In-app notifications (comments part 4). While unread, a new action of the same kind on the same
// comment updates the row (partial unique index notifications_one_unread on user, kind, comment).
model Notification {
  id         String           @id @default(cuid())
  userId     String           @map("user_id")
  actorId    String?          @map("actor_id") // latest person
  actorIds   String[]         @default([]) @map("actor_ids") // distinct people merged
  actorCount Int              @default(1) @map("actor_count")
  kind       NotificationKind
  commentId  String?          @map("comment_id") // comment kinds only
  replyId    String?          @map("reply_id")
  questionId String?          @map("question_id") // no foreign key: link only; comment kinds only
  // Account kinds (payment success); CHECK notifications_target_check, one per period / receipt
  subscriptionId String?      @map("subscription_id")
  paymentProofId String?      @map("payment_proof_id")
  popupSeenAt    DateTime?    @map("popup_seen_at") // success popup shown once, on the first device
  data           Json? // transfer origin, rejection reason
  facultyId  String           @map("faculty_id")
  readAt     DateTime?        @map("read_at")
  createdAt  DateTime         @default(now()) @map("created_at")
  updatedAt  DateTime         @default(now()) @map("updated_at")

  user         User             @relation("NotificationRecipient", fields: [userId], references: [id], onDelete: Cascade)
  actor        User?            @relation("NotificationActor", fields: [actorId], references: [id], onDelete: SetNull)
  comment      QuestionComment? @relation("NotificationComment", fields: [commentId], references: [id], onDelete: Cascade)
  reply        QuestionComment? @relation("NotificationReply", fields: [replyId], references: [id], onDelete: SetNull)
  subscription Subscription?    @relation(fields: [subscriptionId], references: [id], onDelete: Cascade)
  paymentProof PaymentProof?    @relation(fields: [paymentProofId], references: [id], onDelete: Cascade)
  faculty      Faculty          @relation(fields: [facultyId], references: [id], onDelete: Cascade)

  @@index([userId, readAt, updatedAt])
  @@index([subscriptionId])
  @@index([paymentProofId])
  @@map("notifications")
}

model QuestionReport {
  id          String       @id @default(cuid())
  userId      String       @map("user_id")
  questionId  String       @map("question_id")
  reason      ReportReason
  message     String?      @db.Text
  status      ReportStatus @default(OPEN)
  handledById String?      @map("handled_by_id")
  handledAt   DateTime?    @map("handled_at")
  createdAt   DateTime     @default(now()) @map("created_at")

  user      User     @relation("ReportAuthor", fields: [userId], references: [id], onDelete: Cascade)
  question  Question @relation(fields: [questionId], references: [id], onDelete: Restrict)
  handledBy User?    @relation("ReportHandler", fields: [handledById], references: [id], onDelete: SetNull)

  @@index([questionId, status])
  @@index([status, createdAt])
  @@index([userId])
  @@index([handledById])
  @@map("question_reports")
}

// Cached counters, updated on every answer (same transaction)
model UserCourseStat {
  userId         String   @map("user_id")
  courseId       String   @map("course_id")
  answeredCount  Int      @default(0) @map("answered_count")
  correctCount   Int      @default(0) @map("correct_count")
  lastAnsweredAt DateTime @default(now()) @map("last_answered_at")

  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
  course Course @relation(fields: [courseId], references: [id], onDelete: Restrict)

  @@id([userId, courseId])
  @@index([courseId])
  @@map("user_course_stats")
}

// ============================================
// TEAM FOLLOW-UP (sub admin workspace part 5)
// ============================================

// T1: who types which exam. One owner per exam at a time (the exam id is the key);
// reassigning replaces the row. A sub admin marks it "Terminé" (doneAt).
model ExamAssignment {
  examId       String    @id @map("exam_id")
  userId       String    @map("user_id")
  assignedById String?   @map("assigned_by_id")
  createdAt    DateTime  @default(now()) @map("created_at")
  doneAt       DateTime? @map("done_at")

  exam       Exam  @relation(fields: [examId], references: [id], onDelete: Cascade)
  user       User  @relation("ExamAssignedTo", fields: [userId], references: [id], onDelete: Cascade)
  assignedBy User? @relation("ExamAssignedBy", fields: [assignedById], references: [id], onDelete: SetNull)

  @@index([userId, doneAt])
  @@index([assignedById])
  @@map("exam_assignments")
}

enum ContentRequestKind {
  EXAM
  COURSE
}

enum ContentRequestStatus {
  OPEN
  DONE
  REJECTED
}

// No longer used (direct publish: sub admins create exams and courses themselves); dropped in its step 2.
// T3: a sub admin asked an admin for a missing exam or course of a module.
// EXAM: examKind + examYear + period; COURSE: courseName (CHECK constraint in the migration).
model ContentRequest {
  id            String               @id @default(cuid())
  facultyId     String               @map("faculty_id")
  kind          ContentRequestKind
  moduleId      String               @map("module_id")
  examKind      SourceKind?          @map("exam_kind")
  examYear      Int?                 @map("exam_year")
  period        ExamPeriod?
  courseName    String?              @map("course_name")
  note          String?              @db.Text
  requestedById String?              @map("requested_by_id")
  status        ContentRequestStatus @default(OPEN)
  handledById   String?              @map("handled_by_id")
  handledAt     DateTime?            @map("handled_at")
  responseNote  String?              @map("response_note") @db.Text // admin's note on a rejection
  resultId      String?              @map("result_id") // exam or course created for it (no FK: either table)
  createdAt     DateTime             @default(now()) @map("created_at")

  faculty     Faculty @relation(fields: [facultyId], references: [id], onDelete: Cascade)
  module      Module  @relation(fields: [moduleId], references: [id], onDelete: Cascade)
  requestedBy User?   @relation("RequestAuthor", fields: [requestedById], references: [id], onDelete: SetNull)
  handledBy   User?   @relation("RequestHandler", fields: [handledById], references: [id], onDelete: SetNull)

  @@index([facultyId, status, createdAt])
  @@index([requestedById, status])
  @@index([moduleId])
  @@index([handledById])
  @@map("content_requests")
}

// ============================================
// ADMIN TRACKING
// ============================================
model AuditLog {
  id         String      @id @default(cuid())
  actorId    String?     @map("actor_id")
  action     AuditAction
  entityType String      @map("entity_type") // "question", "exam", "user", "approval_code", …
  entityId   String      @map("entity_id")
  // Faculty the action worked in (admin part 5+); no foreign key: audit rows outlive a deleted faculty
  facultyId  String?     @map("faculty_id")
  before     Json?
  after      Json?
  createdAt  DateTime    @default(now()) @map("created_at")

  actor User? @relation(fields: [actorId], references: [id], onDelete: SetNull)

  @@index([entityType, entityId])
  @@index([actorId, createdAt])
  @@index([facultyId, createdAt])
  @@map("audit_logs")
}
```

### Constraints to add by hand in the first migration

Prisma cannot express these, so add them to the generated migration SQL (`prisma migrate dev --create-only`, edit, then apply):

```sql
-- A subscription has exactly the reference that matches its source
-- (current version, from migration 20261217140000_free_trial; compared as text
-- because the TRIAL enum value is added in the same migration)
ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_source_check CHECK (
  (source::text = 'CODE'        AND approval_code_id IS NOT NULL AND payment_id IS NULL       AND payment_proof_id IS NULL) OR
  (source::text = 'PAYMENT'     AND payment_id IS NOT NULL       AND approval_code_id IS NULL AND payment_proof_id IS NULL) OR
  (source::text = 'RECEIPT'     AND payment_proof_id IS NOT NULL AND approval_code_id IS NULL AND payment_id IS NULL) OR
  (source::text = 'ADMIN_GRANT' AND approval_code_id IS NULL     AND payment_id IS NULL       AND payment_proof_id IS NULL) OR
  (source::text = 'TRIAL'       AND approval_code_id IS NULL     AND payment_id IS NULL       AND payment_proof_id IS NULL AND granted_by_id IS NULL)
);

-- One free trial per account, ever (migration 20261217140100_free_trial_index: an index
-- predicate can't use the new enum value in the migration that adds it)
CREATE UNIQUE INDEX subscriptions_one_trial ON subscriptions (user_id) WHERE source = 'TRIAL';

-- At most one pending receipt per user and faculty year
-- (current version, from migration 20261203150000_faculty_spaces)
CREATE UNIQUE INDEX payment_proofs_one_pending ON payment_proofs (user_id, faculty_year_id) WHERE status = 'PENDING';

-- Faculty code: 3 uppercase letters (monogram and approval-code prefix)
ALTER TABLE faculties ADD CONSTRAINT faculties_code_check CHECK (code ~ '^[A-Z]{3}$');

-- Launch price: both fields or neither, and lower than the regular price
ALTER TABLE faculty_years ADD CONSTRAINT faculty_years_promo_check CHECK (
  (promo_price_dzd IS NULL AND promo_ends_at IS NULL) OR
  (promo_price_dzd IS NOT NULL AND promo_ends_at IS NOT NULL AND promo_price_dzd < price_dzd)
);

ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_dates_check CHECK (expires_at > starts_at);

-- Exam-year range must be valid
ALTER TABLE study_sessions ADD CONSTRAINT study_sessions_year_range_check CHECK (
  exam_year_from IS NULL OR exam_year_to IS NULL OR exam_year_from <= exam_year_to
);

-- Option labels A–E only
ALTER TABLE options ADD CONSTRAINT options_label_check CHECK (label IN ('A','B','C','D','E'));

-- Duplicate detection for the question editor / bulk import
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Accent-insensitive search of the admin question bank
-- (added by migration 20261208100000_question_review)
CREATE EXTENSION IF NOT EXISTS unaccent;
```

> The trigram index itself (`questions_statement_trgm_idx`) is declared in the schema (`@@index(..., type: Gin)` on `Question`), so Prisma creates it and later migrations don't drop it. Only the extension is added by hand, before the index in the init migration.

### Prisma config & client

```typescript
// prisma.config.ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // CLI (migrate, studio) uses the DIRECT (unpooled) Neon connection
    url: env("DIRECT_URL"),
  },
});
```

```typescript
// src/lib/prisma.ts
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  // Runtime uses the POOLED Neon connection
  const adapter = new PrismaNeon({
    connectionString: process.env.DATABASE_URL!,
  });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

> Keep **one** Prisma config file. Recent Prisma 7 releases scaffold `prisma7.config.ts` instead of `prisma.config.ts`. If both exist, the CLI loads `prisma7.config.ts`.

Soft delete is implemented with a Prisma Client **extension** that adds `deletedAt: null` to question reads by default (Prisma 7 removed `$use` middleware).

### Seed Data

- `prisma/seed.ts` (`npx prisma db seed`): **reference data only**, the 7 study levels (1A … 6A, Résidanat with `unlocksAllYears`). No faculty, no price: the admin creates faculties and opens their years with prices from `/admin`. Never run on production (owner rule).
- `prisma/seed-demo.ts` (`npm run seed:demo`, dev branch only, guarded by `ALLOWED_SEED_HOSTS`): Alger (the main demo content), Oran (3A + Résidanat at a launch price, an Oran-only sub admin), Constantine (no open year), demo students, codes, receipts, sessions and answers. `npm run seed:mini` is a smaller variant.

---

## 📐 Business Rules

### 1. Access to a faculty year

One function, used **everywhere** (dashboard, module and course lists, question queries, session creation, session locking), always for **one faculty**:

```typescript
// src/server/access.ts (React cache per request); the rules are pure in src/lib/faculty/access.ts
export const getFacultyAccess = cache(
  async (userId: string, facultyId: string): Promise<FacultyYearAccess[]> => {
    // one query for the user (role, StaffFaculty rows, running subscriptions of EVERY faculty,
    // startsAt <= now < expiresAt) and one for the faculty (visible?) with its years, then:
    return facultyAccess({ role, facultyId, facultyActive, staffFacultyIds, subscribedYears, facultyYears });
  },
);
// ids only, used by every page and service
export const getAccessibleFacultyYearIds = cache(async (userId, facultyId) =>
  (await getFacultyAccess(userId, facultyId)).map((a) => a.id),
);
```

- A student opens the faculty years of their running subscriptions (even a hidden year). A **Résidanat** subscription in this faculty opens all its active years.
- **Visit**: a running subscription to a level in another faculty opens the same level here when this faculty and this year are visible (Résidanat opens Résidanat; its 6-year bonus never crosses faculties). `getFacultyAccess` gives the reason per year (`staff` > `direct` > `residanat` > `visit`). A receipt for a level already open by a visit (or by Résidanat) is refused.
- Admins open every active year of every faculty; sub admins the same **in their assigned faculties only** (the same `StaffFaculty` rows as `getStaffFacultyIds`).
- Questions of exams with `isFreeSample = true` are readable by every logged-in user.
- A session is **locked** when its `facultyYearId` is not in the accessible list. This is computed, never stored.
- A hidden faculty (`isActive = false`) stays open to staff and to its students with a running subscription (`canEnterFaculty`); it sells nothing new.

### 2. Approval code redemption (race-condition safe)

```typescript
// src/server/codes.ts
export async function redeemCode(userId: string, rawCode: string) {
  const code = normalizeCode(rawCode); // trim + uppercase, validated with Zod
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    // Atomic claim: check + update in ONE statement
    const claimed = await tx.approvalCode.updateMany({
      where: { code, usedAt: null, validUntil: { gt: now } },
      data: { usedAt: now, usedById: userId },
    });
    if (claimed.count !== 1) throw new AppError("CODE_INVALID_OR_USED");

    const ac = await tx.approvalCode.findUniqueOrThrow({ where: { code } });

    // The code's own faculty year only ("TQ-ORA-…" → Oran), renewal-aware
    return grantYear(tx, userId, ac.facultyYearId, { source: "CODE", approvalCodeId: ac.id }, now);
  });
}
```

- Codes are `TQ-<faculty code>-XXXX-XXXX` (`formatCode`); the old `TQ-XXXX-XXXX` format is still accepted. A code bought for Oran grants Oran even when typed from Alger's page (the success message says so).

- Use `usedAt`, **not** `usedById`, as the "already used" flag. `usedById` becomes `NULL` if the user deletes their account, which would make the code reusable.
- `subscriptions.approval_code_id` is `UNIQUE`: a second safety net at the database level.
- Rate-limit redemption attempts per user and IP to stop code guessing.
- **Renewal**: the dates come from `grantYear` (`src/server/subscriptions.ts`), used by codes and approved receipts: when the faculty year is still active, the new period starts at its current expiry, so no day is lost. Access (`getAccessibleFacultyYearIds`) only counts periods with `startsAt <= now`.
- **Transfer (I5)**: `transferSubscription` (`src/server/admin/subscriptions.ts`) takes the same advisory locks: the old period ends now (one that hasn't started is moved to a 1-second period ending now), and a new `ADMIN_GRANT` period on the same level of the target faculty keeps the time left, starting now or at that year's current expiry. Nothing is deleted; the code, payment or receipt stays on the old row.

### 2b. Free trial

- **Eligibility** (`trialState`, `src/lib/subscriptions/trial.ts`): a student (never staff) with a confirmed email, `FREE_TRIAL_DAYS` set (1–30, else off) and **no subscription of any source yet**. The level must be on sale in the faculty (visible year of a visible faculty) and **not Résidanat** (1st–6th year only).
- `startTrial` (`src/server/trial.ts`): one transaction with an advisory lock per user, then `grantYear` with source `TRIAL` and an exact end (now + N days, to the minute), audited with the student as actor. **One trial per account, ever**: the partial unique index `subscriptions_one_trial` refuses a second one even under a race.
- **Renewal starts at the trial's end**: a code or receipt bought during the trial goes through `grantYear` like any renewal, so the paid year starts when the trial ends and no day is lost. A trial can't be transferred; an admin can end it now ("Terminer l'essai", audited with the reason).
- **Never counted as subscribers or revenue**: admin numbers, faculty cards, subscriber counts and the users list's "abonnés actifs" leave `source = 'TRIAL'` out ("En essai" is its own status). Access, visits, the home faculty and session locking treat it like any period.

### 3. Online payment (Chargily Pay)

1. The student picks a year → the server creates a `Payment` (`PENDING`) and a Chargily checkout → the student is redirected to pay with EDAHABIA or CIB.
2. Chargily calls `POST /api/webhooks/chargily`.
3. The webhook **verifies the `signature` header** (HMAC of the raw body with the secret key) before trusting anything.
4. On `checkout.paid`, in one transaction: mark the payment `PAID`, then create the subscription (`grantYear`) and its notification (`notifyActivation`, kind `SUBSCRIPTION_ACTIVATED`). Because `checkoutId` is unique and the payment is only processed when its status is still `PENDING`, a webhook delivered twice never creates two subscriptions.
5. The success page **does not** activate anything. It only shows the status. The webhook is the single source of truth.

### 4. Session creation

1. Validate input with Zod. Check on the server that every chosen course, module and exam belongs to the chosen **faculty year** (of the URL's faculty) **and** that it is accessible. Never trust IDs from the client.
2. Build the question filter:
   - Always: `status = PUBLISHED`, `deletedAt = null`.
   - **BY_QCM**: `courseId IN (…)`, optional `exam.examYear BETWEEN from AND to`, optional `exam.kind IN (…)` (stored in `StudySession.kindFilters`; every course and exam checked to belong to the chosen **faculty year**), optional pool (never answered / latest answer wrong / favorite).
   - **Type filters**: `QCM` / `QCS` / `QROC` match **standalone** questions of that type. `CAS_CLINIQUE` matches every question that has a `clinicalCaseId`.
   - **BY_EXAM**: `examId IN (…)` (every exam checked to belong to the chosen faculty year), ordered by the chosen exam order, then position inside each exam (`listExamQuestionIds`); one `SessionExam` row per exam.
3. When a matched question belongs to a clinical case, include the **whole case**, in order.
4. **Count first.** If 0 questions match, return a clear error ("No questions match these filters. Try widening the year range or selecting more courses.") and create nothing.
5. Create the session, its filter rows and all `SessionQuestion` rows in **one transaction**, so there are no half-created or empty sessions.
6. Expose the count for the live counter in the UI. It uses the **same SQL** as creation (`src/server/session-questions.ts`), so the counter and the session never disagree.
7. Optional limit: a random subset of the matching questions, drawn by units (a standalone question or a whole clinical case), never over the limit; a session never holds more than 350 questions (MAX_SESSION_QUESTIONS).

### 5. Answering

- The question endpoint returns explicit `select`s: statement, image, options (label + text). **Never** `isCorrect`, `explanation` or `answerText`.
- `submitAnswer` grades on the server, then in one transaction:
  - updates `SessionQuestion`
  - increments `UserCourseStat`
  - updates `StudySession.lastPosition` / `correctCount`
- It then returns the correction and explanation. In `EXAM` timing, corrections are returned only when the session is completed.
- Grading: QCS is correct when the one selected option is correct. QCM is correct only when the selected set **equals** the correct set (all-or-nothing, as in faculty exams). QROC is self-assessed by the student against `answerText`.

### 6. One device at a time (single active session)

- Auth.js runs with the **JWT strategy** (required for email/password credentials).
- Each sign-in (password or Google) gets a random `sid` in the JWT. A student's sign-in claims the account in one statement (`active_session_id = sid` only where it is `NULL`, so two logins at once can't both claim it). When another session holds it, the token is `pending` and the proxy (token only) allows nothing but `/login/confirm`: "Continuer ici" (`takeOverSessionAction` → `unstable_update` → the `jwt` callback writes the claim) or "Annuler" (sign out, the other device keeps the account). A pending token ends after 10 minutes.
- **No check on page loads** (pages read the token only). The replaced device learns it from the client check (`GET /api/session/status` on tab focus and every 60 s while visible, student and player shells; blocking dialog → `/login?reason=replaced`) and from the student's writing Server Actions (answer, create / finish a session, favorite / note / report, redeem a code, upload a receipt), which compare the token's `sid` with `users.active_session_id` and sign a replaced session out.
- Logout frees the account only if this session still holds it; a password reset frees it (logs the holding device out).
- Staff (`ADMIN`, `SUB_ADMIN`) never claim, wait or get replaced. Staff pages re-read the role from the database (with the staff faculties), so a demoted sub admin loses access on their next staff page; a promoted student gets the new role at their next login.

### 7. Sub admin ownership

- Sub admins create exams (`exam.manage`) and missing courses (`course.create`) in their assigned faculties; they edit and delete only the exams they created (`canEditExam`, `Exam.createdById`). "Échantillon gratuit" is admin only: the service ignores a sub admin's value.
- Every question mutation checks `role === 'ADMIN' || question.createdById === currentUser.id`, **and** that the question's faculty is one of the sub admin's assigned faculties (`assertStaffFaculty`). A sub admin removed from a faculty keeps authorship of their questions there; admins can still edit them.
- Every mutation on questions, options, exams, users, roles and codes writes an `AuditLog` row with `before` / `after`.
- The service layer validates that a question's course belongs to the **same module** as its exam.

### 8. Faculty URLs

- Student pages live under the faculty: `/<slug>/dashboard`, `/<slug>/sessions/…`, `/<slug>/subscription`. Links are built with `facultyPath` / `FacultyLink` / `useFacultyPath`, never hard-coded (a Vitest scan of `src/` fails on `href="/dashboard"`).
- `/` is the public faculty picker, `/<slug>` the public faculty landing page (offers, numbers, modules; never questions). Account pages (`/settings/…`) stay global.
- The last faculty is remembered in the `tq_faculty` cookie and `User.lastFacultyId`. Login goes to its dashboard (via `/continue`), else to `/`. Old URLs (`/dashboard`) redirect to the same page in the cookie's faculty, else to `/`.
- A session opened under another faculty's URL redirects to its own faculty. Faculty slugs can never take a top-level route (`RESERVED_SLUGS`).
- Faculty colors (`--faculty`) are identity only (emblem, name under the logo, landing band, picker cards, thin top border); buttons and question-type colors never change.

---

## 🛠️ Tech Stack

### Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Client Layer"]
        Browser["Browser"]
        Mobile["Mobile browser / installed PWA"]
    end

    subgraph NextJS["Next.js 16 Application (Vercel)"]
        Pages["Server Components / SSR pages"]
        Components["React 19 Client Components"]
        Actions["Server Actions"]
        API["Route Handlers (webhooks, uploads)"]
        Services["Service layer (src/server)"]
    end

    subgraph External["External Services"]
        Auth["Auth.js v5"]
        Storage["Cloudflare R2 (question images)"]
        Payments["Chargily Pay (EDAHABIA / CIB)"]
        Email["Resend (verification, password reset)"]
    end

    subgraph Database["Database Layer"]
        Prisma["Prisma 7 + Neon adapter"]
        Neon["Neon PostgreSQL"]
    end

    Browser --> NextJS
    Mobile --> NextJS
    Pages --> Components
    Components --> Actions
    Actions --> Services
    API --> Services
    Services --> Auth
    Services --> Storage
    Services --> Email
    API --> Payments
    Services --> Prisma
    Prisma --> Neon
```

### Technology Choices

| Category           | Technology                  | Notes                                                                   |
| ------------------ | --------------------------- | ----------------------------------------------------------------------- |
| **Framework**      | Next.js 16 / React 19       | App Router, Server Components, Server Actions                           |
| **Language**       | TypeScript                  | Strict mode                                                             |
| **Database**       | Neon PostgreSQL             | Serverless Postgres; separate branch for dev and tests                  |
| **ORM**            | Prisma 7                    | `prisma-client` generator + `@prisma/adapter-neon`                      |
| **Authentication** | Auth.js v5 (NextAuth)       | Email/password (JWT strategy) + optional Google sign-in                 |
| **Payments**       | Chargily Pay V2             | EDAHABIA (Algérie Poste) and CIB (SATIM); Stripe does not serve Algeria |
| **File Storage**   | Cloudflare R2               | Question and clinical-case images                                       |
| **Email**          | Resend (or any SMTP)        | Email verification and password reset                                   |
| **Validation**     | Zod                         | Every Server Action and Route Handler input                             |
| **Styling**        | Tailwind CSS v4 + shadcn/ui | Accessible components                                                   |
| **Testing**        | Vitest (+ Playwright later) | Run against a Neon test branch, never production                        |
| **Hosting**        | Vercel                      | `prisma generate` on install, `prisma migrate deploy` on build          |

### Environment Variables

```bash
# .env.example
DATABASE_URL=        # Neon POOLED connection string (runtime)
DIRECT_URL=          # Neon DIRECT connection string (Prisma CLI / migrations)
AUTH_SECRET=
AUTH_GOOGLE_ID=      # optional
AUTH_GOOGLE_SECRET=  # optional
CHARGILY_SECRET_KEY=
CHARGILY_MODE=test   # test | live
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
R2_PUBLIC_URL=
RESEND_API_KEY=
NEXT_PUBLIC_APP_URL=
```

### Important Development Notes

> ⚠️ **Database Migrations**
>
> **NEVER** use `prisma db push` or change the database structure by hand.
>
> Always create migrations, run them in development first, then apply them to production:
>
> ```bash
> # Create migration (use --create-only when you need to add raw SQL such as CHECK constraints)
> npx prisma migrate dev --name <migration_name>
>
> # Apply to production (runs in the Vercel build)
> npx prisma migrate deploy
> ```

> ⚠️ **Never return whole models to the client.** Always use explicit Prisma `select` clauses, especially for questions and options.

> ⚠️ **Business logic lives in `src/server/`.** React components and Server Actions call services. They never write queries directly.

### Recommended Links

- [Next.js Documentation](https://nextjs.org/docs)
- [Prisma 7 Documentation](https://www.prisma.io/docs)
- [Prisma + Neon guide](https://neon.com/docs/guides/prisma)
- [Auth.js Documentation](https://authjs.dev)
- [Chargily Pay V2 Documentation](https://dev.chargily.com/pay-v2/introduction)
- [Tailwind CSS v4](https://tailwindcss.com/docs)
- [shadcn/ui Components](https://ui.shadcn.com)
- [Cloudflare R2](https://developers.cloudflare.com/r2)

---

## 💰 Monetization

### Pricing Model

```mermaid
flowchart LR
    subgraph Free["Free (logged in)"]
        F1["Free-sample exams only"]
        F2["Sessions on free samples"]
        F3["Favorites & notes"]
    end

    subgraph Year["Per-year subscription (1 year)"]
        Y1["All exams of that year"]
        Y2["Unlimited sessions"]
        Y3["Practice + exam mode"]
        Y4["Stats per course & module"]
    end

    subgraph Res["Résidanat subscription (1 year)"]
        R1["Résidanat content"]
        R2["+ every year 1st–6th"]
    end
```

| Product                 | Unlocks                             | Duration               | Activation               |
| ----------------------- | ----------------------------------- | ---------------------- | ------------------------ |
| 1ère … 6ème année (per faculty) | That year's modules, courses, exams in that faculty, **and the same level in every other visible faculty where it is open** (visit) | 1 year from activation | Approval code or payment |
| Résidanat (per faculty) | Résidanat content + all 6 years of that faculty, and Résidanat in every other visible faculty (visit; the 6-year bonus stays in its faculty) | 1 year from activation | Approval code or payment |
| Essai gratuit (free trial) | Une année au choix (1ère … 6ème, never Résidanat) in the faculty, with its visits, like a paying student | 3 days (`FREE_TRIAL_DAYS`), once per account | Confirmed email, no subscription before |
| Free sample (suggested) | Exams marked `isFreeSample`         | Unlimited              | Sign up                  |

> **Prices:** stored per faculty year in `faculty_years.price_dzd`, with an optional launch price (`promo_price_dzd` until `promo_ends_at`), editable by the admin. Set real prices before launch.
>
> **One price per level in every faculty (V4):** since a level bought anywhere opens it everywhere, students buy where it is cheapest. The admin's "Années" tab and year sheet warn when the same level costs something else (launch price included) in another visible faculty.
>
> **Development Note:** during development all users can access all years. Access gating is enabled before launch.

---

## 🎨 UI/UX Guidelines

### Design Principles

- **Mobile-first**: most students revise on their phone. Every screen is designed at 375px first.
- **Installable PWA**: add-to-home-screen, app-like full screen.
- **Calm & focused**: the session player shows one question at a time, large readable text, no distractions.
- **Language**: French by default (medical studies in Algeria are taught in French). Arabic can be added later with RTL support.
- **Light mode default, dark mode available**: long night revision sessions.
- **Instant feedback**: correct = green, wrong = red, missed correct option = outlined green.

### phootos and website you can take idea from

this is screenshot and website you can take idea of the ui from but shoose and make something better  
wesites :

- https://quizy-dz.com/
- http://medspacedz.com/
- or any other app app for medical qcm you can search and get idea from and we will edit it together
  photos:
  @context/screenshot/webiste-dashboared-ui.png
  @context/screenshot/webiste-dashboared-ui2.png
  @context/screenshot/webiste-qcms-ui.png
  @context/screenshot/webiste-qcms2-ui.png

### Question Type Colors (CSS Variables)

```css
:root {
  --color-qcm: #3b82f6; /* Blue */
  --color-qcs: #8b5cf6; /* Purple */
  --color-qroc: #f97316; /* Orange */
  --color-cas-clinique: #ec4899; /* Pink */
  --color-correct: #10b981; /* Emerald */
  --color-wrong: #ef4444; /* Red */
}
```

### Icon Mapping (Lucide React)

```typescript
// src/lib/constants/question-types.ts
import { ListChecks, CircleDot, PenLine, Stethoscope } from "lucide-react";

export const TYPE_FILTER_META = {
  QCM: { label: "QCM", icon: ListChecks, color: "#3b82f6" },
  QCS: { label: "QCS", icon: CircleDot, color: "#8b5cf6" },
  QROC: { label: "QROC", icon: PenLine, color: "#f97316" },
  CAS_CLINIQUE: { label: "Cas clinique", icon: Stethoscope, color: "#ec4899" },
} as const;
```

### Layout: Faculty picker (`/`)

```
┌─────────────────────────────────────────────┐
│  TachyQCM                           Connexion│
├─────────────────────────────────────────────┤
│  Choisis ta faculté                          │
│  ┌─────────────────────────────────────────┐ │
│  │ (ALG) Continuer avec Alger           →  │ │
│  └─────────────────────────────────────────┘ │
│  ┌──────────────┐ ┌──────────────┐ ┌───────┐ │
│  │ (ALG) Alger  │ │ (ORA) Oran   │ │ (CST) │ │
│  │ 1A → 6A +    │ │ 3A + Résid.  │ │Bientôt│ │
│  │ Résidanat    │ │ Abonné ✓     │ │Me pré-│ │
│  │              │ │              │ │venir  │ │
│  └──────────────┘ └──────────────┘ └───────┘ │
└─────────────────────────────────────────────┘
```

Each card shows the faculty's emblem (or its 3-letter monogram) on its color. `/<slug>` is the faculty's public landing page (offers with the launch price, numbers, modules per level).

### Layout: Student Dashboard

The logo carries the faculty's name underneath (`TachyQCM · Alger`), the faculty color draws a thin top border, and a switcher appears when the student has more than one faculty. Each session menu opens "Nouvelle session" and "Anciennes sessions" (Bientôt); the year is picked from the card at the bottom of the sidebar (expiry, "Renouveler"), not from the top bar.

```
┌─────────────────────────────────────────────────────────────┐
│  TachyQCM        (ALG) Alger ▾                          👤  │
│  Alger                                                      │
├──────────────┬──────────────────────────────────────────────┤
│              │  ┌───────────────────┐ ┌───────────────────┐ │
│  Dashboard   │  │  + Session by QCM │ │ + Session by exam │ │
│  Sessions par│  └───────────────────┘ └───────────────────┘ │
│   questions ▸│                                              │
│  Sessions par│  Continue                                    │
│   examen ▸   │  ┌──────────────────────────────────────┐   │
│  Flashcards  │  │ Cardio – révision P2   34/80  ▶      │   │
│   (Bientôt)  │  ├──────────────────────────────────────┤   │
│  Favorites   │  │ Pédiatrie 2024 P1      12/45  ▶      │   │
│  Statistics  │  └──────────────────────────────────────┘   │
│  Subscription│                                              │
│ ┌──────────┐ │  Weakest courses                             │
│ │3A ⌄ exp. │ │  Bronchiolite 41% · HTA 48% · Asthme 52%     │
│ └──────────┘ │                                              │
└──────────────┴──────────────────────────────────────────────┘
```

### Layout: Session Player (mobile)

```
┌─────────────────────────────┐
│ ←  Cardio – révision  34/80 │
│ ▓▓▓▓▓▓▓▓░░░░░░░░░░░░  ⚑    │
├─────────────────────────────┤
│ QCM · Cardio 2024 P2 · Ext. │
│                             │
│ Concernant l'insuffisance   │
│ cardiaque gauche :          │
│                             │
│ ☐ A. …                      │
│ ☐ B. …                      │
│ ☐ C. …                      │
│ ☐ D. …                      │
│ ☐ E. …                      │
├─────────────────────────────┤
│  ◀ Prev   [ Valider ]  Next ▶│
└─────────────────────────────┘
```

### Responsive Behavior

| Viewport            | Sidebar                    | Session player                      |
| ------------------- | -------------------------- | ----------------------------------- |
| Desktop (≥1024px)   | Visible, collapsible       | Question + question grid side panel |
| Tablet (768–1023px) | Drawer (hidden by default) | Full width, grid in a sheet         |
| Mobile (<768px)     | Bottom navigation          | Full screen, sticky action bar      |

### Micro-interactions

- **Transitions**: 150–200ms easing
- **Answer reveal**: options animate to green/red after validation
- **Toasts**: CRUD actions, code redeemed, payment confirmed
- **Skeletons**: lists and the session player while loading
- **Keyboard shortcuts (desktop)**: `A`–`E` to toggle options, `Enter` to validate, `→` next, `F` flag

---

## 📁 Suggested Project Structure

```
tachyqcm/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── prisma.config.ts
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/
│   │   │   ├── register/
│   │   │   └── reset-password/
│   │   ├── [faculty]/               # one space per faculty: /alger, /oran …
│   │   │   ├── page.tsx             # public faculty landing (offers, numbers, modules)
│   │   │   ├── (student)/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── sessions/
│   │   │   │   │   ├── new/qcm/
│   │   │   │   │   └── new/exam/
│   │   │   │   ├── favorites/
│   │   │   │   ├── statistics/
│   │   │   │   └── subscription/    # redeem code, pay, see expiry dates
│   │   │   └── (player)/sessions/[id]/
│   │   ├── continue/                # resolves the last faculty's dashboard
│   │   ├── (admin)/admin/
│   │   │   ├── page.tsx             # faculty cards + global block (transfer)
│   │   │   ├── faculties/           # faculties, levels; [id] = faculty page (team, interests)
│   │   │   ├── payments/            # receipts of every faculty
│   │   │   ├── users/
│   │   │   ├── audit/
│   │   │   └── [faculty]/           # /admin/oran/…
│   │   │       ├── structure/       # years, modules, courses
│   │   │       ├── exams/
│   │   │       ├── questions/
│   │   │       ├── import/
│   │   │       ├── codes/
│   │   │       └── reports/
│   │   ├── (editor)/redaction/
│   │   │   ├── page.tsx             # assigned faculty cards (one → straight in, none → message)
│   │   │   └── [faculty]/           # /redaction/oran/… (requireFacultyAccess)
│   │   ├── api/
│   │   │   ├── auth/[...nextauth]/
│   │   │   ├── upload/
│   │   │   └── webhooks/chargily/
│   │   ├── layout.tsx
│   │   └── page.tsx                 # faculty picker
│   ├── components/
│   │   ├── ui/                      # shadcn components
│   │   ├── session/                 # player, option list, timer, question grid
│   │   ├── filters/                 # course picker, year range, type & exam-type chips
│   │   ├── faculty/                 # picker, emblem, switcher, provider
│   │   ├── admin/
│   │   ├── layout/
│   │   └── shared/
│   ├── server/                      # business logic (only place that queries Prisma)
│   │   ├── access.ts
│   │   ├── faculties.ts
│   │   ├── staff-faculties.ts       # sub admin assignments (F4)
│   │   ├── admin/                   # admin services, all taking a facultyId
│   │   ├── codes.ts
│   │   ├── payments.ts
│   │   ├── sessions.ts
│   │   ├── answers.ts
│   │   ├── questions.ts
│   │   ├── active-session.ts        # one device at a time
│   │   └── audit.ts
│   ├── lib/
│   │   ├── prisma.ts
│   │   ├── auth.ts
│   │   ├── permissions.ts
│   │   ├── chargily.ts
│   │   ├── r2.ts
│   │   ├── validations/             # Zod schemas
│   │   └── constants/
│   ├── generated/prisma/            # Prisma client output (git-ignored)
│   ├── hooks/
│   ├── types/
│   └── styles/
│       └── globals.css
├── tests/
├── public/
├── .env.example
├── next.config.ts
├── tsconfig.json
└── package.json
```

---

## 🚀 Next Steps

1. [ ] Initialize Next.js 16 project with TypeScript, Tailwind v4, shadcn/ui
2. [ ] Set up Prisma 7 with Neon (pooled + direct URLs, dev and test branches)
3. [ ] Write the schema, create the first migration, add the raw-SQL constraints
4. [ ] Seed study levels (faculties come from the admin)
5. [ ] Configure Auth.js v5 (email/password with JWT, optional Google) + one device at a time
6. [ ] Build `getAccessibleFacultyYearIds` and the permission helpers, with tests
7. [ ] Admin: faculties, faculty years, modules, courses and exams CRUD; sub admins per faculty
8. [ ] Admin: question editor (options, clinical cases, images to R2, draft → publish)
9. [ ] Admin: approval code batches + CSV export
10. [ ] Student: redeem code, subscription page
11. [ ] Student: create session by QCM (with live counter) and by exam
12. [ ] Student: session player, server-side grading, results page
13. [ ] Favorites, notes, reports, statistics
14. [ ] Chargily Pay checkout + signed webhook
15. [ ] Bulk CSV/Excel import with preview and duplicate detection
16. [ ] Audit log viewer, admin dashboard numbers
17. [ ] PWA, performance and mobile polish
18. [ ] Tests: access, code race condition, sessions, grading, deletion cases
19. [ ] Deploy to Vercel (production Neon branch, live Chargily keys)

---

_Last updated: December 2026_
