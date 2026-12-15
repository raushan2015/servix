// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmdOk } from '../../host-cmd.js';
import { hostHasSystemd, hostWhich } from '../../host-fs.js';
import { isUnraid } from '../unraid.js';

/** Power off a few seconds from now, so this request can answer. Unraid's powerdown stops the array cleanly first. */
export async function shutdown(): Promise<{ ok: true; inSeconds: number }> {
  const cmd = (await isUnraid()) && (await hostWhich('powerdown')) ? 'powerdown' : (await hostHasSystemd()) ? 'systemctl poweroff' : 'poweroff';
  await hostCmdOk(['sh', '-c', `(sleep 3; ${cmd}) >/dev/null 2>&1 </dev/null &`]);
  return { ok: true, inSeconds: 3 };
}
