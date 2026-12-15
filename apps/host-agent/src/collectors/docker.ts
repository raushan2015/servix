// Author: RAUSHAN KUMAR CHAUDHARY
import { request } from 'node:http';
import { env } from '../env.js';

/** GET on the Docker Engine API over its Unix socket (read-only use). */
export function dockerGet<T>(path: string, timeout = 4000): Promise<T | null> {
  return new Promise((resolve) => {
    const req = request({ socketPath: env.dockerSocket, path, method: 'GET', timeout }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        if ((res.statusCode ?? 500) >= 300) return resolve(null);
        try {
          resolve(JSON.parse(body) as T);
        } catch {
          resolve(body as T);
        }
      });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
    req.end();
  });
}

export async function dockerStatus(): Promise<{ running: boolean; containers: number; running_containers: number; version: string | null }> {
  const info = await dockerGet<{ Containers: number; ContainersRunning: number; ServerVersion: string }>('/info');
  return info ? { running: true, containers: info.Containers, running_containers: info.ContainersRunning, version: info.ServerVersion } : { running: false, containers: 0, running_containers: 0, version: null };
}

export interface ContainerChange {
  name: string;
  image: string;
  action: 'started' | 'stopped' | 'exited';
  at: Date;
  exitCode: number;
}

/**
 * Container starts/stops within `hours`, from each container's recorded
 * StartedAt/FinishedAt (Docker's event buffer is too short to rely on).
 */
export async function containerChanges(hours: number): Promise<ContainerChange[]> {
  const list = await dockerGet<{ Id: string; Names: string[]; Image: string }[]>('/containers/json?all=1');
  if (!list) return [];
  const since = Date.now() - hours * 3_600_000;
  const out: ContainerChange[] = [];
  await Promise.all(
    list.map(async (c) => {
      const info = await dockerGet<{ State: { Running: boolean; StartedAt: string; FinishedAt: string; ExitCode: number } }>(`/containers/${c.Id}/json`);
      if (!info) return;
      const name = c.Names[0]?.replace(/^\//, '') ?? c.Id.slice(0, 12);
      const started = Date.parse(info.State.StartedAt);
      const finished = Date.parse(info.State.FinishedAt);
      if (started > since) out.push({ name, image: c.Image, action: 'started', at: new Date(started), exitCode: 0 });
      if (!info.State.Running && finished > since) {
        out.push({ name, image: c.Image, action: info.State.ExitCode === 0 ? 'stopped' : 'exited', at: new Date(finished), exitCode: info.State.ExitCode });
      }
    }),
  );
  return out;
}
