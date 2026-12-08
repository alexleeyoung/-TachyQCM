import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { headerMessages, mapHeaders, normalizeHeader } from "@/lib/admin/import/columns";
import { examToTable, exportFileName, TEMPLATE_EXAMPLE, type ExportItem } from "@/lib/admin/import/export";
import { cleanCell, emptyCells, MAX_IMPORT_ROWS, parseRows, type RowCells } from "@/lib/admin/import/parse";
import { canUndoImport, UNDO_WINDOW_MS } from "@/lib/admin/import/undo";
import {
  groupCases,
  hasError,
  mentionsImage,
  parseCaseNumber,
  parseLetters,
  parseType,
  summarize,
  validateRows,
  type CheckedRow,
  type CheckInput,
} from "@/lib/admin/import/validate";
import { readCsv, readImportFile, readXlsx, tableToCsv, tableToXlsx } from "@/server/admin/import-file";

const FIXTURES = join(process.cwd(), "tests", "fixtures", "import");

const COURSES = [
  { id: "c-ic", name: "Insuffisance cardiaque" },
  { id: "c-hta", name: "Hypertension artérielle" },
  { id: "c-sca", name: "Syndrome coronarien aigu" },
];
const CTX = { moduleName: "Cardiologie", courses: COURSES };

let nextLine = 2;
function row(cells: Partial<RowCells>, line?: number): CheckInput {
  return { line: line ?? nextLine++, cells: { ...emptyCells(), ...cells } };
}

const qcm = (extra: Partial<RowCells> = {}, line?: number) =>
  row(
    { type: "QCM", cours: "Insuffisance cardiaque", enonce: "Parmi ces signes, lesquels sont gauches ?", A: "Dyspnée", B: "Orthopnée", C: "Œdèmes", reponses: "AB", ...extra },
    line,
  );

const issuesOf = (r: CheckedRow, level?: "error" | "warning") => r.issues.filter((i) => !level || i.level === level);

describe("headers", () => {
  it("matches French headers without accents, case or order, with aliases", () => {
    expect(normalizeHeader("  Énoncé  du cas ")).toBe("enonce_du_cas");
    const report = mapHeaders(["Réponses", "ÉNONCÉ", "Type", "cours", "a", "Proposition B", "N° cas", "Commentaire"]);
    expect(report.missing).toEqual([]);
    expect(report.indexes).toMatchObject({ reponses: 0, enonce: 1, type: 2, cours: 3, A: 4, B: 5, cas: 6, explication: 7 });
  });

  it("reports missing, unknown, extra option and duplicated columns", () => {
    const report = mapHeaders(["type", "enonce", "F", "Remarque", "Type"]);
    expect(report.missing).toEqual(["cours"]);
    const messages = headerMessages(report).map((m) => m.message);
    expect(messages[0]).toContain("cours");
    expect(messages).toContain("Colonne « F » ignorée : 5 propositions au plus (A à E).");
    expect(messages).toContain("Colonne « Remarque » inconnue : ignorée.");
    expect(messages).toContain("Colonne « Type » en double : seule la première est lue.");
  });
});

describe("parseRows", () => {
  it("skips empty lines, keeps sheet line numbers and unescapes formulas", () => {
    const result = parseRows([[], ["type", "cours", "enonce"], ["QCM", " Cardio ", "'=x+1"], ["", "", ""], ["QCS", "b", "c"]]);
    if (!result.ok) throw new Error(result.error);
    expect(result.rows.map((r) => r.line)).toEqual([3, 5]);
    expect(result.rows[0].cells).toMatchObject({ type: "QCM", cours: "Cardio", enonce: "=x+1", A: "" });
  });

  it("refuses a file without required columns, without rows, or too long", () => {
    expect(parseRows([["type", "enonce"]]).ok).toBe(false);
    expect(parseRows([["type", "cours", "enonce"]])).toMatchObject({ ok: false, error: expect.stringContaining("Aucune question") });
    const long = [["type", "cours", "enonce"], ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, () => ["QCM", "c", "e"])];
    expect(parseRows(long)).toMatchObject({ ok: false, error: expect.stringContaining("501 lignes") });
    expect(cleanCell("a\r\nb ")).toBe("a\nb");
  });
});

