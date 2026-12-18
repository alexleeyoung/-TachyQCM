import { describe, expect, it } from "vitest";

import {
  appendPosition,
  applyPastedOptions,
  convertType,
  correctionChanged,
  emptyForm,
  formFromAutosave,
  formFromSaved,
  keepOnlyCorrect,
  normalizeOptions,
  optionIssues,
  removeOption,
  splitPastedOptions,
  toggleCorrect,
  validateCorrectSet,
  type OptionRow,
  type QuestionFormValues,
} from "@/lib/admin/question-form";
import { canEditQuestion } from "@/lib/permissions";
import { formatSegments, plainText } from "@/lib/text/format";
import { questionFieldsSchema, questionFormErrors } from "@/lib/validations/admin/question";

const opts = (...rows: [string, boolean?][]): OptionRow[] => rows.map(([text, isCorrect = false]) => ({ text, isCorrect }));

function form(patch: Partial<QuestionFormValues>): QuestionFormValues {
  return { ...emptyForm(), courseId: "c1", statement: "Concernant l'insuffisance cardiaque gauche :", ...patch };
}

describe("splitPastedOptions", () => {
  it("splits an inline block A. … B. … C. …", () => {
    expect(splitPastedOptions("A. La dyspnée B. Les œdèmes C) La toux D- Rien E: Tout")).toEqual(["La dyspnée", "Les œdèmes", "La toux", "Rien", "Tout"]);
  });
  it("splits lines with markers, as copied from a PDF", () => {
    expect(splitPastedOptions("a) Premier\nb) Deuxième\n  suite du deuxième\nc) Troisième")).toEqual(["Premier", "Deuxième suite du deuxième", "Troisième"]);
  });
  it("splits one option per line without markers (bullets and numbers removed)", () => {
    expect(splitPastedOptions("• Premier\n\n2) Deuxième\nTroisième")).toEqual(["Premier", "Deuxième", "Troisième"]);
  });
  it("leaves a single option alone (normal paste)", () => {
    expect(splitPastedOptions("Les B-bloquants réduisent la mortalité")).toBeNull();
    expect(splitPastedOptions("A. Une seule proposition")).toBeNull();
  });
  it("doesn't split on a word like « B-bloquants » and keeps at most 5", () => {
    expect(splitPastedOptions("A. Les B-bloquants B. Les IEC")).toEqual(["Les B-bloquants", "Les IEC"]);
    expect(splitPastedOptions("1\n2\n3\n4\n5\n6\n7")?.length).toBe(5);
  });
  it("fills rows from the pasted one, clearing their marks", () => {
    const v = applyPastedOptions(form({ options: opts(["x", true], ["", true]) }), 0, ["A1", "B1", "C1"]);
    expect(v.options).toEqual(opts(["A1"], ["B1"], ["C1"]));
  });
});

describe("options", () => {
  it("normalizeOptions trims and drops empty rows at the end", () => {
    expect(normalizeOptions(opts([" A ", true], ["B"], [""], ["  "]))).toEqual([
      { label: "A", text: "A", isCorrect: true },
      { label: "B", text: "B", isCorrect: false },
    ]);
  });
  it("refuses an empty row in the middle, duplicates and a checked empty last row", () => {
    expect(optionIssues("QCM", opts(["A", true], [""], ["C"])).map((i) => i.message)).toContain("B est vide : remplis-la ou supprime-la.");
    expect(optionIssues("QCM", opts(["Dyspnée", true], ["dyspnee "])).map((i) => i.message)).toContain("B est identique à A.");
    expect(optionIssues("QCM", opts(["A", true], ["B"], ["", true])).map((i) => i.message)).toContain("C est cochée juste mais vide.");
  });
  it("needs 2 options and a valid correct set", () => {
    expect(optionIssues("QCM", opts(["A", true])).map((i) => i.message)).toContain("Au moins 2 propositions.");
    expect(optionIssues("QCS", opts(["A", true], ["B", true])).map((i) => i.message)).toContain("Une QCS a une seule bonne réponse.");
    expect(optionIssues("QCM", opts(["A", true], ["B", true], [""]))).toEqual([]);
    expect(optionIssues("QROC", [])).toEqual([]);
  });
  it("validateCorrectSet", () => {
    expect(validateCorrectSet("QCM", 0)).not.toBeNull();
    expect(validateCorrectSet("QCM", 3)).toBeNull();
    expect(validateCorrectSet("QCS", 1)).toBeNull();
    expect(validateCorrectSet("QCS", 0)).toBe("Coche la bonne réponse.");
    expect(validateCorrectSet("QROC", 0)).toBeNull();
  });
  it("toggleCorrect is a radio for a QCS, checkboxes for a QCM; removing moves rows up", () => {
    const qcs = toggleCorrect(form({ type: "QCS", options: opts(["A", true], ["B"]) }), 1);
    expect(qcs.options.map((o) => o.isCorrect)).toEqual([false, true]);
    const qcm = toggleCorrect(form({ options: opts(["A", true], ["B"]) }), 1);
    expect(qcm.options.map((o) => o.isCorrect)).toEqual([true, true]);
    expect(removeOption(form({ options: opts(["A"], ["B"], ["C"]) }), 1).options.map((o) => o.text)).toEqual(["A", "C"]);
  });
});

describe("convertType", () => {
  it("QCM → QCS with 2 correct asks which one to keep", () => {
    const v = form({ options: opts(["A", true], ["B"], ["C", true]) });
    const result = convertType(v, "QCS");
    expect(result.choose).toEqual(["A", "C"]);
    expect(keepOnlyCorrect(result.values, "C").options.map((o) => o.isCorrect)).toEqual([false, false, true]);
  });
  it("keeps statement, course, explanation and options through QROC and back", () => {
    const v = form({ explanation: "Parce que", options: opts(["A", true], ["B"]) });
    const qroc = convertType(v, "QROC").values;
    const back = convertType(qroc, "QCM").values;
    expect(back).toEqual(v);
    expect(convertType(v, "QCS").choose).toBeUndefined();
  });
});

