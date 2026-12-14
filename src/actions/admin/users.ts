"use server";

import { refresh } from "next/cache";

import { adminAction } from "@/actions/admin/action";
import { AdminError } from "@/lib/admin/action-result";
import { promoEndFromDay } from "@/lib/faculty/price";
import type { GrantLength } from "@/lib/subscriptions/renewal";
import {
  deleteUserSchema,
  endSubscriptionSchema,
  grantSubscriptionSchema,
  setRoleSchema,
  staffFacultySchema,
  userIdSchema,
} from "@/lib/validations/admin/users";
import {
  addStaffFaculty,
  clearActiveSession,
  deleteUser,
  endSubscription,
  grantSubscription,
  removeStaffFaculty,
  resendVerification,
  sendResetLink,
  setRole,
} from "@/server/admin/users";
import { rateLimit } from "@/server/rate-limit";

// Users (admin part 11): admins only (`users.manage`). Every change is audited by its service.

const RATE_LIMITED = "Trop d'emails envoyés à ce compte. Réessaie dans 15 minutes.";

export const grantSubscriptionAction = adminAction("users.manage", grantSubscriptionSchema, async (input, user) => {
  const length: GrantLength =
    input.duration === "until" ? { kind: "until", end: promoEndFromDay(input.until!) } : { kind: input.duration };
  const result = await grantSubscription(user.id, { userId: input.userId, facultyYearId: input.facultyYearId, length, reason: input.reason });
  refresh();
  return result;
});

export const endSubscriptionAction = adminAction("users.manage", endSubscriptionSchema, async (input, user) => {
  const result = await endSubscription(user.id, {
    subscriptionId: input.subscriptionId,
    endAt: input.when === "now" ? "now" : promoEndFromDay(input.day!),
    reason: input.reason,
    expectedExpiresAt: input.expectedExpiresAt,
  });
  refresh();
  return result;
});

export const clearActiveSessionAction = adminAction("users.manage", userIdSchema, async (input, user) => {
  await clearActiveSession(user.id, input.userId);
  refresh();
});

export const setRoleAction = adminAction("users.manage", setRoleSchema, async (input, user) => {
  const result = await setRole(user.id, input);
  refresh();
  return result;
});

export const addStaffFacultyAction = adminAction("users.manage", staffFacultySchema, async (input, user) => {
  await addStaffFaculty(user.id, input.userId, input.facultyId);
  refresh();
});

export const removeStaffFacultyAction = adminAction("users.manage", staffFacultySchema, async (input, user) => {
  await removeStaffFaculty(user.id, input.userId, input.facultyId);
  refresh();
});

/** No `refresh()`: the page navigates back to the list. */
export const deleteUserAction = adminAction("users.manage", deleteUserSchema, (input, user) => deleteUser(user.id, input.userId, input.email));

// Existing emails, with the existing buckets (per account, so a support burst can't spam one student)

export const sendResetLinkAction = adminAction("users.manage", userIdSchema, async (input) => {
  if (!(await rateLimit("forgot-password", `admin:${input.userId}`))) throw new AdminError(RATE_LIMITED);
  return sendResetLink(input.userId);
});

export const resendVerificationAction = adminAction("users.manage", userIdSchema, async (input) => {
  if (!(await rateLimit("resend-verification", `admin:${input.userId}`))) throw new AdminError(RATE_LIMITED);
  const result = await resendVerification(input.userId);
  if (result === "already_verified") throw new AdminError("Cet email est déjà vérifié.");
  if (result === "too_soon") throw new AdminError("Un email vient d'être envoyé. Attends une minute.");
  if (result === "failed") throw new AdminError("L'envoi de l'email a échoué. Réessaie plus tard.");
  return result;
});
