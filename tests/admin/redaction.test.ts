import { describe, expect, it } from "vitest";

import { authorName } from "@/lib/admin/authors";
import { can, canEditCase, canEditExam, canEditQuestion } from "@/lib/permissions";
import { caseEditorPaths, editorExamPaths, examOutlinePaths, questionEditorPaths, workFacultyPath } from "@/lib/work/paths";

const admin = { id: "a1", role: "ADMIN" as const };
const sub = { id: "s1", role: "SUB_ADMIN" as const };
const student = { id: "u1", role: "USER" as const };

describe("case ownership (canEditCase)", () => {
  it("lets admins edit any case, even one without a known author", () => {
    expect(canEditCase(admin, "s1")).toBe(true);
    expect(canEditCase(admin, null)).toBe(true);
  });

  it("lets a sub admin edit their own cases only", () => {
    expect(canEditCase(sub, "s1")).toBe(true);
    expect(canEditCase(sub, "s2")).toBe(false);
    // Typed before cases had an author: admins only
    expect(canEditCase(sub, null)).toBe(false);
  });

  it("never lets a student edit a case", () => {
    expect(canEditCase(student, "u1")).toBe(false);
  });
});

describe("exam ownership (canEditExam, direct publish)", () => {
  it("sub admins create exams and courses, and edit only the exams they created", () => {
    expect(can("SUB_ADMIN", "exam.manage") && can("SUB_ADMIN", "course.create")).toBe(true);
    expect(canEditExam(sub, "s1")).toBe(true);
    expect(canEditExam(sub, "s2")).toBe(false);
    // Created before exams had an author: admins only
    expect(canEditExam(sub, null)).toBe(false);
  });

  it("admins edit every exam, students none", () => {
    expect(canEditExam(admin, "s1") && canEditExam(admin, null)).toBe(true);
    expect(canEditExam(student, "u1")).toBe(false);
  });
});

describe("block moves follow the item's owner", () => {
  // A standalone question moves with canEditQuestion, a case (and the order inside it) with canEditCase
  it("sub admin: own question and own case yes, someone else's no", () => {
    expect(canEditQuestion(sub, "s1")).toBe(true);
    expect(canEditQuestion(sub, "s2")).toBe(false);
    expect(canEditCase(sub, "s2")).toBe(false);
  });

  it("admin: everything", () => {
    expect(canEditQuestion(admin, "s2")).toBe(true);
    expect(canEditCase(admin, "s2")).toBe(true);
  });
});

describe("author chip", () => {
  it("shortens to first name and initial", () => {
    expect(authorName({ name: "Amine Benali", email: "amine@x.dz" })).toBe("Amine B.");
    expect(authorName({ name: "  Sara   Ait  Ouali ", email: "s@x.dz" })).toBe("Sara O.");
    expect(authorName({ name: "Yanis", email: "y@x.dz" })).toBe("Yanis");
    expect(authorName({ name: null, email: "redac.oran@tachyqcm.test" })).toBe("redac.oran");
  });
});

describe("workspace paths", () => {
  it("builds the same pages in both areas", () => {
    expect(workFacultyPath("admin", "oran", "/exams")).toBe("/admin/oran/exams");
    expect(workFacultyPath("editor", "oran", "/exams")).toBe("/redaction/oran/exams");
    expect(workFacultyPath("editor", "oran")).toBe("/redaction/oran");
  });

  it("gives the exam outline workspace links", () => {
    expect(editorExamPaths("oran", "e1")).toEqual({
      newQuestion: "/redaction/oran/exams/e1/questions/new",
      questionBase: "/redaction/oran/questions/",
      newCase: "/redaction/oran/exams/e1/cases/new",
      caseBase: "/redaction/oran/cases/",
    });
    expect(examOutlinePaths("admin", "oran", "e1").newCase).toBe("/admin/oran/exams/e1/cases/new");
  });

  it("keeps 'Enregistrer et suivante' inside a case", () => {
    expect(questionEditorPaths("editor", "oran", "e1", null)).toEqual({
      exam: "/redaction/oran/exams/e1",
      newQuestion: "/redaction/oran/exams/e1/questions/new",
      questionBase: "/redaction/oran/questions/",
      clinicalCase: undefined,
    });
    expect(questionEditorPaths("editor", "oran", "e1", "c1")).toMatchObject({
      newQuestion: "/redaction/oran/cases/c1/questions/new",
      clinicalCase: "/redaction/oran/cases/c1",
    });
  });

  it("never leaves the workspace from the case editor", () => {
    const paths = caseEditorPaths("editor", "oran", "e1");
    expect(Object.values(paths).every((p) => p.startsWith("/redaction/oran/"))).toBe(true);
  });
});
