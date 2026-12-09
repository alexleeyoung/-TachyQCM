import { describe, expect, it } from "vitest";

import { emptyNames, summarizeAudit } from "@/lib/admin/audit";
import { buildCoverage, EXAM_TABLE, queryExams } from "@/lib/admin/exams";
import { tableStateFromParams } from "@/lib/admin/table-url";
import {
  acceptedRate,
  assignedToOther,
  assignmentState,
  authorBankPath,
  fillWeeks,
  lastWeeks,
  monthStartDay,
  requestLabel,
  requestResultPath,
  teamPath,
  teamTabFrom,
  weekStart,
} from "@/lib/admin/team";
import { contentRequestSchema } from "@/lib/validations/admin/team";
import { workNavFor } from "@/lib/work-navigation";
import { editorExamsView } from "@/lib/work/paths";
import type { AdminExamRow } from "@/types/admin-exams";
import type { AuditRow } from "@/types/admin-audit";
import type { ExamAssignee } from "@/types/admin-team";

const amine: ExamAssignee = { id: "u1", name: "Amine B.", assignedAt: "2026-12-01T10:00:00.000Z", doneAt: null };
const sara: ExamAssignee = { id: "u2", name: "Sara K.", assignedAt: "2026-12-01T10:00:00.000Z", doneAt: "2026-12-05T10:00:00.000Z" };

function exam(over: Partial<AdminExamRow>): AdminExamRow {
  return {
    id: "e",
    moduleId: "cardio",
    moduleName: "Cardiologie",
    facultyYearId: "y3",
    studyYearName: "3ème année",
    studyYearSlug: "3a",
    studyYearOrder: 3,
    kind: "EXTERNAT",
    examYear: 2024,
    period: "P1",
    isFreeSample: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    published: 10,
    drafts: 0,
    deleted: 0,
    cases: 0,
    ...over,
  };
}

describe("assignments (T1, T2)", () => {
  it("state of an exam: nobody, being typed, done", () => {
    expect(assignmentState(null)).toBe("none");
    expect(assignmentState(undefined)).toBe("none");
    expect(assignmentState(amine)).toBe("open");
    expect(assignmentState(sara)).toBe("done");
  });

  it("warns only when someone else is still typing it", () => {
    expect(assignedToOther(amine, "u2")).toEqual(amine);
    expect(assignedToOther(amine, "u1")).toBeNull();
    expect(assignedToOther(sara, "u1")).toBeNull();
    expect(assignedToOther(null, "u1")).toBeNull();
  });

  it("filters and counts exams by assignment", () => {
    const rows = [exam({ id: "a", assignee: amine }), exam({ id: "b", assignee: sara, period: "P2" }), exam({ id: "c", period: "P3" })];
    const page = queryExams(rows, tableStateFromParams({ assignment: "open,none" }, EXAM_TABLE));
    expect(page.rows.map((r) => r.id).sort()).toEqual(["a", "c"]);
    expect(Object.fromEntries(page.options.assignment.map((o) => [o.value, o.count]))).toEqual({ none: 1, open: 1, done: 1 });
  });

  it("coverage cells carry the assignee", () => {
    const grid = buildCoverage([exam({ id: "a", assignee: amine }), exam({ id: "b", period: "P2" })], "EXTERNAT", new Date("2026-12-09T10:00:00Z"));
    const row2024 = grid.rows.find((r) => r.year === 2024)!;
    expect(row2024.cells.find((c) => c.period === "P1")?.exam?.assignee).toEqual(amine);
    expect(row2024.cells.find((c) => c.period === "P2")?.exam?.assignee).toBeNull();
  });
});

describe("workspace exam picker views", () => {
  it("opens 'À saisir' when something is assigned and no table filter is set", () => {
    expect(editorExamsView({}, true)).toEqual({ view: "assigned", defaultView: "assigned" });
    expect(editorExamsView({}, false)).toEqual({ view: "table", defaultView: "table" });
    expect(editorExamsView({ mine: "1" }, true).view).toBe("table");
    expect(editorExamsView({ view: "coverage" }, true).view).toBe("coverage");
    expect(editorExamsView({ view: "bogus" }, true).view).toBe("assigned");
  });
});

