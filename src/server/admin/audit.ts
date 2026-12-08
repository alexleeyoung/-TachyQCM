import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { AdminError } from "@/lib/admin/action-result";
import {
  AUDIT_PAGE_SIZE,
  ENTITY_HISTORY_LIMIT,
  auditEntityLink,
  collectAuditRefs,
  emptyNames,
  pageOf,
  summarizeAudit,
  type AuditFilters,
  type AuditState,
} from "@/lib/admin/audit";
import { excerpt } from "@/lib/admin/exams";
import { algiersDayEnd, algiersDayStart } from "@/lib/admin/question-bank";
import { levelShort } from "@/lib/faculty/labels";
import { prisma } from "@/lib/prisma";
import { examLabel } from "@/lib/sessions/exams";
import type { AuditActionName, AuditEntryDetail, AuditFilterOptions, AuditListItem, AuditNames, AuditPage, AuditRow } from "@/types/admin-audit";

// Audit log (admin part 13): read only. Every page is one indexed query (newest first,
// keyset cursor) plus a few small queries for the labels of what its rows name.

const ROW_SELECT = {
  id: true,
  createdAt: true,
  actorId: true,
  action: true,
  entityType: true,
  entityId: true,
  facultyId: true,
  before: true,
  after: true,
  actor: { select: { id: true, name: true, email: true, image: true } },
} as const satisfies Prisma.AuditLogSelect;

type LoadedRow = Prisma.AuditLogGetPayload<{ select: typeof ROW_SELECT }>;

function toRow(r: LoadedRow): AuditRow {
  return {
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    actorId: r.actorId,
    action: r.action as AuditActionName,
    entityType: r.entityType,
    entityId: r.entityId,
    facultyId: r.facultyId,
    before: r.before,
    after: r.after,
  };
}

export function auditWhere(filters: AuditFilters): Prisma.AuditLogWhereInput {
  const and: Prisma.AuditLogWhereInput[] = [];
  if (filters.entityId) and.push({ entityId: filters.entityId });
  if (filters.facultyIds.length > 0 || filters.noFaculty) {
    and.push({
      OR: [...(filters.facultyIds.length > 0 ? [{ facultyId: { in: filters.facultyIds } }] : []), ...(filters.noFaculty ? [{ facultyId: null }] : [])],
    });
  }
  if (filters.actorIds.length > 0) and.push({ actorId: { in: filters.actorIds } });
  if (filters.actions.length > 0) and.push({ action: { in: filters.actions } });
  if (filters.types.length > 0) and.push({ entityType: { in: filters.types } });
  if (filters.from) and.push({ createdAt: { gte: algiersDayStart(filters.from) } });
  if (filters.to) and.push({ createdAt: { lt: algiersDayEnd(filters.to) } });
  return and.length > 0 ? { AND: and } : {};
}

/** One page, newest first; reads one row more to know whether an older page exists. */
export async function listAuditLogs(state: AuditState, size: number = AUDIT_PAGE_SIZE): Promise<AuditPage> {
  const where = auditWhere(state.filters);
  const { cursor } = state;
  const rows = await prisma.auditLog.findMany({
    where: cursor
      ? { AND: [where, { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] }] }
      : where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: size + 1,
    select: ROW_SELECT,
  });
  const page = pageOf(rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })), size);
  const loaded = rows.slice(0, page.items.length);
  const names = await resolveAuditNames(loaded.map(toRow));
  return { items: loaded.map((r) => toItem(r, names)), nextCursor: page.nextCursor };
}

function toItem(r: LoadedRow, names: AuditNames): AuditListItem {
  const row = toRow(r);
  const faculty = r.facultyId ? names.faculties[r.facultyId] : undefined;
  return {
    id: r.id,
    createdAt: row.createdAt,
    action: row.action,
    entityType: r.entityType,
    entityId: r.entityId,
    faculty: faculty ? { name: faculty.name, color: faculty.color } : null,
    actor: r.actor,
    summary: summarizeAudit(row, names),
  };
}

/** The diff sheet: the row, its labels and a link to the entity when it still exists. */
export async function getAuditEntry(id: string): Promise<AuditEntryDetail> {
  const r = await prisma.auditLog.findUnique({ where: { id }, select: ROW_SELECT });
  if (!r) throw new AdminError("Entrée introuvable.");
  const row = toRow(r);
  const names = await resolveAuditNames([row]);
  return { ...toItem(r, names), before: r.before, after: r.after, names, link: auditEntityLink(row, names) };
}

/**
 * "Historique" card: the latest changes of one entity (several types for a question and its
 * reports). `facultyId` for ids only unique within a faculty (code batch labels).
 */
