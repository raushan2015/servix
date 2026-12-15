// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageRepo } from '@servix/types';
import { hostRead, hostWrite } from '../../../host-fs.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { type RepoBackend } from './types.js';

const FILE = '/etc/apk/repositories';

/** Lines of /etc/apk/repositories ("#" = off, "@tag url" = tagged). Pure (tested). */
export function parseApkRepos(text: string): { repo: PackageRepo; line: number }[] {
  const out: { repo: PackageRepo; line: number }[] = [];
  text.split('\n').forEach((l, i) => {
    const m = /^(#\s*)?(@\S+\s+)?((?:https?|ftp):\/\/\S+|\/\S+)\s*$/.exec(l.trim());
    if (!m) return;
    const url = m[3]!;
    const kind = /alpinelinux\.org|\/alpine\/(v[\d.]+|edge|latest-stable)\//.test(url) ? 'official' : 'custom';
    out.push({ repo: { id: `${FILE}#${i}`, file: FILE, type: m[2]?.trim() ?? 'apk', kind, name: /\/(main|community|testing)\/?$/.exec(url)?.[1] ?? null, url, suites: [], components: [], enabled: !m[1], key: null, system: kind === 'official' }, line: i });
  });
  return out;
}

async function load(id: string) {
  const text = (await hostRead(FILE)) ?? '';
  const e = parseApkRepos(text).find((x) => x.repo.id === id);
  if (!e) throw notFound('Repository');
  return { ls: text.split('\n'), e };
}

/** Alpine: /etc/apk/repositories. */
export const apkRepos: RepoBackend = {
  async list() {
    return parseApkRepos((await hostRead(FILE)) ?? '').map((e) => e.repo);
  },
  async setEnabled(id, on) {
    const { ls, e } = await load(id);
    ls[e.line] = on ? ls[e.line]!.replace(/^\s*#\s*/, '') : `#${ls[e.line]}`;
    await hostWrite(FILE, ls.join('\n'));
  },
  async update(id, input) {
    const { ls, e } = await load(id);
    ls[e.line] = `${e.repo.enabled ? '' : '#'}${e.repo.type !== 'apk' ? `${e.repo.type} ` : ''}${input.url}`;
    await hostWrite(FILE, ls.join('\n'));
  },
  async remove(id) {
    const { ls, e } = await load(id);
    if (e.repo.system) throw bad('SYSTEM_REPO', 'Alpine repositories can be switched off, not deleted');
    ls.splice(e.line, 1);
    await hostWrite(FILE, ls.join('\n'));
  },
  async add(input) {
    const text = (await hostRead(FILE)) ?? '';
    if (parseApkRepos(text).some((e) => e.repo.url === input.url)) throw new AgentError(409, 'EXISTS', 'This repository is already listed');
    await hostWrite(FILE, `${text.trimEnd()}\n${input.url}\n`);
  },
};
