// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LogCategory, LogSource } from '@servix/types';
import { engineJson } from '../../docker/engine.js';
import { env } from '../../env.js';
import { hostCmd } from '../../host-cmd.js';
import { hostHasSystemd, hostStat } from '../../host-fs.js';
import { bad } from '../../http.js';
import { journalAvailable } from './journal.js';

const SECURITY = /(^|\/)(auth\.log|secure|audit\.log|fail2ban\.log|ufw\.log|sudo\.log|faillog\.txt)$/;
const KERNEL = /(^|\/)(kern\.log|dmesg)$/;
const DOCKER = /(^|\/)(docker\.log|containerd\.log)$/;
const SYSTEM = /(^|\/)(syslog|messages|boot\.log|daemon\.log|user\.log|dpkg\.log|alternatives\.log|cloud-init(-output)?\.log|apt\/(history|term)\.log|pacman\.log|dnf\.log|dnf\.rpm\.log|yum\.log|zypper\.log|cron|cron\.log|Xorg\.\d+\.log|installer\/syslog)$/;

/** Folders under /var/log that are binary or not logs. */
const SKIP_DIRS = ['journal', 'private', 'lastlog', 'wtmp', 'btmp', 'sa', 'sysstat', 'libvirt/qemu/.*\\.pid'];

/** Where user-added log files may live (never /etc, /root, /proc…). */
const CUSTOM_ROOTS = ['/var/log/', '/opt/', '/srv/', '/home/', '/mnt/', '/usr/local/', '/tmp/', '/var/lib/docker/containers/'];

const customFile = () => join(env.stateDir, 'log-sources.json');

export async function customPaths(): Promise<string[]> {
  try {
    const v = JSON.parse(await readFile(customFile(), 'utf8')) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function addCustomPath(path: unknown): Promise<LogSource> {
  if (typeof path !== 'string' || !path.startsWith('/') || path.length > 500 || path.includes('..') || !CUSTOM_ROOTS.some((r) => path.startsWith(r))) {
    throw bad('INVALID_PATH', `Log files must be under ${CUSTOM_ROOTS.join(', ')}`);
  }
  const s = await hostStat(path);
  if (!s || s.dir) throw bad('NOT_FOUND', 'That file does not exist on the server');
  const list = await customPaths();
  if (!list.includes(path)) {
    await mkdir(env.stateDir, { recursive: true });
    await writeFile(customFile(), JSON.stringify([...list, path].slice(-50)));
  }
  return fileSource(path, 'custom');
}

export async function removeCustomPath(path: unknown): Promise<{ ok: true }> {
  const list = await customPaths();
  await mkdir(env.stateDir, { recursive: true });
  await writeFile(customFile(), JSON.stringify(list.filter((p) => p !== path)));
  return { ok: true };
}

const fileSource = (path: string, category: LogCategory): LogSource => ({
  id: `${category === 'custom' ? 'custom' : 'file'}:${path}`,
  category,
  label: category === 'custom' ? path : path.replace(/^\/var\/log\//, ''),
  kind: 'file',
  path,
  deletable: true,
});

function categoryOf(rel: string): LogCategory {
  if (SECURITY.test(rel)) return 'security';
  if (KERNEL.test(rel)) return 'kernel';
  if (DOCKER.test(rel)) return 'docker';
  if (SYSTEM.test(rel)) return 'system';
  return 'application';
}

/** Current (not rotated, not compressed) text logs under /var/log, two levels deep. */
async function varLogFiles(): Promise<string[]> {
  const prune = SKIP_DIRS.map((d) => `-path '/var/log/${d}' -prune`).join(' -o ');
  const r = await hostCmd(['sh', '-c', `find /var/log -maxdepth 3 \\( ${prune} \\) -o -type f -size +0 -print 2>/dev/null | head -n 400`], 15_000);
  return r.out
    .split('\n')
    .map((s) => s.trim())
    .filter((p) => p && !/\.(gz|xz|bz2|zst|zip|\d+)$|[-.]\d{8}$|\.old$|\.pid$|\.lock$|\.journal~?$/.test(p) && !/\/(lastlog|wtmp|btmp|faillog)$/.test(p))
    // The main system log first: it is what "System Logs" shows without a journal.
    .sort((a, b) => Number(!/\/(syslog|messages)$/.test(a)) - Number(!/\/(syslog|messages)$/.test(b)) || a.localeCompare(b));
}

let cache: { at: number; value: LogSource[] } | null = null;

/** Every log this host has, grouped into the page's tabs. */
export async function listSources(): Promise<LogSource[]> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const journal = await journalAvailable();
  const out: LogSource[] = [];
  if (journal) {
    out.push({ id: 'journal', category: 'system', label: 'System journal', kind: 'journal', path: '/var/log/journal', deletable: true });
    out.push({ id: 'security', category: 'security', label: 'Authentication (journal)', kind: 'journal', path: '/var/log/journal', deletable: false });
    out.push({ id: 'kernel', category: 'kernel', label: 'Kernel (this boot)', kind: 'kernel', path: null, deletable: false });
    out.push({ id: 'kernel:previous', category: 'kernel', label: 'Kernel (previous boot)', kind: 'kernel', path: null, deletable: false });
  } else out.push({ id: 'kernel', category: 'kernel', label: 'Kernel ring buffer (dmesg)', kind: 'kernel', path: null, deletable: false });

  for (const path of await varLogFiles()) out.push(fileSource(path, categoryOf(path.replace(/^\/var\/log\//, ''))));

  if (journal && (await hostHasSystemd())) {
    const r = await hostCmd(['systemctl', 'list-units', '--type=service', '--state=running', '--no-legend', '--plain', '--no-pager'], 15_000);
    for (const unit of r.out.split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((u): u is string => !!u && u.endsWith('.service'))) {
      out.push({ id: `unit:${unit}`, category: 'service', label: unit.replace(/\.service$/, ''), kind: 'unit', path: null, deletable: false });
    }
  }

  const docker = await engineJson<{ Names: string[] }[]>('GET', '/containers/json?all=1').catch(() => []);
  for (const name of docker.map((c) => c.Names[0]?.replace(/^\//, '')).filter((n): n is string => !!n).sort()) {
    out.push({ id: `docker:${name}`, category: 'docker', label: name, kind: 'docker', path: null, deletable: true });
  }

  for (const p of await customPaths()) out.push(fileSource(p, 'custom'));
  cache = { at: Date.now(), value: out };
  return out;
}

export function forgetSources() {
  cache = null;
}

export async function findSource(id: string | null): Promise<LogSource> {
  const all = await listSources();
  const s = all.find((x) => x.id === (id || all[0]?.id));
  if (!s) throw bad('NOT_FOUND', 'Log source not found');
  return s;
}
