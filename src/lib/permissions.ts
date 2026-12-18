import type { Role } from "@/lib/auth/roles";

/**
 * What each role may do (overview → Roles & Permissions). Fixed per role, so it lives
 * in code, not in a table. Ownership ("own questions only") is checked by the services.
 */
const RULES = {
  "admin.access": ["ADMIN"],
  "editor.access": ["ADMIN", "SUB_ADMIN"],
  "structure.manage": ["ADMIN"],
  // Faculties and the global levels (faculty years stay under structure.manage)
  "faculties.manage": ["ADMIN"],
  "question.create": ["ADMIN", "SUB_ADMIN"],
  "question.editOwn": ["ADMIN", "SUB_ADMIN"],
  "question.editAny": ["ADMIN"],
  // Create an exam; edit and delete go through canEditExam
  "exam.manage": ["ADMIN", "SUB_ADMIN"],
  // Add a course to an existing module (everything else about courses is structure.manage)
  "course.create": ["ADMIN", "SUB_ADMIN"],
  // Every import of the faculty: no daily limit, undo anyone's (admin part 8)
  "question.import": ["ADMIN"],
  // Import, own history and undo (workspace part 4)
  "question.importOwn": ["ADMIN", "SUB_ADMIN"],
  "codes.generate": ["ADMIN"],
  "users.manage": ["ADMIN"],
  "reports.handleOwn": ["ADMIN", "SUB_ADMIN"],
  "reports.handleAny": ["ADMIN"],
  // Comments part 2: moderate the comments of own questions (sub admins) / of every question and ban (admins)
  "comments.moderateOwn": ["ADMIN", "SUB_ADMIN"],
  "comments.moderate": ["ADMIN"],
  "audit.view": ["ADMIN"],
  "payments.review": ["ADMIN"],
  // Move a student's subscription to the same level in another faculty (I5)
  "subscriptions.transfer": ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof RULES;

export const PERMISSIONS = Object.keys(RULES) as Permission[];

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return role != null && (RULES[permission] as readonly Role[]).includes(role);
}

/** Edit / delete a question: admins any, sub admins their own (overview → Business Rule 7). */
export function canEditQuestion(user: { id: string; role: Role }, createdById: string | null): boolean {
  if (can(user.role, "question.editAny")) return true;
  return can(user.role, "question.editOwn") && createdById !== null && createdById === user.id;
}

/**
 * Edit / delete / move a clinical case: same rule as questions. A case without a known
 * author (typed before cases had one) is for admins only.
 */
export function canEditCase(user: { id: string; role: Role }, createdById: string | null): boolean {
  return canEditQuestion(user, createdById);
}

/** Edit / delete an exam: admins any, sub admins the ones they created. Unknown author = admins only. */
export function canEditExam(user: { id: string; role: Role }, createdById: string | null): boolean {
  return canEditQuestion(user, createdById);
}
