// Admin faculties checks: npm run admin-faculties:check
//
// Calls the real services against the seeded dev branch (refused anywhere else,
// like the demo seed): faculty cards vs direct counts, opening a year in a faculty
// (twice refused, price and launch price, delete while empty), refused deletes of a
// used year, another faculty's URL refused, and level rename (stale / duplicate).
// Part 4.2: a temporary "verif-test" faculty is created, edited, hidden, given an emblem
// (when the public bucket is set), filled by copying Alger's 3A twice, its interested
// people notified (fake sender) twice, then deleted; Alger's slug / code locks and refused delete.
// Part 5: the Oran sub admin added to / removed from Alger (guard of every faculty action,
// email checks), their badge limited to their faculties, and a temporary student's Alger 3A
// transferred to Oran (active and upcoming periods, refused to a level not open, source CHECK).
// Everything it creates or changes is put back, and this run's audit rows are deleted.
// (`publishedAt` on the first publish is checked by admin-exams:check.)
// Runs tsx with `--conditions=react-server` (see check-dashboard.ts).

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { AdminError } from "@/lib/admin/action-result";
import { prisma } from "@/lib/prisma";
import { isPublicStorageConfigured } from "@/lib/r2";
import { facultyYearFieldsSchema } from "@/lib/validations/admin/structure";
import * as copy from "@/server/admin/copy-structure";
import * as faculties from "@/server/admin/faculties";
import * as subscriptions from "@/server/admin/subscriptions";
import { getStaffCounts } from "@/server/staff";
import { assertStaffFaculty, loadStaffFacultyIds } from "@/server/staff-faculties";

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

// ------------------------------------------------------------
// Part 4.2: managing faculties
// ------------------------------------------------------------

const TEST_SLUG = "verif-test";

/** A square 256×256 "PNG" header: enough for the server's checks (type, size, square). */
function fakePng(extraBytes = 0): Uint8Array {
  const b = new Uint8Array(64 + extraBytes);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, 256);
  new DataView(b.buffer).setUint32(20, 256);
  b[63] = Math.floor(Math.random() * 256); // a new hash on each call
  return b;
}

async function removeTestFaculty() {
  const faculty = await prisma.faculty.findUnique({ where: { slug: TEST_SLUG }, select: { id: true } });
  if (!faculty) return;
  const inFaculty = { facultyYear: { facultyId: faculty.id } };
  await prisma.course.deleteMany({ where: { module: inFaculty } });
  await prisma.module.deleteMany({ where: inFaculty });
  await prisma.facultyYear.deleteMany({ where: { facultyId: faculty.id } });
  await prisma.faculty.delete({ where: { id: faculty.id } });
}

async function checkManageFaculty(adminId: string, alger: { id: string }) {
  console.log("Create / edit / hide / delete");
  await removeTestFaculty();
  const fields = { name: "Vérif Test", slug: TEST_SLUG, fullName: "Faculté de médecine de Vérif", code: "VQZ", color: "teal" as const };
  const created = await faculties.createFaculty(adminId, fields);
  const row = await prisma.faculty.findUniqueOrThrow({ where: { id: created.id }, select: { isActive: true, sortOrder: true } });
  const maxOrder = await prisma.faculty.aggregate({ _max: { sortOrder: true } });
  expect("created hidden and last", !row.isActive && row.sortOrder === maxOrder._max.sortOrder);
  expect("same name (other case) refused", await refusedWith(faculties.createFaculty(adminId, { ...fields, name: "vérif test", slug: "verif-autre", code: "VQY" }), "nom"));
  expect("same slug refused", await refusedWith(faculties.createFaculty(adminId, { ...fields, name: "Autre", code: "VQY" }), "slug"));
  expect("Alger's code refused", await refusedWith(faculties.createFaculty(adminId, { ...fields, name: "Autre", slug: "verif-autre", code: "ALG" }), "code"));

  const loaded = { ...fields, isActive: false };
  const edited = { ...loaded, fullName: "Faculté de médecine de Vérif-Test", color: "violet" as const, slug: "verif-test" };
  await faculties.updateFaculty(adminId, created.id, edited, loaded);
  expect("edited", (await prisma.faculty.findUniqueOrThrow({ where: { id: created.id }, select: { color: true } })).color === "violet");
  expect("stale edit refused", await refusedWith(faculties.updateFaculty(adminId, created.id, edited, loaded), "entre-temps"));

  await faculties.setFacultyActive(adminId, created.id, true);
  await faculties.setFacultyActive(adminId, created.id, false);
  expect("shown then hidden", !(await prisma.faculty.findUniqueOrThrow({ where: { id: created.id }, select: { isActive: true } })).isActive);

  console.log("Locks (Alger has content and codes)");
  const algerRow = await prisma.faculty.findUniqueOrThrow({
    where: { id: alger.id },
    select: { name: true, slug: true, fullName: true, code: true, color: true, isActive: true },
  });
  expect(
    "Alger's slug locked",
    await refusedWith(faculties.updateFaculty(adminId, alger.id, { ...algerRow, color: algerRow.color as "red", slug: "alger-centre" }, algerRow), "slug"),
  );
  const algerCodes = await prisma.approvalCode.count({ where: { facultyYear: { facultyId: alger.id } } });
  if (algerCodes > 0) {
    expect(
      "Alger's code locked (approval codes use it)",
      await refusedWith(faculties.updateFaculty(adminId, alger.id, { ...algerRow, color: algerRow.color as "red", code: "ALX" }, algerRow), "code"),
    );
  }
  const blocked = await faculties.deleteFaculty(adminId, alger.id);
  expect("Alger delete refused with counts", !blocked.ok && blocked.modules > 0, JSON.stringify(blocked));
  return created.id;
}

