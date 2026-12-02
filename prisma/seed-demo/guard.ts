/**
 * Refuses to run the demo seed anywhere but an allowed dev database.
 * Must run BEFORE any database connection.
 */
export function assertDemoSeedAllowed() {
  const fail = (reason: string): never => {
    console.error(`\n✘ Demo seed refused: ${reason}`);
    console.error("  The demo seed only runs on a Neon development branch listed in ALLOWED_SEED_HOSTS.\n");
    process.exit(1);
  };

  if (process.env.NODE_ENV === "production") fail("NODE_ENV is 'production'.");

  const url = process.env.DIRECT_URL;
  if (!url) fail("DIRECT_URL is not set.");

  let host = "";
  try {
    host = new URL(url!).hostname;
  } catch {
    fail("DIRECT_URL is not a valid URL.");
  }

  const allowed = (process.env.ALLOWED_SEED_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean);
  if (allowed.length === 0) fail("ALLOWED_SEED_HOSTS is empty.");
  if (!allowed.includes(host)) fail(`host "${host}" is not in ALLOWED_SEED_HOSTS.`);

  return host;
}
