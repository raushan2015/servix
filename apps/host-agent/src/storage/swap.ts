// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, SwapArea, SwapOverview } from '@servix/types';
import { hostCmd, hostCmdOk } from '../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../host-fs.js';
import { AgentError, bad, notFound } from '../http.js';
import { startHostTask } from '../settings/tasks.js';

const conflict = (message: string) => new AgentError(409, 'SWAP_CONFLICT', message);
const SYSCTL = '/etc/sysctl.d/90-servix-swap.conf';
/** Where a swap file may be made: next to the system's own, or on a drive mounted by the panel. */
const SWAP_PATH = /^(\/(swapfile|swap)[A-Za-z0-9._-]{0,40}|\/(mnt|media|srv)(\/[A-Za-z0-9._@+-]+){1,6}\/(swapfile|swap)[A-Za-z0-9._-]{0,40})$/;
const MiB = 1024 * 1024;

/** /proc/swaps → the swap areas in use. Pure (tested). */
export function parseSwaps(text: string): Omit<SwapArea, 'persistent'>[] {
  return text
    .split('\n')
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .filter((c) => c.length >= 5 && c[0]!.startsWith('/'))
    .map((c) => ({
      // A space in a path is written "\040".
      path: c[0]!.replace(/\\040/g, ' '),
      kind: c[0]!.startsWith('/dev/zram') ? ('zram' as const) : c[1] === 'file' ? ('file' as const) : ('partition' as const),
      sizeBytes: Number(c[2]) * 1024,
      usedBytes: Number(c[3]) * 1024,
      priority: Number(c[4]),
    }));
}

