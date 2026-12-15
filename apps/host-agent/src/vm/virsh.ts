// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { env } from '../env.js';
import { hostWhich } from '../host-fs.js';
import { AgentError } from '../http.js';

const exec = promisify(execFile);

/** Run virsh against the host's libvirt; stderr becomes a readable error. */
export async function virsh(args: string[], timeout = 30_000): Promise<string> {
  try {
    const { stdout } = await exec('virsh', ['-c', env.libvirtUri, ...args], {
      timeout,
      maxBuffer: 16 * 1024 * 1024,
    });
    return stdout;
  } catch (e) {
    const err = e as { stderr?: string; message: string; code?: string };
    if (err.code === 'ENOENT')
      throw new AgentError(501, 'VIRSH_MISSING', 'virsh is not installed in the host agent');
    const msg = (err.stderr ?? err.message).replace(/^error: /gm, '').trim();
    if (
      /Failed to connect socket|No such file or directory.*libvirt-sock|Connection refused/i.test(
        msg,
      )
    ) {
      throw new AgentError(503, 'LIBVIRT_UNAVAILABLE', 'libvirt is not running on this server');
    }
    throw new AgentError(400, 'VIRSH_ERROR', msg.split('\n').slice(0, 3).join(' '));
  }
}

let cached: {
  at: number;
  available: boolean;
  version: string | null;
  reason: string | null;
} | null = null;

/** Is libvirt reachable? (cached 30 s) */
export async function libvirtStatus() {
  if (cached && Date.now() - cached.at < 30_000) return cached;
  try {
    const out = await virsh(['version'], 5000);
    const v =
      /Running hypervisor:\s*(.+)/.exec(out)?.[1]?.trim() ??
      /library:\s*(.+)/i.exec(out)?.[1]?.trim() ??
      null;
    cached = { at: Date.now(), available: true, version: v, reason: null };
  } catch (e) {
    let reason = e instanceof Error ? e.message : String(e);
    if (e instanceof AgentError && e.code === 'VIRSH_MISSING') {
      const [hasKvm, hostVirsh] = await Promise.all([
        access('/dev/kvm').then(() => true, () => false),
        hostWhich('virsh').catch(() => null),
      ]);
      if (!hasKvm) {
        reason = '/dev/kvm is not available on this host (enable virtualization or nested virtualization on your provider/BIOS)';
      } else if (hostVirsh) {
        reason = 'virsh is installed on the host, but the host agent container cannot reach the libvirt socket';
      } else {
        reason = 'libvirt / virsh is not installed on this server — install KVM and libvirt from Server Tools';
      }
    }
    cached = {
      at: Date.now(),
      available: false,
      version: null,
      reason,
    };
  }
  return cached;
}
export const resetLibvirtStatus = () => {
  cached = null;
};

/** Domain / snapshot / pool names as libvirt accepts them. */
export const vmName = (v: unknown): string => {
  if (typeof v !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(v))
    throw new AgentError(400, 'INVALID_INPUT', 'Names: letters, digits, . _ - (max 63)');
  return v;
};

/** A *-dumpxml command with attribute quotes normalised to double quotes. */
export async function dumpxml(args: string[]): Promise<string> {
  return (await virsh(args)).replace(/='([^']*)'/g, '="$1"');
}

/** Hand virsh a definition as a file: `define` by default, or another command that ends in a file (update-device …). */
export async function defineXml(xml: string, cmd: string[] = ['define']): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'vm-'));
  try {
    await writeFile(join(dir, 'domain.xml'), xml);
    await virsh([...cmd, join(dir, 'domain.xml')]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Decode the five XML entities in element text. */
export const unxml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/** "key: value" blocks (dominfo, pool-info, net-info). */
export function fields(out: string): Record<string, string> {
  const r: Record<string, string> = {};
  for (const line of out.split('\n')) {
    const m = /^([^:]+):\s*(.*)$/.exec(line.trim());
    if (m) r[m[1]!.trim()] = m[2]!.trim();
  }
  return r;
}

/** Whitespace table output (list --details) → rows after the dashed header. */
export function table(out: string): string[][] {
  const lines = out.split('\n');
  const dash = lines.findIndex((l) => /^-{3,}/.test(l.trim()));
  return lines
    .slice(dash + 1)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(/\s{2,}/));
}

const UNIT: Record<string, number> = {
  B: 1,
  bytes: 1,
  KiB: 1024,
  MiB: 1024 ** 2,
  GiB: 1024 ** 3,
  TiB: 1024 ** 4,
  KB: 1000,
  MB: 1000 ** 2,
  GB: 1000 ** 3,
  TB: 1000 ** 4,
};
/** "12.50 GiB" → bytes */
export function size(v: string | undefined): number {
  const m = /([\d.]+)\s*([A-Za-z]+)/.exec(v ?? '');
  return m ? Math.round(Number(m[1]) * (UNIT[m[2]!] ?? 1)) : 0;
}
