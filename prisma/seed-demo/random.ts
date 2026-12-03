import { faker } from "@faker-js/faker";

import { formatCode } from "../../src/lib/subscriptions/codes";

export { faker };

const SEED = 42;
// Uppercase letters and digits without the ambiguous 0/O and 1/I
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const usedCodes = new Set<string>();

/** Must be called once, before any other faker call, so every run is identical. */
export function initRandom() {
  faker.seed(SEED);
  usedCodes.clear();
}

/** Deterministic cuid-like id ("c" + 24 lowercase alphanumerics). */
export function newId(): string {
  return `c${faker.string.alphanumeric({ length: 24, casing: "lower" })}`;
}

/** Deterministic, unique approval code of a faculty: TQ-ALG-XXXX-XXXX. */
export function newCode(facultyCode = "ALG"): string {
  for (;;) {
    const code = formatCode(facultyCode, faker.string.fromCharacters(CODE_ALPHABET, 8));
    if (!usedCodes.has(code)) {
      usedCodes.add(code);
      return code;
    }
  }
}

export function randomInt(min: number, max: number): number {
  return faker.number.int({ min, max });
}
