// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** My Server › Settings › System (validated in the API, re-checked by the host agent). */
const label = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;
const localeName = z.string().regex(/^[A-Za-z0-9_.@-]{1,64}$/, 'Invalid locale').meta({ example: 'en_US.UTF-8' });

export const hostnameSchema = z.object({ hostname: z.string().trim().regex(label, '1–63 letters, digits and hyphens (not at the start or end)').meta({ example: 'nas' }) });
export const domainSchema = z.object({
  domain: z
    .string()
    .trim()
    .max(190)
    .refine((d) => d === '' || d.replace(/^\.+|\.+$/g, '').split('.').every((l) => label.test(l)), 'Dot-separated labels, e.g. home.lan'),
});
export const promptSchema = z.object({ show: z.boolean() });

export const timeZoneSchema = z.object({ timeZone: z.string().regex(/^[A-Za-z0-9_+\-/]{1,64}$/, 'Invalid time zone').meta({ example: 'Europe/Berlin' }) });
export const ntpEnabledSchema = z.object({ enabled: z.boolean() });
export const ntpServerSchema = z.object({ address: z.string().trim().regex(/^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$|^\[?[0-9a-fA-F:]+\]?$/, 'A host name or IP address').meta({ example: 'pool.ntp.org' }), enabled: z.boolean().default(true) });
export const ntpServersSchema = z.object({ servers: z.array(ntpServerSchema).max(20) });

export const localeSchema = z.object({ lang: localeName.optional(), language: z.union([z.literal(''), localeName]).optional(), lcAll: z.union([z.literal(''), localeName]).optional() });
export const utf8Schema = z.object({ on: z.boolean() });
export const keyboardSchema = z.object({ layout: z.string().regex(/^[A-Za-z0-9_.@-]{1,64}$/, 'Invalid keyboard layout').meta({ example: 'us' }) });
export const consoleFontSchema = z.object({ font: z.union([z.literal(''), z.string().regex(/^[A-Za-z0-9_.@-]{1,64}$/, 'Invalid font').meta({ example: 'Lat2-Terminus16' })]) });

export const envVarSchema = z.object({ key: z.string().trim().regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}$/, 'Letters, digits and _ (not starting with a digit)').meta({ example: 'JAVA_HOME' }), value: z.string().max(4096).regex(/^[^\n\r\0]*$/, 'One line').meta({ example: '/usr/lib/jvm/default' }) });
export const environmentSchema = z.object({ vars: z.array(envVarSchema).max(200) });

const etcPath = z.string().max(512).regex(/^\/etc(\/[^\0\n]*)?$/, 'A path under /etc').refine((p) => !p.split('/').includes('..'), 'No ..').meta({ example: '/etc/fstab' });
export const configPathQuery = z.object({ path: etcPath });
export const configWriteSchema = z.object({ path: etcPath, content: z.string().max(1024 * 1024), expectedModifiedAt: z.string().max(40).optional() });
export const configModeSchema = z.object({ path: etcPath, mode: z.string().regex(/^[0-7]{3,4}$/).meta({ example: '0644' }).optional(), owner: z.string().max(40).optional(), group: z.string().max(40).optional() });
export const configSearchQuery = z.object({ q: z.string().trim().min(2).max(64) });
export const taskIdQuery = z.object({ id: z.uuid() });
