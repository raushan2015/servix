// Author: RAUSHAN KUMAR CHAUDHARY
import { hostRead, hostStat, hostWrite } from '../host-fs.js';
import { setShellVar, shellVars } from './shell-vars.js';

/**
 * Unraid rebuilds / from the flash drive at every boot; identity and time
 * settings persist only in /boot/config/ident.cfg.
 */
const IDENT = '/boot/config/ident.cfg';

export const isUnraid = async () => !!(await hostStat('/etc/unraid-version'));

export async function identValue(key: string): Promise<string | null> {
  const t = await hostRead(IDENT);
  return t == null ? null : (shellVars(t)[key] ?? null);
}

/** Change keys in ident.cfg when this is Unraid (no-op elsewhere). */
export async function setIdent(values: Record<string, string>): Promise<void> {
  if (!(await isUnraid())) return;
  let t = (await hostRead(IDENT)) ?? '';
  for (const [k, v] of Object.entries(values)) t = setShellVar(t, k, v, { quoteAlways: true });
  await hostWrite(IDENT, t.replace(/\n/g, '\r\n').replace(/\r\r\n/g, '\r\n'));
}
