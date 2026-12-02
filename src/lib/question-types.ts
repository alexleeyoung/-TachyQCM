// Pure helpers (no Prisma import): usable on the server, the client and in scripts.

export type QuestionKind = "QCM" | "QCS" | "QROC" | "CAS_CLINIQUE";
export type TypeCounts = Partial<Record<QuestionKind, number>>;

/** Tie-break order for the dominant type. */
export const TYPE_PRIORITY: QuestionKind[] = ["CAS_CLINIQUE", "QCM", "QCS", "QROC"];

interface TypedQuestion {
  questionType: "QCM" | "QCS" | "QROC";
  clinicalCaseId: string | null;
}

/** A question inside a clinical case counts as CAS_CLINIQUE, whatever its own type. */
export function questionKind(q: TypedQuestion): QuestionKind {
  return q.clinicalCaseId ? "CAS_CLINIQUE" : q.questionType;
}

export function countTypes(questions: TypedQuestion[]): TypeCounts {
  const counts: TypeCounts = {};
  for (const q of questions) {
    const kind = questionKind(q);
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  return counts;
}

/** Most frequent type; ties follow TYPE_PRIORITY. Null when there is no question. */
export function getDominantType(counts: TypeCounts): QuestionKind | null {
  let best: QuestionKind | null = null;
  for (const kind of TYPE_PRIORITY) {
    const n = counts[kind] ?? 0;
    if (n > 0 && (best === null || n > (counts[best] ?? 0))) best = kind;
  }
  return best;
}
