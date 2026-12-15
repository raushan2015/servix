// Author: RAUSHAN KUMAR CHAUDHARY
import { gzipSync } from 'node:zlib';
import { AgentError } from '../http.js';
import { hostCmd, hostCmdOk } from '../host-cmd.js';
import { cpio } from './cpio.js';
import type { DomainSpec } from './domain-xml.js';
import { unattendedPlan } from './unattended.js';

/** Where the files of an install under way are kept on the server: the installer's kernel, its initrd with the answers, the small second disk. */
const ROOT = '/var/lib/libvirt/servix-install';
const dirOf = (name: string) => `${ROOT}/${name}`;

// A server that is still writing a 2 GB ISO it has just fetched answers slowly: every step here is given five minutes.

/** A file on the server with this content; it travels on standard input, never on a command line. */
const write = (path: string, content: Buffer | string, mode = '600') =>
  hostCmdOk(['sh', '-c', 'umask 077 && mkdir -p "$(dirname "$1")" && base64 -d > "$1" && chmod "$2" "$1"', 'write', path, mode], 300_000, Buffer.from(content).toString('base64'));

/** What the services Alpine's live system starts by itself are, when an overlay is there (it then starts only what the overlay names). */
const ALPINE_OVERLAY = `set -e
cd "$1"
mkdir -p etc/runlevels/sysinit etc/runlevels/boot etc/runlevels/default
for s in devfs dmesg mdev hwdrivers modloop; do ln -sf /etc/init.d/$s etc/runlevels/sysinit/$s; done
for s in modules sysctl hostname bootmisc syslog; do ln -sf /etc/init.d/$s etc/runlevels/boot/$s; done
ln -sf /etc/init.d/local etc/runlevels/default/local
find etc -type d -exec chmod 755 {} +
chmod 755 etc/local.d/*.start
mkdir -p "$2"
tar -czf "$2/servix.apkovl.tar.gz" --owner=0 --group=0 etc`;

/**
 * Everything one unattended install needs, made on the server: the installer's kernel and initrd taken out of
 * the ISO, the answers placed behind the initrd or on a small second disk. The password is turned into a hash
 * first; nothing written holds the password itself. Returns what the VM's install run is started with.
 */
export async function prepareUnattended(o: { name: string; template: string; iso: string; password: string }): Promise<NonNullable<DomainSpec['install']>> {
  const dir = dirOf(o.name);
  const hash = (await hostCmdOk(['openssl', 'passwd', '-6', '-stdin'], 15_000, `${o.password}\n`)).trim();
  if (!hash.startsWith('$6$')) throw new AgentError(422, 'COMMAND_FAILED', 'openssl could not prepare the password');
  await cleanupUnattended(o.name);
  await hostCmdOk(['sh', '-c', 'mkdir -p "$1/iso" && chmod 711 "$1" && mount -o loop,ro "$2" "$1/iso"', 'mount', dir, o.iso], 300_000);
  try {
    const label = (await hostCmd(['blkid', '-o', 'value', '-s', 'LABEL', o.iso])).out.trim();
    const plan = await unattendedPlan(o.template, {
      hostname: o.name.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'vm',
      hash,
      label,
      exists: async (p) => (await hostCmd(['test', '-e', `${dir}/iso${p}`])).code === 0,
    });
    let kernel: string | null = null;
    let initrd: string | null = null;
    if (plan.boot) {
      kernel = `${dir}/vmlinuz`;
      initrd = `${dir}/initrd`;
      const copied = await hostCmd(['sh', '-c', 'cp "$1" "$3" && cp "$2" "$4" && chmod 600 "$3" "$4"', 'copy', `${dir}/iso${plan.boot.kernel}`, `${dir}/iso${plan.boot.initrd}`, kernel, initrd], 300_000);
      if (copied.code !== 0) throw new AgentError(422, 'NOT_THIS_SYSTEM', 'That ISO is not the installer this template installs by itself — pick the ISO the template downloads, or turn "Install by itself" off.');
      if (Object.keys(plan.initrdFiles).length) {
        // A second archive behind the installer's own: the kernel unpacks both into the installer's file system.
        await write(`${dir}/answers.cpio.gz`, gzipSync(cpio(plan.initrdFiles)));
        await hostCmdOk(['sh', '-c', 'cat "$1" >> "$2" && rm -f "$1"', 'append', `${dir}/answers.cpio.gz`, initrd], 300_000);
      }
    }
    let seed: string | null = null;
    if (plan.seed) {
      const overlay = plan.seed.label === 'APKOVL';
      for (const [path, text] of Object.entries(plan.seed.files)) await write(`${dir}/${overlay ? 'overlay' : 'seed'}/${path}`, text);
      if (overlay) await hostCmdOk(['sh', '-c', ALPINE_OVERLAY, 'overlay', `${dir}/overlay`, `${dir}/seed`], 30_000);
      seed = `${dir}/seed.img`;
      await hostCmdOk(['sh', '-c', 'umask 077 && truncate -s 8M "$1"', 'seed', seed]);
      await hostCmdOk(['mkfs.vfat', '-n', plan.seed.label, seed], 30_000);
      await hostCmdOk(['sh', '-c', 'mkdir -p "$1/mnt" && mount -o loop "$2" "$1/mnt" && cp -r "$1/seed/." "$1/mnt/" && umount "$1/mnt" && rm -rf "$1/mnt" "$1/seed" "$1/overlay"', 'fill', dir, seed], 300_000);
    }
    return { kernel, initrd, cmdline: plan.boot?.cmdline ?? null, seed };
  } catch (e) {
    await cleanupUnattended(o.name);
    throw e;
  } finally {
    await hostCmd(['sh', '-c', 'umount "$1/iso" 2>/dev/null; rmdir "$1/iso" 2>/dev/null; true', 'unmount', dir], 60_000);
  }
}

/** The files of an install that has ended (or never began). */
export async function cleanupUnattended(name: string): Promise<void> {
  await hostCmd(['sh', '-c', 'umount "$1/iso" 2>/dev/null; umount "$1/mnt" 2>/dev/null; rm -rf "$1"', 'cleanup', dirOf(name)], 60_000);
}

/**
 * If a snapshot was taken while the VM was still running its install boot (which attaches
 * `/var/lib/libvirt/servix-install/<name>/seed.img` as a read-only second disk), ensure that
 * `seed.img` exists on disk before `virsh snapshot-revert` runs so libvirt can open the backing file.
 */
export async function ensureUnattendedSnapshotFiles(name: string, snapXml: string): Promise<void> {
  const dir = dirOf(name);
  const seed = `${dir}/seed.img`;
  if (!snapXml.includes(seed)) return;
  await hostCmd(
    [
      'sh',
      '-c',
      'if [ ! -e "$2" ]; then umask 077 && mkdir -p "$1" && chmod 711 "$1" && truncate -s 8M "$2" && (mkfs.vfat -n SEED "$2" >/dev/null 2>&1 || true); fi',
      'seed',
      dir,
      seed,
    ],
    30_000,
  );
}