describe("cell parsers", () => {
  it("reads types, answer letters and case numbers", () => {
    expect(parseType(" qcs ")).toBe("QCS");
    expect(parseType("QCU")).toBeNull();
    expect(parseLetters("c, a")).toEqual(["A", "C"]);
    expect(parseLetters("A+B")).toEqual(["A", "B"]);
    expect(parseLetters("AF")).toBeNull();
    expect(parseCaseNumber("")).toBeNull();
    expect(parseCaseNumber("2")).toBe(2);
    expect(parseCaseNumber("2b")).toBe("invalid");
    expect(parseCaseNumber("0")).toBe("invalid");
  });

  it("spots statements that mention an image", () => {
    expect(mentionsImage("Interprétez l'ECG ci-dessous")).toBe(true);
    expect(mentionsImage("Sur la radiographie thoracique")).toBe(true);
    expect(mentionsImage("Quel schéma thérapeutique ?")).toBe(true);
    expect(mentionsImage("Quelle est la dose de paracétamol ?")).toBe(false);
    expect(mentionsImage("Imagine un patient")).toBe(false);
  });
});

describe("validateRows: one row", () => {
  it("accepts valid QCM, QCS and QROC rows and builds the questions", () => {
    const [a, b, c] = validateRows(
      [
        qcm({ cours: "insuffisance CARDIAQUE", explication: "Parce que." }),
        row({ type: "qcs", cours: "Hypertension arterielle", enonce: "Seuil de l'HTA en consultation ?", A: "130/80", B: "140/90", reponses: "b" }),
        row({ type: "QROC", cours: "Hypertension artérielle", enonce: "Citez une classe contre-indiquée.", reponse_modele: "Les IEC." }),
      ],
      CTX,
    );
    expect([a, b, c].map(hasError)).toEqual([false, false, false]);
    expect(a.question).toMatchObject({ type: "QCM", courseId: "c-ic", explanation: "Parce que." });
    expect(a.question?.options).toEqual([
      { label: "A", text: "Dyspnée", isCorrect: true },
      { label: "B", text: "Orthopnée", isCorrect: true },
      { label: "C", text: "Œdèmes", isCorrect: false },
    ]);
    expect(b.question?.options.filter((o) => o.isCorrect).map((o) => o.label)).toEqual(["B"]);
    expect(c.question).toMatchObject({ type: "QROC", options: [], answerText: "Les IEC.", explanation: null });
  });

  it("flags the wrong cells with the editor's rules", () => {
    const [unknown, noType, qcsTwo, gap, emptyCorrect, short, letters, noAnswer] = validateRows(
      [
        qcm({ cours: "Valvulopathies" }),
        qcm({ type: "" }),
        qcm({ type: "QCS" }),
        qcm({ C: "", D: "Quatre" }),
        qcm({ reponses: "AE" }),
        qcm({ enonce: "Court" }),
        qcm({ reponses: "A et B" }),
        row({ type: "QROC", cours: "Hypertension artérielle", enonce: "Citez une classe contre-indiquée." }),
      ],
      CTX,
    );
    expect(issuesOf(unknown)[0]).toMatchObject({ column: "cours", unknownCourse: "Valvulopathies", message: "Cours inconnu dans Cardiologie : « Valvulopathies »." });
    expect(issuesOf(noType)[0]).toMatchObject({ column: "type", level: "error" });
    expect(issuesOf(qcsTwo)[0]).toMatchObject({ column: "reponses", message: "Une QCS a une seule bonne réponse." });
    expect(issuesOf(gap)[0]).toMatchObject({ column: "C", level: "error" });
    expect(issuesOf(emptyCorrect)[0]).toMatchObject({ column: "reponses", message: "E est dans les réponses mais la proposition E est vide." });
    expect(issuesOf(short)[0]).toMatchObject({ column: "enonce", message: "L'énoncé fait au moins 10 caractères." });
    expect(issuesOf(letters)[0]).toMatchObject({ column: "reponses", message: "Lettres A à E seulement (ex. AC)." });
    expect(issuesOf(noAnswer)[0]).toMatchObject({ column: "reponse_modele", message: "La réponse modèle est obligatoire pour une QROC." });
    for (const r of [unknown, noType, qcsTwo, gap, emptyCorrect, short, letters, noAnswer]) expect(r.question).toBeNull();
  });

  it("warns without blocking: ignored cells and images", () => {
    const [qroc, img] = validateRows(
      [
        row({ type: "QROC", cours: "Hypertension artérielle", enonce: "Citez une classe contre-indiquée.", reponse_modele: "IEC", A: "x", reponses: "A" }),
        qcm({ enonce: "Interprétez l'ECG ci-dessous." }),
      ],
      CTX,
    );
    expect(issuesOf(qroc, "warning").map((i) => i.column)).toEqual(["A", "reponses"]);
    expect(qroc.question).not.toBeNull();
    expect(issuesOf(img, "warning")[0]).toMatchObject({ column: "enonce", message: expect.stringContaining("image") });
    expect(img.question).not.toBeNull();
  });
});

