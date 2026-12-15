// Author: RAUSHAN KUMAR CHAUDHARY
import type { ContainerSettings } from '@servix/types';
import { bad } from '../http.js';
import { CREATED_BY, CREATED_BY_LABELS, extrasFor, extrasOf, type ContainerExtras } from './container-extras.js';
import { containerAction, portBindings, pullImage, removeContainer, volume } from './containers.js';
import { dockerCreateOptions } from './create-options.js';
import { engine, engineError, engineJson, imageRef, ref } from './engine.js';

/**
 * Ports, volumes, devices, the image and the rest of what a container is made with cannot be changed on a
 * container that exists: Docker has no such call. Edit makes the container again — the same one in everything
 * that was not changed — and puts the old one back if the new one cannot be made or does not start.
 */

/** Stands for the value an environment variable has now (values never reach the browser). */
export const MASK = '••••••';

type Json = Record<string, any>;

export interface Inspect {
  Id: string;
  Name: string;
  /** The image's id (sha256:…), where `Config.Image` is the name it was asked for by. */
  Image: string;
  State: { Running: boolean };
  Config: Json;
  HostConfig: Json;
  Mounts?: { Type: string; Name?: string; Source: string; Destination: string }[];
  NetworkSettings?: { Networks?: Record<string, Json | null> };
}

export interface HostInfo {
  Name: string;
  NCPU: number;
  MemTotal: number;
}

export interface RecreateInput extends ContainerExtras {
  name: string;
  image: string;
  ports: string[];
  env: string[];
  volumes: string[];
  restart: string;
  command: string;
  network: string;
  /** Limits in MB and cores; 0 = no limit. */
  memoryMb: number;
  cpus: number;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const KEPT = ['Domainname', 'AttachStdin', 'AttachStdout', 'AttachStderr', 'Tty', 'OpenStdin', 'StdinOnce', 'NetworkDisabled', 'StopTimeout'];

/**
 * The container's own configuration: what `docker inspect` shows minus what the image gives by itself, so that a
 * container made again on a newer image takes that image's environment and command, not the old one's. Pure (tested).
 */
export function ownConfig(i: Inspect, image: Json, hostName = ''): Json {
  const c = i.Config;
  const out: Json = { Image: c.Image };
  for (const k of KEPT) if (c[k] !== undefined && c[k] !== null) out[k] = c[k];
  const mode: string = i.HostConfig.NetworkMode ?? '';
  // A host name Docker made up is the start of the container's id; on the server's own network it is the server's; with another container's network it is that container's.
  if (c.Hostname && !i.Id.startsWith(c.Hostname) && !(mode === 'host' && c.Hostname === hostName) && !mode.startsWith('container:')) out.Hostname = c.Hostname;
  const env = ((c.Env ?? []) as string[]).filter((e) => !((image.Env ?? []) as string[]).includes(e));
  if (env.length) out.Env = env;
  if (c.Entrypoint && !same(c.Entrypoint, image.Entrypoint)) out.Entrypoint = c.Entrypoint;
  // With an entry point of its own a container does not take the image's command, so its command is its own even when the two read the same.
  if (c.Cmd && (out.Entrypoint || !same(c.Cmd, image.Cmd))) out.Cmd = c.Cmd;
  for (const k of ['User', 'WorkingDir', 'StopSignal']) if (c[k] && c[k] !== image[k]) out[k] = c[k];
  if (c.Healthcheck && !same(c.Healthcheck, image.Healthcheck)) out.Healthcheck = c.Healthcheck;
  const labels = Object.entries((c.Labels ?? {}) as Record<string, string>).filter(([k, v]) => image.Labels?.[k] !== v);
  if (labels.length) out.Labels = Object.fromEntries(labels);
  for (const k of ['ExposedPorts', 'Volumes']) {
    const mine = Object.keys(c[k] ?? {}).filter((p) => !(p in (image[k] ?? {})));
    if (mine.length) out[k] = Object.fromEntries(mine.map((p) => [p, {}]));
  }
  return out;
}

/** The published ports as "host:container" lines. One given a random port, or bound to an IPv6 address, has no such line. */
function portLines(bindings: Record<string, { HostIp?: string; HostPort?: string }[] | null> | undefined): string[] {
  const out: string[] = [];
  for (const [key, hosts] of Object.entries(bindings ?? {})) {
    const m = /^(\d+)\/(tcp|udp)$/.exec(key);
    for (const b of m ? (hosts ?? []) : []) {
      const ip = !b.HostIp || b.HostIp === '0.0.0.0' ? '' : b.HostIp;
      if (!/^\d{1,5}$/.test(b.HostPort ?? '') || (ip && !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip))) continue;
      out.push(`${ip ? `${ip}:` : ''}${b.HostPort}:${m![1]}${m![2] === 'udp' ? '/udp' : ''}`);
    }
  }
  return out;
}

