// "Session par examen" checks: npm run exam-sessions:check
//
// Calls the real src/server code against the seeded dev branch (run
// `npm run seed:demo` first): exam catalog counts, BY_EXAM session order,
// clinical cases whole, SessionExam rows, the player opening it, refusals.
// Every session it creates is deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { prisma } from "@/lib/prisma";
import { MAX_SESSION_EXAMS, createExamSessionSchema, type CreateExamSessionInput } from "@/lib/validations/session";
import { getAccessibleStudyYearIds } from "@/server/access";
import { getPlayerData } from "@/server/player";
import { createExamSession } from "@/server/sessions";
// `use cache` only works inside Next: load the catalog uncached here
import { loadYearExams } from "@/server/structure";

const DEMO_EMAIL = "demo@tachyqcm.test";
let failures = 0;
const created: string[] = [];

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

function input(yearId: string, examIds: string[], over: Partial<CreateExamSessionInput> = {}): CreateExamSessionInput {
  return { yearId, examIds, name: "", timing: "PRACTICE", timeLimitMinutes: null, ...over };
}

async function create(userId: string, value: CreateExamSessionInput) {
  const result = await createExamSession(userId, value);
  if (result.ok) created.push(result.sessionId);
  return result;
}

/** Expected session order, computed independently: exams in order, then the exam's own order. */
async function expectedQuestionIds(examIds: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const examId of examIds) {
    const questions = await prisma.question.findMany({
      where: { examId, status: "PUBLISHED", deletedAt: null },
      select: { id: true, position: true, clinicalCase: { select: { position: true } } },
    });
    questions.sort(
      (a, b) =>
        (a.clinicalCase?.position ?? a.position) - (b.clinicalCase?.position ?? b.position) ||
        (a.clinicalCase ? a.position : 0) - (b.clinicalCase ? b.position : 0) ||
        a.id.localeCompare(b.id),
    );
    ids.push(...questions.map((q) => q.id));
  }
  return ids;
}

async function sessionQuestionIds(sessionId: string): Promise<string[]> {
  const rows = await prisma.sessionQuestion.findMany({ where: { sessionId }, orderBy: { position: "asc" }, select: { questionId: true } });
  return rows.map((r) => r.questionId);
}

async function checkCatalog(yearId: string) {
  console.log("Exam catalog");
  const catalog = await loadYearExams(yearId);
  expect("the year has exams", catalog.length > 0, String(catalog.length));

  const real = await prisma.question.groupBy({
    by: ["examId"],
    where: { status: "PUBLISHED", deletedAt: null, exam: { module: { studyYearId: yearId } } },
    _count: { _all: true },
  });
  const realCounts = new Map(real.map((r) => [r.examId, r._count._all]));
  expect(
    "question counts = published, non-deleted questions",
    catalog.every((e) => realCounts.get(e.id) === e.questionCount),
  );
  expect("exams without published questions are hidden", catalog.length === realCounts.size, `${catalog.length} vs ${realCounts.size}`);
  expect(
    "type counts add up to the question count",
    catalog.every((e) => Object.values(e.typeCounts).reduce((n, c) => n + c, 0) === e.questionCount),
  );
  expect("clinical cases counted", catalog.some((e) => e.caseCount > 0 && e.typeCounts.CAS_CLINIQUE > 0));
  expect("course ids listed", catalog.every((e) => e.courseIds.length > 0));
  expect(
    "newest exams first",
    catalog.every((e, i) => i === 0 || catalog[i - 1].examYear >= e.examYear),
  );
  return catalog;
}

