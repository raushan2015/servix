// Author: RAUSHAN KUMAR CHAUDHARY
import type { DockerSummary } from '@servix/types';
import { processStartedAt } from '../collectors/processes.js';
import { engineJson } from './engine.js';
import { listNetworks, usageTotals } from './resources.js';
import { listStacks } from './stacks.js';

/** Header tiles + engine card. */
export async function dockerSummary(bootedAt: Date): Promise<DockerSummary> {
  const [info, version, df, networks, stacks, started] = await Promise.all([
    engineJson<{ Containers: number; ContainersRunning: number; ContainersPaused: number; ContainersStopped: number; Driver: string; DockerRootDir: string; CgroupDriver: string; LoggingDriver: string; NCPU: number; MemTotal: number }>('GET', '/info'),
    engineJson<{ Version: string; ApiVersion: string; Os: string }>('GET', '/version'),
    usageTotals(),
    listNetworks(),
    listStacks(),
    processStartedAt('dockerd', bootedAt),
  ]);
  return {
    engine: {
      running: true,
      version: version.Version,
      apiVersion: version.ApiVersion,
      os: version.Os,
      startedAt: started?.toISOString() ?? null,
      storageDriver: info.Driver,
      rootDir: info.DockerRootDir,
      cgroupDriver: info.CgroupDriver,
      loggingDriver: info.LoggingDriver,
      cpus: info.NCPU,
      memTotal: info.MemTotal,
    },
    containers: { total: info.Containers, running: info.ContainersRunning, stopped: info.ContainersStopped, paused: info.ContainersPaused },
    images: df.images,
    volumes: df.volumes,
    networks: { count: networks.length, connected: networks.filter((n) => n.containers > 0).length },
    stacks: { count: stacks.length, running: stacks.filter((s) => s.running > 0).length },
  };
}
