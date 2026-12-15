// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Docker (docs/design/mockups/My-server-docker.png). Sizes in bytes. */
export type ContainerState = 'running' | 'exited' | 'paused' | 'restarting' | 'created' | 'dead' | 'removing';

export interface DockerSummary {
  engine: {
    running: boolean;
    version: string | null;
    apiVersion: string | null;
    os: string | null;
    startedAt: string | null;
    storageDriver: string | null;
    rootDir: string | null;
    cgroupDriver: string | null;
    loggingDriver: string | null;
    cpus: number | null;
    memTotal: number | null;
  };
  containers: { total: number; running: number; stopped: number; paused: number };
  images: { count: number; size: number };
  volumes: { count: number; size: number };
  networks: { count: number; connected: number };
  stacks: { count: number; running: number };
}

export interface ContainerItem {
  id: string;
  name: string;
  description: string;
  image: string;
  state: ContainerState;
  status: string;
  cpuPct: number | null;
  memUsed: number | null;
  memLimit: number | null;
  ports: string[];
  startedAt: string | null;
  createdAt: string;
  project: string | null;
  service: string | null;
  /** Where the container's own web page is, as set in Create Container: "http://[IP]:[PORT:8080]" (null = not set). */
  webUi: string | null;
  /** 'available': a newer image is out for it (GET /server/docker/updates says when that was checked). */
  update: 'available' | null;
}

/** GET /server/docker/updates — the last check for newer images of the containers. */
export interface DockerUpdates {
  /** When the registries were last asked; null before the first check. */
  checkedAt: string | null;
  checking: boolean;
  /** Containers a newer image is out for. */
  available: number;
  /** Containers that could not be checked: built on this server, or their registry did not answer. */
  unknown: number;
}

export interface ContainerDetail extends ContainerItem {
  shortId: string;
  command: string;
  restartPolicy: string;
  /** Limits set on the container (null = none): memory in bytes, CPUs in cores. */
  limits: { memory: number | null; cpus: number | null };
  health: string | null;
  networks: { name: string; ip: string | null; gateway: string | null; mac: string | null }[];
  mounts: { type: string; source: string; destination: string; rw: boolean }[];
  portMap: { container: string; host: string | null }[];
  /** Variable names only; values are never sent to the browser. */
  envKeys: string[];
  sizeRw: number | null;
  sizeRoot: number | null;
  history: { t: string; cpu: number; mem: number }[];
}

/**
 * A container's settings in the shape Create Container takes them: what Edit starts from.
 * What the image gives by itself (its own environment, command, user, labels) is left out.
 */
export interface ContainerSettings {
  image: string;
  /** "8080:80", "127.0.0.1:8080:80", "53:53/udp". */
  ports: string[];
  /** "name:/path" or "/host/path:/path[:ro]"; a volume Docker named by itself appears under that name. */
  volumes: string[];
  /** "KEY=••••••": the names only — values are never sent to the browser. */
  env: string[];
  /** The command, when it is one typed in Create Container; otherwise empty. */
  command: string;
  /** '' = Docker's default bridge, 'host', or the network's name. */
  network: string;
  gpu?: 'dri' | 'nvidia';
  nvidiaIds?: string[];
  devices?: string[];
  privileged?: boolean;
  capAdd?: string[];
  hostname?: string;
  user?: string;
  workdir?: string;
  shmMb?: number;
  extraHosts?: string[];
  labels?: string[];
  /** The address of its web page: [IP] stands for the server's, [PORT:80] for the server port mapped to the container's 80. */
  webUi?: string;
  /** The stack the container belongs to: what is changed here is not written to the stack's compose file. */
  stack: string | null;
  /** Started with --rm: it is gone the moment it stops, so it cannot be made again safely. */
  selfRemoving: boolean;
}

export interface ImageItem {
  id: string;
  repository: string;
  tag: string;
  size: number;
  createdAt: string;
  containers: number;
}

export interface VolumeItem {
  name: string;
  driver: string;
  size: number | null;
  mountpoint: string;
  usedBy: { container: string; destination: string }[];
  createdAt: string | null;
}

export interface NetworkItem {
  id: string;
  name: string;
  driver: string;
  scope: string;
  subnet: string | null;
  gateway: string | null;
  containers: number;
  internal: boolean;
}

export interface StackItem {
  name: string;
  services: number;
  running: number;
  workingDir: string | null;
  /** Deployed from this app (its files live in the stacks directory, so it can be taken down). */
  managed: boolean;
}

export interface StackTemplate {
  key: string;
  name: string;
  description: string;
  services: string[];
  /** Host ports it will publish for a given base port. */
  portCount: number;
}

export interface ExecResult {
  exitCode: number | null;
  output: string;
  truncated: boolean;
}

export interface RegistryItem {
  host: string;
  authenticated: boolean;
  /** Who the server is signed in as (never the password). */
  username: string | null;
}

/** The compose file of a stack deployed from this app. */
export interface StackFile {
  name: string;
  file: string;
  path: string;
  content: string;
}

export type PruneKind = 'containers' | 'images' | 'volumes' | 'networks' | 'cache';

export interface PruneResult {
  kind: PruneKind;
  removed: number;
  /** Bytes freed (networks free none). */
  reclaimed: number;
}

/** Docker engine settings (/etc/docker/daemon.json on the server). Empty fields mean the engine's own default. */
export interface DockerEngineSettings {
  file: string;
  exists: boolean;
  /** The file as it is. */
  raw: string;
  /** false when the file is not valid JSON: only the file editor can repair it. */
  readable: boolean;
  logDriver: string;
  /** Largest size of one log file, e.g. "10m" (json-file and local drivers). */
  logMaxSize: string;
  /** Log files kept per container. */
  logMaxFile: string;
  registryMirrors: string[];
  insecureRegistries: string[];
  dns: string[];
  /** Containers keep running while Docker itself restarts. */
  liveRestore: boolean;
  debug: boolean;
  logDrivers: string[];
  /** Saved settings the running engine does not use yet (by name); empty = nothing waits. */
  restartNeeded: string[];
  canRestart: boolean;
}

/** What this server can give a container: its graphics cards and its devices (GET /server/docker/create-options). */
export interface DockerCreateOptions {
  /** The server's own graphics (/dev/dri): each card with the driver that runs it; empty = none. */
  dri: { node: string; driver: string | null }[];
  /** Groups that own those devices: a program in the container that is not root reaches them only as a member. */
  driGroups: number[];
  /** NVIDIA cards, usable when `runtime` is true (NVIDIA's container toolkit is set up in Docker). */
  nvidia: { runtime: boolean; cards: { index: string; name: string; uuid: string }[] };
  /** Devices worth offering by name: serial adapters, cameras, sound, TUN, KVM. */
  devices: { path: string; label: string }[];
}
