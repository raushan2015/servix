// Author: RAUSHAN KUMAR CHAUDHARY
import type { StoragePool, VmIso, VmNetwork, VmSnapshot } from '@servix/types';
import { AgentError } from '../http.js';
import { forgetXml } from './domains.js';
import { ensureUnattendedSnapshotFiles } from './unattended-media.js';
import { dumpxml, fields, table, unxml, virsh, vmName } from './virsh.js';

// ── Snapshots ──

export async function listSnapshots(domain?: string): Promise<(VmSnapshot & { vm: string })[]> {
  const domains = domain
    ? [vmName(domain)]
    : (await virsh(['list', '--all', '--name']))
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
  const out: (VmSnapshot & { vm: string })[] = [];
  for (const d of domains) {
    const current = (await virsh(['snapshot-current', d, '--name']).catch(() => '')).trim();
    for (const row of table(await virsh(['snapshot-list', d]).catch(() => ''))) {
      const [name, created, state] = row;
      if (!name) continue;
      // The snapshot XML embeds the whole <domain> (with the VM's own description): only look before it.
      // (Split on the <domain> element itself: the root is <domainsnapshot>, which also starts with "<domain".)
      const xml = (await dumpxml(['snapshot-dumpxml', d, name]).catch(() => '')).split(
        /<domain[\s>]/,
      )[0]!;
      const raw = /<description>([^<]*)<\/description>/.exec(xml)?.[1];
      const desc = raw == null ? null : unxml(raw);
      out.push({
        vm: d,
        name,
        createdAt: created
          ? new Date(
              created.replace(/^(\S+) (\S+) ([+-]\d{2})(\d{2})$/, '$1T$2$3:$4'),
            ).toISOString()
          : null,
        state: state ?? '',
        current: name === current,
        description: desc,
      });
    }
  }
  return out.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

export async function createSnapshot(domain: unknown, name: unknown, description: unknown) {
  const d = vmName(domain);
  const n = vmName(name);
  const desc =
    typeof description === 'string' && description.trim()
      ? ['--description', description.trim().slice(0, 500)]
      : [];
  await virsh(['snapshot-create-as', d, n, ...desc, '--atomic'], 600_000);
  forgetXml(d);
}

export async function revertSnapshot(domain: unknown, name: unknown) {
  const d = vmName(domain);
  const n = vmName(name);
  const snapXml = await dumpxml(['snapshot-dumpxml', d, n]).catch(() => '');
  await ensureUnattendedSnapshotFiles(d, snapXml);
  try {
    await virsh(['snapshot-revert', d, n], 600_000);
  } catch (e) {
    if (e instanceof Error && /requires force|--force/i.test(e.message)) {
      await virsh(['snapshot-revert', d, n, '--force'], 600_000);
    } else {
      throw e;
    }
  } finally {
    forgetXml(d);
  }
}

export async function deleteSnapshot(domain: unknown, name: unknown) {
  const d = vmName(domain);
  await virsh(['snapshot-delete', d, vmName(name)], 600_000);
  forgetXml(d);
}

// ── Networks ──

const networkAddress = (ip: string, prefix: number) => {
  const n = ip.split('.').reduce((a, o) => a * 256 + Number(o), 0);
  const masked = prefix === 0 ? 0 : Math.floor(n / 2 ** (32 - prefix)) * 2 ** (32 - prefix);
  return [24, 16, 8, 0].map((s) => Math.floor(masked / 2 ** s) % 256).join('.');
};

export async function listNetworks(): Promise<VmNetwork[]> {
  const rows = table(await virsh(['net-list', '--all']));
  return Promise.all(
    rows.map(async ([name, state, autostart]) => {
      const xml = await dumpxml(['net-dumpxml', name!]).catch(() => '');
      const ip = /<ip address="([^"]+)" (?:netmask="([^"]+)"|prefix="(\d+)")/.exec(xml);
      const prefix = ip
        ? ip[3]
          ? Number(ip[3])
          : ip[2]!
              .split('.')
              .reduce((a, o) => a + (Number(o).toString(2).match(/1/g)?.length ?? 0), 0)
        : null;
      return {
        name: name!,
        active: state === 'active',
        autostart: autostart === 'yes',
        bridge: /<bridge name="([^"]+)"/.exec(xml)?.[1] ?? null,
        forward:
          /<forward mode="([^"]+)"/.exec(xml)?.[1] ?? (/<forward\b/.test(xml) ? 'nat' : 'isolated'),
        subnet: ip && prefix != null ? `${networkAddress(ip[1]!, prefix)}/${prefix}` : null,
      };
    }),
  );
}

