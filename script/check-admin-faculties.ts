// Admin faculties checks: npm run admin-faculties:check
//
// Calls the real services against the seeded dev branch (refused anywhere else,
// like the demo seed): faculty cards vs direct counts, opening a year in a faculty
// (twice refused, price and launch price, delete while empty), refused deletes of a
// used year, another faculty's URL refused, and level rename (stale / duplicate).
// Everything it creates or changes is put back, and this run's audit rows are deleted.
// (`publishedAt` on the first publish is checked by admin-exams:check.)
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { AdminError } from "@/lib/admin/action-result";
import { prisma } from "@/lib/prisma";
import { facultyYearFieldsSchema } from "@/lib/validations/admin/structure";
import * as faculties from "@/server/admin/faculties";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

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

async function checkCards() {
  console.log("Faculty cards");
  const now = new Date();
  const { cards, pendingReceipts } = await faculties.getFacultyCards(now);
  const all = await prisma.faculty.count();
  expect(`one card per faculty (${all})`, cards.length === all);

  for (const card of cards) {
    const inFaculty = { exam: { module: { facultyYear: { facultyId: card.id } } }, deletedAt: null };
    const [published, drafts, receipts, subscribers, open] = await Promise.all([
      prisma.question.count({ where: { ...inFaculty, status: "PUBLISHED" } }),
      prisma.question.count({ where: { ...inFaculty, status: "DRAFT" } }),
      prisma.paymentProof.count({ where: { status: "PENDING", facultyYear: { facultyId: card.id } } }),
      prisma.subscription.findMany({
        where: { facultyYear: { facultyId: card.id }, startsAt: { lte: now }, expiresAt: { gt: now } },
        distinct: ["userId"],
        select: { userId: true },
      }),
      prisma.facultyYear.count({ where: { facultyId: card.id, isActive: true } }),
    ]);
    const same =
      card.published === published &&
      card.drafts === drafts &&
      card.pendingReceipts === receipts &&
      card.activeSubscribers === subscribers.length &&
      (open === 0) === (card.interested !== null);
    expect(
      `${card.name}: counts match (${card.published} publiées, ${card.drafts} brouillons, ${card.activeSubscribers} abonnés, ${card.pendingReceipts} reçus)`,
      same,
      `direct: ${published} / ${drafts} / ${subscribers.length} / ${receipts}, open ${open}`,
    );
  }
  const totalPending = await prisma.paymentProof.count({ where: { status: "PENDING" } });
  expect("global pending receipts badge", pendingReceipts === totalPending);
}

async function checkOpenYear(adminId: string, facultyId: string) {
  console.log("Open a year (Constantine)");
  const opened = await prisma.facultyYear.findMany({ where: { facultyId }, select: { studyYearId: true } });
  const level = await prisma.studyYear.findFirst({
    where: { id: { notIn: opened.map((o) => o.studyYearId) } },
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true },
  });
  if (!level) {
    console.log("  (every level is already open in Constantine: skipped)");
    return;
  }

  const day = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  const values = facultyYearFieldsSchema.parse({ priceDzd: 5000, isActive: true, launch: true, promoPriceDzd: "3500", promoEndDay: day });
  const { id } = await faculties.openFacultyYear(adminId, facultyId, level.id, values);
  try {
    const row = (await faculties.listFacultyYearsAdmin(facultyId)).find((r) => r.level.id === level.id);
    expect(`${level.name} opened with its launch price`, row?.year?.id === id && row.year.promoPriceDzd === 3500 && row.year.priceDzd === 5000);
    expect("second open refused", await refusedWith(faculties.openFacultyYear(adminId, facultyId, level.id, values), "déjà ouverte"));

    const edited = { ...values, priceDzd: 5500 };
    await faculties.updateFacultyYear(adminId, facultyId, id, edited, values);
    expect("price edited", (await prisma.facultyYear.findUnique({ where: { id }, select: { priceDzd: true } }))?.priceDzd === 5500);
    expect("stale edit refused", await refusedWith(faculties.updateFacultyYear(adminId, facultyId, id, values, values), "entre-temps"));

    expect(
      "launch price above the price refused by the form",
      !facultyYearFieldsSchema.safeParse({ priceDzd: 5000, isActive: true, launch: true, promoPriceDzd: 6000, promoEndDay: day }).success,
    );
    expect(
      "launch price above the price refused by the database (French message)",
      await refusedWith(faculties.updateFacultyYear(adminId, facultyId, id, { ...edited, promoPriceDzd: 9000 }, edited), "prix de lancement"),
    );

    const cleared = { ...edited, promoPriceDzd: null, promoEndsAt: null };
    await faculties.updateFacultyYear(adminId, facultyId, id, cleared, edited);
    const after = await prisma.facultyYear.findUnique({ where: { id }, select: { promoPriceDzd: true, promoEndsAt: true } });
    expect("launch price switched off clears both", after?.promoPriceDzd === null && after.promoEndsAt === null);

    const audits = await prisma.auditLog.count({ where: { actorId: adminId, entityType: "faculty_year", entityId: id, createdAt: { gte: startedAt } } });
    expect("open and edits audited", audits === 3);

    const removed = await faculties.deleteFacultyYear(adminId, facultyId, id);
    expect("empty year deleted", removed.ok && (await prisma.facultyYear.count({ where: { id } })) === 0);
  } finally {
    await prisma.facultyYear.deleteMany({ where: { id } });
  }
}

