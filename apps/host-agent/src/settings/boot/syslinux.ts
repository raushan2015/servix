// Author: RAUSHAN KUMAR CHAUDHARY
import type { BootEntry, BootloaderConfig } from '@servix/types';
import { hostBackupOnce, hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { bad } from '../../http.js';
import { BACKUP_SUFFIX, checkParams, type BootloaderDriver } from './driver.js';

/** syslinux / extlinux — Unraid boots from /boot/syslinux/syslinux.cfg. */
const PATHS = ['/boot/syslinux/syslinux.cfg', '/boot/extlinux/extlinux.conf', '/boot/syslinux.cfg', '/boot/extlinux.conf'];

export async function syslinuxPath(): Promise<string | null> {
  for (const p of PATHS) if (await hostStat(p)) return p;
  return null;
}

interface Label extends BootEntry {
  start: number;
  appendLine: number | null;
  initrd: string[];
  menuDefault: boolean;
}

function parse(text: string): { labels: Label[]; defaultLabel: string | null; timeoutTenths: number | null } {
  const lines = text.split('\n');
  const labels: Label[] = [];
  let defaultLabel: string | null = null;
  let timeoutTenths: number | null = null;
  lines.forEach((raw, i) => {
    const line = raw.trim();
    const [kw = '', ...rest] = line.split(/\s+/);
    const arg = rest.join(' ');
    const cur = labels[labels.length - 1];
    switch (kw.toLowerCase()) {
      case 'default':
        defaultLabel = arg;
        break;
      case 'timeout':
        timeoutTenths = Number(arg) || 0;
        break;
      case 'label':
        labels.push({ id: arg, title: arg, kernel: null, options: null, start: i, appendLine: null, initrd: [], menuDefault: false });
        break;
      case 'menu':
        if (cur && /^label\s/i.test(arg)) cur.title = arg.replace(/^label\s+/i, '');
        if (cur && /^default$/i.test(arg)) cur.menuDefault = true;
        break;
      case 'kernel':
      case 'linux':
        if (cur) cur.kernel = arg.split('/').pop() ?? arg;
        break;
      case 'append':
        if (cur) {
          const tokens = arg.split(/\s+/).filter(Boolean);
          cur.appendLine = i;
          cur.initrd = tokens.filter((t) => /^initrd=/.test(t));
          cur.options = tokens.filter((t) => !/^initrd=/.test(t)).join(' ');
        }
        break;
    }
  });
  return { labels, defaultLabel, timeoutTenths };
}

async function load() {
  const path = await syslinuxPath();
  if (!path) throw bad('NOT_FOUND', 'syslinux configuration not found');
  const text = (await hostRead(path)) ?? '';
  return { path, text, ...parse(text) };
}

async function write(path: string, text: string) {
  await hostBackupOnce(path, path + BACKUP_SUFFIX);
  await hostWrite(path, text);
}

export const syslinux: BootloaderDriver = {
  kind: 'syslinux',

  async config(): Promise<BootloaderConfig> {
    const { path, text, labels, defaultLabel, timeoutTenths } = await load();
    const def = labels.find((l) => l.menuDefault) ?? labels.find((l) => l.id === defaultLabel) ?? labels[0];
    return {
      bootloader: 'syslinux',
      configPath: path,
      content: text,
      editable: true,
      entries: labels.map(({ id, title, kernel, options }) => ({ id, title, kernel, options })),
      defaultId: def?.id ?? null,
      timeout: timeoutTenths == null ? null : Math.round(timeoutTenths / 10),
      cmdline: def?.options ?? '',
      updateCommand: null,
      perKernelParams: false,
      recoveryEntryId: labels.find((l) => /safe|recovery|rescue/i.test(l.title))?.id ?? null,
      hasBackup: !!(await hostStat(path + BACKUP_SUFFIX)),
    };
  },

  async save({ defaultId, timeout }) {
    const { path, text, labels } = await load();
    const lines = text.split('\n');
    if (defaultId != null) {
      if (!labels.some((l) => l.id === defaultId)) throw bad('NOT_FOUND', 'Boot entry not found');
      // "menu default" marks the highlighted entry; move it, and point DEFAULT at the label too.
      for (let i = lines.length - 1; i >= 0; i--) if (/^\s*menu\s+default\s*$/i.test(lines[i]!)) lines.splice(i, 1);
      const { labels: fresh } = parse(lines.join('\n'));
      const target = fresh.find((l) => l.id === defaultId)!;
      lines.splice(target.start + 1, 0, '  menu default');
      const di = lines.findIndex((l) => /^\s*default\s+/i.test(l));
      if (di >= 0 && !/menu\.c32|vesamenu\.c32/i.test(lines[di]!)) lines[di] = `default ${defaultId}`;
    }
    if (timeout != null) {
      const ti = lines.findIndex((l) => /^\s*timeout\s+/i.test(l));
      if (ti >= 0) lines[ti] = `timeout ${timeout * 10}`;
      else lines.unshift(`timeout ${timeout * 10}`);
    }
    await write(path, lines.join('\n'));
  },

  async writeContent(text) {
    const path = await syslinuxPath();
    if (!path) throw bad('NOT_FOUND', 'syslinux configuration not found');
    await write(path, text.endsWith('\n') ? text : `${text}\n`);
  },

  async reset() {
    const path = await syslinuxPath();
    const orig = path ? await hostRead(path + BACKUP_SUFFIX) : null;
    if (!path || orig == null) throw bad('NO_BACKUP', 'Servix has not changed this file, so there is nothing to reset');
    await hostWrite(path, orig);
  },

  async update() {
    return 'syslinux reads its configuration directly — nothing to regenerate.';
  },

  async setParams(params, kernel) {
    if (kernel) throw bad('PER_KERNEL_UNSUPPORTED', 'syslinux parameters apply to the default entry');
    const p = checkParams(params);
    const { path, text, labels } = await load();
    const def = labels.find((l) => l.menuDefault) ?? labels[0];
    if (!def) throw bad('NOT_FOUND', 'No boot entry found');
    const lines = text.split('\n');
    const rendered = `  append ${[...def.initrd, p].filter(Boolean).join(' ')}`;
    if (def.appendLine != null) lines[def.appendLine] = rendered;
    else lines.splice(def.start + 1, 0, rendered);
    await write(path, lines.join('\n'));
  },

  async bootOnce() {
    throw bad('UNSUPPORTED', 'syslinux cannot boot an entry once; change the default instead');
  },
};
