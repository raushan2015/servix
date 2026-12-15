// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** My Server › Settings › Services (validated in the API, re-checked by the host agent). */
const service = z.string().regex(/^[A-Za-z0-9@_.:-]{1,128}$/, 'Invalid service name').meta({ example: 'nginx.service' });
const oneLine = (max: number) => z.string().trim().max(max).refine((v) => !/[\r\n]/.test(v), 'One line');

export const serviceNameQuery = z.object({ name: service });
export const serviceLogsQuery = z.object({ name: service, lines: z.coerce.number().int().min(10).max(2000).optional() });
export const serviceActionSchema = z.object({ name: service, action: z.enum(['start', 'stop', 'restart', 'reload']) });
export const serviceStartupSchema = z.object({ name: service, mode: z.enum(['enabled', 'disabled', 'masked']) });
export const serviceCommandSchema = z.object({ name: service, command: z.string().trim().min(1).max(200) });
export const serviceOverrideSchema = z.object({ name: service, text: z.string().max(64_000) });
export const customServiceSchema = z.object({
  name: z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,62}$/, 'Lower-case letters, digits, "-", "_" and "."').meta({ example: 'myapp' }),
  description: oneLine(200),
  execStart: oneLine(1000).refine((v) => v.startsWith('/'), 'Start with an absolute path, e.g. /usr/bin/node /srv/app/index.js'),
  workingDirectory: z.union([z.literal(''), oneLine(300).refine((v) => v.startsWith('/'), 'An absolute path')]).optional(),
  user: z.union([z.literal(''), z.string().regex(/^[a-z_][a-z0-9_-]{0,31}$/, 'Invalid user name').meta({ example: 'www-data' })]).optional(),
  environment: z.array(oneLine(500).regex(/^[A-Za-z_][A-Za-z0-9_]*=/, 'KEY=value').meta({ example: 'NODE_ENV=production' })).max(50).optional(),
  restart: z.enum(['always', 'on-failure', 'no']),
  after: z.union([z.literal(''), z.string().regex(/^[A-Za-z0-9@_.:\- ]{1,200}$/, 'Unit names separated by spaces').meta({ example: 'network-online.target' })]).optional(),
  enable: z.boolean(),
  start: z.boolean(),
});
