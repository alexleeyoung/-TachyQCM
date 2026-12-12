import { subDays } from "date-fns";

import type { Prisma } from "../../src/generated/prisma/client";
import { findQuestion, type BuiltQuestion, type Content } from "./content";
import { DEMO_EMAIL_DOMAIN, type SeedContext } from "./context";
import type { People } from "./people";
import { newId } from "./random";

export interface Extras {
  favorites: Prisma.FavoriteCreateManyInput[];
  notes: Prisma.QuestionNoteCreateManyInput[];
  reports: Prisma.QuestionReportCreateManyInput[];
  auditLogs: Prisma.AuditLogCreateManyInput[];
  visits: Prisma.FacultyVisitCreateManyInput[];
  interests: Prisma.FacultyInterestCreateManyInput[];
  comments: Prisma.QuestionCommentCreateManyInput[];
  commentVotes: Prisma.CommentVoteCreateManyInput[];
}

/** A few comments with "Utile" votes on two Cardiologie questions (comments part 1); upCount = vote rows. */
function buildComments(content: Content, people: People, ctx: SeedContext) {
  const [first, second] = pick(content, "Cardiologie", 2);
  const student = (n: number) => people.students[n].id;
  const comments: Prisma.QuestionCommentCreateManyInput[] = [];
  const commentVotes: Prisma.CommentVoteCreateManyInput[] = [];
  const add = (questionId: string, userId: string, body: string, hoursAgo: number, voters: string[]) => {
    const id = newId();
    comments.push({ id, questionId, userId, body, upCount: voters.length, createdAt: subDays(ctx.now, hoursAgo / 24) });
    for (const voter of voters) commentVotes.push({ userId: voter, commentId: id, createdAt: subDays(ctx.now, hoursAgo / 48) });
  };
  add(first.id, student(0), "Piège classique : l'orthopnée oriente vers le cœur gauche, les œdèmes des membres inférieurs vers le cœur droit.", 72,
    [student(1), student(2), student(3), people.ids.demo]);
  add(first.id, student(1), "Tombé en 2023 P2 presque à l'identique, à bien retenir.", 30, [student(0)]);
  add(first.id, student(2), "Je me suis fait avoir sur la D, la formulation est ambiguë.", 5, []);
  add(second.id, people.ids.demo, "Voir le chapitre sur l'HTA du cours de sémiologie, tout y est.", 48, [student(0), student(4)]);
  return { comments, commentVotes };
}

/** demo@ last saw Alger 5 days ago (an exam was published since); 2 emails wait for Constantine. */
function buildFacultyRows(people: People, ctx: SeedContext) {
  const visits = [{ userId: people.ids.demo, facultyId: ctx.facultyIds.alger, lastSeenAt: subDays(ctx.now, 5) }];
  const interests = ["interet1", "interet2"].map((name, i) => ({
    id: newId(), facultyId: ctx.facultyIds.constantine, email: `${name}${DEMO_EMAIL_DOMAIN}`, createdAt: subDays(ctx.now, 10 - i),
  }));
  return { visits, interests };
}

const visible = (q: BuiltQuestion) => q.status === "PUBLISHED" && !q.deletedAt;

function pick(content: Content, moduleName: string, count: number, predicate: (q: BuiltQuestion) => boolean = () => true) {
  const found = content.questions.filter((q) => q.moduleName === moduleName && visible(q) && predicate(q)).slice(0, count);
  if (found.length < count) throw new Error(`Not enough questions in ${moduleName}`);
  return found;
}

function buildFavoritesAndNotes(content: Content, people: People, ctx: SeedContext) {
  const userId = people.ids.demo;
  // 8 favorites across 3 modules
  const favoriteQuestions = [...pick(content, "Cardiologie", 3), ...pick(content, "Pneumologie", 3), ...pick(content, "Pédiatrie", 2)];
  const favorites = favoriteQuestions.map((q, i) => ({ userId, questionId: q.id, createdAt: subDays(ctx.now, 20 - i) }));

  const note = (moduleName: string, start: string, text: string, daysAgo: number) => ({
    userId, questionId: findQuestion(content, moduleName, start).id, note: text, updatedAt: subDays(ctx.now, daysAgo),
  });
  const notes = [
    // On a question that is also a favorite
    note("Cardiologie", favoriteQuestions[0].statement,
      "Retenir : orthopnée + crépitants = cœur gauche ; hépatomégalie + turgescence jugulaire = cœur droit.", 18),
    note("Cardiologie", "L'hypertension artérielle est définie",
      "Retenir : HTA si PA ≥ 140/90 mmHg au cabinet, toujours confirmer en dehors (MAPA ou automesure).", 10),
    note("Pédiatrie", "Sont des vaccins vivants atténués",
      "Retenir : vaccins vivants = BCG, ROR, polio oral ; contre-indiqués si immunodépression ou grossesse.", 5),
  ];
  return { favorites, notes };
}

