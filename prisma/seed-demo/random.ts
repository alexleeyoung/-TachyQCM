import { faker } from "@faker-js/faker";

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

/** Deterministic, unique approval code: TQ-XXXX-XXXX. */
export function newCode(): string {
  for (;;) {
    const part = () => faker.string.fromCharacters(CODE_ALPHABET, 4);
    const code = `TQ-${part()}-${part()}`;
    if (!usedCodes.has(code)) {
      usedCodes.add(code);
      return code;
    }
  }
}

export function randomInt(min: number, max: number): number {
  return faker.number.int({ min, max });
}
