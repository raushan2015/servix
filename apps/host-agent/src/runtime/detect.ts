// Author: RAUSHAN KUMAR CHAUDHARY
import type { RuntimeDetection } from '@servix/types';
import { familyOf, isImmutable, managersFor } from './families.js';
import { packageManager } from './package-managers/index.js';
import { agentHome, runtimePath, toolsDir } from './paths.js';
import { hostTarget, type Target } from './target.js';

const COMMANDS = ['apt-get', 'dnf', 'microdnf', 'yum', 'zypper', 'pacman', 'apk', 'slackpkg', 'emerge', 'xbps-install', 'nix-env', 'curl', 'wget', 'bash', 'git', 'rg', 'tar', 'xz', 'gzip', 'unzip', 'node', 'npm', 'sha256sum', 'ps'];

/** One POSIX-sh probe; prints key=value lines. Reads only. */
const PROBE = `
if [ -r /etc/os-release ]; then . /etc/os-release; fi
echo "id=\${ID:-}"
echo "id_like=\${ID_LIKE:-}"
echo "name=\${PRETTY_NAME:-\${NAME:-}}"
echo "version=\${VERSION_ID:-}"
if [ -r /etc/unraid-version ]; then echo "unraid=$(sed -n 's/^version="\\{0,1\\}\\([^"]*\\).*/\\1/p' /etc/unraid-version)"; fi
if [ -r /etc/slackware-version ]; then echo "slackware=$(cat /etc/slackware-version)"; fi
if [ -r /etc/version ] && grep -qi truenas /etc/version; then echo "truenas=1"; fi
echo "arch=$(uname -m)"
libc=unknown
for f in /lib/ld-musl-*; do if [ -e "$f" ]; then libc=musl; fi; done
if [ "$libc" = unknown ]; then for f in /lib/ld-linux* /lib64/ld-linux* /lib/*/ld-linux* /usr/lib/ld-linux* /usr/lib64/ld-linux*; do if [ -e "$f" ]; then libc=glibc; break; fi; done; fi
echo "libc=$libc"
echo "uid=$(id -u)"
certs=0
for f in /etc/ssl/certs/ca-certificates.crt /etc/pki/tls/certs/ca-bundle.crt /etc/ssl/ca-bundle.pem /etc/ssl/cert.pem /etc/ssl/certs/*.pem; do if [ -s "$f" ]; then certs=1; break; fi; done
echo "certs=$certs"
for c in ${COMMANDS.join(' ')}; do if command -v "$c" >/dev/null 2>&1; then
  case "$c" in curl|git|wget|xz) "$c" --version >/dev/null 2>&1 || continue ;; esac
  echo "cmd.$c=1"
fi; done
if command -v node >/dev/null 2>&1; then echo "node=$(node --version 2>/dev/null)"; fi
`;

/** Detects the OS, architecture, libc, package manager and tools on a target. */
export async function detect(target: Target, home = '/root'): Promise<RuntimeDetection> {
  // First pass with the tools dir of a plain system; Unraid is only known afterwards.
  const run = async (tools: string) => {
    const r = await target.exec(PROBE, { env: { PATH: runtimePath(tools, home), HOME: home }, timeoutMs: 20_000 });
    if (r.code !== 0) throw new Error(`OS detection failed on ${target.label}: ${r.output.slice(-400)}`);
    return Object.fromEntries(
      r.output
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.includes('='))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    ) as Record<string, string>;
  };
  let kv = await run(toolsDir('linux'));
  const family = familyOf(kv.id ?? '', kv.id_like ?? '', { unraid: 'unraid' in kv, truenas: 'truenas' in kv });
  const tools = toolsDir(family);
  if (tools !== toolsDir('linux')) kv = await run(tools);

  const commands = Object.fromEntries(COMMANDS.map((c) => [c, kv[`cmd.${c}`] === '1']));
  commands['ca-certificates'] = kv.certs === '1';
  const pm = managersFor(family).map((k) => packageManager(k)!).find((p) => commands[p.bin]) ?? null;
  const name =
    family === 'unraid' ? `Unraid ${kv.unraid ?? ''}`.trim() : family === 'truenas' ? 'TrueNAS' : kv.name || (kv.slackware ?? '') || 'Linux';
  return {
    target: target.kind,
    os: { id: kv.id || family, idLike: kv.id_like ?? '', name, version: kv.version || kv.unraid || (kv.slackware ?? '').replace(/^\D+/, ''), family },
    arch: kv.arch ?? 'unknown',
    libc: (kv.libc as RuntimeDetection['libc']) ?? 'unknown',
    packageManager: pm?.key ?? null,
    immutableRoot: isImmutable(family),
    isRoot: kv.uid === '0',
    toolsDir: tools,
    commands,
    nodeVersion: kv.node || null,
  };
}

/** The server as the agent CLIs see it: where they run, the home folder they live in, and what was detected there. */
export async function server(): Promise<{ target: Target; home: string; d: RuntimeDetection }> {
  const target = hostTarget();
  const first = await detect(target);
  const home = agentHome(first.os.family);
  // Detected again from the real home only where that changes what is found (Node of a tools folder is the same either way).
  return { target, home, d: first };
}
