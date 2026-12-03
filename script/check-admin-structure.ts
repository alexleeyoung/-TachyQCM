// Admin structure checks: npm run admin-structure:check
//
// Calls the real services against the seeded dev branch (refused anywhere else,
// like the demo seed): Alger's study years edit / hide / reorder, audit rows,
// stale-form refusal. Everything it changes is put
// back and its audit rows are deleted at the end.
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { AdminError } from "@/lib/admin/action-result";
import { prisma } from "@/lib/prisma";
import { getAccessibleFacultyYearIds } from "@/server/access";
import * as structure from "@/server/admin/structure";
import { loadDefaultFaculty } from "@/server/faculties";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

// Writes to the database: dev branch only. Runs before the first query
// (importing the Prisma client doesn't connect).
assertDemoSeedAllowed();

let failures = 0;
const startedAt = new Date();

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

async function refusedWith(promise: Promise<unknown>, message?: string): Promise<boolean> {
  try {
    await promise;
    return false;
  } catch (error) {
    return error instanceof AdminError && (!message || error.message.includes(message));
  }
}

async function auditCount(actorId: string, entityType: string, entityId: string) {
  return prisma.auditLog.count({ where: { actorId, entityType, entityId, createdAt: { gte: startedAt } } });
}

async function checkYears(adminId: string, facultyId: string) {
  console.log("Study years (Alger)");
  const years = await structure.listStudyYearsAdmin(facultyId);
  expect("lists the 7 study years in order", years.length === 7 && years.every((y, i) => i === 0 || y.sortOrder >= years[i - 1].sortOrder));

  const now = new Date();
  const year = [...years].sort((a, b) => b.activeSubscribers - a.activeSubscribers)[0];
  const fy = await prisma.facultyYear.findUniqueOrThrow({
    where: { facultyId_studyYearId: { facultyId, studyYearId: year.id } },
    select: { id: true },
  });
  const direct = await prisma.subscription.findMany({
    where: { facultyYearId: fy.id, startsAt: { lte: now }, expiresAt: { gt: now } },
    distinct: ["userId"],
    select: { userId: true },
  });
  expect(`active subscribers of ${year.name} match (${year.activeSubscribers})`, direct.length === year.activeSubscribers);

  const original = { name: year.name, priceDzd: year.priceDzd, isActive: year.isActive };
  try {
    // Price change: saved on Alger's year only, audited, offered at the new price
    await structure.updateStudyYear(adminId, facultyId, year.id, { ...original, priceDzd: original.priceDzd + 100 }, original);
    const offered = await prisma.facultyYear.findFirst({ where: { id: fy.id, isActive: true }, select: { priceDzd: true } });
    expect("new price saved and offered", offered?.priceDzd === original.priceDzd + 100);
    expect("price change audited", (await auditCount(adminId, "faculty_year", fy.id)) === 1);

    // A form loaded before that change is refused
    expect(
      "stale form refused",
      await refusedWith(structure.updateStudyYear(adminId, facultyId, year.id, { ...original, name: "X" }, original), "entre-temps"),
    );

    // Hidden: no longer offered, subscribers keep access
    await structure.setStudyYearActive(adminId, facultyId, year.id, false);
    const offers = await prisma.facultyYear.findMany({ where: { facultyId, isActive: true }, select: { id: true } });
    expect("hidden year leaves the offers", !offers.some((o) => o.id === fy.id));
    if (direct[0] && !year.unlocksAllYears) {
      const access = await getAccessibleFacultyYearIds(direct[0].userId, facultyId);
      expect("its subscriber keeps access", access.includes(fy.id));
    }
  } finally {
    await prisma.studyYear.update({ where: { id: year.id }, data: { name: original.name } });
    await prisma.facultyYear.update({ where: { id: fy.id }, data: { priceDzd: original.priceDzd, isActive: original.isActive } });
  }

  // Reorder: down then up gives the original order back
  const before = years.map((y) => y.id).join();
  await structure.moveStudyYear(adminId, years[0].id, "down");
  const moved = await structure.listStudyYearsAdmin(facultyId);
  expect("move down swaps the first two years", moved[0].id === years[1].id && moved[1].id === years[0].id);
  await structure.moveStudyYear(adminId, years[0].id, "up");
  expect("move up restores the order", (await structure.listStudyYearsAdmin(facultyId)).map((y) => y.id).join() === before);
  expect("first year can't move up (no change)", (await structure.moveStudyYear(adminId, years[0].id, "up"), true));
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  const faculty = await loadDefaultFaculty();
  const yearOrder = await prisma.studyYear.findMany({ select: { id: true, sortOrder: true } });
  try {
    await checkYears(admin.id, faculty.id);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    // Put back the orders that changed and remove this run's audit rows
    // (one statement at a time: a long batch transaction times out on a slow network)
    const years = await prisma.studyYear.findMany({ select: { id: true, sortOrder: true } });
    for (const y of yearOrder) {
      if (years.find((n) => n.id === y.id)?.sortOrder !== y.sortOrder) {
        await prisma.studyYear.update({ where: { id: y.id }, data: { sortOrder: y.sortOrder } });
      }
    }
    await prisma.auditLog.deleteMany({
      where: { actorId: admin.id, entityType: { in: ["study_year", "faculty_year"] }, createdAt: { gte: startedAt } },
    });
  }
}

main()
  .catch((e) => {
    failures++;
    console.error("✘ check crashed:", e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    console.log(failures === 0 ? "\nAll admin structure checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
