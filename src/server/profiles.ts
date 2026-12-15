import "server-only";

import { createHash } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import { checkEmblemBytes, EMBLEM_ERRORS } from "@/lib/admin/faculties";
import type { Role } from "@/lib/auth/roles";
import { ANONYMOUS_NAME, COMMENTS_PAGE, decodeCursor, encodeCursor, type CommentSort } from "@/lib/comments/rules";
import { reputationLevel } from "@/lib/comments/reputation";
import { visitorLabel } from "@/lib/faculty/labels";
import { discussionPath } from "@/lib/notifications/rules";
import { prisma } from "@/lib/prisma";
import { IDENTITY_SELECT, publicIdentity } from "@/lib/profile/identity";
import {
  adminUserPath,
  avatarKeyFor,
  bioFirstLine,
  checkBio,
  checkDisplayName,
  cleanLine,
  memberSinceText,
  nextRenameAt,
} from "@/lib/profile/rules";
import type { ProfileModeration, ProfileReportReason } from "@/lib/profile/moderation";
import { deletePublicObject, isPublicStorageConfigured, putPublicObject } from "@/lib/r2";
import { examLabel, type ExamPeriod } from "@/lib/sessions/exams";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { writeAudit } from "@/server/audit";
import { authorLevels, authorTagOf, commentsEnabledFor } from "@/server/comments";
import { getHomeFaculties } from "@/server/visits";
import { ensureHandle } from "@/server/handles";
import { assertStaffFaculty } from "@/server/staff-faculties";
import type { MyProfile, ProfileCard, ProfileComment, ProfileCommentPage, ProfilePage, ProfileStats, ReportedProfile } from "@/types/profile";

// Public profiles (comments part 6). A profile is read inside one faculty: its numbers and
// comments are that faculty's only. Who may open one: a logged-in user with comments on who can
// open a year of the faculty (students with access, its staff). No spoilers: the text of a comment
// on a question the visitor isn't corrected on never leaves the database.

export interface Viewer {
  id: string;
  role: Role;
}

const TARGET_SELECT = { ...IDENTITY_SELECT, handle: true, role: true, bio: true, createdAt: true } as const;
type Target = Prisma.UserGetPayload<{ select: typeof TARGET_SELECT }>;

/** Comments on for the viewer and a year of this faculty they can open. */
export async function canSeeProfiles(viewer: Viewer, facultyId: string): Promise<boolean> {
  const [enabled, years] = await Promise.all([commentsEnabledFor(viewer.id), getAccessibleFacultyYearIds(viewer.id, facultyId)]);
  return enabled && years.length > 0;
}

async function findTarget(handle: string): Promise<Target | null> {
  return prisma.user.findUnique({ where: { handle }, select: TARGET_SELECT });
}

/** An admin, or a sub admin of this faculty. */
async function isTeamOf(user: { id: string; role: string }, facultyId: string): Promise<boolean> {
  if (user.role === "ADMIN") return true;
  if (user.role !== "SUB_ADMIN") return false;
  return (await prisma.staffFaculty.count({ where: { userId: user.id, facultyId } })) > 0;
}

/** Public comments and replies in the faculty (same scope as the reputation of part 4). */
export async function profileStats(userId: string, facultyId: string): Promise<ProfileStats> {
  const [row] = await prisma.$queryRaw<ProfileStats[]>`
    WITH mine AS (
      SELECT c.id, c.up_count
      FROM question_comments c
      JOIN questions q ON q.id = c.question_id
      JOIN exams e ON e.id = q.exam_id
      JOIN modules m ON m.id = e.module_id
      JOIN faculty_years fy ON fy.id = m.faculty_year_id
      WHERE c.user_id = ${userId} AND fy.faculty_id = ${facultyId} AND c.deleted_at IS NULL AND c.hidden_at IS NULL
    )
    SELECT (SELECT COUNT(*) FROM mine)::int AS comments,
           (SELECT COALESCE(SUM(up_count), 0) FROM mine)::int AS ups,
           (SELECT COALESCE(MAX(up_count), 0) FROM mine)::int AS "bestUps",
           (SELECT COUNT(*) FROM question_comments r JOIN mine p ON p.id = r.parent_id
            WHERE r.user_id <> ${userId} AND r.deleted_at IS NULL AND r.hidden_at IS NULL)::int AS "repliesReceived"`;
  return row ?? { comments: 0, ups: 0, bestUps: 0, repliesReceived: 0 };
}

