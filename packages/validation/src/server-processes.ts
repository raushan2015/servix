// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** My Server › Settings › Processes. */
export const processSignalName = z.enum(['TERM', 'KILL', 'HUP', 'INT', 'QUIT', 'STOP', 'CONT', 'USR1', 'USR2']);
export const processSignalSchema = z.object({ pids: z.array(z.number().int().min(2)).min(1).max(500), signal: processSignalName.default('TERM') });
export const processSignalByNameSchema = z.object({ name: z.string().trim().min(1).max(64).regex(/^[^\n\r\0/]+$/, 'A process name').meta({ example: 'nginx' }), signal: processSignalName.default('TERM') });
export const processReniceSchema = z.object({ pid: z.number().int().min(2), nice: z.number().int().min(-20).max(19) });
export const pidQuery = z.object({ pid: z.coerce.number().int().min(1) });
