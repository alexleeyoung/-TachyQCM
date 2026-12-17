// Admin dashboard numbers checks: npm run admin-stats:check
//
// Read-only: computes every number of the admin homes with the real (uncached) services,
// then again with plain Prisma reads grouped in JavaScript, and compares them, globally and
// for every faculty, for both periods. Refused anywhere but the seeded dev branch (like the
// demo seed). Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { algiersDay } from "@/lib/admin/codes";
import { algiersMonth } from "@/lib/admin/payments";
import {
  ACTIVITY_DAYS,
  EXPIRATION_DAYS,
  REVENUE_MONTHS,
  STAT_RANGES,
  activeStudentWindows,
  coverageOf,
  lastDays,
  lastMonths,
  statWindows,
  type Window,
} from "@/lib/admin/stats";
import { prisma } from "@/lib/prisma";
import { loadBusinessStats, loadContentHealth, loadFacultyBreakdown } from "@/server/admin/stats";
import type { StatRange } from "@/types/admin-stats";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const DAY_MS = 24 * 60 * 60 * 1000;
let failures = 0;
let checks = 0;

function expect(label: string, actual: unknown, expected: unknown) {
  checks++;
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) return;
  failures++;
  console.error(`  ✘ ${label}\n      service:  ${JSON.stringify(actual)}\n      expected: ${JSON.stringify(expected)}`);
}

const within = (date: Date | null, w: Window) => date !== null && date >= w.start && date < w.end;
const distinct = (values: string[]) => new Set(values).size;

async function loadAll() {
  const [subscriptions, proofs, answers, years, faculties, interests] = await Promise.all([
    prisma.subscription.findMany({
      where: { source: { not: "TRIAL" } }, // free trials are never subscribers (free-trial T9)
      select: { userId: true, facultyYearId: true, startsAt: true, expiresAt: true, createdAt: true, facultyYear: { select: { facultyId: true, studyYearId: true } } },
    }),
    prisma.paymentProof.findMany({
      where: { status: "APPROVED" },
      select: { amountDzd: true, reviewedAt: true, facultyYear: { select: { facultyId: true } } },
    }),
    prisma.sessionQuestion.findMany({
      where: { answeredAt: { not: null, gte: new Date(Date.now() - 400 * DAY_MS) } },
      select: { answeredAt: true, session: { select: { userId: true, facultyYear: { select: { facultyId: true } } } } },
    }),
    prisma.facultyYear.findMany({ select: { id: true, facultyId: true } }),
    prisma.faculty.findMany({ select: { id: true, name: true, isActive: true } }),
    prisma.facultyInterest.findMany({ where: { notifiedAt: null }, select: { facultyId: true } }),
  ]);
  return { subscriptions, proofs, answers, years, faculties, interests };
}

type Data = Awaited<ReturnType<typeof loadAll>>;

function expected(data: Data, range: StatRange, facultyId: string | null, now: Date) {
  const subs = data.subscriptions.filter((s) => !facultyId || s.facultyYear.facultyId === facultyId);
  const proofs = data.proofs.filter((p) => !facultyId || p.facultyYear.facultyId === facultyId);
  const answers = data.answers.filter((a) => !facultyId || a.session.facultyYear.facultyId === facultyId);
  const { current, previous } = statWindows(range, now);
  const students = activeStudentWindows(now);

  const runningAt = (at: Date) => distinct(subs.filter((s) => s.startsAt <= at && s.expiresAt > at).map((s) => s.userId));
  const firsts = new Map<string, Date>();
  for (const s of subs) if (!firsts.has(s.userId) || s.createdAt < firsts.get(s.userId)!) firsts.set(s.userId, s.createdAt);
  const newIn = (w: Window) => [...firsts.values()].filter((d) => within(d, w)).length;
  const revenueIn = (w: Window) => proofs.filter((p) => within(p.reviewedAt, w)).reduce((sum, p) => sum + p.amountDzd, 0);
  const studentsIn = (w: Window) => distinct(answers.filter((a) => within(a.answeredAt, w)).map((a) => a.session.userId));

  const months = lastMonths(now, REVENUE_MONTHS);
  const byMonth = new Map<string, number>();
  for (const p of proofs) if (p.reviewedAt && p.reviewedAt < now) byMonth.set(algiersMonth(p.reviewedAt), (byMonth.get(algiersMonth(p.reviewedAt)) ?? 0) + p.amountDzd);
  const days = lastDays(now, ACTIVITY_DAYS);
  const byDay = new Map<string, number>();
  for (const a of answers) if (a.answeredAt! < now) byDay.set(algiersDay(a.answeredAt!), (byDay.get(algiersDay(a.answeredAt!)) ?? 0) + 1);

  // Expirations: running, ending within 30 days, no later period on the same faculty year
  const until = new Date(now.getTime() + EXPIRATION_DAYS * DAY_MS);
  const expiring = new Map<string, Set<string>>();
  for (const s of subs) {
    if (!(s.startsAt <= now && s.expiresAt > now && s.expiresAt <= until)) continue;
    const later = data.subscriptions.some((o) => o.userId === s.userId && o.facultyYearId === s.facultyYearId && o.expiresAt > s.expiresAt);
    if (later) continue;
    expiring.set(s.facultyYearId, (expiring.get(s.facultyYearId) ?? new Set()).add(s.userId));
  }

  return {
    kpis: {
      activeSubscribers: { current: runningAt(now), previous: runningAt(current.start) },
      newSubscribers: { current: newIn(current), previous: newIn(previous) },
      revenue: { current: revenueIn(current), previous: revenueIn(previous) },
      activeStudents: { current: studentsIn(students.current), previous: studentsIn(students.previous) },
    },
    revenueByMonth: months.map((key) => ({ key, value: byMonth.get(key) ?? 0 })),
    answersByDay: days.map((key) => ({ key, value: byDay.get(key) ?? 0 })),
    expirations: Object.fromEntries([...expiring].map(([id, users]) => [id, users.size]).sort()),
    runningByYear: (yearId: string) => distinct(subs.filter((s) => s.facultyYearId === yearId && s.startsAt <= now && s.expiresAt > now).map((s) => s.userId)),
    revenueIn,
    answersIn: (w: Window) => answers.filter((a) => within(a.answeredAt, w)).length,
    runningAt,
  };
}

