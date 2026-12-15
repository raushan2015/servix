// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageRepo, RepoKind } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../../../host-fs.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { slug, splitId, type RepoBackend, type RepoInput } from './types.js';

const OFFICIAL = /^(fedora|updates|updates-testing|baseos|appstream|crb|extras|powertools|highavailability|resilientstorage|rt|nfv|sap|plus|devel|centosplus|cr|fasttrack|rhel-|codeready|ol\d|ol_|amzn|almalinux|rocky|centos|repo-(oss|non-oss|update|update-non-oss|backports|sle|debug|source|openh264)|opensuse|sle-|sles|suse)/i;

/** Sections of a .repo file with their keys and line spans. Pure (tested). */
export function parseRepoIni(file: string, text: string): { repo: PackageRepo; lines: [number, number]; keys: Record<string, number> }[] {
  const ls = text.split('\n');
  const out: { repo: PackageRepo; lines: [number, number]; keys: Record<string, number> }[] = [];
  let cur: { id: string; start: number; f: Record<string, string>; keys: Record<string, number>; last: string } | null = null;
  const flush = (end: number) => {
    if (!cur) return;
    const f = cur.f;
    const url = (f.baseurl ?? f.metalink ?? f.mirrorlist ?? '').split(/\s+/)[0] ?? '';
    const kind: RepoKind = /security/i.test(cur.id) && OFFICIAL.test(cur.id) ? 'security' : OFFICIAL.test(cur.id) || OFFICIAL.test(file.split('/').pop() ?? '') ? 'official' : 'custom';
    out.push({ repo: { id: `${file}#${out.length}`, file, type: cur.id, kind, name: f.name ?? null, url, suites: [], components: [], enabled: !/^0|no|false$/i.test(f.enabled ?? '1'), key: (f.gpgkey ?? '').split(/\s+/)[0] || null, system: kind !== 'custom' }, lines: [cur.start, end], keys: cur.keys });
    cur = null;
  };
  ls.forEach((l, i) => {
    const h = /^\s*\[([^\]]+)\]\s*$/.exec(l);
    if (h) {
      let end = i - 1;
      while (end > (cur?.start ?? 0) && !ls[end]!.trim()) end--;
      flush(end);
      cur = { id: h[1]!, start: i, f: {}, keys: {}, last: '' };
      return;
    }
    if (!cur || /^\s*[#;]/.test(l)) return;
    const kv = /^([A-Za-z_]+)\s*=\s*(.*)$/.exec(l);
    if (kv) {
      cur.last = kv[1]!.toLowerCase();
      cur.f[cur.last] = kv[2]!.trim();
      cur.keys[cur.last] = i;
    } else if (/^\s+\S/.test(l) && cur.last) cur.f[cur.last] = `${cur.f[cur.last]} ${l.trim()}`;
  });
  let end = ls.length - 1;
  while (end > 0 && !ls[end]!.trim()) end--;
  flush(end);
  return out;
}

/** dnf / yum (/etc/yum.repos.d) and zypper (/etc/zypp/repos.d) .repo files. */
export function rpmRepos(dir: string, zypper: boolean, check: string[]): RepoBackend {
  async function all() {
    const r = await hostCmd(['sh', '-c', `ls -1 ${dir}/*.repo 2>/dev/null`]);
    const out = [];
    for (const file of r.out.split('\n').filter(Boolean)) {
      const text = (await hostRead(file)) ?? '';
      out.push({ file, text, list: parseRepoIni(file, text) });
    }
    return out;
  }
  async function find(id: string) {
    const [file] = splitId(id);
    const f = (await all()).find((x) => x.file === file);
    const e = f?.list.find((x) => x.repo.id === id);
    if (!f || !e) throw notFound('Repository');
    return { ...f, e };
  }
  async function writeChecked(file: string, before: string | null, text: string) {
    if (!text.split('\n').some((l) => /^\s*\[/.test(l))) await hostCmd(['rm', '-f', file]);
    else await hostWrite(file, text);
    const r = await hostCmd(check, 120_000);
    if (r.code !== 0 && /error|invalid|bad|parse/i.test(r.err)) {
      if (before == null) await hostCmd(['rm', '-f', file]);
      else await hostWrite(file, before);
      throw new AgentError(422, 'REPO_INVALID', `The package manager rejected the change: ${r.err.trim().split('\n').slice(-2).join(' ')}`);
    }
  }
  const setKey = (ls: string[], e: { lines: [number, number]; keys: Record<string, number> }, k: string, v: string) => {
    if (e.keys[k] != null) ls[e.keys[k]!] = `${k}=${v}`;
    else ls.splice(e.lines[0] + 1, 0, `${k}=${v}`);
  };
  return {
    async list() {
      return (await all()).flatMap((f) => f.list.map((e) => e.repo));
    },
    async setEnabled(id, on) {
      const { file, text, e } = await find(id);
      const ls = text.split('\n');
      setKey(ls, e, 'enabled', on ? '1' : '0');
      await writeChecked(file, text, ls.join('\n'));
    },
    async update(id, input) {
      const { file, text, e } = await find(id);
      const urlKey = e.keys.baseurl != null ? 'baseurl' : e.keys.metalink != null ? 'metalink' : e.keys.mirrorlist != null ? 'mirrorlist' : 'baseurl';
      const edits: [string, string][] = [[urlKey, input.url], ...(input.name ? [['name', input.name] as [string, string]] : []), ...(input.key != null ? [['gpgkey', input.key] as [string, string]] : [])];
      // Re-parse after each edit: inserting a missing key moves the lines below it.
      let next = text;
      for (const [k, v] of edits) {
        const cur = parseRepoIni(file, next).find((x) => x.repo.id === id)!;
        const ls = next.split('\n');
        setKey(ls, cur, k, v);
        next = ls.join('\n');
      }
      await writeChecked(file, text, next);
    },
    async remove(id) {
      const { file, text, e } = await find(id);
      if (e.repo.system) throw bad('SYSTEM_REPO', 'Distribution repositories can be switched off, not deleted');
      const ls = text.split('\n');
      ls.splice(e.lines[0], e.lines[1] - e.lines[0] + 1);
      await writeChecked(file, text, ls.join('\n').replace(/\n{3,}/g, '\n\n'));
    },
    async add(input: RepoInput) {
      const id = slug(input.name || input.url);
      const file = `${dir}/servix-${id}.repo`;
      if (await hostStat(file)) throw new AgentError(409, 'EXISTS', `${file} already exists`);
      const body = [`[${id}]`, `name=${input.name || id}`, `baseurl=${input.url}`, 'enabled=1', ...(zypper ? ['autorefresh=1', 'type=rpm-md'] : []), `gpgcheck=${input.key ? 1 : 0}`, ...(input.key ? [`gpgkey=${input.key}`] : [])];
      await writeChecked(file, null, `# Added in Servix (My Server › Settings › Packages & Updates)\n${body.join('\n')}\n`);
    },
  };
}
