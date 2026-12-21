// Author: RAUSHAN KUMAR CHAUDHARY
import { get, type ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { containerInfoSchema, containerSettingsSchema, type ContainerInfo, type ContainerSettingsForMove } from '@servix/validation';
import { env } from '../env.js';
import { bad, STREAMED } from '../http.js';
import { engine, engineJson } from './engine.js';

interface Inspection {
  Id: string; Image: string; Name: string; Mounts: unknown[];
  State: { Status: string; StartedAt: string; Health?: { Status: string } };
  Config: Omit<ContainerSettingsForMove, 'CapDrop' | 'RestartPolicy' | 'ReadonlyRootfs'> & {
    Image: string; Labels?: Record<string, string>; Tty: boolean; OpenStdin: boolean; Volumes?: object;
  };
  HostConfig: Pick<ContainerSettingsForMove, 'CapDrop' | 'RestartPolicy' | 'ReadonlyRootfs'> & {
    Privileged: boolean; AutoRemove: boolean; NetworkMode: string; PidMode: string; IpcMode: string;
    Memory: number; NanoCpus: number; PidsLimit: number; PortBindings: ContainerInfo['ports'];
    Devices?: unknown[]; DeviceRequests?: unknown[]; CapAdd?: string[]; SecurityOpt?: string[];
    Links?: unknown[]; ExtraHosts?: string[]; Dns?: string[]; GroupAdd?: string[]; PublishAllPorts: boolean;
  };
}

export async function readMoveSource(id: string) {
  if (!/^[a-f0-9]{64}$/.test(id)) throw bad('INVALID_SOURCE', 'Select a running container.');
  const c = await engineJson<Inspection>('GET', '/containers/' + id + '/json');
  const name = c.Name.replace(/^\//, '');
  const h = c.HostConfig;
  const cfg = c.Config;
  if (c.Id !== id || c.State.Status !== 'running' || (c.State.Health && c.State.Health.Status !== 'healthy')) {
    throw bad('SOURCE_CHANGED', 'The source container must be running and healthy.');
  }
  if (/postgres|redis|^servix[-_]/i.test(name) || /^(postgres|redis|mysql|mariadb|mongo)(:|@|$)/i.test(cfg.Image.split('/').pop()!) ||
    Object.keys(cfg.Labels ?? {}).some(k => /^(servix\.(core|compute)|com\.docker\.swarm\.)/.test(k))) {
    throw bad('PROTECTED', 'This infrastructure container cannot be moved.');
  }
  if (c.Mounts.length || Object.keys(cfg.Volumes ?? {}).length) throw bad('MOUNTS', 'This app uses mounted files or volumes. Move its data separately before relocating it.');
  if (h.Privileged || h.AutoRemove || h.Devices?.length || h.DeviceRequests?.length || h.CapAdd?.length || h.SecurityOpt?.length ||
    h.PidMode || (h.IpcMode && h.IpcMode !== 'private') || h.GroupAdd?.length || cfg.Tty || cfg.OpenStdin ||
    !['default', 'bridge'].includes(h.NetworkMode) || h.Links?.length || h.ExtraHosts?.length || h.Dns?.length || h.PublishAllPorts) {
    throw bad('HOST_DEPENDENCIES', 'This container needs special host or network settings that cannot be moved automatically.');
  }
  const img = await engineJson<{ Size: number; Architecture: string; Os: string; Id: string }>('GET', '/images/' + c.Image + '/json');
  if (img.Os !== 'linux' || img.Id !== c.Image) throw bad('UNSUPPORTED_IMAGE', 'The original Linux image must be available.');
  const info = containerInfoSchema.safeParse({
    name, image: c.Image, arch: img.Architecture, imageBytes: img.Size, startedAt: c.State.StartedAt,
    cpuMillicores: h.NanoCpus ? Math.ceil(h.NanoCpus / 1e6) : 500, memoryBytes: h.Memory || 256 * 1024 ** 2,
    pidsLimit: h.PidsLimit > 0 ? h.PidsLimit : 64, ports: h.PortBindings ?? {},
  });
  const settings = containerSettingsSchema.safeParse({
    Env: cfg.Env ?? [], Cmd: cfg.Cmd, Entrypoint: cfg.Entrypoint, User: cfg.User, WorkingDir: cfg.WorkingDir,
    Healthcheck: cfg.Healthcheck, ReadonlyRootfs: h.ReadonlyRootfs, CapDrop: h.CapDrop ?? [], RestartPolicy: h.RestartPolicy,
  });
  if (!info.success || !settings.success || Buffer.byteLength(JSON.stringify(settings.data)) > 1024 ** 2) {
    throw bad('NOT_PORTABLE', 'The image size, resource limits, port bindings or startup settings cannot be moved safely.');
  }
  return { info: info.data, settings: settings.data };
}

export async function exportMoveImage(id: string, image: string, res: ServerResponse) {
  const { info } = await readMoveSource(id);
  if (image !== info.image) throw bad('SOURCE_CHANGED', 'Container image changed.');
  // Save by immutable image ID, so loading it cannot move a tag used by another app.
  const stream = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => {
    const req = get({ socketPath: env.dockerSocket, path: '/images/' + image + '/get', timeout: 120000 }, resolve);
    req.on('timeout', () => req.destroy(new Error('Image export timed out')));
    req.on('error', reject);
  });
  if (stream.statusCode !== 200) {
    stream.destroy();
    throw bad('EXPORT_FAILED', 'Could not export the Docker image.');
  }
  res.writeHead(200, { 'Content-Type': 'application/x-tar' });
  await pipeline(stream, res);
  return STREAMED;
}

export async function stopMovedSource(id: string, expected: ContainerInfo) {
  const { info } = await readMoveSource(id);
  if (JSON.stringify(info) !== JSON.stringify(expected)) throw bad('SOURCE_CHANGED', 'The source changed while moving.');
  const path = '/containers/' + id;
  // Prevent "always" from reviving a second copy on daemon restart. Keep the old container for recovery.
  const original = (await engineJson<Inspection>('GET', path + '/json')).HostConfig.RestartPolicy;
  if (original.Name === 'always') await engineJson('POST', path + '/update', { RestartPolicy: { Name: 'no' } });
  try {
    const result = await engine('POST', path + '/stop?t=30', undefined, 45000);
    if (![204, 304].includes(result.status)) throw bad('STOP_FAILED', 'Cannot stop the source.');
  } catch (err) {
    if (original.Name === 'always') await engineJson('POST', path + '/update', { RestartPolicy: original }).catch(() => undefined);
    throw err;
  }
  return { stopped: true };
}
