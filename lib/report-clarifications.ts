import { z } from "zod";
import { uuid } from "./domain";

export const clarificationInput = z.object({
  id: uuid,
  message: z.string().trim().min(1).max(600),
  evidenceRevision: z.int().nonnegative(),
});
export const clarificationResponseInput = z.object({
  requestId: uuid,
  note: z.string().trim().max(600),
});

export const clarificationHistorySchema = z.object({
  entries: z.array(
    z.object({
      id: uuid,
      message: z.string(),
      requestedAt: z.iso.datetime(),
      respondedAt: z.iso.datetime().nullable(),
      responseNote: z.string().nullable(),
      hasPhoto: z.boolean(),
    }),
  ),
  hasMore: z.boolean(),
});
export type ClarificationInput = z.infer<typeof clarificationInput>;
