import type { Role } from "@/lib/auth/roles";
import { loginSchema } from "@/lib/auth/validation";

// The Credentials `authorize` logic, with the database and bcrypt injected so it can be unit tested.

export interface CredentialsUserRow {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: Role;
  passwordHash: string | null;
}

export interface CredentialsDeps {
  findUserByEmail(email: string): Promise<CredentialsUserRow | null>;
  comparePassword(password: string, hash: string): Promise<boolean>;
}

export type CredentialsResult =
  | { ok: true; user: { id: string; name: string | null; email: string; image: string | null; role: Role } }
  | { ok: false; reason: "invalid" };

// Compared against when the email is unknown, so both paths take about the same time.
const DUMMY_HASH = "$2b$12$2k//nwzrZ7.zZT8XTsPAk.yXe3s9rmqyILlY8iC9mzCyrGq/u7/KK";

export async function verifyCredentials(input: unknown, deps: CredentialsDeps): Promise<CredentialsResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { email, password } = parsed.data;

  const user = await deps.findUserByEmail(email);
  // Google-only accounts have no password: same generic failure as a wrong password
  const passwordOk = await deps.comparePassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.passwordHash || !passwordOk) return { ok: false, reason: "invalid" };

  return { ok: true, user: { id: user.id, name: user.name, email: user.email, image: user.image, role: user.role } };
}
