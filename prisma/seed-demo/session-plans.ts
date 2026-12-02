import { STRUCTURE } from "../seed-data/structure";
import type { YearSlug } from "../seed-data/types";
import { findQuestion, type BuiltQuestion, type Content } from "./content";
import { FULL_YEARS, type SeedContext } from "./context";
import type { People } from "./people";
import { faker, randomInt } from "./random";
import type { SessionPlan } from "./sessions";

function courseId(content: Content, moduleName: string, course: string) {
  const id = content.courseIds.get(`${moduleName}|${course}`);
  if (!id) throw new Error(`Unknown course ${moduleName}|${course}`);
  return id;
}

function moduleCourses(content: Content, moduleName: string) {
  return content.moduleCourseIds.get(moduleName) ?? [];
}

function examId(content: Content, moduleName: string, index: number) {
  const exam = content.exams.find((e) => e.moduleName === moduleName && e.index === index);
  if (!exam) throw new Error(`Unknown exam ${moduleName} #${index}`);
  return exam.id;
}

/** demo@: 3 weak courses (IC, HTA, Asthme) at ~30 %, the rest at ~80 %. Oldest session first. */
function demoPlans(content: Content, people: People, ctx: SeedContext): SessionPlan[] {
  const userId = people.ids.demo;
  const weak = new Set([
    courseId(content, "Cardiologie", "Insuffisance cardiaque"),
    courseId(content, "Cardiologie", "HTA"),
    courseId(content, "Pneumologie", "Asthme"),
  ]);
  const rate = (q: BuiltQuestion) => (weak.has(q.courseId) ? 0.3 : 0.8);
  const deletedDdr = findQuestion(content, "Gynéco-obstétrique", "À partir de quelle date compte-t-on");
  const all3A = ["Cardiologie", "Pneumologie", "Gastro-entérologie"].flatMap((m) => moduleCourses(content, m));

  return [
    { userId, rate, name: "Révision générale 3A", year: "3a", startedDaysAgo: 21, answeredRatio: 1,
      filter: { mode: "BY_QCM", courseIds: all3A } },
    { userId, rate, name: "Pneumo – tout", year: "3a", startedDaysAgo: 12, answeredRatio: 1,
      filter: { mode: "BY_QCM", courseIds: moduleCourses(content, "Pneumologie"), sourceIds: [ctx.sourceIds.get("Externat Alger")!] } },
    { userId, rate: () => 0.75, name: "Pédiatrie Alger 2024", year: "5a", startedDaysAgo: 6, answeredRatio: 1, flagged: 2,
      timing: "EXAM", timeLimitMinutes: 60, filter: { mode: "BY_EXAM", examIds: [examId(content, "Pédiatrie", 0)] } },
    { userId, rate, name: "Gynéco – P1 + rattrapage", year: "5a", startedDaysAgo: 4, answeredRatio: 0.5,
      filter: { mode: "BY_EXAM", examIds: [examId(content, "Gynéco-obstétrique", 0), examId(content, "Gynéco-obstétrique", 1)],
        keepDeletedIds: [deletedDdr.id] } },
    { userId, rate, name: "Cas cliniques cardio", year: "3a", startedDaysAgo: 2, answeredRatio: 0,
      filter: { mode: "BY_QCM", courseIds: moduleCourses(content, "Cardiologie"), typeFilters: ["CAS_CLINIQUE"] } },
    { userId, rate, name: "Cardio – révision P2", year: "3a", startedDaysAgo: 1, answeredRatio: 0.5,
      filter: { mode: "BY_QCM", yearFrom: 2021, yearTo: 2025, typeFilters: ["QCM", "QCS"],
        courseIds: [courseId(content, "Cardiologie", "Insuffisance cardiaque"), courseId(content, "Cardiologie", "HTA")] } },
  ];
}

