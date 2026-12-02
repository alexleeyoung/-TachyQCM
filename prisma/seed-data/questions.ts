import { QUESTIONS_1A } from "./questions-1a";
import { QUESTIONS_3A } from "./questions-3a";
import { QUESTIONS_5A } from "./questions-5a";
import { QUESTIONS_RESIDANAT } from "./questions-residanat";
import type { SeedModuleContent } from "./types";

/** Question content of every module that has exams, keyed by module name. */
export const QUESTIONS: SeedModuleContent[] = [
  ...QUESTIONS_1A,
  ...QUESTIONS_3A,
  ...QUESTIONS_5A,
  ...QUESTIONS_RESIDANAT,
];
