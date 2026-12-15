// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageManagerKey, RepoKey } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostWhich, hostWrite } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';
import { aptRepos } from './repos/apt.js';
import { slug } from './repos/types.js';

const iso = (s: string | undefined) => (s && /^\d+$/.test(s) ? new Date(Number(s) * 1000).toISOString() : null);

/** `gpg --with-colons` output → keys (primary key, fingerprint, user ids). Pure (tested). */
export function parseGpgColons(text: string, source: string, removable: boolean): RepoKey[] {
  const out: RepoKey[] = [];
  let cur: RepoKey | null = null;
  for (const l of text.split('\n')) {
    const f = l.split(':');
    if (f[0] === 'pub') {
      cur = { id: `${source}#${f[4]}`, source, uids: [], fingerprint: null, created: iso(f[5]), expires: iso(f[6]), removable };
      out.push(cur);
    } else if (cur && f[0] === 'fpr' && !cur.fingerprint) cur.fingerprint = f[9] ?? null;
    else if (cur && f[0] === 'uid' && f[9]) cur.uids.push(f[9].replace(/\\x3a/g, ':'));
  }
  return out;
}

async function gpgShow(file: string | null, text?: string): Promise<string> {
  const r = await hostCmd(['gpg', '--batch', '--quiet', '--with-colons', '--with-fingerprint', '--show-keys', ...(file ? [file] : [])], 20_000, text);
  return r.out;
}

async function aptKeys(): Promise<RepoKey[]> {
  const gpg = !!(await hostWhich('gpg'));
  const r = await hostCmd(['sh', '-c', 'ls -1 /etc/apt/trusted.gpg /etc/apt/trusted.gpg.d/* /etc/apt/keyrings/* 2>/dev/null']);
  const repos = await aptRepos.list();
  const files = new Set([...r.out.split('\n').filter(Boolean), ...repos.map((x) => x.key).filter((k): k is string => !!k && k.startsWith('/'))]);
  // Key files a package installed (ubuntu-keyring, debian-archive-keyring…) belong to the distribution.
  const owned = new Set([...(await hostCmd(['dpkg-query', '-S', ...files], 30_000)).out.matchAll(/^[^:]+(?::\S+)?: (\/\S+)$/gm)].map((m) => m[1]!));
  const out: RepoKey[] = [];
  for (const file of files) {
    const removable = (file.startsWith('/etc/apt/trusted.gpg.d/') || file.startsWith('/etc/apt/keyrings/')) && !owned.has(file);
    const keys = gpg ? parseGpgColons(await gpgShow(file), file, removable) : [];
    out.push(...(keys.length ? keys : [{ id: `${file}#file`, source: file, uids: [], fingerprint: null, created: null, expires: null, removable }]));
  }
  // Keys written inside deb822 stanzas (Signed-By: -----BEGIN PGP…).
  if (gpg)
    for (const file of new Set(repos.filter((x) => x.key === 'inline').map((x) => x.file))) {
      for (const block of ((await hostRead(file)) ?? '').match(/-----BEGIN PGP PUBLIC KEY BLOCK-----[\s\S]*?-----END PGP PUBLIC KEY BLOCK-----/g) ?? []) {
        const armored = block
          .split('\n')
          .map((l) => l.trim())
          .map((l) => (l === '.' ? '' : l))
          .join('\n');
        out.push(...parseGpgColons(await gpgShow(null, `${armored}\n`), `${file} (inline)`, false));
      }
    }
  return out;
}

async function rpmKeys(): Promise<RepoKey[]> {
  const r = await hostCmd(['rpm', '-q', 'gpg-pubkey', '--qf', '%{NAME}-%{VERSION}-%{RELEASE}\\t%{SUMMARY}\\t%{BUILDTIME}\\n']);
  return r.out
    .split('\n')
    .filter((l) => l.startsWith('gpg-pubkey-'))
    .map((l) => {
      const [id, summary, built] = l.split('\t');
      return { id: id!, source: 'rpm database', uids: [/^gpg\((.*)\)$/.exec(summary ?? '')?.[1] ?? summary ?? ''], fingerprint: id!.split('-')[2]?.toUpperCase() ?? null, created: iso(built), expires: null, removable: true };
    });
}

async function pacmanKeys(): Promise<RepoKey[]> {
  const r = await hostCmd(['gpg', '--homedir', '/etc/pacman.d/gnupg', '--batch', '--with-colons', '--with-fingerprint', '--list-keys'], 30_000);
  return parseGpgColons(r.out, 'pacman keyring', true).map((k) => ({ ...k, id: `pacman#${k.fingerprint}`, removable: !k.uids.some((u) => /@archlinux\.org>/.test(u)) }));
}

