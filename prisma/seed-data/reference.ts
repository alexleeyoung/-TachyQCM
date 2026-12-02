import type { PrismaClient } from "../../src/generated/prisma/client";
import type { YearSlug } from "./types";

interface ReferenceStudyYear {
  slug: YearSlug;
  name: string;
  sortOrder: number;
  priceDzd: number;
  unlocksAllYears: boolean;
}

// Test prices only: real prices are set from the admin panel before launch
export const STUDY_YEARS: ReferenceStudyYear[] = [
  { slug: "1a", name: "1ère année", sortOrder: 1, priceDzd: 2500, unlocksAllYears: false },
  { slug: "2a", name: "2ème année", sortOrder: 2, priceDzd: 2500, unlocksAllYears: false },
  { slug: "3a", name: "3ème année", sortOrder: 3, priceDzd: 3000, unlocksAllYears: false },
  { slug: "4a", name: "4ème année", sortOrder: 4, priceDzd: 3000, unlocksAllYears: false },
  { slug: "5a", name: "5ème année", sortOrder: 5, priceDzd: 3000, unlocksAllYears: false },
  { slug: "6a", name: "6ème année", sortOrder: 6, priceDzd: 3000, unlocksAllYears: false },
  { slug: "residanat", name: "Résidanat", sortOrder: 7, priceDzd: 5000, unlocksAllYears: true },
];

// Adjust to the faculties actually covered
export const SOURCES = [
  "Externat Alger",
  "Externat Oran",
  "Externat Constantine",
  "Externat Annaba",
  "Externat Blida",
  "Externat Tizi Ouzou",
  "Externat Sétif",
  "Externat Batna",
  "Externat Tlemcen",
  "Externat Sidi Bel Abbès",
];

/**
 * Reference data, safe in production: `update: {}` never overwrites what an
 * admin changed later (names, prices).
 */
export async function seedReference(prisma: PrismaClient) {
  for (const year of STUDY_YEARS) {
    await prisma.studyYear.upsert({ where: { slug: year.slug }, update: {}, create: year });
  }
  for (const [i, name] of SOURCES.entries()) {
    await prisma.source.upsert({ where: { name }, update: {}, create: { name, sortOrder: i } });
  }
}
