import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { afterRegisterPath, isStudentRoute, studentHome } from "@/lib/auth/routes";
import { deName, filterFaculties, levelsSummary, yearRange } from "@/lib/faculty/labels";
import {
  STUDENT_SECTIONS,
  facultyPath,
  facultySlugOfPath,
  legacyStudentRedirect,
  parseStudentPath,
  readFacultyCookie,
  switchFacultyPath,
} from "@/lib/faculty/paths";
import { isValidFacultySlug, RESERVED_SLUGS } from "@/lib/faculty/slug";
import { buildRobots, buildSitemap } from "@/lib/site";
import { facultyInterestSchema } from "@/lib/validations/faculty";

describe("facultyPath", () => {
  it("prefixes the faculty", () => {
    expect(facultyPath("alger", "/dashboard")).toBe("/alger/dashboard");
    expect(facultyPath("oran", "sessions/new/qcm")).toBe("/oran/sessions/new/qcm");
    expect(facultyPath("alger", "/sessions/abc?q=3")).toBe("/alger/sessions/abc?q=3");
  });

  it("gives the landing page without a path", () => {
    expect(facultyPath("alger")).toBe("/alger");
    expect(facultyPath("alger", "/")).toBe("/alger");
  });
});

describe("student paths", () => {
  it("parses faculty student pages only", () => {
    expect(parseStudentPath("/alger/dashboard?year=3a")).toEqual({ slug: "alger", section: "dashboard" });
    expect(parseStudentPath("/tizi-ouzou/sessions/abc")).toEqual({ slug: "tizi-ouzou", section: "sessions" });
    expect(parseStudentPath("/alger")).toBeNull();
    expect(parseStudentPath("/dashboard")).toBeNull();
    expect(parseStudentPath("/admin/dashboard")).toBeNull();
    expect(parseStudentPath("/alger/inconnu")).toBeNull();
  });

  it("isStudentRoute follows the faculty paths", () => {
    for (const section of STUDENT_SECTIONS) expect(isStudentRoute(`/oran/${section}`), section).toBe(true);
    expect(isStudentRoute("/sessions/new/qcm")).toBe(false);
    expect(isStudentRoute("/settings/devices")).toBe(false);
  });

  it("finds the faculty of any path under it", () => {
    expect(facultySlugOfPath("/oran")).toBe("oran");
    expect(facultySlugOfPath("/oran/dashboard")).toBe("oran");
    expect(facultySlugOfPath("/login")).toBeNull();
    expect(facultySlugOfPath("/")).toBeNull();
  });

  it("builds the student home and the after-register page", () => {
    expect(studentHome("oran")).toBe("/oran/dashboard");
    expect(studentHome(null)).toBe("/continue");
    expect(afterRegisterPath("oran")).toBe("/oran/subscription");
    expect(afterRegisterPath(undefined)).toBe("/");
    expect(afterRegisterPath("admin")).toBe("/");
  });
});

describe("old URLs (R3)", () => {
  it("go to the same page in the remembered faculty", () => {
    expect(legacyStudentRedirect("/dashboard", "?year=3a", "oran")).toBe("/oran/dashboard?year=3a");
    expect(legacyStudentRedirect("/sessions/abc", "", "alger")).toBe("/alger/sessions/abc");
    expect(legacyStudentRedirect("/subscription", "", "alger")).toBe("/alger/subscription");
  });

  it("go to the picker without a valid cookie", () => {
    expect(legacyStudentRedirect("/dashboard", "", undefined)).toBe("/");
    expect(legacyStudentRedirect("/dashboard", "", "admin")).toBe("/");
    expect(legacyStudentRedirect("/dashboard", "", "../evil")).toBe("/");
  });

  it("leave other paths alone", () => {
    for (const path of ["/", "/alger", "/alger/dashboard", "/settings/devices", "/admin", "/login"]) {
      expect(legacyStudentRedirect(path, "", "oran"), path).toBeNull();
    }
  });

  it("reads the faculty cookie", () => {
    expect(readFacultyCookie("a=1; tq_faculty=oran; b=2")).toBe("oran");
    expect(readFacultyCookie("a=1")).toBeUndefined();
    expect(readFacultyCookie("tq_faculty=")).toBeUndefined();
  });
});

