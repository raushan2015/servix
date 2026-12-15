// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';

/** shadow-utils (useradd, usermod, gpasswd…) or BusyBox (adduser, addgroup, deluser…). */
export async function accountTools(): Promise<'shadow' | 'busybox' | null> {
  const r = await hostCmd(['sh', '-c', 'command -v useradd >/dev/null && echo shadow || { command -v adduser >/dev/null && echo busybox; }']);
  const t = r.out.trim();
  return t === 'shadow' || t === 'busybox' ? t : null;
}

export const USER_NAME = /^[a-z_][a-z0-9_-]{0,31}$/;
export const GROUP_NAME = /^[a-z_][a-z0-9_-]{0,31}$/;
