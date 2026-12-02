import { config } from "dotenv";
import { PrismaNeon } from "@prisma/adapter-neon";

import { PrismaClient } from "../src/generated/prisma/client";

config({ path: [".env.local", ".env"], quiet: true });

const connectionString = process.env.DIRECT_URL;
if (!connectionString) throw new Error("DIRECT_URL is not set");

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString }),
});

// Prices are placeholders: set real prices before launch
const STUDY_YEARS = [
  { slug: "1a", name: "1ère année", sortOrder: 1, priceDzd: 0, unlocksAllYears: false },
  { slug: "2a", name: "2ème année", sortOrder: 2, priceDzd: 0, unlocksAllYears: false },
  { slug: "3a", name: "3ème année", sortOrder: 3, priceDzd: 0, unlocksAllYears: false },
  { slug: "4a", name: "4ème année", sortOrder: 4, priceDzd: 0, unlocksAllYears: false },
  { slug: "5a", name: "5ème année", sortOrder: 5, priceDzd: 0, unlocksAllYears: false },
  { slug: "6a", name: "6ème année", sortOrder: 6, priceDzd: 0, unlocksAllYears: false },
  { slug: "residanat", name: "Résidanat", sortOrder: 7, priceDzd: 0, unlocksAllYears: true },
];

// Adjust to the faculties actually covered
const SOURCES = [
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

async function main() {
  console.log("Seeding study years...");
  for (const year of STUDY_YEARS) {
    await prisma.studyYear.upsert({
      where: { slug: year.slug },
      update: {},
      create: year,
    });
  }

  console.log("Seeding sources...");
  for (const [i, name] of SOURCES.entries()) {
    await prisma.source.upsert({
      where: { name },
      update: {},
      create: { name, sortOrder: i },
    });
  }

  console.log("Seeding complete!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