async function checkHealth(facultyId: string, name: string, now: Date) {
  const rows = await loadContentHealth(facultyId, now);
  const years = await prisma.facultyYear.findMany({
    where: { facultyId },
    select: {
      id: true,
      modules: {
        select: {
          id: true,
          exams: {
            select: {
              id: true,
              moduleId: true,
              kind: true,
              examYear: true,
              period: true,
              questions: {
                where: { deletedAt: null },
                select: { status: true, explanation: true, reports: { where: { status: "OPEN" }, select: { id: true } } },
              },
            },
          },
        },
      },
    },
  });
  for (const y of years) {
    const row = rows.find((r) => r.facultyYearId === y.id);
    const exams = y.modules.flatMap((m) => m.exams);
    const questions = exams.flatMap((e) => e.questions);
    const published = questions.filter((q) => q.status === "PUBLISHED");
    const coverageRows = exams.map((e) => ({
      id: e.id,
      moduleId: e.moduleId,
      kind: e.kind,
      examYear: e.examYear,
      period: e.period,
      published: e.questions.filter((q) => q.status === "PUBLISHED").length,
      drafts: e.questions.filter((q) => q.status === "DRAFT").length,
    }));
    expect(`${name} santé ${y.id}`, row && { ...row, label: undefined, hidden: undefined }, {
      facultyYearId: y.id,
      published: published.length,
      drafts: questions.length - published.length,
      withoutExplanation: published.filter((q) => !q.explanation?.trim()).length,
      emptyExams: exams.filter((e) => e.questions.length === 0).length,
      openReports: questions.reduce((sum, q) => sum + q.reports.length, 0),
      coverage: coverageOf(
        y.modules.map((m) => m.id),
        coverageRows,
        now,
      ),
    });
  }
  expect(`${name} santé : une ligne par niveau`, rows.length, years.length);
}

async function main() {
  const now = new Date();
  const data = await loadAll();
  const scopes: { id: string | null; name: string }[] = [{ id: null, name: "Global" }, ...data.faculties.map((f) => ({ id: f.id, name: f.name }))];

  for (const range of STAT_RANGES) {
    console.log(`\nPériode ${range}`);
    for (const scope of scopes) {
      const started = performance.now();
      const stats = await loadBusinessStats(range, scope.id, now);
      const ms = Math.round(performance.now() - started);
      const want = expected(data, range, scope.id, now);
      expect(`${scope.name} KPIs`, stats.kpis, want.kpis);
      expect(`${scope.name} revenus par mois`, stats.revenueByMonth, want.revenueByMonth);
      expect(`${scope.name} réponses par jour`, stats.answersByDay, want.answersByDay);
      expect(
        `${scope.name} expirations`,
        Object.fromEntries(stats.expirations.map((e) => [e.facultyYearId, e.count]).sort()),
        want.expirations,
      );
      if (scope.id) {
        for (const bar of stats.bars) expect(`${scope.name} abonnés ${bar.label}`, bar.value, want.runningByYear(bar.key));
        expect(`${scope.name} une barre par niveau`, stats.bars.length, data.years.filter((y) => y.facultyId === scope.id).length);
      } else {
        for (const bar of stats.bars) expect(`Barre ${bar.label}`, bar.value, expected(data, range, bar.key, now).kpis.activeSubscribers.current);
      }
      console.log(`  ${scope.name} : ${stats.kpis.activeSubscribers.current} abonnés, ${stats.kpis.revenue.current} DA, ${stats.kpis.activeStudents.current} actifs (${ms} ms sans cache)`);
    }

    const breakdown = await loadFacultyBreakdown(range, now);
    const { current } = statWindows(range, now);
    expect(`Tableau : une ligne par faculté`, breakdown.length, data.faculties.length);
    for (const row of breakdown) {
      const want = expected(data, range, row.id, now);
      const openLevels = await prisma.facultyYear.count({ where: { facultyId: row.id, isActive: true } });
      expect(`Tableau ${row.name}`, [row.activeSubscribers, row.revenue, row.answers, row.interested], [
        want.runningAt(now),
        want.revenueIn(current),
        want.answersIn(current),
        openLevels === 0 ? data.interests.filter((i) => i.facultyId === row.id).length : null,
      ]);
    }
    for (let i = 1; i < breakdown.length; i++) {
      checks++;
      if (breakdown[i - 1].revenue < breakdown[i].revenue) {
        failures++;
        console.error(`  ✘ Tableau trié par revenus (${breakdown[i - 1].name} avant ${breakdown[i].name})`);
      }
    }
  }

  console.log("\nSanté du contenu");
  for (const f of data.faculties) await checkHealth(f.id, f.name, now);

  console.log(`\n${checks - failures}/${checks} vérifications passées`);
  if (failures > 0) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
