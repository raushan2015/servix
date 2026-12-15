// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd, hostCmdOk, type CmdResult } from '../../host-cmd.js';
import { hostHasSystemd, hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { hostTimeZone } from '../../host-time.js';
import { processRunning } from '../service-ctl.js';

/**
 * Abstraction over host filesystem and command operations so the automation
 * store, runner, preflight, and migration modules are testable without mocking
 * module globals or touching `/var/lib/servix` on the developer host.
 */
export interface AutomationHostOps {
  baseDir: string;
  legacyDir: string;
  cmd(args: string[], timeoutMs?: number, input?: string): Promise<CmdResult>;
  cmdOk(args: string[], timeoutMs?: number, input?: string): Promise<string>;
  read(path: string): Promise<string | null>;
  write(path: string, content: string, mode?: string): Promise<void>;
  stat(path: string): Promise<{ mtime: Date; size: number; dir: boolean } | null>;
  hasSystemd(): Promise<boolean>;
  timeZone(): Promise<string>;
  processRunning(name: string): Promise<boolean>;
}

export const AUTOMATIONS_DIR = '/var/lib/servix/automations';
export const LEGACY_CRON_DIR = '/var/lib/servix/cron';

export const defaultHostOps: AutomationHostOps = {
  baseDir: AUTOMATIONS_DIR,
  legacyDir: LEGACY_CRON_DIR,
  cmd: (args, timeoutMs, input) => hostCmd(args, timeoutMs, input),
  cmdOk: (args, timeoutMs, input) => hostCmdOk(args, timeoutMs, input),
  read: (path) => hostRead(path),
  write: (path, content, mode) => hostWrite(path, content, mode),
  stat: (path) => hostStat(path),
  hasSystemd: () => hostHasSystemd(),
  timeZone: () => hostTimeZone(),
  processRunning: (name) => processRunning(name),
};