/** The swap lines of /etc/fstab, by what they name (a path, UUID=… or LABEL=…). Pure (tested). */
export function fstabSwaps(fstab: string): string[] {
  return fstab
    .split('\n')
    .map((l) => l.replace(/#.*/, '').trim().split(/\s+/))
    .filter((c) => c.length >= 3 && c[2] === 'swap')
    .map((c) => c[0]!);
}

/** fstab without the swap line of this path. Pure (tested). */
export function withoutSwapLine(fstab: string, path: string): string {
  return fstab
    .split('\n')
    .filter((l) => {
      const c = l.replace(/#.*/, '').trim().split(/\s+/);
      return !(c.length >= 3 && c[2] === 'swap' && c[0] === path);
    })
    .join('\n');
}

const meminfo = (text: string, key: string) => Number(new RegExp(`^${key}:\\s+(\\d+) kB`, 'm').exec(text)?.[1] ?? 0) * 1024;

async function areas(): Promise<SwapArea[]> {
  const [swaps, fstab] = await Promise.all([hostCmd(['cat', '/proc/swaps'], 5000), hostRead('/etc/fstab')]);
  const saved = fstabSwaps(fstab ?? '');
  const list = parseSwaps(swaps.out);
  return Promise.all(
    list.map(async (a) => {
      // A partition is usually named by its UUID in fstab.
      const uuid = a.kind === 'partition' ? (await hostCmd(['blkid', '-s', 'UUID', '-o', 'value', a.path], 5000)).out.trim() : '';
      return { ...a, persistent: saved.includes(a.path) || (!!uuid && saved.some((s) => s === `UUID=${uuid}` || s.endsWith(`/by-uuid/${uuid}`))) };
    }),
  );
}

/** GET /v1/storage/swap */
export async function swapOverview(): Promise<SwapOverview> {
  const [list, mem, swappiness] = await Promise.all([areas(), hostCmd(['cat', '/proc/meminfo'], 5000), hostCmd(['cat', '/proc/sys/vm/swappiness'], 5000)]);
  let suggestedPath = '/swapfile';
  for (let i = 2; (await hostStat(suggestedPath)) && i < 20; i++) suggestedPath = `/swapfile${i}`;
  const df = await hostCmd(['df', '-B1', '--output=avail', '/'], 8000);
  return {
    areas: list,
    totalBytes: list.reduce((s, a) => s + a.sizeBytes, 0),
    usedBytes: list.reduce((s, a) => s + a.usedBytes, 0),
    memoryBytes: meminfo(mem.out, 'MemTotal'),
    memoryAvailableBytes: meminfo(mem.out, 'MemAvailable'),
    swappiness: Number(swappiness.out.trim()) || 0,
    suggestedPath,
    freeBytes: Number(df.out.trim().split('\n').pop()) || 0,
  };
}

/** Make a swap file, switch it on, and keep it on after a restart. */
export async function addSwapFile(body: Record<string, unknown>): Promise<{ path: string }> {
  const o = await swapOverview();
  const path = typeof body.path === 'string' && body.path.trim() ? body.path.trim() : o.suggestedPath;
  if (!SWAP_PATH.test(path) || path.includes('..')) throw bad('INVALID_INPUT', 'path: /swapfile…, or a file named swapfile… on a drive under /mnt, /media or /srv');
  if (await hostStat(path)) throw conflict(`${path} already exists`);
  const size = body.sizeBytes;
  if (typeof size !== 'number' || !Number.isInteger(size) || size < 64 * MiB || size > 1024 * 1024 * MiB) throw bad('INVALID_INPUT', 'sizeBytes: between 64 MB and 1 TB');
  const dir = path.slice(0, path.lastIndexOf('/')) || '/';
  if (!(await hostStat(dir))?.dir) throw bad('INVALID_INPUT', `${dir} does not exist on this server`);
  const [avail, fsType] = await Promise.all([hostCmd(['df', '-B1', '--output=avail', dir], 8000), hostCmd(['stat', '-f', '-c', '%T', dir], 8000)]);
  const free = Number(avail.out.trim().split('\n').pop()) || 0;
  // The drive must not be filled to the brim by its own swap file.
  if (size + 1024 * MiB > free) throw conflict(`${dir === '/' ? 'The system drive' : dir} has too little free space for that (1 GB is kept free)`);
  const mib = Math.floor(size / MiB);
  try {
    if (fsType.out.trim() === 'btrfs') {
      // On Btrfs a swap file must be made without copy-on-write, which only its own tool gets right.
      await hostCmdOk(['btrfs', 'filesystem', 'mkswapfile', '--size', `${mib}m`, path], 600_000);
    } else {
      const fast = await hostCmd(['fallocate', '-l', `${mib}M`, path], 120_000);
      if (fast.code !== 0) await hostCmdOk(['dd', 'if=/dev/zero', `of=${path}`, 'bs=1M', `count=${mib}`, 'status=none'], 30 * 60_000);
      await hostCmdOk(['chmod', '600', path]);
      await hostCmdOk(['mkswap', path], 120_000);
    }
    const on = await hostCmd(['swapon', path], 60_000);
    if (on.code !== 0) {
      // File systems that hand out space lazily (some XFS, NFS…) refuse a swap file with holes: write it out and try once more.
      await hostCmdOk(['dd', 'if=/dev/zero', `of=${path}`, 'bs=1M', `count=${mib}`, 'conv=notrunc', 'status=none'], 30 * 60_000);
      await hostCmdOk(['mkswap', path], 120_000);
      await hostCmdOk(['swapon', path], 60_000);
    }
  } catch (e) {
    await hostCmd(['swapoff', path], 60_000);
    await hostCmd(['rm', '-f', path]);
    throw e;
  }
  const fstab = (await hostRead('/etc/fstab')) ?? '';
  if (!fstabSwaps(fstab).includes(path)) await hostCmdOk(['sh', '-c', 'printf "%s\\n" "$1" >> /etc/fstab', 'fstab', `${path} none swap sw 0 0 # added by Servix`]);
  return { path };
}

/**
 * Switch a swap area off for good: what it holds goes back into memory first
 * (background task — that can take minutes), then a swap file is deleted.
 * Refused when memory cannot take what is in it.
 */
export async function removeSwap(body: Record<string, unknown>): Promise<HostTask> {
  const o = await swapOverview();
  const a = o.areas.find((x) => x.path === body.path);
  if (!a) throw notFound('Swap area');
  if (a.kind === 'zram') throw conflict(`${a.path} is compressed memory set up by the system (zram), not by this page`);
  if (a.path.includes("'")) throw bad('INVALID_INPUT', 'That path cannot be handled here');
  const others = o.totalBytes - o.usedBytes - (a.sizeBytes - a.usedBytes);
  const room = o.memoryAvailableBytes + others;
  // A tenth of the memory stays free, or the server would stall while taking the swap back.
  if (a.usedBytes > room - o.memoryBytes / 10) {
    const gb = (b: number) => `${(b / 1024 ** 3).toFixed(1)} GB`;
    throw conflict(`${gb(a.usedBytes)} of ${a.path} is in use and only ${gb(Math.max(0, room))} of memory and other swap is free to take it. Add another swap file first, or stop something that uses a lot of memory.`);
  }
  const fstab = (await hostRead('/etc/fstab')) ?? '';
  const next = withoutSwapLine(fstab, a.path);
  const script = [`swapoff '${a.path}'`, a.kind === 'file' ? `rm -f '${a.path}'` : `echo "${a.path} is no longer used as swap; the partition itself is untouched."`, 'echo "Done."'].join(' && ');
  const task = startHostTask(`Remove swap ${a.path}`, `{ ${script}; } 2>&1`, 60 * 60_000);
  // Without its fstab line the area stays off after a restart. (A partition named by UUID keeps its line: it is switched off now, and the line is left for the owner to judge.)
  if (next !== fstab) await hostWrite('/etc/fstab', next);
  return task;
}

/** How readily the kernel swaps, now and after a restart. */
export async function setSwappiness(body: Record<string, unknown>): Promise<{ ok: true }> {
  const v = body.value;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 200) throw bad('INVALID_INPUT', 'value: 0 to 200');
  await hostCmdOk(['sysctl', '-q', '-w', `vm.swappiness=${v}`], 15_000);
  await hostWrite(SYSCTL, `# Managed by Servix (My Server › Storage › Swap)\nvm.swappiness = ${v}\n`);
  return { ok: true };
}
