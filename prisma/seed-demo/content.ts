import { addMinutes, subDays } from "date-fns";

import type { ExamPeriod, Prisma, QuestionType, SourceKind } from "../../src/generated/prisma/client";
import { QUESTIONS } from "../seed-data/questions";
import { STRUCTURE } from "../seed-data/structure";
import type { SeedCaseQuestion, SeedClinicalCase, SeedModule, SeedQuestion, YearSlug } from "../seed-data/types";
import { facultyYearId, type SeedContext } from "./context";
import type { NamedKey } from "./people";
import { faker, newId } from "./random";

const LABELS = ["A", "B", "C", "D", "E"];

export interface BuiltExam {
  id: string;
  /** Module key: its name in Alger, "Oran · name" in Oran (see moduleKey). */
  moduleName: string;
  year: YearSlug;
  kind: SourceKind;
  examYear: number;
  period: ExamPeriod;
  /** Index in the module's exam list (0–3). */
  index: number;
  /** Global order, used to sort questions of several exams. */
  order: number;
}

export interface BuiltQuestion {
  id: string;
  /** Module key (see moduleKey). */
  moduleName: string;
  year: YearSlug;
  examId: string;
  courseId: string;
  courseName: string;
  clinicalCaseId: string | null;
  type: QuestionType;
  status: "DRAFT" | "PUBLISHED";
  deletedAt: Date | null;
  statement: string;
  explanation: string | null;
  answerText: string | null;
  options: { label: string; isCorrect: boolean }[];
  createdById: string;
  /** [exam order, slot in the exam, position inside the clinical case] */
  sortKey: [number, number, number];
}

export interface Content {
  exams: BuiltExam[];
  examById: Map<string, BuiltExam>;
  questions: BuiltQuestion[];
  /** "module|course" → course id */
  courseIds: Map<string, string>;
  moduleCourseIds: Map<string, string[]>;
  modules: Prisma.ModuleCreateManyInput[];
  courses: Prisma.CourseCreateManyInput[];
  examRows: Prisma.ExamCreateManyInput[];
  clinicalCases: Prisma.ClinicalCaseCreateManyInput[];
  questionRows: Prisma.QuestionCreateManyInput[];
  optionRows: Prisma.OptionCreateManyInput[];
}

type Choice = { type: "QCM" | "QCS"; statement: string; options: string[]; correct: string };

/** Shuffles the options (seeded) and labels them A–E. Validates QCS / QCM rules. */
function buildOptions(q: Choice) {
  const correctIdx = q.correct.split("").map((l) => LABELS.indexOf(l));
  if (correctIdx.some((i) => i < 0)) throw new Error(`Bad correct letters "${q.correct}": ${q.statement}`);
  if (q.type === "QCS" && correctIdx.length !== 1) throw new Error(`QCS needs exactly 1 correct option: ${q.statement}`);
  if (q.type === "QCM" && (correctIdx.length < 2 || correctIdx.length > 4)) throw new Error(`QCM needs 2–4 correct options: ${q.statement}`);

  const order = faker.helpers.shuffle([0, 1, 2, 3, 4]);
  return order.map((written, pos) => ({ label: LABELS[pos], text: q.options[written], isCorrect: correctIdx.includes(written) }));
}

/** Alger modules keep their name as key; other faculties' are prefixed so lookups by name stay on Alger. */
export function moduleKey(m: Pick<SeedModule, "faculty" | "name">): string {
  return !m.faculty || m.faculty === "alger" ? m.name : `Oran · ${m.name}`;
}

class ContentBuilder {
  c: Content = {
    exams: [], examById: new Map(), questions: [], courseIds: new Map(), moduleCourseIds: new Map(),
    modules: [], courses: [], examRows: [], clinicalCases: [], questionRows: [], optionRows: [],
  };
  private examOrder = 0;
  private ownerTurn = 0;
  private owners: string[];

  constructor(private ctx: SeedContext, private staff: Record<NamedKey, string>) {
    this.owners = [staff.subadmin, staff.subadmin2, staff.admin];
  }

  addModule(m: SeedModule) {
    const moduleId = newId();
    const key = moduleKey(m);
    this.c.modules.push({ id: moduleId, facultyYearId: facultyYearId(this.ctx, m.year, m.faculty), name: m.name, sortOrder: this.c.modules.length });
    const ids = m.courses.map((name, i) => {
      const id = newId();
      this.c.courses.push({ id, moduleId, name, sortOrder: i });
      this.c.courseIds.set(`${key}|${name}`, id);
      return id;
    });
    this.c.moduleCourseIds.set(key, ids);
    if (m.exams.length > 0) this.addExams(m, moduleId);
  }