async function checkEmblem(adminId: string, facultyId: string) {
  console.log("Emblem");
  const pdf = await faculties.setFacultyEmblem(adminId, facultyId, new TextEncoder().encode("%PDF-1.7 fake"));
  const big = await faculties.setFacultyEmblem(adminId, facultyId, fakePng(301 * 1024));
  if (!isPublicStorageConfigured()) {
    expect("refused while the public bucket isn't configured", !pdf.ok && !big.ok && pdf.error.includes("indisponible"));
    console.log("  (R2_PUBLIC_BUCKET / NEXT_PUBLIC_R2_PUBLIC_URL not set: upload, replace and remove skipped)");
    return;
  }
  expect("PDF refused", !pdf.ok && pdf.error.includes("PNG"));
  expect("> 300 KB refused", !big.ok && big.error.includes("Ko"));
  const first = await faculties.setFacultyEmblem(adminId, facultyId, fakePng());
  const second = await faculties.setFacultyEmblem(adminId, facultyId, fakePng());
  const saved = await prisma.faculty.findUniqueOrThrow({ where: { id: facultyId }, select: { emblemKey: true } });
  expect("replace saves the new key", first.ok && second.ok && saved.emblemKey === second.emblemKey && second.emblemKey !== first.emblemKey);
  expect("old object deleted", first.ok && !(await publicObjectExists(first.emblemKey)));
  await faculties.removeFacultyEmblem(adminId, facultyId);
  const removed = await prisma.faculty.findUniqueOrThrow({ where: { id: facultyId }, select: { emblemKey: true } });
  expect("remove clears the key and deletes the object", removed.emblemKey === null && second.ok && !(await publicObjectExists(second.emblemKey)));
}

async function publicObjectExists(key: string): Promise<boolean> {
  const base = process.env.NEXT_PUBLIC_R2_PUBLIC_URL!.replace(/\/$/, "");
  const res = await fetch(`${base}/${key}?check=${Date.now()}`, { method: "HEAD" });
  return res.ok;
}

async function checkCopy(adminId: string, facultyId: string, algerId: string) {
  console.log("Copy structure (Alger 3A → test faculty)");
  const level = await prisma.studyYear.findUniqueOrThrow({ where: { slug: "3a" }, select: { id: true } });
  const values = facultyYearFieldsSchema.parse({ priceDzd: 4000, isActive: true, launch: false });
  expect("refused before the year is open", await refusedWith(copy.copyStructure(adminId, facultyId, algerId, [level.id]), "Ouvre d'abord"));
  await faculties.openFacultyYear(adminId, facultyId, level.id, values);

  const source = await prisma.module.findMany({ where: { facultyYear: { facultyId: algerId, studyYearId: level.id } }, select: { _count: { select: { courses: true } } } });
  const sourceCourses = source.reduce((n, m) => n + m._count.courses, 0);
  const [preview] = await copy.planCopyStructure(facultyId, algerId, [level.id]);
  expect("preview: every module new", preview.plan.newModules === source.length && preview.plan.newCourses === sourceCourses);

  const first = await copy.copyStructure(adminId, facultyId, algerId, [level.id]);
  const target = { facultyYear: { facultyId, studyYearId: level.id } };
  const [modules, courses, exams] = await Promise.all([
    prisma.module.count({ where: target }),
    prisma.course.count({ where: { module: target } }),
    prisma.exam.count({ where: { module: target } }),
  ]);
  expect(`copied ${first.modules} modules and ${first.courses} courses, no exam`, modules === source.length && courses === sourceCourses && exams === 0);
  const second = await copy.copyStructure(adminId, facultyId, algerId, [level.id]);
  expect("second copy adds nothing", second.modules === 0 && second.courses === 0 && (await prisma.module.count({ where: target })) === modules);
  const year = await prisma.facultyYear.findUniqueOrThrow({ where: { facultyId_studyYearId: { facultyId, studyYearId: level.id } }, select: { id: true } });
  // The open is a CREATE; each copy that adds something is one UPDATE
  const audits = await prisma.auditLog.count({ where: { actorId: adminId, entityType: "faculty_year", entityId: year.id, action: "UPDATE" } });
  expect("one audit row for the copy", audits === 1);
  expect("same faculty refused", await refusedWith(copy.copyStructure(adminId, facultyId, facultyId, [level.id]), "autre faculté"));
}