export async function getEntityHistory(
  types: readonly string[],
  entityId: string,
  options: { facultyId?: string; limit?: number } = {},
): Promise<AuditListItem[]> {
  const { facultyId, limit = ENTITY_HISTORY_LIMIT } = options;
  const rows = await prisma.auditLog.findMany({
    where: { entityId, entityType: { in: [...types] }, ...(facultyId ? { facultyId } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    select: ROW_SELECT,
  });
  const names = await resolveAuditNames(rows.map(toRow));
  return rows.map((r) => toItem(r, names));
}

/** Faculties (hidden ones too) and the staff accounts, for the filters. */
export async function getAuditFilterOptions(): Promise<AuditFilterOptions> {
  const [faculties, actors] = await Promise.all([
    prisma.faculty.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    prisma.user.findMany({
      where: { role: { in: ["ADMIN", "SUB_ADMIN"] } },
      orderBy: [{ name: "asc" }, { email: "asc" }],
      select: { id: true, name: true, email: true },
    }),
  ]);
  return {
    faculties: faculties.map((f) => ({ id: f.id, label: f.name })),
    actors: actors.map((u) => ({ id: u.id, label: u.name ?? u.email })),
  };
}

// ------------------------------------------------------------
// Labels of what the rows name (two rounds of small queries)
// ------------------------------------------------------------

const ids = (set: Set<string>) => [...set];

export async function resolveAuditNames(rows: readonly AuditRow[]): Promise<AuditNames> {
  const names = emptyNames();
  if (rows.length === 0) return names;
  const refs = collectAuditRefs(rows);

  const [faculties, levels, questions, cases, imports, proofs, subscriptions, courses, modules] = await Promise.all([
    prisma.faculty.findMany({ select: { id: true, name: true, slug: true, color: true } }),
    prisma.studyYear.findMany({ select: { id: true, name: true, slug: true } }),
    refs.questions.size > 0
      ? prisma.question.findMany({ where: { id: { in: ids(refs.questions) } }, select: { id: true, statement: true, examId: true, deletedAt: true } })
      : [],
    refs.cases.size > 0 ? prisma.clinicalCase.findMany({ where: { id: { in: ids(refs.cases) } }, select: { id: true, examId: true, deletedAt: true } }) : [],
    refs.imports.size > 0 ? prisma.questionImport.findMany({ where: { id: { in: ids(refs.imports) } }, select: { id: true, fileName: true, examId: true } }) : [],
    refs.proofs.size > 0 ? prisma.paymentProof.findMany({ where: { id: { in: ids(refs.proofs) } }, select: { id: true, userId: true, facultyYearId: true } }) : [],
    refs.subscriptions.size > 0
      ? prisma.subscription.findMany({ where: { id: { in: ids(refs.subscriptions) } }, select: { id: true, userId: true, facultyYearId: true } })
      : [],
    refs.courses.size > 0 ? prisma.course.findMany({ where: { id: { in: ids(refs.courses) } }, select: { id: true, name: true, moduleId: true } }) : [],
    refs.modules.size > 0 ? prisma.module.findMany({ where: { id: { in: ids(refs.modules) } }, select: { id: true, name: true, facultyYearId: true } }) : [],
  ]);

  for (const f of faculties) names.faculties[f.id] = { name: f.name, slug: f.slug, color: f.color };
  for (const l of levels) names.studyYears[l.id] = { name: l.name, short: levelShort(l) };
  for (const q of questions) {
    names.questions[q.id] = { excerpt: excerpt(q.statement, 80), examId: q.examId, deleted: q.deletedAt !== null };
    refs.exams.add(q.examId);
  }
  for (const c of cases) {
    names.cases[c.id] = { examId: c.examId, deleted: c.deletedAt !== null };
    refs.exams.add(c.examId);
  }
  for (const i of imports) {
    names.imports[i.id] = { fileName: i.fileName, examId: i.examId };
    refs.exams.add(i.examId);
  }
  for (const p of proofs) {
    names.proofs[p.id] = { userId: p.userId, facultyYearId: p.facultyYearId };
    refs.facultyYears.add(p.facultyYearId);
    if (p.userId) refs.users.add(p.userId);
  }
  for (const s of subscriptions) {
    names.subscriptions[s.id] = { userId: s.userId, facultyYearId: s.facultyYearId };
    refs.facultyYears.add(s.facultyYearId);
    refs.users.add(s.userId);
  }
  for (const c of courses) names.courses[c.id] = { name: c.name, moduleId: c.moduleId };
  for (const m of modules) {
    names.modules[m.id] = { name: m.name, facultyYearId: m.facultyYearId };
    refs.facultyYears.add(m.facultyYearId);
  }

  const [exams, users, years] = await Promise.all([
    refs.exams.size > 0
      ? prisma.exam.findMany({
          where: { id: { in: ids(refs.exams) } },
          select: { id: true, kind: true, examYear: true, period: true, module: { select: { name: true, facultyYear: { select: { facultyId: true } } } } },
        })
      : [],
    refs.users.size > 0 ? prisma.user.findMany({ where: { id: { in: ids(refs.users) } }, select: { id: true, name: true, email: true } }) : [],
    refs.facultyYears.size > 0
      ? prisma.facultyYear.findMany({
          where: { id: { in: ids(refs.facultyYears) } },
          select: { id: true, facultyId: true, studyYearId: true },
        })
      : [],
  ]);

  for (const e of exams) {
    names.exams[e.id] = { label: examLabel({ ...e, moduleName: e.module.name }), facultyId: e.module.facultyYear.facultyId };
  }
  for (const u of users) names.users[u.id] = { label: u.name ?? u.email, email: u.email };
  const deleted = await deletedSnapshots(rows, names, refs);
  for (const y of years) addYear(names, y.id, y.facultyId, y.studyYearId, false);
  for (const y of deleted.years) addYear(names, y.id, y.facultyId, y.studyYearId, true);
  return names;
}

function addYear(names: AuditNames, id: string, facultyId: string, studyYearId: string, isDeleted: boolean) {
  names.facultyYears[id] = {
    level: names.studyYears[studyYearId]?.short ?? "un niveau",
    facultyId,
    facultyName: names.faculties[facultyId]?.name ?? "une faculté supprimée",
    ...(isDeleted ? { deleted: true } : {}),
  };
}

type Snapshot = { entity_type: string; entity_id: string; before: unknown; after: unknown };

const field = (s: Snapshot, key: string): string | null => {
  for (const side of [s.after, s.before]) {
    if (side && typeof side === "object" && !Array.isArray(side)) {
      const value = (side as Record<string, unknown>)[key];
      if (typeof value === "string") return value;
    }
  }
  return null;
};

/**
 * Faculties, faculty years, modules and courses deleted since: their name (or level and
 * faculty) is read back from their own latest audit row that carries it, so older rows keep
 * saying "Constantine" instead of "une faculté supprimée". Faculties are filled in `names`
 * at once; years are returned (their faculty must be known first).
 */
async function deletedSnapshots(rows: readonly AuditRow[], names: AuditNames, refs: ReturnType<typeof collectAuditRefs>) {
  const faculties = new Set<string>();
  for (const row of rows) {
    if (row.facultyId) faculties.add(row.facultyId);
    if (row.entityType === "faculty") faculties.add(row.entityId);
    for (const side of [row.before, row.after]) {
      if (side && typeof side === "object" && !Array.isArray(side)) {
        for (const key of ["facultyId", "sourceFacultyId"]) {
          const value = (side as Record<string, unknown>)[key];
          if (typeof value === "string") faculties.add(value);
        }
      }
    }
  }
  const missing = {
    faculty: [...faculties].filter((id) => !names.faculties[id]),
    faculty_year: [...refs.facultyYears].filter((id) => !names.facultyYears[id]),
    module: [...refs.modules].filter((id) => !names.modules[id]),
    course: [...refs.courses].filter((id) => !names.courses[id]),
  };
  const years: { id: string; facultyId: string; studyYearId: string }[] = [];
  if (Object.values(missing).every((ids) => ids.length === 0)) return { years };

  // The newest row of each entity that still has its name (or, for a year, its faculty and level)
  const snapshots = await prisma.$queryRaw<Snapshot[]>`
    SELECT DISTINCT ON (entity_type, entity_id) entity_type, entity_id, before, after
    FROM audit_logs
    WHERE ((entity_type = 'faculty' AND entity_id = ANY(${missing.faculty}::text[]))
        OR (entity_type = 'module' AND entity_id = ANY(${missing.module}::text[]))
        OR (entity_type = 'course' AND entity_id = ANY(${missing.course}::text[]))
        OR (entity_type = 'faculty_year' AND entity_id = ANY(${missing.faculty_year}::text[])))
      AND CASE WHEN entity_type = 'faculty_year'
               THEN COALESCE(after ->> 'studyYearId', before ->> 'studyYearId') IS NOT NULL
               ELSE COALESCE(after ->> 'name', before ->> 'name') IS NOT NULL END
    ORDER BY entity_type, entity_id, created_at DESC`;

  for (const s of snapshots) {
    const name = field(s, "name");
    if (s.entity_type === "faculty" && name) {
      names.faculties[s.entity_id] = { name, slug: field(s, "slug") ?? "", color: field(s, "color") ?? "grey", deleted: true };
    } else if (s.entity_type === "module" && name) {
      names.modules[s.entity_id] = { name, facultyYearId: field(s, "facultyYearId") ?? "", deleted: true };
    } else if (s.entity_type === "course" && name) {
      names.courses[s.entity_id] = { name, moduleId: field(s, "moduleId") ?? "", deleted: true };
    } else if (s.entity_type === "faculty_year") {
      const facultyId = field(s, "facultyId");
      const studyYearId = field(s, "studyYearId");
      if (facultyId && studyYearId) years.push({ id: s.entity_id, facultyId, studyYearId });
    }
  }
  return { years };
}