  private addExams(m: SeedModule, moduleId: string) {
    const content = QUESTIONS.find((q) => q.module === m.name);
    if (!content) throw new Error(`No questions for module ${m.name}`);

    const exams = m.exams.map((e, index) => {
      const exam: BuiltExam = {
        id: newId(), moduleName: moduleKey(m), year: m.year, kind: e.kind, examYear: e.year, period: e.period, index, order: this.examOrder++,
      };
      this.c.exams.push(exam);
      this.c.examById.set(exam.id, exam);
      this.c.examRows.push({
        id: exam.id, moduleId, kind: e.kind, examYear: e.year, period: e.period,
        isFreeSample: e.freeSample ?? false, createdAt: subDays(this.ctx.now, 400 - exam.order * 5),
      });
      return exam;
    });

    // Standalone questions spread round-robin, clinical cases at the end of their exam.
    // Oran modules reuse Alger's content with fewer exams, so exam indexes wrap.
    const items: (SeedQuestion | SeedClinicalCase)[][] = exams.map(() => []);
    content.questions.forEach((q, i) => items[(q.exam ?? i) % exams.length].push(q));
    content.cases.forEach((cc) => items[cc.exam % exams.length].push(cc));
    exams.forEach((exam, e) => items[e].forEach((item, slot) => this.addItem(m, exam, item, slot + 1)));
  }

  private addItem(m: SeedModule, exam: BuiltExam, item: SeedQuestion | SeedClinicalCase, slot: number) {
    if ("questions" in item) {
      const caseId = newId();
      this.c.clinicalCases.push({ id: caseId, examId: exam.id, position: slot, statement: item.statement, imageUrl: item.imageUrl ?? null });
      item.questions.forEach((q, i) => this.addQuestion(m, exam, { ...q, course: item.course }, [exam.order, slot, i + 1], caseId));
    } else {
      this.addQuestion(m, exam, item, [exam.order, slot, 0], null);
    }
  }

  private addQuestion(
    m: SeedModule,
    exam: BuiltExam,
    q: SeedQuestion | (SeedCaseQuestion & { course: string }),
    sortKey: [number, number, number],
    clinicalCaseId: string | null,
  ) {
    const courseId = this.c.courseIds.get(`${moduleKey(m)}|${q.course}`);
    if (!courseId) throw new Error(`Unknown course "${q.course}" in ${m.name}`);

    const draft = "draft" in q && q.draft === true;
    // Deleted 2 days ago: after the demo session that already contains it was created
    const deletedAt = "deleted" in q && q.deleted === true ? subDays(this.ctx.now, 2) : null;
    const createdById = draft ? this.staff.subadmin : this.owners[this.ownerTurn++ % this.owners.length];
    const createdAt = addMinutes(subDays(this.ctx.now, 390 - exam.order * 5), this.c.questions.length);
    const options = q.type === "QROC" ? [] : buildOptions(q);
    const id = newId();

    const built: BuiltQuestion = {
      id, moduleName: moduleKey(m), year: m.year, examId: exam.id, courseId, courseName: q.course, clinicalCaseId,
      type: q.type, status: draft ? "DRAFT" : "PUBLISHED", deletedAt, statement: q.statement, explanation: q.explanation,
      answerText: q.type === "QROC" ? q.answer : null, options: options.map(({ label, isCorrect }) => ({ label, isCorrect })),
      createdById, sortKey,
    };
    this.c.questions.push(built);
    this.c.questionRows.push({
      id, examId: exam.id, courseId, clinicalCaseId, questionType: q.type,
      position: clinicalCaseId ? sortKey[2] : sortKey[1], statement: q.statement, imageUrl: q.imageUrl ?? null,
      explanation: q.explanation, answerText: built.answerText, status: built.status, createdById,
      updatedById: createdById, createdAt, updatedAt: createdAt, deletedAt,
    });
    options.forEach((o) => this.c.optionRows.push({ id: newId(), questionId: id, ...o }));
  }
}

export function buildContent(ctx: SeedContext, staff: Record<NamedKey, string>): Content {
  const builder = new ContentBuilder(ctx, staff);
  STRUCTURE.forEach((m) => builder.addModule(m));
  setPublishedAt(builder.c, ctx);
  return builder.c;
}

/**
 * `publishedAt` = creation date for exams with published questions (like the
 * migration), except Alger's newest Cardiologie exam: published 2 days ago, so
 * demo@ (last visit 5 days ago) has something new.
 */
function setPublishedAt(c: Content, ctx: SeedContext) {
  const published = new Set(c.questions.filter((q) => q.status === "PUBLISHED").map((q) => q.examId));
  const fresh = c.exams.find((e) => e.moduleName === "Cardiologie" && e.index === 3);
  for (const row of c.examRows) {
    if (!published.has(row.id!)) continue;
    row.publishedAt = row.id === fresh?.id ? subDays(ctx.now, 2) : row.createdAt;
  }
}

/** Finds a seeded question by module and statement prefix (throws if missing). */
export function findQuestion(content: Content, moduleName: string, statementStart: string): BuiltQuestion {
  const q = content.questions.find((x) => x.moduleName === moduleName && x.statement.startsWith(statementStart));
  if (!q) throw new Error(`Question not found in ${moduleName}: "${statementStart}"`);
  return q;
}
