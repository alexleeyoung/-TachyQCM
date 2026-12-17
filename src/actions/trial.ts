"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";

import { facultyPath } from "@/lib/faculty/paths";
import { TRIAL_REFUSAL_MESSAGES } from "@/lib/subscriptions/trial";
import { startTrialSchema } from "@/lib/validations/trial";
import { requireActiveUser } from "@/server/auth";
import { getFacultyBySlug } from "@/server/faculties";
import { checkRateLimits, clientIp } from "@/server/rate-limit";
import { startTrial } from "@/server/trial";
import type { ActionResult } from "@/types/session";

const GENERIC = "Une erreur est survenue. Réessaie.";
const TOO_MANY = "Trop de tentatives. Réessaie plus tard.";

/** "Essayer gratuitement": starts the trial on one level of the URL's faculty. The client navigates. */
export async function startTrialAction(
  input: unknown,
): Promise<ActionResult<{ dashboardHref: string; subscriptionId: string; expiresAt: string }>> {
  const parsed = startTrialSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: TRIAL_REFUSAL_MESSAGES["not-on-sale"] };
  const user = await requireActiveUser();

  const limit = await checkRateLimits([
    ["trial", `ip:${clientIp(await headers())}`],
    ["trial-user", `user:${user.id}`],
  ]);
  if (!limit.success) return { success: false, error: TOO_MANY };

  try {
    const faculty = await getFacultyBySlug(parsed.data.facultySlug);
    if (!faculty) return { success: false, error: TRIAL_REFUSAL_MESSAGES["not-on-sale"] };
    const result = await startTrial(user.id, faculty.id, parsed.data.facultyYearId);
    if (!result.ok) return { success: false, error: TRIAL_REFUSAL_MESSAGES[result.code] };
    refresh();
    return {
      success: true,
      data: {
        dashboardHref: `${facultyPath(result.facultySlug, "/dashboard")}?year=${result.levelSlug}`,
        // The client writes the running popup's key (no popup right after the start screen)
        subscriptionId: result.subscriptionId,
        expiresAt: result.expiresAt.toISOString(),
      },
    };
  } catch (error) {
    console.error("[trial:start] failed", error);
    return { success: false, error: GENERIC };
  }
}
