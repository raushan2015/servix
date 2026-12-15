// Author: RAUSHAN KUMAR CHAUDHARY
import { bad } from '../http.js';

/**
 * What a container can be given beyond image, ports and volumes: a graphics card, devices of the server,
 * privileges, and the smaller settings of `docker run` (host name, user, shared memory…).
 */
export interface ContainerExtras {
  /** 'dri': the server's own graphics (Intel, AMD: /dev/dri). 'nvidia': through NVIDIA's container runtime. */
  gpu?: 'dri' | 'nvidia';
  /** Which NVIDIA cards (index or UUID); none given = all of them. */
  nvidiaIds?: string[];
  /** "/dev/ttyUSB0", "/dev/ttyUSB0:/dev/ttyZigbee" or "/dev/sdb:/dev/sdb:r" — on the server : in the container : what it may do (r, w, m). */
  devices?: string[];
  privileged?: boolean;
  /** Capabilities added to the default set ("NET_ADMIN"). */
  capAdd?: string[];
  hostname?: string;
  /** "1000", "1000:1000" or a name known inside the image. */
  user?: string;
  workdir?: string;
  /** Size of /dev/shm in MB (Docker's own is 64). */
  shmMb?: number;
  /** "name:address" lines for the container's /etc/hosts. */
  extraHosts?: string[];
  /** "key=value" labels. */
  labels?: string[];
  /** The address of the container's web page, kept in a label: "http://[IP]:[PORT:8080]". */
  webUi?: string;
}

/** The label that keeps a container's web page address; Unraid's own is read too, for containers made there. */
export const WEBUI_LABEL = 'servix.webui';
/** Also read: the label of versions before 1.0.314, and Unraid's. */
const WEBUI_LABELS = [WEBUI_LABEL, 'ai.techshan.webui', 'net.unraid.docker.webui'];
/** What Servix made itself (containers, volumes, networks); before 1.0.314 the label was ai.techshan.created-by. */
export const CREATED_BY = { 'servix.created-by': 'servix' };
export const CREATED_BY_LABELS = ['servix.created-by', 'ai.techshan.created-by'];
export const webUiOf = (labels: Record<string, string> | null | undefined): string | null => WEBUI_LABELS.map((k) => labels?.[k]).find(Boolean) ?? null;

/** Linux capabilities Docker can add (those it does not give by default, and the ones it does, for `--cap-add ALL`-less precision). */
export const CAPABILITIES = [
  'NET_ADMIN', 'NET_RAW', 'NET_BIND_SERVICE', 'SYS_ADMIN', 'SYS_PTRACE', 'SYS_NICE', 'SYS_TIME', 'SYS_MODULE', 'SYS_RAWIO', 'SYS_RESOURCE',
  'SYS_BOOT', 'SYS_CHROOT', 'IPC_LOCK', 'MKNOD', 'DAC_OVERRIDE', 'DAC_READ_SEARCH', 'CHOWN', 'FOWNER', 'SETUID', 'SETGID', 'KILL', 'AUDIT_WRITE', 'PERFMON', 'BPF',
] as const;

const DEVICE = /^(\/dev\/[A-Za-z0-9._+@/-]+)(?::(\/[A-Za-z0-9._+@/-]+))?(?::([rwm]{1,3}))?$/;

/** One device line as the engine takes it. Pure (tested). */
export function device(line: string): { PathOnHost: string; PathInContainer: string; CgroupPermissions: string } {
  const m = DEVICE.exec(line.trim());
  if (!m || m[1]!.includes('..')) throw bad('INVALID_INPUT', `Device "${line}" must look like /dev/ttyUSB0, /dev/ttyUSB0:/dev/ttyZigbee or /dev/sdb:/dev/sdb:r`);
  return { PathOnHost: m[1]!, PathInContainer: m[2] ?? m[1]!, CgroupPermissions: m[3] ?? 'rwm' };
}

/**
 * The parts of a "create container" request these settings become. `driGroups`: the groups that own the
 * server's graphics devices — a program in the container that does not run as root reaches them only as a member.
 * Pure (tested).
 */