async function cardFor(viewer: Viewer, target: Target & { handle: string }, faculty: { id: string; name: string }, stats: ProfileStats): Promise<ProfileCard> {
  const [levels, team, homes] = await Promise.all([
    authorLevels([target.id], faculty.id, new Date()),
    isTeamOf(target, faculty.id),
    getHomeFaculties([target.id]),
  ]);
  // Same rule as the comments: the level here, else "Visiteur · Oran" (cross-faculty part 2)
  const tag = authorTagOf(target.id, target.role !== "USER", levels, homes, faculty.id);
  return {
    ...publicIdentity(target),
    handle: target.handle,
    levelLine: tag.level ? `${tag.level} · ${faculty.name}` : tag.visitor ? visitorLabel(tag.visitor) : faculty.name,
    memberSince: memberSinceText(target.createdAt),
    reputation: target.role === "USER" ? reputationLevel(stats.ups) : null,
    team,
    upsReceived: stats.ups,
    comments: stats.comments,
    bioLine: bioFirstLine(target.bio),
    mine: target.id === viewer.id,
    adminHref: viewer.role === "ADMIN" ? adminUserPath(target.id) : null,
  };
}

async function loadFaculty(facultyId: string) {
  return prisma.faculty.findUniqueOrThrow({ where: { id: facultyId }, select: { id: true, name: true, slug: true } });
}

/** The card of a comment's author (loaded when it opens). Null when not found or not allowed. */
export async function getProfileCard(viewer: Viewer, facultyId: string, handle: string): Promise<ProfileCard | null> {
  const [allowed, target] = await Promise.all([canSeeProfiles(viewer, facultyId), findTarget(handle)]);
  if (!allowed || !target?.handle) return null;
  const [faculty, stats] = await Promise.all([loadFaculty(facultyId), profileStats(target.id, facultyId)]);
  return cardFor(viewer, { ...target, handle: target.handle }, faculty, stats);
}

// ------------------------------------------------------------
// Their comments, spoiler-safe
// ------------------------------------------------------------

interface CommentRow {
  id: string;
  questionId: string;
  isReply: boolean;
  upCount: number;
  replyCount: number;
  createdAt: Date;
  hidden: boolean;
  corrected: boolean;
  body: string | null;
  examYear: number;
  period: ExamPeriod;
  kind: "EXTERNAT" | "RESIDANAT";
  moduleName: string;
}

export interface ProfileCommentsQuery {
  sort: CommentSort;
  cursor: string | null;
}

function cursorCondition(sort: CommentSort, cursor: string | null): Prisma.Sql {
  const c = decodeCursor(cursor);
  if (!c) return Prisma.empty;
  const at = new Date(c.at);
  const afterInDate = Prisma.sql`(c.created_at < ${at} OR (c.created_at = ${at} AND c.id < ${c.id}))`;
  return sort === "recent"
    ? Prisma.sql`AND ${afterInDate}`
    : Prisma.sql`AND (c.up_count < ${c.up} OR (c.up_count = ${c.up} AND ${afterInDate}))`;
}

/**
 * One page of a person's comments and replies in the faculty. `seesAll`: the owner and staff
 * read every text; anyone else only the texts of questions they were corrected on (a session
 * of theirs, of a year they can open, where the correction may be shown).
 */