describe("faculty switcher", () => {
  it("keeps the page, drops the query", () => {
    expect(switchFacultyPath("/alger/dashboard", "oran")).toBe("/oran/dashboard");
    expect(switchFacultyPath("/alger/sessions/new/exam", "oran")).toBe("/oran/sessions/new/exam");
    expect(switchFacultyPath("/alger/subscription", "oran")).toBe("/oran/subscription");
  });

  it("sends a session page to the dashboard (a session belongs to one faculty)", () => {
    expect(switchFacultyPath("/alger/sessions/abc", "oran")).toBe("/oran/dashboard");
  });

  it("falls back to the dashboard outside student pages", () => {
    expect(switchFacultyPath("/settings/devices", "oran")).toBe("/oran/dashboard");
  });
});

describe("reserved slugs", () => {
  it("never lets a faculty take a top-level route", () => {
    for (const slug of ["admin", "redaction", "api", "login", "register", "settings", "continue", ...STUDENT_SECTIONS]) {
      expect(RESERVED_SLUGS.has(slug), slug).toBe(true);
      expect(isValidFacultySlug(slug), slug).toBe(false);
    }
  });

  it("covers every top-level folder of src/app", () => {
    const appDir = join(process.cwd(), "src/app");
    const topLevel = readdirSync(appDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith("(") && !d.name.startsWith("["))
      .map((d) => d.name);
    // Route groups hold top-level routes too
    const grouped = readdirSync(appDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith("("))
      .flatMap((d) => readdirSync(join(appDir, d.name), { withFileTypes: true }))
      .filter((d) => d.isDirectory() && !d.name.startsWith("(") && !d.name.startsWith("["))
      .map((d) => d.name);
    for (const name of [...topLevel, ...grouped]) expect(RESERVED_SLUGS.has(name), name).toBe(true);
  });

  it("covers every static folder next to /admin/[faculty]", () => {
    const adminDir = join(process.cwd(), "src/app/(admin)/admin");
    const folders = readdirSync(adminDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith("(") && !d.name.startsWith("["))
      .map((d) => d.name);
    expect(folders.length).toBeGreaterThan(0);
    for (const name of folders) {
      expect(RESERVED_SLUGS.has(name), name).toBe(true);
      expect(isValidFacultySlug(name), name).toBe(false);
    }
  });
});

describe("labels", () => {
  it("elides de before a vowel", () => {
    expect(deName("Alger")).toBe("d'Alger");
    expect(deName("Oran")).toBe("d'Oran");
    expect(deName("Constantine")).toBe("de Constantine");
  });

  it("summarises the open levels", () => {
    const level = (slug: string, name = slug.toUpperCase(), unlocksAllYears = false) => ({ slug, name, unlocksAllYears });
    const all = ["1a", "2a", "3a", "4a", "5a", "6a"].map((s) => level(s));
    expect(levelsSummary([...all, level("residanat", "Résidanat", true)])).toBe("1A → 6A + Résidanat");
    expect(levelsSummary([level("3a"), level("residanat", "Résidanat", true)])).toBe("3A + Résidanat");
    expect(levelsSummary([level("1a"), level("2a"), level("5a")])).toBe("1A, 2A, 5A");
    expect(levelsSummary([])).toBe("");
  });

  it("searches faculties without accents, every word", () => {
    const faculties = [
      { name: "Sétif", fullName: "Faculté de médecine de Sétif", code: "SET" },
      { name: "Alger", fullName: "Faculté de médecine d'Alger", code: "ALG" },
    ];
    expect(filterFaculties(faculties, "setif").map((f) => f.code)).toEqual(["SET"]);
    expect(filterFaculties(faculties, "medecine alg").map((f) => f.code)).toEqual(["ALG"]);
    expect(filterFaculties(faculties, "  ")).toHaveLength(2);
  });

  it("formats the exam year range", () => {
    expect(yearRange(2017, 2025)).toBe("2017–2025");
    expect(yearRange(2024, 2024)).toBe("2024");
    expect(yearRange(null, null)).toBeNull();
  });
});

describe("sitemap and robots", () => {
  it("lists the picker and active faculties only", () => {
    const urls = buildSitemap(
      [
        { slug: "alger", isActive: true },
        { slug: "constantine", isActive: false },
        { slug: "oran", isActive: true },
      ],
      "https://tachyqcm.dz",
    ).map((e) => e.url);
    expect(urls).toEqual(["https://tachyqcm.dz/", "https://tachyqcm.dz/alger", "https://tachyqcm.dz/oran"]);
  });

  it("keeps staff, account and student pages out of search engines", () => {
    const robots = buildRobots("https://tachyqcm.dz");
    const rules = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules;
    expect(rules.disallow).toEqual(expect.arrayContaining(["/admin", "/redaction", "/api", "/settings", "/*/dashboard", "/*/sessions"]));
    expect(robots.sitemap).toBe("https://tachyqcm.dz/sitemap.xml");
  });
});