function otherDemoPlans(content: Content, people: People): SessionPlan[] {
  const { ids } = people;
  return [
    // expired@: 5ème année expired 20 days ago → both sessions locked
    { userId: ids.expired, rate: () => 0.65, name: "Gynéco Batna 2023", year: "5a", startedDaysAgo: 60, answeredRatio: 1,
      filter: { mode: "BY_EXAM", examIds: [examId(content, "Gynéco-obstétrique", 2)] } },
    { userId: ids.expired, rate: () => 0.7, name: "Pédiatrie – révision", year: "5a", startedDaysAgo: 40, answeredRatio: 0.45,
      filter: { mode: "BY_QCM", courseIds: moduleCourses(content, "Pédiatrie") } },
    // expiring@: still unlocked for 10 days
    { userId: ids.expiring, rate: () => 0.6, name: "Gastro – cirrhose et hépatites", year: "3a", startedDaysAgo: 3, answeredRatio: 0.5,
      filter: { mode: "BY_QCM", courseIds: [courseId(content, "Gastro-entérologie", "Cirrhose"), courseId(content, "Gastro-entérologie", "Hépatites virales")] } },
    // residanat@: 1ère année content, unlocked by Résidanat
    { userId: ids.residanat, rate: () => 0.85, name: "Anatomie 1A – révision", year: "1a", startedDaysAgo: 8, answeredRatio: 1,
      filter: { mode: "BY_QCM", courseIds: moduleCourses(content, "Anatomie") } },
    // free@: the 3ème année free-sample exam only
    { userId: ids.free, rate: () => 0.6, name: "Cardio – examen gratuit", year: "3a", startedDaysAgo: 2, answeredRatio: 0.4,
      filter: { mode: "BY_EXAM", examIds: [examId(content, "Cardiologie", 0)] } },
  ];
}

function studentPlan(content: Content, userId: string, contentYear: YearSlug, maxDaysAgo: number, n: number): SessionPlan {
  const mod = faker.helpers.arrayElement(STRUCTURE.filter((m) => m.year === contentYear && m.exams.length > 0));
  const rateValue = faker.number.float({ min: 0.45, max: 0.85, fractionDigits: 2 });
  const answeredRatio = faker.datatype.boolean({ probability: 0.6 }) ? 1 : faker.number.float({ min: 0.2, max: 0.8, fractionDigits: 2 });
  const startedDaysAgo = randomInt(1, Math.min(55, maxDaysAgo));
  const base = { userId, year: contentYear, startedDaysAgo, answeredRatio, rate: () => rateValue };

  if (faker.datatype.boolean()) {
    const courses = moduleCourses(content, mod.name);
    const chosen = faker.helpers.arrayElements(courses, randomInt(1, courses.length));
    return { ...base, name: `${mod.name} – révision ${n}`, filter: { mode: "BY_QCM", courseIds: chosen } };
  }
  const exam = faker.helpers.arrayElement(content.exams.filter((e) => e.moduleName === mod.name));
  return { ...base, name: `${mod.name} ${exam.examYear} ${exam.period}`, filter: { mode: "BY_EXAM", examIds: [exam.id] } };
}

/** 1–3 sessions per student whose year has content; Résidanat students pick any year. */
function studentPlans(content: Content, people: People): SessionPlan[] {
  return people.students.flatMap((s) => {
    if (!FULL_YEARS.includes(s.year)) return [];
    const count = randomInt(1, 3);
    return Array.from({ length: count }, (_, i) => {
      const contentYear = s.year === "residanat" ? faker.helpers.arrayElement(FULL_YEARS) : s.year;
      return studentPlan(content, s.id, contentYear, s.subscribedDaysAgo - 1, i + 1);
    });
  });
}

export function buildSessionPlans(content: Content, people: People, ctx: SeedContext): SessionPlan[] {
  return [...demoPlans(content, people, ctx), ...otherDemoPlans(content, people), ...studentPlans(content, people)];
}
