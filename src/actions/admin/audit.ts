"use server";

import { z } from "zod";

import { adminAction } from "@/actions/admin/action";
import { getAuditEntry } from "@/server/admin/audit";

// The audit log is read only (admins: "audit.view"); the sheet loads one entry on demand.

export const auditEntryAction = adminAction("audit.view", z.object({ id: z.string().trim().min(1).max(40) }), ({ id }) => getAuditEntry(id));
