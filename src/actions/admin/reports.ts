"use server";

import { refresh } from "next/cache";

import { facultyAction } from "@/actions/admin/action";
import { AdminError } from "@/lib/admin/action-result";
import { REJECT_NOTE_REQUIRED, rejectNoteMissing } from "@/lib/admin/reports";
import { can } from "@/lib/permissions";
import {
  checkCorrectionSchema,
  escalateReportsSchema,
  fixReportsSchema,
  rejectReportsSchema,
  reportGroupSchema,
} from "@/lib/validations/admin/reports";
import type { SessionUser } from "@/server/auth";
import { closeReports, escalateReports, getReportGroup, markCorrectionChecked } from "@/server/admin/reports";
import { NOT_IN_FACULTY } from "@/server/admin/scope";

// Reports inbox of the URL's faculty (admin part 12, workspace part 3). Admins handle every
// question's reports; sub admins only their own questions' (checked by the service).
// Closing only refreshes the page: no student content changes here (editing does, in the editor).

const ownerOf = (user: SessionUser) => (can(user.role, "reports.handleAny") ? null : user.id);

export const reportGroupAction = facultyAction("reports.handleOwn", reportGroupSchema, async (input, user, faculty) => {
  const detail = await getReportGroup(faculty.id, input.questionId, { ownerId: ownerOf(user) });
  if (!detail) throw new AdminError(NOT_IN_FACULTY);
  return detail;
});

export const fixReportsAction = facultyAction("reports.handleOwn", fixReportsSchema, async (input, user, faculty) => {
  const result = await closeReports(user, faculty.id, { ...input, status: "FIXED" });
  refresh();
  return result;
});

export const rejectReportsAction = facultyAction("reports.handleOwn", rejectReportsSchema, async (input, user, faculty) => {
  // R1: a sub admin's rejection needs a note (the service checks it again)
  if (rejectNoteMissing(user.role, input.note)) throw new AdminError(REJECT_NOTE_REQUIRED);
  const result = await closeReports(user, faculty.id, { ...input, status: "REJECTED" });
  refresh();
  return result;
});

/** R2 "Demander à un admin": the reports stay open, tagged "Escaladé" in both inboxes. */
export const escalateReportsAction = facultyAction("reports.handleOwn", escalateReportsSchema, async (input, user, faculty) => {
  const result = await escalateReports(user, faculty.id, input.questionId, input.note);
  refresh();
  return result;
});

export const checkCorrectionAction = facultyAction("reports.handleOwn", checkCorrectionSchema, async (input, user, faculty) => {
  await markCorrectionChecked(user, faculty.id, input.questionId, input.suspect);
  refresh();
  return { questionId: input.questionId };
});
