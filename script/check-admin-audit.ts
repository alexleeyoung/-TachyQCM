// Audit log checks: npm run admin-audit:check
//
// Against the seeded dev branch only (refused anywhere else, like the demo seed):
// 1. a temporary faculty goes through the real services (create, show / hide, open a year,
//    price, module, courses, deletes); its rows carry the faculty, read as French sentences,
//    page with the cursor and diff exactly the changed fields. Its rows are deleted at the end.
// 2. every entity type already in the log reads as a sentence (no "undefined", no fallback).
// 3. 100 000 rows inserted in a transaction that is rolled back: the page queries are timed
//    with EXPLAIN ANALYZE (server time) and through Prisma.
// Runs tsx with `--conditions=react-server`.

import "dotenv/config"; // must stay first: src/lib/prisma.ts reads DATABASE_URL on import

import { AUDIT_ENTITY_TYPES, auditEntityLink, auditStateFromParams, summarizeAudit } from "@/lib/admin/audit";
import { changedRows, diffObjects } from "@/lib/admin/audit-diff";
import { levelShort } from "@/lib/faculty/labels";
import { prisma } from "@/lib/prisma";
import { facultyYearFieldsSchema } from "@/lib/validations/admin/structure";
import * as audit from "@/server/admin/audit";
import * as faculties from "@/server/admin/faculties";
import * as modules from "@/server/admin/modules";
import type { AuditActionName, AuditRow } from "@/types/admin-audit";

import { assertDemoSeedAllowed } from "../prisma/seed-demo/guard";

assertDemoSeedAllowed();

const TEST_SLUG = "verif-audit";
const TEST_NAME = "Vérif Audit";
const PERF_ROWS = 100_000;
/** Server time a page query may take on 100 000 rows. */
const MAX_MS = 50;
let failures = 0;

