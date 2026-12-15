// Author: RAUSHAN KUMAR CHAUDHARY
import { hostRead, hostWrite } from '../../host-fs.js';

/**
 * Unraid keeps network settings in /boot/config/network.cfg (the flash drive;
 * / is rebuilt at every boot): KEY="value" and KEY[i]="value" lines with CRLF
 * endings, applied by /etc/rc.d/rc.inet1.
 */
export const NETWORK_CFG = '/boot/config/network.cfg';

const esc = (k: string) => k.replace(/[[\]]/g, '\\$&');
const LINE = /^\s*([A-Za-z_][A-Za-z0-9_]*(?:\[[0-9,:]+\])?)=(.*)$/;

export function cfgVars(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = LINE.exec(line);
    if (m) out[m[1]!] = m[2]!.trim().replace(/^"(.*)"$/, '$1');
  }
  return out;
}

export function setCfgVar(text: string, key: string, value: string): string {
  const lines = text.split(/\r?\n/);
  const re = new RegExp(`^\\s*${esc(key)}=`);
  const i = lines.findIndex((l) => re.test(l));
  const rendered = `${key}="${value.replace(/"/g, '')}"`;
  if (i >= 0) lines[i] = rendered;
  else {
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    lines.push(rendered, '');
  }
  return lines.join('\r\n');
}

export function removeCfgVar(text: string, key: string): string {
  const re = new RegExp(`^\\s*${esc(key)}=`);
  return text
    .split(/\r?\n/)
    .filter((l) => !re.test(l))
    .join('\r\n');
}

export const readNetworkCfg = async () => (await hostRead(NETWORK_CFG)) ?? '';
export const writeNetworkCfg = (text: string) => hostWrite(NETWORK_CFG, text, '600');

/**
 * Index of the interface in network.cfg: IFNAME[i] is the interface that holds
 * the address (br0 when bridging is on, else eth0); BRNICS[i] / BONDNICS[i]
 * list its members.
 */
export function cfgIndex(vars: Record<string, string>, name: string): number | null {
  for (const [k, v] of Object.entries(vars)) {
    const m = /^(IFNAME|BRNAME|BONDNAME)\[(\d+)\]$/.exec(k);
    if (m && v === name) return Number(m[2]);
  }
  // Old single-interface files: no IFNAME, settings apply to eth0 / br0 / bond0.
  if (!Object.keys(vars).some((k) => k.startsWith('IFNAME[')) && /^(eth0|br0|bond0)$/.test(name)) return 0;
  return null;
}