/** A mount given the long way (`--mount`) that says no more than a "source:target" line does. */
const plainMount = (m: Json) => ['bind', 'volume'].includes(m.Type) && !!m.Source && !!m.Target && !`${m.Source}${m.Target}`.includes(':') && !Object.keys(m.BindOptions ?? {}).length && !Object.keys(m.VolumeOptions ?? {}).length && !m.TmpfsOptions;

/**
 * Volumes Docker made and named by itself for the paths the image declares. A new container would get new, empty
 * ones, so they are carried over by name.
 */
function unnamedVolumes(i: Inspect): string[] {
  const h = i.HostConfig;
  if (h.VolumesFrom?.length) return [];
  const taken = new Set<string>([...((h.Binds ?? []) as string[]).map((b) => b.split(':')[1]!), ...((h.Mounts ?? []) as Json[]).map((m) => m.Target as string)]);
  return (i.Mounts ?? []).filter((m) => m.Type === 'volume' && m.Name && !taken.has(m.Destination) && !m.Destination.includes(':')).map((m) => `${m.Name}:${m.Destination}`);
}

const volumeLines = (i: Inspect): string[] => [...((i.HostConfig.Binds ?? []) as string[]), ...((i.HostConfig.Mounts ?? []) as Json[]).filter(plainMount).map((m) => `${m.Source}:${m.Target}${m.ReadOnly ? ':ro' : ''}`), ...unnamedVolumes(i)];

const EXTRAS = ['gpu', 'nvidiaIds', 'devices', 'privileged', 'capAdd', 'hostname', 'user', 'workdir', 'shmMb', 'extraHosts', 'labels', 'webUi'] as const;

/** The extra settings with what is empty left out and lists in one order, so that two of them compare. */
function extrasKey(x: ContainerExtras): string {
  const out: Json = {};
  for (const k of EXTRAS) {
    const v = x[k];
    if (Array.isArray(v) ? v.length : v) out[k] = Array.isArray(v) ? [...v].sort() : v;
  }
  return JSON.stringify(out);
}

/** A container's settings as the form shows them. Pure (tested). */
export function settingsOf(i: Inspect, image: Json = {}, hostName = ''): ContainerSettings {
  const own = ownConfig(i, image, hostName);
  const h = i.HostConfig;
  const extras = extrasOf({ Config: own, HostConfig: h }, (k) => !CREATED_BY_LABELS.includes(k));
  if (own.WorkingDir) extras.workdir = own.WorkingDir;
  const cmd = own.Cmd as string[] | undefined;
  const mode: string = h.NetworkMode ?? '';
  return {
    image: own.Image,
    ports: portLines(h.PortBindings),
    volumes: volumeLines(i),
    env: ((own.Env ?? []) as string[]).map((e) => `${e.split('=')[0]}=${MASK}`),
    command: !own.Entrypoint && cmd?.length === 3 && cmd[0] === 'sh' && cmd[1] === '-c' ? cmd[2]! : '',
    network: ['', 'default', 'bridge'].includes(mode) ? '' : mode,
    ...extras,
    stack: i.Config.Labels?.['com.docker.compose.project'] ?? null,
    selfRemoving: !!h.AutoRemove,
  };
}

export interface Plan {
  name: string;
  /** What "create container" is asked. */
  body: Json;
  /** Networks beyond the first, joined once the container exists. */
  networks: { name: string; endpoint: Json }[];
}

/** What a container keeps of its place on a network: a fixed address and its other names. */
function endpoint(n: Json | null, id: string): Json {
  const aliases = ((n?.Aliases ?? []) as string[]).filter((a) => !id.startsWith(a));
  return { ...(n?.IPAMConfig ? { IPAMConfig: n.IPAMConfig } : {}), ...(aliases.length ? { Aliases: aliases } : {}), ...(n?.DriverOpts ? { DriverOpts: n.DriverOpts } : {}) };
}

/**
 * The container made again: everything it has, with the settings that differ from what the form was given
 * replaced. A setting the form cannot show (a port on a random number, a mount with options) stays as it is
 * as long as its part of the form is left alone. Pure (tested).
 */
