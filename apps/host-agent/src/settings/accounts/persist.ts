// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { isUnraid } from '../unraid.js';

/**
 * Unraid rebuilds /etc from the flash drive at every boot and restores
 * accounts from /boot/config/{passwd,shadow,group}: copy them back after a
 * change (only the files Unraid keeps there).
 */
export async function persistAccounts(): Promise<void> {
  if (!(await isUnraid())) return;
  await hostCmd(['sh', '-c', 'for f in passwd shadow group; do [ -f "/boot/config/$f" ] && cp -p "/etc/$f" "/boot/config/$f"; done; true']);
}
