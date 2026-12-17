import { z } from "zod";

export const startTrialSchema = z.object({
  facultySlug: z.string().trim().min(1).max(40),
  facultyYearId: z.string().trim().min(1).max(40),
});

export type StartTrialInput = z.infer<typeof startTrialSchema>;