export async function listProfileComments(
  viewer: Viewer,
  faculty: { id: string; slug: string },
  profileUserId: string,
  query: ProfileCommentsQuery,
): Promise<ProfileCommentPage> {
  const owner = viewer.id === profileUserId;
  const seesAll = owner || viewer.role !== "USER";
  const years = seesAll ? [] : await getAccessibleFacultyYearIds(viewer.id, faculty.id);
  const order = query.sort === "recent" ? Prisma.sql`c.created_at DESC, c.id DESC` : Prisma.sql`c.up_count DESC, c.created_at DESC, c.id DESC`;
  const rows = await prisma.$queryRaw<CommentRow[]>`
    SELECT c.id, c.question_id AS "questionId", (c.parent_id IS NOT NULL) AS "isReply", c.up_count AS "upCount",
           c.reply_count AS "replyCount", c.created_at AS "createdAt", (c.hidden_at IS NOT NULL) AS hidden,
           (${seesAll}::boolean OR cor.ok IS NOT NULL) AS corrected,
           CASE WHEN ${seesAll}::boolean OR cor.ok IS NOT NULL THEN c.body END AS body,
           e.exam_year AS "examYear", e.period::text AS period, e.kind::text AS kind, m.name AS "moduleName"
    FROM question_comments c
    JOIN questions q ON q.id = c.question_id
    JOIN exams e ON e.id = q.exam_id
    JOIN modules m ON m.id = e.module_id
    JOIN faculty_years fy ON fy.id = m.faculty_year_id
    LEFT JOIN LATERAL (
      SELECT TRUE AS ok
      FROM session_questions sq
      JOIN study_sessions s ON s.id = sq.session_id
      WHERE NOT ${seesAll}::boolean AND sq.question_id = c.question_id AND s.user_id = ${viewer.id}
        AND s.faculty_year_id = ANY(${years}::text[])
        AND (s.completed_at IS NOT NULL OR (s.timing = 'PRACTICE' AND sq.answered_at IS NOT NULL))
      LIMIT 1
    ) cor ON TRUE
    WHERE c.user_id = ${profileUserId} AND fy.faculty_id = ${faculty.id}
      AND q.deleted_at IS NULL AND q.status = 'PUBLISHED' AND c.deleted_at IS NULL
      AND (c.hidden_at IS NULL OR ${owner}::boolean)
      ${cursorCondition(query.sort, query.cursor)}
    ORDER BY ${order}
    LIMIT ${COMMENTS_PAGE + 1}`;

  const page = rows.slice(0, COMMENTS_PAGE);
  const last = page[page.length - 1];
  const items = page.map(
    (r): ProfileComment => ({
      id: r.id,
      examLabel: examLabel({ moduleName: r.moduleName, examYear: r.examYear, period: r.period, kind: r.kind }),
      body: r.corrected ? r.body : null,
      upCount: r.upCount,
      replyCount: r.isReply ? 0 : r.replyCount,
      isReply: r.isReply,
      hidden: r.hidden,
      createdAt: r.createdAt.toISOString(),
      href: r.corrected && !r.hidden ? discussionPath(faculty.slug, r.questionId, r.id) : null,
    }),
  );
  return {
    items,
    nextCursor: rows.length > COMMENTS_PAGE && last ? encodeCursor({ up: last.upCount, at: last.createdAt.toISOString(), id: last.id }) : null,
  };
}

/** "Voir plus" on a profile page. Null when not found or not allowed. */
export async function getProfileComments(viewer: Viewer, facultyId: string, handle: string, query: ProfileCommentsQuery): Promise<ProfileCommentPage | null> {
  const [allowed, target] = await Promise.all([canSeeProfiles(viewer, facultyId), findTarget(handle)]);
  if (!allowed || !target) return null;
  return listProfileComments(viewer, await loadFaculty(facultyId), target.id, query);
}

