// The import mapping run backwards (decision I6): an exam as rows of the import file, and
// the template. Pure; the route handlers turn the table into .xlsx or .csv.

import { COLUMN_KEYS, COLUMN_TITLES, OPTION_COLUMNS, type ColumnKey } from "@/lib/admin/import/columns";

export interface ExportQuestion {
  type: "QCM" | "QCS" | "QROC";
  courseName: string;
  statement: string;
  options: readonly { label: string; text: string; isCorrect: boolean }[];
  answerText: string | null;
  explanation: string | null;
}

export type ExportItem =
  | { kind: "question"; question: ExportQuestion }
  | { kind: "case"; statement: string; questions: readonly ExportQuestion[] };

export const HEADER_ROW: string[] = COLUMN_KEYS.map((k) => COLUMN_TITLES[k]);

function questionCells(q: ExportQuestion, caseNumber: number | null, caseStatement: string): string[] {
  const cells: Record<ColumnKey, string> = {
    type: q.type,
    cours: q.courseName,
    cas: caseNumber === null ? "" : String(caseNumber),
    enonce_cas: caseStatement,
    enonce: q.statement,
    A: "",
    B: "",
    C: "",
    D: "",
    E: "",
    reponses: "",
    reponse_modele: q.type === "QROC" ? (q.answerText ?? "") : "",
    explication: q.explanation ?? "",
  };
  if (q.type !== "QROC") {
    for (const o of q.options) if ((OPTION_COLUMNS as readonly string[]).includes(o.label)) cells[o.label as ColumnKey] = o.text;
    cells.reponses = q.options
      .filter((o) => o.isCorrect)
      .map((o) => o.label)
      .join("");
  }
  return COLUMN_KEYS.map((k) => cells[k]);
}

/** Header, then one row per question in exam order; cases numbered 1… with their statement on the first row. */
export function examToTable(items: readonly ExportItem[]): string[][] {
  const rows: string[][] = [HEADER_ROW];
  let caseNumber = 0;
  for (const item of items) {
    if (item.kind === "question") {
      rows.push(questionCells(item.question, null, ""));
      continue;
    }
    caseNumber++;
    item.questions.forEach((q, i) => rows.push(questionCells(q, caseNumber, i === 0 ? item.statement : "")));
  }
  return rows;
}

/** Example rows of the template: one of each type and a clinical case of two questions. */
export const TEMPLATE_EXAMPLE: readonly ExportItem[] = [
  {
    kind: "question",
    question: {
      type: "QCM",
      courseName: "Insuffisance cardiaque",
      statement: "Parmi les signes suivants, lesquels évoquent une insuffisance cardiaque gauche ?",
      options: [
        { label: "A", text: "Dyspnée d'effort", isCorrect: true },
        { label: "B", text: "Orthopnée", isCorrect: true },
        { label: "C", text: "Hépatomégalie", isCorrect: false },
        { label: "D", text: "Turgescence jugulaire", isCorrect: false },
        { label: "E", text: "Crépitants aux bases", isCorrect: true },
      ],
      answerText: null,
      explanation: "Les signes droits (C, D) traduisent une congestion systémique.",
    },
  },
  {
    kind: "question",
    question: {
      type: "QCS",
      courseName: "Hypertension artérielle",
      statement: "Quel est le seuil de PA définissant l'HTA en consultation ?",
      options: [
        { label: "A", text: "130/80 mmHg", isCorrect: false },
        { label: "B", text: "140/90 mmHg", isCorrect: true },
        { label: "C", text: "150/95 mmHg", isCorrect: false },
        { label: "D", text: "160/100 mmHg", isCorrect: false },
      ],
      answerText: null,
      explanation: null,
    },
  },
  {
    kind: "question",
    question: {
      type: "QROC",
      courseName: "Hypertension artérielle",
      statement: "Citez la classe d'antihypertenseur contre-indiquée pendant la grossesse.",
      options: [],
      answerText: "Les IEC (et les ARA II).",
      explanation: null,
    },
  },
  {
    kind: "case",
    statement: "Un homme de 62 ans, tabagique, consulte pour une douleur thoracique constrictive depuis 2 heures.",
    questions: [
      {
        type: "QCS",
        courseName: "Syndrome coronarien aigu",
        statement: "Quel examen demandez-vous en premier ?",
        options: [
          { label: "A", text: "Troponine", isCorrect: false },
          { label: "B", text: "Électrocardiogramme", isCorrect: true },
          { label: "C", text: "Échocardiographie", isCorrect: false },
        ],
        answerText: null,
        explanation: "L'ECG se fait dans les 10 minutes.",
      },
      {
        type: "QCM",
        courseName: "Syndrome coronarien aigu",
        statement: "Quels traitements administrez-vous en urgence ?",
        options: [
          { label: "A", text: "Aspirine", isCorrect: true },
          { label: "B", text: "Héparine", isCorrect: true },
          { label: "C", text: "Corticoïdes", isCorrect: false },
        ],
        answerText: null,
        explanation: null,
      },
    ],
  },
];

/** "Cardiologie 2024 · P2 · Externat" → "examen-cardiologie-2024-p2-externat". */
export function exportFileName(label: string): string {
  const slug = label
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `examen-${slug || "export"}`;
}
