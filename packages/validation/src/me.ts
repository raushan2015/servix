// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

const url = z.url('Enter a full URL (https://…)').max(200).or(z.literal('')).nullish();

/** Profile › Personal / Professional information (all optional = partial update). */
export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80).optional(),
  phone: z.string().trim().max(32).nullish(),
  location: z.string().trim().max(80).nullish(),
  timezone: z.string().max(64).nullish(),
  language: z.string().max(16).nullish(),
  title: z.string().trim().max(60).nullish(),
  bio: z.string().trim().max(500).nullish(),
  responsibilities: z.string().trim().max(200).nullish(),
  skills: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  website: url,
  linkedin: url,
  github: url,
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** Profile › Preferences + Notifications. */
export const preferencesSchema = z.object({
  theme: z.enum(['dark', 'light', 'system']).optional(),
  dateFormat: z.enum(['MMM d, yyyy', 'yyyy-MM-dd', 'dd/MM/yyyy']).optional(),
  notifyEmail: z.boolean().optional(),
  notifySystemAlerts: z.boolean().optional(),
});
export type PreferencesInput = z.infer<typeof preferencesSchema>;

/** Profile › Notifications › Telegram: the token @BotFather gave for one's own bot; the chat is found from the last message sent to the bot unless given. */
export const connectTelegramSchema = z.object({
  botToken: z.string().trim().regex(/^\d{5,15}:[A-Za-z0-9_-]{30,60}$/, 'That does not look like a bot token (123456789:AA…)').meta({ example: '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw' }),
  chatId: z.string().trim().regex(/^-?\d{3,20}$/, 'A chat ID is a number').meta({ example: '123456789' }).optional(),
});
export type ConnectTelegramInput = z.infer<typeof connectTelegramSchema>;

/** Avatar as a small data URL (the browser resizes to 400×400 before upload). */
export const avatarSchema = z.object({
  dataUrl: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'Use a JPG, PNG or WebP image').meta({ example: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==' })
    .max(700_000, 'Image is too large — max 5 MB before resizing'),
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2, 'Name the key').max(60),
  /** Every key ends: a year at most, 90 days when nothing is said. */
  expiresInDays: z.number().int().min(1).max(365).default(90),
  /** read: looks only. full: everything the person may do, so a leaked one is the server. */
  scope: z.enum(['read', 'full']).default('read'),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export const notificationsQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });
/** Mark read: these, or all when omitted. */
export const markNotificationsReadSchema = z.object({ ids: z.array(z.uuid()).max(200).optional() });
