// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmTask } from '@servix/types';
import { hostCmdOk } from '../host-cmd.js';
import { AgentError } from '../http.js';
import { forgetXml, parseDevices, type DiskDevice } from './domains.js';
import { listVolumes } from './resources.js';
import { startTask } from './tasks.js';
import { defineXml, dumpxml, table, virsh, vmName } from './virsh.js';
import { withoutAgentStart } from './autostart.js';

const bad = (message: string, code = 'INVALID_INPUT') => new AgentError(400, code, message);

/** Disks and CD drives as the saved definition has them (what the VM starts with next time). */
const devices = async (name: string): Promise<DiskDevice[]> =>
  parseDevices(await dumpxml(['dumpxml', '--inactive', name]));

/** Drive names the running machine has right now (empty when it is off). */
async function runningTargets(name: string): Promise<Set<string>> {
  if (!(await isLive(name))) return new Set();
  return new Set(parseDevices(await dumpxml(['dumpxml', name])).map((d) => d.target));
}

async function isLive(name: string): Promise<boolean> {
  const state = (await virsh(['domstate', name])).trim();
  return state === 'running' || state === 'paused';
}

const gb = (v: unknown, what: string): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 65536)
    throw bad(`${what} must be a whole number of GB between 1 and 65536`);
  return n;
};

/** First free drive name on a bus: vda, vdb… for virtio, sda, sdb… otherwise (SATA and SCSI share the sd names). */
function freeTarget(devs: DiskDevice[], bus: string): string {
  const prefix = bus === 'virtio' ? 'vd' : 'sd';
  const used = new Set(devs.map((d) => d.target));
  const target = [...'abcdefghijklmnopqrstuvwxyz']
    .map((l) => `${prefix}${l}`)
    .find((t) => !used.has(t));
  if (!target) throw bad('This VM has no free drive slot left');
  return target;
}

/**
 * A change on a running VM is made on the running machine and in its saved
 * definition. When the machine cannot take it while running (no hot-plug on
 * that bus), it is saved only and takes effect at the next full shutdown and start.
 */
async function apply(name: string, args: string[], timeout = 60_000): Promise<{ live: boolean }> {
  if (!(await isLive(name))) {
    await virsh([...args, '--config'], timeout);
    return { live: true };
  }
  try {
    await virsh([...args, '--live', '--config'], timeout);
    return { live: true };
  } catch {
    await virsh([...args, '--config'], timeout);
    return { live: false };
  }
}

/** Create a new empty disk in the pool of the VM's first disk (or the given pool) and attach it. */
export async function addDisk(
  nameRaw: unknown,
  sizeRaw: unknown,
  poolRaw?: unknown,
): Promise<{ target: string; live: boolean }> {
  const name = vmName(nameRaw);
  const size = gb(sizeRaw, 'Disk size');
  const devs = await devices(name);
  const first = devs.find((d) => d.device === 'disk');
  const bus = first?.bus ?? 'virtio';
  // A name still held by the running machine (a disk removed "at the next start") is not free yet.
  const target = freeTarget(
    [
      ...devs,
      ...[...(await runningTargets(name))].map((t) => ({
        device: 'disk' as const,
        target: t,
        bus,
        source: null,
      })),
    ],
    bus,
  );
  const pool = poolRaw
    ? vmName(poolRaw)
    : (first?.source ? (await virsh(['vol-pool', first.source]).catch(() => '')).trim() : '') ||
      'default';
  // A disk that was detached earlier and kept may still own the obvious file name.
  const taken = new Set(table(await virsh(['vol-list', pool])).map((row) => row[0]));
  let volume = `${name}-${target}.qcow2`;
  for (let n = 2; taken.has(volume); n++) volume = `${name}-${target}-${n}.qcow2`;
  await virsh(['vol-create-as', pool, volume, `${size}G`, '--format', 'qcow2'], 120_000);
  try {
    const path = (await virsh(['vol-path', volume, '--pool', pool])).trim();
    const { live } = await apply(name, [
      'attach-disk',
      name,
      path,
      target,
      '--driver',
      'qemu',
      '--subdriver',
      'qcow2',
      '--targetbus',
      bus,
    ]);
    return { target, live };
  } catch (e) {
    await virsh(['vol-delete', volume, '--pool', pool]).catch(() => undefined);
    throw e;
  } finally {
    forgetXml(name);
  }
}

/** Make a disk larger (never smaller: that would cut off data). The guest still has to grow its partition and file system. */
export async function resizeDisk(
  nameRaw: unknown,
  targetRaw: unknown,
  sizeRaw: unknown,
): Promise<{ ok: true }> {
  const name = vmName(nameRaw);
  const size = gb(sizeRaw, 'New size');
  const disk = (await devices(name)).find((d) => d.device === 'disk' && d.target === targetRaw);
  if (!disk?.source) throw new AgentError(404, 'NOT_FOUND', 'Disk not found');
  // A disk the running machine holds is resized through it; any other one (VM off, or added for the next start) in its storage pool.
  const live = (await runningTargets(name)).has(disk.target);
  const info = live
    ? await virsh(['domblkinfo', name, disk.target])
    : await virsh(['vol-info', '--bytes', disk.source]).catch(() => '');
  const current = Number(/Capacity:\s*(\d+)/.exec(info)?.[1] ?? 0);
  if (current && size * 1024 ** 3 <= current)
    throw bad(
      `The disk is ${(current / 1024 ** 3).toFixed(current % 1024 ** 3 ? 1 : 0)} GB already; enter a larger size (disks cannot be made smaller)`,
    );
  if (live) await virsh(['blockresize', name, disk.target, `${size}G`], 120_000);
  // A disk file outside every storage pool is resized with qemu-img on the server itself.
  else
    await virsh(['vol-resize', disk.source, `${size}G`], 120_000).catch(() =>
      hostCmdOk(['qemu-img', 'resize', disk.source!, `${size}G`], 120_000),
    );
  forgetXml(name);
  return { ok: true };
}