async function checkNotify(adminId: string, facultyId: string) {
  console.log("Prévenir");
  const emails = ["verif-a@tachyqcm.test", "verif-b@tachyqcm.test", "verif-c@tachyqcm.test"];
  await prisma.facultyInterest.createMany({ data: emails.map((email) => ({ facultyId, email })) });
  expect("refused while hidden", await refusedWith(faculties.notifyFacultyInterests(adminId, facultyId, { send: async () => undefined }), "visible"));
  await faculties.setFacultyActive(adminId, facultyId, true);

  const sentTo: string[] = [];
  const failing = await faculties.notifyFacultyInterests(adminId, facultyId, {
    send: async (to) => {
      if (to === emails[1]) throw new Error("boom");
      sentTo.push(to);
    },
  });
  expect("a failure stops and keeps that person pending", failing.error !== null && failing.remaining === 1 && sentTo.length === 2);

  const retried: string[] = [];
  const retry = await faculties.notifyFacultyInterests(adminId, facultyId, { send: async (to) => void retried.push(to) });
  expect("retry emails only who is left", retry.sent === 1 && retry.remaining === 0 && retried.join() === emails[1]);
  expect(
    "a third run sends nothing",
    await refusedWith(faculties.notifyFacultyInterests(adminId, facultyId, { send: async () => void retried.push("x") }), "déjà"),
  );
  expect("nobody emailed twice", retried.length === 1);
}

async function checkDeleteEmpty(adminId: string, facultyId: string) {
  console.log("Delete");
  const refused = await faculties.deleteFaculty(adminId, facultyId);
  expect("refused while it has copied modules", !refused.ok && refused.modules > 0);
  const inFaculty = { facultyYear: { facultyId } };
  await prisma.course.deleteMany({ where: { module: inFaculty } });
  await prisma.module.deleteMany({ where: inFaculty });
  const done = await faculties.deleteFaculty(adminId, facultyId);
  const left = await Promise.all([
    prisma.faculty.count({ where: { id: facultyId } }),
    prisma.facultyYear.count({ where: { facultyId } }),
    prisma.facultyInterest.count({ where: { facultyId } }),
  ]);
  expect("empty faculty deleted with its years and interests", done.ok && left.every((n) => n === 0), left.join("/"));
}

// ------------------------------------------------------------
// Part 5: sub admins per faculty and faculty transfer
// ------------------------------------------------------------

