// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { hostWhich } from '../../host-fs.js';

let cached: { at: number; value: boolean } | null = null;

/**
 * journald is usable: journalctl exists and the journal daemon runs (its
 * socket directory is there). Containers and minimal hosts often ship
 * journalctl without journald — they log to /var/log files instead.
 */
export async function journalAvailable(): Promise<boolean> {
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  const value = !!(await hostWhich('journalctl')) && (await hostCmd(['sh', '-c', 'test -S /run/systemd/journal/socket || test -d /run/systemd/journal'])).code === 0;
  cached = { at: Date.now(), value };
  return value;
}
