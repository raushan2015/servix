// Author: RAUSHAN KUMAR CHAUDHARY
import { access } from 'node:fs/promises';
import type { VmTask } from '@servix/types';
import { AgentError } from '../http.js';
import { setAutostart } from './autostart.js';
import { createOptions } from './create-options.js';
import { domainXml, type DiskSpec, type DomainSpec } from './domain-xml.js';
import { clearUserStopped, forgetXml, osFamily, pinUsbPorts, wasUserStopped } from './domains.js';
import { listVolumes } from './resources.js';
import { fetchIso } from './iso.js';
import { startTask } from './tasks.js';
import { resolveIsoUrl, template } from './templates.js';
import { UNATTENDED, unattendedUsers } from './unattended.js';
import { cleanupUnattended, prepareUnattended } from './unattended-media.js';
import { defineXml, virsh, vmName } from './virsh.js';
import { bad, hardware, int, isoOf, type ExtraDisk, type HardwareInput } from './vm-spec.js';

export interface CreateVmInput extends HardwareInput {
  name: unknown;
  description?: unknown;
  template?: unknown;
  /** From ISO: an .iso volume path in a pool. */
  isoPath?: unknown;
  /** Import: an existing disk volume path to boot from (no new disk). */
  importPath?: unknown;
  diskGb?: unknown;
  pool?: unknown;
  autostart?: unknown;
  start?: unknown;
  /** Install the template's system by itself; `password` becomes root's. */
  unattended?: unknown;
}

/** Make the new disks a VM is given beside its first one; returns them, or removes what was made and throws. */
export async function makeDisks(name: string, extra: ExtraDisk[], taken: Set<string>): Promise<{ disks: DiskSpec[]; made: string[] }> {
  const disks: DiskSpec[] = [];
  const made: string[] = [];
  try {
    for (const x of extra) {
      if (x.source === 'kept') continue;
      if (x.source !== 'new') {
        disks.push({ path: x.path, kind: x.source, format: x.source === 'device' || !x.path.endsWith('.qcow2') ? 'raw' : 'qcow2', bus: x.bus, cache: x.cache });
        continue;
      }
      let volume = `${name}-disk2.qcow2`;
      for (let n = 2; taken.has(`${x.pool}/${volume}`); n++) volume = `${name}-disk${n}.qcow2`;
      taken.add(`${x.pool}/${volume}`);
      await virsh(['vol-create-as', x.pool, volume, `${x.sizeGb}G`, '--format', 'qcow2'], 120_000);
      const path = (await virsh(['vol-path', volume, '--pool', x.pool])).trim();
      made.push(path);
      disks.push({ path, kind: 'file', format: 'qcow2', bus: x.bus, cache: x.cache });
    }
  } catch (e) {
    await removeVolumes(made);
    throw e;
  }
  return { disks, made };
}
export const removeVolumes = async (paths: string[]) => {
  for (const p of paths) await virsh(['vol-delete', p]).catch(() => undefined);
};

