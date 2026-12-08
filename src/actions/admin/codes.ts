"use server";

import { refresh } from "next/cache";

import { adminAction, facultyAction } from "@/actions/admin/action";
import { deadlineFromDay } from "@/lib/admin/codes";
import { batchSchema, extendBatchSchema, findCodeSchema, generateCodesSchema } from "@/lib/validations/admin/codes";
import { extendBatch, findCode, generateBatch, revokeUnused } from "@/server/admin/codes";

// Approval codes (admin part 9). Admins only (`codes.generate`). Codes never change student
// content, so no cache tag: `refresh()` re-renders the admin page.

export const generateCodesAction = facultyAction("codes.generate", generateCodesSchema, async (input, user, faculty) => {
  const result = await generateBatch(user, faculty.id, {
    facultyYearId: input.facultyYearId,
    count: input.count,
    label: input.label,
    validUntil: deadlineFromDay(input.deadlineDay),
  });
  refresh();
  return result;
});

export const revokeUnusedCodesAction = facultyAction("codes.generate", batchSchema, async (input, user, faculty) => {
  const result = await revokeUnused(user, faculty.id, input.label);
  refresh();
  return result;
});

export const extendBatchAction = facultyAction("codes.generate", extendBatchSchema, async (input, user, faculty) => {
  const result = await extendBatch(user, faculty.id, input.label, deadlineFromDay(input.deadlineDay));
  refresh();
  return result;
});

/** Global: the code's prefix tells its faculty, an old code is found in any faculty. */
export const findCodeAction = adminAction("codes.generate", findCodeSchema, async (input) => findCode(input.code));