describe("validateRows: the file", () => {
  it("rebuilds clinical cases in order, statement from their first row", () => {
    const rows = validateRows(
      [
        qcm({}, 2),
        qcm({ cas: "1", enonce_cas: "Un homme de 62 ans consulte pour une douleur thoracique.", enonce: "Premier examen à demander ?" }, 3),
        qcm({ cas: "1", enonce: "Traitement à débuter en urgence ?" }, 4),
        qcm({ cas: "2", enonce_cas: "Une femme de 30 ans enceinte de 20 SA.", enonce: "Quel bilan demandez-vous ?" }, 5),
        qcm({ enonce: "Une question isolée à la fin." }, 6),
      ],
      CTX,
    );
    expect(rows.filter(hasError)).toEqual([]);
    const blocks = groupCases(rows);
    expect(blocks.map((b) => (b.kind === "case" ? `case:${b.lines.join(",")}` : `q:${b.line}`))).toEqual(["q:2", "case:3,4", "case:5", "q:6"]);
    expect(blocks[1]).toMatchObject({ kind: "case", statement: "Un homme de 62 ans consulte pour une douleur thoracique." });
    expect(summarize(rows)).toMatchObject({ total: 5, valid: 5, errors: 0, cases: 2 });
  });

  it("refuses inconsistent cases", () => {
    const rows = validateRows(
      [
        qcm({ cas: "1", enonce: "Première question du cas sans énoncé ?" }, 2),
        qcm({ cas: "2", enonce_cas: "Énoncé du deuxième cas clinique.", enonce: "Question du cas deux ?" }, 3),
        qcm({ cas: "2", enonce_cas: "Un autre énoncé du cas deux.", enonce: "Seconde question du cas deux ?" }, 4),
        qcm({ cas: "1", enonce_cas: "Retour au cas un, plus loin.", enonce: "Question revenue au cas un ?" }, 5),
        qcm({ enonce_cas: "Énoncé sans numéro de cas.", enonce: "Question avec un énoncé de cas ?" }, 6),
      ],
      CTX,
    );
    const messages = rows.map((r) => issuesOf(r, "error").map((i) => i.message));
    expect(messages[0]).toContain("Énoncé du cas manquant : il va sur la première ligne du cas.");
    expect(messages[1]).toEqual([]);
    expect(messages[2][0]).toContain("Énoncé du cas différent de la ligne 3");
    expect(messages[3]).toContain("Le cas 1 est coupé : ses lignes doivent se suivre.");
    expect(messages[4]).toContain("Indique le numéro du cas dans la colonne « cas ».");
  });

  it("warns on duplicated statements and leaves excluded rows unchecked", () => {
    const rows = validateRows([qcm({}, 2), qcm({}, 3), { ...qcm({ type: "?" }, 4), excluded: true }], CTX);
    expect(issuesOf(rows[1], "warning")[0].message).toBe("Même énoncé que la ligne 2.");
    expect(rows[2]).toMatchObject({ excluded: true, issues: [], question: null });
    expect(summarize(rows)).toMatchObject({ total: 3, excluded: 1, valid: 2, warnings: 1, errors: 0 });
    expect(groupCases(rows)).toHaveLength(2);
  });

  it("re-checks the case when its first row is excluded", () => {
    const rows = validateRows(
      [
        { ...qcm({ cas: "1", enonce_cas: "Énoncé du cas clinique numéro un.", enonce: "Question une du cas ?" }, 2), excluded: true },
        qcm({ cas: "1", enonce: "Question deux du cas ?" }, 3),
      ],
      CTX,
    );
    expect(issuesOf(rows[1], "error")[0].column).toBe("enonce_cas");
  });
});

