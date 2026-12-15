// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, SudoSettings } from '@servix/types';
import { hostRead } from '../../host-fs.js';
import { bad } from '../../http.js';
import { parseSudoers, sudoSettings, SUDOERS_DROPIN, writeSudoersDropin } from './sudoers.js';
import { installTool } from '../tools/actions.js';

const LOG = /^\/var\/log\/[A-Za-z0-9_.-]{1,64}$/;

/**
 * Password prompt, remembered-password time and log file for sudo, in
 * Servix's sudoers drop-in (checked with visudo before it is used).
 */
export async function setSudoSettings(b: Record<string, unknown>): Promise<SudoSettings> {
  const cur = await sudoSettings();
  if (!cur.installed) throw bad('SUDO_MISSING', 'sudo is not installed');
  const own = parseSudoers((await hostRead(SUDOERS_DROPIN)) ?? '');
  const timeout = b.timeoutMinutes === undefined ? (own.timeout ?? null) : Number(b.timeoutMinutes);
  if (timeout != null && (!Number.isInteger(timeout) || timeout < 0 || timeout > 1440)) throw bad('INVALID_INPUT', 'Session timeout: 0–1440 minutes');
  const logFile = b.logFile === undefined ? own.logFile : b.logFile === null || b.logFile === '' ? null : String(b.logFile);
  if (logFile && !LOG.test(logFile)) throw bad('INVALID_INPUT', 'Log file: a file in /var/log, e.g. /var/log/sudo.log');
  const requirePassword = typeof b.requirePassword === 'boolean' ? b.requirePassword : own.groups.length ? !own.nopasswdGroups.length : null;
  const lines: string[] = [];
  if (timeout != null) lines.push(`Defaults timestamp_timeout=${timeout}`);
  if (logFile) lines.push(`Defaults logfile="${logFile}"`);
  // The last matching rule wins: restate the sudo groups' rule with or without a password.
  if (requirePassword != null) for (const g of cur.groups) lines.push(`%${g} ALL=(ALL:ALL) ${requirePassword ? '' : 'NOPASSWD: '}ALL`);
  await writeSudoersDropin(lines);
  return sudoSettings();
}

export const installSudo = (): Promise<HostTask> => installTool('sudo');
