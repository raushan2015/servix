// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd as run, hostCmdOk as runOk } from '../host-cmd.js';

/**
 * Host commands for the SMB module. SMB_TARGET_PID (development only) aims
 * them at a throwaway Samba container instead of the host.
 */
const target = () => process.env.SMB_TARGET_PID || undefined;
export const hostCmd = (args: string[], timeout?: number, input?: string) => run(args, timeout, input, target());
export const hostCmdOk = (args: string[], timeout?: number, input?: string) => runOk(args, timeout, input, target());
