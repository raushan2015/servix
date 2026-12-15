// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageRepo } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead, hostWhich, hostWrite } from '../../../host-fs.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { slug, type RepoBackend } from './types.js';

const FILE = '/etc/pacman.conf';
const OFFICIAL = /^(core|extra|multilib|community|core-testing|extra-testing|multilib-testing|testing|community-testing|gnome-unstable|kde-unstable)$/;

/** [repo] sections of pacman.conf, including commented-out ones. Pure (tested). */
export function parsePacmanConf(text: string): { repo: PackageRepo; lines: [number, number] }[] {
  const ls = text.split('\n');
  const out: { repo: PackageRepo; lines: [number, number] }[] = [];
  for (let i = 0; i < ls.length; i++) {
    // "#[multilib]" is a switched-off repository; "# [repo-name]" (with a space) is the manual's example.
    const h = /^(#)?\[([^\]]+)\]\s*$/.exec(ls[i]!);
    if (!h || h[2] === 'options') continue;
    const off = !!h[1];
    let j = i + 1;
    let url = '';
    // A section's own lines: (commented when the section is) Server/Include/SigLevel/Usage.
    while (j < ls.length) {
      const m = (off ? /^#\s*(Server|Include|SigLevel|Usage|CacheServer)\s*=\s*(.*)$/ : /^\s*(Server|Include|SigLevel|Usage|CacheServer)\s*=\s*(.*)$/).exec(ls[j]!);
      if (!m) break;
      if (!url && (m[1] === 'Server' || m[1] === 'Include')) url = m[2]!.trim();
      j++;
    }
    if (off && j === i + 1) continue;
    const name = h[2]!;
    const kind = OFFICIAL.test(name) ? 'official' : 'custom';
    out.push({ repo: { id: `${FILE}#${name}`, file: FILE, type: name, kind, name, url, suites: [], components: [], enabled: !off, key: null, system: kind === 'official' }, lines: [i, j - 1] });
  }
  return out;
}

async function load(id: string) {
  const text = (await hostRead(FILE)) ?? '';
  const e = parsePacmanConf(text).find((x) => x.repo.id === id);
  if (!e) throw notFound('Repository');
  return { text, e };
}

async function writeChecked(before: string, text: string) {
  await hostWrite(FILE, text);
  if (await hostWhich('pacman-conf')) {
    const r = await hostCmd(['pacman-conf', '--repo-list'], 30_000);
    if (r.code !== 0) {
      await hostWrite(FILE, before);
      throw new AgentError(422, 'REPO_INVALID', `pacman rejected the change: ${r.err.trim()}`);
    }
  }
}

/** Arch: sections of /etc/pacman.conf. */
export const pacmanRepos: RepoBackend = {
  async list() {
    return parsePacmanConf((await hostRead(FILE)) ?? '').map((e) => e.repo);
  },
  async setEnabled(id, on) {
    const { text, e } = await load(id);
    const ls = text.split('\n');
    for (let i = e.lines[0]; i <= e.lines[1]; i++) ls[i] = on ? ls[i]!.replace(/^#\s*/, '') : `#${ls[i]}`;
    await writeChecked(text, ls.join('\n'));
  },
  async update(id, input) {
    const { text, e } = await load(id);
    const ls = text.split('\n');
    const i = ls.slice(e.lines[0], e.lines[1] + 1).findIndex((l) => /^#?\s*(Server|Include)\s*=/.test(l));
    if (i < 0) throw bad('INVALID_INPUT', 'This section has no Server line to change');
    const key = /Include/.test(ls[e.lines[0] + i]!) && input.url.startsWith('/') ? 'Include' : 'Server';
    ls[e.lines[0] + i] = `${e.repo.enabled ? '' : '#'}${key} = ${input.url}`;
    await writeChecked(text, ls.join('\n'));
  },
  async remove(id) {
    const { text, e } = await load(id);
    if (e.repo.system) throw bad('SYSTEM_REPO', 'Arch repositories can be switched off, not deleted');
    const ls = text.split('\n');
    ls.splice(e.lines[0], e.lines[1] - e.lines[0] + 1);
    await writeChecked(text, ls.join('\n').replace(/\n{3,}/g, '\n\n'));
  },
  async add(input) {
    const text = (await hostRead(FILE)) ?? '';
    const name = slug(input.name || input.url);
    if (parsePacmanConf(text).some((e) => e.repo.type === name)) throw new AgentError(409, 'EXISTS', `[${name}] already exists`);
    await writeChecked(text, `${text.trimEnd()}\n\n# Added in Servix\n[${name}]\nSigLevel = ${input.key ? 'Required DatabaseOptional' : 'Optional TrustAll'}\nServer = ${input.url}\n`);
  },
};
