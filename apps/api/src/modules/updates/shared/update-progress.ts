// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, UpdateInstall } from '@servix/types';

/** Where each step of the installer stands on the way, in the order it says them (an installer before Servix says TECHSHAN). */
const STEPS: [RegExp, number][] = [
  [/^A new version is available/, 3],
  [/^Downloading (?:Servix|TECHSHAN)/, 5],
  [/^(?:Downloading|Updating|Copying) the source/, 20],
  [/^Unpacking/, 58],
  [/^Moving Servix to its new name/, 62],
  [/^Installing (?:Servix|TECHSHAN) on/, 64],
  [/^Refreshing package lists/, 66],
  [/^Installing system packages/, 68],
  [/^Installing (?:PostgreSQL|Redis)/, 69],
  [/^(?:Checking for a newer|Installing) Node\.js/, 70],
  [/^Creating the service user/, 73],
  [/^Keeping a copy of the database/, 81],
  [/^(Keeping|Writing) /, 74],
  [/^Preparing the database/, 78],
  [/^Moving the database/, 80],
  [/^Installing (?:pnpm|dependencies)/, 80],
  [/^Building /, 82],
  [/^Updating the database/, 84],
  [/^Registering the services/, 90],
  [/^Starting (?:Servix|TECHSHAN)/, 94],
];
/** The release download (5→56%) and, when a newer Node.js is fetched, its download (70→73%). */
const DOWNLOAD: [number, number] = [5, 56];
const NODE_DOWNLOAD: [number, number] = [70, 73];

/** What the installer wrote, as lines: no colours, and of a bar drawn over and over only its last state. */
export function installerLines(log: string): string[] {
  return log
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n')
    .map((line) => line.split('\r').filter((part) => part.trim()).pop() ?? '')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim());
}

/** How far `servix update` got, read from what it wrote. */
export function updateProgress(task: HostTask | null): UpdateInstall {
  if (!task) return { state: 'idle', percent: 0, step: '', log: '', startedAt: null, finishedAt: null };
  const lines = installerLines(task.log);
  let percent = 1;
  let step = 'Starting the update';
  for (const line of lines) {
    const said = /^(?:.+?\s+)?==>\s*(?:\[\s*\d+%\]\s*)?(.+)$/.exec(line.trim())?.[1];
    if (said) {
      const at = STEPS.find(([is]) => is.test(said))?.[1];
      if (at) percent = Math.max(percent, at);
      step = said;
      continue;
    }
    // curl's bar: "#####   42.5%".
    const bar = /^#*\s*(\d{1,3}(?:\.\d)?)%$/.exec(line.trim());
    if (bar) {
      const ratio = Math.min(100, Number(bar[1])) / 100;
      if (percent >= DOWNLOAD[0] && percent < 58) percent = Math.max(percent, Math.round(DOWNLOAD[0] + (DOWNLOAD[1] - DOWNLOAD[0]) * ratio));
      else if (percent >= NODE_DOWNLOAD[0] && percent < 74) percent = Math.max(percent, Math.round(NODE_DOWNLOAD[0] + (NODE_DOWNLOAD[1] - NODE_DOWNLOAD[0]) * ratio));
    }
  }
  const base = { log: lines.slice(-40).join('\n'), startedAt: task.startedAt, finishedAt: task.finishedAt };
  if (task.state === 'done') return { state: 'done', percent: 100, step: (lines.findLast((l) => /is running\.|newest version/.test(l)) ?? 'Done').replace(/^(?:✅\s*)?/, '').trim(), ...base };
  if (task.state === 'failed') return { state: 'failed', percent, step: (lines.at(-1) ?? 'The update stopped').replace(/^(?:❌\s*)?Error:\s*/, '').trim(), ...base };
  return { state: 'running', percent: Math.min(percent, 99), step, ...base };
}
