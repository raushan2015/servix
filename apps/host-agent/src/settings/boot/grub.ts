// Author: RAUSHAN KUMAR CHAUDHARY
import type { BootloaderConfig } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostBackupOnce, hostRead, hostStat, hostWhich, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { BACKUP_SUFFIX, checkParams, type BootloaderDriver } from './driver.js';
import { grubVars, setGrubVar } from './grub-env.js';
import { parseBlsEntry, parseGrubMenu, resolveGrubDefault, type GrubMenuEntry } from './grub-menu.js';

const DEFAULTS = '/etc/default/grub';
const CFG_CANDIDATES = ['/boot/grub2/grub.cfg', '/boot/grub/grub.cfg'];
const BLS_DIR = '/boot/loader/entries';

async function grubCfgPath(): Promise<string | null> {
  for (const p of CFG_CANDIDATES) if (await hostStat(p)) return p;
  return null;
}

/** grub-* on Debian/Arch, grub2-* on Fedora/RHEL/SUSE. */
async function tool(name: string): Promise<string | null> {
  return hostWhich(`grub-${name}`, `grub2-${name}`);
}

async function blsEntries(): Promise<GrubMenuEntry[]> {
  const r = await hostCmd(['sh', '-c', `for f in ${BLS_DIR}/*.conf; do [ -f "$f" ] && { echo "@@ $(basename "$f" .conf)"; cat "$f"; }; done`]);
  const out: GrubMenuEntry[] = [];
  for (const chunk of r.out.split(/^@@ /m).slice(1)) {
    const nl = chunk.indexOf('\n');
    const e = parseBlsEntry(chunk.slice(0, nl).trim(), chunk.slice(nl + 1));
    out.push({ id: e.id, title: e.title, kernel: e.kernel, options: e.options, titles: e.title, indexes: String(out.length) });
  }
  // Newest kernel first, like the menu.
  return out.sort((a, b) => (b.kernel ?? '').localeCompare(a.kernel ?? '', undefined, { numeric: true }));
}

async function savedEntry(): Promise<string | null> {
  const editenv = await tool('editenv');
  if (!editenv) return null;
  const r = await hostCmd([editenv, 'list']);
  return /^saved_entry=(.*)$/m.exec(r.out)?.[1]?.trim() ?? null;
}

async function menu(): Promise<{ entries: GrubMenuEntry[]; bls: boolean; cfgPath: string | null }> {
  const cfgPath = await grubCfgPath();
  const cfg = (cfgPath && (await hostRead(cfgPath))) || '';
  if (/^\s*blscfg\b/m.test(cfg)) return { entries: await blsEntries(), bls: true, cfgPath };
  return { entries: parseGrubMenu(cfg), bls: false, cfgPath };
}

async function updateCommand(cfgPath: string | null): Promise<string[] | null> {
  if (await hostWhich('update-grub')) return ['update-grub'];
  const mk = await tool('mkconfig');
  return mk && cfgPath ? [mk, '-o', cfgPath] : null;
}

async function regenerate(): Promise<string> {
  const cmd = await updateCommand(await grubCfgPath());
  if (!cmd) throw new AgentError(422, 'GRUB_NO_MKCONFIG', 'update-grub / grub-mkconfig was not found on this server');
  const r = await hostCmd(cmd, 5 * 60_000);
  if (r.code !== 0) throw new AgentError(422, 'GRUB_UPDATE_FAILED', `${cmd[0]} failed: ${(r.err || r.out).trim().split('\n').slice(-3).join(' ')}`);
  return `${r.err}${r.out}`.trim();
}

/**
 * Files in /etc/default/grub.d are read after /etc/default/grub and can replace
 * what it sets — cloud images ship one that sets the kernel parameters, so a
 * value saved in the main file alone never reached the boot menu. A setting
 * that such a file replaces is written to Servix's own file, which sorts last.
 */
const DROPIN = '/etc/default/grub.d/zz-servix.cfg';
const DROPIN_HEAD = '# Managed by Servix (My Server › Settings › Boot & Kernel): settings another file in this folder would replace.';
type Var = 'GRUB_DEFAULT' | 'GRUB_TIMEOUT' | 'GRUB_CMDLINE_LINUX_DEFAULT';
const VARS: Var[] = ['GRUB_DEFAULT', 'GRUB_TIMEOUT', 'GRUB_CMDLINE_LINUX_DEFAULT'];

