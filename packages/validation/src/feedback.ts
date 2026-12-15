// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** What a feedback message is about. */
export const FEEDBACK_KINDS = ['problem', 'feature', 'question', 'other'] as const;

/** All attachments of one feedback message together: more does not pass many mail providers. */
export const FEEDBACK_MAX_ATTACHMENT_BYTES = 24 * 1024 * 1024;
export const FEEDBACK_MAX_FILES = 10;

/** POST /feedback — the text fields (the files travel beside them, as multipart form data). */
export const feedbackSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  subject: z.string().trim().min(3, 'Give it a subject of at least 3 characters').max(150),
  message: z.string().trim().min(10, 'Describe it in at least 10 characters').max(10_000),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;