export async function networkAction(name: unknown, action: unknown) {
  const n = vmName(name);
  const cmd = {
    start: ['net-start', n],
    stop: ['net-destroy', n],
    'autostart-on': ['net-autostart', n],
    'autostart-off': ['net-autostart', n, '--disable'],
  }[String(action)];
  if (!cmd) throw new AgentError(400, 'INVALID_INPUT', 'Unknown network action');
  await virsh(cmd);
}

/** NAT network with DHCP on a /24 (e.g. 192.168.150.0/24). */
export async function createNetwork(
  name: unknown,
  subnet: unknown,
  write: (xml: string) => Promise<string>,
) {
  const n = vmName(name);
  const m =
    typeof subnet === 'string'
      ? /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.0\/24$/.exec(subnet.trim())
      : null;
  if (!m || m.slice(1).some((o) => Number(o) > 255))
    throw new AgentError(400, 'INVALID_INPUT', 'Subnet must look like 192.168.150.0/24');
  const base = `${m[1]}.${m[2]}.${m[3]}`;
  const xml = `<network><name>${n}</name><forward mode="nat"/><bridge stp="on" delay="0"/><ip address="${base}.1" netmask="255.255.255.0"><dhcp><range start="${base}.100" end="${base}.254"/></dhcp></ip></network>`;
  const file = await write(xml);
  await virsh(['net-define', file]);
  await virsh(['net-start', n]);
  await virsh(['net-autostart', n]);
}

export async function removeNetwork(name: unknown) {
  const n = vmName(name);
  await virsh(['net-destroy', n]).catch(() => undefined);
  await virsh(['net-undefine', n]);
}

// ── Storage pools & ISOs ──

export async function listPools(): Promise<StoragePool[]> {
  const rows = table(await virsh(['pool-list', '--all']).catch(() => ''));
  return Promise.all(
    rows.map(async ([name, state]) => {
      const [xml, info] = await Promise.all([
        dumpxml(['pool-dumpxml', name!]).catch(() => ''),
        virsh(['pool-info', name!, '--bytes']).then(fields, () => ({}) as Record<string, string>),
      ]);
      const n = (k: string) => Number(info[k]?.split(' ')[0]) || 0;
      return {
        name: name!,
        state: state ?? 'unknown',
        type: /<pool type="([^"]+)"/.exec(xml)?.[1] ?? null,
        path: /<target>\s*<path>([^<]+)<\/path>/.exec(xml)?.[1] ?? null,
        capacity: n('Capacity'),
        allocation: n('Allocation'),
        available: n('Available'),
      };
    }),
  );
}

export async function createPool(name: unknown, path: unknown) {
  const n = vmName(name);
  if (typeof path !== 'string' || !/^\/[\w./-]+$/.test(path) || path.includes('..'))
    throw new AgentError(400, 'INVALID_INPUT', 'Pool path must be an absolute folder path');
  await virsh(['pool-define-as', n, 'dir', '--target', path]);
  await virsh(['pool-build', n]).catch(() => undefined);
  await virsh(['pool-start', n]);
  await virsh(['pool-autostart', n]);
}

export async function poolAction(name: unknown, action: unknown) {
  const n = vmName(name);
  const cmd = {
    start: ['pool-start', n],
    stop: ['pool-destroy', n],
    refresh: ['pool-refresh', n],
    remove: ['pool-undefine', n],
  }[String(action)];
  if (!cmd) throw new AgentError(400, 'INVALID_INPUT', 'Unknown pool action');
  if (action === 'remove') await virsh(['pool-destroy', n]).catch(() => undefined);
  await virsh(cmd);
}

/** Volumes by pool; ISOs are volumes ending in .iso. */
export async function listVolumes(): Promise<
  { pool: string; name: string; path: string; capacity: number; allocation: number }[]
> {
  const pools = (await listPools()).filter((p) => p.state === 'active');
  const out: { pool: string; name: string; path: string; capacity: number; allocation: number }[] =
    [];
  for (const p of pools) {
    for (const [name, path] of table(await virsh(['vol-list', p.name]).catch(() => ''))) {
      if (!name || !path) continue;
      const info = fields(await virsh(['vol-info', '--bytes', path]).catch(() => ''));
      out.push({
        pool: p.name,
        name,
        path,
        capacity: Number(info.Capacity?.split(' ')[0]) || 0,
        allocation: Number(info.Allocation?.split(' ')[0]) || 0,
      });
    }
  }
  return out;
}

export async function listIsos(): Promise<VmIso[]> {
  return (await listVolumes())
    .filter((v) => v.name.toLowerCase().endsWith('.iso'))
    .map((v) => ({ name: v.name, pool: v.pool, path: v.path, size: v.capacity }));
}

export async function deleteVolume(pool: unknown, name: unknown) {
  if (typeof name !== 'string' || !/^[\w.-]{1,128}$/.test(name))
    throw new AgentError(400, 'INVALID_INPUT', 'Invalid volume name');
  await virsh(['vol-delete', name, '--pool', vmName(pool)]);
}
