// Small test data for the dev branch: everything by 2. NEVER run in production.
// Run: npm run seed:mini
// Alger: 7 years × 2 modules × 2 courses, 2 exams per module, 2 questions per exam (1 QCM + 1 QCS).
// Faculty spaces: Oran (3A + Résidanat at a launch price, one 3A module), Constantine (no open year: "Bientôt").
// 2 accounts (password 12345678): admin@tachyqcm.test (ADMIN), demo@tachyqcm.test (USER, Alger 1A + 3A, Oran 3A).
// Removes the previous demo data first (full demo seed or this one).

import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { addYears } from "date-fns";

import type { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { createSeedClient } from "./seed-client"; // also loads .env / .env.local
import { seedReference } from "./seed-data/reference";
import { STRUCTURE } from "./seed-data/structure";
import type { YearSlug } from "./seed-data/types";
import { cleanupDemoData } from "./seed-demo/cleanup";
import { ALGER_PRICES, DEMO_FACULTIES, DEMO_PASSWORD, ORAN_PROMO_DAYS, ORAN_YEARS } from "./seed-demo/context";
import { assertDemoSeedAllowed } from "./seed-demo/guard";

const host = assertDemoSeedAllowed();

type MiniFaculty = "alger" | "oran";

const MODULES: { faculty?: MiniFaculty; year: YearSlug; name: string; courses: [string, string] }[] = [
  { year: "1a", name: "Anatomie", courses: ["Ostéologie du membre supérieur", "Le cœur"] },
  { year: "1a", name: "Biochimie", courses: ["Glucides", "Lipides"] },
  { year: "2a", name: "Physiologie", courses: ["Physiologie cardiaque", "Physiologie rénale"] },
  { year: "2a", name: "Histologie", courses: ["Tissu épithélial", "Tissu conjonctif"] },
  { year: "3a", name: "Cardiologie", courses: ["Insuffisance cardiaque", "HTA"] },
  { year: "3a", name: "Pneumologie", courses: ["Asthme", "BPCO"] },
  { year: "4a", name: "Neurologie", courses: ["Épilepsie", "Accidents vasculaires cérébraux"] },
  { year: "4a", name: "Néphrologie", courses: ["Insuffisance rénale aiguë", "Syndrome néphrotique"] },
  { year: "5a", name: "Pédiatrie", courses: ["Bronchiolite", "Vaccination"] },
  { year: "5a", name: "Gynéco-obstétrique", courses: ["Grossesse normale", "Pré-éclampsie"] },
  { year: "6a", name: "Psychiatrie", courses: ["Dépression", "Schizophrénie"] },
  { year: "6a", name: "Médecine légale", courses: ["Certificats médicaux", "Levée de corps"] },
  { year: "residanat", name: "Urgences médicales", courses: ["Arrêt cardio-respiratoire", "État de choc"] },
  { year: "residanat", name: "Infectiologie", courses: ["Paludisme", "Méningites"] },
  { faculty: "oran", year: "3a", name: "Cardiologie", courses: ["Insuffisance cardiaque", "HTA"] },
];
const EXAM_YEARS = [2024, 2025];
const STUDENT_YEARS: { faculty: MiniFaculty; year: YearSlug }[] = [
  { faculty: "alger", year: "1a" },
  { faculty: "alger", year: "3a" },
  { faculty: "oran", year: "3a" },
];
const LABELS = ["A", "B", "C", "D", "E"];

interface Rows {
  modules: Prisma.ModuleCreateManyInput[];
  courses: Prisma.CourseCreateManyInput[];
  exams: Prisma.ExamCreateManyInput[];
  questions: Prisma.QuestionCreateManyInput[];
  options: Prisma.OptionCreateManyInput[];
}

type YearIds = Record<MiniFaculty, Partial<Record<YearSlug, string>>>;
type YearPrice = { priceDzd: number; promoPriceDzd: number | null; promoEndsAt: Date | null };

/**
 * The 3 demo faculties and their open years: Alger all 7 (test prices), Oran 3A + Résidanat
 * at a launch price, Constantine none. Returns the faculty year ids by faculty and level.
 */
async function loadFacultyYears(prisma: PrismaClient, now: Date): Promise<YearIds> {
  const levels = await prisma.studyYear.findMany({ select: { id: true, slug: true } });
  const promoEndsAt = new Date(now.getTime() + ORAN_PROMO_DAYS * 24 * 60 * 60 * 1000);
  const prices: Record<MiniFaculty, Partial<Record<YearSlug, YearPrice>>> = {
    alger: Object.fromEntries(levels.map((l) => [l.slug, { priceDzd: ALGER_PRICES[l.slug as YearSlug], promoPriceDzd: null, promoEndsAt: null }])),
    oran: Object.fromEntries(ORAN_YEARS.map((y) => [y.slug, { priceDzd: y.price, promoPriceDzd: y.promo, promoEndsAt }])),
  };
  const ids: YearIds = { alger: {}, oran: {} };
  for (const def of DEMO_FACULTIES) {
    const faculty = await prisma.faculty.upsert({ where: { slug: def.slug }, update: { ...def }, create: { ...def }, select: { id: true } });
    if (def.slug === "constantine") continue;
    for (const level of levels) {
      const price = prices[def.slug][level.slug as YearSlug];
      if (!price) continue;
      const data = { ...price, isActive: true };
      const row = await prisma.facultyYear.upsert({
        where: { facultyId_studyYearId: { facultyId: faculty.id, studyYearId: level.id } },
        update: data,
        create: { facultyId: faculty.id, studyYearId: level.id, ...data },
        select: { id: true },
      });
      ids[def.slug][level.slug as YearSlug] = row.id;
    }
  }
  return ids;
}

/** One QCM (A + C correct) on the first course and one QCS (B correct) on the second. */
function addQuestions(rows: Rows, examId: string, courseIds: string[], courses: string[], examYear: number, adminId: string) {
  courses.forEach((course, i) => {
    const type = i === 0 ? "QCM" : "QCS";
    const correct = type === "QCM" ? ["A", "C"] : ["B"];
    const id = randomUUID();
    rows.questions.push({
      id, examId, courseId: courseIds[i], questionType: type, position: i + 1, status: "PUBLISHED",
      statement: `${course} (${examYear}) : question de test ${type}. Cochez ${type === "QCM" ? "les propositions exactes" : "la proposition exacte"}.`,
      explanation: `Correction de test : ${correct.join(" et ")} ${correct.length > 1 ? "sont exactes" : "est exacte"}.`,
      createdById: adminId, updatedById: adminId,
    });
    LABELS.forEach((label) => {
      const isCorrect = correct.includes(label);
      rows.options.push({ id: randomUUID(), questionId: id, label, text: `Proposition ${label} (${isCorrect ? "exacte" : "fausse"})`, isCorrect });
    });
  });
}

function buildContent(yearIds: YearIds, adminId: string, now: Date): Rows {
  const rows: Rows = { modules: [], courses: [], exams: [], questions: [], options: [] };
  MODULES.forEach((m, sortOrder) => {
    const moduleId = randomUUID();
    rows.modules.push({ id: moduleId, facultyYearId: yearIds[m.faculty ?? "alger"][m.year]!, name: m.name, sortOrder });
    const courseIds = m.courses.map((name, i) => {
      const id = randomUUID();
      rows.courses.push({ id, moduleId, name, sortOrder: i });
      return id;
    });
    for (const examYear of EXAM_YEARS) {
      const examId = randomUUID();
      rows.exams.push({ id: examId, moduleId, kind: "EXTERNAT", examYear, period: "P1", publishedAt: now });
      addQuestions(rows, examId, courseIds, m.courses, examYear, adminId);
    }
  });
  return rows;
}

async function main(prisma: PrismaClient) {
  console.log(`Mini seed on ${host}\n`);
  await seedReference(prisma);
  const now = new Date();
  const yearIds = await loadFacultyYears(prisma, now);

  const removed = await cleanupDemoData(prisma, [...STRUCTURE, ...MODULES]);
  console.log(`Removed previous demo data: ${removed.users} users, ${removed.modules} modules, ${removed.questions} questions`);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const adminId = randomUUID();
  const studentId = randomUUID();
  const users: Prisma.UserCreateManyInput[] = [
    { id: adminId, name: "Admin TachyQCM", email: "admin@tachyqcm.test", emailVerified: now, passwordHash, role: "ADMIN" },
    { id: studentId, name: "Demo Étudiant", email: "demo@tachyqcm.test", emailVerified: now, passwordHash, role: "USER" },
  ];
  const subscriptions: Prisma.SubscriptionCreateManyInput[] = STUDENT_YEARS.map((s) => ({
    userId: studentId, facultyYearId: yearIds[s.faculty][s.year]!, source: "ADMIN_GRANT", grantedById: adminId, startsAt: now, expiresAt: addYears(now, 1),
  }));
  const rows = buildContent(yearIds, adminId, now);

  await prisma.$transaction([
    prisma.user.createMany({ data: users }),
    prisma.subscription.createMany({ data: subscriptions }),
    prisma.module.createMany({ data: rows.modules }),
    prisma.course.createMany({ data: rows.courses }),
    prisma.exam.createMany({ data: rows.exams }),
    prisma.question.createMany({ data: rows.questions }),
    prisma.option.createMany({ data: rows.options }),
  ]);

  console.log(`Created 2 users, ${subscriptions.length} subscriptions, ${rows.modules.length} modules, ${rows.courses.length} courses, ${rows.exams.length} exams, ${rows.questions.length} questions`);
  console.log(`\n✔ Mini seed complete. Log in with admin@tachyqcm.test or demo@tachyqcm.test / ${DEMO_PASSWORD}`);
}

const prisma = createSeedClient();
main(prisma)
  .catch((e) => {
    console.error("\n✘ Mini seed failed:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
