// Author: RAUSHAN KUMAR CHAUDHARY
import type { DatabaseCopies, HostTask } from '@servix/types';
import { hostCmd } from '../host-cmd.js';
import { AgentError } from '../http.js';
import { latestTask, runningTask, startHostTask } from '../settings/tasks.js';

const TITLE = 'Copy of the Servix database';
/** Where `servix backup` and every update keep their copies (infrastructure/native/servix). */
const DIR = '/var/lib/servix/backups';
const DAY_MS = 24 * 60 * 60_000;

const installed = async () => (await hostCmd(['sh', '-c', 'command -v servix'], 10_000)).code === 0;

/** The whole copies of the panel's database on this server, newest first: made before every update, once a day, and when asked. */
export async function databaseCopies(): Promise<DatabaseCopies> {
  const available = await installed();
  const r = await hostCmd(['sh', '-c', `for f in ${DIR}/servix-*.dump; do [ -f "$f" ] && stat -c '%n\t%s\t%Y' "$f"; done 2>/dev/null; true`], 15_000);
  const copies = r.out
    .split('\n')
    .map((l) => l.split('\t'))
    .filter((c) => c.length === 3)
    .map(([path, size, at]) => ({ name: path!.split('/').pop()!, sizeBytes: Number(size), madeAt: new Date(Number(at) * 1000).toISOString() }))
    .sort((a, b) => b.madeAt.localeCompare(a.madeAt));
  // The last copy asked for did not come about: why, in the command's own last words.
  const last = await latestTask(TITLE);
  const failed = last?.state === 'failed' ? last.log.trim().split('\n').at(-1)?.slice(0, 300) || 'The copy could not be made.' : null;
  return { available, folder: DIR, copies, running: !!runningTask(TITLE), failed };
}

/** `servix backup` as a host task: the whole database, written where only root reads it. */
export async function startDatabaseCopy(): Promise<HostTask> {
  if (!(await installed())) throw new AgentError(422, 'NOT_INSTALLED', 'This copy of Servix was not installed with the installer: copy its database with pg_dump, the way it was set up.');
  return runningTask(TITLE) ?? startHostTask(TITLE, 'servix backup 2>&1', 30 * 60_000);
}

/** Once a day by itself: a copy when the newest one is older than a day. Looked at every hour, so a server that was off catches up. */
export function startDatabaseCopyScheduler() {
  const tick = async () => {
    const c = await databaseCopies();
    if (!c.available || c.running) return;
    if (c.copies[0] && Date.now() - Date.parse(c.copies[0].madeAt) < DAY_MS) return;
    await startDatabaseCopy();
  };
  setTimeout(() => void tick().catch(() => undefined), 5 * 60_000).unref();
  setInterval(() => void tick().catch(() => undefined), 60 * 60_000).unref();
}