async function checkStaff(adminId: string, alger: { id: string }, oran: { id: string }) {
  console.log("Team (sub admins per faculty)");
  const sub = await prisma.user.findFirst({
    where: { role: "SUB_ADMIN", email: { endsWith: "@tachyqcm.test" }, staffFaculties: { some: { facultyId: oran.id }, none: { facultyId: alger.id } } },
    select: { id: true, email: true, role: true },
  });
  if (!sub) {
    console.log("  (no seeded Oran-only sub admin: skipped)");
    return;
  }
  const student = await prisma.user.findFirstOrThrow({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, select: { email: true } });

  expect("Oran sub admin works on Oran only", (await loadStaffFacultyIds(sub)).join() === oran.id);
  // The guard every faculty action (`facultyAction`: exams, modules…) runs before its service
  expect("unassigned: refused by an Alger action", await refusedWith(assertStaffFaculty(sub, alger.id), "pas accès"));
  expect("assigned: Oran action allowed", !(await refusedWith(assertStaffFaculty(sub, oran.id))));

  expect("a student can't be added", await refusedWith(faculties.assignStaff(adminId, alger.id, student.email), "pas sous-admin"));
  expect("an unknown email can't be added", await refusedWith(faculties.assignStaff(adminId, alger.id, "personne@nulle-part.test"), "pas sous-admin"));
  try {
    await faculties.assignStaff(adminId, alger.id, sub.email.toUpperCase());
    const team = await faculties.listFacultyStaff(alger.id);
    expect("assigned to Alger (email case ignored), listed in the team", team.some((m) => m.id === sub.id));
    expect("Alger action allowed at once", !(await refusedWith(assertStaffFaculty(sub, alger.id))));
    expect("second add refused", await refusedWith(faculties.assignStaff(adminId, alger.id, sub.email), "déjà"));

    await faculties.unassignStaff(adminId, alger.id, sub.id);
    expect("removed: refused again on the next call (E4)", await refusedWith(assertStaffFaculty(sub, alger.id), "pas accès"));
    expect("second remove refused", await refusedWith(faculties.unassignStaff(adminId, alger.id, sub.id), "plus partie"));
    const audits = await prisma.auditLog.findMany({
      where: { actorId: adminId, entityType: "faculty", entityId: alger.id, createdAt: { gte: startedAt } },
      select: { before: true, after: true },
    });
    const text = JSON.stringify(audits);
    expect("add and remove audited", text.includes("staffAdded") && text.includes("staffRemoved"));
  } finally {
    await prisma.staffFaculty.deleteMany({ where: { userId: sub.id, facultyId: alger.id } });
  }

  console.log("Sub admin badge");
  // One of their questions moved to Alger for the check (restored after), with an open report
  const algerQuestion = await prisma.question.findFirst({
    where: { deletedAt: null, exam: { module: { facultyYear: { facultyId: alger.id } } } },
    select: { id: true, createdById: true },
  });
  const reporter = await prisma.user.findFirstOrThrow({ where: { role: "USER", email: { endsWith: "@tachyqcm.test" } }, select: { id: true } });
  if (!algerQuestion) return;
  const before = (await getStaffCounts(sub.id, "SUB_ADMIN")).reports;
  const direct = await prisma.questionReport.count({
    where: { status: "OPEN", question: { createdById: sub.id, deletedAt: null, exam: { module: { facultyYear: { facultyId: oran.id } } } } },
  });
  expect(`badge = open reports on own Oran questions (${before})`, before === direct, `direct ${direct}`);
  let reportId: string | null = null;
  try {
    await prisma.question.update({ where: { id: algerQuestion.id }, data: { createdById: sub.id } });
    reportId = (await prisma.questionReport.create({ data: { userId: reporter.id, questionId: algerQuestion.id, reason: "TYPO" }, select: { id: true } })).id;
    expect("a report on their Alger question isn't counted", (await getStaffCounts(sub.id, "SUB_ADMIN")).reports === before);
  } finally {
    if (reportId) await prisma.questionReport.delete({ where: { id: reportId } });
    await prisma.question.update({ where: { id: algerQuestion.id }, data: { createdById: algerQuestion.createdById } });
  }
}

const TRANSFER_EMAIL = "verif-transfer@tachyqcm.test";

