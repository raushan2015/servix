// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogLevel } from '@servix/types';
import type { Routes } from '../../http.js';
import { clearLogs } from './clear.js';
import { journalAvailable } from './journal.js';
import { readLogs } from './read.js';
import { addCustomPath, findSource, forgetSources, listSources, removeCustomPath } from './sources.js';
import { logStats } from './stats.js';

const LEVELS: LogLevel[] = ['debug', 'info', 'warning', 'error', 'critical'];
const time = (v: string | null) => (v && Number.isFinite(Number(v)) ? Number(v) : null);

/** My Server › Settings › Logs. */
export function logRoutes(): Routes {
  return {
    'GET /v1/logs/sources': () => listSources(),
    'GET /v1/logs/stats': () => logStats(),
    'GET /v1/logs/entries': async ({ url }) => {
      const p = url.searchParams;
      const level = p.get('level') as LogLevel | null;
      return readLogs(
        await findSource(p.get('source')),
        {
          level: level && LEVELS.includes(level) ? level : null,
          q: (p.get('q') ?? '').slice(0, 200),
          since: time(p.get('since')),
          until: time(p.get('until')),
          limit: Math.min(5000, Math.max(10, Number(p.get('limit') ?? 500) || 500)),
        },
        await journalAvailable(),
      );
    },
    'POST /v1/logs/clear': async ({ body }) => clearLogs(await findSource(typeof body.source === 'string' ? body.source : null)),
    'POST /v1/logs/custom': async ({ body }) => {
      const s = await addCustomPath(body.path);
      forgetSources();
      return s;
    },
    'POST /v1/logs/custom/remove': async ({ body }) => {
      await removeCustomPath(body.path);
      forgetSources();
      return { ok: true };
    },
  };
}
