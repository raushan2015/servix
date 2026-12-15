// Author: RAUSHAN KUMAR CHAUDHARY
import type { BootOrder, BootOrderEntry } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostWhich } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { bootMode } from './firmware.js';

const NUM = /^[0-9A-Fa-f]{4}$/;

function typeOf(path: string): string {
  if (/MAC\(|IPv4\(|IPv6\(|PXE|Uri\(/i.test(path)) return 'Network';
  if (/USB\(|UsbClass|UsbWwid/i.test(path)) return 'USB';
  if (/CDROM\(/i.test(path)) return 'CD/DVD';
  if (/BBS\(/i.test(path)) return 'Legacy';
  return 'UEFI';
}

/** `efibootmgr -v` → BootCurrent, BootNext, BootOrder and every Boot#### entry. */
export function parseEfibootmgr(out: string): Omit<BootOrder, 'supported' | 'reason'> {
  const current = /^BootCurrent:\s*([0-9A-F]{4})/im.exec(out)?.[1] ?? null;
  const next = /^BootNext:\s*([0-9A-F]{4})/im.exec(out)?.[1] ?? null;
  const order = (/^BootOrder:\s*(.*)$/im.exec(out)?.[1] ?? '').split(',').map((s) => s.trim()).filter((s) => NUM.test(s));
  const entries: BootOrderEntry[] = [];
  for (const m of out.matchAll(/^Boot([0-9A-F]{4})(\*?)\s+(.*)$/gim)) {
    const [label, ...path] = m[3]!.split('\t');
    entries.push({ num: m[1]!.toUpperCase(), active: m[2] === '*', label: (label ?? '').trim(), type: typeOf(path.join(' ') || m[3]!) });
  }
  const pos = (n: string) => (order.includes(n) ? order.indexOf(n) : 1000);
  entries.sort((a, b) => pos(a.num) - pos(b.num));
  return { order, entries, current, next };
}

export async function bootOrder(): Promise<BootOrder> {
  const empty = { order: [], entries: [], current: null, next: null };
  if ((await bootMode()) !== 'uefi') return { supported: false, reason: 'This server boots in legacy BIOS mode — the boot order is set in the firmware setup.', ...empty };
  if (!(await hostWhich('efibootmgr'))) return { supported: false, reason: 'efibootmgr is not installed on this server.', ...empty };
  const r = await hostCmd(['efibootmgr', '-v']);
  if (r.code !== 0) return { supported: false, reason: (r.err || r.out).trim() || 'efibootmgr failed', ...empty };
  return { supported: true, reason: null, ...parseEfibootmgr(r.out) };
}

async function requireEfi() {
  const o = await bootOrder();
  if (!o.supported) throw new AgentError(422, 'EFI_UNAVAILABLE', o.reason ?? 'UEFI boot entries are not available');
  return o;
}

export async function setBootOrder(order: unknown): Promise<BootOrder> {
  const cur = await requireEfi();
  if (!Array.isArray(order) || !order.every((n) => typeof n === 'string' && NUM.test(n))) throw bad('INVALID_INPUT', 'order: list of 4-digit entry numbers');
  const known = new Set(cur.entries.map((e) => e.num));
  const nums = (order as string[]).map((n) => n.toUpperCase());
  if (nums.some((n) => !known.has(n)) || new Set(nums).size !== nums.length) throw bad('INVALID_INPUT', 'Unknown or repeated boot entry');
  await hostCmdOk(['efibootmgr', '-o', nums.join(',')]);
  return bootOrder();
}

/** enable | disable | next (boot it once) | clear-next. */
export async function bootEntryAction(num: unknown, action: unknown): Promise<BootOrder> {
  const cur = await requireEfi();
  if (action === 'clear-next') {
    await hostCmdOk(['efibootmgr', '-N']);
    return bootOrder();
  }
  if (typeof num !== 'string' || !cur.entries.some((e) => e.num === num.toUpperCase())) throw bad('NOT_FOUND', 'Boot entry not found');
  const flag = action === 'enable' ? '-a' : action === 'disable' ? '-A' : action === 'next' ? '-n' : null;
  if (!flag) throw bad('INVALID_INPUT', 'enable, disable, next or clear-next');
  if (action === 'disable' && num.toUpperCase() === cur.current) throw bad('IN_USE', 'This is the entry the server booted from; disabling it could leave the server unbootable');
  await hostCmdOk(flag === '-n' ? ['efibootmgr', '-n', num] : ['efibootmgr', '-b', num, flag]);
  return bootOrder();
}