async function main() {
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_EMAIL }, select: { id: true } });
  const year3a = await prisma.studyYear.findUniqueOrThrow({ where: { slug: "3a" }, select: { id: true } });
  expect("demo@ can open 3ème année", (await getAccessibleStudyYearIds(demo.id)).includes(year3a.id));

  const catalog = await checkCatalog(year3a.id);
  const withCase = catalog.find((e) => e.caseCount > 0);
  const others = catalog.filter((e) => e.id !== withCase?.id);
  if (!withCase || others.length < 2) throw new Error("Demo exams missing: run npm run seed:demo");

  console.log("Session from one exam");
  const single = await create(demo.id, input(year3a.id, [withCase.id]));
  if (single.ok) {
    const s = await prisma.studySession.findUniqueOrThrow({
      where: { id: single.sessionId },
      select: { name: true, mode: true, shuffle: true, questionsCount: true, examYearFrom: true, examYearTo: true, exams: { select: { examId: true } } },
    });
    const ids = await sessionQuestionIds(single.sessionId);
    expect("BY_EXAM, not shuffled", s.mode === "BY_EXAM" && !s.shuffle);
    expect(`questionsCount = catalog count (${withCase.questionCount})`, s.questionsCount === withCase.questionCount && ids.length === s.questionsCount);
    expect("questions in exam order, clinical case whole and in order", ids.join() === (await expectedQuestionIds([withCase.id])).join());
    expect("one SessionExam row", s.exams.length === 1 && s.exams[0].examId === withCase.id);
    expect("exam-year range = the exam's year", s.examYearFrom === withCase.examYear && s.examYearTo === withCase.examYear);
    expect("generated name", s.name.length > 0 && s.name.includes(String(withCase.examYear)), s.name);

    const load = await getPlayerData(demo.id, single.sessionId, null);
    expect("the player opens it at question 1", load.status === "ok" && load.data.startPosition === 1 && load.data.questions.length > 0);
  } else expect("single-exam session created", false, single.reason);

  console.log("Session from several exams, in the chosen order");
  const chosen = [others[1].id, withCase.id, others[0].id];
  const multi = await create(demo.id, input(year3a.id, chosen, { timing: "EXAM", timeLimitMinutes: 120, name: "Check – plusieurs examens" }));
  if (multi.ok) {
    const s = await prisma.studySession.findUniqueOrThrow({
      where: { id: multi.sessionId },
      select: { timing: true, timeLimitMinutes: true, questionsCount: true, exams: { select: { examId: true } } },
    });
    const expected = await expectedQuestionIds(chosen);
    expect("questions follow the chosen exam order", (await sessionQuestionIds(multi.sessionId)).join() === expected.join());
    expect("questionsCount = sum of the exams", s.questionsCount === expected.length);
    expect("three SessionExam rows", s.exams.length === 3 && chosen.every((id) => s.exams.some((e) => e.examId === id)));
    expect("exam mode and time saved", s.timing === "EXAM" && s.timeLimitMinutes === 120);

    const again = await create(demo.id, input(year3a.id, chosen, { name: "Check – plusieurs examens" }));
    if (again.ok) {
      const name = (await prisma.studySession.findUniqueOrThrow({ where: { id: again.sessionId }, select: { name: true } })).name;
      expect("a taken name gets ' (2)'", name === "Check – plusieurs examens (2)", name);
    }
  } else expect("multi-exam session created", false, multi.reason);

  console.log("Refusals");
  const otherYearExam = await prisma.exam.findFirstOrThrow({ where: { module: { studyYearId: { not: year3a.id } } }, select: { id: true } });
  const mixed = await createExamSession(demo.id, input(year3a.id, [withCase.id, otherYearExam.id]));
  expect("an exam of another year is refused", !mixed.ok && mixed.reason === "exams");

  const unknown = await createExamSession(demo.id, input(year3a.id, ["not-an-exam"]));
  expect("an unknown exam is refused", !unknown.ok && unknown.reason === "exams");

  const emptyExam = await prisma.exam.findFirst({
    where: { module: { studyYearId: year3a.id }, questions: { none: { status: "PUBLISHED", deletedAt: null } } },
    select: { id: true },
  });
  if (emptyExam) {
    const empty = await createExamSession(demo.id, input(year3a.id, [emptyExam.id]));
    expect("an exam without published questions → nothing created", !empty.ok && empty.reason === "empty");
  } else console.log("  – no 3A exam without published questions in the seed: 'empty' not exercised");

  const tooMany = Array.from({ length: MAX_SESSION_EXAMS + 1 }, (_, i) => `exam${i}`);
  expect(`${MAX_SESSION_EXAMS + 1} exams refused by validation`, !createExamSessionSchema.safeParse(input(year3a.id, tooMany)).success);
  expect("no exam refused by validation", !createExamSessionSchema.safeParse(input(year3a.id, [])).success);

  const students = await prisma.user.findMany({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  let lockedChecked = false;
  for (const s of students) {
    if ((await getAccessibleStudyYearIds(s.id)).includes(year3a.id)) continue;
    const locked = await createExamSession(s.id, input(year3a.id, [withCase.id]));
    expect("a year without subscription is refused", !locked.ok && locked.reason === "year");
    lockedChecked = true;
    break;
  }
  expect("found a student without 3ème année to test the lock", lockedChecked);
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    if (created.length > 0) {
      await prisma.studySession.deleteMany({ where: { id: { in: created } } });
      console.log(`\nCleaned up ${created.length} test sessions.`);
    }
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll exam-session checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
