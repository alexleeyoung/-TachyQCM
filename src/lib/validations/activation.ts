import { z } from "zod";

/** Success popup closed: the notification ids it showed. */
export const dismissActivationsSchema = z.object({
  ids: z
    .array(z.string().trim().min(1).max(64))
    .min(1)
    .max(20)
    .transform((ids) => [...new Set(ids)]),
});
