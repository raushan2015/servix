import { engineJson } from '../../docker/engine.js';
import { env } from '../../env.js';
import { allocationKey, pathAbsent } from '../isolation/workspace.js';
import { join } from 'node:path';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import type { ComputeCgroupManager } from '../cgroups/cgroup-manager.js';

function dockerArgs(args: string[]) {
  return ['docker', '--host', 'unix://' + env.dockerSocket, ...args];
}

export const dockerCommand = (args: string[], timeout?: number) => hostCmd(dockerArgs(args), timeout);
export const dockerCommandOk = (args: string[], timeout?: number) => hostCmdOk(dockerArgs(args), timeout);

export interface ContainerInspection {
  Id: string;
  State: { Status: string; Running: boolean; Pid: number; ExitCode: number };
  Config: { Labels: Record<string, string>; Env: string[]; User: string };
  HostConfig: {
    CgroupParent: string; NanoCpus: number; Memory: number; MemorySwap: number; PidsLimit: number;
    NetworkMode: string; ReadonlyRootfs: boolean; Privileged: boolean; CapDrop: string[]; SecurityOpt: string[];
    Tmpfs: Record<string, string>;
  };
  Mounts: { Type: string; Source: string; Destination: string; RW: boolean }[];
}

export async function inspectContainer(ref: string, allocationId: string): Promise<ContainerInspection | null> {
  const result = await dockerCommand(['container', 'inspect', ref], 20_000);
  if (result.code !== 0) {
    if (/No such (object|container):/i.test(result.err)) return null;
    throw new Error('Docker container inspection unavailable');
  }
  const [info] = JSON.parse(result.out) as ContainerInspection[];
  if (!info || !/^[a-f0-9]{64}$/.test(info.Id) || info.Config.Labels?.['servix.compute.allocation'] !== allocationId) {
    throw new Error('Container ownership mismatch');
  }
  return info;
}

export function containerCgroup(info: ContainerInspection, groups: ComputeCgroupManager) {
  if (info.HostConfig.CgroupParent === groups.systemdSliceName) {
    return join('/sys/fs/cgroup/servix.slice', groups.systemdSliceName, `docker-${info.Id}.scope`);
  }
  if (info.HostConfig.CgroupParent !== groups.cgroupfsBaseDir.slice('/sys/fs/cgroup'.length)) throw new Error('Unexpected container cgroup parent');
  return join(groups.cgroupfsBaseDir, info.Id);
}

export async function removeContainer(ref: string, allocationId: string) {
  const info = await inspectContainer(ref, allocationId);
  if (!info) return true;
  await dockerCommand(['rm', '-f', '-v', info.Id], 10000);
  return await inspectContainer(info.Id, allocationId) === null;
}

/** Only inspect containers carrying our allocation label and the driver's reserved name prefix. */
export async function discoverContainers(prefix: string, groups: ComputeCgroupManager) {
  if (await pathAbsent(env.dockerSocket)) {
    // A missing socket on a Docker-capable host cannot certify absence (live-restore).
    if (!await pathAbsent('/var/lib/docker') || !await pathAbsent('/usr/bin/dockerd')) throw new Error('Docker inventory unavailable');
    return [];
  }
  const filters = encodeURIComponent(JSON.stringify({ label: ['servix.compute.allocation'], name: ['^/' + prefix] }));
  const candidates = await engineJson<{ Id: string; Names: string[]; Labels: Record<string, string> }[]>('GET', '/containers/json?all=1&filters=' + filters);
  const containers = [];
  for (const item of candidates) {
    const id = allocationKey(item.Labels['servix.compute.allocation']);
    if (!item.Names.some(n => n === '/' + prefix + id || (prefix === 'servix-compute-diag-' && n === '/' + prefix + id.slice(0,12)))) continue;
    const info = await inspectContainer(item.Id, id);
    if (info && [groups.systemdSliceName, groups.cgroupfsBaseDir.slice('/sys/fs/cgroup'.length)].includes(info.HostConfig.CgroupParent)) {
      containers.push({ id, info });
    }
  }
  return containers;
}
