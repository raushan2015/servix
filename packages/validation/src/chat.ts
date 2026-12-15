// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import { cliKeySchema } from './ai-agents.js';

/** The AI agent and model that answer a chat; model "default" = what the plan answers with by itself. */
const modelRef = z.object({
  tool: cliKeySchema,
  model: z.string().trim().regex(/^[\w.:@/-]{1,100}$/, 'That is not a model name').default('default'),
});

export const CHAT_MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;
export const CHAT_MAX_ATTACHMENTS = 10;

export const sendChatMessageSchema = z
  .object({
    content: z.string().trim().max(20_000).default(''),
    attachmentIds: z.array(z.uuid()).max(CHAT_MAX_ATTACHMENTS).optional(),
  })
  .refine((v) => v.content.length > 0 || (v.attachmentIds?.length ?? 0) > 0, {
    message: 'Write a message or attach a file',
    path: ['content'],
  });
export type SendChatMessageInput = z.infer<typeof sendChatMessageSchema>;

export const chatAttachmentUploadQuerySchema = z.object({
  name: z.string().trim().min(1).max(255),
  mime: z.string().trim().max(120).optional(),
});

export const attachServerFileSchema = z.object({
  path: z.string().startsWith('/').max(4096).meta({ example: '/etc/nginx/nginx.conf' }),
});

export const updateChatSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  /** Who answers from now on; null = the first AI agent the server is signed in to. */
  model: modelRef.nullable().optional(),
});
export type UpdateChatInput = z.infer<typeof updateChatSchema>;

export const chatListQuerySchema = z.object({ q: z.string().trim().max(100).optional() });

/** POST /chats/:id/messages/:messageId/steps/:stepId — the person's yes or no to a command that waits. */
export const decideChatStepSchema = z.object({ allow: z.boolean() });

/** PUT /chats/policy — how much the assistant may do on the server without asking first. */
export const chatPolicySchema = z.object({ policy: z.enum(['ask_changes', 'never_ask']) });
export type ChatPolicyInput = z.infer<typeof chatPolicySchema>;
