// Clinical cases, exam ordering and images checks: npm run admin-cases:check
//
// Calls the real services against the seeded dev branch (refused anywhere else, like the
// demo seed). Seeded content is never changed: the script builds its own fixture (a
// temporary module in Alger 3A with two exams), then types a whole exam with cases and
// checks: positions stay 1…n after every move (blocks and inside each case), the student
// order (cases whole, drafts left out), existing sessions untouched by a reorder,
// "Mettre dans un cas…" / "Sortir du cas" (same exam only), case delete rules (refused
// with questions, soft when deleted questions point to it), image URL checks, audit rows
// with their faculty, and that another faculty reaches nothing. It deletes what it created.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { isCompact } from "@/lib/admin/ordering";
import { emptyForm, type QuestionFormValues } from "@/lib/admin/question-form";
import { prisma } from "@/lib/prisma";
import { caseFieldsSchema } from "@/lib/validations/admin/cases";
import { questionFieldsSchema } from "@/lib/validations/admin/question";
import * as cases from "@/server/admin/cases";
import * as images from "@/server/admin/images";
import * as ordering from "@/server/admin/ordering";
import * as questions from "@/server/admin/questions";
import { listExamQuestionIds } from "@/server/session-questions";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const PREFIX = "Check cases – ";
let failures = 0;
const startedAt = new Date();
// The URL check needs a public base; uploads themselves are only tried when R2 is configured
process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||= "https://check.invalid";
const BASE = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;

let facultyId = "";
let otherFacultyId = "";

type Actor = questions.Actor;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function refused(promise: Promise<unknown>, message: string): Promise<boolean> {
  try {
    await promise;
    return false;
  } catch (error) {
    return error instanceof Error && error.message.includes(message);
  }
}

function values(courseId: string, statement: string, patch: Partial<QuestionFormValues> = {}) {
  return questionFieldsSchema.parse({ ...emptyForm(), courseId, statement, options: [{ text: "Oui", isCorrect: true }, { text: "Non", isCorrect: false }], ...patch });
}

const caseValues = (statement: string, patch: { imageUrl?: string; imageAlt?: string } = {}) => caseFieldsSchema.parse({ statement, ...patch });