/** The values grub-mkconfig ends up with from the main file and the other drop-ins (ours left out). */
async function othersSay(): Promise<Record<Var, string>> {
  const script = `. ${DEFAULTS} 2>/dev/null; for f in /etc/default/grub.d/*.cfg; do [ "$f" = ${DROPIN} ] || { [ -r "$f" ] && . "$f"; }; done; printf '%s\n%s\n%s\n' "$GRUB_DEFAULT" "$GRUB_TIMEOUT" "$GRUB_CMDLINE_LINUX_DEFAULT"`;
  const [d = '', t = '', c = ''] = (await hostCmd(['sh', '-c', script], 10_000)).out.split('\n');
  return { GRUB_DEFAULT: d, GRUB_TIMEOUT: t, GRUB_CMDLINE_LINUX_DEFAULT: c };
}

/** A drop-in that appends to the value (kdump adds crashkernel=…) keeps it; one that sets something else replaces it. */
const replaced = (wanted: string, effective: string) => effective !== wanted && !effective.startsWith(`${wanted} `);

/** Write /etc/default/grub (shell-syntax checked, backed up once) and regenerate; roll back if that fails. */
async function writeDefaults(next: string, wanted: Partial<Record<Var, string>> = {}, dropOurs = false): Promise<void> {
  const check = await hostCmd(['sh', '-n'], 10_000, next);
  if (check.code !== 0) throw bad('GRUB_SYNTAX', `The file has a syntax error: ${check.err.trim().split('\n')[0] ?? ''}`);
  const before = (await hostRead(DEFAULTS)) ?? '';
  const dropBefore = await hostRead(DROPIN);
  await hostBackupOnce(DEFAULTS, DEFAULTS + BACKUP_SUFFIX);
  await hostWrite(DEFAULTS, next);
  const putBack = async () => {
    await hostWrite(DEFAULTS, before);
    if (dropBefore == null) await hostCmd(['rm', '-f', DROPIN]);
    else await hostWrite(DROPIN, dropBefore);
  };
  try {
    const others = await othersSay();
    let ours = dropOurs ? {} : grubVars(dropBefore ?? '');
    for (const v of VARS) {
      if (wanted[v] == null) continue;
      if (replaced(wanted[v], others[v])) ours = { ...ours, [v]: wanted[v] };
      else delete ours[v];
    }
    const keep = VARS.filter((v) => ours[v] != null);
    if (!keep.length) await hostCmd(['rm', '-f', DROPIN]);
    else await hostWrite(DROPIN, keep.reduce((text, v) => setGrubVar(text, v, ours[v]!), `${DROPIN_HEAD}\n`));
    await regenerate();
  } catch (e) {
    await putBack();
    throw e;
  }
}