function buildReports(content: Content, people: People, ctx: SeedContext): Prisma.QuestionReportCreateManyInput[] {
  const { ids } = people;
  const [ownedBySub, rejectedTarget] = pick(content, "Cardiologie", 2, (q) => q.createdById === ids.subadmin);
  const [ownedBySub2] = pick(content, "Pneumologie", 1, (q) => q.createdById === ids.subadmin2);
  const [ownedByAdmin] = pick(content, "Pédiatrie", 1, (q) => q.createdById === ids.admin);
  const [fixedTarget] = pick(content, "Gastro-entérologie", 1, (q) => q.createdById === ids.admin);
  const student = (n: number) => people.students[n].id;
  const at = (days: number) => subDays(ctx.now, days);

  return [
    { id: newId(), userId: ids.demo, questionId: ownedBySub.id, reason: "WRONG_ANSWER", status: "OPEN", createdAt: at(3),
      message: "Je pense que la réponse C est aussi correcte d'après le cours." },
    { id: newId(), userId: student(0), questionId: ownedBySub2.id, reason: "TYPO", status: "OPEN", createdAt: at(2),
      message: "Faute de frappe dans la proposition B." },
    { id: newId(), userId: ids.expiring, questionId: ownedByAdmin.id, reason: "IMAGE_MISSING", status: "OPEN", createdAt: at(1),
      message: "La question semble faire référence à une image qui ne s'affiche pas." },
    { id: newId(), userId: student(1), questionId: fixedTarget.id, reason: "OUTDATED", status: "FIXED", createdAt: at(30),
      message: "Les recommandations ont changé depuis.", handledById: ids.admin, handledAt: at(27) },
    { id: newId(), userId: student(2), questionId: rejectedTarget.id, reason: "WRONG_ANSWER", status: "REJECTED", createdAt: at(15),
      message: "La correction me paraît fausse.", handledById: ids.subadmin, handledAt: at(14) },
  ];
}

function buildAuditLogs(content: Content, people: People, ctx: SeedContext): Prisma.AuditLogCreateManyInput[] {
  const { ids } = people;
  const at = (days: number) => subDays(ctx.now, days);
  const log = (actorId: string, action: Prisma.AuditLogCreateManyInput["action"], entityType: string, entityId: string,
    before: Prisma.InputJsonValue | undefined, after: Prisma.InputJsonValue | undefined, daysAgo: number) =>
    ({ id: newId(), actorId, action, entityType, entityId, before, after, createdAt: at(daysAgo) });

  const drafts = content.questions.filter((q) => q.status === "DRAFT").slice(0, 3);
  const sub2Questions = content.questions.filter((q) => visible(q) && q.createdById === ids.subadmin2 && q.explanation).slice(0, 4);
  const subQuestions = content.questions.filter((q) => visible(q) && q.createdById === ids.subadmin).slice(0, 4);
  const deleted = content.questions.filter((q) => q.deletedAt);
  const subadmin2 = people.users.find((u) => u.id === ids.subadmin2)!;

  return [
    log(ids.admin, "UPDATE", "user", ids.subadmin2, { role: "USER" }, { role: "SUB_ADMIN", email: subadmin2.email }, 200),
    log(ids.admin, "CREATE", "approval_code_batch", "Seed – Rentrée 2026 – 3A", undefined,
      { batchLabel: "Seed – Rentrée 2026 – 3A", studyYear: "3a", count: 10 }, 15),
    ...drafts.map((q, i) => log(ids.subadmin, "CREATE", "question", q.id, undefined,
      { statement: q.statement, questionType: q.type, status: "DRAFT" }, 12 - i)),
    log(ids.subadmin2, "CREATE", "question", sub2Questions[0].id, undefined,
      { statement: sub2Questions[0].statement, questionType: sub2Questions[0].type, status: "DRAFT" }, 60),
    ...sub2Questions.slice(1, 4).map((q, i) => log(ids.subadmin2, "UPDATE", "question", q.id,
      { explanation: null }, { explanation: q.explanation }, 40 - i * 5)),
    ...subQuestions.map((q, i) => log(ids.admin, "PUBLISH", "question", q.id, { status: "DRAFT" }, { status: "PUBLISHED" }, 50 - i * 3)),
    ...deleted.map((q) => log(ids.admin, "DELETE", "question", q.id, { deletedAt: null }, { deletedAt: q.deletedAt!.toISOString() }, 2)),
  ];
}

export function buildExtras(content: Content, people: People, ctx: SeedContext): Extras {
  return {
    ...buildFavoritesAndNotes(content, people, ctx),
    reports: buildReports(content, people, ctx),
    auditLogs: buildAuditLogs(content, people, ctx),
    ...buildFacultyRows(people, ctx),
    ...buildComments(content, people, ctx),
  };
}