export function recreatePlan(i: Inspect, image: Json, input: RecreateInput, host: HostInfo, driGroups: number[] = []): Plan {
  const now = settingsOf(i, image, host.Name);
  const config = ownConfig(i, image, host.Name);
  const h: Json = { ...i.HostConfig };
  config.Image = imageRef(input.image);

  if (!same(input.ports, now.ports)) {
    const p = portBindings(input.ports);
    h.PortBindings = p.bindings;
    config.ExposedPorts = p.exposed;
  }

  const had = new Map(((i.Config.Env ?? []) as string[]).map((e) => [e.split('=')[0]!, e]));
  const env = input.env.map((e) => {
    const at = e.indexOf('=');
    if (at < 1 || /\s/.test(e.slice(0, at))) throw bad('INVALID_INPUT', `Environment "${e.split('=')[0]}" must look like KEY=value`);
    if (e.slice(at + 1) !== MASK) return e;
    const old = had.get(e.slice(0, at));
    if (old === undefined) throw bad('INVALID_INPUT', `Environment "${e.slice(0, at)}" is new: give it a value`);
    return old;
  });
  if (env.length) config.Env = env;
  else delete config.Env;

  if (same(input.volumes, now.volumes)) h.Binds = [...((h.Binds ?? []) as string[]), ...unnamedVolumes(i)];
  else {
    h.Binds = input.volumes.map(volume);
    h.Mounts = ((h.Mounts ?? []) as Json[]).filter((m) => !plainMount(m));
  }

  if (input.command !== now.command) {
    if (input.command.trim()) config.Cmd = ['sh', '-c', input.command];
    else delete config.Cmd;
  }

  if (input.restart !== (h.RestartPolicy?.Name || 'no')) {
    if (!['no', 'always', 'unless-stopped', 'on-failure'].includes(input.restart)) throw bad('INVALID_INPUT', 'Invalid restart policy');
    h.RestartPolicy = { Name: input.restart };
  }

  // A limit as large as the whole server stands for "no limit" on a container changed in place (see `limits`); a new container simply has none.
  const memory = h.Memory && h.Memory < host.MemTotal ? h.Memory : 0;
  if (!Number.isFinite(input.memoryMb) || input.memoryMb < 0 || (input.memoryMb > 0 && input.memoryMb < 6)) throw bad('INVALID_INPUT', 'Memory limit: at least 6 MB, or 0 for no limit');
  if (input.memoryMb !== Math.round(memory / 1024 ** 2)) Object.assign(h, { Memory: Math.round(input.memoryMb * 1024 ** 2), MemorySwap: Math.round(input.memoryMb * 1024 ** 2) * 2 });
  else if (!memory && h.Memory) Object.assign(h, { Memory: 0, MemorySwap: 0 });
  const cpus = h.NanoCpus && h.NanoCpus < host.NCPU * 1e9 ? h.NanoCpus / 1e9 : 0;
  if (!Number.isFinite(input.cpus) || input.cpus < 0 || input.cpus > 1024) throw bad('INVALID_INPUT', 'CPU limit: a number of cores such as 0.5 or 2, or 0 for no limit');
  // The engine takes a number of cores or a quota, not both.
  if (input.cpus !== cpus) Object.assign(h, { NanoCpus: Math.round(input.cpus * 1e9) }, input.cpus ? { CpuPeriod: 0, CpuQuota: 0 } : {});
  else if (!cpus && h.NanoCpus) h.NanoCpus = 0;

  if (extrasKey(input) !== extrasKey(now)) {
    const x = extrasFor(input, driGroups);
    for (const k of ['Devices', 'DeviceRequests', 'CapAdd', 'ExtraHosts', 'ShmSize']) delete h[k];
    // Docker hides parts of /proc and /sys from a container that is not privileged; the list is written when it is made, so it is left to Docker again.
    if (!!input.privileged !== !!h.Privileged) for (const k of ['MaskedPaths', 'ReadonlyPaths']) delete h[k];
    h.Privileged = false;
    const groups = [...new Set([...((h.GroupAdd ?? []) as string[]), ...((x.host.GroupAdd ?? []) as string[])])];
    Object.assign(h, x.host, groups.length ? { GroupAdd: groups } : {});
    for (const k of ['Hostname', 'User', 'WorkingDir']) delete config[k];
    Object.assign(config, x.config);
    const ours = CREATED_BY_LABELS.some((k) => i.Config.Labels?.[k]);
    config.Labels = { ...x.labels, ...(ours ? CREATED_BY : {}) };
  }

  const joined = Object.entries(i.NetworkSettings?.Networks ?? {});
  const first = ['', 'default'].includes(h.NetworkMode ?? '') ? 'bridge' : (h.NetworkMode as string);
  let others = joined.filter(([name]) => name !== first);
  let own: Json = endpoint(joined.find(([name]) => name === first)?.[1] ?? null, i.Id);
  if (input.network !== now.network) {
    h.NetworkMode = input.network ? decodeURIComponent(ref(input.network)) : 'bridge';
    own = {};
    others = others.filter(([name]) => name !== h.NetworkMode);
  }
  const mode = h.NetworkMode as string;
  // On the server's own network, or another container's, there is nothing to map and no second network to join: the engine refuses them together.
  if (mode === 'host' || mode.startsWith('container:')) {
    h.PortBindings = {};
    delete config.ExposedPorts;
    others = [];
  }
  if (mode.startsWith('container:')) delete config.Hostname;
  // Links of the default bridge read "/other:/this/alias" in inspect and are asked for as "other:alias".
  if (h.Links?.length) h.Links = (h.Links as string[]).map((l) => l.split(':')).map(([to, as]) => `${to!.replace(/^\//, '')}:${(as ?? to!).split('/').pop()}`);

  return {
    name: input.name,
    body: { ...config, HostConfig: h, ...(Object.keys(own).length && !['bridge', 'host', 'none'].includes(mode) ? { NetworkingConfig: { EndpointsConfig: { [mode]: own } } } : {}) },
    networks: others.map(([name, n]) => ({ name, endpoint: name === 'bridge' ? {} : endpoint(n, i.Id) })),
  };
}

