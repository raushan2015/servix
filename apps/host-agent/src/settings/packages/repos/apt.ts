// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageRepo, RepoKind } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead, hostWrite } from '../../../host-fs.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { slug, splitId, type RepoBackend, type RepoInput } from './types.js';

const LIST = /^(#\s*)?(deb|deb-src)\s+(?:\[([^\]]*)\]\s+)?(\S+)\s+(\S+)((?:\s+\S+)*)\s*$/;
const DISTRO_KEY = /\/usr\/share\/keyrings\/(ubuntu|debian|raspbian|linuxmint|pop|kali|elementary|devuan)[\w-]*-archive-keyring|archive-keyring\.gpg$/;
const DISTRO_HOST = /(^|\.)(archive\.ubuntu\.com|ports\.ubuntu\.com|security\.ubuntu\.com|deb\.debian\.org|security\.debian\.org|ftp\.[a-z]+\.debian\.org|archive\.raspberrypi\.(org|com)|packages\.linuxmint\.com|apt\.pop-os\.org|http\.kali\.org|deb\.devuan\.org)$/;

/** Official / security / PPA / third-party, from the URL, suites and key. Pure (tested). */
export function aptKind(url: string, suites: string[], key: string | null): RepoKind {
  if (/ppa\.launchpad(content)?\.net/.test(url)) return 'ppa';
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    /* file: or cdrom: sources */
  }
  const official = DISTRO_HOST.test(host) || (!!key && DISTRO_KEY.test(key)) || /^(cdrom|file):/.test(url);
  if (official && (suites.some((s) => /-security$|\/updates$/.test(s)) || /security\./.test(host))) return 'security';
  return official ? 'official' : 'custom';
}

interface Entry {
  repo: PackageRepo;
  /** One-line: line index. deb822: [first, last] line of the stanza. */
  lines: [number, number];
}

/** Every repository in one sources file (one-line .list or deb822 .sources). Pure (tested). */
export function parseAptSources(file: string, text: string): Entry[] {
  const ls = text.split('\n');
  const out: Entry[] = [];
  const push = (e: Omit<PackageRepo, 'id' | 'kind' | 'system'>, span: [number, number]) => {
    const kind = aptKind(e.url, e.suites, e.key);
    out.push({ repo: { ...e, id: `${file}#${out.length}`, kind, system: kind === 'official' || kind === 'security' }, lines: span });
  };
  if (file.endsWith('.sources')) {
    let start = -1;
    let f: Record<string, string> = {};
    let last = '';
    const flush = (end: number) => {
      if (start >= 0 && f.uris) {
        const signed = f['signed-by'] ?? '';
        for (const t of (f.types ?? 'deb').split(/\s+/).filter(Boolean))
          for (const url of f.uris.split(/\s+/).filter(Boolean))
            push({ file, type: t, name: null, url, suites: (f.suites ?? '').split(/\s+/).filter(Boolean), components: (f.components ?? '').split(/\s+/).filter(Boolean), enabled: !/^(no|false|0)$/i.test(f.enabled ?? 'yes'), key: signed.includes('BEGIN PGP') ? 'inline' : signed.trim() || null }, [start, end]);
      }
      start = -1;
      f = {};
    };
    ls.forEach((l, i) => {
      if (!l.trim()) return flush(i - 1);
      if (l.startsWith('#')) return;
      if (/^\s/.test(l) && last) {
        f[last] = `${f[last]}\n${l.trim()}`;
        return;
      }
      const m = /^([A-Za-z-]+):\s*(.*)$/.exec(l);
      if (!m) return;
      if (start < 0) start = i;
      last = m[1]!.toLowerCase();
      f[last] = m[2]!;
    });
    flush(ls.length - 1);
    return out;
  }
  ls.forEach((l, i) => {
    const m = LIST.exec(l.trim());
    if (!m) return;
    const opts = m[3] ?? '';
    push({ file, type: m[2]!, name: null, url: m[4]!, suites: [m[5]!], components: (m[6] ?? '').trim().split(/\s+/).filter(Boolean), enabled: !m[1], key: /signed-by=(\S+)/.exec(opts)?.[1] ?? null }, [i, i]);
  });
  return out;
}

async function files(): Promise<string[]> {
  const r = await hostCmd(['sh', '-c', 'ls -1 /etc/apt/sources.list /etc/apt/sources.list.d/*.list /etc/apt/sources.list.d/*.sources 2>/dev/null']);
  return r.out.split('\n').filter(Boolean);
}