async function apkKeys(): Promise<RepoKey[]> {
  const r = await hostCmd(['sh', '-c', 'ls -1 /etc/apk/keys/*.pub 2>/dev/null']);
  return r.out
    .split('\n')
    .filter(Boolean)
    .map((file) => ({ id: `${file}#file`, source: file, uids: [file.split('/').pop()!.replace(/\.rsa\.pub$|\.pub$/, '')], fingerprint: null, created: null, expires: null, removable: !/alpine-devel@lists\.alpinelinux\.org/.test(file) }));
}

/** Keys the package manager trusts for signed repositories. */
export async function repoKeys(pm: PackageManagerKey | null): Promise<RepoKey[]> {
  if (pm === 'apt') return aptKeys();
  if (pm === 'dnf' || pm === 'yum' || pm === 'zypper') return rpmKeys();
  if (pm === 'pacman') return (await hostWhich('gpg')) ? pacmanKeys() : [];
  if (pm === 'apk') return apkKeys();
  return [];
}

/** Key text from a pasted block or an https URL (fetched on the host). */
async function keyText(b: Record<string, unknown>): Promise<string> {
  if (typeof b.text === 'string' && b.text.trim()) {
    if (b.text.length > 200_000) throw bad('INVALID_INPUT', 'Key is too large');
    return `${b.text.trim()}\n`;
  }
  const url = typeof b.url === 'string' ? b.url.trim() : '';
  if (!/^https:\/\/[^\s'"]+$/.test(url)) throw bad('INVALID_INPUT', 'Paste the key, or give an https:// URL to it');
  const r = await hostCmd(['sh', '-c', 'if command -v curl >/dev/null; then curl -fsSL --max-time 30 "$1"; else wget -qO- -T 30 "$1"; fi', 'sh', url], 60_000);
  if (r.code !== 0 || !r.out.trim()) throw new AgentError(422, 'FETCH_FAILED', `Could not download the key: ${r.err.trim() || `exit ${r.code}`}`);
  return r.out;
}

/** Trust a new repository signing key. Returns where it went (apt: the file to use as Signed-By). */
export async function addRepoKey(pm: PackageManagerKey | null, b: Record<string, unknown>): Promise<{ ok: true; path: string | null }> {
  const name = slug(typeof b.name === 'string' && b.name.trim() ? b.name : typeof b.url === 'string' ? b.url : 'key');
  const text = await keyText(b);
  if (pm === 'apt') {
    if (!/-----BEGIN PGP PUBLIC KEY BLOCK-----/.test(text)) throw bad('INVALID_INPUT', 'Expected an ASCII-armored PGP public key (-----BEGIN PGP PUBLIC KEY BLOCK-----)');
    if ((await hostWhich('gpg')) && !parseGpgColons(await gpgShow(null, text), 'new', true).length) throw bad('INVALID_INPUT', 'gpg could not read this key');
    const path = `/etc/apt/keyrings/${name}.asc`;
    await hostCmdOk(['mkdir', '-p', '/etc/apt/keyrings']);
    await hostWrite(path, text);
    return { ok: true, path };
  }
  const tmp = `/tmp/servix-key-${Date.now()}`;
  await hostWrite(tmp, text, '600');
  try {
    if (pm === 'dnf' || pm === 'yum' || pm === 'zypper') await hostCmdOk(['rpm', '--import', tmp], 60_000);
    else if (pm === 'pacman') {
      await hostCmdOk(['pacman-key', '--add', tmp], 60_000);
      const fpr = parseGpgColons(await gpgShow(tmp), 'new', true)[0]?.fingerprint;
      if (fpr) await hostCmdOk(['pacman-key', '--lsign-key', fpr], 60_000);
    } else if (pm === 'apk') {
      if (!/-----BEGIN PUBLIC KEY-----/.test(text)) throw bad('INVALID_INPUT', 'Expected a PEM public key (-----BEGIN PUBLIC KEY-----)');
      await hostWrite(`/etc/apk/keys/${name}.rsa.pub`, text);
    } else throw bad('UNSUPPORTED', 'This package manager is not supported here');
  } finally {
    await hostCmd(['rm', '-f', tmp]);
  }
  return { ok: true, path: null };
}

/** Stop trusting a key (not the distribution's own keyrings). */
export async function removeRepoKey(pm: PackageManagerKey | null, id: unknown): Promise<{ ok: true }> {
  const k = (await repoKeys(pm)).find((x) => x.id === id);
  if (!k) throw notFound('Key');
  if (!k.removable) throw bad('SYSTEM_KEY', 'Distribution keys cannot be removed here');
  if (pm === 'apt' || pm === 'apk') await hostCmdOk(['rm', '-f', k.source]);
  else if (pm === 'pacman') await hostCmdOk(['pacman-key', '--delete', k.fingerprint!], 60_000);
  else await hostCmdOk(['rpm', '-e', k.id], 60_000);
  return { ok: true };
}
