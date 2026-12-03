// Reference data only (study levels; no prices, no faculties).
// Run: npx prisma db seed

import { createSeedClient } from "./seed-client";
import { seedReference } from "./seed-data/reference";

const prisma = createSeedClient();

async function main() {
  console.log("Seeding reference data (study levels)...");
  await seedReference(prisma);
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
