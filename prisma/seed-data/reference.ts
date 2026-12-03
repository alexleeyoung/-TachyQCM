import type { PrismaClient } from "../../src/generated/prisma/client";
import type { YearSlug } from "./types";

interface ReferenceStudyYear {
  slug: YearSlug;
  name: string;
  sortOrder: number;
  unlocksAllYears: boolean;
}

// Levels only: prices live on each faculty's years (FacultyYear), set from the admin panel
export const STUDY_YEARS: ReferenceStudyYear[] = [
  { slug: "1a", name: "1ère année", sortOrder: 1, unlocksAllYears: false },
  { slug: "2a", name: "2ème année", sortOrder: 2, unlocksAllYears: false },
  { slug: "3a", name: "3ème année", sortOrder: 3, unlocksAllYears: false },
  { slug: "4a", name: "4ème année", sortOrder: 4, unlocksAllYears: false },
  { slug: "5a", name: "5ème année", sortOrder: 5, unlocksAllYears: false },
  { slug: "6a", name: "6ème année", sortOrder: 6, unlocksAllYears: false },
  { slug: "residanat", name: "Résidanat", sortOrder: 7, unlocksAllYears: true },
];

/**
 * Reference data: the study levels. `update: {}` never overwrites what an admin
 * changed later. No faculties: each one is created from the admin panel.
 */
export async function seedReference(prisma: PrismaClient) {
  for (const year of STUDY_YEARS) {
    await prisma.studyYear.upsert({ where: { slug: year.slug }, update: {}, create: year });
  }
}