export function extrasFor(x: ContainerExtras, driGroups: number[] = []): { config: Record<string, unknown>; host: Record<string, unknown>; labels: Record<string, string> } {
  const devices = (x.devices ?? []).map(device);
  const host: Record<string, unknown> = {};
  const config: Record<string, unknown> = {};
  if (x.gpu === 'dri') {
    if (!devices.some((d) => d.PathOnHost === '/dev/dri')) devices.push({ PathOnHost: '/dev/dri', PathInContainer: '/dev/dri', CgroupPermissions: 'rwm' });
    if (driGroups.length) host.GroupAdd = [...new Set(driGroups)].map(String);
  } else if (x.gpu === 'nvidia') {
    const ids = (x.nvidiaIds ?? []).map((i) => i.trim()).filter(Boolean);
    for (const i of ids) if (!/^(\d{1,3}|GPU-[0-9a-fA-F-]{8,64})$/.test(i)) throw bad('INVALID_INPUT', `NVIDIA card "${i}": its number (0, 1…) or its UUID (GPU-…)`);
    host.DeviceRequests = [{ Driver: 'nvidia', ...(ids.length ? { DeviceIDs: ids } : { Count: -1 }), Capabilities: [['gpu']] }];
  } else if (x.gpu !== undefined) throw bad('INVALID_INPUT', 'Graphics card: dri or nvidia');
  if (devices.length) host.Devices = devices;
  if (x.privileged) host.Privileged = true;
  const caps = (x.capAdd ?? []).map((c) => c.trim().toUpperCase().replace(/^CAP_/, '')).filter(Boolean);
  for (const c of caps) if (!(CAPABILITIES as readonly string[]).includes(c)) throw bad('INVALID_INPUT', `Unknown capability "${c}"`);
  if (caps.length) host.CapAdd = [...new Set(caps)];
  if (x.shmMb !== undefined) {
    if (!Number.isInteger(x.shmMb) || x.shmMb < 1 || x.shmMb > 1024 * 1024) throw bad('INVALID_INPUT', 'Shared memory: a whole number of MB');
    host.ShmSize = x.shmMb * 1024 * 1024;
  }
  const hosts = (x.extraHosts ?? []).map((h) => h.trim()).filter(Boolean);
  for (const h of hosts) if (!/^[A-Za-z0-9]([A-Za-z0-9.-]{0,252})?:([0-9a-fA-F:.]{2,45}|host-gateway)$/.test(h)) throw bad('INVALID_INPUT', `Extra host "${h}" must look like name:192.168.1.10`);
  if (hosts.length) host.ExtraHosts = hosts;
  if (x.hostname) {
    if (!/^[A-Za-z0-9]([A-Za-z0-9.-]{0,62})$/.test(x.hostname)) throw bad('INVALID_INPUT', 'Host name: letters, digits, . and -');
    config.Hostname = x.hostname;
  }
  if (x.user) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}(:[A-Za-z0-9_][A-Za-z0-9_.-]{0,63})?$/.test(x.user)) throw bad('INVALID_INPUT', 'User: a name or number, optionally :group (1000:1000)');
    config.User = x.user;
  }
  if (x.workdir) {
    if (!/^\/[^\0\n]{0,1023}$/.test(x.workdir)) throw bad('INVALID_INPUT', 'Working folder: a path inside the container that starts with /');
    config.WorkingDir = x.workdir;
  }
  const labels: Record<string, string> = {};
  for (const l of (x.labels ?? []).map((v) => v.trim()).filter(Boolean)) {
    const at = l.indexOf('=');
    const key = at < 0 ? l : l.slice(0, at);
    if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,254}$/.test(key)) throw bad('INVALID_INPUT', `Label "${key}" must look like key=value`);
    labels[key] = at < 0 ? '' : l.slice(at + 1);
  }
  if (x.webUi) {
    if (!/^https?:\/\/[^\s<>"']{1,300}$/.test(x.webUi)) throw bad('INVALID_INPUT', 'WebUI: an address that starts with http:// or https://');
    labels[WEBUI_LABEL] = x.webUi;
  }
  return { config, host, labels };
}

/** The same settings read back from a container that exists (`docker inspect`): what Edit starts from. Pure (tested). */
export function extrasOf(inspect: { Config?: Record<string, any>; HostConfig?: Record<string, any> }, own: (label: string) => boolean = () => false): ContainerExtras {
  const c = inspect.Config ?? {};
  const h = inspect.HostConfig ?? {};
  const all: { PathOnHost: string; PathInContainer: string; CgroupPermissions: string }[] = h.Devices ?? [];
  const nvidia = (h.DeviceRequests ?? []).find((r: any) => r.Driver === 'nvidia' || (r.Capabilities ?? []).flat().includes('gpu'));
  const dri = all.some((d) => d.PathOnHost === '/dev/dri');
  const out: ContainerExtras = {};
  if (nvidia) Object.assign(out, { gpu: 'nvidia', nvidiaIds: nvidia.DeviceIDs ?? [] });
  else if (dri) out.gpu = 'dri';
  const devices = all.filter((d) => d.PathOnHost !== '/dev/dri').map((d) => `${d.PathOnHost}${d.PathInContainer !== d.PathOnHost || d.CgroupPermissions !== 'rwm' ? `:${d.PathInContainer}` : ''}${d.CgroupPermissions !== 'rwm' ? `:${d.CgroupPermissions}` : ''}`);
  if (devices.length) out.devices = devices;
  if (h.Privileged) out.privileged = true;
  if (h.CapAdd?.length) out.capAdd = (h.CapAdd as string[]).map((x) => x.replace(/^CAP_/, ''));
  // A host name the engine made up is the start of the container's own id.
  if (c.Hostname && !/^[0-9a-f]{12}$/.test(c.Hostname)) out.hostname = c.Hostname;
  if (c.User) out.user = c.User;
  if (h.ShmSize && h.ShmSize !== 64 * 1024 * 1024) out.shmMb = Math.round(h.ShmSize / (1024 * 1024));
  if (h.ExtraHosts?.length) out.extraHosts = h.ExtraHosts;
  const labels = Object.entries((c.Labels ?? {}) as Record<string, string>).filter(([k]) => own(k) && !WEBUI_LABELS.includes(k)).map(([k, v]) => `${k}=${v}`);
  if (labels.length) out.labels = labels;
  const webUi = webUiOf(c.Labels);
  if (webUi) out.webUi = webUi;
  return out;
}