/** Validate, then create the disk and define (optionally start) the VM in the background. */
export async function createVm(input: CreateVmInput): Promise<VmTask> {
  const name = vmName(input.name);
  const existing = (await virsh(['list', '--all', '--name'])).split('\n').map((l) => l.trim());
  if (existing.includes(name))
    throw new AgentError(409, 'EXISTS', `A VM called ${name} already exists`);
  const t =
    typeof input.template === 'string' && input.template ? template(input.template) : undefined;
  if (input.template && !t) throw bad('Unknown template');
  const diskGb = int(input.diskGb, 1, 64 * 1024, t?.diskGb ?? 20, 'Disk (GB)');
  const pool = vmName(input.pool ?? 'default');
  const volumes = await listVolumes();
  const iso = isoOf(input.isoPath, volumes, 'The ISO');
  const importDisk = isoOf(input.importPath, volumes, 'The disk to import');
  const drivers = isoOf(input.driversIsoPath, volumes, 'The drivers ISO');
  // Installed by itself: root's password is asked for, and an ISO that is not on the server yet is fetched first.
  const password = input.unattended && typeof input.unattended === 'object' ? (input.unattended as { password?: unknown }).password : undefined;
  const unattended = input.unattended != null && input.unattended !== false;
  if (unattended) {
    if (!t || !(t.key in UNATTENDED)) throw bad(`${t?.name ?? 'This system'} cannot be installed by itself — create the VM and walk through its installer`);
    if (importDisk) throw bad('A disk that is imported is not installed');
    if (typeof password !== 'string' || password.length < 8 || password.length > 128 || /[\r\n]/.test(password)) throw bad('Password: 8 to 128 characters');
    if (!iso && !t.isoUrl) throw bad(`Put the ${t.name} ISO in a storage location first`);
  }
  if (!iso && !importDisk && !unattended)
    throw new AgentError(
      400,
      'NEEDS_ISO',
      t
        ? `Download or upload the ${t.name} ISO to a storage location first`
        : 'Pick an ISO or a disk to import',
    );
  const description =
    typeof input.description === 'string'
      ? input.description.trim().slice(0, 200)
      : (t?.description ?? '');
  // Without a template, guess the OS from the ISO / disk file name ("alpine-virt-3.20.3-x86_64.iso").
  // An imported disk says more about the system than the ISO beside it (often a cloud-init seed).
  const media = (importDisk ?? iso ?? '')
    .split('/')
    .pop()!
    .replace(/\.(iso|qcow2|img|raw)$/i, '');
  const family = t?.osFamily ?? osFamily(media || null, name);
  const windows = family === 'windows';
  const kvm = await access('/dev/kvm').then(
    () => true,
    () => false,
  );
  // An install by itself runs the VM twice (the installer, then the system): both runs have the same network card.
  const hw = await hardware(input, { host: await createOptions(), template: t, windows, kvm, fixMac: unattended, edit: false, volumes });
  const { diskBus, diskCache, extraDisks, ...rest } = hw;
  const spec: Omit<DomainSpec, 'disks' | 'cdroms'> = {
    ...rest,
    name,
    description,
    osinfo: t?.osinfo ?? `http://servix.local/${family}/${media || family}`,
  };
  const cds = (first: string | null) => [...(first ? [{ path: first }] : []), ...(drivers ? [{ path: drivers }] : [])];
  const taken = new Set(volumes.map((v) => `${v.pool}/${v.name}`));

  if (unattended) {
    // The recipes install onto /dev/vda and start from its first sector.
    if (spec.firmware !== 'bios' || diskBus !== 'virtio') throw bad('Installing by itself needs BIOS firmware and a virtio disk — leave "Machine and start" and "Disks" as they are');
    return startTask('vm-create', `Create VM ${name}`, async (update) => {
      let isoPath = iso;
      if (!isoPath) {
        update(1, `Downloading the ${t!.name} ISO`);
        isoPath = (await fetchIso(await resolveIsoUrl(t!), pool, (p, m) => update(p == null ? null : Math.round(p * 0.3), m))).path;
      }
      update(32, 'Creating disk');
      await virsh(['vol-create-as', pool, `${name}.qcow2`, `${diskGb}G`, '--format', 'qcow2'], 120_000);
      const path = (await virsh(['vol-path', `${name}.qcow2`, '--pool', pool])).trim();
      // Who signs in, and with which password, is kept with the VM: its page shows both again.
      const users = unattendedUsers(t!.key);
      const { disks: extra, made } = await makeDisks(name, extraDisks, taken);
      const whole: DomainSpec = { ...spec, login: { users, password: password as string }, cdroms: cds(isoPath), disks: [{ path, kind: 'file', format: 'qcow2', bus: diskBus, cache: diskCache }, ...extra] };
      try {
        clearUserStopped(name);
        await defineXml(domainXml(whole));
        update(36, 'Preparing the installer');
        const install = await prepareUnattended({ name, template: t!.key, iso: isoPath, password: password as string });
        // One run of the VM that is defined, started from the installer: when it ends, the VM is as it was defined.
        const uuid = (await virsh(['domuuid', name])).trim();
        await defineXml(domainXml({ ...whole, uuid, install }), ['create']);
      } catch (e) {
        await cleanupUnattended(name);
        await virsh(['undefine', name, '--nvram']).catch(() => undefined);
        await virsh(['vol-delete', `${name}.qcow2`, '--pool', pool]).catch(() => undefined);
        await removeVolumes(made);
        throw e;
      }
      const began = Date.now();
      for (;;) {
        await new Promise((r) => setTimeout(r, 10_000));
        const min = Math.floor((Date.now() - began) / 60_000);
        if ((await virsh(['domstate', name])).trim() === 'shut off') break;
        if (min >= 120) throw new Error(`${t!.name} did not finish installing in two hours. ${name} is left running — its screen shows where the installer stands.`);
        update(Math.min(95, 40 + min * 2), `Installing ${t!.name} by itself — ${min} min so far. The VM's screen shows the installer.`);
      }
      forgetXml(name);
      // Keep /var/lib/libvirt/servix-install/<name> until undefineVm so any snapshot taken during the install run can still revert.
      if (input.autostart === true) await setAutostart(name, true);
      if (wasUserStopped(name)) {
        return `${name} stopped before the installer finished`;
      }
      if (input.start !== false) {
        update(97, 'Starting VM');
        await pinUsbPorts(name);
        await virsh(['start', name], 120_000);
        forgetXml(name);
      }
      return `${name} installed — sign in as ${users.join(' or ')} with the password you gave`;
    });
  }

  return startTask('vm-create', `Create VM ${name}`, async (update) => {
    let disk = importDisk;
    if (!disk) {
      update(10, 'Creating disk');
      await virsh(
        ['vol-create-as', pool, `${name}.qcow2`, `${diskGb}G`, '--format', 'qcow2'],
        120_000,
      );
      disk = (await virsh(['vol-path', `${name}.qcow2`, '--pool', pool])).trim();
    }
    const dropFirst = () => (importDisk ? Promise.resolve() : virsh(['vol-delete', `${name}.qcow2`, '--pool', pool]).then(() => undefined, () => undefined));
    let made: string[] = [];
    try {
      if (extraDisks.length) update(30, 'Creating the other disks');
      const more = await makeDisks(name, extraDisks, taken);
      made = more.made;
      update(50, 'Defining VM');
      await defineXml(
        domainXml({
          ...spec,
          cdroms: cds(iso),
          disks: [{ path: disk, kind: 'file', format: importDisk && !importDisk.endsWith('.qcow2') ? 'raw' : 'qcow2', bus: diskBus, cache: diskCache }, ...more.disks],
        }),
      );
    } catch (e) {
      await dropFirst();
      await removeVolumes(made);
      throw e;
    }
    if (input.autostart === true) await setAutostart(name, true);
    if (input.start !== false) {
      update(80, 'Starting VM');
      // The VM stays as it was made: what kept it from starting can be changed with Edit VM.
      await pinUsbPorts(name)
        .then(() => virsh(['start', name], 120_000))
        .catch((e: Error) => {
          throw new AgentError(500, 'VM_START_FAILED', `${name} was created but did not start: ${e.message}. Change it with Edit VM, or delete it.`);
        });
    }
    return `${name} created`;
  });
}
