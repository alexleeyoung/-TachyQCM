import { isDeviceAllowed, type Role } from "@/lib/auth/devices";
import { loginSchema } from "@/lib/auth/validation";

// The Credentials `authorize` logic, with the database and bcrypt injected so it can be unit tested.

export interface CredentialsUserRow {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  role: Role;
  passwordHash: string | null;
  maxDevices: number;
  /** Read with the account in the same query: device count, and whether this deviceId is one of them. */
  devices: { total: number; isKnown: boolean };
}

export interface CredentialsDeps {
  /** The account with its devices, in one query. */
  findUserByEmail(email: string, deviceId: string): Promise<CredentialsUserRow | null>;
  comparePassword(password: string, hash: string): Promise<boolean>;
}

export type CredentialsResult =
  | { ok: true; user: { id: string; name: string | null; email: string; image: string | null; role: Role; deviceId: string } }
  | { ok: false; reason: "invalid" | "device_limit" };

// Compared against when the email is unknown, so both paths take about the same time.
const DUMMY_HASH = "$2b$12$2k//nwzrZ7.zZT8XTsPAk.yXe3s9rmqyILlY8iC9mzCyrGq/u7/KK";

export async function verifyCredentials(
  input: unknown,
  fallbackDeviceId: string,
  deps: CredentialsDeps,
): Promise<CredentialsResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { email, password } = parsed.data;
  const deviceId = parsed.data.deviceId || fallbackDeviceId;

  const user = await deps.findUserByEmail(email, deviceId);
  // Google-only accounts have no password: same generic failure as a wrong password
  const passwordOk = await deps.comparePassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.passwordHash || !passwordOk) return { ok: false, reason: "invalid" };

  if (user.role === "USER") {
    if (!deviceId) return { ok: false, reason: "invalid" };
    const { total, isKnown } = user.devices;
    if (!isDeviceAllowed({ role: user.role, maxDevices: user.maxDevices, isKnownDevice: isKnown, deviceCount: total })) {
      return { ok: false, reason: "device_limit" };
    }
  }

  return {
    ok: true,
    user: { id: user.id, name: user.name, email: user.email, image: user.image, role: user.role, deviceId },
  };
}
