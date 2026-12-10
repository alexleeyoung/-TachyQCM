import { describe, expect, it } from "vitest";

import {
  changedCount,
  DEFAULT_VIEW,
  seenCourseIds,
  setVisible,
  traySummary,
  visibleGroups,
  type CourseView,
  type PickerContext,
} from "@/lib/sessions/course-picker";
import type { QuestionGroup } from "@/lib/sessions/filters";
import type { BuilderCourse, BuilderModule } from "@/types/session";

const course = (id: string, name: string, over: Partial<BuilderCourse> = {}): BuilderCourse => ({
  id,
  name,
  questionsCount: 10,
  hot: false,
  mastery: null,
  ...over,
});

const cardio: BuilderModule = {
  id: "cardio",
  name: "Cardiologie",
  questionsCount: 40,
  courses: [
    course("c1", "Insuffisance cardiaque", { hot: true, mastery: { rate: 41, answered: 12 } }),
    course("c2", "Rétrécissement mitral"),
    course("c3", "HTA", { mastery: { rate: 72, answered: 8 } }),
  ],
};
const gastro: BuilderModule = {
  id: "gastro",
  name: "Gastrologie",
  questionsCount: 30,
  courses: [course("g1", "Hépatites virales", { hot: true }), course("g2", "Cirrhose", { mastery: { rate: 30, answered: 6 } })],
};
const modules = [cardio, gastro];

const ctx = (selected: string[] = [], seen: string[] = ["c1", "c3"]): PickerContext => ({
  counts: new Map([
    ["c1", 32],
    ["c2", 18],
    ["c3", 24],
    ["g1", 40],
    ["g2", 5],
  ]),
  selected: new Set(selected),
  seen: new Set(seen),
});

const view = (over: Partial<CourseView>): CourseView => ({ ...DEFAULT_VIEW, ...over });
const ids = (groups: ReturnType<typeof visibleGroups>) => groups.flatMap((g) => g.courses.map((c) => c.id));

describe("visibleGroups", () => {
  it("shows every chosen module in order", () => {
    expect(ids(visibleGroups(modules, view({}), ctx()))).toEqual(["c1", "c2", "c3", "g1", "g2"]);
  });

  it("searches every module, accent- and case-insensitively", () => {
    expect(ids(visibleGroups(modules, view({ query: "HEPAT" }), ctx()))).toEqual(["g1"]);
    expect(ids(visibleGroups(modules, view({ query: "retrecis mitral" }), ctx()))).toEqual(["c2"]);
  });

  it("combines quick filters with AND and with the search", () => {
    expect(ids(visibleGroups(modules, view({ quick: ["hot"] }), ctx()))).toEqual(["c1", "g1"]);
    expect(ids(visibleGroups(modules, view({ quick: ["weak"] }), ctx()))).toEqual(["c1", "g2"]);
    expect(ids(visibleGroups(modules, view({ quick: ["unseen"] }), ctx()))).toEqual(["c2", "g1", "g2"]);
    expect(ids(visibleGroups(modules, view({ quick: ["hot", "unseen"] }), ctx()))).toEqual(["g1"]);
    expect(ids(visibleGroups(modules, view({ quick: ["selected"], query: "cirr" }), ctx(["g2", "c3"])))).toEqual(["g2"]);
  });

  it("sorts inside each module", () => {
    const only = (v: CourseView) => ids(visibleGroups([cardio], v, ctx()));
    expect(only(view({ sort: "name" }))).toEqual(["c3", "c1", "c2"]);
    expect(only(view({ sort: "questions" }))).toEqual(["c1", "c3", "c2"]);
    // Weakest first, courses without a mastery keep the program order at the end
    expect(only(view({ sort: "weakest" }))).toEqual(["c1", "c3", "c2"]);
    expect(only(view({ sort: "program" }))).toEqual(["c1", "c2", "c3"]);
  });
});

describe("selection helpers", () => {
  it("ticks or unticks only the given rows", () => {
    expect(setVisible(["c1", "g1"], ["c1", "c2"], true)).toEqual(["c1", "g1", "c2"]);
    expect(setVisible(["c1", "g1", "c2"], ["c1", "c2"], false)).toEqual(["g1"]);
    expect(changedCount(["c1"], ["c1", "c2", "c3"], true)).toBe(2);
    expect(changedCount(["c1"], ["c2"], false)).toBe(0);
  });

  it("finds the courses the student already answered", () => {
    const g = (courseId: string, seen: boolean) => ({ courseId, seen }) as QuestionGroup;
    expect([...seenCourseIds([g("c1", true), g("c2", false), g("c1", false)])]).toEqual(["c1"]);
  });
});

describe("traySummary", () => {
  const big: BuilderModule = {
    id: "big",
    name: "Pédiatrie",
    questionsCount: 0,
    courses: Array.from({ length: 10 }, (_, i) => course(`p${i}`, `Cours ${i}`)),
  };

  it("folds long groups after the limit and expands on demand", () => {
    const selected = big.courses.slice(0, 8).map((c) => c.id);
    const [folded] = traySummary([big], selected, new Set());
    expect(folded.shown).toHaveLength(6);
    expect(folded.hidden).toBe(2);
    const [open] = traySummary([big], selected, new Set(["big"]));
    expect(open.shown).toHaveLength(8);
    expect(open.hidden).toBe(0);
  });

  it("shows a whole module as one chip, but not a one-course module", () => {
    const [full] = traySummary([big], big.courses.map((c) => c.id), new Set());
    expect(full).toMatchObject({ full: true, shown: [], hidden: 0 });
    expect(full.courses).toHaveLength(10);
    const single: BuilderModule = { ...big, id: "one", courses: [course("x", "Seul")] };
    expect(traySummary([single], ["x"], new Set())[0].full).toBe(false);
    expect(traySummary([big], [], new Set())).toEqual([]);
  });
});