describe("requests (T3)", () => {
  const base = { moduleName: "Cardiologie", examKind: null, examYear: null, period: null, courseName: null } as const;

  it("labels an exam or a course request", () => {
    expect(requestLabel({ ...base, kind: "EXAM", examKind: "EXTERNAT", examYear: 2024, period: "P2" })).toBe("Cardiologie 2024 · P2 · Externat");
    expect(requestLabel({ ...base, kind: "COURSE", courseName: "Myocardite" })).toBe("cours « Myocardite » (Cardiologie)");
  });

  it("links a done exam request to the new exam in the workspace only", () => {
    expect(requestResultPath("oran", { kind: "EXAM", status: "DONE", resultId: "ex1" })).toBe("/redaction/oran/exams/ex1");
    expect(requestResultPath("oran", { kind: "EXAM", status: "REJECTED", resultId: null })).toBeNull();
    expect(requestResultPath("oran", { kind: "COURSE", status: "DONE", resultId: "c1" })).toBeNull();
  });

  it("validates the request form (empty note → null, course name required)", () => {
    const ok = contentRequestSchema.parse({ kind: "EXAM", moduleId: "m1", examKind: "EXTERNAT", examYear: "2024", period: "P1", note: "  " });
    expect(ok).toMatchObject({ kind: "EXAM", examYear: 2024, note: null });
    expect(contentRequestSchema.safeParse({ kind: "COURSE", moduleId: "m1", courseName: "x" }).success).toBe(false);
    expect(contentRequestSchema.safeParse({ kind: "EXAM", moduleId: "m1", examKind: "EXTERNAT", examYear: 1900, period: "P1" }).success).toBe(false);
  });
});

describe("team page (T4)", () => {
  const now = new Date("2026-12-09T10:00:00Z"); // Wednesday

  it("weeks start on Monday, Algiers time", () => {
    expect(weekStart("2026-12-09")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday
    expect(lastWeeks(now)).toEqual(["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"]);
    // Sunday 23:30 UTC is already Monday 00:30 in Algiers
    expect(lastWeeks(new Date("2026-12-06T23:30:00Z"), 1)).toEqual(["2026-12-07"]);
    expect(monthStartDay(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
  });

  it("fills the missing weeks with 0", () => {
    expect(fillWeeks(["2026-11-30", "2026-12-07"], [{ week: "2026-12-07", n: 4 }])).toEqual([0, 4]);
  });

  it("accepted rate: published without being sent back, among reviewed", () => {
    expect(acceptedRate(0, 0)).toBeNull();
    expect(acceptedRate(3, 4)).toBe(75);
    expect(acceptedRate(2, 3)).toBe(67);
  });

  it("paths and tabs", () => {
    expect(teamPath("oran")).toBe("/admin/oran/team");
    expect(teamPath("oran", "requests")).toBe("/admin/oran/team?tab=requests");
    expect(authorBankPath("oran", "u1")).toBe("/admin/oran/questions?author=u1");
    expect(teamTabFrom("requests")).toBe("requests");
    expect(teamTabFrom("nope")).toBe("team");
  });

  it("'Équipe' is in the admin faculty nav only", () => {
    const labels = (sections: ReturnType<typeof workNavFor>) => sections.flatMap((s) => s.items.map((i) => i.label));
    expect(labels(workNavFor("admin", "ADMIN", "oran"))).toContain("Équipe");
    expect(labels(workNavFor("editor", "SUB_ADMIN", "oran"))).not.toContain("Équipe");
  });
});

describe("audit sentences", () => {
  const names = emptyNames();
  names.exams = { ex: { label: "Cardiologie 2024 · P2 · Externat", facultyId: "ora" } };
  names.modules = { mod: { name: "Cardiologie", facultyYearId: "fy" } };
  names.users = { u1: { label: "Amine Benali", email: "amine@example.test" } };
  const row = (entityType: string, action: AuditRow["action"], before: unknown, after: unknown): AuditRow => ({
    id: "a",
    createdAt: "2026-12-09T10:00:00.000Z",
    actorId: "admin",
    action,
    entityType,
    entityId: entityType === "exam" ? "ex" : "r1",
    facultyId: "ora",
    before,
    after,
  });
  const say = (r: AuditRow) => summarizeAudit(r, names);

  it("assignments", () => {
    expect(say(row("exam", "UPDATE", { assignedTo: null }, { assignedTo: "u1" }))).toBe("a attribué l'examen Cardiologie 2024 · P2 · Externat à Amine Benali");
    expect(say(row("exam", "UPDATE", { assignedTo: "u1" }, { assignedTo: null }))).toBe("a retiré l'attribution de l'examen Cardiologie 2024 · P2 · Externat");
    expect(say(row("exam", "UPDATE", { assignmentDone: false }, { assignmentDone: true }))).toBe("a marqué l'examen Cardiologie 2024 · P2 · Externat comme terminé");
  });

  it("requests", () => {
    expect(say(row("content_request", "CREATE", null, { kind: "EXAM", moduleId: "mod", examKind: "EXTERNAT", examYear: 2023, period: "P1" }))).toBe(
      "a demandé l'examen Cardiologie 2023 · P1 · Externat",
    );
    expect(say(row("content_request", "CREATE", null, { kind: "COURSE", moduleId: "mod", courseName: "Myocardite" }))).toBe(
      "a demandé le cours « Myocardite » (Cardiologie)",
    );
    expect(say(row("content_request", "UPDATE", { status: "OPEN" }, { status: "REJECTED", label: "Cardiologie 2023 · P1 · Externat" }))).toBe(
      "a refusé la demande Cardiologie 2023 · P1 · Externat",
    );
  });
});
