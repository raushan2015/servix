// Author: RAUSHAN KUMAR CHAUDHARY
/** The settings of Create / Edit Container that sit in the closed sections, as the form holds them (text as typed). */
export interface ContainerExtrasForm {
  /** '' = none, 'dri' = the server's own graphics, 'nvidia' = every NVIDIA card, 'nvidia:<index>' = that card ('nvidia:0,1' = those, on a container that has several). */
  gpu: string;
  /** Devices ticked in the list. */
  devices: string[];
  /** Other devices, one per line. */
  otherDevices: string;
  privileged: boolean;
  /** Capabilities ticked in the list. */
  caps: string[];
  /** Other capabilities, separated by spaces or commas. */
  otherCaps: string;
  hostname: string;
  user: string;
  workdir: string;
  shmMb: string;
  extraHosts: string;
  labels: string;
}

export const NO_EXTRAS: ContainerExtrasForm = { gpu: '', devices: [], otherDevices: '', privileged: false, caps: [], otherCaps: '', hostname: '', user: '', workdir: '', shmMb: '', extraHosts: '', labels: '' };

/** The capabilities people ask for most; any other is typed. */
export const COMMON_CAPS = ['NET_ADMIN', 'NET_RAW', 'SYS_ADMIN', 'SYS_PTRACE', 'SYS_NICE', 'SYS_TIME', 'IPC_LOCK', 'MKNOD'] as const;

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);

/** The form's settings as the request carries them: what is empty is left out. */
export function extrasInput(x: ContainerExtrasForm) {
  const devices = [...x.devices, ...lines(x.otherDevices)];
  const caps = [...x.caps, ...x.otherCaps.split(/[\s,]+/).map((c) => c.trim().toUpperCase().replace(/^CAP_/, '')).filter(Boolean)];
  return {
    gpu: x.gpu === 'dri' ? ('dri' as const) : x.gpu.startsWith('nvidia') ? ('nvidia' as const) : undefined,
    nvidiaIds: x.gpu.startsWith('nvidia:') ? x.gpu.slice('nvidia:'.length).split(',') : undefined,
    devices: devices.length ? devices : undefined,
    privileged: x.privileged || undefined,
    capAdd: caps.length ? [...new Set(caps)] : undefined,
    hostname: x.hostname.trim() || undefined,
    user: x.user.trim() || undefined,
    workdir: x.workdir.trim() || undefined,
    shmMb: x.shmMb.trim() ? Number(x.shmMb) : undefined,
    extraHosts: lines(x.extraHosts).length ? lines(x.extraHosts) : undefined,
    labels: lines(x.labels).length ? lines(x.labels) : undefined,
  };
}

/** A container's settings, as the server reads them back, in the form's shape: what Edit starts from. */
export function extrasForm(x: (Omit<Partial<ReturnType<typeof extrasInput>>, 'privileged'> & { privileged?: boolean }) | null | undefined, offered: string[] = []): ContainerExtrasForm {
  if (!x) return NO_EXTRAS;
  const devices = x.devices ?? [];
  const caps = x.capAdd ?? [];
  return {
    gpu: x.gpu === 'nvidia' ? (x.nvidiaIds?.length ? `nvidia:${x.nvidiaIds.join(',')}` : 'nvidia') : (x.gpu ?? ''),
    devices: devices.filter((d) => offered.includes(d)),
    otherDevices: devices.filter((d) => !offered.includes(d)).join('\n'),
    privileged: !!x.privileged,
    caps: caps.filter((c) => (COMMON_CAPS as readonly string[]).includes(c)),
    otherCaps: caps.filter((c) => !(COMMON_CAPS as readonly string[]).includes(c)).join(' '),
    hostname: x.hostname ?? '',
    user: x.user ?? '',
    workdir: x.workdir ?? '',
    shmMb: x.shmMb ? String(x.shmMb) : '',
    extraHosts: (x.extraHosts ?? []).join('\n'),
    labels: (x.labels ?? []).join('\n'),
  };
}

/** Which form fields belong to which section: a section with an error opens itself. */
export const EXTRA_SECTIONS = {
  devices: ['gpu', 'nvidiaIds', 'devices'],
  privileges: ['privileged', 'capAdd'],
  more: ['hostname', 'user', 'workdir', 'shmMb', 'extraHosts', 'labels'],
} as const;
