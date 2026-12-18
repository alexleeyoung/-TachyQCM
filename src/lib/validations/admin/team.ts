import { z } from "zod";

import { MAX_ASSIGN } from "@/lib/admin/team";

const id = z.string().trim().min(1).max(40);

// Assignments (T1) ---------------------------------------------------------

export const assignExamsSchema = z.object({
  userId: id,
  examIds: z.array(id).min(1, "Choisis au moins un examen.").max(MAX_ASSIGN, `${MAX_ASSIGN} examens au plus à la fois.`),
});

export const examIdSchema = z.object({ examId: id });

export const assignmentDoneSchema = z.object({ examId: id, done: z.boolean() });
