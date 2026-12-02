// Pure helpers (no Prisma import): usable on the server, the client and in scripts.

export type QuestionKind = "QCM" | "QCS" | "QROC" | "CAS_CLINIQUE";
export type TypeCounts = Partial<Record<QuestionKind, number>>;

/** Tie-break order for the dominant type. */
export const TYPE_PRIORITY: QuestionKind[] = ["CAS_CLINIQUE", "QCM", "QCS", "QROC"];

/** Questions of one type, counted by the database (GROUP BY type, in a clinical case or not). */
export interface TypeGroup {
  questionType: "QCM" | "QCS" | "QROC";
  inClinicalCase: boolean;
  count: number;
}

/** A question inside a clinical case counts as CAS_CLINIQUE, whatever its own type. */
export function questionKind(group: Pick<TypeGroup, "questionType" | "inClinicalCase">): QuestionKind {
  return group.inClinicalCase ? "CAS_CLINIQUE" : group.questionType;
}

export function countTypes(groups: TypeGroup[]): TypeCounts {
  const counts: TypeCounts = {};
  for (const g of groups) {
    const kind = questionKind(g);
    counts[kind] = (counts[kind] ?? 0) + g.count;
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
