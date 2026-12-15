// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostHasSystemd, hostRead, hostStat, hostWhich } from '../../host-fs.js';
import { AgentError, bad, str } from '../../http.js';
import { requireBootloader } from './bootloader.js';
import { kernelPackages } from './packages.js';

const MODULE = /^[A-Za-z0-9_-]{1,64}$/;
const PKG = /^[A-Za-z0-9][A-Za-z0-9._+:~-]{0,200}$/;

const tail = (s: string, n = 3) => s.trim().split('\n').filter(Boolean).slice(-n).join(' ');

// ── Kernel modules ──

export async function moduleAction(name: unknown, action: unknown): Promise<{ ok: true }> {
  const n = str(name, 'name', 64);
  if (!MODULE.test(n)) throw bad('INVALID_INPUT', 'Module names are letters, digits, _ and -');
  if (action !== 'load' && action !== 'unload') throw bad('INVALID_INPUT', 'load or unload');
  await hostCmdOk(action === 'load' ? ['modprobe', n] : ['modprobe', '-r', n], 60_000);
  return { ok: true };
}

// ── Initramfs ──

/** The initramfs generator this distro uses, with the command that rebuilds every kernel's image. */
export async function initramfsTool(): Promise<{ name: string; cmd: string[] } | null> {
  const bin = await hostWhich('update-initramfs', 'dracut', 'mkinitcpio', 'mkinitfs');
  if (bin === 'update-initramfs') return { name: bin, cmd: ['update-initramfs', '-u', '-k', 'all'] };
  if (bin === 'dracut') return { name: bin, cmd: ['dracut', '--regenerate-all', '--force'] };
  if (bin === 'mkinitcpio') return { name: bin, cmd: ['mkinitcpio', '-P'] };
  if (bin === 'mkinitfs') return { name: bin, cmd: ['mkinitfs'] };
  return null;
}

export async function regenerateInitramfs(): Promise<{ output: string }> {
  const t = await initramfsTool();
  if (!t) throw new AgentError(422, 'NO_INITRAMFS_TOOL', 'No initramfs generator (update-initramfs, dracut, mkinitcpio, mkinitfs) was found');
  const r = await hostCmd(t.cmd, 20 * 60_000);
  if (r.code !== 0) throw new AgentError(422, 'INITRAMFS_FAILED', `${t.name} failed: ${tail(r.err || r.out)}`);
  return { output: `${r.err}${r.out}`.trim().split('\n').slice(-40).join('\n') };
}

// ── Kernel packages ──

export async function installKernel(pkg: unknown): Promise<{ output: string }> {
  const p = str(pkg, 'package', 200);
  if (!PKG.test(p)) throw bad('INVALID_INPUT', 'Invalid package name');
  const pm = await kernelPackages();
  if (!pm) throw new AgentError(422, 'NO_PACKAGE_MANAGER', 'Kernels on this server are not managed by a supported package manager');
  if (pm.refresh) await hostCmd(pm.refresh, 10 * 60_000);
  const r = await hostCmd(pm.install(p), 30 * 60_000);
  if (r.code !== 0) throw new AgentError(422, 'KERNEL_INSTALL_FAILED', `Installing ${p} failed: ${tail(r.err || r.out)}`);
  return { output: tail(r.out, 40) };
}