export const grub: BootloaderDriver = {
  kind: 'grub',

  async config(): Promise<BootloaderConfig> {
    const content = (await hostRead(DEFAULTS)) ?? '';
    // What the boot menu is built from: the file, unless a drop-in replaces the value (ours, or one that came with the system).
    const file = grubVars(content);
    const others = await othersSay();
    const ours = grubVars((await hostRead(DROPIN)) ?? '');
    const pick = (v: Var) => ours[v] ?? (file[v] != null && !replaced(file[v], others[v]) ? file[v] : others[v] || file[v]);
    const vars = { GRUB_DEFAULT: pick('GRUB_DEFAULT'), GRUB_TIMEOUT: pick('GRUB_TIMEOUT'), GRUB_CMDLINE_LINUX_DEFAULT: pick('GRUB_CMDLINE_LINUX_DEFAULT') };
    const { entries, bls, cfgPath } = await menu();
    let def = vars.GRUB_DEFAULT ?? '0';
    if (def === 'saved') def = (await savedEntry()) ?? '0';
    const running = (await hostCmd(['uname', '-r'])).out.trim();
    const recovery = entries.find((e) => /recovery|rescue/i.test(e.title) && (e.kernel === running || !e.kernel)) ?? entries.find((e) => /recovery|rescue/i.test(e.title));
    const upd = await updateCommand(cfgPath);
    const defEntry = resolveGrubDefault(entries, def) ?? (bls ? entries.find((e) => e.id === def || (e.kernel && def.includes(e.kernel))) : undefined);
    return {
      bootloader: 'grub',
      configPath: DEFAULTS,
      content,
      editable: content !== '',
      entries: entries.map(({ id, title, kernel, options }) => ({ id, title, kernel, options })),
      defaultId: defEntry?.id ?? null,
      timeout: vars.GRUB_TIMEOUT != null && /^-?\d+$/.test(vars.GRUB_TIMEOUT) ? Number(vars.GRUB_TIMEOUT) : null,
      // Fedora/RHEL keep the parameters in each entry (grubby); show the default entry's, without the root device.
      cmdline: bls ? (defEntry ?? entries[0])?.options?.split(/\s+/).filter((a) => a && !/^(root|ro|rw)(=|$)/.test(a)).join(' ') ?? '' : (vars.GRUB_CMDLINE_LINUX_DEFAULT ?? ''),
      updateCommand: upd ? upd.join(' ') : null,
      perKernelParams: bls,
      recoveryEntryId: recovery?.id ?? null,
      hasBackup: !!(await hostStat(DEFAULTS + BACKUP_SUFFIX)),
    };
  },

  async save({ defaultId, timeout }) {
    const { entries, bls } = await menu();
    let text = (await hostRead(DEFAULTS)) ?? '';
    const wanted: Partial<Record<Var, string>> = {};
    if (defaultId != null) {
      const e = entries.find((x) => x.id === defaultId);
      if (!e) throw bad('NOT_FOUND', 'Boot entry not found');
      if (bls) {
        // Fedora/RHEL: the default lives in grubenv; grubby knows the kernel's path.
        const grubby = await hostWhich('grubby');
        if (grubby && e.kernel) await hostCmdOk([grubby, `--set-default=/boot/vmlinuz-${e.kernel}`]);
        else {
          const set = await tool('set-default');
          if (!set) throw new AgentError(422, 'GRUB_NO_TOOL', 'grub2-set-default was not found');
          await hostCmdOk([set, e.id]);
        }
      } else {
        text = setGrubVar(text, 'GRUB_DEFAULT', e.id);
        wanted.GRUB_DEFAULT = e.id;
      }
    }
    if (timeout != null) {
      text = setGrubVar(text, 'GRUB_TIMEOUT', String(timeout));
      wanted.GRUB_TIMEOUT = String(timeout);
    }
    if (Object.keys(wanted).length) await writeDefaults(text, wanted);
  },

  async writeContent(text) {
    if (!text.trim()) throw bad('EMPTY', 'The file may not be empty');
    await writeDefaults(text.endsWith('\n') ? text : `${text}\n`);
  },

  async reset() {
    const orig = await hostRead(DEFAULTS + BACKUP_SUFFIX);
    if (orig == null) throw bad('NO_BACKUP', 'Servix has not changed this file, so there is nothing to reset');
    await writeDefaults(orig, {}, true);
  },

  update: regenerate,

  async setParams(params, kernel) {
    const p = checkParams(params);
    const { bls } = await menu();
    if (bls) {
      const grubby = await hostWhich('grubby');
      if (!grubby) throw new AgentError(422, 'GRUB_NO_TOOL', 'grubby was not found');
      const target = kernel ? `/boot/vmlinuz-${kernel}` : 'ALL';
      // Replace, not append: drop the current arguments (except root/ro), then add the new ones.
      const info = await hostCmdOk([grubby, `--info=${target}`]);
      const current = [...new Set([...info.matchAll(/^args="(.*)"$/gm)].flatMap((m) => m[1]!.split(/\s+/)))].filter((a) => a && !/^(root|ro|rw)(=|$)/.test(a));
      if (current.length) await hostCmdOk([grubby, `--update-kernel=${target}`, `--remove-args=${current.join(' ')}`]);
      if (p) await hostCmdOk([grubby, `--update-kernel=${target}`, `--args=${p}`]);
      return;
    }
    if (kernel) throw bad('PER_KERNEL_UNSUPPORTED', 'With this GRUB setup, parameters apply to all kernels');
    await writeDefaults(setGrubVar((await hostRead(DEFAULTS)) ?? '', 'GRUB_CMDLINE_LINUX_DEFAULT', p), { GRUB_CMDLINE_LINUX_DEFAULT: p });
  },

  async bootOnce(entryId) {
    const reboot = await tool('reboot');
    if (!reboot) throw new AgentError(422, 'GRUB_NO_TOOL', 'grub-reboot was not found');
    await hostCmdOk([reboot, entryId]);
  },
};
