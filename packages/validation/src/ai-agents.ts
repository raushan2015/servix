// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** The AI agents Servix can install on the server (packages/ai/src/cli-tools). */
export const cliKeySchema = z.enum([
  'claude-code',
  'codex',
  'antigravity-cli',
  'gemini-cli',
  'copilot-cli',
  'pi',
  'hermes',
  'opencode',
  'cursor-cli',
  'qwen-code',
  'amp',
  'kiro-cli',
  'kimi-cli',
  'droid',
  'auggie',
  'goose',
  'mistral-vibe',
  'aider',
  'crush',
  'orca',
]);

/** POST /ai-agents/install — install these, or bring them to their newest release. */
export const installAiAgentsSchema = z.object({
  tools: z.array(cliKeySchema).min(1).max(cliKeySchema.options.length),
  update: z.boolean().default(false),
});
export type InstallAiAgentsInput = z.infer<typeof installAiAgentsSchema>;

/** Library key of a skill, e.g. "hermes/test-driven-development". */
export const skillKeySchema = z.string().regex(/^[a-z0-9-]{2,40}\/[a-z0-9._-]{1,80}$/, 'Invalid skill').meta({ example: 'hermes-agent/code-review' });

export const skillListSchema = z.object({ skills: z.array(skillKeySchema).max(300) });
export type SkillListInput = z.infer<typeof skillListSchema>;

export const skillScriptsSchema = z.object({ allow: z.boolean() });

/** Providers configurable natively in Servix for the managed Hermes Agent runtime. */
export const HERMES_PROVIDER_IDS = [
  'openrouter',
  'anthropic',
  'openai-api',
  'gemini',
  'deepseek',
  'nvidia',
  'xai',
  'zai',
  'kimi-coding',
  'minimax',
  'huggingface',
  'ai-gateway',
  'lmstudio',
  'custom',
] as const;

export const hermesProviderIdSchema = z.enum(HERMES_PROVIDER_IDS);

export const hermesModelIdSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._:/@-]{1,160}$/, 'Invalid model identifier')
  .meta({ example: 'anthropic/claude-sonnet-4.6' });

export const hermesLabelSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9 ._-]{1,60}$/, 'Invalid credential label')
  .meta({ example: 'Primary key' });

export const hermesBaseUrlSchema = z
  .url()
  .max(300)
  .refine((u) => /^https?:\/\//i.test(u), 'Must be an http:// or https:// URL')
  .meta({ example: 'http://127.0.0.1:11434/v1' });

/** POST /ai-agents/hermes/providers — configure a provider key or local OpenAI-compatible endpoint. */
export const configureHermesProviderSchema = z.object({
  provider: hermesProviderIdSchema,
  apiKey: z.string().trim().min(1).max(500).optional(),
  baseUrl: hermesBaseUrlSchema.optional(),
  defaultModel: hermesModelIdSchema.optional(),
  label: hermesLabelSchema.optional(),
  makeDefault: z.boolean().default(true),
});
export type ConfigureHermesProviderInput = z.infer<typeof configureHermesProviderSchema>;

/** PATCH /ai-agents/hermes/model — set active provider and default model. */
export const setHermesModelSchema = z.object({
  provider: hermesProviderIdSchema,
  defaultModel: hermesModelIdSchema,
  baseUrl: hermesBaseUrlSchema.optional(),
});
export type SetHermesModelInput = z.infer<typeof setHermesModelSchema>;

/** POST /ai-agents/hermes/sessions/reset — clear per-user Hermes chat session mappings. */
export const resetHermesSessionsSchema = z.object({
  scope: z.enum(['mine', 'all']).default('mine'),
});
export type ResetHermesSessionsInput = z.infer<typeof resetHermesSessionsSchema>;

export const hermesPlatformIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9_-]{2,48}$/, 'Invalid messaging platform identifier')
  .meta({ example: 'telegram' });

const envKeySchema = z.string().regex(/^[A-Z0-9_]{2,80}$/, 'Invalid environment key').meta({ example: 'TELEGRAM_BOT_TOKEN' });

/** PUT /ai-agents/hermes/messaging/platforms/:platform — update credentials, allowlists, and enablement. */
export const updateHermesPlatformSchema = z.object({
  enabled: z.boolean().optional(),
  env: z.record(envKeySchema, z.string().max(2000)).default({}),
  clearEnv: z.array(envKeySchema).max(40).default([]),
  autoRestart: z.boolean().default(false),
});
export type UpdateHermesPlatformInput = z.infer<typeof updateHermesPlatformSchema>;

/** POST /ai-agents/hermes/messaging/gateway — start, stop, or restart the Hermes messaging gateway. */
export const controlHermesGatewaySchema = z.object({
  action: z.enum(['start', 'stop', 'restart']),
});
export type ControlHermesGatewayInput = z.infer<typeof controlHermesGatewaySchema>;

/** POST /ai-agents/hermes/messaging/pairing/approve — approve a pending DM pairing code. */
export const approveHermesPairingSchema = z.object({
  platform: hermesPlatformIdSchema,
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{4,64}$/, 'Invalid pairing code or request ID')
    .meta({ example: 'ABCD2345' }),
});
export type ApproveHermesPairingInput = z.infer<typeof approveHermesPairingSchema>;

/** POST /ai-agents/hermes/messaging/pairing/revoke — revoke a paired user on a platform. */
export const revokeHermesPairingSchema = z.object({
  platform: hermesPlatformIdSchema,
  userId: z.string().trim().min(1).max(160),
});
export type RevokeHermesPairingInput = z.infer<typeof revokeHermesPairingSchema>;

/** POST /ai-agents/hermes/messaging/whatsapp/onboarding/start — start QR pairing for WhatsApp Web. */
export const startHermesWhatsAppSchema = z.object({
  mode: z.enum(['bot', 'self-chat']).default('bot'),
  allowedUsers: z.string().trim().max(500).default(''),
  resetSession: z.boolean().default(false),
});
export type StartHermesWhatsAppInput = z.infer<typeof startHermesWhatsAppSchema>;

/** POST /ai-agents/hermes/messaging/whatsapp/onboarding/:pairingId/apply — save linked WhatsApp session. */
export const applyHermesWhatsAppSchema = z.object({
  mode: z.enum(['bot', 'self-chat']).default('bot'),
  allowedUsers: z.string().trim().max(500).default(''),
  autoStartGateway: z.boolean().default(true),
});
export type ApplyHermesWhatsAppInput = z.infer<typeof applyHermesWhatsAppSchema>;