describe("files", () => {
  it("reads the semicolon CSV fixture (accents, quoted line breaks, empty line) and validates it", () => {
    const read = readCsv(new Uint8Array(readFileSync(join(FIXTURES, "examen-cardio.csv"))));
    if (!read.ok) throw new Error(read.error);
    const parsed = parseRows(read.table);
    if (!parsed.ok) throw new Error(parsed.error);
    const rows = validateRows(parsed.rows, CTX);
    expect(rows.filter(hasError).map((r) => [r.line, r.issues])).toEqual([]);
    expect(rows.map((r) => r.question?.type)).toEqual(["QCM", "QCS", "QROC", "QCS", "QCM"]);
    expect(rows[2].question?.answerText).toBe("Les IEC; et les ARA II.");
    const blocks = groupCases(rows);
    expect(blocks).toHaveLength(4);
    expect(blocks[3]).toMatchObject({ kind: "case", statement: "Un homme de 62 ans, tabagique, consulte pour une douleur\nthoracique constrictive." });
  });

  it("reads a CSV saved by Excel in Windows-1252", () => {
    // "Énoncé" in Windows-1252: É = 0xC9, é = 0xE9
    const bytes = new Uint8Array([...Buffer.from("type,cours,"), 0xc9, ...Buffer.from("nonc"), 0xe9, ...Buffer.from("\nQCM,Cardio,Fi"), 0xe8, ...Buffer.from("vre\n")]);
    const read = readCsv(bytes);
    if (!read.ok) throw new Error(read.error);
    expect(read.table[0][2]).toBe("Énoncé");
    expect(read.table[1][2]).toBe("Fièvre");
  });

  it("refuses unknown formats and old .xls files", async () => {
    expect(await readImportFile("a.pdf", new Uint8Array([1, 2, 3]))).toMatchObject({ ok: false });
    expect(await readImportFile("a.xls", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toMatchObject({ ok: false, error: expect.stringContaining(".xls") });
    expect(await readImportFile("a.csv", new Uint8Array())).toMatchObject({ ok: false, error: "Le fichier est vide." });
  });
});

/** What the export wrote, read back as the import reads it. */
function roundTrip(table: string[][]): ExportItem[] {
  const parsed = parseRows(table);
  if (!parsed.ok) throw new Error(parsed.error);
  const courses = [...new Set(parsed.rows.map((r) => r.cells.cours))].map((name) => ({ id: name, name }));
  const rows = validateRows(parsed.rows, { moduleName: "M", courses });
  const wrong = rows.filter(hasError);
  if (wrong.length > 0) throw new Error(JSON.stringify(wrong.map((r) => r.issues)));
  return groupCases(rows).map((b) => {
    const back = (q: NonNullable<CheckedRow["question"]>) => ({
      type: q.type,
      courseName: q.courseId,
      statement: q.statement,
      options: q.options,
      answerText: q.answerText,
      explanation: q.explanation,
    });
    return b.kind === "question" ? { kind: "question", question: back(b.question) } : { kind: "case", statement: b.statement, questions: b.questions.map(back) };
  });
}

describe("export (I6) and template", () => {
  it("the template round-trips through the import mapping", () => {
    expect(roundTrip(examToTable(TEMPLATE_EXAMPLE))).toEqual(TEMPLATE_EXAMPLE);
  });

  it("round-trips through a real .xlsx and a real .csv", async () => {
    const table = examToTable(TEMPLATE_EXAMPLE);
    const xlsx = await readXlsx(await tableToXlsx(table, { readme: true }));
    if (!xlsx.ok) throw new Error(xlsx.error);
    expect(roundTrip(xlsx.table)).toEqual(TEMPLATE_EXAMPLE);

    const tricky: ExportItem[] = [
      {
        kind: "question",
        question: { type: "QCS", courseName: "C", statement: '-Signe "négatif" ; =piège', options: [{ label: "A", text: "+1", isCorrect: true }, { label: "B", text: "@x", isCorrect: false }], answerText: null, explanation: null },
      },
    ];
    const csv = readCsv(new TextEncoder().encode(tableToCsv(examToTable(tricky))));
    if (!csv.ok) throw new Error(csv.error);
    expect(roundTrip(csv.table)).toEqual(tricky);
  });

  it("names the export after the exam", () => {
    expect(exportFileName("Cardiologie 2024 · P2 · Externat")).toBe("examen-cardiologie-2024-p2-externat");
  });
});

describe("undo window", () => {
  it("is open 24 h, once", () => {
    const createdAt = new Date("2026-12-08T10:00:00Z");
    expect(canUndoImport({ createdAt, undoneAt: null }, new Date(createdAt.getTime() + UNDO_WINDOW_MS))).toBe(true);
    expect(canUndoImport({ createdAt, undoneAt: null }, new Date(createdAt.getTime() + UNDO_WINDOW_MS + 1))).toBe(false);
    expect(canUndoImport({ createdAt, undoneAt: createdAt }, createdAt)).toBe(false);
  });
});