async function fixture(yearId: string) {
  const m = await prisma.module.create({ data: { facultyYearId: yearId, name: `${PREFIX}module`, sortOrder: 999 }, select: { id: true } });
  const c1 = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}cardio` }, select: { id: true } });
  const c2 = await prisma.course.create({ data: { moduleId: m.id, name: `${PREFIX}pneumo`, sortOrder: 1 }, select: { id: true } });
  const exam = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2002, period: "P1" }, select: { id: true } });
  const other = await prisma.exam.create({ data: { moduleId: m.id, kind: "EXTERNAT", examYear: 2002, period: "P2" }, select: { id: true } });
  return { examId: exam.id, otherExamId: other.id, course1: c1.id, course2: c2.id };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

/** Blocks 1…n and each case's questions 1…k (live rows only). */
async function compact(examId: string): Promise<boolean> {
  const [qs, cs] = await Promise.all([
    prisma.question.findMany({ where: { examId, deletedAt: null }, select: { position: true, clinicalCaseId: true } }),
    prisma.clinicalCase.findMany({ where: { examId, deletedAt: null }, select: { id: true, position: true } }),
  ]);
  const blocks = [...qs.filter((q) => !q.clinicalCaseId).map((q) => q.position), ...cs.map((c) => c.position)];
  return isCompact(blocks) && cs.every((c) => isCompact(qs.filter((q) => q.clinicalCaseId === c.id).map((q) => q.position)));
}

/** Exam order as the admin outline shows it: "q:<statement>" or "case:<n>[…]". */
async function outline(examId: string): Promise<string> {
  const loaded = await ordering.loadLayout(prisma, examId);
  const names = new Map((await prisma.question.findMany({ where: { examId }, select: { id: true, statement: true } })).map((q) => [q.id, q.statement.slice(0, 2)]));
  const caseNames = new Map((await prisma.clinicalCase.findMany({ where: { examId }, select: { id: true, statement: true } })).map((c) => [c.id, c.statement.slice(0, 2)]));
  return loaded.layout.blocks
    .map((b) => (b.kind === "question" ? names.get(b.id) : `${caseNames.get(b.id)}[${loaded.layout.caseQuestions[b.id].map((id) => names.get(id)).join(" ")}]`))
    .join(" ");
}

interface Ids {
  q1: string;
  q2: string;
  caseA: string;
  a1: string;
  a2: string;
  caseB: string;
  b1: string;
}

async function checkTyping(admin: Actor, f: Fixture): Promise<Ids> {
  console.log("Typing a whole exam with cases");
  const create = async (statement: string, patch: Partial<QuestionFormValues> = {}, caseId: string | null = null, course = f.course1) => {
    const r = await questions.createQuestion(admin, facultyId, f.examId, values(course, statement, patch), new Date(), caseId);
    if (!r.ok) throw new Error("create failed");
    return r.id;
  };
  const q1 = await create("Q1 question standalone, assez longue", { status: "PUBLISHED" });
  const caseA = (await cases.createCase(admin, facultyId, f.examId, caseValues("CA Un homme de 54 ans, tabagique, consulte…"))).id;
  const a1 = await create("A1 premier examen à demander ?", { status: "PUBLISHED" }, caseA);
  const a2 = await create("A2 diagnostic le plus probable ?", {}, caseA, f.course2); // draft, another course of the module
  const q2 = await create("Q2 seconde question standalone", { status: "PUBLISHED" });
  const caseB = (await cases.createCase(admin, facultyId, f.examId, caseValues("CB Une femme de 30 ans, enceinte…"))).id;
  const b1 = await create("B1 conduite à tenir ?", { status: "PUBLISHED" }, caseB);

  expect("order as typed", (await outline(f.examId)) === "Q1 CA[A1 A2] Q2 CB[B1]", await outline(f.examId));
  expect("positions 1…n", await compact(f.examId));

  const editor = await cases.getCaseEditor(admin, facultyId, caseA);
  expect("case page: number, questions in order, mixed counts", editor?.clinicalCase?.number === 1 && editor.clinicalCase.questions.map((q) => q.id).join() === [a1, a2].join() && editor.clinicalCase.published === 1 && editor.clinicalCase.drafts === 1);
  expect("case page: exam numbers follow the exam order", editor?.clinicalCase?.questions.map((q) => q.number).join() === "2,3");
  const inCase = await questions.getQuestionForEdit(admin, facultyId, a1);
  expect("question editor: case shown, mixed, next stays in the case", inCase?.clinicalCase?.id === caseA && inCase.clinicalCase.mixed && inCase.question?.numberInCase === 1 && inCase.question.nextQuestionId === a2);
  const last = await questions.getQuestionForEdit(admin, facultyId, a2);
  expect("last question of a case: no next (a new one in the case)", last?.question?.nextQuestionId === null);
  const fresh = await questions.getNewQuestionEditor(admin, facultyId, f.examId, caseB);
  expect("new question in case B: its exam number", fresh?.clinicalCase?.nextNumber === 6, String(fresh?.clinicalCase?.nextNumber));

  const student = await listExamQuestionIds([f.examId]);
  expect("students get cases whole in order, drafts left out", student.join() === [q1, a1, q2, b1].join());
  return { q1, q2, caseA, a1, a2, caseB, b1 };
}

async function checkMoves(admin: Actor, f: Fixture, ids: Ids, studentId: string, yearId: string) {
  console.log("Moves");
  // A session created before the reorder keeps its own positions
  const session = await prisma.studySession.create({
    data: {
      userId: studentId,
      facultyYearId: yearId,
      name: `${PREFIX}session`,
      mode: "BY_EXAM",
      questionsCount: 2,
      questions: { create: [{ questionId: ids.q1, position: 1 }, { questionId: ids.a1, position: 2 }] },
    },
    select: { id: true },
  });

  await ordering.moveBlock(admin, facultyId, f.examId, { kind: "case", id: ids.caseB }, 1);
  expect("case B moved first (↑ to 1)", (await outline(f.examId)) === "CB[B1] Q1 CA[A1 A2] Q2", await outline(f.examId));
  expect("positions 1…n", await compact(f.examId));
  await ordering.moveBlock(admin, facultyId, f.examId, { kind: "question", id: ids.q1 }, 99);
  expect("'Déplacer en position' 99 = last", (await outline(f.examId)) === "CB[B1] CA[A1 A2] Q2 Q1", await outline(f.examId));
  await ordering.moveInCase(admin, facultyId, ids.caseA, ids.a2, 1);
  expect("inside the case (A2 first)", (await outline(f.examId)) === "CB[B1] CA[A2 A1] Q2 Q1", await outline(f.examId));

  await ordering.moveQuestionToCase(admin, facultyId, ids.q2, ids.caseB);
  expect("'Mettre dans un cas' → end of case B", (await outline(f.examId)) === "CB[B1 Q2] CA[A2 A1] Q1", await outline(f.examId));
  await ordering.moveQuestionToCase(admin, facultyId, ids.a1, null);
  expect("'Sortir du cas' → right after its case", (await outline(f.examId)) === "CB[B1 Q2] CA[A2] A1 Q1", await outline(f.examId));
  await ordering.moveQuestionToCase(admin, facultyId, ids.q2, ids.caseA);
  expect("across cases (Q2 from B to A)", (await outline(f.examId)) === "CB[B1] CA[A2 Q2] A1 Q1", await outline(f.examId));
  expect("positions 1…n after every move", await compact(f.examId));
  expect("student order follows", (await listExamQuestionIds([f.examId])).join() === [ids.b1, ids.q2, ids.a1, ids.q1].join());

  const kept = await prisma.sessionQuestion.findMany({ where: { sessionId: session.id }, orderBy: { position: "asc" }, select: { questionId: true, position: true } });
  expect("existing session unchanged", kept.map((k) => `${k.position}:${k.questionId}`).join() === `1:${ids.q1},2:${ids.a1}`);

  const otherCase = (await cases.createCase(admin, facultyId, f.otherExamId, caseValues("CX Cas d'un autre examen, assez long"))).id;
  expect("a case of another exam is refused", await refused(ordering.moveQuestionToCase(admin, facultyId, ids.q1, otherCase), "pas à l'examen"));
  expect("already in that case is refused", await refused(ordering.moveQuestionToCase(admin, facultyId, ids.q2, ids.caseA), "déjà dans ce cas"));
  expect("a question of another case can't move inside this one", await refused(ordering.moveInCase(admin, facultyId, ids.caseB, ids.q2, 1), "Introuvable"));

  const audits = await prisma.auditLog.findMany({ where: { entityType: "question", entityId: ids.q2, action: "UPDATE", createdAt: { gte: startedAt } }, select: { before: true, after: true, facultyId: true } });
  expect("move audit rows: position and case, with the faculty", audits.length === 2 && audits.every((a) => a.facultyId === facultyId) && JSON.stringify(audits).includes(ids.caseA), `${audits.length} rows`);
  const caseAudit = await prisma.auditLog.count({ where: { entityType: "clinical_case", entityId: ids.caseB, action: "UPDATE", facultyId, createdAt: { gte: startedAt } } });
  expect("case move audit row", caseAudit >= 1);
}

async function checkCaseEdits(admin: Actor, sub: Actor | null, f: Fixture, ids: Ids) {
  console.log("Case edits, images");
  const loaded = await cases.getCaseEditor(admin, facultyId, ids.caseA);
  const c = loaded!.clinicalCase!;
  const expected = { statement: c.statement, imageUrl: c.imageUrl, imageAlt: c.imageAlt };
  const own = `${BASE!.replace(/\/+$/, "")}/questions/${facultyId}/2026/check.webp`;
  const saved = await cases.updateCase(admin, facultyId, ids.caseA, caseValues("CA Un homme de 55 ans, tabagique…", { imageUrl: own, imageAlt: "ECG 12 dérivations" }), expected);
  expect("case saved with its image and alt text (touches published content)", saved.ok && saved.touchedPublished);
  const stale = await cases.updateCase(admin, facultyId, ids.caseA, caseValues("CA autre version du cas"), expected);
  expect("stale case form refused", !stale.ok && stale.reason === "stale");
  const now = await prisma.clinicalCase.findUnique({ where: { id: ids.caseA }, select: { imageAlt: true } });
  expect("alt text stored", now?.imageAlt === "ECG 12 dérivations");

  const fresh = await cases.getCaseEditor(admin, facultyId, ids.caseA);
  const exp2 = { statement: fresh!.clinicalCase!.statement, imageUrl: fresh!.clinicalCase!.imageUrl, imageAlt: fresh!.clinicalCase!.imageAlt };
  expect("an outside image URL is refused", await refused(cases.updateCase(admin, facultyId, ids.caseA, caseValues("CA texte du cas, assez long", { imageUrl: "https://evil.example/x.png" }), exp2), "pas été envoyée"));
  const otherFacultyImage = `${BASE!.replace(/\/+$/, "")}/questions/${otherFacultyId || "autre"}/2026/x.webp`;
  expect(
    "another faculty's image is refused on a question",
    await refused(questions.createQuestion(admin, facultyId, f.examId, values(f.course1, "Avec l'image d'une autre faculté", { imageUrl: otherFacultyImage })), "pas été envoyée"),
  );
  const withImage = await questions.createQuestion(admin, facultyId, f.examId, values(f.course1, "Question avec image de la faculté", { imageUrl: own, imageAlt: "Radio thorax" }));
  const stored = withImage.ok ? await prisma.question.findUnique({ where: { id: withImage.id }, select: { imageUrl: true, imageAlt: true } }) : null;
  expect("question saved with its image and alt text", stored?.imageUrl === own && stored.imageAlt === "Radio thorax");

  const notImage = new TextEncoder().encode("%PDF-1.7 not an image");
  const upload = await images.uploadContentImage(facultyId, notImage);
  expect(
    images.contentImagesEnabled() ? "upload of a non-image refused" : "upload refused while the public bucket isn't configured",
    !upload.ok && (images.contentImagesEnabled() ? upload.error.includes("n'est pas une image") : upload.error === images.IMAGES_DISABLED),
  );

  if (sub) {
    expect("sub admin can't move someone else's question into a case", await refused(ordering.moveQuestionToCase(sub, facultyId, ids.q1, ids.caseA), "déplacer que tes"));
  }
}

async function checkDeletes(admin: Actor, f: Fixture, ids: Ids) {
  console.log("Deletes");
  expect("a case with questions can't be deleted", await refused(cases.deleteCase(admin, facultyId, ids.caseB), "contient encore"));
  const result = await questions.softDeleteQuestion(admin, facultyId, ids.b1);
  expect("deleting the case's last question reports the emptied case", result.emptiedCaseId === ids.caseB);
  expect("positions 1…n after a question delete", await compact(f.examId));
  await cases.deleteCase(admin, facultyId, ids.caseB);
  const row = await prisma.clinicalCase.findUnique({ where: { id: ids.caseB }, select: { deletedAt: true } });
  expect("case with a deleted question is soft-deleted (sessions keep it)", row !== null && row.deletedAt !== null);
  expect("deleted case leaves the outline, positions 1…n", !(await outline(f.examId)).includes("CB") && (await compact(f.examId)));
  expect("deleted case no longer opens", (await cases.getCaseEditor(admin, facultyId, ids.caseB)) === null);

  const empty = (await cases.createCase(admin, facultyId, f.examId, caseValues("CE Cas vide à supprimer tout de suite"))).id;
  await cases.deleteCase(admin, facultyId, empty);
  expect("an empty case is removed", (await prisma.clinicalCase.findUnique({ where: { id: empty } })) === null && (await compact(f.examId)));
  const audits = await prisma.auditLog.count({ where: { entityType: "clinical_case", entityId: { in: [ids.caseB, empty] }, action: "DELETE", facultyId, createdAt: { gte: startedAt } } });
  expect("DELETE audit rows with the faculty", audits === 2);
}

async function checkOtherFaculty(admin: Actor, f: Fixture, ids: Ids) {
  console.log("Other faculty");
  if (!otherFacultyId) return console.log("  (skipped: no Oran faculty on this branch)");
  expect("can't create a case in the exam", await refused(cases.createCase(admin, otherFacultyId, f.examId, caseValues("Cas hors faculté, assez long")), "Introuvable"));
  expect("case page finds nothing", (await cases.getCaseEditor(admin, otherFacultyId, ids.caseA)) === null);
  expect("can't move a block", await refused(ordering.moveBlock(admin, otherFacultyId, f.examId, { kind: "case", id: ids.caseA }, 1), "Introuvable"));
  expect("can't move inside a case", await refused(ordering.moveInCase(admin, otherFacultyId, ids.caseA, ids.a2, 1), "Introuvable"));
  expect("can't move into a case", await refused(ordering.moveQuestionToCase(admin, otherFacultyId, ids.q1, ids.caseA), "Introuvable"));
  expect("can't delete a case", await refused(cases.deleteCase(admin, otherFacultyId, ids.caseA), "Introuvable"));
  expect("can't add a question to the case", await refused(questions.createQuestion(admin, otherFacultyId, f.examId, values(f.course1, "Hors faculté, assez longue"), new Date(), ids.caseA), "Introuvable"));
}

async function cleanup() {
  // One statement at a time: a long batch transaction times out on a slow network
  const moduleIds = (await prisma.module.findMany({ where: { name: { startsWith: PREFIX } }, select: { id: true } })).map((m) => m.id);
  const examIds = (await prisma.exam.findMany({ where: { moduleId: { in: moduleIds } }, select: { id: true } })).map((e) => e.id);
  const questionIds = (await prisma.question.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((q) => q.id);
  const caseIds = (await prisma.clinicalCase.findMany({ where: { examId: { in: examIds } }, select: { id: true } })).map((c) => c.id);
  await prisma.studySession.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
  await prisma.clinicalCase.deleteMany({ where: { id: { in: caseIds } } });
  await prisma.exam.deleteMany({ where: { id: { in: examIds } } });
  await prisma.course.deleteMany({ where: { moduleId: { in: moduleIds } } });
  await prisma.module.deleteMany({ where: { id: { in: moduleIds } } });
  await prisma.auditLog.deleteMany({ where: { entityType: { in: ["question", "clinical_case"] }, entityId: { in: [...questionIds, ...caseIds] } } });
}

async function main() {
  const [admin, sub, student] = await Promise.all([
    prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true, role: true } }),
    prisma.user.findFirst({ where: { role: "SUB_ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true, role: true } }),
    prisma.user.findFirst({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } }),
  ]);
  if (!admin || !student) throw new Error("No seeded admin / student: run `npm run seed:demo` first");
  const [alger, oran] = await Promise.all(["alger", "oran"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })));
  if (!alger) throw new Error("No Alger faculty: run `npm run seed:demo` first");
  facultyId = alger.id;
  otherFacultyId = oran?.id ?? "";
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId, studyYear: { slug: "3a" } }, select: { id: true } });
  await cleanup(); // leftovers of a crashed run
  try {
    const f = await fixture(year.id);
    const ids = await checkTyping(admin, f);
    await checkMoves(admin, f, ids, student.id, year.id);
    await checkCaseEdits(admin, sub, f, ids);
    await checkOtherFaculty(admin, f, ids);
    await checkDeletes(admin, f, ids);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await cleanup();
  }
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll admin cases checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
