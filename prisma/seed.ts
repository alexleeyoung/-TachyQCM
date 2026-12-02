// Reference data only (study years, sources). Safe in production.
// Run: npx prisma db seed

import { createSeedClient } from "./seed-client";
import { seedReference } from "./seed-data/reference";

const prisma = createSeedClient();

async function main() {
  console.log("Seeding reference data (study years, sources)...");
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