/** The profile page. Null = 404 (unknown handle, deleted account, not allowed). */
export async function getProfilePage(viewer: Viewer, facultyId: string, handle: string, sort: CommentSort): Promise<ProfilePage | null> {
  const [allowed, target] = await Promise.all([canSeeProfiles(viewer, facultyId), findTarget(handle)]);
  if (!allowed || !target?.handle) return null;
  const faculty = await loadFaculty(facultyId);
  const [stats, firstPage, viewerTeam, reported] = await Promise.all([
    profileStats(target.id, facultyId),
    listProfileComments(viewer, faculty, target.id, { sort, cursor: null }),
    isTeamOf(viewer, facultyId),
    prisma.profileReport.count({ where: { profileUserId: target.id, userId: viewer.id, status: "OPEN" } }),
  ]);
  const card = await cardFor(viewer, { ...target, handle: target.handle }, faculty, stats);
  return {
    ...card,
    bio: target.bio,
    stats,
    firstPage,
    sort,
    canModerate: viewerTeam && target.role === "USER" && target.id !== viewer.id,
    hasUploadedPhoto: target.avatarKey !== null,
    reportedByMe: reported > 0,
  };
}

/** Name of a profile for the page title (only once access was checked by the page). */
export async function profileTitleName(handle: string): Promise<string | null> {
  const target = await findTarget(handle);
  return target ? publicIdentity(target).name : null;
}

// ------------------------------------------------------------
// My profile (/settings/profile)
// ------------------------------------------------------------

const MINE_SELECT = { ...IDENTITY_SELECT, handle: true, bio: true, displayNameChangedAt: true } as const;

function toMine(u: Prisma.UserGetPayload<{ select: typeof MINE_SELECT }>, now: Date): MyProfile {
  const identity = publicIdentity(u);
  return {
    handle: u.handle,
    accountName: u.name,
    displayName: u.displayName,
    renameAt: nextRenameAt(u.displayNameChangedAt, now)?.toISOString() ?? null,
    bio: u.bio,
    showFullName: u.showFullName,
    showGooglePhoto: u.showGooglePhoto,
    avatarUrl: identity.avatarUrl,
    googleImage: u.image,
    hasUploadedPhoto: u.avatarKey !== null,
    avatarClass: identity.avatarClass,
    uploadsEnabled: isPublicStorageConfigured(),
  };
}

export async function getMyProfile(userId: string, now = new Date()): Promise<MyProfile> {
  return toMine(await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: MINE_SELECT }), now);
}

/** /settings/profile: null when the account was deleted (the page signs the token out). */
export async function findMyProfile(userId: string, now = new Date()): Promise<MyProfile | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: MINE_SELECT });
  return user ? toMine(user, now) : null;
}

export type ProfileOutcome = { ok: true; profile: MyProfile } | { ok: false; error: string };

export interface ProfileInput {
  displayName: string;
  bio: string;
  showFullName: boolean;
}

export const RENAME_LOCKED = (until: Date) =>
  `Tu as changé ton nom récemment. Tu pourras le modifier à nouveau le ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Africa/Algiers" }).format(until)}.`;

/**
 * Nom affiché (once every 30 days; empty = back to the account name), bio, full-name switch.
 * The name is only checked and locked when it really changes.
 */
export async function updateProfile(userId: string, input: ProfileInput, now = new Date()): Promise<ProfileOutcome> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: MINE_SELECT });
  const data: Prisma.UserUpdateInput = { showFullName: input.showFullName };

  const wanted = cleanLine(input.displayName);
  const current = user.displayName ?? cleanLine(user.name ?? "");
  if (wanted !== current) {
    const lockedUntil = nextRenameAt(user.displayNameChangedAt, now);
    if (lockedUntil) return { ok: false, error: RENAME_LOCKED(lockedUntil) };
    if (wanted === "") {
      data.displayName = null;
    } else {
      const checked = checkDisplayName(wanted);
      if (!checked.ok) return checked;
      data.displayName = checked.value;
    }
    data.displayNameChangedAt = now;
  }

  const bio = checkBio(input.bio);
  if (!bio.ok) return bio;
  data.bio = bio.value || null;

  const updated = await prisma.user.update({ where: { id: userId }, data, select: MINE_SELECT });
  const handle = await ensureHandle(userId);
  return { ok: true, profile: toMine({ ...updated, handle }, now) };
}

export const UPLOADS_DISABLED = "L'envoi de photos n'est pas encore configuré.";

