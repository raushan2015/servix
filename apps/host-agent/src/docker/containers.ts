// Author: RAUSHAN KUMAR CHAUDHARY
import type { ContainerDetail, ContainerItem, ContainerState, ExecResult } from '@servix/types';
import { AgentError, bad } from '../http.js';
import { CREATED_BY, extrasFor, webUiOf, type ContainerExtras } from './container-extras.js';
import { dockerCreateOptions } from './create-options.js';
import { demux, engine, engineError, engineJson, imageRef, ref } from './engine.js';
import { updateOf } from './image-updates.js';
import { registryAuthHeader } from './registry.js';
import type { ContainerStats } from './stats.js';

interface RawContainer {
  Id: string;
  Names: string[];
  Image: string;
  State: ContainerState;
  Status: string;
  Created: number;
  Ports: { PrivatePort: number; PublicPort?: number; Type: string; IP?: string }[];
  Labels: Record<string, string>;
}

const nameOf = (c: { Names: string[]; Id: string }) => c.Names[0]?.replace(/^\//, '') ?? c.Id.slice(0, 12);

/** Human role: compose service, OCI title, or the image name. */
function describe(c: RawContainer): string {
  const l = c.Labels;
  const svc = l['com.docker.compose.service'];
  const title = l['org.opencontainers.image.title'];
  if (svc && l['com.docker.compose.project']) return `${l['com.docker.compose.project']} · ${svc}`;
  return title ?? c.Image.split('/').pop()!.split(':')[0]!;
}

function ports(c: RawContainer): string[] {
  const seen = new Set<string>();
  for (const p of c.Ports) {
    const s = p.PublicPort ? `${p.PublicPort}:${p.PrivatePort}${p.Type === 'udp' ? '/udp' : ''}` : `${p.PrivatePort}${p.Type === 'udp' ? '/udp' : ''}`;
    seen.add(s);
  }
  return [...seen].sort((a, b) => parseInt(a) - parseInt(b));
}

export async function listContainers(stats: ContainerStats): Promise<ContainerItem[]> {
  const raw = await engineJson<RawContainer[]>('GET', '/containers/json?all=1');
  const started = new Map<string, string | null>();
  await Promise.all(
    raw.filter((c) => c.State === 'running' || c.State === 'paused').map(async (c) => {
      const i = await engineJson<{ State: { StartedAt: string } }>('GET', `/containers/${c.Id}/json`).catch(() => null);
      started.set(c.Id, i?.State.StartedAt ?? null);
    }),
  );
  return raw
    .map((c) => {
      const s = stats.latest(c.Id);
      return {
        id: c.Id,
        name: nameOf(c),
        description: describe(c),
        image: c.Image.startsWith('sha256:') ? c.Image.slice(7, 19) : c.Image,
        state: c.State,
        status: c.Status,
        cpuPct: c.State === 'running' ? (s?.cpu ?? null) : null,
        memUsed: c.State === 'running' ? (s?.mem ?? null) : null,
        memLimit: s?.memLimit ?? null,
        ports: ports(c),
        startedAt: started.get(c.Id) ?? null,
        createdAt: new Date(c.Created * 1000).toISOString(),
        project: c.Labels['com.docker.compose.project'] ?? null,
        service: c.Labels['com.docker.compose.service'] ?? null,
        webUi: webUiOf(c.Labels),
        update: updateOf(c.Id),
      };
    })
    .sort((a, b) => Number(b.state === 'running') - Number(a.state === 'running') || a.name.localeCompare(b.name));
}

interface RawInspect {
  Id: string;
  Name: string;
  Created: string;
  Path: string;
  Args: string[];
  State: { Status: ContainerState; StartedAt: string; Health?: { Status: string } };
  Config: { Image: string; Env: string[] | null; Labels: Record<string, string> };
  HostConfig: { RestartPolicy: { Name: string }; Memory?: number; NanoCpus?: number; PortBindings?: Record<string, { HostIp?: string; HostPort: string }[] | null> | null };
  NetworkSettings: { Ports: Record<string, { HostIp: string; HostPort: string }[] | null> | null; Networks: Record<string, { IPAddress: string; Gateway: string; MacAddress: string }> };
  Mounts: { Type: string; Source: string; Destination: string; RW: boolean; Name?: string }[];
  SizeRw?: number;
  SizeRootFs?: number;
}

export async function containerDetail(id: string, stats: ContainerStats): Promise<ContainerDetail> {
  const [i, host] = await Promise.all([engineJson<RawInspect>('GET', `/containers/${ref(id)}/json?size=1`), hostSize()]);
  const list = await listContainers(stats);
  const base = list.find((c) => c.id === i.Id);
  if (!base) throw new AgentError(404, 'NOT_FOUND', 'Container not found');
  const portKeys = [...new Set([...Object.keys(i.NetworkSettings.Ports ?? {}), ...Object.keys(i.HostConfig.PortBindings ?? {})])];
  const portMap = portKeys.map((container) => {
    const b = i.NetworkSettings.Ports?.[container]?.[0] ?? i.HostConfig.PortBindings?.[container]?.[0];
    return { container, host: b?.HostPort ? `${b.HostIp && !['0.0.0.0', '::'].includes(b.HostIp) ? `${b.HostIp}:` : ''}${b.HostPort}` : null };
  });
  return {
    ...base,
    shortId: i.Id.slice(0, 12),
    command: [i.Path, ...i.Args].join(' ').slice(0, 300),
    restartPolicy: i.HostConfig.RestartPolicy.Name || 'no',
    // A limit as large as the whole server is no limit (see `limits`).
    limits: { memory: i.HostConfig.Memory && i.HostConfig.Memory < host.MemTotal ? i.HostConfig.Memory : null, cpus: i.HostConfig.NanoCpus && i.HostConfig.NanoCpus < host.NCPU * 1e9 ? i.HostConfig.NanoCpus / 1e9 : null },
    health: i.State.Health?.Status ?? null,
    networks: Object.entries(i.NetworkSettings.Networks ?? {}).map(([name, n]) => ({ name, ip: n.IPAddress || null, gateway: n.Gateway || null, mac: n.MacAddress || null })),
    mounts: i.Mounts.map((m) => ({ type: m.Type, source: m.Type === 'volume' ? (m.Name ?? m.Source) : m.Source, destination: m.Destination, rw: m.RW })),
    portMap,
    envKeys: (i.Config.Env ?? []).map((e) => e.split('=')[0]!).filter(Boolean),
    sizeRw: i.SizeRw ?? null,
    sizeRoot: i.SizeRootFs ?? null,
    history: (stats.history.get(i.Id) ?? []).map((s) => ({ t: new Date(s.t).toISOString(), cpu: s.cpu, mem: s.mem })),
  };
}

/** Raw inspect with every environment value masked (they often hold secrets). */
export async function inspectRedacted(id: string): Promise<unknown> {
  const i = await engineJson<RawInspect & Record<string, unknown>>('GET', `/containers/${ref(id)}/json`);
  i.Config.Env = (i.Config.Env ?? []).map((e) => `${e.split('=')[0]}=••••••`);
  return i;
}

export async function containerLogs(id: string, tail: number): Promise<string> {
  const r = await engine('GET', `/containers/${ref(id)}/logs?stdout=1&stderr=1&timestamps=1&tail=${Math.min(Math.max(tail, 10), 2000)}`);
  if (r.status >= 300) throw engineError(r);
  return demux(r.body);
}

const ACTIONS = { start: 'start', stop: 'stop', restart: 'restart', pause: 'pause', unpause: 'unpause', kill: 'kill' } as const;
export type ContainerAction = keyof typeof ACTIONS;

export async function containerAction(id: string, action: string): Promise<void> {
  if (!(action in ACTIONS)) throw bad('INVALID_INPUT', 'Unknown action');
  const r = await engine('POST', `/containers/${ref(id)}/${ACTIONS[action as ContainerAction]}${action === 'stop' || action === 'restart' ? '?t=10' : ''}`, undefined, 60_000);
  // 304 = already in that state
  if (r.status >= 300 && r.status !== 304) throw engineError(r);
}

export async function removeContainer(id: string, force: boolean, volumes: boolean): Promise<void> {
  await engineJson('DELETE', `/containers/${ref(id)}?force=${force ? 1 : 0}&v=${volumes ? 1 : 0}`);
}

/** Pull an image and wait until it is present. */
export async function pullImage(image: string): Promise<void> {
  const [name, tag] = splitTag(imageRef(image));
  // The engine does not read the server's `docker login` file by itself: the saved sign-in for this registry goes with the request.
  const r = await engine('POST', `/images/create?fromImage=${encodeURIComponent(name)}&tag=${encodeURIComponent(tag)}`, undefined, 15 * 60_000, await registryAuthHeader(name));
  const text = r.body.toString('utf8');
  // A refused pull answers {"message": …}; one that fails half-way reports {"error": …} in its progress lines.
  const err = /"(?:error|message)"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(r.status >= 300 ? text : text.replace(/"message"/g, '"progress"'))?.[1];
  if (r.status >= 300 || err) throw bad('PULL_FAILED', err ? (JSON.parse(`"${err}"`) as string) : text.trim() || `The registry answered ${r.status}`);
}

export function splitTag(image: string): [string, string] {
  const at = image.lastIndexOf(':');
  return at > image.lastIndexOf('/') ? [image.slice(0, at), image.slice(at + 1)] : [image, 'latest'];
}

export interface CreateInput extends ContainerExtras {
  name: string;
  image: string;
  ports: string[];
  env: string[];
  volumes: string[];
  restart: string;
  command?: string;
  /** A Docker network to join instead of the default bridge. */
  network?: string;
  /** Memory limit in MB and CPU limit in cores; 0 or missing = no limit. */
  memoryMb?: number;
  cpus?: number;
}

interface HostSize {
  NCPU: number;
  MemTotal: number;
}
const hostSize = () => engineJson<HostSize>('GET', '/info');

/**
 * Memory and CPU limits in the engine's units. Swap is allowed up to the same
 * amount again, as `docker run -m` does. The engine cannot take a limit off a
 * container that exists, so "no limit" (0) is written as everything the server
 * has — the same thing in effect; `containerDetail` reads it back as no limit.
 */
function limits(memoryMb: number | undefined, cpus: number | undefined, host?: HostSize): { Memory?: number; MemorySwap?: number; NanoCpus?: number } {
  const out: { Memory?: number; MemorySwap?: number; NanoCpus?: number } = {};
  if (memoryMb !== undefined) {
    if (!Number.isFinite(memoryMb) || memoryMb < 0 || (memoryMb > 0 && memoryMb < 6)) throw bad('INVALID_INPUT', 'Memory limit: at least 6 MB, or 0 for no limit');
    const bytes = Math.round(memoryMb * 1024 * 1024);
    const limit = bytes || host?.MemTotal;
    if (limit) Object.assign(out, { Memory: limit, MemorySwap: limit * 2 });
  }
  if (cpus !== undefined) {
    if (!Number.isFinite(cpus) || cpus < 0 || cpus > 1024) throw bad('INVALID_INPUT', 'CPU limit: a number of cores such as 0.5 or 2, or 0 for no limit');
    if (cpus) out.NanoCpus = Math.round(cpus * 1e9);
    else if (host) out.NanoCpus = host.NCPU * 1e9;
  }
  return out;
}

/** "8080:80" lines as the engine takes them: the container's ports and where on the server each is reached. */
export function portBindings(ports: string[]): { exposed: Record<string, object>; bindings: Record<string, { HostIp?: string; HostPort: string }[]> } {
  const exposed: Record<string, object> = {};
  const bindings: Record<string, { HostIp?: string; HostPort: string }[]> = {};
  for (const p of ports) {
    // host:container, optionally bound to one address of the server (127.0.0.1:8080:80) and /udp
    const m = /^(?:(\d{1,3}(?:\.\d{1,3}){3}):)?(\d{1,5}):(\d{1,5})(?:\/(tcp|udp))?$/.exec(p.trim());
    if (!m || [m[2], m[3]].some((n) => Number(n) < 1 || Number(n) > 65535)) throw bad('INVALID_INPUT', `Port "${p}" must look like 8080:80 or 127.0.0.1:8080:80`);
    const key = `${m[3]}/${m[4] ?? 'tcp'}`;
    exposed[key] = {};
    (bindings[key] ??= []).push({ ...(m[1] ? { HostIp: m[1] } : {}), HostPort: m[2]! });
  }
  return { exposed, bindings };
}

/** A volume line: name:/path or /host/path:/path, optionally :ro or another of Docker's modes. */
export function volume(v: string): string {
  if (!/^[^:]+:\/[^:]*(:[A-Za-z]+(,[A-Za-z]+)*)?$/.test(v)) throw bad('INVALID_INPUT', `Volume "${v}" must look like name:/path or /host/path:/path`);
  return v;
}

/** Create + start a container (pulls the image when missing). */
export async function createContainer(input: CreateInput): Promise<{ id: string }> {
  const image = imageRef(input.image);
  const exists = await engine('GET', `/images/${encodeURIComponent(image)}/json`);
  if (exists.status === 404) await pullImage(image);
  const { exposed, bindings } = portBindings(input.ports);
  for (const e of input.env) if (!/^[A-Za-z_][A-Za-z0-9_]*=/.test(e)) throw bad('INVALID_INPUT', `Environment "${e.split('=')[0]}" must look like KEY=value`);
  input.volumes.forEach(volume);
  if (!['no', 'always', 'unless-stopped', 'on-failure'].includes(input.restart)) throw bad('INVALID_INPUT', 'Invalid restart policy');
  // The server's own graphics come with the groups that own them, read from the server now.
  const extra = extrasFor(input, input.gpu === 'dri' ? (await dockerCreateOptions()).driGroups : []);
  const body = {
    Image: image,
    Env: input.env,
    ExposedPorts: input.network === 'host' ? {} : exposed,
    ...(input.command ? { Cmd: ['sh', '-c', input.command] } : {}),
    ...extra.config,
    Labels: { ...extra.labels, ...CREATED_BY },
    HostConfig: {
      ...extra.host,
      // On the server's own network there is nothing to map: the engine refuses the two together.
      PortBindings: input.network === 'host' ? {} : bindings,
      Binds: input.volumes,
      RestartPolicy: { Name: input.restart },
      ...(input.network ? { NetworkMode: decodeURIComponent(ref(input.network)) } : {}), ...limits(input.memoryMb || undefined, input.cpus || undefined) },
  };
  const created = await engineJson<{ Id: string }>('POST', `/containers/create?name=${ref(input.name)}`, body);
  await containerAction(created.Id, 'start');
  return { id: created.Id };
}

export interface UpdateInput {
  name?: string;
  restart?: string;
  memoryMb?: number;
  cpus?: number;
}

/** Rename a container and change its restart policy and limits; all of it applies at once, without recreating it. */
export async function updateContainer(id: string, input: UpdateInput): Promise<void> {
  const target = ref(id);
  if (input.restart !== undefined && !['no', 'always', 'unless-stopped', 'on-failure'].includes(input.restart)) throw bad('INVALID_INPUT', 'Invalid restart policy');
  const change = { ...(input.restart !== undefined ? { RestartPolicy: { Name: input.restart } } : {}), ...limits(input.memoryMb, input.cpus, input.memoryMb === 0 || input.cpus === 0 ? await hostSize() : undefined) };
  if (Object.keys(change).length) await engineJson('POST', `/containers/${target}/update`, change);
  if (input.name !== undefined) {
    const current = (await engineJson<{ Name: string }>('GET', `/containers/${target}/json`)).Name.replace(/^\//, '');
    if (input.name !== current) await engineJson('POST', `/containers/${target}/rename?name=${ref(input.name)}`);
  }
}

const MAX_OUTPUT = 256 * 1024;

/** Run a shell command inside a running container (non-interactive), 30 s limit. */
export async function execInContainer(id: string, command: string): Promise<ExecResult> {
  const exec = await engineJson<{ Id: string }>('POST', `/containers/${ref(id)}/exec`, { Cmd: ['sh', '-c', command], AttachStdout: true, AttachStderr: true, Tty: false });
  const r = await engine('POST', `/exec/${exec.Id}/start`, { Detach: false, Tty: false }, 30_000).catch((e: unknown) => {
    throw bad('EXEC_TIMEOUT', e instanceof Error ? e.message : 'Command timed out');
  });
  const info = await engineJson<{ ExitCode: number | null }>('GET', `/exec/${exec.Id}/json`);
  const out = demux(r.body);
  return { exitCode: info.ExitCode, output: out.slice(-MAX_OUTPUT), truncated: out.length > MAX_OUTPUT };
}
