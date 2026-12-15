// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** My Server › Settings › Boot & Kernel (validated in the API, re-checked by the host agent). */
const kernelVersion = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/, 'Invalid kernel version').meta({ example: '6.8.0-45-generic' });
const entryId = z.string().min(1).max(1000).regex(/^[^\n\r\0]+$/, 'Invalid boot entry').meta({ example: 'ubuntu' });
/** One line of kernel parameters; no quoting or shell syntax. */
export const kernelParamsText = z.string().trim().max(2000).regex(/^[^\n\r"'`$\\;|&<>]*$/, 'No quotes, $, `, \\, ;, |, &, < or >').meta({ example: 'quiet splash' });

export const bootloaderSaveSchema = z.object({ defaultId: entryId.optional(), timeout: z.number().int().min(0).max(600).optional() }).refine((v) => v.defaultId != null || v.timeout != null, 'Nothing to change');
export const bootloaderContentSchema = z.object({ content: z.string().min(1).max(256 * 1024) });
export const kernelParamsSchema = z.object({ params: kernelParamsText, kernel: kernelVersion.nullish() });
export const bootDefaultSchema = z.object({ entryId });
export const bootOrderSchema = z.object({ order: z.array(z.string().regex(/^[0-9A-Fa-f]{4}$/).meta({ example: '0001' })).min(1).max(64) });
export const bootEntryActionSchema = z.object({ num: z.string().regex(/^[0-9A-Fa-f]{4}$/).meta({ example: '0001' }).optional(), action: z.enum(['enable', 'disable', 'next', 'clear-next']) });
export const kernelModuleSchema = z.object({ name: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Module names are letters, digits, _ and -').meta({ example: 'nvidia' }), action: z.enum(['load', 'unload']) });
export const kernelInstallSchema = z.object({ package: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._+:~-]{0,200}$/, 'Invalid package name').meta({ example: 'linux-image-6.8.0-45-generic' }) });
export const kernelRemoveSchema = z.object({ version: kernelVersion });
export const rebootSchema = z.object({ mode: z.enum(['normal', 'firmware', 'recovery', 'once']), entryId: entryId.optional() }).refine((v) => v.mode !== 'once' || !!v.entryId, 'Choose the entry to boot');
export const kernelConfigQuery = z.object({ version: kernelVersion.optional() });