async function entries(): Promise<{ file: string; text: string; list: Entry[] }[]> {
  const out = [];
  for (const file of await files()) {
    const text = (await hostRead(file)) ?? '';
    out.push({ file, text, list: parseAptSources(file, text) });
  }
  return out;
}

async function find(id: string) {
  const [file] = splitId(id);
  const f = (await entries()).find((x) => x.file === file);
  const e = f?.list.find((x) => x.repo.id === id);
  if (!f || !e) throw notFound('Repository');
  return { ...f, e };
}

/** Write, check apt can still read every source, and put the old file back if not. */
async function writeChecked(file: string, before: string | null, text: string) {
  const empty = !text.split('\n').some((l) => l.trim() && !l.startsWith('#'));
  if (empty && file.startsWith('/etc/apt/sources.list.d/')) await hostCmd(['rm', '-f', file]);
  else await hostWrite(file, text);
  const r = await hostCmd(['apt-get', '-o', 'Debug::NoLocking=1', 'indextargets'], 60_000);
  if (r.code !== 0) {
    if (before == null) await hostCmd(['rm', '-f', file]);
    else await hostWrite(file, before);
    throw new AgentError(422, 'REPO_INVALID', `APT rejected the change: ${r.err.split('\n').find((l) => l.startsWith('E:')) ?? r.err.trim()}`);
  }
}

const one = (i: RepoInput) => [i.type ?? 'deb', i.key ? `[signed-by=${i.key}] ` : '', i.url, (i.suites ?? []).join(' '), (i.components ?? []).join(' ')];

/** Debian/Ubuntu sources.list, sources.list.d/*.list and deb822 *.sources. */
export const aptRepos: RepoBackend = {
  async list() {
    return (await entries()).flatMap((f) => f.list.map((e) => e.repo));
  },
  async setEnabled(id, on) {
    const { file, text, e } = await find(id);
    const ls = text.split('\n');
    if (file.endsWith('.sources')) {
      const [a, b] = e.lines;
      const stanza = ls.slice(a, b + 1).filter((l) => !/^Enabled:/i.test(l));
      if (!on) stanza.push('Enabled: no');
      ls.splice(a, b - a + 1, ...stanza);
    } else {
      const i = e.lines[0];
      ls[i] = on ? ls[i]!.replace(/^\s*#\s*/, '') : `# ${ls[i]}`;
    }
    await writeChecked(file, text, ls.join('\n'));
  },
  async update(id, input) {
    const { file, text, e } = await find(id);
    const ls = text.split('\n');
    if (file.endsWith('.sources')) {
      const [a, b] = e.lines;
      const set = (k: string, v: string) => {
        const i = ls.slice(a, b + 1).findIndex((l) => l.toLowerCase().startsWith(`${k.toLowerCase()}:`));
        if (i >= 0) ls[a + i] = `${k}: ${v}`;
      };
      set('URIs', input.url);
      if (input.suites) set('Suites', input.suites.join(' '));
      if (input.components) set('Components', input.components.join(' '));
    } else {
      const [t, opts, , , ] = one({ ...input, type: e.repo.type });
      const kept = /\[([^\]]*)\]/.exec(ls[e.lines[0]]!)?.[0];
      ls[e.lines[0]] = `${e.repo.enabled ? '' : '# '}${t} ${kept ? `${kept} ` : opts}${input.url} ${(input.suites ?? e.repo.suites).join(' ')} ${(input.components ?? e.repo.components).join(' ')}`.trimEnd();
    }
    await writeChecked(file, text, ls.join('\n'));
  },
  async remove(id) {
    const { file, text, e } = await find(id);
    if (e.repo.system) throw bad('SYSTEM_REPO', 'Distribution repositories can be switched off, not deleted');
    const ls = text.split('\n');
    const [a, b] = e.lines;
    ls.splice(a, b - a + 1);
    await writeChecked(file, text, ls.join('\n').replace(/\n{3,}/g, '\n\n'));
  },
  async add(input) {
    if (!input.suites?.length) throw bad('INVALID_INPUT', 'Give at least one suite (e.g. the release codename, or "./" for a flat repository)');
    const file = `/etc/apt/sources.list.d/servix-${slug(input.url)}.sources`;
    const before = await hostRead(file);
    const stanza = [`Types: ${input.type ?? 'deb'}`, `URIs: ${input.url}`, `Suites: ${input.suites.join(' ')}`, ...(input.components?.length ? [`Components: ${input.components.join(' ')}`] : []), ...(input.key ? [`Signed-By: ${input.key}`] : [])].join('\n');
    await writeChecked(file, before, `${before ? `${before.trimEnd()}\n\n` : '# Added in Servix (My Server › Settings › Packages & Updates)\n'}${stanza}\n`);
  },
};
