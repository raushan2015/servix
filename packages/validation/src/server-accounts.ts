// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** My Server › Settings › Users & Groups (validated in the API, re-checked by the host agent). */
const name = z.string().regex(/^[a-z_][a-z0-9_-]{0,31}$/, 'Lower-case letters, digits, - and _, starting with a letter').meta({ example: 'alice' });
const fullName = z.string().trim().max(100).regex(/^[^:\n\r]*$/, 'No ":"').meta({ example: 'Alice Smith' });
const shell = z.string().regex(/^\/[A-Za-z0-9_./+-]{1,100}$/, 'A shell path').meta({ example: '/bin/bash' });
const password = z.string().min(8, 'At least 8 characters').max(256).regex(/^[^\n\r]*$/, 'One line').meta({ example: 'correct horse battery staple' });
const groups = z.array(name).max(64);

export const createUserSchema = z.object({ name, fullName: fullName.optional(), shell: shell.optional(), password: password.optional(), groups: groups.optional(), sudo: z.boolean().optional(), mustChange: z.boolean().optional(), system: z.boolean().optional() });
export const updateUserSchema = z.object({ name, fullName: fullName.optional(), shell: shell.optional(), groups: groups.optional(), sudo: z.boolean().optional() });
export const userPasswordSchema = z.object({ name, password, mustChange: z.boolean().optional() });
export const userLockSchema = z.object({ name, locked: z.boolean() });
export const deleteUserSchema = z.object({ name, removeHome: z.boolean().optional(), force: z.boolean().optional() });
export const createGroupSchema = z.object({ name, gid: z.number().int().min(1).max(59_999).nullable().optional(), system: z.boolean().optional(), members: groups.optional() });
export const groupNameSchema = z.object({ name });
export const groupMemberSchema = z.object({ group: name, user: name });
export const sudoSettingsSchema = z.object({ requirePassword: z.boolean().optional(), timeoutMinutes: z.number().int().min(0).max(1440).optional(), logFile: z.union([z.literal(''), z.null(), z.string().regex(/^\/var\/log\/[A-Za-z0-9_.-]{1,64}$/, 'A file in /var/log').meta({ example: '/var/log/sudo.log' })]).optional() });
export const loginPolicySchema = z.object({
  minLength: z.number().int().min(6).max(64).optional(),
  complexity: z.boolean().optional(),
  maxDays: z.number().int().min(0).max(3650).nullable().optional(),
  lockoutAttempts: z.number().int().min(1).max(100).nullable().optional(),
  lockoutMinutes: z.number().int().min(1).max(10_080).optional(),
  allowEmpty: z.boolean().optional(),
  showLastLogin: z.boolean().optional(),
});