async function checkUsedYear(adminId: string, algerId: string, otherId: string) {
  console.log("Used year (Alger 3A)");
  const year = await prisma.facultyYear.findFirstOrThrow({ where: { facultyId: algerId, studyYear: { slug: "3a" } }, select: { id: true } });
  const blocked = await faculties.deleteFacultyYear(adminId, algerId, year.id);
  const [modules, subscriptions] = await Promise.all([
    prisma.module.count({ where: { facultyYearId: year.id } }),
    prisma.subscription.count({ where: { facultyYearId: year.id } }),
  ]);
  expect(
    "delete refused with the right counts",
    !blocked.ok && blocked.modules === modules && blocked.subscriptions === subscriptions && modules > 0,
    JSON.stringify(blocked),
  );
  expect("still there", (await prisma.facultyYear.count({ where: { id: year.id } })) === 1);

  console.log("Another faculty's URL");
  expect("can't hide Alger's year", await refusedWith(faculties.setFacultyYearActive(adminId, otherId, year.id, false), "Introuvable"));
  expect("can't delete Alger's year", await refusedWith(faculties.deleteFacultyYear(adminId, otherId, year.id), "Introuvable"));
  const fields = await prisma.facultyYear.findUniqueOrThrow({
    where: { id: year.id },
    select: { priceDzd: true, isActive: true, promoPriceDzd: true, promoEndsAt: true },
  });
  expect("can't edit Alger's year", await refusedWith(faculties.updateFacultyYear(adminId, otherId, year.id, fields, fields), "Introuvable"));
}

async function checkLevels(adminId: string) {
  console.log("Levels (global)");
  const levels = await faculties.listLevelsAdmin();
  const [first, second] = levels;
  const original = { name: first.name, slug: first.slug };
  try {
    await faculties.updateLevel(adminId, first.id, { name: `${first.name} (test)`, slug: first.slug }, original);
    expect("level renamed", (await prisma.studyYear.findUnique({ where: { id: first.id }, select: { name: true } }))?.name === `${first.name} (test)`);
    expect("stale rename refused", await refusedWith(faculties.updateLevel(adminId, first.id, original, original), "entre-temps"));
    expect(
      "another level's slug refused",
      await refusedWith(faculties.updateLevel(adminId, first.id, { name: `${first.name} (test)`, slug: second.slug }, { name: `${first.name} (test)`, slug: first.slug }), "déjà"),
    );
    expect("faculties count per level", levels.every((l) => l.facultiesCount >= 0) && first.facultiesCount > 0);
  } finally {
    await prisma.studyYear.update({ where: { id: first.id }, data: original });
  }
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  if (!admin) throw new Error("No seeded admin: run `npm run seed:demo` first");
  // Straight from the database: `@/server/faculties` needs Next (notFound)
  const [alger, oran, constantine] = await Promise.all(
    ["alger", "oran", "constantine"].map((slug) => prisma.faculty.findUnique({ where: { slug }, select: { id: true } })),
  );
  if (!alger || !oran || !constantine) throw new Error("Alger, Oran and Constantine are needed: run `npm run seed:demo` first");
  try {
    await checkCards();
    await checkOpenYear(admin.id, constantine.id);
    await checkUsedYear(admin.id, alger.id, oran.id);
    await checkLevels(admin.id);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await prisma.auditLog.deleteMany({
      where: { actorId: admin.id, entityType: { in: ["faculty_year", "study_year"] }, createdAt: { gte: startedAt } },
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
    console.log(failures === 0 ? "\nAll admin faculties checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