/** Detach a disk; optionally delete its file. */
export async function removeDisk(
  nameRaw: unknown,
  targetRaw: unknown,
  deleteFile: boolean,
): Promise<{ live: boolean; deleted: boolean }> {
  const name = vmName(nameRaw);
  const disk = (await devices(name)).find((d) => d.device === 'disk' && d.target === targetRaw);
  if (!disk) throw new AgentError(404, 'NOT_FOUND', 'Disk not found');
  const held = (await runningTargets(name)).has(disk.target);
  let live = held
    ? (await apply(name, ['detach-disk', name, disk.target])).live
    : (await virsh(['detach-disk', name, disk.target, '--config']), true);
  // Unplugging from a running machine is a request its system has to answer. One that does not (no system
  // installed yet, or one that is hung) keeps the disk until the next start — and then the file is still in use.
  for (let tries = 0; held && live && (await runningTargets(name)).has(disk.target); tries++) {
    if (tries === 5) live = false;
    else await new Promise((r) => setTimeout(r, 1000));
  }
  forgetXml(name);
  // While the running machine still holds the disk, its file must stay.
  if (!deleteFile || !disk.source || !live) return { live, deleted: false };
  await virsh(['vol-delete', disk.source], 120_000).catch((e: unknown) => {
    throw new AgentError(
      400,
      'FILE_KEPT',
      `The disk was detached, but its file ${disk.source} could not be deleted: ${e instanceof Error ? e.message : e}`,
    );
  });
  return { live, deleted: true };
}

/** Put an ISO from a storage pool into the VM's CD drive (adding a drive when it has none), or eject (no path). */
export async function setMedia(nameRaw: unknown, isoRaw: unknown): Promise<{ live: boolean }> {
  const name = vmName(nameRaw);
  const iso = typeof isoRaw === 'string' && isoRaw ? isoRaw : null;
  if (iso && !(await listVolumes()).some((v) => v.path === iso))
    throw bad('The ISO must be a file in a storage location');
  const devs = await devices(name);
  const cd = devs.find((d) => d.device === 'cdrom');
  try {
    if (cd) {
      if (!iso && !cd.source) return { live: true };
      return await apply(
        name,
        iso
          ? ['change-media', name, cd.target, iso, '--update']
          : ['change-media', name, cd.target, '--eject'],
      );
    }
    if (!iso) return { live: true };
    return await apply(name, [
      'attach-disk',
      name,
      iso,
      freeTarget(devs, 'sata'),
      '--type',
      'cdrom',
      '--mode',
      'readonly',
      '--targetbus',
      'sata',
    ]);
  } finally {
    forgetXml(name);
  }
}

/**
 * A full, independent copy of a VM that is shut down: every disk is copied in
 * its storage pool, and the copy gets its own name, identity and network address.
 */
export async function cloneVm(nameRaw: unknown, newRaw: unknown): Promise<VmTask> {
  const name = vmName(nameRaw);
  const clone = vmName(newRaw);
  const existing = (await virsh(['list', '--all', '--name'])).split('\n').map((l) => l.trim());
  if (existing.includes(clone))
    throw new AgentError(409, 'EXISTS', `A VM called ${clone} already exists`);
  if (await isLive(name))
    throw new AgentError(
      409,
      'VM_RUNNING',
      'Shut the VM down first: a running disk cannot be copied safely',
    );
  const disks = (await devices(name)).filter((d) => d.device === 'disk' && d.source);
  const taken = new Set((await listVolumes()).map((v) => v.path));

  return startTask('vm-clone', `Clone ${name} to ${clone}`, async (update) => {
    let xml = await dumpxml(['dumpxml', '--inactive', '--security-info', name]);
    const made: string[] = [];
    try {
      for (const [i, d] of disks.entries()) {
        update(Math.round((i / (disks.length + 1)) * 90) + 5, `Copying disk ${d.target}`);
        const ext = /\.[A-Za-z0-9]+$/.exec(d.source!)?.[0] ?? '.qcow2';
        const dir = d.source!.slice(0, d.source!.lastIndexOf('/') + 1);
        let volume = `${clone}${i ? `-${d.target}` : ''}${ext}`;
        for (let n = 2; taken.has(`${dir}${volume}`); n++)
          volume = `${clone}${i ? `-${d.target}` : ''}-${n}${ext}`;
        await virsh(['vol-clone', d.source!, volume], 6 * 60 * 60_000);
        const pool = (await virsh(['vol-pool', d.source!])).trim();
        const path = (await virsh(['vol-path', volume, '--pool', pool])).trim();
        made.push(path);
        xml = xml.replace(`<source file="${d.source}"`, `<source file="${path}"`);
      }
      update(95, 'Defining the copy');
      xml = xml
        .replace(/<name>[^<]*<\/name>/, `<name>${clone}</name>`)
        .replace(/\s*<uuid>[^<]*<\/uuid>/, '')
        .replace(/\s*<mac address="[^"]*"\/>/g, '')
        // The copy gets its own firmware settings file (UEFI VMs); libvirt creates it from the template.
        .replace(/\s*<nvram\b[^>]*>[^<]*<\/nvram>/, '')
        .replace(/\s*<nvram\b[^>]*\/>/, '');
      await defineXml(withoutAgentStart(xml));
    } catch (e) {
      for (const path of made) await virsh(['vol-delete', path]).catch(() => undefined);
      throw e;
    }
    return `${clone} created`;
  });
}
