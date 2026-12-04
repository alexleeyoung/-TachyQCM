import { z } from "zod";

import { staffEmailSchema } from "@/lib/validations/admin/faculties";

const id = z.string().trim().min(1).max(40);

// Faculty transfer (I5)
export const transferSearchSchema = z.object({ email: staffEmailSchema });
export const transferPreviewSchema = z.object({ subscriptionId: id, targetFacultyId: id });
export const transferSubscriptionSchema = transferPreviewSchema.extend({ expectedExpiresAt: z.iso.datetime() });
