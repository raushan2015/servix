// Author: RAUSHAN KUMAR CHAUDHARY
import { MEMBER_AREAS } from '@servix/types';
import { z } from 'zod';

const opt = (max: number) => z.string().trim().max(max).nullish();

/** Settings › Workspace Profile. The company fields are optional; a personal workspace only has a name. */
export const updateCompanySchema = z.object({
  kind: z.enum(['personal', 'company']).optional(),
  name: z.string().trim().min(2, 'Enter a name').max(80).optional(),
  tagline: opt(120),
  industry: opt(80),
  size: z.enum(['1-10', '11-50', '51-200', '201-1000', '1000+']).nullish(),
  country: z.string().trim().length(2, 'Use a 2-letter country code').toUpperCase().nullish(),
  website: z.url('Enter a full URL (https://…)').max(200).nullish().or(z.literal('')),
  phone: opt(32),
});
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;

/** Settings › General Settings (organization defaults). */
export const generalSettingsSchema = z.object({
  timezone: z.string().max(64).refine((tz) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, 'Unknown timezone'),
  language: z.enum(['en', 'ar', 'zh', 'hi', 'ja', 'ko', 'my', 'ne', 'ru', 'si', 'vi']),
  dateFormat: z.enum(['MMM d, yyyy', 'yyyy-MM-dd', 'dd/MM/yyyy']),
  weekStartsOn: z.enum(['monday', 'sunday']),
  currency: z.string().length(3).toUpperCase(),
});
export type GeneralSettingsInput = z.infer<typeof generalSettingsSchema>;

const origin = z
  .string()
  .trim()
  .max(200)
  .regex(/^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$|^https?:\/\/\[[0-9A-Fa-f:]+\](:\d{1,5})?$/, 'An address like https://panel.example.com or http://192.168.1.10:3210 (no path)').meta({ example: 'https://panel.example.com' });

/** Settings › Email & Notifications › mail server. An empty host turns it off. */
export const serverEmailSchema = z.object({
  host: z.string().trim().max(253).regex(/^[A-Za-z0-9.-]*$/, 'A host name like smtp.example.com').meta({ example: 'smtp.example.com' }),
  port: z.number().int().min(1).max(65535),
  security: z.enum(['starttls', 'tls', 'none']),
  username: z.string().trim().max(200),
  /** undefined keeps the stored password; "" removes it. */
  password: z.string().max(500).optional(),
  fromName: z.string().trim().max(80).regex(/^[^<>"\r\n]*$/, 'No quotes or angle brackets').meta({ example: 'Servix' }),
  fromAddress: z.union([z.literal(''), z.email('Enter a valid email address')]),
});
export type ServerEmailInput = z.infer<typeof serverEmailSchema>;

/** Settings › General › panel address. */
export const panelAddressSchema = z.object({ url: origin, extraOrigins: z.array(origin).max(20) });
export type PanelAddressInput = z.infer<typeof panelAddressSchema>;

/** Settings › Users & Roles: a person the administrator adds. The owner is the first account and is never added or changed here. */
const memberRole = z.enum(['admin', 'operator', 'viewer'], { error: 'Choose a role' });
const memberAreas = z.array(z.enum(MEMBER_AREAS)).max(MEMBER_AREAS.length);
export const addMemberSchema = z.object({
  name: z.string().trim().min(2, 'Enter their name').max(120),
  email: z.email('Enter a valid email address').max(320),
  role: memberRole,
  areas: memberAreas.default([]),
});
export type AddMemberInput = z.infer<typeof addMemberSchema>;
export const updateMemberSchema = z.object({ role: memberRole.optional(), areas: memberAreas.optional() }).refine((v) => v.role !== undefined || v.areas !== undefined, { message: 'Nothing to change' });
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
