// Author: RAUSHAN KUMAR CHAUDHARY
import type { BootEntry, BootloaderConfig } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostBackupOnce, hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { bad } from '../../http.js';
import { BACKUP_SUFFIX, checkParams, type BootloaderDriver } from './driver.js';
import { parseBlsEntry } from './grub-menu.js';

/** Where the ESP / XBOOTLDR keeps loader.conf. */
const ROOTS = ['/boot', '/efi', '/boot/efi'];

export async function loaderRoot(): Promise<string | null> {
  for (const r of ROOTS) if (await hostStat(`${r}/loader/loader.conf`)) return r;
  return null;
}

async function entries(root: string): Promise<(BootEntry & { file: string })[]> {
  const dir = `${root}/loader/entries`;
  const r = await hostCmd(['sh', '-c', 'for f in "$1"/*.conf; do [ -f "$f" ] && { echo "@@ $(basename "$f" .conf)"; cat "$f"; }; done', 'sh', dir]);
  return r.out
    .split(/^@@ /m)
    .slice(1)
    .map((chunk) => {
      const nl = chunk.indexOf('\n');
      const id = chunk.slice(0, nl).trim();
      const e = parseBlsEntry(id, chunk.slice(nl + 1));
      return { id: `${id}.conf`, title: e.title, kernel: e.kernel, options: e.options, file: `${dir}/${id}.conf` };
    })
    .sort((a, b) => (b.kernel ?? '').localeCompare(a.kernel ?? '', undefined, { numeric: true }));
}

const setKey = (text: string, key: string, value: string) => {
  const re = new RegExp(`^\\s*${key}\\s+.*$`, 'm');
  return re.test(text) ? text.replace(re, `${key} ${value}`) : `${text.replace(/\n*$/, '\n')}${key} ${value}\n`;
};

/** What finds and unlocks the root file system; each entry keeps its own unless the new parameters name it. */
const ROOT_KEY = /^(root|rootflags|rootfstype|ro|rw|resume|cryptdevice|zfs|rd\.(luks|lvm|md)\.[^=]+)(=|$)/;

/**
 * New `options` for one entry. Pure (tested). The same text is saved to several entries (every kernel, or a
 * kernel and its fallback): without this, typing "quiet" would drop root= and leave the server unbootable.
 */
export function keepRoot(current: string, params: string): string {
  const next = params.split(/\s+/).filter(Boolean);
  const named = new Set(next.map((a) => a.split('=')[0]));
  // ro and rw are one choice.
  if (named.has('ro') || named.has('rw')) ['ro', 'rw'].forEach((k) => named.add(k));
  const kept = current.split(/\s+/).filter((a) => a && ROOT_KEY.test(a) && !named.has(a.split('=')[0]));
  return [...kept, ...next].join(' ');
}

async function root(): Promise<string> {
  const r = await loaderRoot();
  if (!r) throw bad('NOT_FOUND', 'loader.conf not found');
  return r;
}

export const systemdBoot: BootloaderDriver = {
  kind: 'systemd-boot',

  async config(): Promise<BootloaderConfig> {
    const r = await root();
    const path = `${r}/loader/loader.conf`;
    const content = (await hostRead(path)) ?? '';
    const list = await entries(r);
    // bootctl knows the effective default (EFI variable first, then loader.conf).
    const status = await hostCmd(['bootctl', 'list', '--no-pager']);
    const def = /^\s*title:.*\(default\)[\s\S]*?^\s*id:\s*(\S+)/m.exec(status.out)?.[1] ?? /^\s*default\s+(\S+)/m.exec(content)?.[1] ?? null;
    const match = def ? list.find((e) => e.id === def || e.id === `${def}.conf` || (def.includes('*') && new RegExp(`^${def.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(e.id))) : list[0];
    const timeout = /^\s*timeout\s+(\d+)/m.exec(content)?.[1];
    return {
      bootloader: 'systemd-boot',
      configPath: path,
      content,
      editable: true,
      entries: list.map(({ id, title, kernel, options }) => ({ id, title, kernel, options })),
      defaultId: match?.id ?? null,
      timeout: timeout ? Number(timeout) : null,
      cmdline: match?.options ?? '',
      updateCommand: null,
      perKernelParams: true,
      recoveryEntryId: null,
      hasBackup: !!(await hostStat(path + BACKUP_SUFFIX)),
    };
  },

  async save({ defaultId, timeout }) {
    const r = await root();
    const path = `${r}/loader/loader.conf`;
    let text = (await hostRead(path)) ?? '';
    if (defaultId != null) {
      if (!(await entries(r)).some((e) => e.id === defaultId)) throw bad('NOT_FOUND', 'Boot entry not found');
      text = setKey(text, 'default', defaultId);
      // An EFI variable set by `bootctl set-default` would override loader.conf; clear it.
      await hostCmd(['bootctl', 'set-default', '']);
    }
    if (timeout != null) text = setKey(text, 'timeout', String(timeout));
    await hostBackupOnce(path, path + BACKUP_SUFFIX);
    await hostWrite(path, text);
  },

  async writeContent(text) {
    const path = `${await root()}/loader/loader.conf`;
    await hostBackupOnce(path, path + BACKUP_SUFFIX);
    await hostWrite(path, text.endsWith('\n') ? text : `${text}\n`);
  },

  async reset() {
    const path = `${await root()}/loader/loader.conf`;
    const orig = await hostRead(path + BACKUP_SUFFIX);
    if (orig == null) throw bad('NO_BACKUP', 'Servix has not changed this file, so there is nothing to reset');
    await hostWrite(path, orig);
  },

  async update() {
    return 'systemd-boot reads its entries directly — nothing to regenerate.';
  },

  async setParams(params, kernel) {
    const p = checkParams(params);
    const list = (await entries(await root())).filter((e) => !kernel || e.kernel === kernel);
    if (!list.length) throw bad('NOT_FOUND', 'No boot entry for that kernel');
    for (const e of list) {
      const text = (await hostRead(e.file)) ?? '';
      await hostBackupOnce(e.file, e.file + BACKUP_SUFFIX);
      await hostWrite(e.file, setKey(text, 'options', keepRoot(e.options ?? '', p)));
    }
  },

  async bootOnce(entryId) {
    await hostCmdOk(['bootctl', 'set-oneshot', entryId]);
  },
};
