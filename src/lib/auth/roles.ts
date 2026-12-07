export type Role = "ADMIN" | "SUB_ADMIN" | "USER";

export const STAFF_ROLES = ["ADMIN", "SUB_ADMIN"] as const satisfies readonly Role[];

export function hasRole(role: Role | null | undefined, allowed: readonly Role[]): boolean {
  return role != null && allowed.includes(role);
}

export function isStaff(role: Role | null | undefined): boolean {
  return hasRole(role, STAFF_ROLES);
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  SUB_ADMIN: "Sous-admin",
  USER: "Étudiant",
};