/** Uploaded photo: 256 × 256 PNG / WebP ≤ 300 KB (same checks as faculty emblems), public bucket. */
export async function uploadAvatar(userId: string, bytes: Uint8Array, now = new Date()): Promise<ProfileOutcome> {
  if (!isPublicStorageConfigured()) return { ok: false, error: UPLOADS_DISABLED };
  const check = checkEmblemBytes(bytes);
  if (!check.ok) return { ok: false, error: check.problem === "empty" ? "Choisis une photo." : EMBLEM_ERRORS[check.problem].replace("L'image", "La photo") };
  const key = avatarKeyFor(userId, createHash("sha256").update(bytes).digest("hex"), check.type.ext);
  const before = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { avatarKey: true } });
  if (before.avatarKey !== key) await putPublicObject(key, bytes, check.type.mime);
  await prisma.user.update({ where: { id: userId }, data: { avatarKey: key, showGooglePhoto: true } });
  if (before.avatarKey && before.avatarKey !== key) await deletePublicObject(before.avatarKey).catch((e) => console.error("[profile] old photo delete failed", e));
  await ensureHandle(userId);
  return { ok: true, profile: await getMyProfile(userId, now) };
}

/** "Utiliser ma photo Google" (`google`) or "Supprimer la photo" (`none`: initials). */
export async function removeAvatar(userId: string, mode: "google" | "none", now = new Date()): Promise<ProfileOutcome> {
  const before = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { avatarKey: true } });
  await prisma.user.update({ where: { id: userId }, data: { avatarKey: null, showGooglePhoto: mode === "google" } });
  if (before.avatarKey && isPublicStorageConfigured()) await deletePublicObject(before.avatarKey).catch((e) => console.error("[profile] photo delete failed", e));
  return { ok: true, profile: await getMyProfile(userId, now) };
}

// ------------------------------------------------------------
// Reports and moderation (§5)
// ------------------------------------------------------------

export type ReportProfileOutcome = { ok: true; already: boolean } | { ok: false; reason: "not-found" | "own" };

/** "Signaler le profil": one open report per student and profile; it lands in this faculty's inbox. */
export async function reportProfile(
  viewer: Viewer,
  facultyId: string,
  input: { handle: string; reason: ProfileReportReason; message: string | null },
): Promise<ReportProfileOutcome> {
  const [allowed, target] = await Promise.all([canSeeProfiles(viewer, facultyId), findTarget(input.handle)]);
  if (!allowed || !target) return { ok: false, reason: "not-found" };
  if (target.id === viewer.id) return { ok: false, reason: "own" };
  const added = await prisma.profileReport.createMany({
    data: [{ profileUserId: target.id, userId: viewer.id, facultyId, reason: input.reason, message: input.message?.trim() || null }],
    skipDuplicates: true,
  });
  return { ok: true, already: added.count === 0 };
}

/** Profiles with open reports sent from this faculty (inbox "Profils" tab). */
export async function countReportedProfiles(facultyId: string): Promise<number> {
  const rows = await prisma.profileReport.groupBy({ by: ["profileUserId"], where: { facultyId, status: "OPEN", profileUser: { role: "USER" } } });
  return rows.length;
}

/** Every reported profile, most reports first then waiting longest, with its reports (staff only). */
export async function listReportedProfiles(facultyId: string): Promise<ReportedProfile[]> {
  const reports = await prisma.profileReport.findMany({
    where: { facultyId, status: "OPEN", profileUser: { role: "USER" } },
    orderBy: { createdAt: "asc" },
    take: 500,
    select: {
      id: true,
      reason: true,
      message: true,
      createdAt: true,
      user: { select: { name: true, email: true } },
      profileUser: { select: { ...IDENTITY_SELECT, handle: true, bio: true } },
    },
  });
  const byProfile = new Map<string, ReportedProfile>();
  for (const r of reports) {
    const p = r.profileUser;
    if (!p.handle) continue;
    let item = byProfile.get(p.id);
    if (!item) {
      item = {
        ...publicIdentity(p),
        handle: p.handle,
        displayName: p.displayName,
        bio: p.bio,
        hasPhoto: p.avatarKey !== null || (p.image !== null && p.showGooglePhoto),
        reasons: {},
        oldestAt: r.createdAt.toISOString(),
        reports: [],
      };
      byProfile.set(p.id, item);
    }
    item.reasons[r.reason] = (item.reasons[r.reason] ?? 0) + 1;
    item.reports.push({ id: r.id, reason: r.reason, message: r.message, createdAt: r.createdAt.toISOString(), reporterName: r.user.name ?? r.user.email });
  }
  return [...byProfile.values()].sort((a, b) => b.reports.length - a.reports.length || a.oldestAt.localeCompare(b.oldestAt));
}

