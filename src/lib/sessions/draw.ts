// Picks and orders the questions of a new session. Clinical cases are "units":
// always kept whole, together and in their own order.

export interface DrawQuestion {
  id: string;
  clinicalCaseId: string | null;
  examId: string;
  examYear: number;
  /** Position of the question (standalone) or of its case inside the exam. */
  unitPosition: number;
  /** Position inside the clinical case (0 for standalone questions). */
  casePosition: number;
}

interface Unit {
  key: string;
  questions: DrawQuestion[];
}

export type RandomFn = () => number;

function toUnits(questions: DrawQuestion[]): Unit[] {
  const units = new Map<string, Unit>();
  for (const q of questions) {
    const key = q.clinicalCaseId ? `case:${q.clinicalCaseId}` : `q:${q.id}`;
    const unit = units.get(key) ?? { key, questions: [] };
    unit.questions.push(q);
    units.set(key, unit);
  }
  for (const u of units.values()) u.questions.sort((a, b) => a.casePosition - b.casePosition);
  return [...units.values()];
}

function shuffled<T>(items: T[], random: RandomFn): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Exam order: exam year, then exam, then position in the exam. */
function compareUnits(a: Unit, b: Unit): number {
  const qa = a.questions[0];
  const qb = b.questions[0];
  return qa.examYear - qb.examYear || qa.examId.localeCompare(qb.examId) || qa.unitPosition - qb.unitPosition;
}

/**
 * Random units until `limit` would be exceeded (a case too big for the space
 * left is skipped), so the result can be a little below `limit`.
 */
function pickUnits(units: Unit[], limit: number, random: RandomFn): Unit[] {
  const total = units.reduce((n, u) => n + u.questions.length, 0);
  if (limit >= total) return units;
  const picked: Unit[] = [];
  let size = 0;
  for (const unit of shuffled(units, random)) {
    if (size + unit.questions.length > limit) continue;
    picked.push(unit);
    size += unit.questions.length;
    if (size === limit) break;
  }
  // Only clinical cases bigger than the limit: keep the smallest one rather than nothing
  if (picked.length === 0 && units.length > 0) {
    return [units.reduce((a, b) => (b.questions.length < a.questions.length ? b : a))];
  }
  return picked;
}

export function drawSessionQuestions(
  questions: DrawQuestion[],
  options: { limit: number; shuffle: boolean; random?: RandomFn },
): string[] {
  const random = options.random ?? Math.random;
  const picked = pickUnits(toUnits(questions), options.limit, random);
  const ordered = options.shuffle ? shuffled(picked, random) : [...picked].sort(compareUnits);
  return ordered.flatMap((u) => u.questions.map((q) => q.id));
}