async function checkTransfer(adminId: string, alger: { id: string }, oran: { id: string }, constantine: { id: string }) {
  console.log("Faculty transfer (Alger 3A → Oran 3A)");
  await prisma.user.deleteMany({ where: { email: TRANSFER_EMAIL } });
  const [algerYear, oranYear] = await Promise.all(
    [alger.id, oran.id].map((facultyId) =>
      prisma.facultyYear.findFirst({ where: { facultyId, studyYear: { slug: "3a" }, isActive: true }, select: { id: true } }),
    ),
  );
  if (!algerYear || !oranYear) {
    console.log("  (3A isn't open in both Alger and Oran: skipped)");
    return;
  }
  const DAY = 86_400_000;
  const now = new Date();
  const at = (days: number) => new Date(now.getTime() + days * DAY);
  const user = await prisma.user.create({ data: { email: TRANSFER_EMAIL, name: "Vérif Transfert" }, select: { id: true } });
  const sent: string[] = [];
  const send = async (to: string, level: string, facultyName: string) => void sent.push(`${to}:${level}:${facultyName}`);
  try {
    const active = await prisma.subscription.create({
      data: { userId: user.id, facultyYearId: algerYear.id, source: "ADMIN_GRANT", startsAt: at(-82), expiresAt: at(283) },
      select: { id: true, expiresAt: true },
    });
    const found = await subscriptions.findTransferStudent(TRANSFER_EMAIL.toUpperCase(), now);
    expect("student found with their subscription", found.student?.subscriptions[0]?.label === "3A · Alger");

    expect(
      "refused to a faculty where 3A isn't open",
      await refusedWith(subscriptions.previewTransfer(active.id, constantine.id, now), "La 3ème année n'est pas ouverte à Constantine"),
    );
    const preview = await subscriptions.previewTransfer(active.id, oran.id, now);
    expect(`preview keeps 283 days (${preview.daysKept})`, preview.daysKept === 283 && preview.toLabel === "3A · Oran");

    const done = await subscriptions.transferSubscription(adminId, active.id, oran.id, { expiresAt: active.expiresAt.toISOString() }, { now, send });
    const [old, next] = await Promise.all([
      prisma.subscription.findUniqueOrThrow({ where: { id: active.id }, select: { expiresAt: true, facultyYearId: true } }),
      prisma.subscription.findUniqueOrThrow({ where: { id: done.subscriptionId }, select: { facultyYearId: true, source: true, grantedById: true, startsAt: true, expiresAt: true } }),
    ]);
    expect("old period ends now, row kept on Alger", old.expiresAt.getTime() === now.getTime() && old.facultyYearId === algerYear.id);
    expect(
      "new ADMIN_GRANT period on Oran 3A with the same time left",
      next.facultyYearId === oranYear.id && next.source === "ADMIN_GRANT" && next.grantedById === adminId && next.expiresAt.getTime() - next.startsAt.getTime() === 283 * DAY,
    );
    expect("student emailed", sent.length === 1 && sent[0].endsWith(":3A:Oran"));
    const audit = await prisma.auditLog.findFirst({ where: { actorId: adminId, entityType: "subscription", entityId: active.id }, select: { after: true } });
    expect("audited with transferredTo", JSON.stringify(audit?.after ?? null).includes(done.subscriptionId));
    expect(
      "a second transfer of the ended period is refused",
      await refusedWith(subscriptions.transferSubscription(adminId, active.id, oran.id, { expiresAt: active.expiresAt.toISOString() }, { now, send }), "terminé"),
    );

    console.log("Upcoming period (renewal) → after the target year's expiry");
    const upcoming = await prisma.subscription.create({
      data: { userId: user.id, facultyYearId: algerYear.id, source: "ADMIN_GRANT", startsAt: at(10), expiresAt: at(375) },
      select: { id: true, expiresAt: true },
    });
    const stale = { expiresAt: at(999).toISOString() };
    expect("stale preview refused", await refusedWith(subscriptions.transferSubscription(adminId, upcoming.id, oran.id, stale, { now, send }), "entre-temps"));
    const moved = await subscriptions.transferSubscription(adminId, upcoming.id, oran.id, { expiresAt: upcoming.expiresAt.toISOString() }, { now, send });
    const [movedOld, movedNew] = await Promise.all([
      prisma.subscription.findUniqueOrThrow({ where: { id: upcoming.id }, select: { startsAt: true, expiresAt: true } }),
      prisma.subscription.findUniqueOrThrow({ where: { id: moved.subscriptionId }, select: { startsAt: true, expiresAt: true } }),
    ]);
    expect("not-started period moved to end now", movedOld.expiresAt.getTime() === now.getTime() && movedOld.startsAt < movedOld.expiresAt);
    expect(
      "kept its 365 days, starting at the Oran expiry",
      moved.daysKept === 365 && movedNew.startsAt.getTime() === next.expiresAt.getTime() && movedNew.expiresAt.getTime() === next.expiresAt.getTime() + 365 * DAY,
    );

    console.log("Source CHECK");
    let refused = false;
    try {
      await prisma.$executeRaw`UPDATE subscriptions SET source = 'CODE' WHERE id = ${done.subscriptionId}`;
    } catch (error) {
      refused = String(error).includes("subscriptions_source_check");
    }
    expect("an ADMIN_GRANT row can't pretend to be a code", refused);
  } finally {
    await prisma.user.deleteMany({ where: { email: TRANSFER_EMAIL } });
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
    const testId = await checkManageFaculty(admin.id, alger);
    await checkEmblem(admin.id, testId);
    await checkCopy(admin.id, testId, alger.id);
    await checkNotify(admin.id, testId);
    await checkDeleteEmpty(admin.id, testId);
    await checkStaff(admin.id, alger, oran);
    await checkTransfer(admin.id, alger, oran, constantine);
  } catch (error) {
    failures++;
    console.error("✘ check crashed:", error);
  } finally {
    await removeTestFaculty();
    await prisma.auditLog.deleteMany({
      where: { actorId: admin.id, entityType: { in: ["faculty_year", "study_year", "faculty", "subscription"] }, createdAt: { gte: startedAt } },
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