export async function removeKernel(version: unknown): Promise<{ output: string }> {
  const v = str(version, 'version', 128);
  const running = (await hostCmd(['uname', '-r'])).out.trim();
  if (v === running) throw bad('IN_USE', 'The running kernel cannot be removed — boot another kernel first');
  const pm = await kernelPackages();
  if (!pm) throw new AgentError(422, 'NO_PACKAGE_MANAGER', 'Kernels on this server are not managed by a supported package manager');
  let owner: string | null = null;
  for (const f of [`/boot/vmlinuz-${v}`, `/usr/lib/modules/${v}/vmlinuz`, `/lib/modules/${v}/vmlinuz`]) {
    owner = await pm.owner(f);
    if (owner) break;
  }
  if (!owner || !PKG.test(owner)) throw bad('NOT_FOUND', `No package owns kernel ${v}`);
  const r = await hostCmd(pm.remove(owner), 20 * 60_000);
  if (r.code !== 0) throw new AgentError(422, 'KERNEL_REMOVE_FAILED', `Removing ${owner} failed: ${tail(r.err || r.out)}`);
  if (await hostStat(`/boot/vmlinuz-${v}`)) throw new AgentError(422, 'KERNEL_REMOVE_FAILED', `The package manager finished, but kernel ${v} is still installed: ${tail(r.out, 2)}`);
  return { output: tail(r.out, 40) };
}

// ── Logs and config ──

/** The start of this boot: journald if present, else the kernel ring buffer. */
export async function bootLog(lines: number): Promise<{ lines: string[]; source: string }> {
  const n = Math.min(Math.max(lines, 10), 5000);
  if (await hostWhich('journalctl')) {
    const r = await hostCmd(['sh', '-c', `journalctl -b -o short --no-pager -q | head -n ${n}`], 30_000);
    if (r.out.trim()) return { lines: r.out.split('\n').filter(Boolean), source: 'journalctl -b' };
  }
  const d = await hostCmd(['sh', '-c', `dmesg -T 2>/dev/null | head -n ${n} || dmesg | head -n ${n}`], 30_000);
  return { lines: d.out.split('\n').filter(Boolean), source: 'dmesg' };
}

/** Build configuration of a kernel (/boot/config-<v>, or /proc/config.gz for the running one). */
export async function kernelConfig(version: string | null): Promise<{ text: string; path: string }> {
  const running = (await hostCmd(['uname', '-r'])).out.trim();
  const v = version || running;
  if (!/^[A-Za-z0-9._+-]{1,128}$/.test(v)) throw bad('INVALID_INPUT', 'Invalid kernel version');
  for (const path of [`/boot/config-${v}`, `/lib/modules/${v}/config`, `/usr/lib/modules/${v}/config`]) {
    const t = await hostRead(path);
    if (t) return { text: t, path };
  }
  if (v === running) {
    const r = await hostCmd(['sh', '-c', 'zcat /proc/config.gz 2>/dev/null || gzip -dc /proc/config.gz']);
    if (r.code === 0 && r.out) return { text: r.out, path: '/proc/config.gz' };
  }
  throw bad('NOT_FOUND', `No build configuration found for ${v}`);
}

// ── Reboot ──

/**
 * normal | firmware (UEFI setup) | recovery | once (entryId). The reboot is
 * scheduled a few seconds out so this request can still answer.
 */
export async function reboot(body: Record<string, unknown>): Promise<{ ok: true; rebootingIn: number }> {
  const mode = body.mode;
  if (mode === 'recovery' || mode === 'once') {
    const d = await requireBootloader();
    const id = mode === 'recovery' ? (await d.config()).recoveryEntryId : str(body.entryId, 'entryId', 1000);
    if (!id) throw bad('NO_RECOVERY_ENTRY', 'The boot menu has no recovery entry');
    await d.bootOnce(id);
  } else if (mode !== 'normal' && mode !== 'firmware') throw bad('INVALID_INPUT', 'normal, firmware, recovery or once');
  const systemd = await hostHasSystemd();
  if (mode === 'firmware' && !systemd) throw bad('UNSUPPORTED', 'Rebooting into firmware setup needs systemd');
  const cmd = mode === 'firmware' ? 'systemctl reboot --firmware-setup' : systemd ? 'systemctl reboot' : 'reboot';
  await hostCmdOk(['sh', '-c', `(sleep 3; ${cmd}) >/dev/null 2>&1 </dev/null &`]);
  return { ok: true, rebootingIn: 3 };
}