describe("facultyInterestSchema", () => {
  it("normalises the email", () => {
    const parsed = facultyInterestSchema.parse({ faculty: "constantine", email: "  Etudiant@Exemple.DZ " });
    expect(parsed.email).toBe("etudiant@exemple.dz");
  });

  it("refuses a bad email, an unknown slug and a filled honeypot", () => {
    expect(facultyInterestSchema.safeParse({ faculty: "constantine", email: "pas-un-email" }).success).toBe(false);
    expect(facultyInterestSchema.safeParse({ faculty: "admin", email: "a@b.dz" }).success).toBe(false);
    expect(facultyInterestSchema.safeParse({ faculty: "constantine", email: "a@b.dz", website: "spam" }).success).toBe(false);
  });
});

// Student links must carry the faculty: built with FacultyLink, facultyPath, useFacultyPath or withYear.
describe("no hard-coded student links", () => {
  const sections = STUDENT_SECTIONS.join("|");
  const patterns = [
    // <Link href="/dashboard">, <a href={`/sessions/${id}`}>
    new RegExp(`<(?:Link|a)\\b[^>]*?\\bhref=\\{?\\s*["'\`]/(?:${sections})\\b`, "gs"),
    // redirect("/dashboard"), router.push(`/sessions/…`)
    new RegExp(`\\b(?:redirect|permanentRedirect|push|replace)\\(\\s*["'\`]/(?:${sections})\\b`, "g"),
  ];

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const path = join(dir, d.name);
      if (d.isDirectory()) return d.name === "generated" ? [] : sourceFiles(path);
      return /\.(tsx?|mts)$/.test(d.name) ? [path] : [];
    });
  }

  it("finds none in src/", () => {
    const root = process.cwd();
    const offenders = sourceFiles(join(root, "src")).flatMap((file) => {
      const text = readFileSync(file, "utf8");
      return patterns.flatMap((p) => [...text.matchAll(p)].map((m) => `${relative(root, file)}: ${m[0].slice(0, 80)}`));
    });
    expect(offenders).toEqual([]);
  });

  // Per-faculty admin pages live under /admin/<slug>/…: built with adminFacultyPath / useAdminFacultyPath
  it("finds no hard-coded /admin/exams or /admin/structure link in code", () => {
    const root = process.cwd();
    // Route type names (`PageProps<"/admin/exams/[[...rest]]">` of the redirect pages) aren't links
    const pattern = /(?<!Props<)["'`]\/admin\/(?:exams|structure)\b/;
    const offenders = sourceFiles(join(root, "src")).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && pattern.test(line))
        .map((line) => `${relative(root, file)}: ${line.trim().slice(0, 80)}`),
    );
    expect(offenders).toEqual([]);
  });

  // Workspace pages live under /redaction/<slug>/…: built with editorFacultyPath / useWorkPaths
  it("finds no hard-coded /redaction/<section> link in code", () => {
    const root = process.cwd();
    const pattern = /(?<!Props<)["'`]\/redaction\/(?:exams|questions|cases|reports)\b/;
    const offenders = sourceFiles(join(root, "src")).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && pattern.test(line))
        .map((line) => `${relative(root, file)}: ${line.trim().slice(0, 80)}`),
    );
    expect(offenders).toEqual([]);
  });

  // Shared question tools never build an admin link: a sub admin would be bounced out of their place
  it("keeps admin path helpers out of the components shared with the workspace", () => {
    const root = process.cwd();
    const shared = [
      "src/components/admin/exams/ExamOutline.tsx",
      "src/components/admin/exams/ExamTable.tsx",
      "src/components/admin/exams/CoverageGrid.tsx",
      "src/components/admin/cases/CaseEditor.tsx",
      "src/components/questions/editor/QuestionEditor.tsx",
      "src/components/questions/editor/CoursePicker.tsx",
      "src/components/work/EditorExamsBrowser.tsx",
      "src/components/admin/reports/ReportInbox.tsx",
      "src/components/admin/reports/ReportGroupDetail.tsx",
      "src/components/admin/reports/ReportFilters.tsx",
      "src/components/admin/import/ExamStep.tsx",
      "src/components/admin/import/ImportDone.tsx",
      "src/components/admin/import/ImportHistory.tsx",
    ];
    const offenders = shared.filter((file) => /adminFacultyPath|useAdminFacultyPath|["'`]\/admin\//.test(readFileSync(join(root, file), "utf8")));
    expect(offenders).toEqual([]);
  });
});