export const CANT_MODERATE_STAFF ="Le profil d'un membre de l'équipe ne peut pas être modéré ici.";
export const PROFILE_NOT_FOUND = "Ce profil n'existe plus.";
export const REPORTS_ALREADY_HANDLED = "Ces signalements ont déjà été traités. La liste a été mise à jour.";
export const NOTHING_TO_CLEAR ="Il n'y a rien à retirer : le profil a déjà été modifié. La page a été mise à jour.";

/**
 * Staff (admins; sub admins of the faculty): Retirer la photo, Réinitialiser le nom ("Étudiant
 * TachyQCM" and the 30-day lock), Effacer la bio, or Garder. The faculty's open reports on the
 * profile are closed (accepted, or rejected for Garder). One audit row (entity `user`, no faculty).
 */
export async function moderateProfile(actor: Viewer, facultyId: string, handle: string, action: ProfileModeration, now = new Date()): Promise<{ closed: number }> {
  await assertStaffFaculty(actor, facultyId);
  const target = await prisma.user.findUnique({ where: { handle }, select: { id: true, role: true, avatarKey: true, image: true, showGooglePhoto: true, displayName: true, bio: true } });
  if (!target) throw new AdminError(PROFILE_NOT_FOUND);
  if (target.role !== "USER") throw new AdminError(CANT_MODERATE_STAFF);

  type Snapshot = Record<string, string | boolean | null>;
  const change: { data: Prisma.UserUpdateInput; before: Snapshot; after: Snapshot } | null =
    action === "photo"
      ? target.avatarKey || (target.image && target.showGooglePhoto)
        ? { data: { avatarKey: null, showGooglePhoto: false }, before: { avatarKey: target.avatarKey, showGooglePhoto: target.showGooglePhoto }, after: { avatarKey: null, showGooglePhoto: false } }
        : null
      : action === "name"
        ? { data: { displayName: ANONYMOUS_NAME, displayNameChangedAt: now }, before: { displayName: target.displayName }, after: { displayName: ANONYMOUS_NAME } }
        : action === "bio"
          ? target.bio
            ? { data: { bio: null }, before: { bio: target.bio }, after: { bio: null } }
            : null
          : null;
  if (action !== "keep" && !change) throw new AdminError(NOTHING_TO_CLEAR);

  const closed = await prisma.$transaction(async (tx) => {
    if (change) await tx.user.update({ where: { id: target.id }, data: change.data, select: { id: true } });
    const result = await tx.profileReport.updateMany({
      where: { profileUserId: target.id, facultyId, status: "OPEN" },
      data: { status: action === "keep" ? "REJECTED" : "ACCEPTED", handledById: actor.id, handledAt: now },
    });
    if (action === "keep" && result.count === 0) throw new AdminError(REPORTS_ALREADY_HANDLED);
    await writeAudit(tx, {
      actorId: actor.id,
      action: "UPDATE",
      entityType: "user",
      entityId: target.id,
      before: change?.before ?? undefined,
      after: { ...(change?.after ?? {}), profileModeration: action, reports: result.count },
    });
    return result.count;
  });
  if (action === "photo" && target.avatarKey && isPublicStorageConfigured()) {
    await deletePublicObject(target.avatarKey).catch((e) => console.error("[profile] photo delete failed", e));
  }
  return { closed };
}