describe("questionFieldsSchema", () => {
  it("normalizes a valid QCM", () => {
    const parsed = questionFieldsSchema.parse(form({ options: opts(["Oui ", true], ["Non"], [""]), explanation: "  " }));
    expect(parsed.options).toEqual([
      { label: "A", text: "Oui", isCorrect: true },
      { label: "B", text: "Non", isCorrect: false },
    ]);
    expect(parsed.explanation).toBeNull();
    expect(parsed.answerText).toBeNull();
  });
  it("makes invalid sets impossible", () => {
    expect(questionFieldsSchema.safeParse(form({ type: "QCS", options: opts(["A", true], ["B", true]) })).success).toBe(false);
    expect(questionFieldsSchema.safeParse(form({ options: opts(["A", true], [""], ["C"]) })).success).toBe(false);
    expect(questionFieldsSchema.safeParse(form({ type: "QROC", answerText: " " })).success).toBe(false);
    expect(questionFieldsSchema.safeParse(form({ statement: "Court" })).success).toBe(false);
    expect(questionFieldsSchema.safeParse(form({ courseId: "" })).success).toBe(false);
  });
  it("a QROC saves its model answer and no options", () => {
    const parsed = questionFieldsSchema.parse(form({ type: "QROC", answerText: " Le BNP ", options: opts(["A", true], ["B"]) }));
    expect(parsed.options).toEqual([]);
    expect(parsed.answerText).toBe("Le BNP");
  });
  it("questionFormErrors gives one French message per field", () => {
    const errors = questionFormErrors(form({ statement: "", courseId: "" }));
    expect(errors.statement).toMatch(/au moins 10/);
    expect(errors.courseId).toBe("Choisis un cours.");
  });
});

describe("saved question", () => {
  const saved = [
    { label: "A", text: "Oui", isCorrect: true },
    { label: "B", text: "Non", isCorrect: false },
  ];
  it("correctionChanged: other correct labels or another type", () => {
    expect(correctionChanged({ type: "QCM", options: saved }, { type: "QCM", options: saved.map((o) => ({ ...o, text: o.text + "!" })) })).toBe(false);
    expect(correctionChanged({ type: "QCM", options: saved }, { type: "QCM", options: saved.map((o) => ({ ...o, isCorrect: true })) })).toBe(true);
    expect(correctionChanged({ type: "QCM", options: saved }, { type: "QCS", options: saved })).toBe(true);
    expect(correctionChanged({ type: "QROC", options: [] }, { type: "QROC", options: [] })).toBe(false);
  });
  it("formFromSaved pads to 2 rows and round-trips through the schema", () => {
    const values = formFromSaved({ type: "QCS", courseId: "c1", statement: "Énoncé assez long", options: saved, answerText: null, explanation: null });
    expect(values.options).toEqual(opts(["Oui", true], ["Non"]));
    expect(questionFieldsSchema.parse(values).options).toEqual(saved);
  });
  it("formFromAutosave loads an autosave from before direct publish (its status is dropped)", () => {
    const form = { type: "QCM", courseId: "c1", statement: "Énoncé", options: opts(["Oui", true], ["Non"]), answerText: "", explanation: "" };
    expect(formFromAutosave({ ...form, status: "DRAFT" })).toEqual({ ...form, imageUrl: "", imageAlt: "" });
    expect(formFromAutosave({ ...form, imageUrl: "u", imageAlt: "ECG" })).toEqual({ ...form, imageUrl: "u", imageAlt: "ECG" });
    expect(formFromAutosave({ ...form, type: "XYZ" })).toBeNull();
    expect(formFromAutosave({ ...form, options: [{ text: 1 }] })).toBeNull();
    expect(formFromAutosave(null)).toBeNull();
  });
  it("appendPosition goes after standalone questions and cases", () => {
    expect(appendPosition([], [])).toBe(1);
    expect(appendPosition([4], [7])).toBe(8);
  });
  it("canEditQuestion: admins any, sub admins their own", () => {
    expect(canEditQuestion({ id: "a", role: "ADMIN" }, "other")).toBe(true);
    expect(canEditQuestion({ id: "s", role: "SUB_ADMIN" }, "s")).toBe(true);
    expect(canEditQuestion({ id: "s", role: "SUB_ADMIN" }, "other")).toBe(false);
    expect(canEditQuestion({ id: "s", role: "SUB_ADMIN" }, null)).toBe(false);
    expect(canEditQuestion({ id: "u", role: "USER" }, "u")).toBe(false);
  });
});

describe("formatSegments", () => {
  it("bold, italic and both", () => {
    expect(formatSegments("Signe **majeur** et _rare_")).toEqual([
      { text: "Signe ", bold: false, italic: false },
      { text: "majeur", bold: true, italic: false },
      { text: " et ", bold: false, italic: false },
      { text: "rare", bold: false, italic: true },
    ]);
    expect(formatSegments("**très _important_**").filter((s) => s.italic)).toEqual([{ text: "important", bold: true, italic: true }]);
  });
  it("leaves unclosed markers, snake_case and HTML as text", () => {
    expect(plainText("2 ** 3 et a_b_c")).toBe("2 ** 3 et a_b_c");
    expect(formatSegments("<b>x</b>")).toEqual([{ text: "<b>x</b>", bold: false, italic: false }]);
    expect(plainText("**gras** puis\n_ital_")).toBe("gras puis\nital");
  });
});