async function read(id: string): Promise<{ i: Inspect; image: Json; host: HostInfo }> {
  const i = await engineJson<Inspect>('GET', `/containers/${ref(id)}/json`);
  const [image, host] = await Promise.all([
    // An image removed since (by force) has nothing to take away: the container's settings are then all its own.
    engineJson<{ Config?: Json | null }>('GET', `/images/${encodeURIComponent(i.Image)}/json`).then((r) => r.Config ?? {}, () => ({})),
    engineJson<HostInfo>('GET', '/info'),
  ]);
  return { i, image, host };
}

/** What Edit Container starts from. */
export async function containerSettings(id: string): Promise<ContainerSettings> {
  const { i, image, host } = await read(id);
  return settingsOf(i, image, host.Name);
}

/**
 * The container's settings as they are, in the shape recreateContainer takes: what an update to a newer image makes
 * it again with. Its limits too (Edit Container sends them on its own).
 */
export async function currentInput(id: string): Promise<RecreateInput> {
  const { i, image, host } = await read(id);
  const { stack: _stack, selfRemoving, ...s } = settingsOf(i, image, host.Name);
  if (selfRemoving) throw bad('SELF_REMOVING', 'This container removes itself when it stops (--rm), so it cannot be made again from here');
  const memory = Number(i.HostConfig.Memory ?? 0);
  const nano = Number(i.HostConfig.NanoCpus ?? 0);
  return { ...s, name: i.Name.replace(/^\//, ''), restart: String(i.HostConfig.RestartPolicy?.Name ?? 'no') || 'no', memoryMb: memory > 0 ? Math.round(memory / 1048576) : 0, cpus: nano > 0 ? nano / 1e9 : 0 };
}

/**
 * Make a container again with changed settings. The old one steps aside under another name and is removed only
 * once the new one runs; if the new one cannot be made or does not start, the old one is back as it was.
 * A container of a stack keeps its labels and so its place in the stack; the stack's compose file is not changed.
 */
export async function recreateContainer(id: string, input: RecreateInput): Promise<{ id: string }> {
  const { i, image, host } = await read(id);
  if (i.HostConfig.AutoRemove) throw bad('SELF_REMOVING', 'This container removes itself when it stops (--rm), so it cannot be made again from here: create a new one with the settings you want');
  const plan = recreatePlan(i, image, input, host, input.gpu === 'dri' ? (await dockerCreateOptions()).driGroups : []);
  const wanted = await engine('GET', `/images/${encodeURIComponent(plan.body.Image)}/json`);
  if (wanted.status === 404) await pullImage(plan.body.Image);

  const name = i.Name.replace(/^\//, '');
  const aside = `${name.slice(0, 100)}_replaced_${i.Id.slice(0, 6)}`;
  await engineJson('POST', `/containers/${i.Id}/rename?name=${ref(aside)}`);
  let made: string | undefined;
  try {
    made = (await engineJson<{ Id: string }>('POST', `/containers/create?name=${ref(plan.name)}`, plan.body)).Id;
    for (const n of plan.networks) {
      const r = await engine('POST', `/networks/${encodeURIComponent(n.name)}/connect`, { Container: made, EndpointConfig: n.endpoint });
      if (r.status >= 300 && !/already exists/i.test(r.body.toString('utf8'))) throw engineError(r);
    }
    if (i.State.Running) {
      await containerAction(i.Id, 'stop');
      await containerAction(made, 'start');
    }
  } catch (e) {
    if (made) await removeContainer(made, true, true).catch(() => undefined);
    await engineJson('POST', `/containers/${i.Id}/rename?name=${ref(name)}`).catch(() => undefined);
    if (i.State.Running) await containerAction(i.Id, 'start').catch(() => undefined);
    throw e;
  }
  // Its volumes stay: the new container uses them.
  await removeContainer(i.Id, true, false).catch(() => undefined);
  return { id: made };
}