function expect(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✔ ${label}`);
  else {
    failures++;
    console.error(`  ✘ ${label}${detail ? ` (${detail})` : ""}`);
  }
}

const UNREADABLE = /undefined|null|NaN|\[object/;

async function removeTestFaculty() {
  const faculty = await prisma.faculty.findUnique({ where: { slug: TEST_SLUG }, select: { id: true } });
  if (faculty) {
    const inFaculty = { facultyYear: { facultyId: faculty.id } };
    await prisma.course.deleteMany({ where: { module: inFaculty } });
    await prisma.module.deleteMany({ where: inFaculty });
    await prisma.facultyYear.deleteMany({ where: { facultyId: faculty.id } });
    await prisma.faculty.delete({ where: { id: faculty.id } });
  }
}

async function cleanupRows(facultyId: string | null) {
  if (facultyId) await prisma.auditLog.deleteMany({ where: { facultyId } });
}

// ------------------------------------------------------------
// 1. A faculty through the real services
// ------------------------------------------------------------

async function checkFixture(adminId: string): Promise<string | null> {
  console.log("Fixture: a temporary faculty through the services");
  await removeTestFaculty();
  const created = await faculties.createFaculty(adminId, { name: TEST_NAME, slug: TEST_SLUG, fullName: "Faculté de médecine de Vérif", code: "VQA", color: "teal" });
  const fid = created.id;
  await faculties.setFacultyActive(adminId, fid, true);
  await faculties.setFacultyActive(adminId, fid, false);

  const level = await prisma.studyYear.findFirstOrThrow({ orderBy: { sortOrder: "asc" }, select: { id: true, slug: true, name: true } });
  const values = facultyYearFieldsSchema.parse({ priceDzd: 5000, isActive: true, launch: false, promoPriceDzd: "", promoEndDay: "" });
  const year = await faculties.openFacultyYear(adminId, fid, level.id, values);
  await faculties.updateFacultyYear(adminId, fid, year.id, { ...values, priceDzd: 5500 }, values);

  const mod = await modules.createModule(adminId, fid, year.id, "Vérif Cardio");
  await modules.renameModule(adminId, fid, mod.id, "Vérif Cardiologie", "Vérif Cardio");
  const courses = await modules.createCourses(adminId, fid, mod.id, ["Vérif HTA", "Vérif IC"]);
  for (const id of courses.ids) await modules.deleteCourse(adminId, fid, id);
  await modules.deleteModule(adminId, fid, mod.id);
  await faculties.deleteFacultyYear(adminId, fid, year.id);
  await faculties.deleteFaculty(adminId, fid);

  const written = await prisma.auditLog.count({ where: { OR: [{ entityId: { in: [fid, year.id, mod.id, ...courses.ids] } }] } });
  const withFaculty = await prisma.auditLog.count({ where: { facultyId: fid } });
  expect(`every row carries the faculty (${withFaculty}/${written})`, written >= 11 && withFaculty === written);

  const state = auditStateFromParams({ faculty: fid });
  const page = await audit.listAuditLogs(state);
  const sentences = page.items.map((i) => i.summary);
  expect("listed with the faculty filter", page.items.length === written && page.nextCursor === null);
  const expected = [
    `a créé la faculté ${TEST_NAME}`,
    `a affiché ${TEST_NAME}`,
    `a masqué ${TEST_NAME}`,
    `a ouvert ${levelShort(level)} à ${TEST_NAME}`,
    "a renommé le module Vérif Cardio → Vérif Cardiologie",
    "a ajouté le cours Vérif HTA à",
    "a supprimé le cours Vérif IC",
    "a supprimé le module Vérif Cardiologie",
    `a fermé ${levelShort(level)} à ${TEST_NAME}`,
    `a supprimé la faculté ${TEST_NAME}`,
  ];
  expect("no « supprimée » once the faculty is gone (names read back from the log)", !sentences.some((s) => /supprimée? [:(]|faculté supprimée|année supprimée|module supprimé/.test(s)), sentences.join(" | "));
  for (const sentence of expected) expect(`« ${sentence}… »`, sentences.some((s) => s.startsWith(sentence)), sentences.join(" | "));
  expect("price sentence", sentences.some((s) => /^a changé le prix de .* : 5\s000 DA → 5\s500 DA$/u.test(s)));
  expect("newest first", page.items.every((item, i) => i === 0 || page.items[i - 1].createdAt >= item.createdAt));

  console.log("Cursor pages");
  const seen: string[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 10; i++) {
    const next = await audit.listAuditLogs(auditStateFromParams({ faculty: fid, cursor }), 3);
    seen.push(...next.items.map((item) => item.id));
    if (!next.nextCursor) break;
    cursor = next.nextCursor;
  }
  expect("pages of 3 give every row once, in order", JSON.stringify(seen) === JSON.stringify(page.items.map((i) => i.id)));

  console.log("Diff and history");
  const priceRow = page.items.find((i) => i.summary.startsWith("a changé le prix"));
  if (priceRow) {
    const entry = await audit.getAuditEntry(priceRow.id);
    const changed = changedRows(diffObjects(entry.before, entry.after)).map((r) => r.key);
    expect("the diff shows exactly the changed field", JSON.stringify(changed) === '["priceDzd"]', changed.join(","));
    expect("no link to a deleted year", entry.link === null);
  }
  const history = await audit.getEntityHistory(["faculty"], fid);
  expect("faculty history: its own rows, newest first", history.length === 4 && history[0].summary.startsWith("a supprimé la faculté"), `${history.length}`);
  const filtered = await audit.listAuditLogs(auditStateFromParams({ faculty: fid, action: "DELETE", type: "course" }));
  expect("action + type filters", filtered.items.length === 2 && filtered.items.every((i) => i.action === "DELETE" && i.entityType === "course"));
  return fid;
}

// ------------------------------------------------------------
// 2. Every type already in the log reads as a sentence
// ------------------------------------------------------------

async function checkExistingTypes() {
  console.log("Every entity type in the log");
  const types = await prisma.auditLog.groupBy({ by: ["entityType"], _count: { _all: true } });
  for (const { entityType, _count } of types) {
    const rows = await prisma.auditLog.findMany({
      where: { entityType },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, createdAt: true, actorId: true, action: true, entityType: true, entityId: true, facultyId: true, before: true, after: true },
    });
    const auditRows: AuditRow[] = rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), action: r.action as AuditActionName }));
    const names = await audit.resolveAuditNames(auditRows);
    const sentences = auditRows.map((r) => summarizeAudit(r, names));
    const known = (AUDIT_ENTITY_TYPES as readonly string[]).includes(entityType);
    const bad = sentences.filter((s) => UNREADABLE.test(s));
    expect(`${entityType} (${_count._all} rows): ${sentences[0]}`, known && bad.length === 0, bad[0] ?? (known ? "" : "unknown type"));
    auditRows.slice(0, 3).forEach((r) => auditEntityLink(r, names));
  }
  const nulls = await prisma.auditLog.groupBy({ by: ["entityType"], where: { facultyId: null }, _count: { _all: true } });
  console.log(`  rows without faculty: ${nulls.map((n) => `${n.entityType} ${n._count._all}`).join(", ") || "none"}`);
  // Demo seed rows use an older shape for code batches (no faculty year)
  const unexpected = nulls.filter((n) => !["study_year", "user", "faculty_year", "module", "course", "exam", "subscription", "approval_code_batch"].includes(n.entityType));
  expect("only global (or long-deleted) entities lack a faculty", unexpected.length === 0, unexpected.map((n) => n.entityType).join(","));
}

// ------------------------------------------------------------
// 3. 100 000 rows, rolled back
// ------------------------------------------------------------

class Rollback extends Error {}

type Plan = { "Execution Time": number; Plan: { "Node Type": string } }[];

async function checkPerformance(adminId: string) {
  console.log(`Speed with ${PERF_ROWS.toLocaleString("fr-FR")} more rows (rolled back)`);
  const alger = await prisma.faculty.findUniqueOrThrow({ where: { slug: "alger" }, select: { id: true } });
  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`
          INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, faculty_id, before, after, created_at)
          SELECT 'perf-' || g, ${adminId}, (ARRAY['CREATE','UPDATE','DELETE','PUBLISH'])[1 + g % 4]::"AuditAction",
                 (ARRAY['question','exam','course','subscription'])[1 + g % 4], 'perf-entity-' || (g % 5000),
                 CASE WHEN g % 3 = 0 THEN NULL ELSE ${alger.id} END,
                 '{"status":"DRAFT"}'::jsonb, '{"status":"PUBLISHED"}'::jsonb,
                 now() - (g * interval '5 minutes')
          FROM generate_series(1, ${PERF_ROWS}) g`;
        await tx.$executeRaw`ANALYZE audit_logs`;
        const deep = await tx.$queryRaw<{ created_at: Date; id: string }[]>`
          SELECT created_at, id FROM audit_logs ORDER BY created_at DESC, id DESC OFFSET 60000 LIMIT 1`;

        const cols = `id, created_at, actor_id, action, entity_type, entity_id, faculty_id, before, after`;
        const queries: [string, string, unknown[]][] = [
          ["first page", `SELECT ${cols} FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 51`, []],
          ["page 1 200 (cursor)", `SELECT ${cols} FROM audit_logs WHERE (created_at < $1 OR (created_at = $1 AND id < $2)) ORDER BY created_at DESC, id DESC LIMIT 51`, [deep[0].created_at, deep[0].id]],
          ["faculty filter", `SELECT ${cols} FROM audit_logs WHERE faculty_id = $1 ORDER BY created_at DESC, id DESC LIMIT 51`, [alger.id]],
          ["actor + action", `SELECT ${cols} FROM audit_logs WHERE actor_id = $1 AND action::text = 'PUBLISH' ORDER BY created_at DESC, id DESC LIMIT 51`, [adminId]],
          ["entity history", `SELECT ${cols} FROM audit_logs WHERE entity_type = 'question' AND entity_id = 'perf-entity-4' ORDER BY created_at DESC, id DESC LIMIT 10`, []],
        ];
        for (const [label, sql, params] of queries) {
          const [{ "QUERY PLAN": plan }] = await tx.$queryRawUnsafe<{ "QUERY PLAN": Plan }[]>(`EXPLAIN (ANALYZE, FORMAT JSON) ${sql}`, ...params);
          const ms = plan[0]["Execution Time"];
          expect(`${label}: ${ms.toFixed(1)} ms on the server (${plan[0].Plan["Node Type"]})`, ms < MAX_MS);
        }

        const started = performance.now();
        await tx.auditLog.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 51, select: { id: true, entityType: true, before: true, after: true } });
        console.log(`  first page through Prisma, network included: ${(performance.now() - started).toFixed(0)} ms`);
        throw new Rollback();
      },
      { timeout: 180_000, maxWait: 20_000 },
    );
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  const left = await prisma.auditLog.count({ where: { id: { startsWith: "perf-" } } });
  expect("rolled back: no test row left", left === 0);
}

async function main() {
  const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" }, select: { id: true } });
  let fid: string | null = null;
  try {
    fid = await checkFixture(admin.id);
    await checkExistingTypes();
    await checkPerformance(admin.id);
  } finally {
    await cleanupRows(fid);
    await removeTestFaculty();
    const left = fid ? await prisma.auditLog.count({ where: { facultyId: fid } }) : 0;
    console.log(left === 0 ? "Cleanup done." : `Cleanup left ${left} rows.`);
  }
  if (failures > 0) {
    console.error(`\n${failures} check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("\nAll audit checks passed.");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
